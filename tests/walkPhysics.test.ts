import { describe, expect, it } from 'vitest';
import { boxClear, floorAt, standSpot, WalkBody, type Solid } from '../src/input/walkPhysics';

/** Flat ground at y = 10 with a 3-block wall along x = 5 and a single kerb block at (0, 10, 3), its top at 10.5. */
const flat: Solid = {
  water: 0,
  ground: () => 10,
  blockAt: (x, y, z) => (x === 5 && y >= 11 && y <= 13) || (x === 0 && y === 10 && z === 3) ? 2 : 0,
  townSurface: () => 0
};

describe('walking', () => {
  it('collides with blocks', () => {
    expect(boxClear(flat, 0, 10, 0)).toBe(true);
    expect(boxClear(flat, 5, 10, 0)).toBe(false);
    expect(floorAt(flat, 0, 10, 3)).toBe(10.5);
    expect(floorAt(flat, 0, 10, 0)).toBe(10);
  });

  it('stops at a wall and steps up onto a block', () => {
    const b = new WalkBody(flat);
    b.place(0, 10, 0);
    for (let i = 0; i < 60; i++) b.step(1 / 30, 1, 0, 4.3, false);
    expect(b.x).toBeLessThan(5 - 0.3);
    b.place(0, 10, 0);
    for (let i = 0; i < 22; i++) b.step(1 / 30, 0, 1, 4.3, false);
    expect(b.z).toBeGreaterThan(2.6);
    expect(b.y).toBeCloseTo(10.5);
  });

  it('jumps and lands again', () => {
    const b = new WalkBody(flat);
    b.place(-5, 10, -5);
    b.step(1 / 30, 0, 0, 0, true);
    expect(b.y).toBeGreaterThan(10);
    for (let i = 0; i < 60; i++) b.step(1 / 30, 0, 0, 0, false);
    expect(b.y).toBe(10);
    expect(b.onGround).toBe(true);
  });

  it('finds open ground to stand on', () => {
    const s = standSpot(flat, 5, 0);
    expect(boxClear(flat, s.x, s.y, s.z)).toBe(true);
  });
});
