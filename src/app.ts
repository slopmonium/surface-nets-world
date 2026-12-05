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
import { Stitcher } from './render/Stitcher';
import { createTerrainMaterials } from './render/terrainMaterials';
import { applySky, createSharedUniforms } from './render/uniforms';
import { BuildScheduler } from './streaming/BuildScheduler';
import { ColumnCache } from './streaming/ColumnCache';
import { Streamer } from './streaming/Streamer';
import { Panel } from './ui/Panel';
import { StatsPanel } from './ui/StatsPanel';
import { decodeView, encodeView, round3, type ViewSnapshot } from './ui/viewCode';

const S = World.S;
const world = new World();
const settings = { levels: 7, splitK: 1.25 };
const opts = { sky: 'golden', skirts: true, wire: false, tint: false, bounds: false, stitch: true };
const editLog: number[][] = [];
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
const meshFactory = new ColumnMeshFactory(scene, materials, S);
const stitcher = new Stitcher(scene, materials, S, meshFactory);
stitcher.setEnabled(opts.stitch, [], opts.skirts);   // stitched seams by default; skirts are the fallback
const streamer = new Streamer(cache, settings, S, meshFactory, scheduler, {
  rebuildProps: r => props.rebuild(r),
  rebuildSmoke: r => particles.rebuildSmoke(r),
  rebuildGlow: r => particles.rebuildGlow(r)
});
const rebuildBounds = () => bounds.rebuild([...streamer.drawn()].filter(r => r.meshes.length));

// ---- Camera rig, build tool and panel ----
const walk = new WalkController(camera, renderer.domElement, world);
const build = new BuildTool(scene, camera, renderer.domElement, world, () => streamer.pickable(), () => walk.walking && walk.mouseLocked,
  (x, y, z, m) => { editLog.push([x, y, z, m]); scheduler.broadcastEdit(x, y, z, m); streamer.invalidate(x, z); });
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
  sky: name => { opts.sky = name; applySky(U, name); },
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
  tint: on => { opts.tint = on; U.uTintOn.value = on ? 1 : 0; },
  skirts: on => { opts.skirts = on; if (!stitcher.enabled) streamer.setSkirts(on); },
  stitch: on => { opts.stitch = on; stitcher.setEnabled(on, cache.values(), opts.skirts); },
  wireframe: on => { opts.wire = on; materials.forEach(m => { m.wireframe = on; }); },
  bounds: on => { opts.bounds = on; bounds.visible = on; if (on) rebuildBounds(); },
  levels: n => { settings.levels = n; stats.buildLegend(n); updateReach(); },
  split: k => { settings.splitK = k; }
});
panel.showSpeed(rig.speed);

