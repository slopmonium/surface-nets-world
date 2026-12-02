// Point-sprite effects fed from the visible columns: smoke that rises and drifts downwind from chimneys and
// campfires, and glow: fae motes that wander round mushrooms and crystals, embers that rise off lava.
import * as THREE from 'three';
import COMMON from './shaders/common.glsl?raw';
import SMOKE_VERT from './shaders/smoke.vert.glsl?raw';
import SMOKE_FRAG from './shaders/smoke.frag.glsl?raw';
import GLOW_VERT from './shaders/glow.vert.glsl?raw';
import GLOW_FRAG from './shaders/glow.frag.glsl?raw';
import type { SharedUniforms } from './uniforms';

const PUFFS = 18, SMOKE_CAP = 600;
const MOTES = 22, GLOW_CAP = 900;

function dynamicAttrs<K extends string>(geo: THREE.BufferGeometry, spec: Record<K, number>, count: number): Record<K, THREE.BufferAttribute> {
  const out = {} as Record<K, THREE.BufferAttribute>;
  for (const k in spec) {
    out[k] = new THREE.BufferAttribute(new Float32Array(count * spec[k]), spec[k]).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(k, out[k]);
  }
  geo.setDrawRange(0, 0);
  return out;
}

export class ParticleLayers {
  private readonly smokeGeo = new THREE.BufferGeometry();
  private readonly glowGeo = new THREE.BufferGeometry();
  private readonly sAttr = dynamicAttrs(this.smokeGeo, { position: 3, aPhase: 1, aSeed: 1, aSize: 1 }, SMOKE_CAP * PUFFS);
  private readonly gAttr = dynamicAttrs(this.glowGeo, { position: 3, aSeed: 1, aType: 1 }, GLOW_CAP * MOTES);
  /** Pixels per world unit at distance 1, for point sizes. */
  private readonly uPixel = { value: 600 };

  constructor(scene: THREE.Scene, U: SharedUniforms) {
    const smokeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: Object.assign({}, U, { uPixel: this.uPixel }),
      vertexShader: SMOKE_VERT, fragmentShader: COMMON + SMOKE_FRAG
    });
    const glowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: Object.assign({}, U, { uPixel: this.uPixel }),
      vertexShader: GLOW_VERT, fragmentShader: COMMON + GLOW_FRAG
    });
    for (const p of [new THREE.Points(this.smokeGeo, smokeMat), new THREE.Points(this.glowGeo, glowMat)]) {
      p.frustumCulled = false;
      scene.add(p);
    }
  }

  /** Point sizes follow the drawing buffer height and the field of view. */
  resize(bufferHeight: number, fovDeg: number): void {
    this.uPixel.value = bufferHeight / (2 * Math.tan(fovDeg * Math.PI / 360));
  }

  rebuildSmoke(sources: ReadonlyArray<Float32Array | null>): void {
    const A = this.sAttr, pos = A.position.array as Float32Array, phase = A.aPhase.array as Float32Array, seed = A.aSeed.array as Float32Array, size = A.aSize.array as Float32Array;
    let n = 0;
    for (const a of sources) {
      if (!a) continue;
      for (let i = 0; i < a.length && n < SMOKE_CAP * PUFFS; i += 4)
        for (let p = 0; p < PUFFS; p++, n++) {
          pos[n * 3] = a[i]; pos[n * 3 + 1] = a[i + 1]; pos[n * 3 + 2] = a[i + 2];
          phase[n] = p / PUFFS;
          seed[n] = Math.abs(Math.sin(a[i] * 12.9898 + a[i + 2] * 78.233 + p * 4.1));
          size[n] = a[i + 3];
        }
    }
    for (const k in A) A[k as keyof typeof A].needsUpdate = true;
    this.smokeGeo.setDrawRange(0, n);
  }

  rebuildGlow(sources: ReadonlyArray<Float32Array | null>): void {
    const A = this.gAttr, pos = A.position.array as Float32Array, seed = A.aSeed.array as Float32Array, type = A.aType.array as Float32Array;
    let n = 0;
    for (const a of sources) {
      if (!a) continue;
      for (let i = 0; i < a.length && n < GLOW_CAP * MOTES; i += 4)
        for (let k = 0; k < MOTES; k++, n++) {
          pos[n * 3] = a[i]; pos[n * 3 + 1] = a[i + 1]; pos[n * 3 + 2] = a[i + 2];
          seed[n] = Math.abs(Math.sin(a[i] * 12.9898 + a[i + 2] * 78.233 + k * 4.1));
          type[n] = a[i + 3];
        }
    }
    for (const k in A) A[k as keyof typeof A].needsUpdate = true;
    this.glowGeo.setDrawRange(0, n);
  }
}
