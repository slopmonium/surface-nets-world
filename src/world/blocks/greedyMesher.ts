// Binary greedy meshing of blocks: visible faces come from bit operations on whole rows; each slice is then
// merged into rectangles of one material. Used for blocks at every level except 0, where they are part of the
// terrain instead.
import { BC, S } from '../core/constants';
import type { BlockMesh } from '../protocol';
import type { BlockStore } from './BlockStore';
import { blockLevel } from './downsample';
import { blockAlpha, blockColor } from './materials';

/** Merges set bits of rows[0..n) into rectangles of one material, clearing them as it goes. */
function greedy(rows: Uint32Array, n: number, matOf: (a: number, b: number) => number, emit: (a: number, b: number, h: number, w: number, m: number) => void): void {
  for (let a = 0; a < n; a++) {
    let bits = rows[a];
    while (bits) {
      const b0 = 31 - Math.clz32(bits & -bits), m = matOf(a, b0);
      let w = 1;
      while (b0 + w < n && ((bits >>> (b0 + w)) & 1) && matOf(a, b0 + w) === m) w++;
      const run = (w >= 32 ? -1 : ((1 << w) - 1) << b0) | 0;
      let h = 1;
      grow: while (a + h < n) {
        if ((rows[a + h] & run) !== run) break;
        for (let b = b0; b < b0 + w; b++) if (matOf(a + h, b) !== m) break grow;
        h++;
      }
      for (let i = 0; i < h; i++) rows[a + i] &= ~run;
      bits = rows[a];
      emit(a, b0, h, w, m);
    }
  }
}

/** Occupancy row at level k, reaching into neighbouring chunks. */
function rowAt(store: BlockStore, cx: number, cy: number, cz: number, k: number, y: number, z: number): number {
  const n = BC >> k, oy = Math.floor(y / n), oz = Math.floor(z / n);
  const ch = store.chunk(cx, cy + oy, cz + oz);
  return ch ? blockLevel(ch, k).occ[(y - oy * n) * n + (z - oz * n)] : 0;
}

/**
 * Blocks of one column at level L as a mesh, or null if there are none. `groundAt` is the terrain height the
 * column was meshed with, so buildings can be extended down to meet coarse terrain.
 */
