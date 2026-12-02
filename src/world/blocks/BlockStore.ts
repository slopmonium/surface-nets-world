// Full voxels (blocks): the same voxel world as the terrain, indexed so blocks can be found and meshed fast.
// Each 32^3 chunk holds block materials (0 = none) and a bitmask with one 32-bit word per (y, z) row, bit x set
// where a block is. Generated buildings and player edits are both just block voxels here.
import { BC } from '../core/constants';
import type { Structure } from '../core/structure';

/** A downsampled level of a chunk: n^3 cells with n = 32 >> k. */
export interface BlockLevel { occ: Uint32Array; mat: Uint8Array }
export interface BlockChunk extends BlockLevel { cx: number; cy: number; cz: number; lv: BlockLevel[] }

/** Block structures over an area, with footprints widened by `inf`. */
export type StructureSource = (x0: number, z0: number, x1: number, z1: number, inf: number) => Structure[];

const bkey = (cx: number, cy: number, cz: number) => ((cx + 4096) * 8192 + (cy + 4096)) * 8192 + (cz + 4096);
const CACHE_CHUNKS = 4000;

export class BlockStore {
  /** chunk key -> chunk coordinates and edited cells (local index -> material, 0 = removed) */
  private readonly edits = new Map<number, { c: [number, number, number]; m: Map<number, number> }>();
  /** chunk key -> chunk, or null for none; insertion order gives LRU eviction */
  private readonly cache = new Map<number, BlockChunk | null>();

  constructor(private readonly structuresNear: StructureSource) {}

  setBlock(x: number, y: number, z: number, m: number): void {
    const cx = Math.floor(x / BC), cy = Math.floor(y / BC), cz = Math.floor(z / BC), k = bkey(cx, cy, cz);
    let e = this.edits.get(k);
    if (!e) this.edits.set(k, e = { c: [cx, cy, cz], m: new Map() });
    e.m.set((x - cx * BC) + BC * ((y - cy * BC) * BC + (z - cz * BC)), m);
    this.cache.delete(k);
  }

  blockAt(x: number, y: number, z: number): number {
    const cx = Math.floor(x / BC), cy = Math.floor(y / BC), cz = Math.floor(z / BC), ch = this.chunk(cx, cy, cz);
    return ch ? ch.mat[(x - cx * BC) + BC * ((y - cy * BC) * BC + (z - cz * BC))] : 0;
  }

  /** The chunk at chunk coordinates, built from the structures there and any edits; null if it holds no blocks. */
  chunk(cx: number, cy: number, cz: number): BlockChunk | null {
    const k = bkey(cx, cy, cz), cache = this.cache;
    if (cache.has(k)) { const c = cache.get(k)!; cache.delete(k); cache.set(k, c); return c; }
    const x0 = cx * BC, y0 = cy * BC, z0 = cz * BC, mat = new Uint8Array(BC * BC * BC);
    let any = false;
    for (const st of this.structuresNear(x0, z0, x0 + BC - 1, z0 + BC - 1, 0)) {
      const xa = Math.max(x0, Math.ceil(st.bx0)), xb = Math.min(x0 + BC - 1, Math.floor(st.bx1));
      const ya = Math.max(y0, Math.ceil(st.by0)), yb = Math.min(y0 + BC - 1, Math.floor(st.by1));
      const za = Math.max(z0, Math.ceil(st.bz0)), zb = Math.min(z0 + BC - 1, Math.floor(st.bz1));
      for (let y = ya; y <= yb; y++) for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
        const m = st.m(x, y, z, 0);
        if (m) { mat[(x - x0) + BC * ((y - y0) * BC + (z - z0))] = m; any = true; }
      }
    }
    const e = this.edits.get(k);
    if (e) for (const [i, m] of e.m) { mat[i] = m; if (m) any = true; }
    let ch: BlockChunk | null = null;
    if (any) {
      const occ = new Uint32Array(BC * BC);
      let n = 0;
      for (let r = 0; r < BC * BC; r++) {
        let bits = 0;
        for (let x = 0; x < BC; x++) if (mat[r * BC + x]) { bits |= 1 << x; n++; }
        occ[r] = bits;
      }
      ch = n ? { cx, cy, cz, occ, mat, lv: [] } : null;
    }
    cache.set(k, ch);
    if (cache.size > CACHE_CHUNKS) cache.delete(cache.keys().next().value!);
    return ch;
  }

  /** Chunks that hold blocks over an area: those touched by a generated building or by an edit. */
  chunksIn(x0: number, z0: number, x1: number, z1: number): BlockChunk[] {
    const keys = new Map<number, [number, number, number]>();
    const addBox = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      for (let cx = Math.floor(Math.max(ax, x0) / BC); cx <= Math.floor(Math.min(bx, x1) / BC); cx++)
        for (let cz = Math.floor(Math.max(az, z0) / BC); cz <= Math.floor(Math.min(bz, z1) / BC); cz++)
          for (let cy = Math.floor(ay / BC); cy <= Math.floor(by / BC); cy++) keys.set(bkey(cx, cy, cz), [cx, cy, cz]);
    };
    for (const st of this.structuresNear(x0, z0, x1, z1, 0)) addBox(st.bx0, st.by0, st.bz0, st.bx1, st.by1, st.bz1);
    for (const [k, e] of this.edits) {
      const [cx, , cz] = e.c;
      if ((cx + 1) * BC > x0 && cx * BC <= x1 && (cz + 1) * BC > z0 && cz * BC <= z1) keys.set(k, e.c);
    }
    const out: BlockChunk[] = [];
    for (const c of keys.values()) { const ch = this.chunk(c[0], c[1], c[2]); if (ch) out.push(ch); }
    return out;
  }
}
