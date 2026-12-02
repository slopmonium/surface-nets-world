// Props: low-poly instanced meshes, one draw call per kind, refilled from the visible columns' instance records.
import * as THREE from 'three';
import COMMON from '../shaders/common.glsl?raw';
import PROP_VERT from '../shaders/prop.vert.glsl?raw';
import PROP_FRAG from '../shaders/prop.frag.glsl?raw';
import { PROP_STRIDE } from '../../world/protocol';
import { lin, type SharedUniforms } from '../uniforms';
import { buildModel, PROP_MODELS } from './propModels';
import { PROP_STYLES } from './propStyles';

interface PropSet {
  g: THREE.InstancedBufferGeometry;
  iPos: THREE.InstancedBufferAttribute; iScale: THREE.InstancedBufferAttribute;
  iRot: THREE.InstancedBufferAttribute; iCol: THREE.InstancedBufferAttribute;
  n: number; cap: number;
}

export class PropLayer {
  private readonly sets: PropSet[];
  /** Instances drawn after the last rebuild. */
  drawn = 0;

  constructor(scene: THREE.Scene, U: SharedUniforms) {
    this.sets = PROP_STYLES.map((k, i) => {
      const base = buildModel(PROP_MODELS[i]), g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(base.pos, 3));
      g.setAttribute('part', new THREE.BufferAttribute(base.part, 1));
      const attr = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(k.cap * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      const iPos = attr(3), iScale = attr(3), iRot = attr(1), iCol = attr(3);
      g.setAttribute('iPos', iPos); g.setAttribute('iScale', iScale); g.setAttribute('iRot', iRot); g.setAttribute('iCol', iCol);
      g.instanceCount = 0;
      const mat = new THREE.ShaderMaterial({
        vertexShader: PROP_VERT, fragmentShader: COMMON + PROP_FRAG, extensions: { derivatives: true },
        side: k.double ? THREE.DoubleSide : THREE.FrontSide,
        uniforms: Object.assign({}, U, { uPart0: { value: lin(k.part0) }, uPart2: { value: lin(k.part2 || '#ffffff') }, uMode: { value: k.mode }, uSway: { value: k.sway || 0 } })
      });
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { g, iPos, iScale, iRot, iCol, n: 0, cap: k.cap };
    });
  }

  /** Refills every kind from the instance records of the given columns. */
  rebuild(records: ReadonlyArray<Float32Array | null>): void {
    const sets = this.sets;
    for (const t of sets) t.n = 0;
    for (const a of records) {
      if (!a) continue;
      for (let i = 0; i < a.length; i += PROP_STRIDE) {
        const t = sets[a[i + 7]];
        if (t.n >= t.cap) continue;
        const n = t.n++;
        const P = t.iPos.array as Float32Array, Sc = t.iScale.array as Float32Array, R = t.iRot.array as Float32Array, Cl = t.iCol.array as Float32Array;
        P[n * 3] = a[i]; P[n * 3 + 1] = a[i + 1]; P[n * 3 + 2] = a[i + 2];
        Sc[n * 3] = a[i + 3]; Sc[n * 3 + 1] = a[i + 4]; Sc[n * 3 + 2] = a[i + 5];
        R[n] = a[i + 6];
        Cl[n * 3] = a[i + 8]; Cl[n * 3 + 1] = a[i + 9]; Cl[n * 3 + 2] = a[i + 10];
      }
    }
    this.drawn = 0;
    for (const t of sets) {
      t.g.instanceCount = t.n;
      this.drawn += t.n;
      for (const [attr, w] of [[t.iPos, 3], [t.iScale, 3], [t.iRot, 1], [t.iCol, 3]] as const) { attr.updateRange.offset = 0; attr.updateRange.count = t.n * w; attr.needsUpdate = true; }
    }
  }
}
