// What fills each ward: the market square with its well and stalls, the cathedral close, the castle ward, and
// residential wards and parks cut into lots, with houses on the lots that face a street.
import { pickWeighted } from '../core/noise';
import { clipPoly, edgesOf, insetPoly, polyArea, polyCentroid, polyDist, EdgeLabel, type EdgeTable, type Point, type Polygon } from '../core/polygon';
import { cathedralVox, curtainVox, keepVox, makeHouse, wellVox, type Cathedral, type CurtainWall, type Keep, type WallStyle, type Well } from './buildings';
import { polyNearRiver, riverNearest } from './river';
import { decorateHouse } from './streetLife';
import { riverDistT, townGround, type Town } from './town';
import type { WardPlan } from './plan';
import type { StreetNet } from './streets';

// Roof materials: 3 red tile, 4 blue slate, 6 thatch, 11 dark slate, 16 brown shingle, 17 verdigris
export const ROOFS: ReadonlyArray<readonly [number, number]> = [[3, 3], [2.8, 16], [1.2, 4], [1.1, 17], [0.8, 6], [0.9, 11]];
// Wall styles: [infill, trim (corners, floor plates), ground floor]
export const WALLS: ReadonlyArray<readonly [number, WallStyle]> = [[4, [7, 5, 7]], [1.6, [19, 5, 19]], [1.4, [5, 5, 5]], [1.4, [2, 2, 2]], [1.8, [7, 5, 2]]];

export function buildWards(t: Town, plan: WardPlan, streets: StreetNet, rnd: () => number): void {
  const { cells, role } = plan, N = cells.length;
  for (let i = 0; i < N; i++) {
    const p = cells[i];
    t.cells.push({ E: edgesOf(p), hw: p.map(v => streets.edgeHw(i, v.l)), role: role[i], paved: role[i] === 'market' || role[i] === 'temple' || role[i] === 'castle' });
    if (!p.length) continue;
    const ward = insetPoly(p, l => streets.edgeHw(i, l) + (l === EdgeLabel.Wall ? 0.5 : 0.35));
    if (!ward.length || polyArea(ward) < 30) continue;
    const wc = polyCentroid(ward), WE = edgesOf(ward);
    if (role[i] === 'market') { buildMarket(t, wc, WE, rnd); continue; }
    if (role[i] === 'temple') {
      if (buildCathedralClose(t, ward, wc, WE, polyCentroid(cells[plan.plaza]), rnd)) continue;
      role[i] = t.cells[i].role = 'res'; t.cells[i].paved = false;          // no room for it after all
    }
    if (role[i] === 'castle') { buildCastle(t, ward, wc, WE); continue; }
    buildLots(t, i, ward, wc, role[i] === 'park', streets, rnd);
  }
}

/** The market: a well in the middle and stalls in rings round it. */
function buildMarket(t: Town, wc: Point, WE: EdgeTable, rnd: () => number): void {
  const y0 = Math.round(townGround(t, wc.x, wc.z));
  t.market = { x: wc.x, z: wc.z };
  const well: Well = { x: Math.round(wc.x), z: Math.round(wc.z), y0 };
  t.structs.push({ bx0: well.x - 4, bx1: well.x + 4, bz0: well.z - 4, bz1: well.z + 4, by0: y0 - 3, by1: y0 + 7, m: (x, y, z) => wellVox(well, x, y, z) });
  for (const r of [7.5, 12.5, 17.5]) {
    const n = Math.floor(r * Math.PI * 2 / 5.2), a0 = rnd() * 6.28;
    for (let k = 0; k < n; k++) {
      const a = a0 + k / n * Math.PI * 2, x = wc.x + Math.cos(a) * r, z = wc.z + Math.sin(a) * r;
      if (rnd() < 0.8 && polyDist(WE, x, z) > 3.5) t.stalls.push(x, z, a + Math.PI / 2, Math.floor(rnd() * 6));
    }
  }
}

