// Town buildings as voxel functions: houses on any convex lot, the cathedral, the castle keep and curtain wall,
// the market well, and the town wall with its towers and gatehouses. Each function returns a block material.
import { edgesOf, polyCentroid, polyDist, EdgeLabel, type EdgeTable, type Point, type Polygon } from '../core/polygon';
import type { Structure } from '../core/structure';

/** [infill, trim (corners, floor plates), ground floor] block materials. */
export type WallStyle = readonly [number, number, number];

export interface Door { o: number; mid: number; label: number; len: number }
export interface HouseShape {
  /** Per wall: start x, z, inward normal x, z, unit direction x, z. */
  B: Float32Array;
  /** Footprint corners as flat x, z pairs. */
  V: Float32Array;
  y0: number; H: number; roof: number; wall: number; trim: number; low: number; band: boolean;
  ridgeX: boolean; hip: boolean; chx: number; chz: number; chTop: number; top: number;
  door?: Door;
}

/**
 * A house on a convex lot. Walls follow the lot; the roof ridge runs along whichever world axis is closer to
 * the street, so every course of roof blocks is a straight line whatever angle the street takes.
 * `axis` is the street direction (null for a hipped roof), `y0` the floor level.
 */
export function makeHouse(lot: Polygon, axis: Point | null, floors: number, roof: number, wall: WallStyle, rnd: () => number, y0: number): Structure & { house: HouseShape } {
  const E = edgesOf(lot), ne = E.length / 8, H = 3 * floors + 1;
  const B = new Float32Array(ne * 6), V = new Float32Array(lot.length * 2);
  for (let i = 0; i < ne; i++) B.set([E[i * 8], E[i * 8 + 1], E[i * 8 + 2], E[i * 8 + 3], E[i * 8 + 4], E[i * 8 + 5]], i * 6);
  lot.forEach((v, i) => { V[i * 2] = v.x; V[i * 2 + 1] = v.z; });
  const c = polyCentroid(lot);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const v of lot) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
  const h: HouseShape = { B, V, y0, H, roof, wall: wall[0], trim: wall[1], low: wall[2], band: wall[1] !== wall[0],
              ridgeX: axis ? Math.abs(axis.x) >= Math.abs(axis.z) : x1 - x0 >= z1 - z0, hip: !axis || rnd() < 0.12, chx: 1e9, chz: 1e9, chTop: 0, top: 0 };
  let ridge = 0;
  for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) for (let z = Math.floor(z0); z <= Math.ceil(z1); z++)
    if (polyDist(E, x, z) >= -0.3) ridge = Math.max(ridge, roofLim(h, x, z));
  h.top = y0 + H + Math.ceil(ridge) + 3;
  let dl = 0;                                                              // the front door: middle of the longest street-facing wall
  for (let i = 0; i < ne; i++) if (lot[i].l !== EdgeLabel.LotCut && E[i * 8 + 6] > dl && E[i * 8 + 6] >= 3) { dl = E[i * 8 + 6]; h.door = { o: i * 6, mid: Math.round(E[i * 8 + 6] / 2 - 0.5) + 0.5, label: lot[i].l, len: E[i * 8 + 6] }; }
  if (rnd() < 0.55) {                                                      // a chimney partway along the ridge
    const along = (rnd() - 0.5) * 0.8;
    const cx = Math.round(c.x + (h.ridgeX ? (x1 - x0) * along : 0.6)), cz = Math.round(c.z + (h.ridgeX ? 0.6 : (z1 - z0) * along));
    if (polyDist(E, cx, cz) >= 1.5) { h.chx = cx; h.chz = cz; h.chTop = y0 + H + Math.ceil(roofLim(h, cx, cz)) + 1; }
  }
  return { bx0: Math.floor(x0), bx1: Math.ceil(x1), bz0: Math.floor(z0), bz1: Math.ceil(z1), by0: y0 - 4, by1: h.top, m: (x, y, z) => houseVox(h, x, y, z), house: h };
}

