# Surface Nets World

A procedural voxel fantasy world that runs in one HTML page: **[play it here](https://slopmonium.github.io/surface-nets-world/)**.

Smooth terrain and blocky buildings come out of the same mesher. Surface Nets places one vertex per cell, and cells that touch blocks snap that vertex to the block grid, so hills stay smooth while walls, stairs and roofs stay square.

## What's in it

- **Streaming clipmap LOD.** The world streams in as 32³-cell chunks meshed in background web workers. Each level of detail uses chunks twice as wide as the one before, with skirts hiding the cracks between levels.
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

## Running it

There is nothing to build. Open `index.html` in a modern browser with WebGL. The page loads three.js r147 from jsDelivr, so it needs a network connection.
