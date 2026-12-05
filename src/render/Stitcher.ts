// Stitched seams (a sketch, the alternative to skirts): where a drawn column meets a coarser one, a strip of
// triangles joins the two meshes' open border edges, so the surface is closed instead of having its cracks hidden.
//
// Same-level neighbours need nothing: chunks overlap by one cell layer, so their border vertices coincide. Across
// a level change the two border edge loops lie side by side (the coarse one, after hiding its overlapping -x/-z
// layer where needed, is always farther in), and each edge is joined to the nearest vertex of the other loop.
// It is rebuilt on the main thread whenever the set of drawn columns changes; strips for pairs that are still
// drawn are kept.
import * as THREE from 'three';
import { columnKey, type ColumnRecord } from '../streaming/ColumnCache';
import { MAX_LEVELS } from '../streaming/LodSelector';

/** A chunk's border data, as ColumnMeshFactory stores it on the mesh. */
interface Seam { v: Float32Array; e: Uint16Array; ox: number; oy: number; oz: number; step: number }

/** The layer-hiding part of the mesh factory. */
export interface LayerControl {
  setLayers(meshes: readonly THREE.Mesh[], hideX: boolean, hideZ: boolean): void;
  setSkirts(meshes: readonly THREE.Mesh[], on: boolean): void;
}

/** A border loop in world space: positions, normals, colours, and directed edges. */
interface Loop { p: number[]; n: number[]; c: number[]; e: number[] }

const SIDE = { XLO: 0, XHI: 1, ZLO: 2, ZHI: 3, XLO1: 4, ZLO1: 5 } as const;

export class Stitcher {
  private on = false;
  private sig = -1;
  private readonly strips = new Map<string, { mesh: THREE.Mesh; fine: THREE.Mesh[]; coarse: THREE.Mesh[]; used: boolean }>();
  /** Stats: triangles and strips drawn, and the main-thread time of the last and all rebuilds. */
  tris = 0; count = 0; lastMs = 0; totalMs = 0; rebuilds = 0; maxMs = 0;
  /** Level jumps of more than one seen in the last rebuild (stitched, but not guaranteed to be clean). */
  multiLevel = 0;

  constructor(private readonly scene: THREE.Scene, private readonly materials: readonly THREE.Material[], private readonly S: number,
              private readonly layers: LayerControl) {}

  get enabled(): boolean { return this.on; }

  /** Switches between stitched seams and skirts; `drawn` are all cached columns, to reset their draw ranges. */
  setEnabled(on: boolean, all: Iterable<ColumnRecord>, skirts: boolean): void {
    this.on = on;
    this.sig = -1;
    if (!on) {
      for (const s of this.strips.values()) this.drop(s.mesh);
      this.strips.clear();
      this.tris = this.count = 0;
      for (const r of all) this.layers.setSkirts(r.meshes, skirts);
    }
  }

  /** Call each frame after the streamer has chosen what to draw. */
  update(drawn: ColumnRecord[]): void {
    if (!this.on) return;
    let sig = drawn.length;
    for (const r of drawn) sig = (sig * 31 + (columnKey(r.L, r.cx, r.cz) % 1000003) + (r.meshes.length ? r.meshes[0].id : 0)) % 1000000007;
    if (sig === this.sig) return;
    this.sig = sig;
    const t0 = performance.now();
    this.rebuild(drawn);
    this.lastMs = performance.now() - t0;
    this.totalMs += this.lastMs; this.rebuilds++;
    this.maxMs = Math.max(this.maxMs, this.lastMs);
  }