// Extent of a convex polygon along one axis at a given coordinate on the other: [lo, hi].
function extentAt(V: Float32Array, alongX: boolean, c: number, out: Float64Array): void {
  let lo = Infinity, hi = -Infinity;
  const n = V.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = V[i * 2], az = V[i * 2 + 1], bx = V[j * 2], bz = V[j * 2 + 1];
    const pa = alongX ? az : ax, pb = alongX ? bz : bx, qa = alongX ? ax : az, qb = alongX ? bx : bz;
    if ((pa <= c && pb >= c) || (pb <= c && pa >= c)) {
      const q = pa === pb ? Math.min(qa, qb) : qa + (qb - qa) * (c - pa) / (pb - pa), q2 = pa === pb ? Math.max(qa, qb) : q;
      lo = Math.min(lo, q); hi = Math.max(hi, q2);
    }
  }
  out[0] = lo; out[1] = hi;
}
const ext2 = new Float64Array(2);
// How high the roof may rise over a column: one block per block in from the eaves.
const zIn = (h: HouseShape, x: number, z: number) => { extentAt(h.V, false, x, ext2); return Math.min(z - ext2[0], ext2[1] - z) + 0.3; };   // in from the z sides
const xIn = (h: HouseShape, x: number, z: number) => { extentAt(h.V, true, z, ext2); return Math.min(x - ext2[0], ext2[1] - x) + 0.3; };    // in from the x sides
function roofLim(h: HouseShape, x: number, z: number): number {
  if (h.hip) return Math.min(xIn(h, x, z), zIn(h, x, z)) + 1;
  return (h.ridgeX ? zIn(h, x, z) : xIn(h, x, z)) + 1;
}
const gableAt = (h: HouseShape, x: number, z: number) => h.hip ? 9 : h.ridgeX ? xIn(h, x, z) : zIn(h, x, z);

export function houseVox(h: HouseShape, x: number, y: number, z: number): number {
  if (y < h.y0 - 4 || y > h.top) return 0;
  const B = h.B;
  let dmin = Infinity, im = 0, nc = 0;
  for (let o = 0; o < B.length; o += 6) {
    const e = (x - B[o]) * B[o + 2] + (z - B[o + 1]) * B[o + 3];
    if (e < -0.3) return 0;
    if (e < dmin) { dmin = e; im = o; }
    if (e < 1) nc++;
  }
  if (x === h.chx && z === h.chz && y > h.y0) return y <= h.chTop ? 2 : 0;
  const k = y - h.y0;
  if (k <= 0) return 2;                                                   // stone footing
  if (k <= h.H) {
    if (dmin >= 1) return h.wall;
    if (nc >= 2) return h.trim;                                           // corner posts
    if (h.door && im === h.door.o && k <= 2) {
      const t = (x - B[im]) * B[im + 4] + (z - B[im + 1]) * B[im + 5];
      if (Math.abs(t - h.door.mid) < 0.75) return 21;                      // door
    }
    if (h.band && (k - 1) % 3 === 0 && k > 1) return h.trim;              // floor plates
    if ((k - 2) % 3 === 0 && k < h.H) {                                   // a row of windows on each floor
      const t = (x - B[im]) * B[im + 4] + (z - B[im + 1]) * B[im + 5];
      if ((((Math.floor(t + 0.5) % 3) + 3) % 3) === 1) return 18;
    }
    return k <= 3 ? h.low : h.wall;
  }
  const ry = k - h.H, lim = roofLim(h, x, z);
  if (ry > lim) return 0;
  if (ry > lim - 1.2) return h.roof;
  return gableAt(h, x, z) < 1 ? h.wall : h.roof;                          // gable ends
}

