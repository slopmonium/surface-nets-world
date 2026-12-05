// The legend of columns drawn per level, and the performance numbers, refreshed a few times a second.
import { LEVEL_HEX } from '../render/levels';
import type { FrameView } from '../streaming/LodSelector';

export interface Stats {
  frameMs: number;
  view: FrameView;
  propsDrawn: number;
  cachedColumns: number;
  workers: number;
  queued: number; inFlight: number;
  builtChunks: number; buildMs: number;
  edits: number;
  /** Stitched seams, or null when skirts are used. */
  stitch: { tris: number; ms: number } | null;
}

const $ = (id: string) => document.getElementById(id);
const text = (id: string, s: string) => { const el = $(id); if (el) el.textContent = s; };

export class StatsPanel {
  private levels = 0;

  constructor(private readonly S: number) {}

  buildLegend(levels: number): void {
    this.levels = levels;
    const legend = $('legend')!;
    legend.innerHTML = '';
    for (let L = 0; L < levels; L++) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><span class="sw" style="background:${LEVEL_HEX[L]}"></span>Level ${L}</td>` +
        `<td class="num muted">${(this.S << L).toLocaleString()} blocks</td><td class="num" id="lv-${L}">0</td>`;
      legend.appendChild(tr);
    }
  }

  show(s: Stats): void {
    const v = s.view;
    text('st-frame', s.frameMs.toFixed(1) + ' ms');
    text('st-chunks', v.chunks.toLocaleString());
    text('st-tris', Math.round(v.tris).toLocaleString());
    text('st-skirt', v.tris ? (100 * v.skirtTris / v.tris).toFixed(1) + '%' : '–');
    text('st-trees', s.propsDrawn.toLocaleString());
    text('st-mem', (v.bytes / 1048576).toFixed(1) + ' MB');
    text('st-cache', s.cachedColumns.toLocaleString());
    text('st-workers', s.workers ? String(s.workers) : 'main thread');
    text('st-queue', `${s.queued} · ${s.inFlight}`);
    text('st-chunkms', s.builtChunks ? (s.buildMs / s.builtChunks).toFixed(2) + ' ms' : '–');
    text('st-built', s.builtChunks.toLocaleString());
    text('st-bquads', v.blockQuads.toLocaleString());
    text('st-edits', s.edits.toLocaleString());
    text('st-stitch', s.stitch ? `${s.stitch.tris.toLocaleString()} · ${s.stitch.ms.toFixed(2)} ms` : '–');
    for (let L = 0; L < this.levels; L++) text('lv-' + L, String(v.perLevel[L]));
  }
}
