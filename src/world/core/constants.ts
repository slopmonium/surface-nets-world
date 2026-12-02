// Grid sizes shared by the samplers, meshers and the streaming code.

/** Cells per chunk edge. A chunk at level L covers S << L blocks. */
export const S = 32;
/** Samples per chunk edge: the cells plus a one-sample apron on each side. */
export const P = S + 2;
/** Cells per edge of the sample grid (P - 1). */
export const C = P - 1;
export const P2 = P * P;
export const CC = C * C;

/** Sea level, in blocks. */
export const WATER = 12;

/** Edge length of a block-index chunk (one bitmask word per row, so it must be 32). */
export const BC = 32;
