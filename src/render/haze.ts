// Fog tint per biome, eased toward the mix of biomes under the camera.
import type { BiomeWeights } from '../world/World';
import type { SharedUniforms } from './uniforms';

const HAZE = [[1, 1, 1], [1.07, 0.98, 0.84], [0.9, 0.94, 1.1], [0.94, 1.0, 1.1], [1.07, 0.94, 1.0], [1.02, 0.84, 0.76]];

export function easeHaze(U: SharedUniforms, bw: BiomeWeights, dt: number): void {
  const k = Math.min(1, dt * 0.8), h = U.uHaze.value;
  for (let c = 0; c < 3; c++) {
    const want = HAZE[bw.b1][c] * bw.w1 + HAZE[bw.b2][c] * bw.w2;
    const cur = c === 0 ? h.r : c === 1 ? h.g : h.b, nv = cur + (want - cur) * k;
    if (c === 0) h.r = nv; else if (c === 1) h.g = nv; else h.b = nv;
  }
}
