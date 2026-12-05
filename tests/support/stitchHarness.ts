// Offline stitching: runs the real LOD selection round a camera, building every wanted column synchronously into
// three.js meshes, then stitches what would be drawn. For auditing seams without a browser.
import * as THREE from 'three';
import { World } from '../../src/world/World';
import { ColumnMeshFactory } from '../../src/render/ColumnMeshes';
import { Stitcher } from '../../src/render/Stitcher';
import { ColumnCache, ColumnState, type ColumnRecord } from '../../src/streaming/ColumnCache';
import { LodSelector } from '../../src/streaming/LodSelector';

type Cam = { x: number; y: number; z: number };
type Opts = { stitch?: boolean; splitK?: number };

/** The drawn columns round `cam`, stitched unless `opts.stitch` is false. */
export function stitchAround(world: World, cam: Cam, levels: number, opts: Opts = {}) {
  return stitchRun(world, levels, opts).go(cam);
}

/**
 * One cache and one stitcher kept across camera positions, as while streaming: each `go` settles the LOD round a
 * camera (building what it wants) and updates the stitcher, which reuses what it built before.
 */
export function stitchRun(world: World, levels: number, opts: Opts = {}) {
  const S = World.S, scene = new THREE.Scene(), materials = Array.from({ length: 8 }, () => new THREE.MeshBasicMaterial());
  const factory = new ColumnMeshFactory(scene, materials, S), cache = new ColumnCache();
  const lod = new LodSelector(cache, { levels, splitK: opts.splitK ?? 1.25 }, S);
  const stitcher = new Stitcher(scene, materials, S, factory);
  if (opts.stitch !== false) stitcher.setEnabled(true, [], false);
  let frame = 0;
  const go = (cam: Cam) => {
    for (;;) {
      lod.select(cam, ++frame);
      if (!lod.wants.length) break;
      for (const j of lod.wants) {
        if (cache.get(j.L, j.cx, j.cz)) continue;
        const key = cache.add(j.L, j.cx, j.cz, frame), r = cache.byKey(key)!;
        const set = factory.create(world.buildColumn(j.L, j.cx, j.cz), j.L, j.cx, j.cz, false);
        r.state = ColumnState.Ready; r.meshes = set.meshes;
      }
    }
    const drawn: ColumnRecord[] = [];
    for (const r of cache.values()) if (r.drawn === frame && r.state === ColumnState.Ready) drawn.push(r);
    if (opts.stitch !== false) stitcher.update(drawn);
    return { stitcher, drawn, scene };
  };
  return { go, stitcher, scene };
}
