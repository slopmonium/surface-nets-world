// Stitched seams: where columns of different levels meet, strips and corner patches join the two surfaces so the
// whole drawn terrain is closed. Builds the real LOD selection round a camera offline (tests/support/stitchHarness)
// and checks watertightness by welding every drawn triangle and stitch triangle (tests/support/closure).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { World } from '../src/world/World';
import { Stitcher } from '../src/render/Stitcher';
import { ColumnMeshFactory } from '../src/render/ColumnMeshes';
import { stitchAround, stitchRun } from './support/stitchHarness';
import { closure } from './support/closure';

const world = new World(), S = World.S;
const above = (x: number, z: number, lift: number) => ({ x, y: world.height(x, z) + lift, z });
const open = (c: ReturnType<typeof closure>) => ({ corner: c.corner, seam: c.seam, other: c.other, where: c.where });
const closed = { corner: 0, seam: 0, other: 0, where: { corner: [], seam: [], other: [] } };

describe('stitched seams', () => {
  // A mountain range with walls steeper than 45 degrees across seams; a floating island cut by column borders;
  // high peaks; a town, whose buildings (level 0 only) stand across level-0 seams; and a level-0 seam running along
  // a row of houses, where the coarse side has bare ground under the roofs.
  const spots: Record<string, [{ x: number; y: number; z: number }, number, number]> = {
    range: [above(4200, 600, 300), 5, 1.25],
    island: [{ x: 1079, y: 200, z: 906 }, 5, 1.25],
    peaks: [above(2600, 3600, 200), 5, 1.25],
    town: [above(520, 2150, 140), 5, 1.25],
    houses: [above(600, 2025, 45), 7, 1.25],
    // Low detail: neighbours several levels apart.
    'multi-level': [above(2938, 2744, 300), 7, 0.5],
    // A hole at a corner reaching farther than the corner patch's first box.
    'wide corner hole': [above(3584.365508325568, -1568.9015721757437, 300), 7, 0.5],
  };
  for (const [name, [cam, levels, splitK]] of Object.entries(spots)) {
    it(`closes the surface (${name})`, () => {
      const { drawn, stitcher } = stitchAround(world, cam, levels, { splitK });
      expect(stitcher.count).toBeGreaterThan(50);
      if (name === 'multi-level') expect(stitcher.multiLevel).toBeGreaterThan(0);
      expect(open(closure(drawn, S, stitcher))).toEqual(closed);
    }, 120_000);
  }

  it('finds the holes when nothing is stitched', () => {
    const { drawn } = stitchAround(world, spots.range[0], 5, { stitch: false });
    const c = closure(drawn, S, null);
    expect(c.seam + c.corner).toBeGreaterThan(1000);
    expect(c.other).toBe(0);
  }, 120_000);

  it('stays closed while the camera moves, reusing what it built', () => {
    const run = stitchRun(world, 7);
    for (let i = 0; i <= 8; i++) {
      const x = 400 + i * 40, z = 2150 - i * 25, { drawn, stitcher } = run.go(above(x, z, 30 + i * 3));
      expect(open(closure(drawn, S, stitcher))).toEqual(closed);
      // The same as stitching this view from scratch.
      const scene = new THREE.Scene(), mats = Array.from({ length: 8 }, () => new THREE.MeshBasicMaterial());
      const fresh = new Stitcher(scene, mats, S, new ColumnMeshFactory(scene, mats, S));
      fresh.setEnabled(true, [], false); fresh.update(drawn);
      expect(stitcher.tris).toBe(fresh.tris);
    }
  }, 300_000);
});