  private rebuild(drawn: ColumnRecord[]): void {
    const S = this.S, at = new Map<number, ColumnRecord>();
    for (const r of drawn) at.set(columnKey(r.L, r.cx, r.cz), r);
    const find = (x: number, z: number): ColumnRecord | undefined => {
      for (let L = 0; L < MAX_LEVELS; L++) {
        const s = S << L, r = at.get(columnKey(L, Math.floor(x / s), Math.floor(z / s)));
        if (r) return r;
      }
      return undefined;
    };
    const hideX = new Set<ColumnRecord>(), hideZ = new Set<ColumnRecord>();
    for (const s of this.strips.values()) s.used = false;
    this.multiLevel = 0;
    for (const r of drawn) {
      const s = S << r.L, x0 = r.cx * s, z0 = r.cz * s;
      // [probe x, probe z, fine side, coarse side, along x?]
      const sides: Array<[number, number, number, number, boolean]> = [
        [x0 - 0.5, z0 + s / 2, SIDE.XLO, SIDE.XHI, false], [x0 + s + 0.5, z0 + s / 2, SIDE.XHI, SIDE.XLO1, false],
        [x0 + s / 2, z0 - 0.5, SIDE.ZLO, SIDE.ZHI, true], [x0 + s / 2, z0 + s + 0.5, SIDE.ZHI, SIDE.ZLO1, true]];
      for (const [px, pz, fs, cs, alongX] of sides) {
        const n = find(px, pz);
        if (!n || n.L <= r.L) continue;
        if (n.L > r.L + 1) this.multiLevel++;
        if (cs === SIDE.XLO1) hideX.add(n);
        if (cs === SIDE.ZLO1) hideZ.add(n);
        const key = `${columnKey(r.L, r.cx, r.cz)}:${fs}`;
        const old = this.strips.get(key);
        if (old && old.fine === r.meshes && old.coarse === n.meshes) { old.used = true; continue; }
        if (old) this.drop(old.mesh);
        const lo = alongX ? x0 : z0;
        const mesh = this.strip(this.loop(r.meshes, fs, -Infinity, Infinity, alongX), this.loop(n.meshes, cs, lo, lo + s, alongX), r.L);
        this.strips.set(key, { mesh, fine: r.meshes, coarse: n.meshes, used: true });
      }
    }
    let tris = 0;
    for (const [k, s] of this.strips) {
      if (!s.used) { this.drop(s.mesh); this.strips.delete(k); continue; }
      tris += (s.mesh.geometry.index ? s.mesh.geometry.index.count : 0) / 3;
    }
    this.tris = tris; this.count = this.strips.size;
    for (const r of drawn) this.layers.setLayers(r.meshes, hideX.has(r), hideZ.has(r));
  }

  /** One border loop of a column in world space, keeping edges whose midpoint lies in [lo, hi) along the border. */
  private loop(meshes: readonly THREE.Mesh[], side: number, lo: number, hi: number, alongX: boolean): Loop {
    const out: Loop = { p: [], n: [], c: [], e: [] };
    for (const m of meshes) {
      const sm = m.userData.seam as Seam | undefined;
      if (!sm) continue;
      const remap = new Map<number, number>(), { v, e, step } = sm;
      const add = (i: number): number => {
        let j = remap.get(i);
        if (j !== undefined) return j;
        j = out.p.length / 3;
        remap.set(i, j);
        const o = i * 10;
        out.p.push(sm.ox + v[o] * step, sm.oy + v[o + 1] * step, sm.oz + v[o + 2] * step);
        out.n.push(v[o + 3], v[o + 4], v[o + 5]);
        out.c.push(v[o + 6], v[o + 7], v[o + 8], v[o + 9]);
        return j;
      };
      for (let k = 0; k < e.length; k += 3) {
        if (e[k] !== side) continue;
        const a = e[k + 1], b = e[k + 2];
        const mid = alongX ? sm.ox + (v[a * 10] + v[b * 10]) * 0.5 * step : sm.oz + (v[a * 10 + 2] + v[b * 10 + 2]) * 0.5 * step;
        if (mid < lo || mid >= hi) continue;
        out.e.push(add(a), add(b));
      }
    }
    return out;
  }