/** Cathedral layout: a nave of half-length hl along x or z, facing `dir`, with the transept at `at`. */
export interface Cathedral { x: number; z: number; alongX: boolean; dir: number; hl: number; at: number; y0: number }
/** Cathedral: nave, crossing transept, round apse, and a west tower under a tall verdigris spire. */
export function cathedralVox(c: Cathedral, x: number, y: number, z: number): number {
  const a = (c.alongX ? x - c.x : z - c.z) * c.dir, s = Math.abs(c.alongX ? z - c.z : x - c.x), k = y - c.y0;
  const hl = c.hl, at = c.at;
  if (k < -4 || k > 40) return 0;
  const inTower = a >= -hl - 7 && a <= -hl + 1 && s <= 4;
  const inNave = a >= -hl && a <= hl && s <= 5;
  const inTrans = Math.abs(a - at) <= 4 && s <= 10;
  const ra = Math.hypot(a - hl, s), inApse = a > hl && ra <= 5.3;
  if (!(inTower || inNave || inTrans || inApse)) return 0;
  if (k <= 0) return 2;
  if (inTower) {
    if (k <= 24) {
      if ((k === 12 || k === 18 || k === 19) && s <= 1 && (a === -hl - 7 || a === -hl + 1)) return 18;
      if ((k === 12 || k === 18 || k === 19) && s === 4 && Math.abs(a + hl + 3) <= 0) return 18;
      return 2;
    }
    const r = Math.max(Math.abs(a + hl + 3), s), sp = k - 25;
    if (sp <= 13 && r <= 4 - sp * 0.32) return 17;
    if (k <= 41 && sp > 13 && sp <= 16 && a === -hl - 3 && s === 0) return 9;
    return 0;
  }
  if (k <= 11) {
    const edge = (inNave && s === 5 && !inTrans) || (inTrans && s === 10) || (inTrans && Math.abs(a - at) === 4 && s > 5);
    if (edge && k >= 3 && k <= 8 && ((Math.floor(inTrans && s > 5 ? s : a) % 3) + 3) % 3 === 0) return 18;   // lancet windows
    return 2;
  }
  const ry = k - 11;
  let lim = -1;
  if (inNave) lim = Math.max(lim, 6 - s);
  if (inTrans) lim = Math.max(lim, 5 - Math.abs(a - at));
  if (inApse) lim = Math.max(lim, (5.3 - ra) * 1.1);
  if (ry > lim + 0.5) return 0;
  if (inNave && !inTrans && a >= hl - 0.5 && ry <= lim - 1) return 2;      // east gable over the apse
  return 11;
}

export interface Keep { x: number; z: number; hw: number; y0: number }
/** Keep: a square stone tower with battlements, corner turrets under red cones, and arrow slits. */
export function keepVox(c: Keep, x: number, y: number, z: number): number {
  const dx = x - c.x, dz = z - c.z, ax = Math.abs(dx), az = Math.abs(dz), m = Math.max(ax, az), k = y - c.y0, hw = c.hw;
  if (k < -4 || k > 30) return 0;
  const tr = Math.hypot(ax - hw, az - hw);
  if (tr <= 2.3) {                                                         // corner turrets
    if (k <= 23) return k <= 0 || tr <= 2.3 ? 2 : 0;
    return tr <= 2.6 - (k - 23) * 0.55 ? 3 : 0;
  }
  if (m > hw) return 0;
  if (k <= 0) return 2;
  if (k <= 19) {
    if (m === hw && k % 5 === 3 && Math.min(ax, az) <= 0) return 18;
    return 2;
  }
  return k === 20 && m === hw && ((x + z) & 1) === 0 ? 2 : 0;
}

export interface CurtainWall { poly: Polygon; E: EdgeTable; y0: number; gx: number; gz: number }
/** Curtain wall round the castle ward, following the ward's own (inset) outline, with a gateway. */
export function curtainVox(c: CurtainWall, x: number, y: number, z: number): number {
  const d = polyDist(c.E, x, z);
  if (d < -0.3 || d > 2.2) return 0;
  const k = y - c.y0;
  if (k < -4 || k > 9) return 0;
  for (const p of c.poly) if (Math.hypot(x - p.x, z - p.z) <= 2.8) return k <= 10 ? 20 : 0;   // corner towers
  if (Math.hypot(x - c.gx, z - c.gz) <= 2.6 && k >= 1 && k <= 4) return 0;                      // gateway
  if (k <= 7) return 20;
  return k === 8 && d < 1 && ((x + z) & 1) === 0 ? 20 : 0;
}

