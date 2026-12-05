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
interface Loop { p: number[]; n: number[]; c: number[]; e: number[]; /** 1 per block-face vertex */ k: number[] }

/** Gap counts for one strip (see Stitcher.audit). */
export interface StripAudit {
  /** Missing terrain edges within two coarse cells of the strip's ends (where seams meet at column corners). */
  missingAtEnds: number;
  /** Edges on block faces (level 0 only has blocks in its surface, so these rarely have a partner). */
  blockEdges: number; blockMissing: number;
  /** Terrain edges, of them steeper than 45 degrees, and the gaps (`where`: a few, as x, y, z, steep, on the coarse side). */
  edges: number; steepEdges: number; missing: number; steepMissing: number;
  openInside: number; steepOpenInside: number; runs: number; where: number[][];
}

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
        const mesh = this.strip(this.loop(r.meshes, fs, -Infinity, Infinity, alongX), this.loop(n.meshes, cs, lo, lo + s, alongX), r.L, [alongX ? 0 : 2, lo, lo + s]);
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

  /**
   * One border loop of a column in world space, keeping edges whose midpoint lies in [lo, hi) along the border.
   * Chunks stacked in the column overlap by a cell layer, so their shared border vertices are welded by position
   * and the seam between them, which each chunk reports as open in opposite directions, cancels out.
   */
  private loop(meshes: readonly THREE.Mesh[], side: number, lo: number, hi: number, alongX: boolean): Loop {
    const out: Loop = { p: [], n: [], c: [], e: [], k: [] }, weld = new Map<string, number>(), edges = new Map<string, [number, number]>();
    for (const m of meshes) {
      const sm = m.userData.seam as Seam | undefined;
      if (!sm) continue;
      const { v, e, step } = sm;
      const add = (i: number): number => {
        const o = i * 11, x = sm.ox + v[o] * step, y = sm.oy + v[o + 1] * step, z = sm.oz + v[o + 2] * step;
        const key = `${Math.round(x * 64)},${Math.round(y * 64)},${Math.round(z * 64)}`;
        let j = weld.get(key);
        if (j !== undefined) return j;
        j = out.p.length / 3;
        weld.set(key, j);
        out.p.push(x, y, z);
        out.n.push(v[o + 3], v[o + 4], v[o + 5]);
        out.c.push(v[o + 6], v[o + 7], v[o + 8], v[o + 9]);
        out.k.push(v[o + 10]);
        return j;
      };
      for (let k = 0; k < e.length; k += 3) {
        if (e[k] !== side) continue;
        const a = e[k + 1], b = e[k + 2];
        const mid = alongX ? sm.ox + (v[a * 11] + v[b * 11]) * 0.5 * step : sm.oz + (v[a * 11 + 2] + v[b * 11 + 2]) * 0.5 * step;
        if (mid < lo || mid >= hi) continue;
        const ia = add(a), ib = add(b);
        if (ia === ib) continue;
        if (edges.delete(`${ib},${ia}`)) continue;       // the same edge from the chunk above or below, reversed
        edges.set(`${ia},${ib}`, [ia, ib]);
      }
    }
    for (const [a, b] of edges.values()) out.e.push(a, b);
    return out;
  }

  /**
   * Joins two loops with a zipper: each loop's edges are linked into polylines, every coarse polyline is given
   * to the nearest fine one and projected onto it, and the two sides are walked in that common order, so every
   * gap between them is covered by exactly one triangle.
   */
  private strip(fine: Loop, coarse: Loop, L: number, span: [number, number, number]): THREE.Mesh {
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
    let runs = 0;
    const tri = (a: number, b: number, c: number) => { if (d2(a, c) < reach2 && d2(b, c) < reach2) idx.push(a, b, c); };
    // Each coarse piece goes to the fine polyline nearest to it (the coarse border can break where its surface
    // folds near the edge, so one fine polyline may face several pieces).
    const near = (A: number[], B: number[]) => {
      let sum = 0, n = 0;
      for (let k = 0; k < A.length; k += Math.max(1, A.length >> 2)) { let m = Infinity; for (const v of B) m = Math.min(m, d2(A[k], v)); sum += m; n++; }
      return sum / n;
    };
    const pieces: number[][][] = fl.map(() => []);
    // A closed loop with nothing facing it is a feature only one level resolves (a sliver of island rim): cap it.
    const cap = (V: number[]) => { if (V.length > 3 && V[0] === V[V.length - 1]) for (let k = 1; k + 2 < V.length; k++) idx.push(V[k + 1], V[k], V[0]); };
    for (const Cp of cl) {
      let bi = -1, bd = Infinity;
      fl.forEach((F, i) => { const d = near(Cp, F); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0 && Cp.length > 1 && bd < reach2) pieces[bi].push(Cp); else cap(Cp);
    }
    fl.forEach((F, fi) => {
      if (!pieces[fi].length) { cap(F); return; }
      if (F.length < 2) return;
      // Positions along the fine polyline: its own arc length, and each coarse vertex projected onto it. Pieces
      // run against the fine polyline (the borders face each other), so turn them round and order them.
      const ta = [0];
      for (let i = 1; i < F.length; i++) ta.push(ta[i - 1] + Math.sqrt(d2(F[i - 1], F[i])));
      const len = ta[ta.length - 1];
      const ordered = pieces[fi].map(Cp => {
        // A border plane through an island cuts it in a closed loop: open it at the vertex level with the fine
        // loop's start, and close it again at the fine loop's end.
        const closed = Cp.length > 2 && Cp[0] === Cp[Cp.length - 1];
        let v = closed ? Cp.slice(0, -1) : Cp.slice(), t = v.map(x => project(P, x, F, ta));
        let trend = 0;   // the direction it mostly runs in, ignoring the jump where a closed loop wraps
        for (let k = 0; k + 1 < t.length; k++) { const d = t[k + 1] - t[k]; if (Math.abs(d) < len / 2) trend += d; }
        const rev = trend < 0;
        if (rev) { v.reverse(); t.reverse(); }
        if (closed) {
          let k0 = 0;
          for (let k = 1; k < t.length; k++) if (t[k] < t[k0]) k0 = k;
          v = v.slice(k0).concat(v.slice(0, k0)); t = t.slice(k0).concat(t.slice(0, k0));
          v.push(v[0]); t.push(F[0] === F[F.length - 1] ? len : t[0]);
        }
        return { v, t, rev };
      }).sort((x, y) => x.t[0] - y.t[0]);
      // One coarse sequence; `kind[j]` says how to treat B[j] -> B[j+1]: 1 a real edge run backwards, 0 forwards,
      // 2 a bridge between pieces (filled from the fine side, oriented like the piece before it).
      const B: number[] = [], tb: number[] = [], kind: number[] = [];
      for (const pc of ordered) {
        if (B.length) kind.push(2);
        for (let j = 0; j < pc.v.length; j++) { B.push(pc.v[j]); tb.push(pc.t[j]); if (j < pc.v.length - 1) kind.push(pc.rev ? 1 : 0); }
      }
      let lastRev = ordered[0].rev, i = 0, j = 0;
      const before = idx.length;
      while (i < F.length - 1 || j < B.length - 1) {
        if (j >= B.length - 1 || (i < F.length - 1 && ta[i + 1] <= tb[j + 1])) {
          tri(F[i + 1], F[i], B[j]); i++;                                         // fine edge F[i] -> F[i+1]
        } else {
          const k = kind[j] === 2 ? (lastRev ? 1 : 0) : kind[j];
          if (kind[j] !== 2) lastRev = kind[j] === 1;
          if (k === 1) tri(B[j], B[j + 1], F[i]); else tri(B[j + 1], B[j], F[i]);   // coarse edge in its own direction
          j++;
        }
      }
      if (idx.length > before) runs++;
    });
    const audit = this.audit(P, fine.k.concat(coarse.k), fine.e, coarse.e, nf, idx, runs, span, (2 << L) * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('nrm', new THREE.BufferAttribute(N, 3, true));
    g.setAttribute('col', new THREE.BufferAttribute(C, 4, true));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.materials[L]);
    mesh.userData.audit = audit;
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    return mesh;
  }

  /**
   * Checks a strip for gaps: border edges no triangle uses, and edges inside the strip used by one triangle only
   * (beyond the two that end each zipped run). Block-face edges, and terrain edges steeper than 45 degrees (the
   * seam running up a wall), are counted separately; the first few gaps are located.
   */
  private audit(P: Float32Array, blk: number[], fe: number[], ce: number[], nf: number, idx: number[], runs: number, span: [number, number, number], near: number): StripAudit {
    const key = (a: number, b: number) => a < b ? a * 1048576 + b : b * 1048576 + a;
    const use = new Map<number, number>();
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const q = key(idx[t + k], idx[t + (k + 1) % 3]); use.set(q, (use.get(q) || 0) + 1); }
    const steep = (a: number, b: number) => Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) > Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]);
    const out: StripAudit = { missingAtEnds: 0, blockEdges: 0, blockMissing: 0, edges: 0, steepEdges: 0, missing: 0, steepMissing: 0, openInside: 0, steepOpenInside: 0, runs, where: [] };
    const border = new Set<number>();
    const check = (e: number[], base: number) => {
      for (let k = 0; k < e.length; k += 2) {
        const a = base + e[k], b = base + e[k + 1], bl = blk[a] || blk[b], st = !bl && steep(a, b), miss = !use.get(key(a, b));
        border.add(key(a, b));
        if (bl) { out.blockEdges++; if (miss) out.blockMissing++; continue; }
        out.edges++; if (st) out.steepEdges++;
        if (miss) { out.missing++; const t = (P[a * 3 + span[0]] + P[b * 3 + span[0]]) / 2; if (Math.min(t - span[1], span[2] - t) < near) out.missingAtEnds++; if (st) out.steepMissing++; if (out.where.length < 4) out.where.push([P[a * 3], P[a * 3 + 1], P[a * 3 + 2], st ? 1 : 0, base ? 1 : 0].map(Math.round)); }
      }
    };
    check(fe, 0); check(ce, nf);
    for (const [q, n] of use) {
      if (n !== 1 || border.has(q)) continue;
      const a = Math.floor(q / 1048576), b = q - a * 1048576;
      if (blk[a] || blk[b]) continue;
      out.openInside++; if (steep(a, b)) out.steepOpenInside++;
    }
    return out;
  }

  /** Gap counts over all strips drawn now. */
  auditAll(): StripAudit & { strips: number } {
    const sum: StripAudit & { strips: number } = { strips: 0, missingAtEnds: 0, blockEdges: 0, blockMissing: 0, edges: 0, steepEdges: 0, missing: 0, steepMissing: 0, openInside: 0, steepOpenInside: 0, runs: 0, where: [] };
    for (const s of this.strips.values()) {
      const a = s.mesh.userData.audit as StripAudit;
      sum.strips++;
      sum.missingAtEnds += a.missingAtEnds; sum.blockEdges += a.blockEdges; sum.blockMissing += a.blockMissing;
      sum.edges += a.edges; sum.steepEdges += a.steepEdges; sum.missing += a.missing; sum.steepMissing += a.steepMissing;
      sum.openInside += a.openInside; sum.steepOpenInside += a.steepOpenInside; sum.runs += a.runs;
      for (const w of a.where) if (sum.where.length < 40) sum.where.push(w);
    }
    return sum;
  }

  /** The strips with their audits, for locating seams. */
  stripAudits(): Array<{ key: string; audit: StripAudit; center: number[] }> {
    return [...this.strips].map(([key, s]) => {
      const c = s.mesh.geometry.boundingSphere!.center;
      return { key, audit: s.mesh.userData.audit as StripAudit, center: [c.x, c.y, c.z].map(Math.round) };
    });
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
