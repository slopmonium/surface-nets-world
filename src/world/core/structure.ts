/**
 * Material of a block structure at a voxel, 0 for none. `inf` widens the test to a footprint of that
 * half-size (used by coarse lookups); most structures ignore it.
 */
export type VoxelFn = (x: number, y: number, z: number, inf: number) => number;

/** Anything built from block voxels, with an inclusive bounding box. */
export interface Structure {
  bx0: number; bx1: number; bz0: number; bz1: number; by0: number; by1: number;
  m: VoxelFn;
}
