// One job = one column of chunks at one level: sample the ground once, fill and mesh each chunk the surface,
// an island or a block reaches, mesh the blocks separately beyond level 0, and gather the column's props.
import { BC, P, S } from './core/constants';
import type { BlockStore } from './blocks/BlockStore';
import { meshBlocks } from './blocks/greedyMesher';
import { DensityGrid } from './meshing/DensityGrid';
import { SurfaceNetsMesher } from './meshing/surfaceNets';
import { columnProps } from './props/columnProps';
import { islandsNear } from './sites/islands';
import { height, noiseAmp } from './surface';
import type { ChunkMesh, ColumnResult } from './protocol';

export class ColumnBuilder {
  private readonly grid = new DensityGrid();
  private readonly mesher = new SurfaceNetsMesher();

  constructor(private readonly blocks: BlockStore) {}

  build(L: number, cx: number, cz: number): ColumnResult {
    const grid = this.grid;
    const step = 1 << L, size = S * step, ox = cx * size - step, oz = cz * size - step, ext = (P - 1) * step;
    const { hmin, hmax } = grid.sampleColumn(L, cx, cz, height, noiseAmp);
    // Level 0 voxelizes blocks into the terrain. Every other level meshes them separately.
    const blocks = L === 0 ? this.blocks.chunksIn(ox, oz, ox + ext, oz + ext) : [];
    const islands = islandsNear(ox, oz, ox + ext, oz + ext);
    const spans: [number, number][] = [[hmin - 14, hmax + 14]];
    for (const b of blocks) spans.push([b.cy * BC, b.cy * BC + BC - 1]);
    for (const i of islands) spans.push([i.y0, i.y1]);
    let lo = Infinity, hi = -Infinity;
    for (const s of spans) { lo = Math.min(lo, s[0]); hi = Math.max(hi, s[1]); }
    const chunks: ChunkMesh[] = [];
    let checked = 0;
    for (let cy = Math.floor((lo - step) / size); cy <= Math.floor((hi + step) / size); cy++) {
      const y0 = cy * size - step, y1 = (cy + 1) * size + step;
      if (!spans.some(s => s[1] >= y0 && s[0] <= y1)) continue;   // skip the empty air between ground and islands
      checked++;
      if (!grid.fill(L, cx, cy, cz, blocks, islands)) continue;
      const m = this.mesher.mesh(grid, L, cx, cy, cz);
      if (m) chunks.push(m);
    }
    const pr = L <= 4 ? columnProps(L, cx, cz) : { props: null, smoke: null, glow: null };
    // Ground heights for the block mesher come from this column's own height grid.
    const groundAt = (wx: number, wz: number) => grid.groundAt(L, cx, cz, wx, wz);
    return { chunks, checked, blocks: L > 0 ? meshBlocks(this.blocks, L, cx, cz, groundAt) : null, props: pr.props, smoke: pr.smoke, glow: pr.glow };
  }
}
