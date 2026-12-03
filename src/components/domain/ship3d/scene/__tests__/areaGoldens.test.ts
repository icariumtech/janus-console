/**
 * Phase 38 plan 07, task 1: every room footprint kind (rect, chamfered rect, polygon with a hole, circle) is
 * built at its true size, proved against an analytic area oracle, headless (no WebGL).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { BufferGeometry } from 'three';
import { CIRCLE_SEGMENTS, ROOM_T } from '../contract';
import type { SceneRoomGeometry, SceneRoomNode } from '../buildSceneModel';
import { roomOutlineSegments, roomSlabGeometry } from '../generate/rooms';
import { circlePolygon, roomOutlines } from '../generate/shapes';
import { normaliseWinding, signedArea } from '../windingNormalise';

const CENTRE = { cx: 0, cy: 0 };

afterEach(() => {
  vi.restoreAllMocks();
});

function node(id: string, geometry: SceneRoomGeometry, floorY = 0): SceneRoomNode {
  return { kind: 'room', id, floorY, revealed: true, userData: { janus_type: 'room', deck_id: 'd', room_id: id }, geometry };
}

/** Sum of triangle areas over every group of one material index, in 3D. */
function groupArea(geometry: BufferGeometry, materialIndex: number): number {
  const pos = geometry.getAttribute('position');
  let total = 0;
  for (const group of geometry.groups) {
    if (group.materialIndex !== materialIndex) continue;
    for (let i = group.start; i + 2 < group.start + group.count; i += 3) {
      const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
      const ux = pos.getX(i + 1) - ax, uy = pos.getY(i + 1) - ay, uz = pos.getZ(i + 1) - az;
      const vx = pos.getX(i + 2) - ax, vy = pos.getY(i + 2) - ay, vz = pos.getZ(i + 2) - az;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      total += Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
    }
  }
  return total;
}

/** Footprint area: the top and bottom caps (group 0) halved. */
function capArea(geometry: BufferGeometry): number {
  return groupArea(geometry, 0) / 2;
}

function segmentCount(geometry: BufferGeometry): number {
  return geometry.getAttribute('position').count / 2;
}

function expectWithin(actual: number, expected: number, fraction: number): void {
  expect(Math.abs(actual - expected) / expected).toBeLessThanOrEqual(fraction);
}

const RECT_6X4: SceneRoomGeometry = { rects: [{ x: 0, y: 0, w: 6, h: 4 }] };
const CHAMFERED_8X6: SceneRoomGeometry = { rects: [{ x: 0, y: 0, w: 8, h: 6, chamfer: 1 }] };
const SQUARE_10: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
const HOLE_2: [number, number][] = [[4, 4], [6, 4], [6, 6], [4, 6]];
const POLYGON_WITH_HOLE: SceneRoomGeometry = { polygon: SQUARE_10, holes: [HOLE_2] };
const CIRCLE_R3: SceneRoomGeometry = { circle: { cx: 5, cy: 5, r: 3 } };

describe('rect room', () => {
  it('has cap area 24 and an outline of 4 segments for a 6 by 4 room', () => {
    const room = node('r', RECT_6X4);
    expectWithin(capArea(roomSlabGeometry(room, CENTRE)), 24, 0.005);
    expect(segmentCount(roomOutlineSegments(room, CENTRE))).toBe(4);
  });

  it('gives one merged outline with no interior seam for two touching rects', () => {
    const room = node('r', { rects: [{ x: 0, y: 0, w: 3, h: 4 }, { x: 3, y: 0, w: 3, h: 4 }] });
    expectWithin(capArea(roomSlabGeometry(room, CENTRE)), 24, 0.005);
    const pos = roomOutlineSegments(room, CENTRE).getAttribute('position');
    expect(pos.count / 2).toBe(4);
    for (let i = 0; i < pos.count; i += 2) {
      const seam = Math.abs(pos.getX(i) - 3) < 1e-9 && Math.abs(pos.getX(i + 1) - 3) < 1e-9;
      expect(seam).toBe(false);
    }
  });
});

