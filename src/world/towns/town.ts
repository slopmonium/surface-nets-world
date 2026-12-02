// The Town record a layout produces, and the per-town ground queries every town stage shares.
import { smooth } from '../core/noise';
import { polyDist, type EdgeTable, type Point, type Polygon } from '../core/polygon';
import { heightRaw } from '../terrain/landforms';
import type { Structure } from '../core/structure';
import type { HouseShape } from './buildings';
import type { BridgeShape } from './waterfront';
import { riverDist, type TownRiver } from './river';

/** A town building; houses and bridges are marked so vegetation and props can keep clear of them. */
export interface TownStructure extends Structure { house?: HouseShape; bridge?: BridgeShape }

export type WardRole = 'res' | 'market' | 'temple' | 'castle' | 'park';

export interface TownCell {
  /** The ward's edge table (empty when the cell vanished). */
  E: EdgeTable;
  /** Street half-width along each edge. */
  hw: number[];
  role: WardRole;
  /** Paved squares rather than yards. */
  paved: boolean;
}

export interface TempleInfo { x: number; z: number; alongX: boolean; dir: number; hl: number }

export interface Town {
  x: number; z: number; R: number;
  /** Ground level the town is levelled towards. */
  g: number;
  river: TownRiver | null;
  hull: Polygon;
  /** Edge table of the wall hull. */
  HE: EdgeTable;
  /** Ward seeds and their power-diagram weights. */
  seeds: Point[];
  wts: number[];
  role: WardRole[];
  cells: TownCell[];
  gates: Point[];
  market?: Point;
  temple?: TempleInfo;
  bridges?: BridgeShape[];
  /** Country roads out of the gates, as flat x, z polylines. */
  roads: number[][];
  structs: TownStructure[];
  /** Flat records: trees (x, z, scale, roll), stalls (x, z, rot, colour), smoke (x, y, z, size),
   *  banners (x, y, z, small), boats (x, z, rot, colour), decor (ready-made prop instance records). */
  trees: number[]; stalls: number[]; smoke: number[]; banners: number[]; boats: number[]; decor: number[];
  /** Bounds: the walled area plus margin (b), with roads (r), with structures (s). */
  bx0: number; bx1: number; bz0: number; bz1: number;
  rx0: number; rx1: number; rz0: number; rz1: number;
  sx0: number; sx1: number; sz0: number; sz1: number;
  /** 32-block buckets of structures. */
  buckets: Map<number, TownStructure[]>;
  /** Highest structure top. */
  top: number;
}

/** How strongly the town levels the ground at a point: 1 inside the walls, fading out over 26 blocks. */
export function townMaskT(t: Pick<Town, 'HE'>, x: number, z: number): number {
  return smooth(-36, -10, polyDist(t.HE, x, z));
}

/** Natural ground pulled most of the way to the town's level. */
export function townGround(t: Pick<Town, 'HE' | 'g'>, x: number, z: number): number {
  const raw = heightRaw(x, z), m = townMaskT(t, x, z);
  return raw + (t.g + 0.25 * (raw - t.g) - raw) * m;
}

/** Distance to the town's river centreline (Infinity when far from it, or no river). */
export const riverDistT = (t: Pick<Town, 'river'>, x: number, z: number): number => riverDist(t.river, x, z);
