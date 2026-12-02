import { describe, expect, it } from 'vitest';
import { ColumnCache, ColumnState } from '../src/streaming/ColumnCache';
import { LodSelector } from '../src/streaming/LodSelector';

describe('LOD selection', () => {
  const S = 32, settings = { levels: 4, splitK: 1.25 };

  it('asks for coarse columns first and draws nothing until they are ready', () => {
    const cache = new ColumnCache(), lod = new LodSelector(cache, settings, S);
    lod.select({ x: 0, y: 100, z: 0 }, 1);
    const top = settings.levels - 1;
    expect(lod.wants.some(w => w.L === top)).toBe(true);
    expect(lod.view.perLevel.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('draws ready columns, finer near the camera', () => {
    const cache = new ColumnCache(), lod = new LodSelector(cache, settings, S);
    for (let frame = 1; frame < 6; frame++) {
      lod.select({ x: 10, y: 60, z: 10 }, frame);
      for (const w of lod.wants) cache.byKey(cache.add(w.L, w.cx, w.cz, frame))!.state = ColumnState.Ready;
    }
    lod.select({ x: 10, y: 60, z: 10 }, 9);
    expect(lod.view.perLevel[0]).toBeGreaterThan(0);
    expect(lod.view.perLevel[settings.levels - 1]).toBeGreaterThan(0);
    expect(lod.wants).toHaveLength(0);
  });
});
