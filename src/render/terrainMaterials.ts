// Terrain materials: one per level so each can carry its debug tint. Blocks use them too.
import * as THREE from 'three';
import COMMON from './shaders/common.glsl?raw';
import TERRAIN_VERT from './shaders/terrain.vert.glsl?raw';
import TERRAIN_FRAG from './shaders/terrain.frag.glsl?raw';
import { LEVEL_HEX } from './levels';
import type { SharedUniforms } from './uniforms';

export function createTerrainMaterials(U: SharedUniforms): THREE.ShaderMaterial[] {
  return LEVEL_HEX.map(hex => new THREE.ShaderMaterial({
    vertexShader: TERRAIN_VERT, fragmentShader: COMMON + TERRAIN_FRAG,
    uniforms: Object.assign({}, U, { uTint: { value: new THREE.Color(hex) } }),
    extensions: { derivatives: true }
  }));
}