/** The cathedral, its west front facing the market, with a few trees in the close. False if it doesn't fit. */
function buildCathedralClose(t: Town, ward: Polygon, wc: Point, WE: EdgeTable, pc: Point, rnd: () => number): boolean {
  let xr = 0, zr = 0;
  for (const v of ward) { xr = Math.max(xr, Math.abs(v.x - wc.x)); zr = Math.max(zr, Math.abs(v.z - wc.z)); }
  let placed: { alongX: boolean; hl: number; dir: number } | null = null;
  for (const ax of [xr >= zr, xr < zr]) {
    const pa = ax ? pc.x - wc.x : pc.z - wc.z, pref = pa < 0 ? 1 : -1;
    for (let hl = 16; hl >= 9 && !placed; hl--)
      for (const dir of [pref, -pref]) {
        const ext = [[-hl - 7, -5], [-hl - 7, 5], [hl + 5, -5], [hl + 5, 5], [Math.round(hl * 0.3), -10], [Math.round(hl * 0.3), 10]];
        if (ext.every(([a, s]) => polyDist(WE, wc.x + (ax ? a * dir : s), wc.z + (ax ? s : a * dir)) >= 0.5)) { placed = { alongX: ax, hl, dir }; break; }
      }
    if (placed) break;
  }
  if (!placed) return false;
  const c: Cathedral = { x: Math.round(wc.x), z: Math.round(wc.z), alongX: placed.alongX, dir: placed.dir, hl: placed.hl, at: Math.round(placed.hl * 0.3), y0: Math.round(townGround(t, wc.x, wc.z)) };
  const r = c.hl + 11;
  t.temple = { x: c.x, z: c.z, alongX: c.alongX, dir: c.dir, hl: c.hl };
  t.structs.push({ bx0: c.x - r, bx1: c.x + r, bz0: c.z - r, bz1: c.z + r, by0: c.y0 - 4, by1: c.y0 + 41, m: (x, y, z) => cathedralVox(c, x, y, z) });
  for (let k = 0; k < 10; k++) {
    const x = wc.x + (rnd() - 0.5) * 60, z = wc.z + (rnd() - 0.5) * 60;
    if (polyDist(WE, x, z) > 2 && cathedralVox(c, Math.round(x), c.y0 + 1, Math.round(z)) === 0 && cathedralVox(c, Math.round(x) + 2, c.y0 + 1, Math.round(z)) === 0 && cathedralVox(c, Math.round(x) - 2, c.y0 + 1, Math.round(z + 2)) === 0) t.trees.push(x, z, 0.8 + rnd() * 0.4, rnd());
  }
  return true;
}

/** The castle: a curtain wall round the ward, gateway towards the town centre, and a keep in the middle. */
function buildCastle(t: Town, ward: Polygon, wc: Point, WE: EdgeTable): void {
  const y0 = Math.round(townGround(t, wc.x, wc.z));
  const cw: CurtainWall = { poly: ward, E: WE, y0, gx: 0, gz: 0 };
  let best = Infinity;
  for (let k = 0; k < ward.length; k++) {
    const P = ward[k], Q = ward[(k + 1) % ward.length], mx = (P.x + Q.x) / 2, mz = (P.z + Q.z) / 2, d = Math.hypot(mx - t.x, mz - t.z);
    if (d < best && Math.hypot(P.x - Q.x, P.z - Q.z) > 10) { best = d; cw.gx = Math.round(mx); cw.gz = Math.round(mz); }
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const v of ward) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
  t.structs.push({ bx0: Math.floor(x0) - 3, bx1: Math.ceil(x1) + 3, bz0: Math.floor(z0) - 3, bz1: Math.ceil(z1) + 3, by0: y0 - 4, by1: y0 + 11, m: (x, y, z) => curtainVox(cw, x, y, z) });
  let khw = 7;
  while (khw > 4 && !(polyDist(WE, wc.x, wc.z) >= khw + 6)) khw--;
  const kp: Keep = { x: Math.round(wc.x), z: Math.round(wc.z), hw: khw, y0 };
  t.structs.push({ bx0: kp.x - khw - 3, bx1: kp.x + khw + 3, bz0: kp.z - khw - 3, bz1: kp.z + khw + 3, by0: y0 - 4, by1: y0 + 30, m: (x, y, z) => keepVox(kp, x, y, z) });
  t.banners.push(kp.x + khw, y0 + 28.5, kp.z + khw, 0, kp.x - khw, y0 + 28.5, kp.z - khw, 0);
}

