// Low-poly prop models, built from three.js primitives. Each model is a list of parts: 0 takes the kind's base
// colour, 1 the instance colour, 2 the kind's second colour. Indexed by prop kind.
import * as THREE from 'three';

const T3 = THREE;

/** Adds a primitive to the model as the given part, with optional corner jitter. */
type AddPart = (geo: THREE.BufferGeometry, part: number, jitter?: number) => void;

export interface PropModel { pos: Float32Array; part: Float32Array }

export function buildModel(build: (add: AddPart) => void): PropModel {
  const pos: number[] = [], part: number[] = [];
  const add: AddPart = (geo, p, jitter) => {
    const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i), y = a.getY(i), z = a.getZ(i);
      if (jitter) {   // keyed on position, so shared corners move together and shapes stay closed
        const k = x * 12.9898 + y * 78.233 + z * 37.719;
        x += Math.sin(k) * jitter; y += Math.sin(k * 1.7) * jitter * 0.7; z += Math.sin(k * 2.3) * jitter;
      }
      pos.push(x, y, z);
      part.push(p);
    }
  };
  build(add);
  return { pos: new Float32Array(pos), part: new Float32Array(part) };
}

export const PROP_MODELS: ReadonlyArray<(add: AddPart) => void> = [
  (add: AddPart) => {   // 0 broadleaf tree
    add(new T3.CylinderGeometry(0.16, 0.28, 2.6, 5).translate(0, 1.3, 0), 0);
    add(new T3.IcosahedronGeometry(1.6, 0).scale(1, 0.85, 1).translate(0, 3.6, 0), 1, 0.28);
    add(new T3.IcosahedronGeometry(1.1, 0).scale(1, 0.9, 1).translate(0.75, 4.5, 0.35), 1, 0.2);
    add(new T3.IcosahedronGeometry(0.95, 0).translate(-0.65, 4.2, -0.45), 1, 0.18);
  },
  (add: AddPart) => {   // 1 pine
    add(new T3.CylinderGeometry(0.14, 0.22, 1.8, 5).translate(0, 0.9, 0), 0);
    add(new T3.ConeGeometry(1.55, 2.4, 7).translate(0, 2.5, 0), 1);
    add(new T3.ConeGeometry(1.2, 2.2, 7).translate(0, 3.7, 0), 1);
    add(new T3.ConeGeometry(0.8, 2.0, 7).translate(0, 4.9, 0), 1);
  },
  (add: AddPart) => {   // 2 crop tuft
    add(new T3.ConeGeometry(0.14, 0.95, 4).translate(0, 0.47, 0), 1);
    add(new T3.ConeGeometry(0.12, 0.8, 4).rotateZ(0.25).translate(0.22, 0.38, 0.1), 1);
    add(new T3.ConeGeometry(0.12, 0.85, 4).rotateX(-0.25).translate(-0.12, 0.4, -0.2), 1);
  },
  (add: AddPart) => {   // 3 pumpkin
    add(new T3.IcosahedronGeometry(0.42, 1).scale(1.1, 0.72, 1.1).translate(0, 0.3, 0), 1);
    add(new T3.CylinderGeometry(0.05, 0.07, 0.25, 4).translate(0, 0.66, 0), 0);
  },
  (add: AddPart) => {   // 4 haystack
    add(new T3.CylinderGeometry(1.05, 1.25, 1.3, 8).translate(0, 0.65, 0), 1, 0.06);
    add(new T3.ConeGeometry(1.1, 1.15, 8).translate(0, 1.87, 0), 1, 0.06);
  },
  (add: AddPart) => {   // 5 fence segment: a post and two rails running along +x
    add(new T3.BoxGeometry(0.2, 1.25, 0.2).translate(0, 0.62, 0), 0);
    add(new T3.BoxGeometry(2.0, 0.1, 0.09).translate(1, 0.58, 0), 0);
    add(new T3.BoxGeometry(2.0, 0.1, 0.09).translate(1, 0.98, 0), 0);
  },
  (add: AddPart) => {   // 6 ridge tent along x
    const L = 1.7, Wd = 1.35, H = 1.6;
    const A = [-L, H, 0], B = [L, H, 0], C = [-L, 0, Wd], D = [L, 0, Wd], E = [-L, 0, -Wd], F = [L, 0, -Wd];
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute([C, D, B, C, B, A, F, E, A, F, A, B, C, A, E, D, F, B].flat(), 3));
    add(g, 1);
  },
  (add: AddPart) => {   // 7 campfire: crossed logs in a ring of stones
    for (let k = 0; k < 4; k++) add(new T3.CylinderGeometry(0.11, 0.11, 1.3, 5).rotateZ(Math.PI / 2).rotateY(k * Math.PI / 4).translate(0, 0.13, 0), 0);
    for (let k = 0; k < 7; k++) add(new T3.IcosahedronGeometry(0.2, 0).translate(Math.cos(k * 0.9) * 0.9, 0.1, Math.sin(k * 0.9) * 0.9), 1);
  },
  (add: AddPart) => {   // 8 standing stone, tapered
    const g = new T3.BoxGeometry(1.0, 3.4, 0.7, 1, 2, 1), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { a.setX(i, a.getX(i) * 0.72); a.setZ(i, a.getZ(i) * 0.8); }
    add(g.translate(0, 1.5, 0), 1, 0.08);
  },
  (add: AddPart) => {   // 9 banner on a pole; the flag waves in the shader
    add(new T3.CylinderGeometry(0.07, 0.07, 4.8, 5).translate(0, 2.4, 0), 0);
    add(new T3.IcosahedronGeometry(0.14, 0).translate(0, 4.86, 0), 0);
    add(new T3.PlaneGeometry(2.4, 1.3, 8, 2).translate(1.2, 3.95, 0), 1);
  },
  (add: AddPart) => {   // 10 windmill sails, turning about local z
    add(new T3.BoxGeometry(0.6, 0.6, 0.7), 0);
    for (let k = 0; k < 4; k++) {
      add(new T3.BoxGeometry(0.14, 6.2, 0.12).translate(0, 3.1, 0.32).rotateZ(k * Math.PI / 2), 0);
      add(new T3.BoxGeometry(0.9, 5.4, 0.06).translate(0.52, 3.4, 0.36).rotateZ(k * Math.PI / 2), 1);
    }
  },
  (add: AddPart) => {   // 11 flames
    add(new T3.ConeGeometry(0.28, 0.95, 5).translate(0, 0.48, 0), 1);
    add(new T3.ConeGeometry(0.2, 0.7, 5).translate(0.18, 0.35, 0.1), 1);
    add(new T3.ConeGeometry(0.18, 0.6, 5).translate(-0.15, 0.3, -0.12), 1);
  },
  (add: AddPart) => {   // 12 saguaro cactus
    add(new T3.CylinderGeometry(0.32, 0.38, 3.8, 7).translate(0, 1.9, 0), 1);
    add(new T3.SphereGeometry(0.32, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 3.8, 0), 1);
    add(new T3.CylinderGeometry(0.2, 0.2, 0.9, 6).rotateZ(Math.PI / 2).translate(0.55, 1.5, 0), 1);
    add(new T3.CylinderGeometry(0.2, 0.22, 1.4, 6).translate(1.0, 2.15, 0), 1);
    add(new T3.CylinderGeometry(0.18, 0.18, 0.7, 6).rotateZ(Math.PI / 2).translate(-0.48, 2.2, 0), 1);
    add(new T3.CylinderGeometry(0.18, 0.2, 1.1, 6).translate(-0.82, 2.7, 0), 1);
  },
  (add: AddPart) => {   // 13 palm: a leaning, segmented trunk and drooping fronds
    for (let k = 0; k < 6; k++) add(new T3.CylinderGeometry(0.17, 0.22, 1.05, 6).rotateZ(-0.05 * k).translate(0.06 * k * k * 0.5, 0.5 + k * 0.98, 0), 0);
    const tx = 0.06 * 25 * 0.5 + 0.1, ty = 6.2;
    for (let k = 0; k < 8; k++) add(new T3.BoxGeometry(0.7, 0.05, 2.8).translate(0, 0, 1.4).rotateX(0.45 + 0.15 * (k % 2)).rotateY(k * Math.PI / 4).translate(tx, ty, 0), 1);
  },
  (add: AddPart) => {   // 14 shrub
    add(new T3.IcosahedronGeometry(0.7, 0).scale(1.2, 0.7, 1.1).translate(0, 0.45, 0), 1, 0.12);
    add(new T3.IcosahedronGeometry(0.5, 0).scale(1, 0.7, 1).translate(0.55, 0.35, 0.25), 1, 0.1);
    add(new T3.IcosahedronGeometry(0.45, 0).scale(1, 0.7, 1).translate(-0.45, 0.32, -0.3), 1, 0.1);
  },
  (add: AddPart) => {   // 15 giant mushroom: pale stem, glowing cap
    add(new T3.CylinderGeometry(0.32, 0.5, 3.2, 8).translate(0, 1.6, 0), 0);
    add(new T3.SphereGeometry(1.8, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 3.05, 0), 1);
    add(new T3.ConeGeometry(1.8, 0.45, 10).rotateX(Math.PI).translate(0, 2.85, 0), 0);
  },
  (add: AddPart) => {   // 16 crystal cluster
    add(new T3.OctahedronGeometry(0.5).scale(0.62, 2.6, 0.62).translate(0, 1.2, 0), 1);
    add(new T3.OctahedronGeometry(0.4).scale(0.6, 2.0, 0.6).rotateZ(0.42).translate(0.5, 0.8, 0.1), 1);
    add(new T3.OctahedronGeometry(0.35).scale(0.6, 1.8, 0.6).rotateZ(-0.5).rotateY(1.2).translate(-0.4, 0.7, 0.3), 1);
    add(new T3.OctahedronGeometry(0.3).scale(0.6, 1.5, 0.6).rotateX(0.5).translate(0.1, 0.55, -0.45), 1);
  },
  (add: AddPart) => {   // 17 snowy pine: dark needles with snow resting on each tier
    add(new T3.CylinderGeometry(0.14, 0.22, 1.8, 5).translate(0, 0.9, 0), 0);
    const tiers = [[1.6, 2.4, 2.5], [1.25, 2.2, 3.7], [0.85, 2.0, 4.9]];
    for (const [r, hh, y] of tiers) {
      add(new T3.ConeGeometry(r, hh, 8).translate(0, y, 0), 1);
      add(new T3.ConeGeometry(r * 0.82, hh * 0.42, 8).translate(0, y + hh * 0.34, 0), 2);
    }
  },
  (add: AddPart) => {   // 18 ice spire
    add(new T3.ConeGeometry(0.9, 7, 6).translate(0, 3.2, 0), 1, 0.05);
    add(new T3.ConeGeometry(0.55, 4.2, 5).rotateZ(0.25).translate(0.9, 1.9, 0.2), 1);
    add(new T3.ConeGeometry(0.45, 3.2, 5).rotateX(-0.3).translate(-0.4, 1.4, -0.7), 1);
  },
  (add: AddPart) => {   // 19 cherry tree: dark leaning trunk, wide flat blossom clouds
    add(new T3.CylinderGeometry(0.18, 0.32, 2.6, 6).rotateZ(0.12).translate(-0.15, 1.3, 0), 0);
    add(new T3.CylinderGeometry(0.1, 0.14, 1.6, 5).rotateZ(-0.9).translate(0.65, 2.6, 0.1), 0);
    add(new T3.CylinderGeometry(0.1, 0.14, 1.4, 5).rotateZ(0.9).rotateY(1.4).translate(-0.3, 2.6, -0.55), 0);
    add(new T3.IcosahedronGeometry(1.5, 1).scale(1.25, 0.55, 1.15).translate(0, 3.3, 0), 1, 0.15);
    add(new T3.IcosahedronGeometry(1.1, 1).scale(1.2, 0.55, 1.1).translate(1.4, 3.0, 0.3), 1, 0.12);
    add(new T3.IcosahedronGeometry(1.0, 1).scale(1.2, 0.55, 1.1).translate(-1.2, 3.1, -0.6), 1, 0.12);
  },
  (add: AddPart) => {   // 20 bamboo clump
    const st = [[0, 0, 7.6], [0.5, 0.2, 6.2], [-0.4, 0.45, 6.9], [0.2, -0.55, 5.6], [-0.55, -0.3, 6.4], [0.75, -0.3, 5.0], [-0.1, 0.8, 5.8], [-0.8, 0.3, 4.6]];
    for (const [sx, sz, hh] of st) {
      const lean = sx * 0.06;
      add(new T3.CylinderGeometry(0.11, 0.14, hh, 5).rotateZ(-lean).translate(sx + lean * hh / 2, hh / 2, sz), 1);
      for (const [fy, fs] of [[0.98, 0.9], [0.8, 0.75], [0.62, 0.6]])
        add(new T3.IcosahedronGeometry(0.7 * fs, 0).scale(1.5, 0.32, 1.0).rotateY(sx * 3 + fy * 5).translate(sx + lean * hh * fy + 0.25, hh * fy, sz), 1, 0.08);
    }
  },
  (add: AddPart) => {   // 21 stone lantern with a glowing light box
    add(new T3.BoxGeometry(0.95, 0.25, 0.95).translate(0, 0.12, 0), 0);
    add(new T3.CylinderGeometry(0.17, 0.2, 1.1, 6).translate(0, 0.8, 0), 0);
    add(new T3.BoxGeometry(0.8, 0.12, 0.8).translate(0, 1.4, 0), 0);
    add(new T3.BoxGeometry(0.56, 0.5, 0.56).translate(0, 1.71, 0), 1);
    add(new T3.ConeGeometry(0.72, 0.42, 4).rotateY(Math.PI / 4).translate(0, 2.17, 0), 0);
  },
  (add: AddPart) => {   // 22 charred dead tree
    add(new T3.CylinderGeometry(0.16, 0.32, 4.2, 5).translate(0, 2.1, 0), 1);
    add(new T3.CylinderGeometry(0.07, 0.12, 1.8, 4).rotateZ(-0.8).translate(0.65, 3.0, 0), 1);
    add(new T3.CylinderGeometry(0.06, 0.1, 1.5, 4).rotateZ(0.9).rotateY(2.0).translate(-0.3, 2.5, -0.4), 1);
    add(new T3.CylinderGeometry(0.05, 0.08, 1.2, 4).rotateX(0.7).translate(0, 3.6, 0.4), 1);
  },
  (add: AddPart) => {   // 23 obsidian spike
    add(new T3.ConeGeometry(0.7, 4.5, 5).translate(0, 2.1, 0), 1);
    add(new T3.ConeGeometry(0.4, 2.6, 5).rotateZ(0.4).translate(0.6, 1.0, 0.1), 1);
    add(new T3.ConeGeometry(0.35, 2.0, 5).rotateX(-0.45).translate(-0.2, 0.8, -0.5), 1);
  },
  (add: AddPart) => {   // 24 market stall: a counter, four posts and a sloping awning (along x, front toward +z)
    add(new T3.BoxGeometry(2.6, 0.9, 1.1).translate(0, 0.45, 0.1), 0);
    add(new T3.BoxGeometry(2.2, 0.25, 0.8).translate(0, 1.0, 0.1), 2);
    for (const [px, pz, ph] of [[-1.25, 0.75, 2.0], [1.25, 0.75, 2.0], [-1.25, -0.55, 2.5], [1.25, -0.55, 2.5]])
      add(new T3.BoxGeometry(0.12, ph, 0.12).translate(px, ph / 2, pz), 0);
    add(new T3.BoxGeometry(2.9, 0.08, 1.8).rotateX(0.32).translate(0, 2.3, 0.15), 1);
    add(new T3.BoxGeometry(2.9, 0.35, 0.05).translate(0, 1.85, 1.03), 1);
  },
  (add: AddPart) => {   // 25 rowing boat along z: a tapered hull, painted strake, thwarts
    const hull = new T3.BoxGeometry(1.5, 0.7, 4.2, 1, 1, 4), a = hull.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const z = a.getZ(i), f = 1 - Math.pow(Math.abs(z) / 2.1, 2.2) * 0.85;
      a.setX(i, a.getX(i) * f * (a.getY(i) < 0 ? 0.7 : 1));
      if (a.getY(i) > 0) a.setY(i, a.getY(i) + Math.pow(Math.abs(z) / 2.1, 2) * 0.25);
    }
    add(hull.translate(0, 0.15, 0), 0);
    add(new T3.BoxGeometry(1.42, 0.12, 3.2).translate(0, 0.42, 0), 1);
    for (const z of [-0.6, 0.7]) add(new T3.BoxGeometry(1.2, 0.08, 0.3).translate(0, 0.38, z), 2);
  },
  (add: AddPart) => {   // 26 villager, facing +z: legs (swing), tunic and arms, head, hair
    for (const sx of [-0.13, 0.13]) add(new T3.BoxGeometry(0.21, 0.8, 0.24).translate(sx, 0.4, 0), 0);
    add(new T3.BoxGeometry(0.54, 0.72, 0.32).translate(0, 1.16, 0), 1);
    add(new T3.BoxGeometry(0.62, 0.22, 0.38).translate(0, 0.86, 0), 1);
    for (const sx of [-0.35, 0.35]) add(new T3.BoxGeometry(0.14, 0.62, 0.18).translate(sx, 1.17, 0), 1);
    add(new T3.BoxGeometry(0.32, 0.32, 0.32).translate(0, 1.69, 0), 2);
    add(new T3.BoxGeometry(0.35, 0.1, 0.35).translate(0, 1.88, -0.01), 0);
    add(new T3.BoxGeometry(0.35, 0.22, 0.08).translate(0, 1.76, -0.15), 0);
  },
  (add: AddPart) => {   // 27 lamp post: an iron post, an arm reaching out, a glowing lantern
    add(new T3.BoxGeometry(0.22, 0.3, 0.22).translate(0, 0.15, 0), 0);
    add(new T3.CylinderGeometry(0.06, 0.08, 3.1, 6).translate(0, 1.7, 0), 0);
    add(new T3.BoxGeometry(0.06, 0.06, 0.75).translate(0, 3.15, 0.35), 0);
    add(new T3.BoxGeometry(0.32, 0.38, 0.32).translate(0, 2.84, 0.68), 1);
    add(new T3.ConeGeometry(0.28, 0.2, 4).rotateY(Math.PI / 4).translate(0, 3.13, 0.68), 0);
  },
  (add: AddPart) => {   // 28 barrel with iron hoops
    add(new T3.CylinderGeometry(0.34, 0.31, 0.9, 9).translate(0, 0.45, 0), 1);
    for (const y of [0.18, 0.72]) add(new T3.CylinderGeometry(0.36, 0.36, 0.06, 9).translate(0, y, 0), 0);
    add(new T3.CylinderGeometry(0.3, 0.3, 0.02, 9).translate(0, 0.91, 0), 0);
  },
  (add: AddPart) => {   // 29 crate, sometimes with a smaller one on top
    add(new T3.BoxGeometry(0.78, 0.7, 0.78).translate(0, 0.35, 0), 1);
    for (const [x, z] of [[-0.37, -0.37], [0.37, -0.37], [-0.37, 0.37], [0.37, 0.37]]) add(new T3.BoxGeometry(0.07, 0.72, 0.07).translate(x, 0.36, z), 0);
    add(new T3.BoxGeometry(0.5, 0.42, 0.5).rotateY(0.4).translate(0.05, 0.91, -0.03), 1);
  },
  (add: AddPart) => {   // 30 hand cart: a bed on two wheels, shafts forward, a load of sacks
    add(new T3.BoxGeometry(1.3, 0.12, 2.0).translate(0, 0.75, 0), 1);
    for (const x of [-0.62, 0.62]) add(new T3.BoxGeometry(0.06, 0.35, 2.0).translate(x, 0.98, 0), 1);
    add(new T3.BoxGeometry(1.3, 0.35, 0.06).translate(0, 0.98, -0.97), 1);
    for (const x of [-0.78, 0.78]) {
      add(new T3.CylinderGeometry(0.52, 0.52, 0.1, 10).rotateZ(Math.PI / 2).translate(x, 0.52, -0.2), 0);
      add(new T3.BoxGeometry(0.06, 0.06, 1.6).translate(x * 0.62, 0.68, 1.75), 0);
    }
    for (const [x, z] of [[-0.3, 0.3], [0.28, 0.4], [0, -0.4]]) add(new T3.IcosahedronGeometry(0.34, 0).scale(1, 0.75, 1).translate(x, 1.02, z), 2);
  },
  (add: AddPart) => {   // 31 hanging shop sign: an iron bracket out from the wall and a painted board
    add(new T3.BoxGeometry(0.06, 0.06, 1.15).translate(0, 0, 0.57), 0);
    add(new T3.BoxGeometry(0.05, 0.4, 0.06).rotateX(0.75).translate(0, -0.15, 0.15), 0);
    add(new T3.BoxGeometry(0.06, 0.62, 0.78).translate(0, -0.4, 0.65), 1);
    add(new T3.BoxGeometry(0.08, 0.22, 0.26).translate(0, -0.4, 0.65), 2);
  },
  (add: AddPart) => {   // 32 flower box under a window
    add(new T3.BoxGeometry(0.95, 0.26, 0.32).translate(0, 0.13, 0), 0);
    for (let k = 0; k < 4; k++) add(new T3.IcosahedronGeometry(0.15, 0).translate(-0.33 + k * 0.22, 0.34, (k & 1) * 0.06 - 0.03), 2);
    for (let k = 0; k < 5; k++) add(new T3.IcosahedronGeometry(0.09, 0).translate(-0.38 + k * 0.19, 0.44 + (k & 1) * 0.06, 0.02), 1);
  },
  (add: AddPart) => {   // 33 bench
    add(new T3.BoxGeometry(1.6, 0.08, 0.42).translate(0, 0.46, 0), 1);
    add(new T3.BoxGeometry(1.6, 0.36, 0.06).translate(0, 0.78, -0.2), 1);
    for (const x of [-0.7, 0.7]) add(new T3.BoxGeometry(0.08, 0.46, 0.4).translate(x, 0.23, 0), 0);
  }
];
