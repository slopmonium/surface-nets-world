// Stitched seams, the alternative to skirts: where a drawn column meets a coarser one, a strip of triangles joins
// the two meshes' open borders, and where seams meet at a column corner a patch fills what is left, so the
// surface is closed instead of having its cracks hidden.
//
// Same-level neighbours need nothing: chunks overlap by one cell layer, so their border vertices coincide. Across a
// level change the two borders lie side by side, the coarse one always farther in once it hides the cell layer
// that overlaps a finer neighbour on its -x or -z side. Each border is linked into polylines and the two are
// zipped in a common order; whatever closed loop the zip leaves open (a building that only level 0 has, cut by the
// seam) is filled. Corners are closed by cancelling every matched edge round the corner and filling the closed
// loops that remain. Vertices are welded by exact position on the 1/512-block grid chunk vertices lie on.
//
// Strips and patches are rebuilt on the main thread when the drawn columns change, only where their inputs
// changed, and all of a level's are drawn as one mesh.
import * as THREE from 'three';
import { columnKey, type ColumnRecord } from '../streaming/ColumnCache';
import { MAX_LEVELS } from '../streaming/LodSelector';

/** The layer-hiding part of the mesh factory. */
export interface LayerControl {
  setLayers(meshes: readonly THREE.Mesh[], hideX: boolean, hideZ: boolean): void;
  setSkirts(meshes: readonly THREE.Mesh[], on: boolean): void;
}

/** Side bits of a seam edge's flags (see SurfaceNetsMesher.seamEdges). */
const SIDE = { XLO: 16, XHI: 32, ZLO: 64, ZHI: 128 } as const;
const BLOCK = 256;
const SIDE_INDEX: Record<number, number> = { 16: 0, 32: 1, 64: 2, 128: 3 };

/**
 * A chunk mesh's seam edges (SurfaceNetsMesher.seamEdges) with their ends' world x, z; the edges on each side; and
 * all of them bucketed on a G x G grid by their first end, for box queries round corners.
 */
interface SeamData { e: Uint16Array; xz: Float64Array; side: Uint32Array[]; x0: number; z0: number; cell: number; start: Uint32Array; items: Uint32Array }
const G = 8;
const seamCache = new WeakMap<Uint16Array, SeamData>();
function seamData(m: THREE.Mesh): SeamData | null {
  const e = m.userData.seam as Uint16Array | undefined;
  if (!e) return null;
  let d = seamCache.get(e);
  if (d) return d;
  const pos = m.geometry.attributes.position.array as Uint16Array, sc = m.scale.x, n = e.length / 3;
  const xz = new Float64Array(n * 4), side: number[][] = [[], [], [], []];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let k = 0; k < n; k++) {
    const a = e[k * 3], b = e[k * 3 + 1], f = e[k * 3 + 2], o = k * 4;
    xz[o] = m.position.x + pos[a * 3] * sc; xz[o + 1] = m.position.z + pos[a * 3 + 2] * sc;
    xz[o + 2] = m.position.x + pos[b * 3] * sc; xz[o + 3] = m.position.z + pos[b * 3 + 2] * sc;
    x0 = Math.min(x0, xz[o]); z0 = Math.min(z0, xz[o + 1]); x1 = Math.max(x1, xz[o]); z1 = Math.max(z1, xz[o + 1]);
    for (let i = 0; i < 4; i++) if (f & 16 << i) side[i].push(k);
  }
  const cell = Math.max(x1 - x0, z1 - z0, 1e-6) / G * (1 + 1e-9);
  const bucket = (k: number) => Math.min(G - 1, Math.floor((xz[k * 4] - x0) / cell)) * G + Math.min(G - 1, Math.floor((xz[k * 4 + 1] - z0) / cell));
  const start = new Uint32Array(G * G + 1), items = new Uint32Array(n);
  for (let k = 0; k < n; k++) start[bucket(k) + 1]++;
  for (let i = 0; i < G * G; i++) start[i + 1] += start[i];
  const fill = start.slice(0, G * G);
  for (let k = 0; k < n; k++) items[fill[bucket(k)]++] = k;
  d = { e, xz, side: side.map(l => Uint32Array.from(l)), x0, z0, cell, start, items };
  seamCache.set(e, d);
  return d;
}

/** Gap counts for one strip (see Stitcher.audit). */
export interface StripAudit {
  /** Missing terrain edges within two coarse cells of the strip's ends (left to the corner patches). */
  missingAtEnds: number;
  /** Edges on block faces (level 0 only has blocks in its surface, so these rarely have a partner). */
  blockEdges: number; blockMissing: number;
  /** Terrain edges, of them steeper than 45 degrees, and the gaps (`where`: a few, as x, y, z, steep, on the coarse side). */
  edges: number; steepEdges: number; missing: number; steepMissing: number;
  /** Holes left by the zipper and filled. */
  filled: number;
  runs: number; where: number[][];
}