export interface Well { x: number; z: number; y0: number }
/** Market well: a stone ring, four posts and a little thatched roof. */
export function wellVox(c: Well, x: number, y: number, z: number): number {
  const dx = x - c.x, dz = z - c.z, r = Math.hypot(dx, dz), k = y - c.y0;
  if (k < -3 || k > 7 || r > 3.2) return 0;
  if (k <= 0) return r <= 3.2 ? 2 : 0;
  if (k === 1) return r <= 2.3 && r >= 1.2 ? 2 : 0;
  if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && k <= 4) return 5;
  if (k >= 5) return Math.max(Math.abs(dx), Math.abs(dz)) <= 3 - (k - 5) * 1.4 ? 6 : 0;
  return 0;
}

/** One straight run of town wall from (ax, az): direction (dx, dz), outward-facing normal (nx, nz). */
export interface WallRun {
  ax: number; az: number; dx: number; dz: number; nx: number; nz: number; len: number;
  /** Ground level every 2 blocks along the run. */
  prof: number[];
  /** Distance along the run to a gateway, if there is one. */
  gate: number | null;
  /** Where a river passes under the wall (the wall opens into a water gate there). */
  inRiver: ((x: number, z: number) => boolean) | null;
}
/** Town wall: a stone curtain with battlements on each hull edge, gatehouses at the gates. */
export function wallVox(w: WallRun, x: number, y: number, z: number): number {
  const t = (x - w.ax) * w.dx + (z - w.az) * w.dz, dp = (x - w.ax) * w.nx + (z - w.az) * w.nz;
  if (t < -4 || t > w.len + 4) return 0;
  const i = Math.max(0, Math.min(w.prof.length - 1, Math.round(t / 2))), base = w.prof[i], k = y - base;
  if (k < -4 || k > 14) return 0;
  if (w.gate !== null) {
    const gt = t - w.gate;
    if (Math.abs(Math.abs(gt) - 5) <= 2.5 && dp >= -3.5 && dp <= 3.5 && Math.abs(gt) > 2.5) {   // gatehouse towers
      if (k <= 12) return 20;
      return k === 13 && (((x + z) & 1) === 0) ? 20 : 0;
    }
    if (Math.abs(gt) <= 2.5 && dp >= -3.5 && dp <= 3.5) {                                      // the gateway
      if (k >= 1 && k <= 5) return 0;
      if (k <= 9) return Math.abs(dp) <= 1.5 || k >= 6 ? 20 : 0;
      return 0;
    }
  }
  if (t < 0 || t > w.len || dp < -1.3 || dp > 1.3) return 0;
  if (w.inRiver && k < 3 && w.inRiver(x, z)) return 0;                                         // water gate
  if (k <= 7) return 20;
  return k === 8 && dp < -0.4 && (Math.floor(t) & 1) === 0 ? 20 : 0;
}

export interface WallTower { x: number; z: number; y0: number; roof: number }
/** A round wall tower, under a conical roof or with battlements. */
export function towerVox(w: WallTower, x: number, y: number, z: number): number {
  const r = Math.hypot(x - w.x, z - w.z), k = y - w.y0;
  if (r > 3.8 || k < -4) return 0;
  if (k <= 11) return r <= 3.5 ? 20 : 0;
  if (w.roof) return r <= 4.0 - (k - 12) * 0.7 ? w.roof : 0;
  return k === 12 && r > 2.5 && r <= 3.5 && ((x + z) & 1) === 0 ? 20 : 0;
}
