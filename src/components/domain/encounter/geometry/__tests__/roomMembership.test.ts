/**
 * roomMembership - the one room-ownership rule shared by the YAML builders and the 3D drop verdict
 * (Phase 42 plan 02, D-02, D-03, A2, T-42-08).
 */
import { describe, it, expect } from 'vitest';
import type { GridRoom, GridRect } from '@/types/encounterMap';
import { MEMBERSHIP_OFFSET, footprintOf, holdsPoint, membershipPoint, roomAtGrid } from '../roomMembership';

const rect = (x: number, y: number, w: number, h: number): GridRect => ({ x, y, w, h });

describe('roomAtGrid: shapes', () => {
  it('holds the closed box of a rect, edges included, and misses outside', () => {
    const rooms: GridRoom[] = [{ id: 'r', name: 'R', rects: [rect(2, 2, 4, 4)] }];
    expect(roomAtGrid(rooms, 4, 4)).toBe('r');
    expect(roomAtGrid(rooms, 2, 2)).toBe('r');
    expect(roomAtGrid(rooms, 6, 6)).toBe('r');
    expect(roomAtGrid(rooms, 6.01, 4)).toBeNull();
    expect(roomAtGrid(rooms, 1.99, 4)).toBeNull();
  });

  it('holds a circle with the radius inclusive', () => {
    const rooms: GridRoom[] = [{ id: 'c', name: 'C', circle: { cx: 20, cy: 4, r: 3 } }];
    expect(roomAtGrid(rooms, 20, 4)).toBe('c');
    expect(roomAtGrid(rooms, 23, 4)).toBe('c');
    expect(roomAtGrid(rooms, 23.01, 4)).toBeNull();
  });

  it('holds polygon interior points and misses the notch of a concave polygon', () => {
    const rooms: GridRoom[] = [
      {
        id: 'l',
        name: 'L',
        polygon: [
          [0, 0],
          [4, 0],
          [4, 2],
          [2, 2],
          [2, 4],
          [0, 4],
        ],
      },
    ];
    expect(roomAtGrid(rooms, 1, 3)).toBe('l');
    expect(roomAtGrid(rooms, 3, 1)).toBe('l');
    expect(roomAtGrid(rooms, 3, 3)).toBeNull();
  });

  it('excludes the interior of a hole', () => {
    const rooms: GridRoom[] = [
      {
        id: 'ring',
        name: 'Ring',
        polygon: [
          [0, 0],
          [12, 0],
          [12, 12],
          [0, 12],
        ],
        holes: [
          [
            [4, 4],
            [8, 4],
            [8, 8],
            [4, 8],
          ],
        ],
      },
    ];
    expect(roomAtGrid(rooms, 2, 2)).toBe('ring');
    expect(roomAtGrid(rooms, 6, 6)).toBeNull();
  });
});

describe('roomAtGrid: overlap', () => {
  const big: GridRoom = { id: 'big', name: 'Big', rects: [rect(0, 0, 10, 10)] };
  const small: GridRoom = { id: 'small', name: 'Small', rects: [rect(4, 4, 2, 2)] };

  it('lets the smaller floor area win in either list order', () => {
    expect(roomAtGrid([big, small], 5, 5)).toBe('small');
    expect(roomAtGrid([small, big], 5, 5)).toBe('small');
    expect(roomAtGrid([big, small], 1, 1)).toBe('big');
  });

  it('gives an equal area to the earlier room', () => {
    const a: GridRoom = { id: 'a', name: 'A', rects: [rect(0, 0, 4, 4)] };
    const b: GridRoom = { id: 'b', name: 'B', rects: [rect(2, 2, 4, 4)] };
    expect(roomAtGrid([a, b], 3, 3)).toBe('a');
    expect(roomAtGrid([b, a], 3, 3)).toBe('b');
  });
});

describe('roomAtGrid: malformed input never throws', () => {
  it('skips malformed rooms and returns null for non-finite points', () => {
    const rooms = [
      { id: 'nan', name: 'x', rects: [{ x: Number.NaN, y: 0, w: 2, h: 2 }] },
      { id: 'str', name: 'x', rects: [{ x: '0', y: 0, w: 2, h: 2 }] },
      { id: 'short', name: 'x', polygon: [[0, 0], [5, 5]] },
      { name: 'noid', rects: [rect(0, 0, 4, 4)] },
      undefined,
      null,
      { id: 'good', name: 'Good', rects: [rect(0, 0, 4, 4)] },
    ] as unknown as GridRoom[];
    expect(() => roomAtGrid(rooms, 1, 1)).not.toThrow();
    expect(roomAtGrid(rooms, 1, 1)).toBe('good');
    expect(roomAtGrid(rooms, Number.NaN, 1)).toBeNull();
    expect(roomAtGrid(rooms, 1, Number.POSITIVE_INFINITY)).toBeNull();
    expect(roomAtGrid(undefined as unknown as GridRoom[], 1, 1)).toBeNull();
  });
});

describe('footprintOf and holdsPoint', () => {
  it('gives null for a room with no usable shape and a footprint with an area otherwise', () => {
    expect(footprintOf({ id: 'empty', name: 'E' })).toBeNull();
    expect(footprintOf(null)).toBeNull();
    const f = footprintOf({ id: 'r', name: 'R', rects: [rect(0, 0, 3, 2)] });
    expect(f).not.toBeNull();
    expect(f!.area).toBe(6);
    expect(holdsPoint(f!, 1, 1)).toBe(true);
    expect(holdsPoint(f!, 5, 5)).toBe(false);
  });
});

describe('membershipPoint (assumption A2)', () => {
  it('is the cell centre: x + 0.5, y + 0.5', () => {
    expect(MEMBERSHIP_OFFSET).toBe(0.5);
    expect(membershipPoint({ x: 11, y: 3 })).toEqual({ x: 11.5, y: 3.5 });
    expect(membershipPoint({ x: -2, y: 0 })).toEqual({ x: -1.5, y: 0.5 });
  });

  it('resolves a cell whose corner lies on a room edge by its centre', () => {
    const rooms: GridRoom[] = [{ id: 'r', name: 'R', rects: [rect(2, 2, 4, 4)] }];
    // Cell (6, 2) has its corner on the right edge but its centre (6.5, 2.5) is outside the room.
    const out = membershipPoint({ x: 6, y: 2 });
    expect(roomAtGrid(rooms, out.x, out.y)).toBeNull();
    // Cell (5, 5) is the last cell inside; its centre (5.5, 5.5) is inside.
    const inside = membershipPoint({ x: 5, y: 5 });
    expect(roomAtGrid(rooms, inside.x, inside.y)).toBe('r');
  });
});
