// The sky dome (sun disc and drifting clouds) and the sea: one plane at sea level. Both follow the camera.
import * as THREE from 'three';
import COMMON from './shaders/common.glsl?raw';
import WORLD_VERT from './shaders/world.vert.glsl?raw';
import SKY_FRAG from './shaders/sky.frag.glsl?raw';
import WATER_FRAG from './shaders/water.frag.glsl?raw';
import type { SharedUniforms } from './uniforms';

export class Environment {
  private readonly sky: THREE.Mesh;
  private readonly water: THREE.Mesh;

  constructor(scene: THREE.Scene, U: SharedUniforms, private readonly waterLevel: number) {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: WORLD_VERT, fragmentShader: COMMON + SKY_FRAG
    }));
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    scene.add(this.sky);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, uniforms: U, vertexShader: WORLD_VERT, fragmentShader: COMMON + WATER_FRAG
    }));
    this.water.frustumCulled = false;
    scene.add(this.water);
  }

  follow(camera: THREE.PerspectiveCamera): void {
    this.sky.position.copy(camera.position);
    this.sky.scale.setScalar(camera.far * 0.9);
    this.water.position.set(camera.position.x, this.waterLevel, camera.position.z);
    this.water.scale.setScalar(camera.far * 2);
  }
}
