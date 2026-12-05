// Offline stitching: runs the real LOD selection round a camera, building every wanted column synchronously into
// three.js meshes, then stitches what would be drawn. For auditing seams without a browser.
import * as THREE from 'three';
import { World } from '../../src/world/World';
import { ColumnMeshFactory } from '../../src/render/ColumnMeshes';
import { Stitcher } from '../../src/render/Stitcher';
import { ColumnCache, ColumnState, type ColumnRecord } from '../../src/streaming/ColumnCache';
import { LodSelector } from '../../src/streaming/LodSelector';

export function stitchAround(world: World, cam: { x: number; y: number; z: number }, levels: number) {
  const S = World.S, scene = new THREE.Scene(), materials = Array.from({ length: 8 }, () => new THREE.MeshBasicMaterial());
  const factory = new ColumnMeshFactory(scene, materials, S), cache = new ColumnCache();
  const lod = new LodSelector(cache, { levels, splitK: 1.25 }, S);
  let frame = 0;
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
  const stitcher = new Stitcher(scene, materials, S, factory);
  stitcher.setEnabled(true, [], false);
  stitcher.update(drawn);
  return { stitcher, drawn, scene };
}
