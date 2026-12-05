// What a column build produces, and the messages between the main thread and the mesh workers.
// Everything here is plain typed arrays, so results can be transferred between threads without copying.

/** One Surface Nets chunk of a column. */
export interface ChunkMesh {
  cy: number;
  /** u16 positions in 1/512 of a cell, offset by 4 cells. */
  pos: Uint16Array;
  /** i8 normals. */
  nrm: Int8Array;
  /** u8 rgb plus a shader flag (glow amount, cobbles, or block style). */
  col: Uint8Array;
  idx: Uint16Array;
  /** Indices before the skirt triangles start. */
  mainCount: number;
  verts: number;
  /** Index offsets of the quad groups [x-low only, neither, z-low only] (stitched seams), or null. */
  layers: Uint32Array | null;
  /** Border vertices (x, y, z in samples, normal, rgba 0..255, 1 on block faces; 11 floats each) and open border edges (side, a, b). */
  seamV: Float32Array | null;
  seamE: Uint16Array | null;
}

/** Greedy-meshed blocks of a column, in blocks relative to (x0, 0, z0). */
export interface BlockMesh {
  pos: Float32Array; nrm: Int8Array; col: Uint8Array; idx: Uint32Array;
  x0: number; z0: number; verts: number;
}

/** Floats per prop instance record: x, y, z, sx, sy, sz, rot, kind, r, g, b. */
export const PROP_STRIDE = 11;

/**
 * Instance records: props are 11 floats each (x, y, z, sx, sy, sz, rot, kind, r, g, b), smoke sources 4 each
 * (x, y, z, size) and glow sources 4 each (x, y, z, kind).
 */
export interface ColumnProps { props: Float32Array | null; smoke: Float32Array | null; glow: Float32Array | null }

export interface ColumnResult extends ColumnProps {
  chunks: ChunkMesh[];
  /** How many chunks were sampled (including ones that turned out empty). */
  checked: number;
  blocks: BlockMesh | null;
}

/** Main thread to worker: build a column, or apply a block edit. */
export type WorkerRequest =
  | { kind: 'build'; id: number; L: number; cx: number; cz: number }
  | { kind: 'edit'; x: number; y: number; z: number; m: number };

/** Worker to main thread: a finished column. */
export interface WorkerResponse extends ColumnResult { id: number; ms: number }

/** The buffers of a result, for transferring it. */
export function transferables(r: ColumnResult): ArrayBuffer[] {
  const tr: ArrayBuffer[] = [];
  for (const c of r.chunks) {
    tr.push(c.pos.buffer as ArrayBuffer, c.nrm.buffer as ArrayBuffer, c.col.buffer as ArrayBuffer, c.idx.buffer as ArrayBuffer);
    if (c.layers) tr.push(c.layers.buffer as ArrayBuffer);
    if (c.seamV && c.seamE) tr.push(c.seamV.buffer as ArrayBuffer, c.seamE.buffer as ArrayBuffer);
  }
  if (r.blocks) tr.push(r.blocks.pos.buffer as ArrayBuffer, r.blocks.nrm.buffer as ArrayBuffer, r.blocks.col.buffer as ArrayBuffer, r.blocks.idx.buffer as ArrayBuffer);
  if (r.props) tr.push(r.props.buffer as ArrayBuffer);
  if (r.smoke) tr.push(r.smoke.buffer as ArrayBuffer);
  if (r.glow) tr.push(r.glow.buffer as ArrayBuffer);
  return tr;
}