describe('chamfered rect room', () => {
  it('has cap area 46 within 0.5% and follows the chamfered polygon with 8 outline segments', () => {
    const room = node('r', CHAMFERED_8X6);
    expectWithin(capArea(roomSlabGeometry(room, CENTRE)), 46, 0.005);
    expect(segmentCount(roomOutlineSegments(room, CENTRE))).toBe(8);
  });
});

describe('polygon room with a hole', () => {
  it('has cap area 96 within 0.5% and outline segments for the outer ring and the hole ring', () => {
    const room = node('r', POLYGON_WITH_HOLE);
    expectWithin(capArea(roomSlabGeometry(room, CENTRE)), 96, 0.005);
    expect(segmentCount(roomOutlineSegments(room, CENTRE))).toBe(8);
  });

  it('keeps the outer ring when one authored hole is malformed, warning once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const room = node('holey', { polygon: SQUARE_10, holes: [HOLE_2, [[1, 1], [2, 2]]] });
    expectWithin(capArea(roomSlabGeometry(room, CENTRE)), 96, 0.005);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('holey');
  });
});

describe('circle room', () => {
  it('builds a circle of radius 3 within 0.5% of pi r squared with exactly 48 outline segments', () => {
    const room = node('c', CIRCLE_R3);
    expect(CIRCLE_SEGMENTS).toBe(48);
    expectWithin(capArea(roomSlabGeometry(room, CENTRE)), Math.PI * 9, 0.005);
    expect(segmentCount(roomOutlineSegments(room, CENTRE))).toBe(48);
  });

  it('fails the same 0.5% golden when the circle is tessellated with 32 segments', () => {
    const ring = circlePolygon(5, 5, 3, 32).map((p) => [p.x, p.y] as [number, number]);
    expect(ring).toHaveLength(32);
    const area = capArea(roomSlabGeometry(node('c32', { polygon: ring }), CENTRE));
    expect(Math.abs(area - Math.PI * 9) / (Math.PI * 9)).toBeGreaterThan(0.005);
  });

  it('starts at angle 0 and walks counter-clockwise in grid space like the Blender loop', () => {
    const ring = circlePolygon(5, 5, 3);
    expect(ring[0].x).toBeCloseTo(8);
    expect(ring[0].y).toBeCloseTo(5);
    expect(ring[12].x).toBeCloseTo(5);
    expect(ring[12].y).toBeCloseTo(8);
  });
});

