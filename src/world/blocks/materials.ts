// Block materials: their colours, and how the shader should treat them (alpha channel):
// 255 stone-like with mortar lines, 200 coursed (timber, tile, plaster), 100 glowing.
//  2 stone  3 red tile  4 blue slate  5 timber  6 thatch  7 plaster  8 sandstone  9 gold  10 marble  11 dark tile
// 12 red lacquer  13 basalt brick  14 emberglass  15 snow  16 brown shingle  17 verdigris  18 window  19 ochre
// 20 grey ashlar  21 door
export const BLOCK: Readonly<Record<number, readonly [number, number, number]>> = {
  2: [200, 188, 166], 3: [182, 76, 56], 4: [76, 98, 156], 5: [164, 118, 76], 6: [204, 168, 96], 7: [236, 230, 214],
  8: [216, 182, 126], 9: [238, 194, 74], 10: [240, 238, 246], 11: [74, 66, 70], 12: [184, 48, 40], 13: [64, 58, 64], 14: [255, 150, 60],
  15: [226, 234, 246], 16: [132, 88, 62], 17: [84, 136, 128], 18: [58, 62, 76], 19: [214, 178, 118], 20: [170, 160, 142], 21: [92, 60, 40]
};

/** Colour of a block material (unknown ones look like stone). */
export const blockColor = (m: number): readonly [number, number, number] => BLOCK[m] || BLOCK[2];

/** Shader flag for a block material: stone-like ones show mortar, emberglass glows, the rest show courses. */
export const blockAlpha = (m: number): number => m === 14 ? 100 : (m === 2 || m === 8 || m === 10 || m === 13) ? 255 : 200;