/** Triangles in world space with the terrain shader's attributes. */
interface Piece { L: number; P: Float32Array; N: Int8Array; C: Uint8Array; idx: Uint32Array }
interface Strip extends Piece { /** exact positions, for welding into corner patches */ W: number[]; sig: string; audit: StripAudit; used: boolean; fine: ColumnRecord; coarse: ColumnRecord }
interface Patch extends Piece { sig: string; used: boolean; filled: number; /** chains near the corner left open (diagnostics) */ left: number[][][]; T: number[][] }

/**
 * Vertices welded by exact position, with their normals, colours and block flags. Chunk vertices lie on a grid of
 * 1/512 block (finer at no level), so positions are compared as integers on that grid: two vertices a hair apart
 * stay two. Chunks stacked in a column share their overlap layer's vertices exactly, so welding joins their borders.
 */
class Welder {
  readonly p: number[] = []; readonly n: number[] = []; readonly c: number[] = []; readonly k: number[] = [];
  private readonly head = new Map<number, number>();
  private readonly chain: number[] = [];
  private readonly q: number[] = [];
  constructor(private readonly x0: number, private readonly z0: number) {}

  /** Index of the vertex at (x, y, z), or -1 after reserving one there (the caller pushes its attributes). */
  private find(x: number, y: number, z: number): number {
    const xi = Math.round((x - this.x0) * 512), yi = Math.round(y * 512), zi = Math.round((z - this.z0) * 512);
    const h = (Math.imul(xi, 73856093) ^ Math.imul(yi, 19349663) ^ Math.imul(zi, 83492791)) | 0;
    const first = this.head.get(h);
    for (let j = first ?? -1; j >= 0; j = this.chain[j]) if (this.q[j * 3] === xi && this.q[j * 3 + 1] === yi && this.q[j * 3 + 2] === zi) return j;
    const j = this.p.length / 3;
    this.chain.push(first ?? -1); this.head.set(h, j); this.q.push(xi, yi, zi);
    this.p.push(x, y, z); this.k.push(0);
    return -1 - j;
  }

  /** Index of chunk vertex `i` of `m` (world position from the mesh's transform). */
  add(m: THREE.Mesh, i: number, block: boolean): number {
    const g = m.geometry, pos = g.attributes.position.array as Uint16Array, sc = m.scale.x, o = i * 3;
    let j = this.find(m.position.x + pos[o] * sc, m.position.y + pos[o + 1] * sc, m.position.z + pos[o + 2] * sc);
    if (j < 0) {
      j = -1 - j;
      const nrm = g.attributes.nrm.array as Int8Array, col = g.attributes.col.array as Uint8Array;
      this.n.push(nrm[o], nrm[o + 1], nrm[o + 2]);
      this.c.push(col[i * 4], col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3]);
    }
    if (block) this.k[j] = 1;
    return j;
  }

  /** Index of vertex `v` of a strip (exact positions `W`, raw normals and colours). */
  addRaw(W: number[], N: Int8Array, C: Uint8Array, v: number): number {
    let j = this.find(W[v * 3], W[v * 3 + 1], W[v * 3 + 2]);
    if (j < 0) {
      j = -1 - j;
      this.n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
      this.c.push(C[v * 4], C[v * 4 + 1], C[v * 4 + 2], C[v * 4 + 3]);
    }
    return j;
  }
  get count(): number { return this.p.length / 3; }
}

/** Directed edges with matched pairs (a->b and b->a) cancelled. */
class EdgeSet {
  /** Net uses of each directed edge: a use of b→a cancels one of a→b, so edges shared by 3 or more triangles work. */
  private readonly m = new Map<number, number>();
  add(a: number, b: number): void {
    if (a === b) return;
    const back = b * 1048576 + a, n = this.m.get(back);
    if (n !== undefined) { if (n > 1) this.m.set(back, n - 1); else this.m.delete(back); return; }
    const k = a * 1048576 + b;
    this.m.set(k, (this.m.get(k) || 0) + 1);
  }
  /** As a flat [a, b, a, b, ...] list, an edge used twice listed twice. */
  list(): number[] {
    const out: number[] = [];
    for (const [k, n] of this.m) { const a = Math.floor(k / 1048576); for (let i = 0; i < n; i++) out.push(a, k - a * 1048576); }
    return out;
  }
}

