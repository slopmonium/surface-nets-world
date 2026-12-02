// Street life: props recorded once per town as ready-made instance records (x, y, z, sx, sy, sz, rot, kind, r, g, b).
// A model faces +z; rot r turns it to face (-sin r, cos r).
import type { Structure } from '../core/structure';
import { houseVox, type HouseShape } from './buildings';

/** Prop kinds used for street life. */
export const Decor = {
  /** sx size, sy slope, sz half the walk */
  Villager: 26, LampPost: 27, Barrel: 28, Crate: 29, Cart: 30, HangingSign: 31, FlowerBox: 32, Bench: 33
} as const;

type RGB = readonly [number, number, number];
export const TUNICS: readonly RGB[] = [[0.62, 0.20, 0.18], [0.20, 0.32, 0.56], [0.30, 0.46, 0.26], [0.70, 0.58, 0.30], [0.46, 0.30, 0.52], [0.78, 0.74, 0.62], [0.40, 0.28, 0.18], [0.24, 0.50, 0.54]];
export const WOODS: readonly RGB[] = [[0.52, 0.36, 0.22], [0.60, 0.44, 0.28], [0.44, 0.30, 0.20]];
export const FLOWERS: readonly RGB[] = [[0.90, 0.22, 0.24], [0.96, 0.62, 0.74], [0.98, 0.84, 0.30], [0.70, 0.46, 0.90], [0.98, 0.98, 0.94]];
export const SIGNS: readonly RGB[] = [[0.66, 0.20, 0.16], [0.20, 0.34, 0.60], [0.24, 0.46, 0.28], [0.80, 0.62, 0.20]];
export const LAMP_LIGHT: RGB = [1.0, 0.80, 0.46];

/** Rotation that turns a model to face (dx, dz). */
export const faceRot = (dx: number, dz: number): number => Math.atan2(-dx, dz);

/** Appends one prop instance record. */
export const deco = (out: number[], kind: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rot: number, c: RGB): void => {
  out.push(x, y, z, sx, sy, sz, rot, kind, c[0], c[1], c[2]);
};

/** Doorstep clutter, flower boxes and shop signs on a house's street front. */
export function decorateHouse(out: number[], b: Structure & { house: HouseShape }, rnd: () => number, streetHw: number): void {
  const h = b.house, d = h.door;
  if (!d) return;
  const B = h.B, o = d.o, ax = B[o], az = B[o + 1], ix = B[o + 2], iz = B[o + 3], dx = B[o + 4], dz = B[o + 5], ox = -ix, oz = -iz;
  const at = (u: number, off: number) => ({ x: ax + dx * u + ox * off, z: az + dz * u + oz * off });
  const yG = h.y0 + 0.5;                                                     // street level by the door
  if (rnd() < 0.4) {                                                       // barrels and crates beside the door
    const side = rnd() < 0.5 ? -1 : 1, n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const u = d.mid + side * (1.5 + k * 0.85);
      if (u < 0.8 || u > d.len - 0.8) break;
      const q = at(u, 0.6), crate = rnd() < 0.4;
      deco(out, crate ? Decor.Crate : Decor.Barrel, q.x, yG - 0.02, q.z, 0.9, 0.9, 0.9, faceRot(dx, dz) + (crate ? rnd() * 0.4 : rnd() * 6), WOODS[Math.floor(rnd() * 3)]);
    }
  }
  if (h.H >= 7 && rnd() < 0.3) {                                           // flower boxes under the first-floor windows
    const c = FLOWERS[Math.floor(rnd() * FLOWERS.length)], seen = new Set<number>();
    for (let u = 0.5; u < d.len - 0.5; u += 1) {
      const X = Math.round(ax + dx * u), Z = Math.round(az + dz * u), tv = (X - ax) * dx + (Z - az) * dz;
      if (seen.has(X * 4096 + Z) || (((Math.floor(tv + 0.5) % 3) + 3) % 3) !== 1 || houseVox(h, X, h.y0 + 5, Z) !== 18) continue;
      seen.add(X * 4096 + Z);
      deco(out, Decor.FlowerBox, X + ox * 0.78, h.y0 + 4.15, Z + oz * 0.78, 1, 1, 1, faceRot(ox, oz), c);
    }
  }
  if (streetHw >= 1.6 && rnd() < (streetHw > 2.5 ? 0.35 : 0.15)) {           // a hanging sign by the door
    const q = at(Math.min(d.len - 0.6, d.mid + 1.6), 0);
    deco(out, Decor.HangingSign, q.x, h.y0 + 4.2, q.z, 1, 1, 1, faceRot(ox, oz), SIGNS[Math.floor(rnd() * SIGNS.length)]);
  }
}

/** Someone walking up and down a stretch of street (or standing, when half is 0). */
export function walker(out: number[], rnd: () => number, x: number, z: number, dx: number, dz: number, half: number, yAt: (x: number, z: number) => number): void {
  const y = yAt(x, z), slope = half > 0 ? (yAt(x + dx * half, z + dz * half) - yAt(x - dx * half, z - dz * half)) / (2 * half) : 0;
  deco(out, Decor.Villager, x, y, z, 0.92 + 0.16 * rnd(), slope, half, faceRot(dx, dz), TUNICS[Math.floor(rnd() * TUNICS.length)]);
}
