// Rivers: the field baseHeight carves its riverbeds from, and tools to trace a river's centreline from it.
import { fbm2 } from '../core/noise';

/** Signed river field: zero along river centrelines. */
export function riverF(x: number, z: number): number {
  const wx = x + 160 * (fbm2(x / 900, z / 900, 2) - 0.5), wz = z + 160 * (fbm2(x / 900 + 5.2, z / 900 - 3.7, 2) - 0.5);
  return fbm2(wx / 1100 + 3.3, wz / 1100 + 8.8, 3) - 0.5;
}

const rgv = new Float64Array(3);
/** [value, d/dx, d/dz] of the river field. Returns a shared array that the next call overwrites. */
export function riverGrad(x: number, z: number): Float64Array {
  const e = 1.5;
  rgv[0] = riverF(x, z); rgv[1] = (riverF(x + e, z) - riverF(x - e, z)) / (2 * e); rgv[2] = (riverF(x, z + e) - riverF(x, z - e)) / (2 * e);
  return rgv;
}

/** Newton steps onto the nearest river centreline, at most 45 blocks a step. f is the field value there. */
export function snapToRiver(x: number, z: number): { x: number; z: number; f: number } {
  for (let i = 0; i < 14; i++) {
    const g = riverGrad(x, z), gl = Math.hypot(g[1], g[2]) || 1e-9, d = Math.max(-45, Math.min(45, g[0] / gl));
    x -= d * g[1] / gl; z -= d * g[2] / gl;
  }
  return { x, z, f: riverGrad(x, z)[0] };
}

/** Follows the centreline both ways from a point on it: a polyline [x0, z0, x1, z1, ...] about 2 * len long. */
export function traceRiver(x0: number, z0: number, len: number, step: number): number[] {
  const halves: number[][] = [];
  for (const dir of [1, -1]) {
    const arr: number[] = [];
    let x = x0, z = z0;
    for (let s = 0; s * step < len; s++) {
      const g = riverGrad(x, z), gl = Math.hypot(g[1], g[2]) || 1e-9;
      x += -g[2] / gl * step * dir; z += g[1] / gl * step * dir;
      const q = snapToRiver(x, z);
      x = q.x; z = q.z;
      arr.push(x, z);
    }
    halves.push(arr);
  }
  const out: number[] = [], b = halves[1];
  for (let i = b.length - 2; i >= 0; i -= 2) out.push(b[i], b[i + 1]);
  out.push(x0, z0, ...halves[0]);
  return out;
}
