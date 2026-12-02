import { describe, expect, it } from 'vitest';
import { clipPoly, convexHull, edgesOf, insetPoly, polyArea, polyCentroid, polyDist, segmentDist, voronoi, EdgeLabel, type Polygon } from '../src/world/core/polygon';

const square = (s: number): Polygon => [{ x: 0, z: 0, l: 1 }, { x: s, z: 0, l: 2 }, { x: s, z: s, l: 3 }, { x: 0, z: s, l: 4 }];

describe('convex polygons', () => {
  it('measures area and centroid', () => {
    expect(polyArea(square(4))).toBe(16);
    expect(polyCentroid(square(4))).toEqual({ x: 2, z: 2 });
  });

  it('gives signed distances, positive inside', () => {
    const E = edgesOf(square(10));
    expect(polyDist(E, 5, 5)).toBeCloseTo(5);
    expect(polyDist(E, 1, 5)).toBeCloseTo(1);
    expect(polyDist(E, -2, 5)).toBeCloseTo(-2);
  });

  it('clips along a line and labels the cut', () => {
    const half = clipPoly(square(10), -1, 0, 5, EdgeLabel.LotCut);   // keep x <= 5
    expect(polyArea(half)).toBeCloseTo(50);
    expect(half.some(v => v.l === EdgeLabel.LotCut)).toBe(true);
    expect(clipPoly(square(10), 1, 0, -20, EdgeLabel.LotCut)).toEqual([]);
  });

  it('insets each edge by its own width', () => {
    const p = insetPoly(square(10), l => l === 1 ? 2 : 1);
    expect(polyArea(p)).toBeCloseTo(8 * 7);
  });

  it('finds the convex hull', () => {
    const pts = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 2, z: 1 }, { x: 4, z: 4 }, { x: 0, z: 4 }, { x: 1, z: 3 }];
    const hull = convexHull(pts);
    expect(hull).toHaveLength(4);
    expect(polyArea(hull)).toBe(16);
  });

  it('splits a hull into Voronoi cells that tile it', () => {
    const seeds = [{ x: 2, z: 2 }, { x: 8, z: 2 }, { x: 5, z: 8 }];
    const cells = voronoi(seeds, square(10));
    expect(cells.reduce((a, c) => a + polyArea(c), 0)).toBeCloseTo(100);
    cells.forEach((c, i) => expect(polyDist(edgesOf(c), seeds[i].x, seeds[i].z)).toBeGreaterThan(0));
    const heavy = voronoi(seeds, square(10), [40, 0, 0]);
    expect(polyArea(heavy[0])).toBeGreaterThan(polyArea(cells[0]));
  });

  it('measures distance to a segment', () => {
    expect(segmentDist(5, 3, 0, 0, 10, 0)).toBe(3);
    expect(segmentDist(-4, 3, 0, 0, 10, 0)).toBe(5);
  });
});
