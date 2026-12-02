// The town wall: a run of curtain wall along each hull edge, a tower at each corner, gatehouses where the
// main streets leave, and a country road winding out from each gate.
import { towerVox, wallVox, type WallRun, type WallTower } from './buildings';
import { riverDistT, townGround, type Town } from './town';

export function buildWalls(t: Town, rnd: () => number): void {
  const hull = t.hull, RW = t.river ? t.river.W : 0;
  const river = t.river;
  const inRiver = river ? (x: number, z: number) => riverDistT(t, x, z) < river.W + 0.5 : null;
  for (let k = 0; k < hull.length; k++) {
    const P = hull[k], Q = hull[(k + 1) % hull.length], o = k * 8, len = t.HE[o + 6];
    const w: WallRun = { ax: P.x, az: P.z, dx: t.HE[o + 4], dz: t.HE[o + 5], nx: t.HE[o + 2], nz: t.HE[o + 3], len, prof: [], gate: null, inRiver };
    for (let s = 0; s <= len + 4; s += 2) w.prof.push(Math.round(townGround(t, P.x + w.dx * Math.min(s, len), P.z + w.dz * Math.min(s, len))));
    for (const gv of t.gates) {
      const gt = (gv.x - P.x) * w.dx + (gv.z - P.z) * w.dz, gd = (gv.x - P.x) * w.nx + (gv.z - P.z) * w.nz;
      if (gt > 2 && gt < len - 2 && Math.abs(gd) < 1) {
        w.gate = gt;
        const yb = w.prof[Math.round(gt / 2)];
        for (const sgn of [-1, 1]) t.banners.push(P.x + w.dx * (gt + sgn * 5), yb + 13.5, P.z + w.dz * (gt + sgn * 5), 1);
        t.roads.push(countryRoad(gv.x, gv.z, Math.atan2(-w.nz, -w.nx), rnd));
      }
    }
    const x0 = Math.min(P.x, Q.x), x1 = Math.max(P.x, Q.x), z0 = Math.min(P.z, Q.z), z1 = Math.max(P.z, Q.z);
    let ylo = Infinity, yhi = -Infinity;
    for (const y of w.prof) { ylo = Math.min(ylo, y); yhi = Math.max(yhi, y); }
    t.structs.push({ bx0: Math.floor(x0) - 5, bx1: Math.ceil(x1) + 5, bz0: Math.floor(z0) - 5, bz1: Math.ceil(z1) + 5, by0: ylo - 4, by1: yhi + 14, m: (x, y, z) => wallVox(w, x, y, z) });
    const tw: WallTower = { x: Math.round(P.x), z: Math.round(P.z), y0: Math.round(townGround(t, P.x, P.z)), roof: rnd() < 0.6 ? 3 : 0 };
    if (riverDistT(t, tw.x, tw.z) > RW + 5) {
      t.structs.push({ bx0: tw.x - 4, bx1: tw.x + 4, bz0: tw.z - 4, bz1: tw.z + 4, by0: tw.y0 - 4, by1: tw.y0 + 18, m: (x, y, z) => towerVox(tw, x, y, z) });
      if (!tw.roof) t.banners.push(tw.x, tw.y0 + 12.5, tw.z, 1);
    }
  }
}

/** A road out through the countryside: 14 stretches of 18 blocks, wandering a little. */
function countryRoad(x: number, z: number, hd: number, rnd: () => number): number[] {
  const road = [x, z];
  for (let s = 0; s < 14; s++) { hd += (rnd() - 0.5) * 0.45; x += Math.cos(hd) * 18; z += Math.sin(hd) * 18; road.push(x, z); }
  return road;
}