/** Residential wards and parks: cut into lots by recursive splits, houses on street lots, trees in the yards. */
function buildLots(t: Town, i: number, ward: Polygon, wc: Point, park: boolean, streets: StreetNet, rnd: () => number): void {
  const RW = t.river ? t.river.W : 0;
  const lots: Polygon[] = [];
  const split = (p: Polygon, depth: number): void => {
    const A = polyArea(p);
    if (A < (park ? 90 : 52) * (0.7 + 0.7 * rnd()) || depth > 14) { lots.push(p); return; }
    let bi = 0, bl = 0;
    for (let k = 0; k < p.length; k++) { const P = p[k], Q = p[(k + 1) % p.length], l = Math.hypot(Q.x - P.x, Q.z - P.z); if (l > bl) { bl = l; bi = k; } }
    const P = p[bi], Q = p[(bi + 1) % p.length], u = 0.38 + 0.24 * rnd(), mx = P.x + (Q.x - P.x) * u, mz = P.z + (Q.z - P.z) * u;
    const ang = (rnd() - 0.5) * 0.25, ca = Math.cos(ang), sa = Math.sin(ang);
    const dx = ((Q.x - P.x) * ca - (Q.z - P.z) * sa) / bl, dz = ((Q.x - P.x) * sa + (Q.z - P.z) * ca) / bl;
    const A1 = clipPoly(p, dx, dz, -(dx * mx + dz * mz), EdgeLabel.LotCut), A2 = clipPoly(p, -dx, -dz, dx * mx + dz * mz, EdgeLabel.LotCut);
    const thick = (q: Polygon) => { const c = polyCentroid(q); return polyDist(edgesOf(q), c.x, c.z); };
    if (!A1.length || !A2.length || thick(A1) < 2.3 || thick(A2) < 2.3) { lots.push(p); return; }
    split(A1, depth + 1); split(A2, depth + 1);
  };
  if (t.river && polyNearRiver(t.river, ward, 4)) {                         // cut the river and its quays out of the ward
    const nr = riverNearest(t.river, wc.x, wc.z), nx = -nr.tz, nz = nr.tx, c0 = nx * nr.x + nz * nr.z, off = RW + 3;
    for (const piece of [clipPoly(ward, nx, nz, -c0 - off, EdgeLabel.RiverCut), clipPoly(ward, -nx, -nz, c0 - off, EdgeLabel.RiverCut)])
      if (piece.length && polyArea(piece) > 25) split(piece, 0);
  } else split(ward, 0);
  const wroof = pickWeighted(rnd(), ROOFS), wwall = pickWeighted(rnd(), WALLS);
  const central = 1 - Math.min(1, Math.hypot(wc.x - t.x, wc.z - t.z) / t.R);
  for (const lot of lots) {
    const A = polyArea(lot), lc = polyCentroid(lot);
    let front: Point | null = null, fl = 0;
    for (let k = 0; k < lot.length; k++) {
      if (lot[k].l === EdgeLabel.LotCut) continue;
      const P = lot[k], Q = lot[(k + 1) % lot.length], l = Math.hypot(Q.x - P.x, Q.z - P.z);
      if (l > fl) { fl = l; front = { x: (Q.x - P.x) / l, z: (Q.z - P.z) / l }; }
    }
    const isFront = fl >= 3;
    if (t.river && lot.some(v => riverDistT(t, v.x, v.z) < RW + 2.5)) continue;   // the band missed a bend
    const build = park ? rnd() < (isFront ? 0.35 : 0.05) : rnd() < (isFront ? 0.95 : 0.35);
    let built = false;
    if (build) {
      const gap = rnd() < 0.5 ? 1 : 0.15;
      const bp = insetPoly(lot, l => l === EdgeLabel.LotCut ? gap / 2 : 0);
      const ba = bp.length ? polyArea(bp) : 0;
      if (ba >= 14 && polyDist(edgesOf(bp), polyCentroid(bp).x, polyCentroid(bp).z) >= 1.8) {
        if (!front) { let bl = 0; for (let k = 0; k < bp.length; k++) { const P = bp[k], Q = bp[(k + 1) % bp.length], l = Math.hypot(Q.x - P.x, Q.z - P.z); if (l > bl) { bl = l; front = { x: (Q.x - P.x) / l, z: (Q.z - P.z) / l }; } } }
        const floors = isFront ? 1 + (rnd() < 0.4 + 0.35 * central ? 1 : 0) + (rnd() < 0.06 + 0.3 * central ? 1 : 0) : 1;
        const roof = rnd() < 0.62 ? wroof : pickWeighted(rnd(), ROOFS), wall = rnd() < 0.7 ? wwall : pickWeighted(rnd(), WALLS);
        const bc = polyCentroid(bp);
        const b = makeHouse(bp, front, floors, roof, wall, rnd, Math.round(townGround(t, bc.x, bc.z)));
        t.structs.push(b);
        built = true;
        if (b.house.chx < 1e8 && rnd() < 0.35) t.smoke.push(b.house.chx, b.house.chTop + 0.8, b.house.chz, 0.75);
        const door = b.house.door;
        if (door) decorateHouse(t.decor, b, rnd, door.label >= 0 ? streets.edgeHw(i, door.label) : door.label === EdgeLabel.Wall ? 2 : 1.6);
      }
    }
    if (!built && A > 14) {
      if (rnd() < (park ? 0.9 : 0.5)) t.trees.push(lc.x, lc.z, 0.65 + 0.4 * rnd(), rnd());
      if (park && A > 60 && rnd() < 0.7) t.trees.push(lc.x + (rnd() - 0.5) * 5, lc.z + (rnd() - 0.5) * 5, 0.7 + 0.4 * rnd(), rnd());
    }
  }
}
