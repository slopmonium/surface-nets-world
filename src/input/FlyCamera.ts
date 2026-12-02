// The overview camera: orbit controls round a target, cruising toward wherever it faces, and kept above the
// ground and the water ahead.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface Terrain { height(x: number, z: number): number; readonly water: number }

/** Where the camera opens, looking along `yaw` from `lift` blocks over the ground. */
export interface StartView { x: number; z: number; yaw: number; lift: number; look: number }

export class FlyCamera {
  readonly controls: OrbitControls;
  /** Cruise speed in blocks per second; 0 holds still. */
  speed: number;
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly camera: THREE.PerspectiveCamera, dom: HTMLElement, private readonly terrain: Terrain, start: StartView, speed: number) {
    const controls = this.controls = new OrbitControls(camera, dom);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 3000;
    controls.maxPolarAngle = Math.PI * 0.53;
    this.speed = speed;
    const h0 = Math.max(terrain.height(start.x, start.z), terrain.water);
    camera.position.set(start.x, h0 + start.lift, start.z);
    controls.target.set(start.x + Math.sin(start.yaw) * 120, h0 + start.lift + start.look, start.z + Math.cos(start.yaw) * 120);
    controls.update();
  }

  get enabled(): boolean { return this.controls.enabled; }
  set enabled(on: boolean) { this.controls.enabled = on; }
  get target(): THREE.Vector3 { return this.controls.target; }

  /** Puts the camera at `from`, looking at `to`. */
  lookFrom(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): void {
    this.camera.position.set(from.x, from.y, from.z);
    this.controls.target.set(to.x, to.y, to.z);
    this.controls.update();
  }

  update(dt: number): void {
    const camera = this.camera, controls = this.controls, tmp = this.tmp;
    if (this.speed > 0) {
      tmp.subVectors(controls.target, camera.position);
      tmp.y = 0;
      if (tmp.lengthSq() > 1e-6) {
        tmp.normalize().multiplyScalar(this.speed * dt);
        camera.position.add(tmp);
        controls.target.add(tmp);
      }
    }
    controls.update();
    tmp.subVectors(controls.target, camera.position).setY(0).normalize();
    const t = this.terrain;
    const ground = Math.max(t.height(camera.position.x, camera.position.z), t.height(camera.position.x + tmp.x * 80, camera.position.z + tmp.z * 80), t.water) + 16;
    if (camera.position.y < ground) {
      const dy = (ground - camera.position.y) * Math.min(1, dt * 5 + 0.05);
      camera.position.y += dy;
      controls.target.y += dy;
    }
  }
}
