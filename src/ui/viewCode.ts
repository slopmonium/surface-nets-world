// A debug snapshot of what the camera sees, as one pasteable line: "SNW1:" followed by compact JSON. It holds the
// camera pose, lens, sky and mesh settings, block edits, the point under the screen centre and the columns drawn
// nearest to the camera, which is enough to rebuild the same view and name the chunks that produced it.
export const VIEW_PREFIX = 'SNW1:';

export interface ViewSnapshot {
  cam: { pos: number[]; target: number[]; quat: number[]; fov: number; near: number; far: number; aspect: number };
  mode: 'fly' | 'walk';
  speed: number | null;
  sky: string;
  levels: number; splitK: number;
  skirts: boolean; wire: boolean; tint: boolean; bounds: boolean;
  /** Stitched seams instead of skirts (absent in older views). */
  stitch?: boolean;
  viewport: number[];
  edits: number[][];
  /** Where the screen-centre ray hits the drawn meshes: point, face normal and the column that was hit. */
  centre: { p: number[]; n: number[]; dist: number; col: number[] } | null;
  /** Columns drawn nearest the camera, as [level, cx, cz, triangles]. */
  cols: number[][];
  perLevel: number[];
  tris: number; chunks: number;
}

const r = (n: number, d = 2) => +n.toFixed(d);
export const round3 = (v: { x: number; y: number; z: number }, d = 2) => [r(v.x, d), r(v.y, d), r(v.z, d)];

export const encodeView = (v: ViewSnapshot): string => VIEW_PREFIX + JSON.stringify(v);

export function decodeView(s: string): ViewSnapshot | null {
  const t = s.trim();
  if (!t.startsWith(VIEW_PREFIX)) return null;
  try { return JSON.parse(t.slice(VIEW_PREFIX.length)) as ViewSnapshot; } catch { return null; }
}
