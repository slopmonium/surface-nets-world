import { describe, expect, it } from 'vitest';
import { polyDist } from '../src/world/core/polygon';
import { findTown, townAt, TOWN_GRID, townSurface, TownGround } from '../src/world/towns/registry';
import type { Town } from '../src/world/towns/town';

function someTowns(n: number): Town[] {
  const out: Town[] = [];
  for (let r = 0; out.length < n && r < 6; r++)
    for (let gx = -r; gx <= r; gx++) for (let gz = -r; gz <= r; gz++) {
      if (Math.max(Math.abs(gx), Math.abs(gz)) !== r) continue;
      const t = townAt(gx, gz);
      if (t && out.length < n) out.push(t);
    }
  return out;
}

describe('towns', () => {
  const towns = someTowns(4);

  it('are found and sit inside their grid cell', () => {
    expect(towns.length).toBeGreaterThan(0);
    for (const t of towns) {
      const gx = Math.floor(t.x / TOWN_GRID), gz = Math.floor(t.z / TOWN_GRID);
      expect(townAt(gx, gz)).toBe(t);
    }
  });

  it('have a wall with 3 or 4 gates, a market, and every ward a role', () => {
    for (const t of towns) {
      expect(t.gates.length).toBeGreaterThanOrEqual(3);
      expect(t.gates.length).toBeLessThanOrEqual(4);
      for (const g of t.gates) expect(Math.abs(polyDist(t.HE, g.x, g.z))).toBeLessThan(1e-6);
      expect(t.market).toBeDefined();
      expect(t.role).toHaveLength(t.cells.length);
      expect(t.role.filter(r => r === 'market')).toHaveLength(1);
    }
  });

  it('index every structure in their buckets', () => {
    for (const t of towns) {
      const indexed = new Set<unknown>();
      for (const L of t.buckets.values()) for (const s of L) indexed.add(s);
      expect(indexed.size).toBe(t.structs.length);
      for (const s of t.structs) {
        expect(s.bx0).toBeGreaterThanOrEqual(t.sx0);
        expect(s.bx1).toBeLessThanOrEqual(t.sx1);
      }
    }
  });

  it('pave the market and the streets round it', () => {
    const t = towns[0];
    expect(townSurface(t.market!.x, t.market!.z)).toBe(TownGround.Paving);
    expect(townSurface(t.x + 5000, t.z + 5000)).toBe(TownGround.None);
  });

  it('can be searched for, river towns included', () => {
    const r = findTown(520, 2150, true);
    expect(r).not.toBeNull();
    expect(r!.river).not.toBeNull();
    expect(r!.river!.W).toBeGreaterThanOrEqual(8);
  });
});