/** Hiding combination of a column: 0 none, 1 -x layer, 2 -z layer, 3 both. */
type Combo = number;

export class Stitcher {
  private on = false;
  private sig = -1;
  private readonly strips = new Map<string, Strip>();
  private readonly patches = new Map<string, Patch>();
  private readonly drawn = new Map<number, THREE.Mesh>();
  private readonly levelTris = new Map<number, number>();
  /** Levels whose merged mesh must be rebuilt. */
  private readonly dirty = new Set<number>();
  /** Stats: strips, corner patches, triangles and meshes drawn, and the main-thread time of rebuilds. */
  count = 0; patchCount = 0; tris = 0; meshes = 0; lastMs = 0; totalMs = 0; rebuilds = 0; maxMs = 0;
  /** Level jumps of more than one in the last rebuild (stitched like any other). */
  multiLevel = 0;
  /** Corner patches that needed the wide box, in all. */
  widened = 0;

  constructor(private readonly scene: THREE.Scene, private readonly materials: readonly THREE.Material[], private readonly S: number,
              private readonly layers: LayerControl) {}

  get enabled(): boolean { return this.on; }

  /** Switches between stitched seams and skirts; `all` are all cached columns, to reset their draw ranges. */
  setEnabled(on: boolean, all: Iterable<ColumnRecord>, skirts: boolean): void {
    this.on = on;
    this.sig = -1;
    if (!on) {
      this.strips.clear(); this.patches.clear();
      this.dirty.clear(); this.redraw(true);
      this.count = this.patchCount = this.tris = 0;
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
    // Which low layers each column hides: those overlapping a finer neighbour on its -x / -z side.
    const combo = new Map<ColumnRecord, Combo>();
    const seams: Array<[ColumnRecord, ColumnRecord, number]> = [];   // fine, coarse, fine side
    this.multiLevel = 0;
    for (const r of drawn) {
      const s = S << r.L, x0 = r.cx * s, z0 = r.cz * s;
      const probes: Array<[number, number, number]> = [
        [x0 - 0.5, z0 + s / 2, SIDE.XLO], [x0 + s + 0.5, z0 + s / 2, SIDE.XHI], [x0 + s / 2, z0 - 0.5, SIDE.ZLO], [x0 + s / 2, z0 + s + 0.5, SIDE.ZHI]];
      for (const [px, pz, side] of probes) {
        const n = find(px, pz);
        if (!n || n.L <= r.L) continue;
        if (n.L > r.L + 1) this.multiLevel++;
        if (side === SIDE.XHI) combo.set(n, (combo.get(n) || 0) | 1);
        if (side === SIDE.ZHI) combo.set(n, (combo.get(n) || 0) | 2);
        seams.push([r, n, side]);
      }
    }
    const comboOf = (r: ColumnRecord) => combo.get(r) || 0;
    const ident = (r: ColumnRecord) => `${columnKey(r.L, r.cx, r.cz)}.${r.meshes.length ? r.meshes[0].id : 0}.${comboOf(r)}`;

    for (const s of this.strips.values()) s.used = false;
    for (const p of this.patches.values()) p.used = false;
    for (const [r, n, side] of seams) {
      const key = `${columnKey(r.L, r.cx, r.cz)}:${side}`, sig = `${ident(r)}|${ident(n)}`;
      const old = this.strips.get(key);
      if (old && old.sig === sig) { old.used = true; continue; }
      if (old) this.dirty.add(old.L);
      this.strips.set(key, this.strip(r, n, side, comboOf(r), comboOf(n), sig));
      this.dirty.add(r.L);
    }
    // Corners where levels differ.
    const corners = new Set<string>();
    for (const r of drawn) {
      const s = S << r.L;
      for (const [X, Z] of [[r.cx * s, r.cz * s], [r.cx * s + s, r.cz * s], [r.cx * s, r.cz * s + s], [r.cx * s + s, r.cz * s + s]]) {
        const ck = `${X},${Z}`;
        if (corners.has(ck)) continue;
        corners.add(ck);
        const T = [...new Set([find(X - 0.5, Z - 0.5), find(X + 0.5, Z - 0.5), find(X - 0.5, Z + 0.5), find(X + 0.5, Z + 0.5)])].filter((c): c is ColumnRecord => !!c);
        if (T.every(c => c.L === T[0].L)) continue;
        T.sort((a, b) => columnKey(a.L, a.cx, a.cz) - columnKey(b.L, b.cx, b.cz));
        const sig = T.map(ident).join('|'), old = this.patches.get(ck);
        if (old && old.sig === sig) { old.used = true; continue; }
        if (old) this.dirty.add(old.L);
        const p = this.patch(X, Z, T, comboOf, sig);
        this.patches.set(ck, p);
        this.dirty.add(p.L);
      }
    }
    for (const [k, s] of this.strips) if (!s.used) { this.strips.delete(k); this.dirty.add(s.L); }
    for (const [k, p] of this.patches) if (!p.used) { this.patches.delete(k); this.dirty.add(p.L); }
    if (this.dirty.size) this.redraw();
    this.count = this.strips.size; this.patchCount = this.patches.size;
    for (const r of drawn) { const c = comboOf(r); this.layers.setLayers(r.meshes, (c & 1) !== 0, (c & 2) !== 0); }
  }

  /** Redraws the strips and patches of each changed level as one merged mesh; `all` redraws every level. */
  private redraw(all = false): void {
    const levels = all ? new Set([...this.drawn.keys(), ...[...this.strips.values(), ...this.patches.values()].map(p => p.L)]) : new Set(this.dirty);
    this.dirty.clear();
    const byLevel = new Map<number, Piece[]>();
    for (const L of levels) {
      const m = this.drawn.get(L);
      if (m) { this.scene.remove(m); m.geometry.dispose(); this.drawn.delete(L); this.levelTris.delete(L); }
      byLevel.set(L, []);
    }
    for (const p of [...this.strips.values(), ...this.patches.values()]) if (p.idx.length && levels.has(p.L)) byLevel.get(p.L)!.push(p);
    for (const [L, list] of byLevel) {
      if (!list.length) continue;
      let nv = 0, ni = 0;
      for (const p of list) { nv += p.P.length / 3; ni += p.idx.length; }
      const P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), C = new Uint8Array(nv * 4), I = new Uint32Array(ni);
      let v = 0, i = 0;
      for (const p of list) {
        P.set(p.P, v * 3); N.set(p.N, v * 3); C.set(p.C, v * 4);
        for (let k = 0; k < p.idx.length; k++) I[i + k] = p.idx[k] + v;
        v += p.P.length / 3; i += p.idx.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('nrm', new THREE.BufferAttribute(N, 3, true));
      g.setAttribute('col', new THREE.BufferAttribute(C, 4, true));
      g.setIndex(new THREE.BufferAttribute(I, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.materials[L]);
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      this.drawn.set(L, mesh);
      this.levelTris.set(L, ni / 3);
    }
    let tris = 0;
    for (const t of this.levelTris.values()) tris += t;
    this.tris = tris; this.meshes = this.drawn.size;
  }

  /**
   * A column's open border edges for its hiding combination: those on `side` (whole length, or with their
   * midpoint in [lo, hi) along it), or with `box` [x0, z0, x1, z1] every one with both ends inside.
   */
  private edges(r: ColumnRecord, c: Combo, w: Welder, out: EdgeSet, side: number, along?: { x: boolean; lo: number; hi: number }, box?: number[]): void {
    for (const m of r.meshes) {
      const sd = seamData(m);
      if (!sd) continue;
      const { e, xz } = sd;
      const take = (k: number) => {
        const f = e[k * 3 + 2], o = k * 4;
        if (!(f & 1 << c)) return;
        if (along) { const t = along.x ? (xz[o] + xz[o + 2]) / 2 : (xz[o + 1] + xz[o + 3]) / 2; if (t < along.lo || t >= along.hi) return; }
        if (box && !(xz[o] >= box[0] && xz[o] <= box[2] && xz[o + 1] >= box[1] && xz[o + 1] <= box[3] && xz[o + 2] >= box[0] && xz[o + 2] <= box[2] && xz[o + 3] >= box[1] && xz[o + 3] <= box[3])) return;
        const bl = (f & BLOCK) !== 0;
        out.add(w.add(m, e[k * 3], bl), w.add(m, e[k * 3 + 1], bl));
      };
      if (side) { for (const k of sd.side[SIDE_INDEX[side]]) take(k); continue; }
      if (!box) { for (let k = 0; k < e.length / 3; k++) take(k); continue; }
      // Only the buckets the box overlaps.
      const i0 = Math.max(0, Math.floor((box[0] - sd.x0) / sd.cell)), i1 = Math.min(G - 1, Math.floor((box[2] - sd.x0) / sd.cell));
      const j0 = Math.max(0, Math.floor((box[1] - sd.z0) / sd.cell)), j1 = Math.min(G - 1, Math.floor((box[3] - sd.z0) / sd.cell));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let q = sd.start[i * G + j]; q < sd.start[i * G + j + 1]; q++) take(sd.items[q]);
    }
  }



  /**
   * The strip between fine column `r` and its coarser neighbour `n` across `side` of `r`. Each border's edges are
   * linked into polylines, every coarse polyline is given to the nearest fine one and projected onto it, and the
   * two are walked in that common order, so every gap between them is covered by exactly one triangle.
   */
  private strip(r: ColumnRecord, n: ColumnRecord, side: number, cr: Combo, cn: Combo, sig: string): Strip {
    const S = this.S, s = S << r.L, x0 = r.cx * s, z0 = r.cz * s, alongX = side === SIDE.ZLO || side === SIDE.ZHI;
    const opposite = side === SIDE.XLO ? SIDE.XHI : side === SIDE.XHI ? SIDE.XLO : side === SIDE.ZLO ? SIDE.ZHI : SIDE.ZLO;
    const lo = alongX ? x0 : z0;
    const wf = new Welder(x0 - 1024, z0 - 1024), wc = new Welder(x0 - 1024, z0 - 1024), ef = new EdgeSet(), ec = new EdgeSet();
    this.edges(r, cr, wf, ef, side);
    this.edges(n, cn, wc, ec, opposite, { x: alongX, lo, hi: lo + s });
    const nf = wf.count, P = new Float32Array((nf + wc.count) * 3);
    P.set(wf.p); P.set(wc.p, nf * 3);
    const fe = ef.list(), ce = ec.list();
    const fl = polylines(fe, 0), cl = polylines(ce, nf);
    const reach2 = ((2 << r.L) * 3) ** 2;   // ignore partners farther than a few coarse cells (other islands, cliffs)
    const d2 = (a: number, b: number) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
    const idx: number[] = [];
    let runs = 0;
    // How far apart two vertices are for pairing: a building's face (block vertices, level 0 only) may stand far
    // above or below the coarse ground it closes against, so height does not count there.
    const blk = (v: number) => v < nf ? wf.k[v] : wc.k[v - nf];
    const reach = (a: number, b: number) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2 + (blk(a) || blk(b) ? 0 : (P[a * 3 + 1] - P[b * 3 + 1]) ** 2);
    const tri = (a: number, b: number, c: number) => { if (reach(a, c) < reach2 && reach(b, c) < reach2) idx.push(a, b, c); };
    const near = (A: number[], B: number[]) => {
      let sum = 0, k2 = 0;
      for (let k = 0; k < A.length; k += Math.max(1, A.length >> 2)) { let m = Infinity; for (const v of B) m = Math.min(m, reach(A[k], v)); sum += m; k2++; }
      return sum / k2;
    };
    // Each coarse piece goes to the fine polyline nearest to it (the coarse border can break where its surface
    // folds near the edge, so one fine polyline may face several pieces). A closed loop with nothing facing it is
    // a feature only one level resolves (a sliver of island rim): it is capped.
    const pieces: number[][][] = fl.map(() => []);
    for (const Cp of cl) {
      let bi = -1, bd = Infinity;
      fl.forEach((F, i) => { const d = near(Cp, F); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0 && Cp.length > 1 && bd < reach2) pieces[bi].push(Cp); else cap(Cp, idx);
    }
    fl.forEach((F, fi) => {
      if (!pieces[fi].length) { cap(F, idx); return; }
      if (F.length < 2) return;
      // Positions along the fine polyline: its own arc length, and each coarse vertex projected onto it. Pieces
      // run against the fine polyline (the borders face each other), so turn them round and order them.
      let ta = [0];
      for (let i = 1; i < F.length; i++) ta.push(ta[i - 1] + Math.sqrt(d2(F[i - 1], F[i])));
      const len = ta[ta.length - 1];
      const loopPair = F.length > 3 && F[0] === F[F.length - 1] && pieces[fi].length === 1 && pieces[fi][0].length > 3 && pieces[fi][0][0] === pieces[fi][0][pieces[fi][0].length - 1];
      // Two closed loops (a border plane through an island at both levels) can differ a lot in shape, the coarse
      // island being thinner, so projection would fold. Order both by angle round their own centres instead.
      const angled = loopPair ? angles(P, F, pieces[fi][0], alongX ? 0 : 2) : null;
      if (angled) ta = angled.ta;
      const ordered = angled ? [angled.coarse] : pieces[fi].map(Cp => {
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
    // Holes the zipper left: what stays open of both borders and the strip's triangles. A closed loop is a hole
    // (a building only level 0 has, cut by the seam); fill it. Open chains run off the strip's ends, to the corners.
    const W = wf.p.concat(wc.p), Nn = wf.n.concat(wc.n), Cn = wf.c.concat(wc.c), es = new EdgeSet();
    for (let k = 0; k < fe.length; k += 2) es.add(fe[k], fe[k + 1]);
    for (let k = 0; k < ce.length; k += 2) es.add(nf + ce[k], nf + ce[k + 1]);
    for (let t = 0; t < idx.length; t += 3) { es.add(idx[t], idx[t + 1]); es.add(idx[t + 1], idx[t + 2]); es.add(idx[t + 2], idx[t]); }
    let filled = 0;
    for (const V of polylines(es.list(), 0, true)) if (V.length > 3 && V[0] === V[V.length - 1]) { fan(V, W, Nn, Cn, idx); filled++; }
    const k = wf.k.concat(wc.k), PW = Float32Array.from(W);
    const audit = audit_(PW, k, fe, ce, nf, idx, runs, [alongX ? 0 : 2, lo, lo + s], (2 << r.L) * 2);
    audit.filled = filled;
    return { L: r.L, P: PW, W, N: toN(Nn), C: Uint8Array.from(Cn), idx: Uint32Array.from(idx), sig, audit, used: true, fine: r, coarse: n };
  }

  /**
   * The patch for the corner at (X, Z) touched by columns `T` of different levels: every open edge there (the
   * columns' borders and the strips' triangles), with matched pairs cancelled, leaves the loops round the holes,
   * and each closed loop near the corner is filled with a fan from its centre.
   */
  private patch(X: number, Z: number, T: ColumnRecord[], comboOf: (r: ColumnRecord) => Combo, sig: string, wide = false): Patch {
    // The box reaches a few coarse cells. Where something near the corner is left open (a hole reaching farther, such
    // as a building cut by a level-0 seam) it is widened to 24 blocks; that stays well under the 32 blocks to the next
    // corner, so no loop is filled by two patches.
    const step = Math.max(...T.map(c => 1 << c.L)), R = wide ? Math.max(3 * step, 24) : 3 * step, inner = 1.5 * step;
    const w = new Welder(X - 1024, Z - 1024), es = new EdgeSet(), box = [X - R, Z - R, X + R, Z + R];
    for (const c of T) this.edges(c, comboOf(c), w, es, 0, undefined, box);
    // Strip triangles round the corner, welded in with the columns' vertices (strip vertices are column vertices).
    const inBox = (P: Float32Array, v: number) => Math.abs(P[v * 3] - X) <= R && Math.abs(P[v * 3 + 2] - Z) <= R;
    for (const s of this.strips.values()) {
      if (!T.includes(s.fine) || !T.includes(s.coarse)) continue;
      const map = new Map<number, number>(), id = (v: number) => { let j = map.get(v); if (j === undefined) map.set(v, j = w.addRaw(s.W, s.N, s.C, v)); return j; };
      for (let t = 0; t < s.idx.length; t += 3) {
        const a = s.idx[t], b = s.idx[t + 1], c = s.idx[t + 2];
        if (!inBox(s.P, a) || !inBox(s.P, b) || !inBox(s.P, c)) continue;
        const A = id(a), B = id(b), C = id(c);
        es.add(A, B); es.add(B, C); es.add(C, A);
      }
    }
    // What is left: open chains running out of the box, and the loops round holes. Fill the loops near the corner.
    const idx: number[] = [], loops = polylines(es.list(), 0, true);
    let filled = 0;
    const P = w.p, N = w.n, C = w.c;
    const left: number[][][] = [];
    for (const V of loops) {
      // Loops that pass near the corner are this patch's; others belong to the strips or another corner.
      if (!V.some(v => Math.abs(P[v * 3] - X) < inner && Math.abs(P[v * 3 + 2] - Z) < inner)) continue;
      if (V.length < 4 || V[0] !== V[V.length - 1]) {
        if (!wide && 3 * step < 24) { this.widened++; return this.patch(X, Z, T, comboOf, sig, true); }
        left.push(V.map(v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]].map(q => Math.round(q * 10) / 10)));
        continue;
      }
      fan(V, P, N, C, idx);
      filled++;
    }
    return { L: Math.min(...T.map(c => c.L)), P: Float32Array.from(P), N: Int8Array.from(N.map(Math.round)), C: Uint8Array.from(C.map(Math.round)), idx: Uint32Array.from(idx), sig, used: true, filled, left, T: T.map(c => [c.L, c.cx, c.cz, comboOf(c)]) };
  }

  /** Gap counts over all strips drawn now. */
  auditAll(): StripAudit & { strips: number; patches: number; holes: number } {
    const sum = { strips: 0, holes: 0, patches: this.patches.size, filled: 0, missingAtEnds: 0, blockEdges: 0, blockMissing: 0, edges: 0, steepEdges: 0, missing: 0, steepMissing: 0, runs: 0, where: [] as number[][] };
    for (const p of this.patches.values()) sum.filled += p.filled;
    for (const s of this.strips.values()) {
      const a = s.audit;
      sum.strips++; sum.holes += a.filled;
      sum.missingAtEnds += a.missingAtEnds; sum.blockEdges += a.blockEdges; sum.blockMissing += a.blockMissing;
      sum.edges += a.edges; sum.steepEdges += a.steepEdges; sum.missing += a.missing; sum.steepMissing += a.steepMissing; sum.runs += a.runs;
      for (const w of a.where) if (sum.where.length < 40) sum.where.push(w);
    }
    return sum;
  }

  /** The strips with their audits and centres, for locating seams. */
  stripAudits(): Array<{ key: string; audit: StripAudit; center: number[] }> {
    return [...this.strips].map(([key, s]) => {
      let x = 0, y = 0, z = 0;
      const n = s.P.length / 3 || 1;
      for (let i = 0; i < s.P.length; i += 3) { x += s.P[i]; y += s.P[i + 1]; z += s.P[i + 2]; }
      return { key, audit: s.audit, center: [x / n, y / n, z / n].map(Math.round) };
    });
  }

  /** Corner patches that left chains open near their corner (diagnostics). */
  openCorners(): Array<{ corner: string; T: number[][]; left: number[][][] }> {
    return [...this.patches].filter(([, p]) => p.left.length).map(([corner, p]) => ({ corner, T: p.T, left: p.left }));
  }

  /** Every stitch triangle in world space (for checking that the surface is closed). */
  triangles(): Array<{ P: Float32Array; idx: Uint32Array }> {
    return [...this.strips.values(), ...this.patches.values()].map(p => ({ P: p.P, idx: p.idx }));
  }
}

/**
 * Angle parameters for a fine closed loop `F` and a coarse one `Cl` (first vertex repeated last), in the border
 * plane (`u` the coordinate along the border, y up): the fine loop's unwrapped angle from its first vertex, and the
 * coarse loop turned to run the same way, opened at the vertex just past the fine start and closed one turn on.
 */
function angles(P: Float32Array, F: number[], Cl: number[], u: number): { ta: number[]; coarse: { v: number[]; t: number[]; rev: boolean } } {
  const centre = (V: number[]) => { let a = 0, b = 0; for (let k = 0; k < V.length - 1; k++) { a += P[V[k] * 3 + u]; b += P[V[k] * 3 + 1]; } return [a / (V.length - 1), b / (V.length - 1)]; };
  const ang = (V: number[], c: number[]) => V.map(v => Math.atan2(P[v * 3 + 1] - c[1], P[v * 3 + u] - c[0]));
  const unwrap = (a: number[]) => { const o = [a[0]]; for (let k = 1; k < a.length; k++) { let d = a[k] - a[k - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; o.push(o[k - 1] + d); } return o; };
  const fa = unwrap(ang(F, centre(F)));
  const sign = fa[fa.length - 1] >= fa[0] ? 1 : -1;            // run the fine loop's way, with angles increasing
  const ta = fa.map(a => (a - fa[0]) * sign);
  let v = Cl.slice(0, -1);
  const ca0 = unwrap(ang(Cl, centre(Cl)));
  const rev = (ca0[ca0.length - 1] - ca0[0]) * sign < 0;
  if (rev) v.reverse();
  const cc = centre(Cl), TWO = 2 * Math.PI;
  let t = ang(v, cc).map(a => (((a - fa[0]) * sign) % TWO + TWO) % TWO);
  let k0 = 0;
  for (let k = 1; k < t.length; k++) if (t[k] < t[k0]) k0 = k;
  v = v.slice(k0).concat(v.slice(0, k0)); t = t.slice(k0).concat(t.slice(0, k0));
  for (let k = 1; k < t.length; k++) while (t[k] < t[k - 1]) t[k] += TWO;   // keep it rising
  v.push(v[0]); t.push(t[0] + TWO);
  return { ta, coarse: { v, t, rev } };
}

/** Fills closed loop `V` (start repeated at the end) with a fan from a new vertex at its centre. */
function fan(V: number[], P: number[], N: number[], C: number[], idx: number[]): void {
  const m = V.length - 1, c = P.length / 3;
  let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0;
  const col = [0, 0, 0, 0];
  for (let k = 0; k < m; k++) {
    const v = V[k];
    x += P[v * 3]; y += P[v * 3 + 1]; z += P[v * 3 + 2];
    nx += N[v * 3]; ny += N[v * 3 + 1]; nz += N[v * 3 + 2];
    for (let q = 0; q < 4; q++) col[q] += C[v * 4 + q];
  }
  const nl = Math.hypot(nx, ny, nz) || 1;
  P.push(x / m, y / m, z / m); N.push(Math.round(nx / nl * 127), Math.round(ny / nl * 127), Math.round(nz / nl * 127)); C.push(...col.map(q => Math.round(q / m)));
  for (let k = 0; k < m; k++) idx.push(V[k + 1], V[k], c);
}

/** Fan-fills a closed polyline (first vertex repeated last) from its first vertex. */
function cap(V: number[], idx: number[]): void {
  if (V.length > 3 && V[0] === V[V.length - 1]) for (let k = 1; k + 2 < V.length; k++) idx.push(V[k + 1], V[k], V[0]);
}

const toN = (n: number[]) => Int8Array.from(n);

/**
 * Checks a strip for gaps: border edges no triangle uses. Block-face edges, and terrain edges steeper than 45
 * degrees (the seam running up a wall), are counted separately; the first few gaps are located.
 */
function audit_(P: Float32Array, blk: number[], fe: number[], ce: number[], nf: number, idx: number[], runs: number, span: [number, number, number], near: number): StripAudit {
  const key = (a: number, b: number) => a < b ? a * 1048576 + b : b * 1048576 + a;
  const use = new Set<number>();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) use.add(key(idx[t + k], idx[t + (k + 1) % 3]));
  const steep = (a: number, b: number) => Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) > Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]);
  const out: StripAudit = { filled: 0, missingAtEnds: 0, blockEdges: 0, blockMissing: 0, edges: 0, steepEdges: 0, missing: 0, steepMissing: 0, runs, where: [] };
  const check = (e: number[], base: number) => {
    for (let k = 0; k < e.length; k += 2) {
      const a = base + e[k], b = base + e[k + 1], bl = blk[a] || blk[b], st = !bl && steep(a, b), miss = !use.has(key(a, b));
      if (bl) { out.blockEdges++; if (miss) out.blockMissing++; continue; }
      out.edges++; if (st) out.steepEdges++;
      if (!miss) continue;
      out.missing++;
      const t = (P[a * 3 + span[0]] + P[b * 3 + span[0]]) / 2;
      if (Math.min(t - span[1], span[2] - t) < near) out.missingAtEnds++;
      if (st) out.steepMissing++;
      if (out.where.length < 4) out.where.push([P[a * 3], P[a * 3 + 1], P[a * 3 + 2], st ? 1 : 0, base ? 1 : 0].map(Math.round));
    }
  };
  check(fe, 0); check(ce, nf);
  return out;
}

/**
 * Links directed edges (pairs of local indices) into vertex chains, offset by `base`; closed loops repeat their start.
 * Every edge is used once, so a vertex several chains pass through (a pinch) splits nothing. With `cycles`, a walk
 * that comes back to a vertex already on it cuts that loop out as its own closed chain, so a hole whose rim touches
 * an open chain is still found closed.
 */
function polylines(e: number[], base: number, cycles = false): number[][] {
  const out_ = new Map<number, number[]>(), surplus = new Map<number, number>();
  for (let k = 0; k < e.length; k += 2) {
    const a = e[k], b = e[k + 1];
    let l = out_.get(a);
    if (!l) out_.set(a, l = []);
    l.push(b);
    surplus.set(a, (surplus.get(a) || 0) + 1); surplus.set(b, (surplus.get(b) || 0) - 1);
  }
  const out: number[][] = [], at = new Map<number, number>();
  const walk = (s: number, open: boolean) => {
    let line = [s];
    at.clear(); at.set(s, 0);
    let v = s;
    for (let l = out_.get(v); l && l.length; l = out_.get(v)) {
      v = l.pop()!;
      const k = at.get(v);
      if (cycles && k !== undefined) {
        const loop = line.slice(k); loop.push(v);
        out.push(loop.map(x => x + base));
        for (let j = k + 1; j < line.length; j++) at.delete(line[j]);
        line = line.slice(0, k + 1);
        continue;
      }
      line.push(v);
      if (!open && v === s) break;
      at.set(v, line.length - 1);
    }
    if (line.length > 1) out.push(line.map(x => x + base));
  };
  for (const [s, n] of surplus) for (let i = 0; i < n; i++) walk(s, true);   // open chains first, from their starts
  for (const [s, l] of out_) while (l.length) walk(s, false);                // then closed loops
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
