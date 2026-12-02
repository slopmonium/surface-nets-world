// Sampling: one 34^3 Int8 density + material grid, reused for every chunk of a column. Density is the signed
// height above the ground (with near-surface 3D noise), quantised to 1/16 of a cell; floating islands and
// level-0 blocks are merged in. Material 1 is terrain, 2 and up are blocks.
import { BC, P, P2, S } from '../core/constants';
import { vnoise3 } from '../core/noise';
import type { BlockChunk } from '../blocks/BlockStore';
import { islandDist, type Island } from '../sites/islands';

const q8 = (d: number, inv: number) => { const v = Math.round(d * inv); return v > 127 ? 127 : v < -127 ? -127 : v; };
const span = (a: number, b: number, o: number, step: number) => [Math.max(0, Math.ceil((a - o) / step)), Math.min(P - 1, Math.floor((b - o) / step))];

export class DensityGrid {
  readonly dens = new Int8Array(P * P * P);
  readonly mat = new Uint8Array(P * P * P);
  /** Ground height and near-surface noise amplitude per (x, z) sample of the current column. */
  readonly hgrid = new Float32Array(P2);
  readonly agrid = new Float32Array(P2);

  /** Samples the ground of column (cx, cz) at level L; returns its height range. */
  sampleColumn(L: number, cx: number, cz: number, height: (x: number, z: number) => number, noiseAmp: (x: number, z: number) => number): { hmin: number; hmax: number } {
    const step = 1 << L, size = S * step, ox = cx * size - step, oz = cz * size - step;
    let hmin = Infinity, hmax = -Infinity;
    for (let k = 0; k < P; k++) for (let i = 0; i < P; i++) {
      const x = ox + i * step, z = oz + k * step, h = height(x, z);
      this.hgrid[i + P * k] = h;
      this.agrid[i + P * k] = L < 3 ? noiseAmp(x, z) : 0;
      if (h < hmin) hmin = h;
      if (h > hmax) hmax = h;
    }
    return { hmin, hmax };
  }

  /** Bilinear ground height from the sampled column, at a world point. */
  groundAt(L: number, cx: number, cz: number, wx: number, wz: number): number {
    const step = 1 << L, size = S * step, ox = cx * size - step, oz = cz * size - step, hgrid = this.hgrid;
    const fi = Math.min(P - 1.001, Math.max(0, (wx - ox) / step)), fk = Math.min(P - 1.001, Math.max(0, (wz - oz) / step));
    const i = Math.floor(fi), k = Math.floor(fk), u = fi - i, v = fk - k, c = i + P * k;
    return (hgrid[c] * (1 - u) + hgrid[c + 1] * u) * (1 - v) + (hgrid[c + P] * (1 - u) + hgrid[c + P + 1] * u) * v;
  }

  /** Fills chunk (cx, cy, cz) of the sampled column. True if it holds any surface. */
  fill(L: number, cx: number, cy: number, cz: number, blocks: readonly BlockChunk[], islands: readonly Island[]): boolean {
    const { dens, mat, hgrid, agrid } = this;
    const step = 1 << L, size = S * step, ox = cx * size - step, oy = cy * size - step, oz = cz * size - step;
    const inv = 16 / step, noisy = L < 3;
    for (let k = 0; k < P; k++) {
      const wz = oz + k * step;
      for (let j = 0; j < P; j++) {
        const wy = oy + j * step;
        let o = P2 * k + P * j;
        for (let i = 0; i < P; i++, o++) {
          const c = i + P * k;
          let d = wy - hgrid[c];
          // Expensive 3D noise only near the surface, where cells are small enough to show it; calmer on the plains.
          if (noisy && d > -12 && d < 12) d += agrid[c] * (vnoise3((ox + i * step) / 22, wy / 15, wz / 22) - 0.5);
          dens[o] = q8(d, inv);
          mat[o] = 1;
        }
      }
    }
    for (const isl of islands) {
      const [i0, i1] = span(isl.x0, isl.x1, ox, step), [j0, j1] = span(isl.y0, isl.y1, oy, step), [k0, k1] = span(isl.z0, isl.z1, oz, step);
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const o = P2 * k + P * j + i, v = q8(islandDist(isl, ox + i * step, oy + j * step, oz + k * step), inv);
        if (v < dens[o]) dens[o] = v;
      }
    }
    for (const ch of blocks) {   // level 0 only: full voxels become part of the terrain, so they can snap and blend
      const bx = ch.cx * BC, by = ch.cy * BC, bz = ch.cz * BC;
      for (let k = Math.max(0, bz - oz); k <= Math.min(P - 1, bz + BC - 1 - oz); k++)
        for (let j = Math.max(0, by - oy); j <= Math.min(P - 1, by + BC - 1 - oy); j++)
          for (let i = Math.max(0, bx - ox); i <= Math.min(P - 1, bx + BC - 1 - ox); i++) {
            const m = ch.mat[(ox + i - bx) + BC * ((oy + j - by) * BC + (oz + k - bz))];
            if (!m) continue;
            const o = P2 * k + P * j + i;
            if (dens[o] > -16) dens[o] = -16;
            mat[o] = m;
          }
    }
    let neg = 0;
    for (let o = 0; o < dens.length; o++) if (dens[o] < 0) neg++;
    return neg > 0 && neg < dens.length;
  }
}
