// Walking physics: a player-sized box that collides with the ground and with every block, steps up kerbs and
// stairs, wades in shallow water and jumps.
import { TownGround } from '../world/World';

export interface Solid {
  ground(x: number, z: number): number;
  blockAt(x: number, y: number, z: number): number;
  townSurface(x: number, z: number): number;
  readonly water: number;
}

/** Player radius and height, in blocks. */
const PRAD = 0.3, TALL = 1.75;

/** Is a player-sized box with its feet at y clear of blocks? (Blocks fill [i - 0.5, i + 0.5] round each voxel.) */
export function boxClear(w: Solid, x: number, y: number, z: number): boolean {
  for (let bx = Math.round(x - PRAD); bx <= Math.round(x + PRAD); bx++)
    for (let bz = Math.round(z - PRAD); bz <= Math.round(z + PRAD); bz++)
      for (let by = Math.round(y + 0.05); by <= Math.round(y + TALL); by++)
        if (w.blockAt(bx, by, bz)) return false;
  return true;
}

/** The surface under the feet: the ground, the top of any block below, or a wading depth in water. */
export function floorAt(w: Solid, x: number, y: number, z: number): number {
  let f = Math.max(w.ground(x, z), w.water - 1.25);
  for (let bx = Math.round(x - PRAD); bx <= Math.round(x + PRAD); bx++)
    for (let bz = Math.round(z - PRAD); bz <= Math.round(z + PRAD); bz++)
      for (let by = Math.round(y + 0.6); by >= Math.round(y - 3); by--)
        if (w.blockAt(bx, by, bz)) { f = Math.max(f, by + 0.5); break; }
  return f;
}

const STREETS: readonly number[] = [TownGround.MainStreet, TownGround.Street, TownGround.WallLane, TownGround.CountryRoad, TownGround.Quayside];

/** Somewhere to stand near (x, z): open ground, not inside or on top of a building; streets first in a town. */
export function standSpot(w: Solid, x0: number, z0: number): { x: number; y: number; z: number } {
  for (const want of [STREETS, [TownGround.Paving], null])
    for (let r = 0; r <= 48; r += 1.5)
      for (let a = 0; a < 6.283; a += r ? 1.4 / r : 7) {
        const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, g = w.ground(x, z), ts = w.townSurface(x, z);
        if (g < w.water + 0.3 || (want && !want.includes(ts))) continue;
        if (floorAt(w, x, g, z) > g + 0.2 || !boxClear(w, x, g, z)) continue;
        let roofed = false;
        for (let y = Math.round(g + 2); y <= Math.round(g + 14) && !roofed; y++) roofed = !!w.blockAt(Math.round(x), y, Math.round(z));
        if (!roofed) return { x, z, y: g };
      }
  return { x: x0, z: z0, y: floorAt(w, x0, w.ground(x0, z0) + 30, z0) };
}

/** The walker's body: feet position, vertical speed, and whether it stands on something. */
export class WalkBody {
  x = 0; y = 0; z = 0;
  vy = 0;
  onGround = false;

  constructor(private readonly w: Solid) {}

  place(x: number, y: number, z: number): void { this.x = x; this.y = y; this.z = z; this.vy = 0; this.onGround = true; }

  /** Moves by (mx, mz) * speed * dt in small steps, then applies gravity (and a jump, if asked). */
  step(dt: number, mx: number, mz: number, speed: number, jump: boolean): void {
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const n = Math.ceil(speed * dt * ml / 0.2) + 1;
    for (let i = 0; i < n && ml > 0.01; i++) { this.tryMove(mx * speed * dt / n, 0); this.tryMove(0, mz * speed * dt / n); }
    if (jump && this.onGround) this.vy = 7.2;
    this.vy = Math.max(-40, this.vy - 24 * dt);
    let ny = this.y + this.vy * dt;
    const f = floorAt(this.w, this.x, this.y, this.z);
    if (this.vy > 0 && !boxClear(this.w, this.x, ny, this.z)) { this.vy = 0; ny = this.y; }    // bumped a ceiling
    if (ny <= f) { ny = f; this.vy = 0; this.onGround = true; } else this.onGround = ny - f < 0.05;
    this.y = ny;
  }

  private tryMove(dx: number, dz: number): void {
    const x = this.x + dx, z = this.z + dz, w = this.w;
    if (w.ground(x, z) > this.y + 1.15) return;                                // too steep a bank to climb
    if (boxClear(w, x, this.y, z)) { this.x = x; this.z = z; return; }
    if (this.onGround) for (const up of [0.55, 1.05])                         // step up a kerb, a doorstep, a stair
      if (boxClear(w, x, this.y + up, z) && boxClear(w, this.x, this.y + up, this.z)) { this.x = x; this.z = z; this.y += up; return; }
  }
}
