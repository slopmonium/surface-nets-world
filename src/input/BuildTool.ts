// The build tool: place or remove single blocks on whatever surface the pointer (or, when walking with a
// captured mouse, the crosshair) is over, with a ghost box showing which block a click would change.
import * as THREE from 'three';

export type Tool = 'look' | 'place' | 'remove';

export interface BlockWorld {
  blockAt(x: number, y: number, z: number): number;
  setBlock(x: number, y: number, z: number, m: number): void;
}

interface PointerLike { clientX: number; clientY: number }

export class BuildTool {
  tool: Tool = 'look';
  material = 2;
  edits = 0;
  private hoverEv: PointerLike | null = null;
  private lastHover = 0;
  private readonly ghost: THREE.Mesh;
  private readonly ghostMat: THREE.MeshBasicMaterial;
  private readonly edgeMat: THREE.LineBasicMaterial;
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly hitN = new THREE.Vector3();

  /**
   * `pickable` lists the meshes on screen; `aimCentre` says whether to aim with the crosshair; `onEdit` hears of
   * every changed block after the world has it.
   */
  constructor(scene: THREE.Scene, private readonly camera: THREE.Camera, private readonly dom: HTMLElement, private readonly world: BlockWorld,
              private readonly pickable: () => THREE.Object3D[], private readonly aimCentre: () => boolean,
              private readonly onEdit: (x: number, y: number, z: number, m: number) => void) {
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.04, 1.04), this.ghostMat);
    this.edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    this.ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(this.ghost.geometry), this.edgeMat));
    this.ghost.visible = false;
    scene.add(this.ghost);
    dom.addEventListener('pointermove', ev => { if (this.tool !== 'look' && ev.pointerType === 'mouse') this.hoverEv = ev; });
    dom.addEventListener('pointerleave', () => { this.hoverEv = null; this.ghost.visible = false; });
  }

  setTool(tool: Tool): void {
    this.tool = tool;
    this.ghost.visible = false;
  }

  private pick(ev: PointerLike): THREE.Intersection | null {
    const rect = this.dom.getBoundingClientRect();
    if (this.aimCentre()) this.ndc.set(0, 0);
    else this.ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    this.ray.far = 1500;
    const hit = this.ray.intersectObjects(this.pickable(), false)[0];
    if (!hit || !hit.face) return null;
    this.hitN.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    return hit;
  }

  /** The block a click would change: the cell in front of the face for Place, the one behind it for Remove. */
  private target(ev: PointerLike): { x: number; y: number; z: number } | null {
    const hit = this.pick(ev);
    if (!hit) return null;
    const sgn = this.tool === 'place' ? 0.5 : -0.5, p = hit.point, n = this.hitN;
    const x = Math.round(p.x + n.x * sgn), y = Math.round(p.y + n.y * sgn), z = Math.round(p.z + n.z * sgn);
    const cur = this.world.blockAt(x, y, z);
    if (this.tool === 'place' ? cur !== 0 : cur === 0) return null;
    return { x, y, z };
  }

  private updateGhost(ev: PointerLike): void {
    const t = this.tool === 'look' ? null : this.target(ev);
    this.ghost.visible = !!t;
    if (!t) return;
    this.ghost.position.set(t.x, t.y, t.z);
    this.ghostMat.color.set(this.tool === 'place' ? '#ffffff' : '#ff5a4a');
    this.edgeMat.color.copy(this.ghostMat.color);
  }

  /** Places or removes the block under the pointer. */
  edit(ev: PointerLike): void {
    const t = this.target(ev);
    if (!t) return;
    const m = this.tool === 'place' ? this.material : 0;
    this.world.setBlock(t.x, t.y, t.z, m);
    this.edits++;
    this.onEdit(t.x, t.y, t.z, m);
    this.updateGhost(ev);
  }

  /** Moves the ghost at most every 70 ms: to the crosshair when aiming with it, otherwise to the last hover. */
  update(now: number): void {
    if (this.aimCentre() && this.tool !== 'look' && now - this.lastHover > 70) { this.lastHover = now; this.updateGhost({ clientX: 0, clientY: 0 }); }
    else if (this.hoverEv && now - this.lastHover > 70) { this.lastHover = now; this.updateGhost(this.hoverEv); this.hoverEv = null; }
  }
}
