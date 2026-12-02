import { describe, expect, it } from 'vitest';
import { Destination, planTravel } from '../src/input/travel';
import { World } from '../src/world/World';

describe('travel', () => {
  const world = new World();
  const w = {
    water: World.WATER,
    height: (x: number, z: number) => world.height(x, z),
    islandAt: (gx: number, gz: number) => world.islandAt(gx, gz),
    findTown: (x: number, z: number, r: boolean) => world.findTown(x, z, r),
    findLandmark: (b: number, x: number, z: number) => world.findLandmark(b, x, z)
  };

  it('looks down on a town from above its wall', () => {
    const plan = planTravel(w, Destination.WalledTown, { x: 520, z: 2150 });
    expect(plan.camera).not.toBeNull();
    expect(plan.camera!.y).toBeGreaterThan(plan.target!.y);
    expect(plan.note).toMatch(/^Showing the nearest walled town/);
  });

  it('frames each biome landmark', () => {
    for (let b = 0; b < 6; b++) {
      const plan = planTravel(w, b, { x: 520, z: 2150 });
      expect(plan.camera).not.toBeNull();
      expect(plan.camera!.y).toBeGreaterThan(world.height(plan.camera!.x, plan.camera!.z));
    }
  });
});
