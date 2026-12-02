// Convex polygon toolkit for town layouts.
// Polygons are counter-clockwise vertex lists; each vertex's label `l` names the edge from it to the next one
// (a neighbouring ward's index, or one of the EdgeLabel values below).

export interface Point { x: number; z: number }
export interface PolyVertex extends Point { l: number }
export type Polygon = PolyVertex[];

export const EdgeLabel = {
  /** The town wall. */
  Wall: -1,
  /** A cut between two lots. */
  LotCut: -2,
  /** A cut along a river bank. */
  RiverCut: -3,
  /** A suburban lot's road frontage. */
  RoadFront: -4
} as const;

/**
 * Edge table for fast signed distances, 8 numbers per edge:
 * start x, start z, inward normal x, z, unit direction x, z, length, label.
 */
export type EdgeTable = number[];

/** Keeps the part of p where a*x + b*z + c >= 0; new edges along the cut get `label`. */
export function clipPoly(p: Polygon, a: number, b: number, c: number, label: number): Polygon {
  const out: Polygon = [], n = p.length;
  for (let i = 0; i < n; i++) {
    const P = p[i], Q = p[(i + 1) % n], fp = a * P.x + b * P.z + c, fq = a * Q.x + b * Q.z + c;
    if (fp >= 0) out.push({ x: P.x, z: P.z, l: P.l });
    if ((fp >= 0) !== (fq >= 0)) {
      const t = fp / (fp - fq);
      out.push({ x: P.x + (Q.x - P.x) * t, z: P.z + (Q.z - P.z) * t, l: fp >= 0 ? label : P.l });
    }
  }
  for (let i = out.length - 1; i >= 0 && out.length > 0; i--) {   // drop zero-length edges, keeping the later label
    const Q = out[(i + 1) % out.length];
    if (out.length > 1 && Math.abs(out[i].x - Q.x) + Math.abs(out[i].z - Q.z) < 1e-7) out.splice(i, 1);
  }
  return out.length >= 3 ? out : [];
}

export function polyArea(p: ReadonlyArray<Point>): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const P = p[i], Q = p[(i + 1) % p.length]; s += P.x * Q.z - Q.x * P.z; }
  return s / 2;
}

export function polyCentroid(p: ReadonlyArray<Point>): Point {
  let a = 0, x = 0, z = 0;
  for (let i = 0; i < p.length; i++) {
    const P = p[i], Q = p[(i + 1) % p.length], c = P.x * Q.z - Q.x * P.z;
    a += c; x += (P.x + Q.x) * c; z += (P.z + Q.z) * c;
  }
  return a ? { x: x / (3 * a), z: z / (3 * a) } : { x: p[0].x, z: p[0].z };
}

export function edgesOf(p: Polygon): EdgeTable {
  const E: EdgeTable = [];
  for (let i = 0; i < p.length; i++) {
    const P = p[i], Q = p[(i + 1) % p.length], dx = Q.x - P.x, dz = Q.z - P.z, len = Math.hypot(dx, dz) || 1e-9;
    E.push(P.x, P.z, -dz / len, dx / len, dx / len, dz / len, len, P.l);
  }
  return E;
}

/** Signed distance to a convex polygon, positive inside. */
export function polyDist(E: ArrayLike<number>, x: number, z: number): number {
  let d = Infinity;
  for (let o = 0; o < E.length; o += 8) { const e = (x - E[o]) * E[o + 2] + (z - E[o + 1]) * E[o + 3]; if (e < d) d = e; }
  return d;
}

/** Shrinks a convex polygon by a distance per edge (each edge keeps its label). */
export function insetPoly(p: Polygon, widthOf: (label: number) => number): Polygon {
  let q = p;
  const E = edgesOf(p);
  for (let o = 0, i = 0; o < E.length && q.length; o += 8, i++) {
    const w = widthOf(p[i].l);
    q = clipPoly(q, E[o + 2], E[o + 3], -(E[o + 2] * E[o] + E[o + 3] * E[o + 1]) - w, p[i].l);
  }
  return q;
}

export function convexHull(pts: ReadonlyArray<Point>): Point[] {
  const P = pts.slice().sort((a, b) => a.x - b.x || a.z - b.z);
  const cr = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const lo: Point[] = [], hi: Point[] = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

/**
 * Power diagram (weighted Voronoi) of the seeds, clipped to a convex hull. A heavier seed's cell grows,
 * and cells stay convex. Edges shared with cell j are labelled j; hull edges keep the wall label.
 */
export function voronoi(seeds: ReadonlyArray<Point>, hull: ReadonlyArray<Point>, wts?: ReadonlyArray<number>): Polygon[] {
  return seeds.map((s, i) => {
    let p: Polygon = hull.map(v => ({ x: v.x, z: v.z, l: EdgeLabel.Wall }));
    for (let j = 0; j < seeds.length && p.length; j++) {
      if (j === i) continue;
      const o = seeds[j], a = s.x - o.x, b = s.z - o.z, dw = wts ? wts[j] - wts[i] : 0;
      p = clipPoly(p, a, b, -(a * (s.x + o.x) / 2 + b * (s.z + o.z) / 2) - dw / 2, j);
    }
    return p;
  });
}

/** Distance from (x, z) to the segment from (ax, az) to (bx, bz). */
export function segmentDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * u, z - az - dz * u);
}
