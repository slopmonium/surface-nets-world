// Surface Nets mesher: one vertex per cell the surface crosses, quads emitted across sign-changing edges as
// cells are visited (two z-slices of vertex indices). Block voxels snap their own axis so they keep crisp faces,
// and block faces get their own vertex copies so each face keeps its block's colour. Border edges get skirts
// that hide cracks against neighbouring levels.
import { C, CC, P, P2, S } from '../core/constants';
import { blockAlpha, blockColor } from '../blocks/materials';
import type { ChunkMesh } from '../protocol';
import type { DensityGrid } from './DensityGrid';
import { terrainColor, type Shade } from './terrainColor';

const NVMAX = 65000;      // vertex buffers leave room past the shared cell vertices for block faces
const CORNER = [0, 1, P, P + 1, P2, P2 + 1, P2 + P, P2 + P + 1];
const EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7], EAX = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2];

export class SurfaceNetsMesher {
  private readonly ring = new Int32Array(2 * CC);
  private readonly vx = new Float32Array(NVMAX * 3);
  private readonly vn = new Float32Array(NVMAX * 3);
  private readonly vc = new Uint8Array(NVMAX * 4);
  /** 1 for vertices on the chunk's side faces (the only ones that can border another level). */
  private readonly vb = new Uint8Array(NVMAX);
  /** Gradient strength: near zero on thin features, where the normal is just noise. */
  private readonly vg = new Float32Array(NVMAX);
  private readonly quads = new Uint16Array(3 * S * S * S * 4);
  private readonly skirtOf = new Int32Array(NVMAX + 1).fill(-1);
  private readonly cv = new Float32Array(8);
  private readonly cmat = new Uint8Array(8);
  private readonly shade: Shade = { glow: 0, paved: false };

  /** A block face's own copy of a cell vertex, coloured by that face's block. */
  private faceVert(v: number, m: number, n: number): number {
    const { vx, vn, vc, vg, vb } = this;
    const a = v * 3, b = n * 3, B = blockColor(m);
    vx[b] = vx[a]; vx[b + 1] = vx[a + 1]; vx[b + 2] = vx[a + 2];
    vn[b] = vn[a]; vn[b + 1] = vn[a + 1]; vn[b + 2] = vn[a + 2];
    vg[n] = vg[v]; vb[n] = 0;
    vc[n * 4] = B[0]; vc[n * 4 + 1] = B[1]; vc[n * 4 + 2] = B[2]; vc[n * 4 + 3] = blockAlpha(m);
    return n;
  }

  /** Whether the density at a point in sample coordinates (nearest sample) is well inside the surface. */
  private inside(dens: Int8Array, x: number, y: number, z: number): boolean {
    const i = Math.min(P - 1, Math.max(0, Math.round(x))), j = Math.min(P - 1, Math.max(0, Math.round(y))), k = Math.min(P - 1, Math.max(0, Math.round(z)));
    return dens[P2 * k + P * j + i] < -8;   // at least half a cell under the surface
  }

