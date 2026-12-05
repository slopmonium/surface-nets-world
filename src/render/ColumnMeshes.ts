// Turns a column build result into three.js meshes: one per Surface Nets chunk, plus one for the greedy-meshed
// blocks beyond level 0, all drawn with the level's terrain material. Meshes start hidden; the streamer shows them.
import * as THREE from 'three';
import type { ColumnResult } from '../world/protocol';
import type { ColumnMeshSet, MeshFactory } from '../streaming/Streamer';

export class ColumnMeshFactory implements MeshFactory {
  private readonly cen: number;
  private readonly rad: number;

  constructor(private readonly scene: THREE.Scene, private readonly materials: readonly THREE.Material[], private readonly S: number) {
    this.cen = (S / 2 + 5) * 512;
    this.rad = S * 0.95 * 512;
  }

  create(res: ColumnResult, L: number, cx: number, cz: number, skirts: boolean): ColumnMeshSet {
    const step = 1 << L, size = this.S * step, mat = this.materials[L];
    const out: ColumnMeshSet = { meshes: [], tris: 0, skirtTris: 0, bytes: 0, blockQuads: 0, ymin: Infinity, ymax: -Infinity };
    const b = res.blocks;
    if (b) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
      g.setAttribute('nrm', new THREE.BufferAttribute(b.nrm, 3, true));
      g.setAttribute('col', new THREE.BufferAttribute(b.col, 4, true));
      g.setIndex(new THREE.BufferAttribute(b.idx, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.position.set(b.x0, 0, b.z0);
      this.place(m, b.idx.length, b.idx.length);
      out.meshes.push(m);
      out.tris += b.idx.length / 3;
      out.blockQuads = b.idx.length / 6;
      out.bytes += b.verts * 19 + b.idx.length * 4;
    }
    for (const c of res.chunks) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
      g.setAttribute('nrm', new THREE.BufferAttribute(c.nrm, 3, true));
      g.setAttribute('col', new THREE.BufferAttribute(c.col, 4, true));
      g.setIndex(new THREE.BufferAttribute(c.idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.cen, this.cen, this.cen), this.rad);
      g.setDrawRange(0, skirts ? c.idx.length : c.mainCount);
      const m = new THREE.Mesh(g, mat);
      m.position.set(cx * size - 5 * step, c.cy * size - 5 * step, cz * size - 5 * step);
      m.scale.setScalar(step / 512);
      this.place(m, c.mainCount, c.idx.length);
      // For stitched seams: the quad groups, and the border edges with what turns their samples into world space.
      m.userData.layers = c.layers;
      if (c.seamV && c.seamE) m.userData.seam = { v: c.seamV, e: c.seamE, ox: cx * size - step, oy: c.cy * size - step, oz: cz * size - step, step };
      out.meshes.push(m);
      out.tris += c.idx.length / 3;
      out.skirtTris += (c.idx.length - c.mainCount) / 3;
      out.bytes += c.verts * 13 + c.idx.length * 2;
      out.ymin = Math.min(out.ymin, c.cy * size);
      out.ymax = Math.max(out.ymax, (c.cy + 1) * size);
    }
    return out;
  }

  private place(m: THREE.Mesh, main: number, all: number): void {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.visible = false;
    m.userData.main = main;
    m.userData.all = all;
    this.scene.add(m);
  }

  dispose(meshes: readonly THREE.Mesh[]): void {
    for (const m of meshes) { this.scene.remove(m); m.geometry.dispose(); }
  }

  /** Shows or hides the skirt triangles at the end of each chunk's index buffer. */
  setSkirts(meshes: readonly THREE.Mesh[], on: boolean): void {
    for (const m of meshes) m.geometry.setDrawRange(0, on ? m.userData.all : m.userData.main);
  }

  /** Stitched seams: no skirts, and the -x / -z cell layer hidden where a finer neighbour stitches to it. */
  setLayers(meshes: readonly THREE.Mesh[], hideX: boolean, hideZ: boolean): void {
    for (const m of meshes) {
      const g = m.userData.layers as Uint32Array | null | undefined, main = m.userData.main as number;
      if (!g) { m.geometry.setDrawRange(0, main); continue; }
      const from = hideX ? g[1] : hideZ ? g[0] : 0, to = hideZ ? g[2] : main;
      m.geometry.setDrawRange(from, Math.max(0, to - from));
    }
  }
}
