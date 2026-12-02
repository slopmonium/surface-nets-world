// The world as the rest of the app sees it: terrain queries, block edits, column builds, and the searches
// travel uses. One instance per thread; everything it generates is deterministic, so every thread agrees.
import { S, WATER } from './core/constants';
import { BlockStore } from './blocks/BlockStore';
import { ColumnBuilder } from './column';
import type { ColumnResult } from './protocol';
import { structuresNear } from './sites/structures';
import { findLandmark, type LandmarkSpot } from './sites/search';
import { islandAt, type Island } from './sites/islands';
import { ground, height } from './surface';
import { biomeW, type BiomeWeights } from './terrain/biomes';
import { findTown, townSurface, type TownGroundKind, type TownSummary } from './towns/registry';

export { TownGround, type TownGroundKind, type TownSummary } from './towns/registry';
export type { BiomeWeights } from './terrain/biomes';
export type { Island } from './sites/islands';
export type { LandmarkSpot } from './sites/search';

export class World {
  static readonly S = S;
  static readonly WATER = WATER;
  /** Sea level. */
  readonly water = WATER;
  private readonly blocks = new BlockStore(structuresNear);
  private readonly columns = new ColumnBuilder(this.blocks);

  /** Ground height before the near-surface noise. */
  height(x: number, z: number): number { return height(x, z); }
  /** The meshed ground height. */
  ground(x: number, z: number): number { return ground(x, z); }
  /** The two nearest biomes and their weights (a copy). */
  biomeAt(x: number, z: number): BiomeWeights { return { ...biomeW(x, z) }; }
  townSurface(x: number, z: number): TownGroundKind { return townSurface(x, z); }
  islandAt(gx: number, gz: number): Island | null { return islandAt(gx, gz); }

  blockAt(x: number, y: number, z: number): number { return this.blocks.blockAt(x, y, z); }
  setBlock(x: number, y: number, z: number, m: number): void { this.blocks.setBlock(x, y, z, m); }

  buildColumn(L: number, cx: number, cz: number): ColumnResult { return this.columns.build(L, cx, cz); }

  findLandmark(biome: number, x: number, z: number): LandmarkSpot | null { return findLandmark(biome, x, z); }
  findTown(x: number, z: number, wantRiver: boolean): TownSummary | null { return findTown(x, z, wantRiver); }
}
