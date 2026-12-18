/**
 * doorWall - the wall run a door stands on and the clamp that keeps a drag on it
 * (Phase 42 plan 02, D-05, D-06, UI-3, T-42-16).
 */
import { describe, it, expect } from 'vitest';
import type { AuthoredDoor, GridRoom } from '@/types/encounterMap';
import { DOOR_STEP_CELLS, clampAlongWall, resolveDoorWall } from '../doorWall';

type DoorIn = Pick<AuthoredDoor, 'rooms' | 'position' | 'width'>;
const door = (rooms: string[], x: number, y: number, width?: number): DoorIn => ({
  rooms: rooms as DoorIn['rooms'],
  position: { x, y, angle: 0 },
  ...(width === undefined ? {} : { width }),
});

/** bridge (0,0)-(4,4) and mess (4,0)-(8,4) share the vertical run (4,0)-(4,4), length 4. */
const TWO_RECTS: GridRoom[] = [
  { id: 'bridge', name: 'Bridge', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'mess', name: 'Mess', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
];

/** Two bar rooms around a middle room: bars and middle share two disjoint runs, y = 2 and y = 4, both length 4. */
const TWO_RUNS: GridRoom[] = [
  {
    id: 'bars',
    name: 'Bars',
    rects: [
      { x: 0, y: 0, w: 4, h: 2 },
      { x: 0, y: 4, w: 4, h: 2 },
    ],
  },
  { id: 'mid', name: 'Mid', rects: [{ x: 0, y: 2, w: 4, h: 2 }] },
];

const SOLO: GridRoom[] = [{ id: 'solo', name: 'Solo', rects: [{ x: 0, y: 0, w: 6, h: 4 }] }];

const TRIANGLE: GridRoom[] = [
  {
    id: 'tri',
    name: 'Tri',
    polygon: [
      [0, 0],
      [4, 0],
      [4, 4],
    ],
  },
];

const SPLIT_SIDE: GridRoom[] = [
  {
    id: 'split',
    name: 'Split',
    polygon: [
      [0, 0],
      [2, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ],
  },
];

describe('DOOR_STEP_CELLS', () => {
  it('is half a cell (assumption UI-3)', () => {
    expect(DOOR_STEP_CELLS).toBe(0.5);
  });
});

describe('resolveDoorWall: interior doors', () => {
  it('resolves a door between two rooms to their shared run, oriented from the smaller x then y', () => {
    const wall = resolveDoorWall(door(['bridge', 'mess'], 4, 2), TWO_RECTS);
    expect(wall).not.toBeNull();
    expect(wall!.start).toEqual({ x: 4, y: 0 });
    expect(wall!.end).toEqual({ x: 4, y: 4 });
    expect(wall!.length).toBeCloseTo(4, 9);
    expect(wall!.dir.x).toBeCloseTo(0, 9);
    expect(wall!.dir.y).toBeCloseTo(1, 9);
  });

  it('resolves to the run the door centre is on when two disjoint runs are shared', () => {
    const upper = resolveDoorWall(door(['bars', 'mid'], 2, 2), TWO_RUNS);
    const lower = resolveDoorWall(door(['bars', 'mid'], 2, 4), TWO_RUNS);
    expect(upper!.start).toEqual({ x: 0, y: 2 });
    expect(upper!.end).toEqual({ x: 4, y: 2 });
    expect(lower!.start).toEqual({ x: 0, y: 4 });
    expect(lower!.end).toEqual({ x: 4, y: 4 });
  });

  it('gives the same wall whichever way round the two rooms are listed', () => {
    const ab = resolveDoorWall(door(['bridge', 'mess'], 4, 1), TWO_RECTS);
    const ba = resolveDoorWall(door(['mess', 'bridge'], 4, 1), TWO_RECTS);
    expect(ab).toEqual(ba);
  });
});

describe('resolveDoorWall: exterior doors', () => {
  it('resolves to the whole merged side of a rect room, not a unit edge', () => {
    const top = resolveDoorWall(door(['solo'], 3, 0), SOLO);
    expect(top!.start).toEqual({ x: 0, y: 0 });
    expect(top!.end).toEqual({ x: 6, y: 0 });
    expect(top!.length).toBeCloseTo(6, 9);
    const right = resolveDoorWall(door(['solo'], 6, 2), SOLO);
    expect(right!.start).toEqual({ x: 6, y: 0 });
    expect(right!.end).toEqual({ x: 6, y: 4 });
  });

  it('merges collinear polygon edges into one run', () => {
    const wall = resolveDoorWall(door(['split'], 1, 0), SPLIT_SIDE);
    expect(wall!.start).toEqual({ x: 0, y: 0 });
    expect(wall!.end).toEqual({ x: 4, y: 0 });
    expect(wall!.length).toBeCloseTo(4, 9);
  });

  it('resolves a door on a diagonal polygon edge to that edge', () => {
    const wall = resolveDoorWall(door(['tri'], 2, 2), TRIANGLE);
    expect(wall!.start).toEqual({ x: 0, y: 0 });
    expect(wall!.end).toEqual({ x: 4, y: 4 });
    expect(wall!.length).toBeCloseTo(Math.hypot(4, 4), 9);
    expect(wall!.dir.x).toBeCloseTo(Math.SQRT1_2, 9);
    expect(wall!.dir.y).toBeCloseTo(Math.SQRT1_2, 9);
  });
});

describe('resolveDoorWall: null cases', () => {
  it('is null when the door centre is on no run', () => {
    expect(resolveDoorWall(door(['bridge', 'mess'], 2, 2), TWO_RECTS)).toBeNull();
    expect(resolveDoorWall(door(['bridge', 'mess'], 4.001, 2), TWO_RECTS)).toBeNull();
  });

  it('is null for an unknown room id, an empty rooms list and rooms that share nothing', () => {
    expect(resolveDoorWall(door(['bridge', 'ghost'], 4, 2), TWO_RECTS)).toBeNull();
    expect(resolveDoorWall(door(['ghost'], 4, 2), TWO_RECTS)).toBeNull();
    expect(resolveDoorWall(door([], 4, 2), TWO_RECTS)).toBeNull();
    const far: GridRoom[] = [
      { id: 'a', name: 'A', rects: [{ x: 0, y: 0, w: 2, h: 2 }] },
      { id: 'b', name: 'B', rects: [{ x: 10, y: 10, w: 2, h: 2 }] },
    ];
    expect(resolveDoorWall(door(['a', 'b'], 1, 1), far)).toBeNull();
  });

  it('is null when the door is wider than its run', () => {
    expect(resolveDoorWall(door(['bridge', 'mess'], 4, 2, 5), TWO_RECTS)).toBeNull();
    expect(resolveDoorWall(door(['bridge', 'mess'], 4, 2, 4), TWO_RECTS)).not.toBeNull();
  });

  it('never throws on malformed input', () => {
    expect(() => resolveDoorWall(undefined as unknown as DoorIn, TWO_RECTS)).not.toThrow();
    expect(resolveDoorWall(door(['bridge', 'mess'], Number.NaN, 2), TWO_RECTS)).toBeNull();
    expect(resolveDoorWall(door(['bridge', 'mess'], 4, 2), undefined as unknown as GridRoom[])).toBeNull();
  });
});

describe('clampAlongWall', () => {
  const wallOf = (rooms: GridRoom[], d: DoorIn) => resolveDoorWall(d, rooms)!;

  it('snaps to the 0.5 step along the wall (UI-3)', () => {
    const wall = wallOf(TWO_RECTS, door(['bridge', 'mess'], 4, 2));
    expect(clampAlongWall(wall, { x: 4, y: 1.2 }, 1)).toEqual({ x: 4, y: 1, t: 1 });
    expect(clampAlongWall(wall, { x: 4, y: 1.3 }, 1)).toEqual({ x: 4, y: 1.5, t: 1.5 });
    expect(clampAlongWall(wall, { x: 4, y: 2.74 }, 1)).toEqual({ x: 4, y: 2.5, t: 2.5 });
  });

  it('never changes the wall-normal coordinate, even for a pointer 3 cells off the wall', () => {
    const wall = wallOf(TWO_RECTS, door(['bridge', 'mess'], 4, 2));
    const out = clampAlongWall(wall, { x: 7, y: 2.3 }, 1);
    expect(out).toEqual({ x: 4, y: 2.5, t: 2.5 });
    const left = clampAlongWall(wall, { x: -9, y: 1 }, 1);
    expect(left!.x).toBe(4);
  });

  it('clamps a drag far past either end to the end stop (half the width in)', () => {
    const wall = wallOf(TWO_RECTS, door(['bridge', 'mess'], 4, 2));
    expect(clampAlongWall(wall, { x: 4, y: -50 }, 1)).toEqual({ x: 4, y: 0.5, t: 0.5 });
    expect(clampAlongWall(wall, { x: 4, y: 90 }, 1)).toEqual({ x: 4, y: 3.5, t: 3.5 });
    expect(clampAlongWall(wall, { x: 4, y: -50 }, 2)).toEqual({ x: 4, y: 1, t: 1 });
    expect(clampAlongWall(wall, { x: 4, y: 90 }, 2)).toEqual({ x: 4, y: 3, t: 3 });
  });

  it('lets the end clamp win over the snap for an odd width (a quarter value)', () => {
    const wall = wallOf(TWO_RECTS, door(['bridge', 'mess'], 4, 2));
    expect(clampAlongWall(wall, { x: 4, y: -50 }, 1.5)).toEqual({ x: 4, y: 0.75, t: 0.75 });
  });

  it('slides along a horizontal wall by its own direction', () => {
    const wall = wallOf(TWO_RUNS, door(['bars', 'mid'], 2, 2));
    expect(clampAlongWall(wall, { x: 2.3, y: 2 }, 1)).toEqual({ x: 2.5, y: 2, t: 2.5 });
  });

  it('keeps a door on run A even when the pointer is nearer run B', () => {
    const wall = wallOf(TWO_RUNS, door(['bars', 'mid'], 2, 2));
    const out = clampAlongWall(wall, { x: 2.3, y: 3.9 }, 1);
    expect(out).toEqual({ x: 2.5, y: 2, t: 2.5 });
  });

  it('slides along a diagonal wall on its own direction and stays on the line', () => {
    const wall = wallOf(TRIANGLE, door(['tri'], 2, 2));
    const out = clampAlongWall(wall, { x: 3, y: 1 }, 1);
    expect(out).not.toBeNull();
    // t = (3 + 1) * sqrt(1/2) = 2.828 -> snapped to 3
    expect(out!.t).toBe(3);
    expect(out!.x).toBeCloseTo(3 * Math.SQRT1_2, 4);
    expect(out!.y).toBeCloseTo(3 * Math.SQRT1_2, 4);
    expect(Math.abs(out!.x - out!.y)).toBeLessThan(1e-3);
  });

  it('rounds the result to 4 decimals', () => {
    const wall = wallOf(TRIANGLE, door(['tri'], 2, 2));
    const out = clampAlongWall(wall, { x: 3, y: 1 }, 1)!;
    expect(out.x).toBe(Math.round(out.x * 10000) / 10000);
    expect(out.y).toBe(Math.round(out.y * 10000) / 10000);
  });

  it('keeps an exterior door on its merged side and never turns the corner', () => {
    const wall = wallOf(SOLO, door(['solo'], 3, 0));
    expect(clampAlongWall(wall, { x: 10, y: 0 }, 1)).toEqual({ x: 5.5, y: 0, t: 5.5 });
    expect(clampAlongWall(wall, { x: 10, y: 3 }, 1)).toEqual({ x: 5.5, y: 0, t: 5.5 });
  });

  it('is null when the width exceeds the wall, for a bad width and for non-finite input', () => {
    const wall = wallOf(TWO_RECTS, door(['bridge', 'mess'], 4, 2));
    expect(clampAlongWall(wall, { x: 4, y: 2 }, 5)).toBeNull();
    expect(clampAlongWall(wall, { x: 4, y: 2 }, 0)).toBeNull();
    expect(clampAlongWall(wall, { x: 4, y: 2 }, Number.NaN)).toBeNull();
    expect(clampAlongWall(wall, { x: Number.NaN, y: 2 }, 1)).toBeNull();
    expect(clampAlongWall(wall, { x: 4, y: Number.POSITIVE_INFINITY }, 1)).toBeNull();
    expect(clampAlongWall(wall, { x: 4, y: 2 }, 1, 0)).toBeNull();
    expect(() => clampAlongWall(undefined as never, { x: 1, y: 1 }, 1)).not.toThrow();
  });
});
