# Surface Nets World

A procedural voxel fantasy world in the browser: **[play it here](https://slopmonium.github.io/surface-nets-world/)**.

Smooth terrain and blocky buildings come out of the same mesher. Surface Nets places one vertex per cell, and cells that touch blocks snap that vertex to the block grid, so hills stay smooth while walls, stairs and roofs stay square.

## What's in it

- **Streaming clipmap LOD.** The world streams in as 32³-cell chunks meshed in background web workers. Each level of detail uses chunks twice as wide as the one before. Skirts hide the cracks between levels; alternatively, **Stitched seams** (in the Show panel) joins the two levels' borders with strips of triangles, so the surface is closed.
- **Blocks at every distance.** Buildings live in a per-chunk bitmask. Distant levels downsample it in a way that keeps walls opaque and greedy-mesh the result, so a tower still reads as a tower a kilometre away.
- **Six lands**, each with its own terrain, plants, landmark and haze:
  - temperate farmland and forest
  - a dune sea with oases and a pyramid
  - a glowing fae glade with a crystal shrine
  - frozen taiga with a longhouse
  - a blossom vale with a pagoda
  - volcanic ashlands with a basalt spire
- **Walled towns** generated from Voronoi districts:
  - gates, and main streets routed from each gate to the market
  - plots split down to houses
  - a cathedral, a castle and suburbs along the roads
  - some towns straddle a river, with stone quays and arched bridges
- **Walk mode.** Explore the towns in first person among townsfolk, lamps, market stalls and shop signs.
- **Build tools.** Place and remove blocks anywhere; your edits keep their shape at every distance.

## Controls

| | |
|---|---|
| Fly | Drag to steer, scroll to zoom, right-drag to pan. Hold, Cruise and Fast set the flying speed. |
| Travel | Jump to the nearest town or the landmark of any land. |
| Walk | WASD or the arrow keys, Shift to run, Space to jump. Click to capture the mouse, Esc to free it. On touch screens, drag on the left to move and on the right to look. |
| Build | Choose Place or Remove and a material, then click a surface. |

## Development

You need Node 22 or later.

```sh
npm install
npm run dev          # local server with hot reload
npm test             # unit tests, plus fingerprints of the generated world
npm run test:update  # re-record the fingerprints after an intended change
npm run typecheck
npm run build        # static site in dist/
npm run preview      # serve dist/ locally
```

The project is TypeScript built with [Vite](https://vite.dev) and tested with [Vitest](https://vitest.dev). The only runtime dependency is [three.js](https://threejs.org) r147.

### How the code is laid out

The code is split into layers. Each layer depends only on the ones above it in this list, and modules talk through small interfaces, so most of them can be tested without a browser.

| Folder | What it does |
|---|---|
| `src/world/` | Generates the world. It is deterministic, has no DOM or WebGL code, and runs the same in the page and in every worker. |
| `world/core/` | Constants, noise and hashing, convex polygon tools. |
| `world/terrain/` | Biomes, landforms, rivers, and biome features such as oases, rock needles and volcanoes. |
| `world/towns/` | Siting, ward plans, streets, wards and houses, walls, waterfronts, suburbs and street life. One module per stage. |
| `world/sites/` | Farms, landmarks, towers, floating islands, camps and stone rings. |
| `world/surface.ts` | The final ground height, levelled under buildings and towns. |
| `world/blocks/` | The block store, the opacity-preserving downsample and the greedy mesher. |
| `world/meshing/` | The density grid, Surface Nets and terrain colour. |
| `world/props/` | Prop, smoke and glow records for each column. |
| `world/World.ts` | The one class the rest of the app uses. |
| `world/protocol.ts` | The data passed between threads. |
| `src/streaming/` | LOD selection, the column cache, the worker pool, and the mesh worker itself. |
| `src/render/` | Materials and GLSL (in `shaders/`), the sky and sea, props, smoke and glow, column meshes and chunk outlines. |
| `src/input/` | The flying camera, walking and its physics, the camera rig that switches between them, the build tool and travel. |
| `src/ui/` | The control panel and the stats. |
| `src/app.ts` | Builds everything and connects it. |

`tests/fixtures/world.json` holds fingerprints of generated columns, towns and landmarks. If you change world generation on purpose, refresh them with `npm run test:update`. If you didn't mean to change it, a failing fingerprint means you did.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`. The workflow typechecks, tests and builds the site, then publishes `dist/` to GitHub Pages. Pull requests run the same checks but don't deploy.

To set it up once, go to the repository's **Settings → Pages** and set **Source** to **GitHub Actions**.
