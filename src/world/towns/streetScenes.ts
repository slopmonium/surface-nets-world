// Life on the streets inside the walls: people walking each stretch, lamps along the streets, a cart here and
// there, shoppers at the market stalls, idlers round the well, and people before the cathedral's west front.
import type { Polygon } from '../core/polygon';
import { deco, faceRot, walker, Decor, LAMP_LIGHT, WOODS } from './streetLife';
import { riverDistT, townGround, type Town } from './town';
import type { StreetNet } from './streets';

export function populateStreets(t: Town, cells: Polygon[], streets: StreetNet, rnd: () => number): void {
  const role = t.role, RW = t.river ? t.river.W : 0, out = t.decor;
  const inGround = (x: number, z: number) => townGround(t, x, z);
  for (let i = 0; i < cells.length; i++) for (let k = 0; k < cells[i].length; k++) {
    const P0 = cells[i][k], Q0 = cells[i][(k + 1) % cells[i].length], j = P0.l;
    if (j <= i) continue;
    const w = streets.between(i, j), dx = Q0.x - P0.x, dz = Q0.z - P0.z, len = Math.hypot(dx, dz);
    if (len < 3) continue;
    const ux = dx / len, uz = dz / len, nx = -uz, nz = ux;
    const wet = (u: number) => t.river && riverDistT(t, P0.x + ux * u, P0.z + uz * u) < RW + 1.5;
    const both = role[i] !== 'res' && role[i] !== 'park' && role[j] !== 'res' && role[j] !== 'park';
    const nWalk = Math.round(len / (w > 2.5 ? 6 : w > 1 ? 10 : 22) * (0.5 + rnd()));
    for (let q = 0; q < nWalk; q++) {
      const u = rnd() * len, half = Math.min(u, len - u, 1.5 + rnd() * 5), lat = (rnd() - 0.5) * 2 * Math.max(0, w - 1.1), sg = rnd() < 0.5 ? 1 : -1;
      if (wet(u) || wet(u - half) || wet(u + half)) continue;
      walker(out, rnd, P0.x + ux * u + nx * lat, P0.z + uz * u + nz * lat, ux * sg, uz * sg, rnd() < 0.15 ? 0 : half, inGround);
    }
    if (w > 1 && !both) for (let u = 4 + rnd() * 6, side = rnd() < 0.5 ? 1 : -1; u < len - 2; u += (w > 2.5 ? 13 : 20) + rnd() * 4, side = -side) {
      if (wet(u)) continue;
      const x = P0.x + ux * u + nx * side * (w - 0.25), z = P0.z + uz * u + nz * side * (w - 0.25);
      deco(out, Decor.LampPost, x, inGround(x, z), z, 1, 1, 1, faceRot(-nx * side, -nz * side), LAMP_LIGHT);
    }
    if (w > 1 && !both && rnd() < (w > 2.5 ? 0.35 : 0.12)) {
      const u = 3 + rnd() * Math.max(0, len - 6), side = rnd() < 0.5 ? 1 : -1;
      if (!wet(u)) { const x = P0.x + ux * u + nx * side * (w - 0.9), z = P0.z + uz * u + nz * side * (w - 0.9); deco(out, Decor.Cart, x, inGround(x, z), z, 1, 1, 1, faceRot(ux, uz) + (rnd() < 0.5 ? Math.PI : 0), WOODS[Math.floor(rnd() * 3)]); }
    }
  }
  if (t.market) {                                                          // shoppers at the stalls, idlers round the well
    const m = t.market, st = t.stalls;
    for (let k = 0; k < st.length; k += 4) {
      if (rnd() < 0.45) continue;
      const r = st[k + 2], fx = -Math.sin(r), fz = Math.cos(r), x = st[k] + fx * 1.6 + (rnd() - 0.5), z = st[k + 1] + fz * 1.6 + (rnd() - 0.5);
      walker(out, rnd, x, z, -fx, -fz, 0, inGround);
    }
    for (let k = 0; k < 14; k++) {
      const a = rnd() * 6.28, r = 4.5 + rnd() * 18, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
      if (st.some((_, q) => q % 4 === 0 && Math.hypot(st[q] - x, st[q + 1] - z) < 2.2)) continue;
      const b = rnd() * 6.28;
      walker(out, rnd, x, z, Math.cos(b), Math.sin(b), rnd() < 0.5 ? 0 : 2 + rnd() * 3, inGround);
    }
    for (let k = 0; k < 6; k++) {                                          // lamps and benches round the well
      const a = k / 6 * 6.28 + 0.3, x = m.x + Math.cos(a) * 4.6, z = m.z + Math.sin(a) * 4.6;
      if (k % 2) deco(out, Decor.LampPost, x, inGround(x, z), z, 1, 1, 1, faceRot(Math.cos(a), Math.sin(a)), LAMP_LIGHT);
      else deco(out, Decor.Bench, x, inGround(x, z), z, 1, 1, 1, faceRot(-Math.cos(a), -Math.sin(a)), WOODS[1]);
    }
  }
  if (t.temple) {                                                          // people in the close before the west front
    const c = t.temple, ax = c.alongX ? -c.dir : 0, az = c.alongX ? 0 : -c.dir;
    for (let k = 0; k < 10; k++) {
      const f = c.hl + 9 + rnd() * 10, s2 = (rnd() - 0.5) * 16, x = c.x + ax * f + (c.alongX ? 0 : s2), z = c.z + az * f + (c.alongX ? s2 : 0);
      walker(out, rnd, x, z, ax, az, rnd() < 0.4 ? 0 : 2 + rnd() * 3, inGround);
    }
  }
}
