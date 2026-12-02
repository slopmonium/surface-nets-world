// Hands column jobs to a pool of mesh workers (or, if workers can't start, builds them on the main thread a few
// milliseconds per frame). Finished results queue up in `arrivals` for the streamer to install.
import { ColumnState, columnKey, type ColumnCache } from './ColumnCache';
import type { ColumnJob } from './LodSelector';
import type { ColumnResult, WorkerRequest, WorkerResponse } from '../world/protocol';

/** Builds columns on the main thread when workers aren't available. */
export interface ColumnSource { buildColumn(L: number, cx: number, cz: number): ColumnResult }

interface PooledWorker { worker: Worker; busy: number }

/** Jobs each worker may have in flight. */
const PER_WORKER = 3;
/** Main-thread fallback budget per frame, in ms. */
const MAIN_THREAD_MS = 8;

export class BuildScheduler {
  readonly arrivals: WorkerResponse[] = [];
  private workers: PooledWorker[] = [];
  private failed = false;
  private pending: ColumnJob[] = [];
  private frame = 0;

  constructor(private readonly cache: ColumnCache, private readonly world: ColumnSource, createWorker: () => Worker) {
    try {
      const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
      for (let i = 0; i < n; i++) {
        const w: PooledWorker = { worker: createWorker(), busy: 0 };
        // Hand the next job over as soon as one finishes, so throughput doesn't depend on frame rate.
        w.worker.onmessage = (e: MessageEvent<WorkerResponse>) => { w.busy--; this.arrivals.push(e.data); this.feed(w); };
        w.worker.onerror = () => this.fallBackToMainThread();
        this.workers.push(w);
      }
    } catch {
      this.fallBackToMainThread();
    }
  }

  get workerCount(): number { return this.workers.length; }
  get inFlight(): number { let n = 0; for (const w of this.workers) n += w.busy; return n; }

  /** Sends a block edit to every worker's copy of the world. */
  broadcastEdit(x: number, y: number, z: number, m: number): void {
    const msg: WorkerRequest = { kind: 'edit', x, y, z, m };
    for (const w of this.workers) w.worker.postMessage(msg);
  }

  /** Queues this frame's jobs (rebuilds after edits first, then coarse before fine, then nearest). Returns how many wait. */
  dispatch(wants: ColumnJob[], frame: number): number {
    this.frame = frame;
    wants.sort((a, b) => ((b.refresh ? 1 : 0) - (a.refresh ? 1 : 0)) || (b.L - a.L) || (a.d - b.d));
    this.pending = wants.slice();
    if (this.workers.length) {
      for (const w of this.workers) this.feed(w);
    } else {
      const t0 = performance.now();
      while (this.pending.length && performance.now() - t0 < MAIN_THREAD_MS) {
        const job = this.pending.shift()!, key = this.claim(job);
        if (key === false) continue;
        const t1 = performance.now();
        const res = this.world.buildColumn(job.L, job.cx, job.cz);
        this.arrivals.push({ ...res, id: key, ms: performance.now() - t1 });
      }
    }
    return this.pending.length;
  }

  /** Claims a job: a new column, or a rebuild of one an edit made stale. False if there is nothing to do. */
  private claim(job: ColumnJob): number | false {
    const key = columnKey(job.L, job.cx, job.cz), r = this.cache.byKey(key);
    if (job.refresh) {
      if (!r || r.state !== ColumnState.Ready || r.refreshing || !r.stale) return false;
      r.refreshing = true; r.stale = false;
      return key;
    }
    if (r) return false;
    return this.cache.add(job.L, job.cx, job.cz, this.frame);
  }

  private feed(w: PooledWorker): void {
    while (w.busy < PER_WORKER && this.pending.length) {
      const job = this.pending.shift()!, key = this.claim(job);
      if (key === false) continue;
      w.busy++;
      const msg: WorkerRequest = { kind: 'build', id: key, L: job.L, cx: job.cx, cz: job.cz };
      w.worker.postMessage(msg);
    }
  }

  private fallBackToMainThread(): void {
    if (this.failed) return;
    this.failed = true;
    this.workers.forEach(w => { try { w.worker.terminate(); } catch { /* already gone */ } });
    this.workers = [];
    this.cache.dropMeshing();
  }
}