  /** Meshes the grid as chunk (cx, cy, cz) at level L, or null if nothing crosses. */
  mesh(grid: DensityGrid, L: number, cx: number, cy: number, cz: number): ChunkMesh | null {
    const { ring, vx, vn, vc, vb, vg, quads, skirtOf, cv, cmat, shade } = this;
    const dens = grid.dens, mat = grid.mat;
    const step = 1 << L, ox = cx * S * step - step, oy = cy * S * step - step, oz = cz * S * step - step;
    let nv = 0, nq = 0;
    for (let z = 0; z < C; z++) {
      const zr = (z & 1) * CC, zp = CC - zr;
      for (let y = 0; y < C; y++) {
        let base = P2 * z + P * y, r = zr + C * y;
        for (let x = 0; x < C; x++, base++, r++) {
          let mask = 0;
          for (let c = 0; c < 8; c++) {
            const s = base + CORNER[c], v = dens[s];
            cv[c] = v; cmat[c] = mat[s];
            if (v < 0) mask |= 1 << c;
          }
          if (mask === 0 || mask === 255) { ring[r] = -1; continue; }

          // Terrain crossings decide the free coordinates; block faces snap their own axis only.
          let tx = 0, ty = 0, tz = 0, tn = 0, bx = 0, by = 0, bz = 0, bn = 0, axes = 0, bm = 2;
          for (let e = 0; e < 12; e++) {
            const a = EA[e], b = EB[e];
            if (!(((mask >> a) ^ (mask >> b)) & 1)) continue;
            const t = cv[a] / (cv[a] - cv[b]);
            const px = (a & 1) + ((b & 1) - (a & 1)) * t;
            const py = ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            const pz = (a >> 2) + ((b >> 2) - (a >> 2)) * t;
            const sm = cmat[cv[a] < 0 ? a : b];
            if (sm >= 2) { axes |= 1 << EAX[e]; bm = sm; bx += px; by += py; bz += pz; bn++; }
            else { tx += px; ty += py; tz += pz; tn++; }
          }
          let px: number, py: number, pz: number;
          if (tn) { px = tx / tn; py = ty / tn; pz = tz / tn; } else { px = bx / bn; py = by / bn; pz = bz / bn; }
          if (axes & 1) px = 0.5;
          if (axes & 2) py = 0.5;
          if (axes & 4) pz = 0.5;
          const v3 = nv * 3;
          vx[v3] = x + px; vx[v3 + 1] = y + py; vx[v3 + 2] = z + pz;

          let gx = cv[1] - cv[0] + cv[3] - cv[2] + cv[5] - cv[4] + cv[7] - cv[6];
          let gy = cv[2] - cv[0] + cv[3] - cv[1] + cv[6] - cv[4] + cv[7] - cv[5];
          let gz = cv[4] - cv[0] + cv[5] - cv[1] + cv[6] - cv[2] + cv[7] - cv[3];
          const l = Math.hypot(gx, gy, gz) || 1;
          gx /= l; gy /= l; gz /= l;
          vn[v3] = gx; vn[v3 + 1] = gy; vn[v3 + 2] = gz;
          vg[nv] = l;

          const c4 = nv * 4;
          if (axes && !tn) {                     // block faces carry their own colours; this one only serves blocks
            const B = blockColor(bm);            // per-block variation and mortar lines are drawn in the shader
            vc[c4] = B[0]; vc[c4 + 1] = B[1]; vc[c4 + 2] = B[2]; vc[c4 + 3] = blockAlpha(bm);
          } else {
            terrainColor(vc, c4, ox + (x + px) * step, oy + (y + py) * step, oz + (z + pz) * step, gy, step, shade);
            const glow = shade.glow;
            vc[c4 + 3] = glow > 0.04 ? Math.round(28 + 72 * Math.min(1, glow)) : shade.paved ? 15 : 0;   // glow rides in alpha (~100 = full); 15 = cobbles
          }
          // Only the four side faces can border a different level; chunks stacked in a column never do.
          vb[nv] = (x === 0 || z === 0 || x === C - 1 || z === C - 1) ? 1 : 0;
          ring[r] = nv++;

          if (x === 0 || y === 0 || z === 0) continue;
          const s0 = mask & 1;
          for (let ax = 0; ax < 3; ax++) {
            const cb = 1 << ax;                                         // corner on the far end of this edge
            if (s0 === ((mask >> cb) & 1)) continue;
            let c0: number, c1: number, c3: number;
            const c2 = ring[r];
            if (ax === 0) { c0 = ring[zp + x + C * (y - 1)]; c1 = ring[zp + x + C * y]; c3 = ring[r - C]; }
            else if (ax === 1) { c0 = ring[zp + x - 1 + C * y]; c1 = ring[r - 1]; c3 = ring[zp + x + C * y]; }
            else { c0 = ring[r - C - 1]; c1 = ring[r - C]; c3 = ring[r - 1]; }
            const o = nq * 4, qm = cmat[s0 ? 0 : cb];
            const q = qm >= 2 && nv + 4 < NVMAX ? [this.faceVert(c0, qm, nv++), this.faceVert(c1, qm, nv++), this.faceVert(c2, qm, nv++), this.faceVert(c3, qm, nv++)] : [c0, c1, c2, c3];
            quads[o] = q[0]; quads[o + 2] = q[2];
            if (s0) { quads[o + 1] = q[1]; quads[o + 3] = q[3]; } else { quads[o + 1] = q[3]; quads[o + 3] = q[1]; }
            nq++;
          }
        }
      }
    }
    if (!nq) return null;

    // Skirts: open edges only occur between border cells, so only those edges are counted.
    const edges = new Map<number, number>();
    for (let q = 0; q < nq; q++) for (let s = 0; s < 4; s++) {
      const a = quads[q * 4 + s], b = quads[q * 4 + ((s + 1) & 3)];
      if (!vb[a] || !vb[b]) continue;
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      edges.set(key, edges.has(key) ? -1 : a * 65536 + b);
    }
    const skirtList: number[] = [];
    let ns = 0;
    const skirtVert = (v: number) => {
      if (skirtOf[v] >= 0) return skirtOf[v];
      skirtOf[v] = nv + ns++;
      skirtList.push(v);
      return skirtOf[v];
    };
    const skirtTris: number[] = [];
    for (const dir of edges.values()) {
      if (dir < 0) continue;
      const a = Math.floor(dir / 65536), b = dir - a * 65536;
      const sa = skirtVert(a), sb = skirtVert(b);
      skirtTris.push(a, sa, sb, a, sb, b);
    }

    // Pack: u16 positions (1/512 cell, offset 4 cells), i8 normals, u8 rgb + flag.
    const NV = nv + ns;
    const pos = new Uint16Array(NV * 3), nrm = new Int8Array(NV * 3), col = new Uint8Array(NV * 4);
    for (let v = 0; v < nv; v++) {
      const o = v * 3;
      pos[o] = (vx[o] + 4) * 512 + 0.5; pos[o + 1] = (vx[o + 1] + 4) * 512 + 0.5; pos[o + 2] = (vx[o + 2] + 4) * 512 + 0.5;
      nrm[o] = vn[o] * 127; nrm[o + 1] = vn[o + 1] * 127; nrm[o + 2] = vn[o + 2] * 127;
    }
    col.set(vc.subarray(0, nv * 4));
    for (let s = 0; s < ns; s++) {
      const v = skirtList[s], o = v * 3, d = (nv + s) * 3;
      // Skirts only need to cover the small gap to a neighbouring level: at most 2 cells and about 12 blocks,
      // and none at all where the normal is unreliable (thin island rims), so nothing spikes out.
      let depth = vg[v] < 16 ? 0 : Math.min(vc[v * 4 + 3] ? 0.75 : 2, 12 / step);
      // Where the solid is thinner than the skirt (island rims, overhangs) it would come out the far side as a
      // flap, so shorten it until its end lies inside the solid.
      for (let t = 0; depth > 0 && t < 4; t++) {
        const d = depth, h = d * 0.5;
        if (this.inside(dens, vx[o] - vn[o] * h, vx[o + 1] - vn[o + 1] * h, vx[o + 2] - vn[o + 2] * h) &&
            this.inside(dens, vx[o] - vn[o] * d, vx[o + 1] - vn[o + 1] * d, vx[o + 2] - vn[o + 2] * d)) break;
        depth = t === 3 ? 0 : d * 0.5;
      }
      for (let a = 0; a < 3; a++) {
        pos[d + a] = Math.max(0, (vx[o + a] - vn[o + a] * depth + 4) * 512 + 0.5);
        nrm[d + a] = nrm[o + a];
      }
      for (let a = 0; a < 4; a++) col[(nv + s) * 4 + a] = vc[v * 4 + a];
      skirtOf[v] = -1;
    }
    const mainCount = nq * 6;
    const idx = new Uint16Array(mainCount + skirtTris.length);
    for (let q = 0, o = 0; q < nq; q++, o += 6) {
      const b = q * 4;
      idx[o] = quads[b]; idx[o + 1] = quads[b + 1]; idx[o + 2] = quads[b + 2];
      idx[o + 3] = quads[b]; idx[o + 4] = quads[b + 2]; idx[o + 5] = quads[b + 3];
    }
    idx.set(skirtTris, mainCount);
    return { cy, pos, nrm, col, idx, mainCount, verts: NV };
  }
}