// ---- Debug view: copy what the camera sees as one line, or apply a pasted one ----
const ray = new THREE.Raycaster();
function snapshot(): ViewSnapshot {
  const cp = camera.position, dir = camera.getWorldDirection(new THREE.Vector3());
  const t = rig.walking ? cp.clone().addScaledVector(dir, 30) : fly.target;
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  ray.far = camera.far;
  const hit = ray.intersectObjects(streamer.pickable(), false)[0];
  let centre: ViewSnapshot['centre'] = null;
  if (hit) {
    const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3();
    let col: number[] = [];
    for (const r of streamer.drawn()) if (r.meshes.includes(hit.object as THREE.Mesh)) { col = [r.L, r.cx, r.cz]; break; }
    centre = { p: round3(hit.point), n: round3(n, 2), dist: +hit.distance.toFixed(1), col };
  }
  const cols = [...streamer.drawn()].filter(r => r.meshes.length).map(r => {
    const s = S << r.L;
    const d = Math.hypot(r.cx * s + s / 2 - cp.x, r.cz * s + s / 2 - cp.z);
    return { d, c: [r.L, r.cx, r.cz, r.tris] };
  }).sort((a, b) => a.d - b.d).slice(0, 12).map(o => o.c);
  const q = camera.quaternion;
  return {
    cam: { pos: round3(cp), target: round3(t), quat: [q.x, q.y, q.z, q.w].map(n => +n.toFixed(5)), fov: camera.fov, near: camera.near, far: camera.far, aspect: +camera.aspect.toFixed(4) },
    mode: rig.walking ? 'walk' : 'fly', speed: rig.walking ? null : rig.speed,
    sky: opts.sky, levels: settings.levels, splitK: settings.splitK,
    skirts: opts.skirts, wire: opts.wire, tint: opts.tint, bounds: opts.bounds, stitch: opts.stitch,
    viewport: [renderer.domElement.width, renderer.domElement.height],
    edits: editLog.slice(), centre, cols,
    perLevel: Array.from(streamer.view.perLevel).slice(0, settings.levels), tris: Math.round(streamer.view.tris), chunks: streamer.view.chunks
  };
}
const viewNote = (t: string) => { document.getElementById('view-note')!.textContent = t; };
document.getElementById('view-copy')!.addEventListener('click', async () => {
  const text = encodeView(snapshot());
  (document.getElementById('view-code') as HTMLTextAreaElement).value = text;
  try { await navigator.clipboard.writeText(text); viewNote('Copied ' + text.length.toLocaleString() + ' characters. Paste them into the chat.'); }
  catch { viewNote('Clipboard blocked: the text is in the box below, select it and copy.'); }
});
document.getElementById('view-apply')!.addEventListener('click', () => {
  const v = decodeView((document.getElementById('view-code') as HTMLTextAreaElement).value);
  if (!v) { viewNote('That is not a SNW1: view.'); return; }
  // Settings first (via the panel's own inputs), then edits, then the camera.
  const set = (id: string, val: boolean) => { const el = document.getElementById(id) as HTMLInputElement; if (el.checked !== val) el.click(); };
  set('chk-skirts', v.skirts); set('chk-stitch', !!v.stitch); set('chk-wire', v.wire); set('chk-tint', v.tint); set('chk-bounds', v.bounds);
  document.getElementById('tod-' + v.sky)?.click();
  for (const [id, val] of [['rng-levels', v.levels], ['rng-detail', v.splitK]] as const) {
    const el = document.getElementById(id) as HTMLInputElement; el.value = String(val); el.dispatchEvent(new Event('input'));
  }
  for (const [x, y, z, m] of v.edits) { world.setBlock(x, y, z, m); editLog.push([x, y, z, m]); scheduler.broadcastEdit(x, y, z, m); streamer.invalidate(x, z); }
  const [px, py, pz] = v.cam.pos, [tx, ty, tz] = v.cam.target;
  rig.showFrom({ x: px, y: py, z: pz }, { x: tx, y: ty, z: tz });
  viewNote('View applied.');
});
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

// ---- Debug hook for scripted measurements (dev server only) ----
const debug = { onlyTerrain: false };
const terrainMats = new Set<THREE.Material>(materials);
if (import.meta.env.DEV) Object.assign(window, { __snw: { THREE, world, scene, camera, renderer, streamer, stitcher, cache, scheduler, settings, rig, debug, U } });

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
  stitcher.update([...streamer.drawn()]);
  if (debug.onlyTerrain) for (const o of scene.children) o.visible = o.visible && terrainMats.has((o as THREE.Mesh).material as THREE.Material);
  if (bounds.visible && streamer.frame % 15 === 0) rebuildBounds();
  build.update(now);

  renderer.render(scene, camera);

  statT += dt;
  if (statT > 0.3) {
    statT = 0;
    stats.show({
      frameMs: 1000 * frameAcc / frameN, view: streamer.view, propsDrawn: props.drawn, cachedColumns: cache.size,
      workers: scheduler.workerCount, queued: streamer.queued, inFlight: scheduler.inFlight,
      builtChunks: streamer.builtChunks, buildMs: streamer.buildMs, edits: build.edits,
      stitch: stitcher.enabled ? { tris: stitcher.tris, ms: stitcher.lastMs } : null
    });
    frameAcc = 0; frameN = 0;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