  /**
   * Joins two loops with a zipper: each loop's edges are linked into polylines, each fine polyline is paired with
   * the nearest coarse one, the fine vertices are projected onto it, and both are walked in that common order,
   * so every gap between them is covered by exactly one triangle.
   */
  private strip(fine: Loop, coarse: Loop, L: number): THREE.Mesh {
    const nf = fine.p.length / 3, P = new Float32Array((nf + coarse.p.length / 3) * 3);
    P.set(fine.p); P.set(coarse.p, nf * 3);
    const N = new Int8Array(P.length), C = new Uint8Array(P.length / 3 * 4);
    const nn = fine.n.concat(coarse.n), cc = fine.c.concat(coarse.c);
    for (let i = 0; i < N.length; i++) N[i] = Math.round(nn[i] * 127);
    for (let i = 0; i < C.length; i++) C[i] = cc[i];
    const fl = polylines(fine.e, 0), cl = polylines(coarse.e, nf);
    const reach2 = ((2 << L) * 3) ** 2;   // ignore partners farther than a few coarse cells (other islands, cliffs)
    const d2 = (a: number, b: number) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
    const idx: number[] = [];
    const tri = (a: number, b: number, c: number) => { if (d2(a, c) < reach2 && d2(b, c) < reach2) idx.push(a, b, c); };
    for (const F of fl) {
      // The coarse polyline nearest to this fine one, by a few sample vertices.
      let best: number[] | null = null, bd = Infinity;
      for (const Cp of cl) {
        let sum = 0;
        for (let k = 0; k < F.length; k += Math.max(1, F.length >> 2)) { let m = Infinity; for (const c of Cp) m = Math.min(m, d2(F[k], c)); sum += m; }
        if (sum < bd) { bd = sum; best = Cp; }
      }
      if (!best || best.length < 2) continue;
      // Arc length along the coarse polyline, and each fine vertex projected onto it.
      const Cv = best, tc = [0];
      for (let j = 1; j < Cv.length; j++) tc.push(tc[j - 1] + Math.sqrt(d2(Cv[j - 1], Cv[j])));
      const tf = F.map(v => project(P, v, Cv, tc));
      // The two boundaries face each other, so they usually run in opposite directions: walk the coarse one so
      // its order matches the fine one.
      const rev = tf[tf.length - 1] < tf[0];
      const B = rev ? Cv.slice().reverse() : Cv, tb = rev ? tc.map(t => -t).reverse() : tc, ta = rev ? tf.map(t => -t) : tf;
      // Start the coarse walk at the vertex level with the first fine vertex.
      let j = 0;
      while (j < B.length - 1 && tb[j + 1] <= ta[0]) j++;
      let i = 0;
      while (i < F.length - 1 || j < B.length - 1) {
        if (j >= B.length - 1 || (i < F.length - 1 && ta[i + 1] <= tb[j + 1])) {
          if (i >= F.length - 1) break;
          tri(F[i + 1], F[i], B[j]); i++;                                       // fine edge F[i] -> F[i+1]
        } else {
          if (rev) tri(B[j], B[j + 1], F[i]); else tri(B[j + 1], B[j], F[i]);   // coarse edge in its own direction
          j++;
          if (i >= F.length - 1 && tb[j] > ta[F.length - 1]) break;           // past the end of the fine polyline
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('nrm', new THREE.BufferAttribute(N, 3, true));
    g.setAttribute('col', new THREE.BufferAttribute(C, 4, true));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.materials[L]);
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    return mesh;
  }

  private drop(m: THREE.Mesh): void { this.scene.remove(m); m.geometry.dispose(); }
}

/** Links directed edges (pairs of local indices) into vertex chains, offset by `base`. */
function polylines(e: number[], base: number): number[][] {
  const next = new Map<number, number>(), hasPrev = new Set<number>();
  for (let k = 0; k < e.length; k += 2) { next.set(e[k], e[k + 1]); hasPrev.add(e[k + 1]); }
  const seen = new Set<number>(), out: number[][] = [];
  const walk = (s: number) => {
    const line = [s + base];
    seen.add(s);
    let v = s;
    while (next.has(v)) { v = next.get(v)!; if (seen.has(v)) { line.push(v + base); break; } seen.add(v); line.push(v + base); }
    if (line.length > 1) out.push(line);
  };
  for (const s of next.keys()) if (!hasPrev.has(s)) walk(s);   // open chains first, from their starts
  for (const s of next.keys()) if (!seen.has(s)) walk(s);      // then closed loops
  return out;
}

/** Arc-length parameter of the point on polyline `C` (with arc lengths `t`) closest to vertex `v`. */
function project(P: Float32Array, v: number, C: number[], t: number[]): number {
  const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2];
  let best = 0, bd = Infinity;
  for (let j = 0; j < C.length - 1; j++) {
    const a = C[j] * 3, b = C[j + 1] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], ll = ux * ux + uy * uy + uz * uz || 1;
    const k = Math.max(0, Math.min(1, ((px - P[a]) * ux + (py - P[a + 1]) * uy + (pz - P[a + 2]) * uz) / ll));
    const dx = P[a] + ux * k - px, dy = P[a + 1] + uy * k - py, dz = P[a + 2] + uz * k - pz, d = dx * dx + dy * dy + dz * dz;
    if (d < bd) { bd = d; best = t[j] + k * (t[j + 1] - t[j]); }
  }
  return best;
}
