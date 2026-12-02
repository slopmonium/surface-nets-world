// The columns the streamer knows about, keyed by level and position. A column is either being meshed or ready;
// ready columns keep their meshes until evicted. An edit can mark one stale, and it is rebuilt while still drawn.
import type * as THREE from 'three';

export const ColumnState = { Meshing: 1, Ready: 2 } as const;

export interface ColumnRecord {
  L: number; cx: number; cz: number;
  state: typeof ColumnState[keyof typeof ColumnState];
  meshes: THREE.Mesh[];
  /** Frame it was last drawn in, and last used in (for eviction). */
  drawn: number; lastUsed: number;
  tris: number; skirtTris: number; bytes: number; blockQuads: number; ymin: number; ymax: number;
  props: Float32Array | null; smoke: Float32Array | null; glow: Float32Array | null;
  /** An edit touched it since it was built. */
  stale: boolean;
  /** A rebuild is in flight. */
  refreshing: boolean;
}

export const columnKey = (L: number, cx: number, cz: number): number => ((cx + 1048576) * 2097152 + (cz + 1048576)) * 16 + L;

const EVICT_ABOVE = 1600, EVICT_TO = 1300;

export class ColumnCache {
  private readonly cols = new Map<number, ColumnRecord>();

  get size(): number { return this.cols.size; }
  values(): IterableIterator<ColumnRecord> { return this.cols.values(); }
  byKey(key: number): ColumnRecord | undefined { return this.cols.get(key); }
  get(L: number, cx: number, cz: number): ColumnRecord | undefined { return this.cols.get(columnKey(L, cx, cz)); }
  ready(L: number, cx: number, cz: number): boolean { const r = this.get(L, cx, cz); return !!r && r.state === ColumnState.Ready; }
  childrenReady(L: number, cx: number, cz: number): boolean {
    const l = L - 1, x = cx * 2, z = cz * 2;
    return this.ready(l, x, z) && this.ready(l, x + 1, z) && this.ready(l, x, z + 1) && this.ready(l, x + 1, z + 1);
  }

  /** Starts a new column in the meshing state. */
  add(L: number, cx: number, cz: number, frame: number): number {
    const key = columnKey(L, cx, cz);
    this.cols.set(key, {
      L, cx, cz, state: ColumnState.Meshing, meshes: [], drawn: -1, lastUsed: frame,
      tris: 0, skirtTris: 0, bytes: 0, blockQuads: 0, ymin: Infinity, ymax: -Infinity, props: null, smoke: null, glow: null, stale: false, refreshing: false
    });
    return key;
  }

  delete(key: number): void { this.cols.delete(key); }

  /** Drops columns still being meshed (their results will never come). */
  dropMeshing(): void {
    for (const [k, r] of this.cols) if (r.state === ColumnState.Meshing) this.cols.delete(k);
  }

  /** Least recently used columns not drawn this frame, past the cache size; `release` frees their meshes. */
  evict(frame: number, release: (r: ColumnRecord) => void): void {
    if (this.cols.size <= EVICT_ABOVE) return;
    const cand: [number, number, ColumnRecord][] = [];
    for (const [k, r] of this.cols) if (r.state === ColumnState.Ready && r.drawn !== frame && !r.refreshing) cand.push([r.lastUsed, k, r]);
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, k, r] of cand) {
      if (this.cols.size <= EVICT_TO) break;
      release(r);
      this.cols.delete(k);
    }
  }
}
