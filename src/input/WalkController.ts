// First person on foot: keyboard (or a touch stick) to walk, mouse (pointer lock or drag) to look.
import * as THREE from 'three';
import { standSpot, WalkBody, type Solid } from './walkPhysics';

const EYE = 1.62, WALK = 4.3, RUN = 9;

export class WalkController {
  walking = false;
  mouseLocked = false;
  private yaw = 0;
  private pitch = 0;
  private jumpReq = false;
  private readonly body: WalkBody;
  private readonly keys = new Set<string>();
  private readonly touchMove = { x: 0, y: 0 };
  private readonly touches = new Map<number, { x: number; y: number; stick: boolean }>();
  private readonly tmp = new THREE.Vector3();
  readonly isTouch = !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly dom: HTMLElement, private readonly world: Solid) {
    this.body = new WalkBody(world);
    document.addEventListener('pointerlockchange', () => { this.mouseLocked = document.pointerLockElement === dom; });
    document.addEventListener('mousemove', e => {
      if (!this.walking || !this.mouseLocked) return;
      this.yaw -= e.movementX * 0.0022;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * 0.0022));
    });
    // Without a captured mouse (or on touch): drag to look; on touch, the left side of the view is a stick.
    dom.addEventListener('pointerdown', e => {
      if (!this.walking) return;
      const rect = dom.getBoundingClientRect(), stick = e.pointerType === 'touch' && e.clientX - rect.left < rect.width * 0.45;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, stick });
      if (dom.setPointerCapture) dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', e => {
      const t = this.touches.get(e.pointerId);
      if (!this.walking || !t || this.mouseLocked) return;
      if (t.stick) { this.touchMove.x = Math.max(-1, Math.min(1, (e.clientX - t.x) / 45)); this.touchMove.y = Math.max(-1, Math.min(1, -(e.clientY - t.y) / 45)); return; }
      this.yaw -= (e.clientX - t.x) * 0.005;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - (e.clientY - t.y) * 0.005));
      t.x = e.clientX; t.y = e.clientY;
    });
    const endTouch = (e: PointerEvent) => { const t = this.touches.get(e.pointerId); if (t && t.stick) this.touchMove.x = this.touchMove.y = 0; this.touches.delete(e.pointerId); };
    dom.addEventListener('pointerup', endTouch);
    dom.addEventListener('pointercancel', endTouch);
    const typing = (e: KeyboardEvent) => { const el = e.target as HTMLElement | null; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable); };
    window.addEventListener('keydown', e => {
      if (!this.walking || typing(e)) return;
      if (e.code === 'Space') { this.jumpReq = true; e.preventDefault(); }
      if (e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Drops onto open ground near `target`, facing away from the camera. */
  enter(target: THREE.Vector3): void {
    const s = standSpot(this.world, target.x, target.z);
    this.tmp.subVectors(target, this.camera.position);
    this.yaw = Math.atan2(-this.tmp.x, -this.tmp.z); this.pitch = 0;
    this.body.place(s.x, s.y, s.z);
    this.walking = true;
    this.camera.near = 0.1; this.camera.updateProjectionMatrix();
    this.update(0);
  }

  /** Stands back up; returns a point 30 blocks ahead, for the overview camera to look at. */
  exit(): THREE.Vector3 {
    this.walking = false;
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    this.keys.clear(); this.touchMove.x = this.touchMove.y = 0;
    this.camera.getWorldDirection(this.tmp);
    const ahead = this.camera.position.clone().addScaledVector(this.tmp, 30);
    this.camera.near = 0.5; this.camera.updateProjectionMatrix();
    return ahead;
  }

  /** Asks for pointer lock (not on touch screens). True if it was asked for. */
  tryLock(): boolean {
    if (this.isTouch || !this.dom.requestPointerLock) return false;
    try { const r = this.dom.requestPointerLock() as unknown as Promise<void> | undefined; if (r && r.catch) r.catch(() => {}); } catch { return false; }
    return true;
  }

  update(dt: number): void {
    const k = (c: string) => this.keys.has(c);
    const fwd = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) + this.touchMove.y;
    const side = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + this.touchMove.x;
    const sp = k('ShiftLeft') || k('ShiftRight') ? RUN : WALK, yaw = this.yaw;
    const mx = -Math.sin(yaw) * fwd + Math.cos(yaw) * side, mz = -Math.cos(yaw) * fwd - Math.sin(yaw) * side;
    this.body.step(dt, mx, mz, sp, this.jumpReq);
    this.jumpReq = false;
    const b = this.body;
    this.camera.position.set(b.x, b.y + EYE, b.z);
    this.camera.rotation.set(this.pitch, yaw, 0, 'YXZ');
  }
}
