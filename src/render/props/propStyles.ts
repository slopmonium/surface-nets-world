// How each prop kind is drawn: its animation mode, fixed part colours and instance capacity.
// Modes: 0 still, 1 sways, 2 waves (banner), 3 turns (sails), 4 glows and flickers (flames), 5 part 1 glows softly,
// 6 walks (villagers).
export interface PropStyle { mode: number; sway?: number; part0: string; part2?: string; cap: number; double?: boolean }

export const PROP_STYLES: readonly PropStyle[] = [
  { mode: 1, sway: 0.012, part0: '#5e4632', cap: 50000 }, { mode: 1, sway: 0.01, part0: '#5e4632', cap: 50000 },
  { mode: 1, sway: 0.08, part0: '#5e4632', cap: 50000 }, { mode: 0, part0: '#4c6a2c', cap: 10000 },
  { mode: 0, part0: '#5e4632', cap: 2000 }, { mode: 0, part0: '#7d5d3c', cap: 20000 },
  { mode: 0, part0: '#5e4632', cap: 2000, double: true }, { mode: 0, part0: '#3f2c1e', cap: 1000 },
  { mode: 0, part0: '#5e4632', cap: 4000 }, { mode: 2, part0: '#3a2c22', cap: 1000, double: true },
  { mode: 3, part0: '#5a4230', cap: 1000 }, { mode: 4, part0: '#000000', cap: 1000 },
  { mode: 0, part0: '#000000', cap: 6000 },                                   // 12 cactus
  { mode: 1, sway: 0.004, part0: '#8c6c4a', cap: 6000 },                      // 13 palm
  { mode: 1, sway: 0.02, part0: '#000000', cap: 12000 },                      // 14 shrub
  { mode: 5, part0: '#e8dfcf', cap: 8000 },                                   // 15 giant mushroom
  { mode: 5, part0: '#000000', cap: 10000 },                                  // 16 crystal
  { mode: 1, sway: 0.008, part0: '#4a3424', part2: '#f2f6fb', cap: 40000 },  // 17 snowy pine
  { mode: 0, part0: '#000000', cap: 8000 },                                   // 18 ice spire
  { mode: 1, sway: 0.01, part0: '#3e2a26', cap: 30000 },                      // 19 cherry tree
  { mode: 1, sway: 0.012, part0: '#000000', cap: 30000 },                     // 20 bamboo
  { mode: 5, part0: '#9a978e', cap: 2000 },                                   // 21 stone lantern
  { mode: 0, part0: '#000000', cap: 6000 },                                   // 22 charred tree
  { mode: 0, part0: '#000000', cap: 10000 },                                  // 23 obsidian spike
  { mode: 0, part0: '#7a5a3a', part2: '#c9a25c', cap: 4000 },                 // 24 market stall
  { mode: 0, part0: '#6a4a30', part2: '#8a6a48', cap: 2000 },                 // 25 rowing boat
  { mode: 6, part0: '#4a3a2e', part2: '#dcae8c', cap: 9000 },                 // 26 villager
  { mode: 5, part0: '#2c2826', cap: 4000 },                                   // 27 lamp post
  { mode: 0, part0: '#3a3430', cap: 9000 },                                   // 28 barrel
  { mode: 0, part0: '#4a3828', cap: 6000 },                                   // 29 crate
  { mode: 0, part0: '#3e2e22', part2: '#d6c49a', cap: 2000 },                 // 30 hand cart
  { mode: 0, part0: '#2c2826', part2: '#e2c25e', cap: 3000 },                 // 31 hanging sign
  { mode: 0, part0: '#6a4a30', part2: '#4c7a32', cap: 8000 },                 // 32 flower box
  { mode: 0, part0: '#3a3430', cap: 2000 }                                    // 33 bench
];
