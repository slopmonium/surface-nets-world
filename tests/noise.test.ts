import { describe, expect, it } from 'vitest';
import { cellCache, fbm2, hash2, pickWeighted, rng32, vnoise } from '../src/world/core/noise';

describe('noise and randomness', () => {
  it('hashes deterministically into [0, 1)', () => {
    for (let i = 0; i < 200; i++) {
      const h = hash2(i * 7 - 300, i * 13 + 5);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      expect(hash2(i * 7 - 300, i * 13 + 5)).toBe(h);
    }
  });

  it('value noise is continuous', () => {
    expect(Math.abs(vnoise(10.5, 3.25) - vnoise(10.5001, 3.25))).toBeLessThan(1e-3);
    const f = fbm2(1.7, -2.2, 3);
    expect(f).toBeGreaterThanOrEqual(0);
    expect(f).toBeLessThanOrEqual(1);
  });

  it('seeded streams repeat', () => {
    const a = rng32(1234), b = rng32(1234), c = rng32(1235);
    const sa = Array.from({ length: 5 }, a), sb = Array.from({ length: 5 }, b), sc = Array.from({ length: 5 }, c);
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
  });

  it('picks by weight', () => {
    const list = [[1, 'a'], [3, 'b']] as const;
    expect(pickWeighted(0.2, list)).toBe('a');
    expect(pickWeighted(0.3, list)).toBe('b');
    expect(pickWeighted(1, list)).toBe('b');
  });

  it('caches per cell', () => {
    let calls = 0;
    const f = cellCache((gx, gz) => { calls++; return gx * 10 + gz; });
    expect(f(1, 2)).toBe(12);
    expect(f(1, 2)).toBe(12);
    expect(f(-1, 2)).toBe(-8);
    expect(calls).toBe(2);
  });
});
