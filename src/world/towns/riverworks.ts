// Where a river runs through a town: quays along the stretch inside the walls, boats moored at them, and
// bridges wherever a street or a country road crosses the water.
import { WATER } from '../core/constants';
import { polyDist, type Polygon } from '../core/polygon';
import type { Structure } from '../core/structure';
import { makeBridge, quayVox, type BridgeShape, type Quay } from './waterfront';
import { townGround, type Town } from './town';
import type { StreetNet } from './streets';

type Ground = (x: number, z: number) => number;

export function buildRiverworks(t: Town, cells: Polygon[], streets: StreetNet, outGround: Ground, rnd: () => number): void {
  const river = t.river;
  if (!river) return;
  const P = river.P, RW = river.W, bridges: (Structure & { bridge: BridgeShape })[] = [];
  const inGround: Ground = (x, z) => townGround(t, x, z);
  // Quays along the stretch inside the walls
  for (let i = 0; i + 3 < P.length; i += 2) {
    const mx = (P[i] + P[i + 2]) / 2, mz = (P[i + 1] + P[i + 3]) / 2;
    if (polyDist(t.HE, mx, mz) < -8) continue;
    const q: Quay = { HE: t.HE, river, groundAt: inGround, top: new Map() }, m = RW + 3;
    t.structs.push({ bx0: Math.floor(Math.min(P[i], P[i + 2]) - m), bx1: Math.ceil(Math.max(P[i], P[i + 2]) + m), bz0: Math.floor(Math.min(P[i + 1], P[i + 3]) - m), bz1: Math.ceil(Math.max(P[i + 1], P[i + 3]) + m),
                     by0: WATER - 6, by1: Math.round(t.g) + 12, m: (x, y, z) => quayVox(q, x, y, z) });
    if (polyDist(t.HE, mx, mz) > 6 && i % 4 === 0 && rnd() < 0.7) {                        // boats moored along the quays
      const l = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]) || 1, tx = (P[i + 2] - P[i]) / l, tz = (P[i + 3] - P[i + 1]) / l, side = rnd() < 0.5 ? -1 : 1;
      t.boats.push(mx - tz * side * (RW - 2.6), mz + tx * side * (RW - 2.6), Math.atan2(tx, tz), Math.floor(rnd() * 3));
    }
  }
  // Bridges where streets cross
  const crossings = (ax: number, az: number, bx: number, bz: number, fn: (x: number, z: number, ux: number, uz: number, tx: number, tz: number) => void) => {
    for (let i = 0; i + 3 < P.length; i += 2) {
      const cx1 = P[i], cz1 = P[i + 1], ex = P[i + 2] - cx1, ez = P[i + 3] - cz1, fx = bx - ax, fz = bz - az, den = fx * ez - fz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const s1 = ((cx1 - ax) * ez - (cz1 - az) * ex) / den, s2 = ((cx1 - ax) * fz - (cz1 - az) * fx) / den;
      if (s1 < 0 || s1 > 1 || s2 < 0 || s2 > 1) continue;
      const el = Math.hypot(ex, ez), fl = Math.hypot(fx, fz);
      fn(ax + fx * s1, az + fz * s1, fx / fl, fz / fl, ex / el, ez / el);
    }
  };
  const addBridge = (b: (Structure & { bridge: BridgeShape }) | null) => {
    if (b && !bridges.some(o => Math.hypot(o.bridge.x - b.bridge.x, o.bridge.z - b.bridge.z) < 22)) { bridges.push(b); t.structs.push(b); }
  };
  for (let i = 0; i < cells.length; i++) for (let k = 0; k < cells[i].length; k++) {
    const P0 = cells[i][k], Q0 = cells[i][(k + 1) % cells[i].length], j = P0.l;
    if (j <= i) continue;
    const w = streets.between(i, j);
    if (w < 1.5) continue;
    crossings(P0.x, P0.z, Q0.x, Q0.z, (x, z, ux, uz, tx, tz) => {
      if (polyDist(t.HE, x, z) > 3) addBridge(makeBridge(x, z, ux, uz, tx, tz, RW, w + 0.6, inGround));
    });
  }
  for (const r of t.roads) for (let k = 0; k + 3 < r.length; k += 2)
    crossings(r[k], r[k + 1], r[k + 2], r[k + 3], (x, z, ux, uz, tx, tz) => {
      if (polyDist(t.HE, x, z) < -12) addBridge(makeBridge(x, z, ux, uz, tx, tz, RW + 1.5, 2.5, outGround));
    });
  t.bridges = bridges.map(b => b.bridge);
}
