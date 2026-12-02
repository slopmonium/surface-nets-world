// Deterministic hashing and value noise. Everything in the world is generated from these, so they must stay
// bit-for-bit stable: changing one reshapes the whole world.

export const smooth = (a: number, b: number, x: number): number => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};

export function hash2(x: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function vnoise(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  let fx = x - xi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

export function vnoise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = hash3(xi, yi, zi), b = hash3(xi + 1, yi, zi), c = hash3(xi, yi + 1, zi), d = hash3(xi + 1, yi + 1, zi);
  const e = hash3(xi, yi, zi + 1), f = hash3(xi + 1, yi, zi + 1), g = hash3(xi, yi + 1, zi + 1), h = hash3(xi + 1, yi + 1, zi + 1);
  const k0 = a + (b - a) * fx, k1 = c + (d - c) * fx, k2 = e + (f - e) * fx, k3 = g + (h - g) * fx;
  const m0 = k0 + (k1 - k0) * fy, m1 = k2 + (k3 - k2) * fy;
  return m0 + (m1 - m0) * fz;
}

/** Fractal sum of value noise, normalised to 0..1. */
export function fbm2(x: number, z: number, oct: number): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { s += a * vnoise(x * f + o * 17.3, z * f - o * 9.1); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

/** Ridged multifractal, 0..1: sharp crests for mountain ranges. */
export function ridged(x: number, z: number): number {
  let s = 0, a = 0.5, f = 1, w = 1, n = 0;
  for (let o = 0; o < 4; o++) {
    let r = 1 - Math.abs(2 * vnoise(x * f + o * 31.7, z * f + o * 11.3) - 1);
    r *= r; r *= w; w = Math.min(1, r * 1.8);
    s += r * a; n += a; a *= 0.5; f *= 2.1;
  }
  return s / n;
}

/** A small seeded generator (mulberry32) for layouts that need a sequence of random numbers. */
export function rng32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick from [[weight, value], ...] with r in 0..1. */
export function pickWeighted<T>(r: number, list: ReadonlyArray<readonly [number, T]>): T {
  let s = 0;
  for (const e of list) s += e[0];
  let u = r * s;
  for (const e of list) { u -= e[0]; if (u <= 0) return e[1]; }
  return list[list.length - 1][1];
}

/** Memoises a per-grid-cell generator, keyed by integer cell coordinates. */
export function cellCache<T>(make: (gx: number, gz: number) => T): (gx: number, gz: number) => T {
  const cache = new Map<number, T>();
  return (gx, gz) => {
    const key = (gx + 1e6) * 2e6 + (gz + 1e6);
    if (cache.has(key)) return cache.get(key) as T;
    const v = make(gx, gz);
    cache.set(key, v);
    return v;
  };
}
