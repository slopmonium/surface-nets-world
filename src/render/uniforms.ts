// Uniforms every material shares (sun, sky, fog, water, time), and the three sky presets that set them.
import * as THREE from 'three';

export type SkyName = 'morning' | 'golden' | 'dusk';

interface SkyPreset {
  /** Sun elevation and azimuth in degrees. */
  elev: number; az: number;
  sun: string; sunI: number; zenith: string; mid: string; horizon: string;
  skyAmb: string; skyAmbI: number; ground: string; groundI: number; water: string; deep: string;
  exposure: number; fog: number;
}

const SKIES: Record<SkyName, SkyPreset> = {
  morning: { elev: 22, az: 48, sun: '#fff1da', sunI: 2.5, zenith: '#3f78c8', mid: '#8fb8e2', horizon: '#d6e6ef', skyAmb: '#a3bfdf', skyAmbI: 0.62, ground: '#6c644f', groundI: 0.32, water: '#2d7380', deep: '#1f5767', exposure: 0.95, fog: 1.0 },
  golden: { elev: 9, az: 193, sun: '#ffbe7d', sunI: 3.4, zenith: '#3a69b8', mid: '#9cc0e0', horizon: '#f8c792', skyAmb: '#93a9d6', skyAmbI: 0.46, ground: '#5c4838', groundI: 0.32, water: '#2a6178', deep: '#204b62', exposure: 1.0, fog: 1.1 },
  dusk: { elev: 2.5, az: 168, sun: '#ff8d60', sunI: 2.4, zenith: '#252c5e', mid: '#8a6f9e', horizon: '#ee9c7c', skyAmb: '#7275aa', skyAmbI: 0.62, ground: '#3c2e3a', groundI: 0.32, water: '#283f6b', deep: '#1d2e54', exposure: 1.15, fog: 1.25 }
};

/** A hex colour in linear space, optionally scaled. */
export const lin = (hex: string, k = 1): THREE.Color => new THREE.Color(hex).convertSRGBToLinear().multiplyScalar(k);

export function createSharedUniforms(waterLevel: number) {
  return {
    uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() },
    uZenith: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
    uSkyAmb: { value: new THREE.Color() }, uGroundAmb: { value: new THREE.Color() },
    uWaterCol: { value: new THREE.Color() }, uDeepCol: { value: new THREE.Color() },
    uFog: { value: 0.0003 }, uFogK: { value: 1 }, uWater: { value: waterLevel }, uExposure: { value: 1 },
    uTime: { value: 0 }, uTintOn: { value: 0 }, uHaze: { value: new THREE.Color(1, 1, 1) }
  };
}
export type SharedUniforms = ReturnType<typeof createSharedUniforms>;

export function applySky(U: SharedUniforms, name: SkyName): void {
  const s = SKIES[name], e = s.elev * Math.PI / 180, a = s.az * Math.PI / 180;
  U.uSunDir.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
  U.uSunCol.value.copy(lin(s.sun, s.sunI));
  U.uZenith.value.copy(lin(s.zenith)); U.uMid.value.copy(lin(s.mid)); U.uHorizon.value.copy(lin(s.horizon));
  U.uSkyAmb.value.copy(lin(s.skyAmb, s.skyAmbI)); U.uGroundAmb.value.copy(lin(s.ground, s.groundI));
  U.uWaterCol.value.copy(lin(s.water)); U.uDeepCol.value.copy(lin(s.deep));
  U.uExposure.value = s.exposure; U.uFogK.value = s.fog;
}
