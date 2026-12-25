/**
 * rotationGolden — the ship-root rotation sign against the 2D top-down projection (Phase 38, D-01).
 *
 * Oracle: `topDownProjection({unitSize: 1, rotation: deg})` maps a grid offset to a screen point; the 3D top
 * view (X right, Z down) of the same offset after `Matrix4.makeRotationY(shipRootRotationY(deg))` must land on
 * the same (X, Z). A sign error is invisible at 0 and 180, so 90 and 270 carry the proof.
 */
import { describe, it, expect } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { topDownProjection } from '@/components/domain/encounter/geometry/gridProjection';
import { gridToWorld, shipRootRotationY } from '../contract';

const CENTRE = { cx: 9.5, cy: 6 };
// Three sample room corners of a ship centred at (9.5, 6), in grid cells.
const CORNERS: [number, number][] = [
  [0, 0],
  [14, 1.5],
  [3, 11],
];

/** Where the ship-root rotation puts a grid point, as the (X, Z) of the rotated world point. */
function rotated(gx: number, gy: number, radians: number): [number, number] {
  const [X, Z] = gridToWorld(gx, gy, CENTRE);
  const v = new Vector3(X, 0, Z).applyMatrix4(new Matrix4().makeRotationY(radians));
  return [v.x, v.z];
}

/** Where the 2D projection puts the same offset from the ship centre. */
function projected(gx: number, gy: number, deg: number): [number, number] {
  const p = topDownProjection({ unitSize: 1, rotation: deg }).project({ gx: gx - CENTRE.cx, gy: gy - CENTRE.cy });
  return [p.x, p.y];
}

describe('ship-root rotation matches the 2D top-down projection', () => {
  it.each([90, 180, 270])('at %i degrees for three sample room corners', (deg) => {
    for (const [gx, gy] of CORNERS) {
      const [rx, rz] = rotated(gx, gy, shipRootRotationY(deg));
      const [sx, sy] = projected(gx, gy, deg);
      expect(rx).toBeCloseTo(sx, 9);
      expect(rz).toBeCloseTo(sy, 9);
    }
  });

  it('is the identity at 0 degrees', () => {
    for (const [gx, gy] of CORNERS) {
      const [rx, rz] = rotated(gx, gy, shipRootRotationY(0));
      const [X, Z] = gridToWorld(gx, gy, CENTRE);
      expect(rx).toBeCloseTo(X, 9);
      expect(rz).toBeCloseTo(Z, 9);
    }
  });

  it('turns grid +x toward screen +y at 90 degrees, as the 2D map does', () => {
    const [x, z] = rotated(CENTRE.cx + 1, CENTRE.cy, shipRootRotationY(90));
    expect(x).toBeCloseTo(0, 9);
    expect(z).toBeCloseTo(1, 9);
  });
});

describe('negative control: the reversed sign', () => {
  const reversed = (deg: number) => -shipRootRotationY(deg);

  it.each([90, 270])('disagrees with the 2D projection at %i degrees', (deg) => {
    let disagreements = 0;
    for (const [gx, gy] of CORNERS) {
      const [rx, rz] = rotated(gx, gy, reversed(deg));
      const [sx, sy] = projected(gx, gy, deg);
      if (Math.abs(rx - sx) > 1e-6 || Math.abs(rz - sy) > 1e-6) disagreements += 1;
    }
    expect(disagreements).toBe(CORNERS.length);
  });

  it.each([0, 180])('cannot be told apart from the right sign at %i degrees (why 90 and 270 carry the proof)', (deg) => {
    for (const [gx, gy] of CORNERS) {
      const [rx, rz] = rotated(gx, gy, reversed(deg));
      const [sx, sy] = projected(gx, gy, deg);
      expect(rx).toBeCloseTo(sx, 9);
      expect(rz).toBeCloseTo(sy, 9);
    }
  });
});

describe('composed yaw: authored deck rotation plus wire offset (Phase 39, D-R2, Pitfall 1)', () => {
  // The scene model carries the authored rotation only; the wire offset is added at the ship root, never
  // baked into the model key. The composed total must land where the 2D map puts the same corner when it
  // rotates by authored + offset.
  const AUTHORED = [0, 15, 90];
  const OFFSETS = [90, 270];

  for (const authored of AUTHORED) {
    for (const offset of OFFSETS) {
      it(`authored ${authored} plus offset ${offset} matches the 2D projection at ${authored + offset}`, () => {
        const total = authored + offset;
        for (const [gx, gy] of CORNERS) {
          const [rx, rz] = rotated(gx, gy, shipRootRotationY(total));
          const [sx, sy] = projected(gx, gy, total);
          expect(rx).toBeCloseTo(sx, 9);
          expect(rz).toBeCloseTo(sy, 9);
        }
      });
    }
  }

  it('is an addition: rotating by authored then by offset equals rotating once by the sum', () => {
    for (const authored of AUTHORED) {
      for (const offset of OFFSETS) {
        for (const [gx, gy] of CORNERS) {
          const [ax, az] = rotated(gx, gy, shipRootRotationY(authored));
          // Apply the offset rotation to the already-rotated point.
          const v = new Vector3(ax, 0, az).applyMatrix4(new Matrix4().makeRotationY(shipRootRotationY(offset)));
          const [sx, sz] = rotated(gx, gy, shipRootRotationY(authored + offset));
          expect(v.x).toBeCloseTo(sx, 9);
          expect(v.z).toBeCloseTo(sz, 9);
        }
      }
    }
  });

  it('negative control: a reversed composed sign disagrees with the 2D projection', () => {
    let disagreements = 0;
    for (const [gx, gy] of CORNERS) {
      const [rx, rz] = rotated(gx, gy, -shipRootRotationY(15 + 90));
      const [sx, sy] = projected(gx, gy, 15 + 90);
      if (Math.abs(rx - sx) > 1e-6 || Math.abs(rz - sy) > 1e-6) disagreements += 1;
    }
    expect(disagreements).toBe(CORNERS.length);
  });
});