describe('winding', () => {
  const CCW: Pt2[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
  type Pt2 = { x: number; y: number };

  it('reports a positive signed area for counter-clockwise points and a negative one for clockwise', () => {
    expect(signedArea(CCW)).toBe(16);
    expect(signedArea([...CCW].reverse())).toBe(-16);
  });

  it('returns a new array wound as asked and never mutates its input', () => {
    const input = [...CCW].reverse();
    const copy = input.map((p) => ({ ...p }));
    const ccw = normaliseWinding(input, 'ccw');
    const cw = normaliseWinding(input, 'cw');
    expect(input).toEqual(copy);
    expect(ccw).not.toBe(input);
    expect(signedArea(ccw)).toBe(16);
    expect(signedArea(cw)).toBe(-16);
  });

  it('gives the same slab area and group structure when the outer ring and the hole are reversed', () => {
    const reversed: SceneRoomGeometry = {
      polygon: [...SQUARE_10].reverse(),
      holes: [[...HOLE_2].reverse()],
    };
    const a = roomSlabGeometry(node('a', POLYGON_WITH_HOLE), CENTRE);
    const b = roomSlabGeometry(node('b', reversed), CENTRE);
    expect(capArea(b)).toBeCloseTo(capArea(a), 9);
    expect(groupArea(b, 1)).toBeCloseTo(groupArea(a, 1), 9);
    expect(b.groups.map((g) => g.materialIndex)).toEqual(a.groups.map((g) => g.materialIndex));
  });

  it('gives the same outline rings whichever way a rect polygon was authored', () => {
    const forward = roomOutlines(node('f', { polygon: SQUARE_10 }));
    const backward = roomOutlines(node('b', { polygon: [...SQUARE_10].reverse() }));
    expect(signedArea(forward[0].outer)).toBeGreaterThan(0);
    expect(signedArea(backward[0].outer)).toBeGreaterThan(0);
  });
});

describe('slab structure', () => {
  it('puts the caps in group 0 and the walls in group 1 and spans floorY to floorY plus ROOM_T', () => {
    const geometry = roomSlabGeometry(node('r', RECT_6X4, 6.4), CENTRE);
    const indices = new Set(geometry.groups.map((g) => g.materialIndex));
    expect(indices).toEqual(new Set([0, 1]));
    // Walls: perimeter 20 times the slab thickness.
    expectWithin(groupArea(geometry, 1), 20 * ROOM_T, 0.001);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(6.4);
    expect(geometry.boundingBox!.max.y).toBeCloseTo(6.4 + ROOM_T);
  });

  it('has only finite positions for every footprint kind', () => {
    for (const geometry of [RECT_6X4, CHAMFERED_8X6, POLYGON_WITH_HOLE, CIRCLE_R3]) {
      const pos = roomSlabGeometry(node('r', geometry), CENTRE).getAttribute('position');
      expect(pos.count).toBeGreaterThan(0);
      for (let i = 0; i < pos.array.length; i++) expect(Number.isFinite(pos.array[i])).toBe(true);
    }
  });

  it('puts every outline segment on the slab top', () => {
    const room = node('c', CIRCLE_R3, 3.2);
    const pos = roomOutlineSegments(room, CENTRE).getAttribute('position');
    for (let i = 0; i < pos.count; i++) expect(pos.getY(i)).toBeCloseTo(3.2 + ROOM_T);
  });
});

describe('invalid shapes', () => {
  const NAN = Number.NaN;
  it.each([
    ['no shape kind', {}],
    ['an empty rect list', { rects: [] }],
    ['a circle with NaN radius', { circle: { cx: 1, cy: 1, r: NAN } }],
    ['a circle with zero radius', { circle: { cx: 1, cy: 1, r: 0 } }],
    ['a circle with negative radius', { circle: { cx: 1, cy: 1, r: -2 } }],
    ['a circle with infinite radius', { circle: { cx: 1, cy: 1, r: Infinity } }],
    ['a circle with a huge radius', { circle: { cx: 1, cy: 1, r: 1e12 } }],
    ['a polygon with two vertices', { polygon: [[0, 0], [1, 1]] as [number, number][] }],
    ['a polygon with a NaN vertex', { polygon: [[0, 0], [1, NAN], [2, 2]] as [number, number][] }],
    ['a polygon of collinear points', { polygon: [[0, 0], [1, 1], [2, 2]] as [number, number][] }],
    ['a rect with zero width', { rects: [{ x: 0, y: 0, w: 0, h: 4 }] }],
    ['a rect with negative height', { rects: [{ x: 0, y: 0, w: 4, h: -1 }] }],
    ['a rect with a huge width', { rects: [{ x: 0, y: 0, w: 1e12, h: 4 }] }],
  ] as [string, SceneRoomGeometry][])('skips %s with one warning naming the room, never throwing', (_label, geometry) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const room = node('bad_room', geometry);
    expect(roomOutlines(room)).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('bad_room');
    expect(() => roomSlabGeometry(room, CENTRE)).not.toThrow();
    expect(() => roomOutlineSegments(room, CENTRE)).not.toThrow();
    expect(roomSlabGeometry(room, CENTRE).getAttribute('position')).toBeUndefined();
  });

  it('keeps a valid sibling shape when another shape of the same room is invalid', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const room = node('mixed', { rects: [{ x: 0, y: 0, w: 6, h: 4 }], circle: { cx: 0, cy: 0, r: -1 } });
    expect(roomOutlines(room)).toHaveLength(1);
  });
});

describe('outline source', () => {
  it('never uses the crease-angle edge extraction for room outlines', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/domain/ship3d/scene/generate/rooms.ts'), 'utf8');
    expect(source).not.toContain('EdgesGeometry');
  });
});
