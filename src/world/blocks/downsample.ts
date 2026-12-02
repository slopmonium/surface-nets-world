// Opacity-preserving downsample, all bit operations: a coarse cell is solid if, along any axis, at least half of
// the rays through it hit a block. One-block walls fully block the rays along their normal, so they survive every
// level; lone posts fade out. Each cell takes the most common material of its solid children.
import { BC } from '../core/constants';
import type { BlockChunk, BlockLevel } from './BlockStore';

const pc2 = (v: number) => (v & 1) + (v >>> 1);

/** Level k of a chunk (cached on the chunk): n^3 cells with n = 32 >> k. */
export function blockLevel(ch: BlockChunk, k: number): BlockLevel {
  if (k === 0) return ch;
  if (ch.lv[k]) return ch.lv[k];
  const src = blockLevel(ch, k - 1), n = BC >> k, m = n * 2;
  const occ = new Uint32Array(n * n), mat = new Uint8Array(n * n * n), cnt = new Uint8Array(8);
  for (let Y = 0; Y < n; Y++) for (let Z = 0; Z < n; Z++) {
    const r00 = src.occ[2 * Y * m + 2 * Z], r01 = src.occ[2 * Y * m + 2 * Z + 1];
    const r10 = src.occ[(2 * Y + 1) * m + 2 * Z], r11 = src.occ[(2 * Y + 1) * m + 2 * Z + 1];
    const ya = r00 | r10, yb = r01 | r11, za = r00 | r01, zb = r10 | r11;   // rays along y, along z
    let bits = 0;
    for (let X = 0; X < n; X++) {
      const sh = 2 * X;
      const rx = ((r00 >>> sh) & 3 ? 1 : 0) + ((r01 >>> sh) & 3 ? 1 : 0) + ((r10 >>> sh) & 3 ? 1 : 0) + ((r11 >>> sh) & 3 ? 1 : 0);
      const ry = pc2((ya >>> sh) & 3) + pc2((yb >>> sh) & 3), rz = pc2((za >>> sh) & 3) + pc2((zb >>> sh) & 3);
      if (rx < 2 && ry < 2 && rz < 2) continue;
      bits |= 1 << X;
      cnt.fill(0);
      let best = 0;
      for (let c = 0; c < 8; c++) {
        const v = src.mat[(2 * X + (c & 1)) + m * ((2 * Y + ((c >> 1) & 1)) * m + 2 * Z + (c >> 2))];
        if (v && ++cnt[v] > cnt[best]) best = v;
      }
      mat[X + n * (Y * n + Z)] = best;
    }
    occ[Y * n + Z] = bits;
  }
  return ch.lv[k] = { occ, mat };
}