export function meshBlocks(store: BlockStore, L: number, colx: number, colz: number, groundAt: (x: number, z: number) => number): BlockMesh | null {
  const k = Math.max(0, L - 2), n = BC >> k, cs = 1 << k, size = S << L, X0 = colx * size, Z0 = colz * size;
  const list = store.chunksIn(X0, Z0, X0 + size - 1, Z0 + size - 1);
  if (!list.length) return null;
  const full = n >= 32 ? -1 : (1 << n) - 1;
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
  const occ = new Uint32Array(n * n), mt = new Uint8Array(n * n * n), rows = new Uint32Array(n);
  for (const ch of list) {
    const lv = blockLevel(ch, k);
    occ.set(lv.occ); mt.set(lv.mat);
    const ox = ch.cx * BC - 0.5 - X0, oy = ch.cy * BC - 0.5, oz = ch.cz * BC - 0.5 - Z0;   // cell c spans [o + c*cs, o + (c+1)*cs]
    // Ground contact for any shape: columns resting on the ground reach a few cells deeper, about the
    // terrain error at this level, so smoothed-down coarse terrain never leaves a building floating.
    if (L >= 3) for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
      let y0 = -1;
      for (let y = 0; y < n; y++) if ((occ[y * n + z] >>> x) & 1) { y0 = y; break; }
      if (y0 <= 0) continue;
      const wx = ox + X0 + (x + 0.5) * cs, wz = oz + Z0 + (z + 0.5) * cs;
      if (oy + y0 * cs > groundAt(wx, wz) + cs) continue;
      const m = mt[x + n * (y0 * n + z)];
      for (let y = Math.max(0, y0 - 3); y < y0; y++) { occ[y * n + z] |= 1 << x; mt[x + n * (y * n + z)] = m; }
    }
    const quad = (px: number, py: number, pz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, nx: number, ny: number, nz: number, m: number) => {
      const b = pos.length / 3, B = blockColor(m), a = blockAlpha(m);
      pos.push(px, py, pz, px + ux, py + uy, pz + uz, px + ux + vx, py + uy + vy, pz + uz + vz, px + vx, py + vy, pz + vz);
      for (let i = 0; i < 4; i++) { nrm.push(nx * 127, ny * 127, nz * 127); col.push(B[0], B[1], B[2], a); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    for (const d of [1, -1]) {
      // y faces: slice y, rows z, bits x
      for (let y = 0; y < n; y++) {
        for (let z = 0; z < n; z++) {
          const yn = y + d, nb = yn >= 0 && yn < n ? occ[yn * n + z] : rowAt(store, ch.cx, ch.cy, ch.cz, k, yn, z);
          rows[z] = occ[y * n + z] & ~nb;
        }
        const py = oy + (y + (d > 0 ? 1 : 0)) * cs;
        greedy(rows, n, (z, x) => mt[x + n * (y * n + z)], (z, x, h, w, m) => {
          if (d > 0) quad(ox + x * cs, py, oz + z * cs, 0, 0, h * cs, w * cs, 0, 0, 0, 1, 0, m);
          else quad(ox + x * cs, py, oz + z * cs, w * cs, 0, 0, 0, 0, h * cs, 0, -1, 0, m);
        });
      }
      // z faces: slice z, rows y, bits x
      for (let z = 0; z < n; z++) {
        for (let y = 0; y < n; y++) {
          const zn = z + d, nb = zn >= 0 && zn < n ? occ[y * n + zn] : rowAt(store, ch.cx, ch.cy, ch.cz, k, y, zn);
          rows[y] = occ[y * n + z] & ~nb;
        }
        const pz = oz + (z + (d > 0 ? 1 : 0)) * cs;
        greedy(rows, n, (y, x) => mt[x + n * (y * n + z)], (y, x, h, w, m) => {
          if (d > 0) quad(ox + x * cs, oy + y * cs, pz, w * cs, 0, 0, 0, h * cs, 0, 0, 0, 1, m);
          else quad(ox + x * cs, oy + y * cs, pz, 0, h * cs, 0, w * cs, 0, 0, 0, 0, -1, m);
        });
      }
      // x faces: shift each row by one bit (pulling in the neighbour chunk's edge bit), then slice by x
      const nbc = store.chunk(ch.cx + d, ch.cy, ch.cz), nbo = nbc ? blockLevel(nbc, k).occ : null;
      const face = new Uint32Array(n * n);
      for (let r = 0; r < n * n; r++) {
        const a = occ[r], e = nbo ? nbo[r] : 0;
        face[r] = d > 0 ? a & ~((a >>> 1) | ((e & 1) << (n - 1))) : a & ~(((a << 1) & full) | ((e >>> (n - 1)) & 1));
      }
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          let bits = 0;
          for (let z = 0; z < n; z++) bits |= ((face[y * n + z] >>> x) & 1) << z;
          rows[y] = bits;
        }
        const px = ox + (x + (d > 0 ? 1 : 0)) * cs;
        greedy(rows, n, (y, z) => mt[x + n * (y * n + z)], (y, z, h, w, m) => {
          if (d > 0) quad(px, oy + y * cs, oz + z * cs, 0, h * cs, 0, 0, 0, w * cs, 1, 0, 0, m);
          else quad(px, oy + y * cs, oz + z * cs, 0, 0, w * cs, 0, h * cs, 0, -1, 0, 0, m);
        });
      }
    }
  }
  if (!idx.length) return null;
  return { pos: new Float32Array(pos), nrm: new Int8Array(nrm), col: new Uint8Array(col), idx: new Uint32Array(idx), x0: X0, z0: Z0, verts: pos.length / 3 };
}
