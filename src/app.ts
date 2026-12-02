// Composition root: creates the world, the renderer and its layers, the streamer, the camera rig, the build
// tool and the panel, connects them, and runs the frame loop. Behaviour lives in the modules; this file only
// decides what talks to what.
import * as THREE from 'three';
import { World } from './world/World';
import { BuildTool, type Tool } from './input/BuildTool';
import { CameraRig } from './input/CameraRig';
import { FlyCamera } from './input/FlyCamera';
import { planTravel } from './input/travel';
import { WalkController } from './input/WalkController';
import { ChunkBounds } from './render/ChunkBounds';
import { ColumnMeshFactory } from './render/ColumnMeshes';
import { Environment } from './render/environment';
import { easeHaze } from './render/haze';
import { ParticleLayers } from './render/ParticleLayers';
import { PropLayer } from './render/props/PropLayer';
import { createTerrainMaterials } from './render/terrainMaterials';
import { applySky, createSharedUniforms } from './render/uniforms';
import { BuildScheduler } from './streaming/BuildScheduler';
import { ColumnCache } from './streaming/ColumnCache';
import { Streamer } from './streaming/Streamer';
import { Panel } from './ui/Panel';
import { StatsPanel } from './ui/StatsPanel';

const S = World.S;
const world = new World();
const settings = { levels: 7, splitK: 1.25 };
const reduceMotion = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- Renderer and scene ----
const stage = document.getElementById('stage')!;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
stage.insertBefore(renderer.domElement, stage.firstChild);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 20000);
// Opening view: over a farm with a windmill, toward a floating island and the ranges beyond.
const fly = new FlyCamera(camera, renderer.domElement, world, { x: 306, z: 2221, yaw: 2.356, lift: 36, look: -5 }, reduceMotion ? 0 : 40);

const U = createSharedUniforms(world.water);
applySky(U, 'golden');
const materials = createTerrainMaterials(U);
const environment = new Environment(scene, U, world.water);
const props = new PropLayer(scene, U);
const particles = new ParticleLayers(scene, U);
const bounds = new ChunkBounds(scene, S);

function resize(): void {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  particles.resize(renderer.domElement.height, camera.fov);
}
new ResizeObserver(resize).observe(stage);
resize();

// ---- Streaming ----
const cache = new ColumnCache();
const scheduler = new BuildScheduler(cache, world, () => new Worker(new URL('./streaming/meshWorker.ts', import.meta.url), { type: 'module' }));
const streamer = new Streamer(cache, settings, S, new ColumnMeshFactory(scene, materials, S), scheduler, {
  rebuildProps: r => props.rebuild(r),
  rebuildSmoke: r => particles.rebuildSmoke(r),
  rebuildGlow: r => particles.rebuildGlow(r)
});
const rebuildBounds = () => bounds.rebuild([...streamer.drawn()].filter(r => r.meshes.length));

// ---- Camera rig, build tool and panel ----
const walk = new WalkController(camera, renderer.domElement, world);
const build = new BuildTool(scene, camera, renderer.domElement, world, () => streamer.pickable(), () => walk.walking && walk.mouseLocked,
  (x, y, z, m) => { scheduler.broadcastEdit(x, y, z, m); streamer.invalidate(x, z); });
const stats = new StatsPanel(S);

const WALK_HINT = walk.isTouch ? 'Drag on the left to walk, on the right to look around' : 'WASD or arrows to walk · Shift to run · Space to jump · click to capture the mouse, Esc to free it';
const TOOL_HINT: Record<Tool, string | null> = { look: null, place: 'Click a surface to place a block · drag to look around', remove: 'Click a block to remove it · drag to look around' };
const toolHint = () => TOOL_HINT[build.tool] ?? panel.defaultHint;

const rig = new CameraRig(fly, walk, {
  speedChanged: speed => panel.showSpeed(speed),
  walkingChanged: on => { panel.showWalking(on); panel.hint = on ? WALK_HINT : toolHint(); }
});

function updateReach(): void {
  const T = S << (settings.levels - 1), reach = Math.round(2.2 * T / 100) * 100;
  U.uFog.value = 1.55 / (2.2 * T);
  camera.far = 2.6 * T + 600;
  camera.updateProjectionMatrix();
  panel.reachNote = `A chunk splits into four when the camera is closer than this many chunk widths. The view reaches about ${reach.toLocaleString()} blocks.`;
}

const panel = new Panel(stage, {
  speed: speed => rig.setSpeed(speed),
  walk: () => rig.toggleWalk(),
  sky: name => applySky(U, name),
  travel: dest => {
    rig.exitWalk();
    const plan = planTravel(world, dest, camera.position.clone());
    panel.travelNote = plan.note;
    if (plan.camera) rig.showFrom(plan.camera, plan.target);
  },
  tool: tool => {
    build.setTool(tool);
    panel.showBuilding(tool !== 'look');
    panel.hint = toolHint();
    if (tool !== 'look') rig.hold();
  },
  material: m => { build.material = m; },
  tint: on => { U.uTintOn.value = on ? 1 : 0; },
  skirts: on => streamer.setSkirts(on),
  wireframe: on => materials.forEach(m => { m.wireframe = on; }),
  bounds: on => { bounds.visible = on; if (on) rebuildBounds(); },
  levels: n => { settings.levels = n; stats.buildLegend(n); updateReach(); },
  split: k => { settings.splitK = k; }
});
panel.showSpeed(rig.speed);
stats.buildLegend(settings.levels);
updateReach();

// A click without a drag edits a block; in walk mode the first click captures the mouse instead.
let downAt: { x: number; y: number } | null = null;
renderer.domElement.addEventListener('pointerdown', ev => { if (ev.button === 0) downAt = { x: ev.clientX, y: ev.clientY }; });
renderer.domElement.addEventListener('pointerup', ev => {
  if (!downAt || ev.button !== 0) return;
  const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y);
  downAt = null;
  if (walk.walking && !walk.mouseLocked && walk.tryLock()) return;
  if (moved < 5 && build.tool !== 'look') build.edit(ev);
});

// ---- Frame loop ----
let last = performance.now(), statT = 0, frameAcc = 0, frameN = 0;

function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  frameAcc += dt; frameN++;
  U.uTime.value = now / 1000;

  rig.update(dt);
  easeHaze(U, world.biomeAt(camera.position.x, camera.position.z), dt);
  environment.follow(camera);

  streamer.update(camera.position);
  if (bounds.visible && streamer.frame % 15 === 0) rebuildBounds();
  build.update(now);

  renderer.render(scene, camera);

  statT += dt;
  if (statT > 0.3) {
    statT = 0;
    stats.show({
      frameMs: 1000 * frameAcc / frameN, view: streamer.view, propsDrawn: props.drawn, cachedColumns: cache.size,
      workers: scheduler.workerCount, queued: streamer.queued, inFlight: scheduler.inFlight,
      builtChunks: streamer.builtChunks, buildMs: streamer.buildMs, edits: build.edits
    });
    frameAcc = 0; frameN = 0;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
