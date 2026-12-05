// Watertightness: welds every drawn surface-nets chunk (within its draw range) and every stitch triangle by
// position, and lists the directed edges no other triangle matches. A closed surface has none, apart from the outer
// rim of the drawn area. Each leftover edge is classed by where it is: a column corner where levels differ, a seam
// between levels, or elsewhere.
import type * as THREE from 'three';
import type { ColumnRecord } from '../../src/streaming/ColumnCache';
import type { Stitcher } from '../../src/render/Stitcher';

export interface Closure {
  /** Leftover edges by place, ignoring the outer rim. */
  corner: number; seam: number; other: number; rim: number;
  /** A few locations of each class. */
  where: { corner: number[][]; seam: number[][]; other: number[][] };
  /** Every leftover edge off the rim, as [x0, y0, z0, x1, y1, z1]. */
  edges: number[][];
}

export function closure(drawn: ColumnRecord[], S: number, stitcher: Stitcher | null): Closure {
  const ids = new Map<string, number>(), pos: number[] = [];
  const id = (x: number, y: number, z: number) => {
    const k = `${Math.round(x * 512)},${Math.round(y * 512)},${Math.round(z * 512)}`;
    let i = ids.get(k);
    if (i === undefined) { i = pos.length / 3; ids.set(k, i); pos.push(x, y, z); }
    return i;
  };
  const net = new Map<number, number>();
  const edge = (a: number, b: number) => {
    if (a === b) return;
    const back = b * 16777216 + a;
    if (net.has(back)) { const n = net.get(back)! - 1; if (n) net.set(back, n); else net.delete(back); return; }
    net.set(a * 16777216 + b, (net.get(a * 16777216 + b) || 0) + 1);
  };
  const tri = (a: number, b: number, c: number) => { edge(a, b); edge(b, c); edge(c, a); };
  for (const r of drawn) for (const m of r.meshes as THREE.Mesh[]) {
    if (m.userData.layers === undefined) continue;   // greedy block meshes are separate solids
    const g = m.geometry, p = g.attributes.position.array as ArrayLike<number>, ix = g.index!.array as ArrayLike<number>;
    const sc = m.scale.x, v = (i: number) => id(m.position.x + p[i * 3] * sc, m.position.y + p[i * 3 + 1] * sc, m.position.z + p[i * 3 + 2] * sc);
    const from = g.drawRange.start, to = Math.min(ix.length, from + g.drawRange.count);
    for (let t = from; t + 2 < to; t += 3) tri(v(ix[t]), v(ix[t + 1]), v(ix[t + 2]));
  }
  if (stitcher) for (const { P, idx } of stitcher.triangles()) {
    const v = (i: number) => id(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (let t = 0; t < idx.length; t += 3) tri(v(idx[t]), v(idx[t + 1]), v(idx[t + 2]));
  }
  // Where levels change: corners and seams of drawn columns, and the drawn area's outer bounds.
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, top = 0;
  const at = new Map<string, ColumnRecord>();
  for (const r of drawn) {
    const s = S << r.L;
    x0 = Math.min(x0, r.cx * s); z0 = Math.min(z0, r.cz * s); x1 = Math.max(x1, r.cx * s + s); z1 = Math.max(z1, r.cz * s + s);
    top = Math.max(top, r.L);
    at.set(`${r.L},${r.cx},${r.cz}`, r);
  }
  const find = (x: number, z: number) => { for (let L = 0; L <= top; L++) { const s = S << L, r = at.get(`${L},${Math.floor(x / s)},${Math.floor(z / s)}`); if (r) return r; } return undefined; };
  const out: Closure = { corner: 0, seam: 0, other: 0, rim: 0, where: { corner: [], seam: [], other: [] }, edges: [] };
  for (const [k, n] of net) {
    const a = Math.floor(k / 16777216), b = k - a * 16777216;
    const x = (pos[a * 3] + pos[b * 3]) / 2, y = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, z = (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2;
    const here = find(x, z), step = here ? 1 << here.L : 1;
    const rim = (2 << top) * 2;
    if (x < x0 + rim || x > x1 - rim || z < z0 + rim || z > z1 - rim) { out.rim += n; continue; }
    // Levels within a few cells round the point: a change along one axis is a seam, along both a corner.
    const d = step * 4, L = (dx: number, dz: number) => find(x + dx, z + dz)?.L ?? -1;
    const xs = new Set([L(-d, 0), L(d, 0), L(0, 0)]).size > 1, zs = new Set([L(0, -d), L(0, d), L(0, 0)]).size > 1;
    const diag = new Set([L(-d, -d), L(d, -d), L(-d, d), L(d, d), L(0, 0)]).size > 1;
    const cls = (xs && zs) || (diag && !xs && !zs) ? 'corner' : xs || zs ? 'seam' : 'other';
    out[cls] += n;
    out.edges.push([a, b].flatMap(v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]].map(q => Math.round(q * 4096) / 4096)));
    if (out.where[cls].length < 6) out.where[cls].push([x, y, z].map(Math.round));
  }
  return out;
}
