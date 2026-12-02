// A mesh worker: its own copy of the world, building columns on request and applying block edits so its
// copy stays in step with the main thread's.
import { World } from '../world/World';
import { transferables, type WorkerRequest, type WorkerResponse } from '../world/protocol';

const world = new World();

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const d = e.data;
  if (d.kind === 'edit') { world.setBlock(d.x, d.y, d.z, d.m); return; }
  const t0 = performance.now();
  const r = world.buildColumn(d.L, d.cx, d.cz);
  const res: WorkerResponse = { ...r, id: d.id, ms: performance.now() - t0 };
  (self as unknown as Worker).postMessage(res, transferables(r));
};
