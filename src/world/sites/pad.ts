import { smooth } from '../core/noise';

/** A level building pad: centre, half-extents and floor level. */
export interface Pad { x: number; z: number; hx: number; hz: number; g: number }

/** Pulls height h at (x, z) to the pad's level, blending back to the land over `fade` blocks. */
export function padTo(h: number, x: number, z: number, p: Pad, fade: number): number {
  const d = Math.max(Math.abs(x - p.x) - p.hx, Math.abs(z - p.z) - p.hz);
  return d < fade ? h + (p.g + 0.5 - h) * smooth(fade, 0, d) : h;
}
