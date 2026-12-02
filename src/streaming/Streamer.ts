// Streams the world round the camera: each frame it picks columns to draw and request (LodSelector), hands
// jobs to the workers (BuildScheduler), installs finished columns as meshes, evicts old ones, and keeps the
// props, smoke and glow layers fed from whatever is drawn.
import type * as THREE from 'three';
import type { ColumnResult, WorkerResponse } from '../world/protocol';
import type { BuildScheduler } from './BuildScheduler';
import { ColumnState, columnKey, type ColumnCache, type ColumnRecord } from './ColumnCache';
import { LodSelector, MAX_LEVELS, type FrameView, type LodSettings } from './LodSelector';

/** A column's meshes, with the numbers the stats and chunk outlines need. */
export interface ColumnMeshSet {
  meshes: THREE.Mesh[];
  tris: number; skirtTris: number; bytes: number; blockQuads: number;
  /** Vertical extent of the chunks. */
  ymin: number; ymax: number;
}

/** Turns finished columns into scene meshes and back. */
export interface MeshFactory {
  create(res: ColumnResult, L: number, cx: number, cz: number, skirts: boolean): ColumnMeshSet;
  dispose(meshes: readonly THREE.Mesh[]): void;
  setSkirts(meshes: readonly THREE.Mesh[], on: boolean): void;
}

/** Whoever draws the per-column effects. */
export interface EffectSink {
  rebuildProps(records: ReadonlyArray<Float32Array | null>): void;
  rebuildSmoke(records: ReadonlyArray<Float32Array | null>): void;
  rebuildGlow(records: ReadonlyArray<Float32Array | null>): void;
}

/** Install budget per frame, in ms. */
const ACCEPT_MS = 4;

export class Streamer {
  private readonly lod: LodSelector;
  private frameNo = 0;
  private lastPropSig = -1;
  private propAge = 0;
  private forceProps = false;
  /** Jobs still waiting after the last dispatch. */
  queued = 0;
  /** Chunks meshed so far, and the worker time they took. */
  builtChunks = 0;
  buildMs = 0;
  private skirts = true;

  constructor(private readonly cache: ColumnCache, settings: LodSettings, private readonly S: number, private readonly meshes: MeshFactory,
              private readonly scheduler: BuildScheduler, private readonly effects: EffectSink) {
    this.lod = new LodSelector(this.cache, settings, S);
  }

  get frame(): number { return this.frameNo; }
  get view(): FrameView { return this.lod.view; }

  update(cam: { x: number; y: number; z: number }): void {
    const frame = ++this.frameNo;
    this.lod.select(cam, frame);
    const wants = this.lod.wants;
    for (const r of this.cache.values()) {
      if (r.state !== ColumnState.Ready) continue;
      const vis = r.drawn === frame;
      for (const m of r.meshes) m.visible = vis;
      if (vis && r.stale && !r.refreshing) wants.push({ L: r.L, cx: r.cx, cz: r.cz, d: 0, refresh: true });
    }
    const view = this.lod.view;
    this.propAge++;
    if ((view.propSig !== this.lastPropSig || this.forceProps) && this.propAge > 4) {
      this.effects.rebuildProps(view.propCols.map(r => r.props));
      this.effects.rebuildSmoke(view.propCols.map(r => r.smoke));
      this.effects.rebuildGlow(view.propCols.map(r => r.glow));
      this.lastPropSig = view.propSig; this.propAge = 0; this.forceProps = false;
    }
    this.queued = this.scheduler.dispatch(wants, frame);
    const t0 = performance.now(), arrivals = this.scheduler.arrivals;
    while (arrivals.length && performance.now() - t0 < ACCEPT_MS) this.accept(arrivals.shift()!);
    this.cache.evict(frame, r => this.meshes.dispose(r.meshes));
  }

  private accept(res: WorkerResponse): void {
    const r = this.cache.byKey(res.id);
    if (!r) return;
    if (r.state === ColumnState.Ready) {                      // a rebuild after an edit: swap the new meshes in for the old
      this.meshes.dispose(r.meshes);
      r.refreshing = false;
      this.forceProps = true;
    }
    const set = this.meshes.create(res, r.L, r.cx, r.cz, this.skirts);
    r.state = ColumnState.Ready;
    r.meshes = set.meshes; r.tris = set.tris; r.skirtTris = set.skirtTris; r.bytes = set.bytes;
    r.ymin = set.ymin; r.ymax = set.ymax; r.blockQuads = set.blockQuads;
    r.props = res.props || null; r.smoke = res.smoke || null; r.glow = res.glow || null;
    this.builtChunks += res.chunks.length;
    this.buildMs += res.ms;
  }

  /** Columns drawn this frame. */
  *drawn(): Generator<ColumnRecord> {
    for (const r of this.cache.values()) if (r.state === ColumnState.Ready && r.drawn === this.frameNo) yield r;
  }

  /** An edit changes one voxel; every level's column around it is rebuilt (on screen) or dropped (off screen). */
  invalidate(x: number, z: number): void {
    for (let L = 0; L < MAX_LEVELS; L++) {
      const s = this.S << L, keys = new Set<number>();
      for (const [dx, dz] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) keys.add(columnKey(L, Math.floor((x + dx) / s), Math.floor((z + dz) / s)));
      for (const k of keys) {
        const r = this.cache.byKey(k);
        if (!r) continue;
        if (r.state === ColumnState.Meshing || r.refreshing || r.drawn === this.frameNo) r.stale = true;
        else { this.meshes.dispose(r.meshes); this.cache.delete(k); }
      }
    }
  }

  setSkirts(on: boolean): void {
    this.skirts = on;
    for (const r of this.cache.values()) this.meshes.setSkirts(r.meshes, on);
  }

  /** Meshes drawn this frame, for picking. */
  pickable(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const r of this.drawn()) out.push(...r.meshes);
    return out;
  }
}
