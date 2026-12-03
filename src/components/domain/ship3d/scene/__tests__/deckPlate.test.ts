/**
 * Phase 38 plan 07, task 3: the deck plate stands one FLOOR_T under the floor over every outline it is given.
 * Headless, no WebGL. Which rooms feed the outlines (revealed rooms only for a player) is the model's business.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BufferGeometry } from 'three';
import { FLOOR_T } from '../contract';
import { deckPlateGeometry } from '../generate/floors';
import { roomOutlines, type Outline } from '../generate/shapes';

const CENTRE = { cx: 0, cy: 0 };

afterEach(() => {
  vi.restoreAllMocks();
});

function rect(x: number, y: number, w: number, h: number): Outline {
  return {
    outer: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
    holes: [],
  };
}

/** Footprint area: the caps (material index 0) halved. */
function capArea(geometry: BufferGeometry): number {
  const pos = geometry.getAttribute('position');
  let total = 0;
  for (const group of geometry.groups) {
    if (group.materialIndex !== 0) continue;
    for (let i = group.start; i + 2 < group.start + group.count; i += 3) {
      const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
      const ux = pos.getX(i + 1) - ax, uy = pos.getY(i + 1) - ay, uz = pos.getZ(i + 1) - az;
      const vx = pos.getX(i + 2) - ax, vy = pos.getY(i + 2) - ay, vz = pos.getZ(i + 2) - az;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      total += Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
    }
  }
  return total / 2;
}

function plate(outlines: Outline[], floorY = 0): BufferGeometry {
  const geometry = deckPlateGeometry(outlines, floorY, CENTRE);
  if (!geometry) throw new Error('expected a plate');
  return geometry;
}

describe('deckPlateGeometry', () => {
  it('spans from the floor minus FLOOR_T up to the floor with cap area 24 for one 6 by 4 outline', () => {
    const geometry = plate([rect(0, 0, 6, 4)]);
    geometry.computeBoundingBox();
    expect(FLOOR_T).toBe(0.08);
    expect(geometry.boundingBox!.min.y).toBeCloseTo(-0.08);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(0);
    expect(capArea(geometry)).toBeCloseTo(24, 6);
  });

  it('adds the areas of two touching outlines', () => {
    expect(capArea(plate([rect(0, 0, 6, 4), rect(6, 0, 2, 4)]))).toBeCloseTo(32, 6);
  });

  it('subtracts an outline hole', () => {
    const holey: Outline = {
      outer: rect(0, 0, 10, 10).outer,
      holes: [[{ x: 4, y: 4 }, { x: 4, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 4 }]],
    };
    expect(capArea(plate([holey]))).toBeCloseTo(96, 6);
  });

  it('places the plate from 6.32 to 6.4 for floorY 6.4', () => {
    const geometry = plate([rect(0, 0, 6, 4)], 6.4);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(6.32);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(6.4);
  });

  it('returns null, never an empty geometry, for an empty outline list', () => {
    expect(deckPlateGeometry([], 0, CENTRE)).toBeNull();
  });

  it('skips an outline with a non-finite point with one warning and still builds the rest', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken: Outline = { outer: [{ x: 0, y: 0 }, { x: Number.NaN, y: 0 }, { x: 4, y: 4 }], holes: [] };
    const geometry = plate([rect(0, 0, 6, 4), broken]);
    expect(capArea(geometry)).toBeCloseTo(24, 6);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('returns null with one warning when every outline is unusable', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken: Outline = { outer: [{ x: 0, y: 0 }, { x: Infinity, y: 0 }, { x: 4, y: 4 }], holes: [] };
    expect(deckPlateGeometry([broken, { outer: [{ x: 0, y: 0 }], holes: [] }], 0, CENTRE)).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('refuses a non-finite floor height with null instead of throwing', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(deckPlateGeometry([rect(0, 0, 6, 4)], Number.NaN, CENTRE)).toBeNull();
  });

  it('takes the outlines roomOutlines produces, circle included', () => {
    const outlines = roomOutlines({ id: 'c', geometry: { circle: { cx: 5, cy: 5, r: 3 } } });
    const area = capArea(plate(outlines));
    expect(Math.abs(area - Math.PI * 9) / (Math.PI * 9)).toBeLessThanOrEqual(0.005);
  });

  it('keeps the caps in group 0 and the walls in group 1', () => {
    const geometry = plate([rect(0, 0, 6, 4)]);
    expect(new Set(geometry.groups.map((g) => g.materialIndex))).toEqual(new Set([0, 1]));
  });
});
