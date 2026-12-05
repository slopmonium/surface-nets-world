// Stitched seams (sketch): every terrain border edge where two levels meet gets a triangle, steep walls and
// island rims included. Builds the real LOD selection round a camera offline (tests/support/stitchHarness).
import { describe, expect, it } from 'vitest';
import { World } from '../src/world/World';
import { stitchAround } from './support/stitchHarness';

describe('stitched seams', () => {
  const world = new World();
  // Mountain range with walls steeper than 45 degrees across the seams; a floating island cut by column borders.
  const spots: Record<string, { x: number; y: number; z: number }> = {
    range: { x: 4200, y: world.height(4200, 600) + 300, z: 600 },
    island: { x: 1079, y: 200, z: 906 },
  };
  for (const [name, cam] of Object.entries(spots)) {
    it(`leaves no terrain border edge unjoined (${name})`, () => {
      const a = stitchAround(world, cam, 5).stitcher.auditAll();
      expect(a.strips).toBeGreaterThan(50);
      expect(a.steepEdges).toBeGreaterThan(20);
      expect({ missing: a.missing, steepMissing: a.steepMissing }).toEqual({ missing: 0, steepMissing: 0 });
    }, 60_000);
  }
});
