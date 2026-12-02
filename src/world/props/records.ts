// Writing prop instance records.
import { Prop } from './kinds';
import { AUTUMN, BLOSSOM, BROAD, PINE, type RGB } from './palettes';

/** A uniformly scaled prop. */
export const prop = (out: number[], kind: number, x: number, y: number, z: number, s: number, rot: number, c: RGB | readonly number[]): void => {
  out.push(x, y, z, s, s, s, rot, kind, c[0], c[1], c[2]);
};

/** A broadleaf or pine tree: blossom in meadows, autumn colours in some places. */
export function pushTree(out: number[], x: number, y: number, z: number, sc: number, pick: number, pine: boolean, meadow: boolean, autumn: number): void {
  let c: RGB;
  if (pine) c = PINE[Math.floor(pick * 3) % 3];
  else if (meadow && pick < 0.12) c = BLOSSOM;
  else if (pick < autumn) c = AUTUMN[Math.floor(pick / autumn * 3) % 3];
  else c = BROAD[Math.floor(pick * 4) % 4];
  prop(out, pine ? Prop.Pine : Prop.Broadleaf, x, y, z, (0.85 + 0.55 * sc) * (pine ? 1.2 : 1), sc * 6.283 + pick * 3, c);
}
