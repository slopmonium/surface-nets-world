// River-town waterworks as voxel functions: stone quays along the banks and arched stone bridges.
import { WATER } from '../core/constants';
import { polyDist, type EdgeTable } from '../core/polygon';
import type { Structure } from '../core/structure';
import { riverDist, type TownRiver } from './river';

export interface Quay {
  HE: EdgeTable;
  river: TownRiver;
  /** Ground level at a column. */
  groundAt: (x: number, z: number) => number;
  /** Per column (asked for every y): the quay's top, or -Infinity off the quay. */
  top: Map<number, number>;
}

/** Quays: stone embankments along both banks inside the walls, capped with a coping course. */
export function quayVox(q: Quay, x: number, y: number, z: number): number {
  if (y < WATER - 6) return 0;
  // Whether the column is on the quay, and its top, depend on (x, z) only: worked out once per column.
  const key = x * 131071 + z;
  let top = q.top.get(key);
  if (top === undefined) {
    const d = polyDist(q.HE, x, z) < -1.5 ? -Infinity : riverDist(q.river, x, z);
    top = d < q.river.W - 1.4 || d > q.river.W + 0.4 ? -Infinity : Math.round(q.groundAt(x, z));
    q.top.set(key, top);
  }
  if (y > top) return 0;
  return y === top ? 2 : 20;
}

export interface BridgeShape { x: number; z: number; ux: number; uz: number; hw: number; span: number; L: number; y0: number; arches: number }

/** Stone bridges: a paved deck with parapets, abutments at the banks, a pier mid-stream on wide rivers. */
export function bridgeVox(b: BridgeShape, x: number, y: number, z: number): number {
  const dx = x - b.x, dz = z - b.z, u = dx * b.ux + dz * b.uz, v = -dx * b.uz + dz * b.ux, k = y - b.y0;
  const au = Math.abs(u), av = Math.abs(v);
  if (au > b.L + 0.5 || av > b.hw + 0.6 || k > 1 || y < WATER - 6) return 0;
  if (k === 1) return av > b.hw - 0.4 && au < b.L - 0.8 && (Math.floor(u + 0.5) % 4 !== 0 || au < 1) ? 20 : 0;   // parapets
  if (k >= -1) return k === 0 ? 2 : 20;
  if (au > b.span - 0.6) return 20;                                        // abutments
  const A = 2 * b.span / b.arches, l = (u + b.span) - Math.floor((u + b.span) / A) * A;
  if (l < 0.7 || l > A - 0.7) return 20;                                   // piers between the arches
  const r = (l - A / 2) / (A / 2 - 0.7);
  return k >= -2 - Math.min(5, A * 0.4) * r * r ? 20 : 0;                  // arches
}

/**
 * A bridge at (x, z) heading (ux, uz) across a river running (tx, tz) of half-width W, with deck half-width hw.
 * Null when the crossing is too oblique. `yAt` gives the ground at the far ends, so the deck meets both banks.
 */
export function makeBridge(x: number, z: number, ux: number, uz: number, tx: number, tz: number, W: number, hw: number,
                           yAt: (x: number, z: number) => number): (Structure & { bridge: BridgeShape }) | null {
  const sinA = Math.abs(ux * tz - uz * tx);
  if (sinA < 0.7) return null;
  const span = W / sinA + 0.5, L = span + 2.5;
  const y0 = Math.round(Math.max(yAt(x + ux * (L + 1), z + uz * (L + 1)), yAt(x - ux * (L + 1), z - uz * (L + 1)), WATER + 3));
  const b: BridgeShape = { x, z, ux, uz, hw, span, L, y0, arches: Math.max(1, Math.round(span / 5)) };
  const r = L + hw + 2;
  return { bx0: Math.floor(x - r), bx1: Math.ceil(x + r), bz0: Math.floor(z - r), bz1: Math.ceil(z + r), by0: WATER - 6, by1: y0 + 2, m: (X, Y, Z) => bridgeVox(b, X, Y, Z), bridge: b };
}
