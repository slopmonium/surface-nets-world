// Prop colours (linear-ish rgb, 0..1).
export type RGB = readonly [number, number, number];

export const BROAD: readonly RGB[] = [[0.30, 0.52, 0.20], [0.38, 0.58, 0.22], [0.26, 0.46, 0.19], [0.47, 0.60, 0.24]];
export const AUTUMN: readonly RGB[] = [[0.88, 0.52, 0.17], [0.80, 0.30, 0.18], [0.93, 0.74, 0.27]];
export const PINE: readonly RGB[] = [[0.15, 0.34, 0.25], [0.19, 0.40, 0.28], [0.13, 0.29, 0.23]];
export const BLOSSOM: RGB = [0.95, 0.68, 0.78];
/** Per crop: rgb and model scale. */
export const CROP_TINT: ReadonlyArray<readonly [number, number, number, number]> = [[0.88, 0.71, 0.30, 1.0], [0.82, 0.79, 0.47, 0.9], [0.30, 0.56, 0.20, 0.6], [0.58, 0.40, 0.80, 0.85], [0.95, 0.52, 0.12, 1.0]];
export const STALLS: readonly RGB[] = [[0.86, 0.30, 0.24], [0.92, 0.84, 0.66], [0.24, 0.42, 0.70], [0.86, 0.66, 0.22], [0.36, 0.56, 0.34], [0.62, 0.30, 0.56]];
export const BOATS: readonly RGB[] = [[0.46, 0.30, 0.20], [0.30, 0.40, 0.52], [0.58, 0.24, 0.20]];
export const HERALDRY: readonly RGB[] = [[0.72, 0.10, 0.12], [0.14, 0.24, 0.64], [0.88, 0.70, 0.16], [0.12, 0.46, 0.28], [0.44, 0.16, 0.54]];
export const FAE_TREE: readonly RGB[] = [[0.30, 0.58, 0.60], [0.44, 0.40, 0.70], [0.24, 0.48, 0.54], [0.60, 0.46, 0.74]];
export const CAPS: readonly RGB[] = [[0.86, 0.46, 0.76], [0.40, 0.82, 0.90], [0.62, 0.52, 0.96], [0.40, 0.82, 0.90]];
export const CRYST: readonly RGB[] = [[0.46, 0.90, 1.0], [0.76, 0.52, 1.0], [0.98, 0.56, 0.86]];
export const CHERRY: readonly RGB[] = [[0.98, 0.72, 0.82], [0.95, 0.60, 0.74], [1.0, 0.86, 0.90]];
export const AZALEA: readonly RGB[] = [[0.90, 0.36, 0.56], [0.96, 0.58, 0.70], [0.84, 0.26, 0.36]];
