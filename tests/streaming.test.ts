// The streaming pipeline with fake workers and a fake mesh factory: no WebGL or threads needed.
import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { BuildScheduler, type ColumnSource } from '../src/streaming/BuildScheduler';
import { ColumnCache, ColumnState } from '../src/streaming/ColumnCache';
import { Streamer, type MeshFactory } from '../src/streaming/Streamer';
import type { ColumnResult, WorkerRequest, WorkerResponse } from '../src/world/protocol';

const empty = (): ColumnResult => ({ chunks: [], checked: 0, blocks: null, props: null, smoke: null, glow: null });

class FakeWorker {
  sent: WorkerRequest[] = [];
  onmessage: ((e: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: (() => void) | null = null;
  terminated = false;
  postMessage(m: WorkerRequest): void { this.sent.push(m); }
  terminate(): void { this.terminated = true; }
  /** Finishes the oldest build this worker was given. */
  finish(): void {
    const job = this.sent.find(m => m.kind === 'build') as Extract<WorkerRequest, { kind: 'build' }>;
    this.sent.splice(this.sent.indexOf(job), 1);
    this.onmessage!({ data: { ...empty(), id: job.id, ms: 1 } } as MessageEvent<WorkerResponse>);
  }
}

const source: ColumnSource = { buildColumn: () => empty() };
const pool = () => {
  const workers: FakeWorker[] = [];
  return { workers, create: () => { const w = new FakeWorker(); workers.push(w); return w as unknown as Worker; } };
};

describe('build scheduler', () => {
  it('sends coarse columns first and at most three jobs per worker', () => {
    const cache = new ColumnCache(), p = pool(), s = new BuildScheduler(cache, source, p.create);
    const jobs = [{ L: 0, cx: 0, cz: 0, d: 1 }, { L: 3, cx: 0, cz: 0, d: 9 }, { L: 3, cx: 1, cz: 0, d: 2 }];
    for (let i = 0; i < 40; i++) jobs.push({ L: 1, cx: i, cz: 5, d: i });
    const waiting = s.dispatch(jobs, 1);
    const first = p.workers[0].sent[0] as Extract<WorkerRequest, { kind: 'build' }>;
    expect(first.L).toBe(3);
    expect(first.cx).toBe(1);                                    // the nearer of the two coarse columns
    for (const w of p.workers) expect(w.sent.length).toBeLessThanOrEqual(3);
    expect(s.inFlight + waiting).toBe(jobs.length);
  });

  it('hands out the next job as soon as one finishes', () => {
    const cache = new ColumnCache(), p = pool(), s = new BuildScheduler(cache, source, p.create);
    const jobs = Array.from({ length: 30 }, (_, i) => ({ L: 0, cx: i, cz: 0, d: i }));
    s.dispatch(jobs, 1);
    const w = p.workers[0], before = s.inFlight;
    w.finish();
    expect(s.arrivals).toHaveLength(1);
    expect(s.inFlight).toBe(before);
  });

  it('broadcasts edits to every worker', () => {
    const p = pool(), s = new BuildScheduler(new ColumnCache(), source, p.create);
    s.broadcastEdit(1, 2, 3, 5);
    for (const w of p.workers) expect(w.sent).toEqual([{ kind: 'edit', x: 1, y: 2, z: 3, m: 5 }]);
  });

  it('builds on the main thread once a worker fails', () => {
    const cache = new ColumnCache(), p = pool(), s = new BuildScheduler(cache, source, p.create);
    s.dispatch([{ L: 2, cx: 0, cz: 0, d: 0 }], 1);
    p.workers[0].onerror!();
    expect(p.workers.every(w => w.terminated)).toBe(true);
    expect(s.workerCount).toBe(0);
    expect(cache.size).toBe(0);                                  // columns that were being meshed are dropped
    s.dispatch([{ L: 2, cx: 0, cz: 0, d: 0 }], 2);
    expect(s.arrivals).toHaveLength(1);
  });
});

describe('streamer', () => {
  const fakeMeshes = (): MeshFactory & { disposed: number } => ({
    disposed: 0,
    create: () => ({ meshes: [{ visible: false } as THREE.Mesh], tris: 2, skirtTris: 0, bytes: 10, blockQuads: 0, ymin: 0, ymax: 32 }),
    dispose(m) { this.disposed += m.length; },
    setSkirts: () => {}
  });
  const effects = { rebuildProps: () => {}, rebuildSmoke: () => {}, rebuildGlow: () => {} };

  function streamUntilSettled() {
    const cache = new ColumnCache(), p = pool(), meshes = fakeMeshes();
    const scheduler = new BuildScheduler(cache, source, p.create);
    const streamer = new Streamer(cache, { levels: 3, splitK: 1.25 }, 32, meshes, scheduler, effects);
    for (let f = 0; f < 200; f++) {
      streamer.update({ x: 0, y: 40, z: 0 });
      for (const w of p.workers) while (w.sent.some(m => m.kind === 'build')) w.finish();
    }
    return { cache, streamer, meshes, workers: p.workers };
  }

  it('fills the view and shows only drawn columns', () => {
    const { cache, streamer } = streamUntilSettled();
    expect(streamer.queued).toBe(0);
    expect(streamer.view.perLevel[0]).toBeGreaterThan(0);
    for (const r of cache.values()) for (const m of r.meshes) expect(m.visible).toBe(r.drawn === streamer.frame);
  });

  it('rebuilds drawn columns after an edit and drops hidden ones', () => {
    const { cache, streamer, meshes, workers } = streamUntilSettled();
    const before = cache.size, disposedBefore = meshes.disposed;
    streamer.invalidate(5, 5);
    const stale = [...cache.values()].filter(r => r.stale);
    expect(stale.length).toBeGreaterThan(0);
    for (const r of stale) expect(r.drawn).toBe(streamer.frame);
    const dropped = before - cache.size;                         // cached but not on screen: simply forgotten
    expect(meshes.disposed - disposedBefore).toBe(dropped);
    streamer.update({ x: 0, y: 40, z: 0 });
    expect(stale.every(r => r.refreshing && !r.stale && r.state === ColumnState.Ready)).toBe(true);
    for (const w of workers) while (w.sent.some(m => m.kind === 'build')) w.finish();
    streamer.update({ x: 0, y: 40, z: 0 });
    expect(stale.every(r => !r.refreshing)).toBe(true);           // new meshes swapped in for the old ones
    expect(meshes.disposed - disposedBefore).toBe(dropped + stale.length);
  });
});
