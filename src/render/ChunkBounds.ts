// Chunk outlines: a box per drawn column, coloured by level.
import * as THREE from 'three';
import { LEVEL_HEX } from './levels';

export interface OutlinedColumn { L: number; cx: number; cz: number; ymin: number; ymax: number }

export class ChunkBounds {
  private readonly lines: THREE.LineSegments;

  constructor(scene: THREE.Scene, private readonly S: number) {
    const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 });
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
  }

  get visible(): boolean { return this.lines.visible; }
  set visible(v: boolean) { this.lines.visible = v; }

  rebuild(columns: Iterable<OutlinedColumn>): void {
    const pts: number[] = [], clr: number[] = [];
    const c = new THREE.Color();
    for (const r of columns) {
      const s = this.S << r.L, x0 = r.cx * s, x1 = x0 + s, z0 = r.cz * s, z1 = z0 + s, y0 = r.ymin, y1 = r.ymax;
      c.set(LEVEL_HEX[r.L]);
      const E = [[x0, y0, z0, x1, y0, z0], [x1, y0, z0, x1, y0, z1], [x1, y0, z1, x0, y0, z1], [x0, y0, z1, x0, y0, z0],
                 [x0, y1, z0, x1, y1, z0], [x1, y1, z0, x1, y1, z1], [x1, y1, z1, x0, y1, z1], [x0, y1, z1, x0, y1, z0],
                 [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0], [x1, y0, z1, x1, y1, z1], [x0, y0, z1, x0, y1, z1]];
      for (const e of E) { pts.push(...e); clr.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    }
    this.lines.geometry.dispose();
    this.lines.geometry = new THREE.BufferGeometry();
    this.lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.lines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(clr, 3));
  }
}
