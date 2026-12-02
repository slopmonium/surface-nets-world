// LOD selection: a quadtree over the top-level columns round the camera, split by distance. Each frame it lists
// the columns to request and chooses which ready ones to draw. A ready column covers its own area even when the
// finer columns under it aren't ready yet, so a missing column only falls back to its nearest ready ancestor.
import { columnKey, type ColumnCache, type ColumnRecord } from './ColumnCache';

export interface ColumnJob { L: number; cx: number; cz: number; d: number; refresh?: boolean }

export interface LodSettings { levels: number; splitK: number }

/** What a frame draws, for stats and for the props, smoke and glow layers. */
export interface FrameView {
  frame: number;
  perLevel: Int32Array;
  chunks: number; tris: number; skirtTris: number; bytes: number; blockQuads: number;
  /** Drawn columns that have props, smoke or glow, and a signature of that set. */
  propCols: ColumnRecord[]; propSig: number;
}

/** Most levels of detail there can be. */
export const MAX_LEVELS = 8;

/** Vertical range the terrain can occupy, for distance tests. */
const YLO = -50, YHI = 380;

export class LodSelector {
  private px = 0; private py = 0; private pz = 0;
  readonly wants: ColumnJob[] = [];
  readonly view: FrameView = { frame: 0, perLevel: new Int32Array(MAX_LEVELS), chunks: 0, tris: 0, skirtTris: 0, bytes: 0, blockQuads: 0, propCols: [], propSig: 0 };

  constructor(private readonly cache: ColumnCache, private readonly settings: LodSettings, private readonly S: number) {}

  /** Requests and draws round the camera for frame `frame`; marks drawn columns with it. */
  select(cam: { x: number; y: number; z: number }, frame: number): void {
    this.px = cam.x; this.py = cam.y; this.pz = cam.z;
    const v = this.view;
    v.frame = frame;
    v.perLevel.fill(0);
    v.chunks = v.tris = v.skirtTris = v.bytes = v.blockQuads = 0;
    v.propCols.length = 0; v.propSig = 0;
    const T = this.S << (this.settings.levels - 1), top = this.settings.levels - 1;
    const rx0 = Math.floor((cam.x - 2.2 * T) / T), rx1 = Math.floor((cam.x + 2.2 * T) / T);
    const rz0 = Math.floor((cam.z - 2.2 * T) / T), rz1 = Math.floor((cam.z + 2.2 * T) / T);
    this.wants.length = 0;
    for (let rx = rx0; rx <= rx1; rx++) for (let rz = rz0; rz <= rz1; rz++) this.request(top, rx, rz);
    for (let rx = rx0; rx <= rx1; rx++) for (let rz = rz0; rz <= rz1; rz++) this.display(top, rx, rz);
  }

  private wantSplit(L: number, cx: number, cz: number): boolean {
    if (L === 0) return false;
    const s = this.S << L, x0 = cx * s, z0 = cz * s;
    const dx = Math.max(x0 - this.px, 0, this.px - x0 - s), dz = Math.max(z0 - this.pz, 0, this.pz - z0 - s);
    const dy = Math.max(YLO - this.py, 0, this.py - YHI);
    return Math.hypot(dx, dy, dz) < this.settings.splitK * s;
  }
  private covered(L: number, cx: number, cz: number): boolean {
    if (this.cache.ready(L, cx, cz)) return true;
    if (!this.wantSplit(L, cx, cz)) return L > 0 && this.cache.childrenReady(L, cx, cz);
    return this.childrenCovered(L, cx, cz);
  }
  private childrenCovered(L: number, cx: number, cz: number): boolean {
    const l = L - 1, x = cx * 2, z = cz * 2;
    return this.covered(l, x, z) && this.covered(l, x + 1, z) && this.covered(l, x, z + 1) && this.covered(l, x + 1, z + 1);
  }
  private want(L: number, cx: number, cz: number): void {
    const s = this.S << L;
    this.wants.push({ L, cx, cz, d: Math.hypot(cx * s + s / 2 - this.px, cz * s + s / 2 - this.pz) });
  }
  private request(L: number, cx: number, cz: number): void {
    const has = !!this.cache.get(L, cx, cz);
    if (!this.wantSplit(L, cx, cz)) { if (!has) this.want(L, cx, cz); return; }
    const l = L - 1, x = cx * 2, z = cz * 2;
    if (!has && !this.childrenCovered(L, cx, cz)) this.want(L, cx, cz);
    this.request(l, x, z); this.request(l, x + 1, z); this.request(l, x, z + 1); this.request(l, x + 1, z + 1);
  }
  private show(L: number, cx: number, cz: number): void {
    const r = this.cache.get(L, cx, cz)!, v = this.view;
    if (r.drawn === v.frame) return;
    r.drawn = v.frame; r.lastUsed = v.frame;
    v.perLevel[L]++;
    v.chunks += r.meshes.length; v.tris += r.tris; v.skirtTris += r.skirtTris; v.bytes += r.bytes; v.blockQuads += r.blockQuads || 0;
    if (r.props || r.smoke || r.glow) { v.propCols.push(r); v.propSig = (v.propSig * 31 + (columnKey(L, cx, cz) % 1000003)) % 1000000007; }
  }
  private display(L: number, cx: number, cz: number): void {
    const cache = this.cache;
    if (!this.wantSplit(L, cx, cz)) {
      if (cache.ready(L, cx, cz)) this.show(L, cx, cz);
      else if (L > 0 && cache.childrenReady(L, cx, cz)) {
        const l = L - 1, x = cx * 2, z = cz * 2;
        this.show(l, x, z); this.show(l, x + 1, z); this.show(l, x, z + 1); this.show(l, x + 1, z + 1);
      }
      return;
    }
    const l = L - 1, x = cx * 2, z = cz * 2;
    if (cache.ready(L, cx, cz) && !this.childrenCovered(L, cx, cz)) { this.show(L, cx, cz); return; }
    this.display(l, x, z); this.display(l, x + 1, z); this.display(l, x, z + 1); this.display(l, x + 1, z + 1);
  }
}
