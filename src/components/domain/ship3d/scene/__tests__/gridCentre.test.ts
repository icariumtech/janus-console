/**
 * gridCentre: the client mirror of core/ship_scene.py `compute_grid_center` (Phase 42 plan 01, UI-2).
 *
 * The deckplan editor holds an unsaved buffer, which has no server `grid_center`, so it computes the same
 * ship centre from the parsed document. These cases pin the formula; the golden vectors shared with the
 * Python suite are added in the same file (plan 01 task 2).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { computeGridCentre } from '../gridCentre';

const deck = (...rooms: unknown[]) => ({ id: 'd', level: 1, rooms });
const rectRoom = (x: number, y: number, w: number, h: number, id = 'r') => ({
  id,
  rects: [{ x, y, w, h }],
});

describe('computeGridCentre', () => {
  it('rects give the midpoint of the min and max corners', () => {
    const decks = [deck(rectRoom(0, 0, 6, 4, 'a'), rectRoom(14, 5, 4, 7, 'b'))];
    expect(computeGridCentre(decks, null)).toEqual([9, 6]);
  });

  it('a circle contributes cx-r..cx+r and cy-r..cy+r', () => {
    expect(computeGridCentre([deck({ id: 'c', circle: { cx: 10, cy: 10, r: 4 } })], null)).toEqual([10, 10]);
    const decks = [deck(rectRoom(0, 0, 2, 2, 'a'), { id: 'c', circle: { cx: 10, cy: 10, r: 4 } })];
    expect(computeGridCentre(decks, null)).toEqual([7, 7]);
  });

  it('room polygon vertices count', () => {
    expect(computeGridCentre([deck({ id: 'p', polygon: [[0, 0], [8, 0], [8, 2]] })], null)).toEqual([4, 1]);
  });

  it('hull polygon and every entry of hull polygons count', () => {
    const shared = { polygon: [[0, 0], [10, 0], [10, 6]], polygons: [[[20, 0], [24, 0], [24, 8]]] };
    expect(computeGridCentre([{ id: 'd', level: 1, rooms: [] }], shared)).toEqual([12, 4]);
  });

  it('a deck hull extends the centre', () => {
    const d = { id: 'd', level: 1, rooms: [rectRoom(0, 0, 2, 2)], hull: { polygons: [[[0, 0], [6, 0], [6, 10]]] } };
    expect(computeGridCentre([d], null)).toEqual([3, 5]);
  });

  it('hull holes never extend the centre', () => {
    const shared = { polygon: [[0, 0], [10, 0], [10, 10]], holes: [[[-50, -50], [50, -50], [50, 50]]] };
    expect(computeGridCentre([], shared)).toEqual([5, 5]);
  });

  it('a hidden room is a plain room and still counts', () => {
    const decks = [deck(rectRoom(0, 0, 2, 2, 'a'), { ...rectRoom(10, 10, 2, 2, 'b'), hidden: true })];
    expect(computeGridCentre(decks, null)).toEqual([6, 6]);
  });

  it('skips strings, booleans, null and non-finite coordinates', () => {
    const decks = [
      deck(
        { id: 's', rects: [{ x: '0', y: 0, w: 4, h: 4 }] },
        { id: 'b', rects: [{ x: true, y: 0, w: 4, h: 4 }] },
        { id: 'n', rects: [{ x: null, y: 0, w: 4, h: 4 }] },
        { id: 'i', rects: [{ x: Infinity, y: 0, w: 4, h: 4 }] },
        rectRoom(2, 2, 2, 2, 'ok'),
      ),
    ];
    expect(computeGridCentre(decks, null)).toEqual([3, 3]);
  });

  it('returns null when nothing finite remains', () => {
    expect(computeGridCentre([deck({ id: 'x', rects: [{ x: 'a', y: 0, w: 1, h: 1 }] })], null)).toBeNull();
  });

  it('returns null for an empty decks list and no hull', () => {
    expect(computeGridCentre([], null)).toBeNull();
  });

  it('never throws on a non-array or non-object input or a malformed polygon', () => {
    expect(computeGridCentre('decks', 7)).toBeNull();
    expect(computeGridCentre(null, undefined)).toBeNull();
    expect(computeGridCentre({}, [])).toBeNull();
    expect(computeGridCentre([null, 3, 'x', { rooms: 'nope' }], { polygon: [1, 2], polygons: 'x' })).toBeNull();
    expect(computeGridCentre([deck({ id: 'p', polygon: [1, 2] }, { id: 'q', polygon: [[1], [2, 'z']] })], null)).toBeNull();
  });
});

interface VectorCase {
  name: string;
  decks: unknown;
  hull: unknown;
  expect: [number, number] | null;
}

/** The same file core/tests/test_ship_scene.py (GridCenterVectorTests) reads: the server is the authority. */
const VECTORS = JSON.parse(
  readFileSync(resolve(process.cwd(), 'core/tests/fixtures/grid_center_vectors.json'), 'utf8'),
) as { cases: VectorCase[] };

describe('grid centre golden vectors', () => {
  it('the vectors file has at least 11 cases and at least one null case', () => {
    expect(VECTORS.cases.length).toBeGreaterThanOrEqual(11);
    expect(VECTORS.cases.some((c) => c.expect === null)).toBe(true);
  });

  it.each(VECTORS.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(computeGridCentre(c.decks, c.hull)).toEqual(c.expect);
  });
});
