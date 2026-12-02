// Pins the generated world. Column meshes, props, and the towns and landmarks travel finds are reduced to
// fingerprints and compared with tests/fixtures/world.json, first recorded from the original single-file
// version. After an intended change to world generation, refresh it with `npm run test:update`.
// Calls run in a fixed order, since towns are generated lazily and can depend on which neighbour came first.
import { describe, expect, it } from 'vitest';
import { World } from '../src/world/World';
import { digest } from './support/digest';

const S = World.S, START = { x: 520, z: 2150 };

describe('generated world', () => {
  const world = new World();

  it('matches the recorded fingerprints', async () => {
    const town = world.findTown(START.x, START.z, false)!, rtown = world.findTown(START.x, START.z, true)!;
    const landmarks = [0, 1, 2, 3, 4, 5].map(b => world.findLandmark(b, START.x, START.z)!);
    const spots = [START, town, rtown, town.gates[0], ...landmarks];
    const columns = [];
    for (const p of spots) for (const L of [0, 1, 2, 4, 6]) {
      const size = S << L, cx = Math.floor(p.x / size), cz = Math.floor(p.z / size);
      columns.push({ L, cx, cz, digest: digest(world.buildColumn(L, cx, cz)) });
    }
    const got = { towns: { walled: digest(town), river: digest(rtown) }, landmarks: digest(landmarks), columns };
    await expect(JSON.stringify(got, null, 1) + '\n').toMatchFileSnapshot('./fixtures/world.json');
  }, 120_000);

  it('keeps block edits', () => {
    const t = world.findTown(START.x, START.z, false)!, x = Math.round(t.x), z = Math.round(t.z), y = Math.round(world.ground(x, z)) + 40;
    expect(world.blockAt(x, y, z)).toBe(0);
    world.setBlock(x, y, z, 5);
    expect(world.blockAt(x, y, z)).toBe(5);
    world.setBlock(x, y, z, 0);
    expect(world.blockAt(x, y, z)).toBe(0);
  });
});
