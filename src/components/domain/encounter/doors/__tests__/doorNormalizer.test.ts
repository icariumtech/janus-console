/**
 * Tests for doorNormalizer (Phase 21 plan 21-02, reduced to fixed-position doors in Phase 37 plan 08).
 *
 * Fixtures: small synthetic GridRoom[] arrays. We exercise rect-only rooms,
 * polygon rooms, and irregular pairs. The normalizer is a pure module so
 * tests are fixture-driven with no React or DOM.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AuthoredDoor,
  DoorNormalizationError,
  GridRoom,
} from '../../../../../types/encounterMap';
import { normalizeDoor, normalizeDoors, normalizeDoorsLenient } from '../doorNormalizer';

// -----------------------------------------------------------------------------
// Fixtures
// -----------------------------------------------------------------------------

/** Two adjacent square rooms touching on a vertical edge at x=4.
 *  bridge: (0,0)-(4,4), mess: (4,0)-(8,4). Shared edge: vertical segment
 *  from (4,0) to (4,4), length 4. */
const fixtureTwoRectRooms: GridRoom[] = [
  { id: 'bridge', name: 'Bridge', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'mess', name: 'Mess', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
];

/** Three rooms in a row: a-b-c. b shares 4-cell edge with a (at x=4) and
 *  4-cell edge with c (at x=8). */
const fixtureThreeRectRooms: GridRoom[] = [
  { id: 'a', name: 'A', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'b', name: 'B', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
  { id: 'c', name: 'C', rects: [{ x: 8, y: 0, w: 4, h: 4 }] },
];

/** Two rooms with no shared boundary (corner-of-map case). */
const fixtureDisjointRooms: GridRoom[] = [
  { id: 'alpha', name: 'Alpha', rects: [{ x: 0, y: 0, w: 2, h: 2 }] },
  { id: 'beta', name: 'Beta', rects: [{ x: 10, y: 10, w: 2, h: 2 }] },
];

/** Two polygon rooms sharing a diagonal edge from (0,0) to (4,4).
 *
 *  poly_a vertices:  (0,0)-(4,4)-(0,4)  (triangle, shared edge is the (0,0)-(4,4) hypotenuse)
 *  poly_b vertices:  (0,0)-(4,0)-(4,4)  (triangle, shared edge is the (0,0)-(4,4) hypotenuse)
 *
 *  Together they form a 4×4 square split along the NW-SE diagonal.
 */
const fixturePolygonDiagonal: GridRoom[] = [
  {
    id: 'poly_a',
    name: 'Poly A',
    rects: [],
    polygon: [
      [0, 0],
      [4, 4],
      [0, 4],
    ],
  },
  {
    id: 'poly_b',
    name: 'Poly B',
    rects: [],
    polygon: [
      [0, 0],
      [4, 0],
      [4, 4],
    ],
  },
];

/** Standard helper: a fixed-position door with an explicit id (ids default to a counter). */
let nextId = 0;
function door(p: Partial<AuthoredDoor> & {
  rooms: AuthoredDoor['rooms'];
  position: { x: number; y: number; angle: number };
}): AuthoredDoor {
  nextId += 1;
  return {
    id: `door_${nextId}`,
    type: 'standard',
    status: 'CLOSED',
    ...p,
  };
}

/** A door shape the types no longer allow (relational or id-less), for the rejection tests. */
function legacy(p: Record<string, unknown>): AuthoredDoor {
  return p as unknown as AuthoredDoor;
}

// -----------------------------------------------------------------------------
// Position-door happy paths
// -----------------------------------------------------------------------------

describe('normalizeDoor — position happy paths', () => {
  it('position on the shared edge → the same x, y, angle, width, rooms, type, status; id is the authored id', () => {
    const authored = door({
      id: 'mess_hatch',
      rooms: ['bridge', 'mess'],
      position: { x: 4, y: 2, angle: 90 },
    });
    const result = normalizeDoor(authored, fixtureTwoRectRooms, 0);
    expect(result).toEqual({
      id: 'mess_hatch',
      x: 4,
      y: 2,
      angle: 90,
      width: 1,
      roomA: 'bridge',
      roomB: 'mess',
      type: 'standard',
      status: 'CLOSED',
    });
  });

  it('explicit angle different from edge normal → preserved (override semantics)', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 45 } });
    expect(normalizeDoor(authored, fixtureTwoRectRooms, 0).angle).toBe(45);
  });

  it('exterior door on roomA boundary → roomB is null', () => {
    const authored = door({ rooms: ['bridge'], position: { x: 0, y: 2, angle: 0 } });
    const result = normalizeDoor(authored, fixtureTwoRectRooms, 0);
    expect(result.roomB).toBeNull();
    expect(result.x).toBe(0);
    expect(result.y).toBe(2);
  });

  it('diagonal polygon edge between two polygon rooms accepts a door at the midpoint', () => {
    const authored = door({ rooms: ['poly_a', 'poly_b'], position: { x: 2, y: 2, angle: 135 } });
    const result = normalizeDoor(authored, fixturePolygonDiagonal, 0);
    expect(result.x).toBeCloseTo(2, 5);
    expect(result.y).toBeCloseTo(2, 5);
    expect(result.angle).toBe(135);
  });

  it('width=2 on a 4-cell edge fits', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 }, width: 2 });
    expect(normalizeDoor(authored, fixtureTwoRectRooms, 0).width).toBe(2);
  });

  it('default width is 1 when omitted', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } });
    expect(normalizeDoor(authored, fixtureTwoRectRooms, 0).width).toBe(1);
  });

  it('preserves type and status from the authored entry', () => {
    const authored = door({
      rooms: ['bridge', 'mess'],
      position: { x: 4, y: 2, angle: 90 },
      type: 'airlock',
      status: 'SEALED',
    });
    const result = normalizeDoor(authored, fixtureTwoRectRooms, 0);
    expect(result.type).toBe('airlock');
    expect(result.status).toBe('SEALED');
  });
});

// -----------------------------------------------------------------------------
// Fixed positions and required ids (D-03, D-08)
// -----------------------------------------------------------------------------

describe('normalizeDoor — along and id rejection', () => {
  it('a door with an along key throws, naming the door and saying relational placement is gone', () => {
    const authored = legacy({ id: 'old_door', rooms: ['bridge', 'mess'], along: 0.5, type: 'standard', status: 'CLOSED' });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(DoorNormalizationError);
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/old_door/);
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/relational placement is no longer supported/);
  });

  it('an along door that also has a position still throws', () => {
    const authored = legacy({
      id: 'both', rooms: ['bridge', 'mess'], along: 0.5, position: { x: 4, y: 2, angle: 90 },
      type: 'standard', status: 'CLOSED',
    });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/relational placement is no longer supported/);
  });

  it.each([
    ['absent', undefined],
    ['empty', ''],
    ['blank', '   '],
    ['numeric', 7],
    ['null', null],
  ])('a door whose id is %s throws, naming the door by its rooms', (_name, id) => {
    const authored = legacy({
      id, rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 }, type: 'standard', status: 'CLOSED',
    });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 3)).toThrow(DoorNormalizationError);
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 3)).toThrow(/\[bridge, mess\]/);
  });

  it('an id-less door with no rooms is named by its index', () => {
    const authored = legacy({ position: { x: 4, y: 2, angle: 90 }, type: 'standard', status: 'CLOSED' });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 5)).toThrow(/#5/);
  });

  it('the explicit id is preserved verbatim, never trimmed or rewritten', () => {
    const authored = door({ id: ' Door_A ', rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } });
    expect(normalizeDoor(authored, fixtureTwoRectRooms, 9).id).toBe(' Door_A ');
  });

  it('the normalizer source no longer derives ids or resolves along doors', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/domain/encounter/doors/doorNormalizer.ts'), 'utf8');
    expect(source).not.toMatch(/deriveId/);
    expect(source).not.toMatch(/resolveBRel/);
    expect(source).not.toMatch(/validateAlongFits/);
  });
});

// -----------------------------------------------------------------------------
// Validation failures
// -----------------------------------------------------------------------------

describe('normalizeDoor — validation failures', () => {
  it('throws on unknown roomA', () => {
    const authored = door({ rooms: ['nope', 'mess'], position: { x: 4, y: 2, angle: 90 } });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(DoorNormalizationError);
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/unknown room 'nope'/);
  });

  it('throws on unknown roomB', () => {
    const authored = door({ rooms: ['bridge', 'nope'], position: { x: 4, y: 2, angle: 90 } });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/unknown room 'nope'/);
  });

  it('throws when rooms have no shared edge', () => {
    const authored = door({ rooms: ['alpha', 'beta'], position: { x: 1, y: 1, angle: 0 } });
    expect(() => normalizeDoor(authored, fixtureDisjointRooms, 0)).toThrow(/share no boundary/);
  });

  it('throws on width = 0', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 }, width: 0 });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/width 0 must be > 0/);
  });

  it('throws on negative width', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 }, width: -1 });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/must be > 0/);
  });

  it('throws when width exceeds edge length', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 }, width: 99 });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/exceeds shared edge length/);
  });

  it('throws when the position is not on the shared edge', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 7, y: 7, angle: 0 } });
    expect(() => normalizeDoor(authored, fixtureTwoRectRooms, 0)).toThrow(/does not lie on shared edge/);
  });

  it('error includes both room ids in message', () => {
    const authored = door({ rooms: ['bridge', 'mess'], position: { x: 7, y: 7, angle: 0 } });
    try {
      normalizeDoor(authored, fixtureTwoRectRooms, 0);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(DoorNormalizationError);
      const err = e as DoorNormalizationError;
      expect(err.message).toMatch(/'bridge'/);
      expect(err.message).toMatch(/'mess'/);
    }
  });

  it('error attaches authored input', () => {
    const authored = door({ rooms: ['nope', 'mess'], position: { x: 4, y: 2, angle: 90 } });
    try {
      normalizeDoor(authored, fixtureTwoRectRooms, 0);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(DoorNormalizationError);
      expect((e as DoorNormalizationError).authored).toBe(authored);
    }
  });
});

// -----------------------------------------------------------------------------
// Overlap detection (strict: normalizeDoors throws)
// -----------------------------------------------------------------------------

describe('normalizeDoors — overlap detection', () => {
  it('two doors at the same spot on a 4-cell edge → throws', () => {
    const authored: AuthoredDoor[] = [
      door({ id: 'a1', rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } }),
      door({ id: 'a2', rooms: ['bridge', 'mess'], position: { x: 4, y: 2.5, angle: 90 } }),
    ];
    expect(() => normalizeDoors(authored, fixtureTwoRectRooms)).toThrow(/doors 'a1' and 'a2' overlap on shared edge/);
  });

  it('the thrown error attaches the later door of the overlapping pair', () => {
    const authored: AuthoredDoor[] = [
      door({ id: 'a1', rooms: ['bridge', 'mess'], position: { x: 4, y: 1, angle: 90 } }),
      door({ id: 'a2', rooms: ['bridge', 'mess'], position: { x: 4, y: 1.5, angle: 90 } }),
    ];
    try {
      normalizeDoors(authored, fixtureTwoRectRooms);
      expect.fail('should have thrown');
    } catch (e) {
      expect((e as DoorNormalizationError).authored).toBe(authored[1]);
    }
  });

  it('two doors at y=1 and y=3, width 1 each, on a 4-cell edge → no overlap', () => {
    const authored: AuthoredDoor[] = [
      door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 1, angle: 90 } }),
      door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 3, angle: 90 } }),
    ];
    expect(normalizeDoors(authored, fixtureTwoRectRooms)).toHaveLength(2);
  });

  it('two doors on different shared-edge pairs → never overlap', () => {
    const authored: AuthoredDoor[] = [
      door({ rooms: ['a', 'b'], position: { x: 4, y: 2, angle: 90 } }),
      door({ rooms: ['b', 'c'], position: { x: 8, y: 2, angle: 90 } }),
    ];
    expect(normalizeDoors(authored, fixtureThreeRectRooms)).toHaveLength(2);
  });

  it('overlap key uses the sorted room pair (rooms order swap → still detects)', () => {
    const authored: AuthoredDoor[] = [
      door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } }),
      door({ rooms: ['mess', 'bridge'], position: { x: 4, y: 2, angle: 90 } }),
    ];
    expect(() => normalizeDoors(authored, fixtureTwoRectRooms)).toThrow(/overlap on shared edge/);
  });

  it('exterior doors on the same room can also overlap', () => {
    const authored: AuthoredDoor[] = [
      door({ rooms: ['bridge'], position: { x: 0, y: 2, angle: 0 }, width: 2 }),
      door({ rooms: ['bridge'], position: { x: 0, y: 2.5, angle: 0 }, width: 2 }),
    ];
    expect(() => normalizeDoors(authored, fixtureTwoRectRooms)).toThrow(/overlap on shared edge/);
  });
});

// -----------------------------------------------------------------------------
// Lenient normalization (D-11): the renderer and the editor warnings share this one rule
// -----------------------------------------------------------------------------

describe('normalizeDoorsLenient', () => {
  it('a clean set returns every door and an empty dropped list', () => {
    const authored: AuthoredDoor[] = [
      door({ id: 'one', rooms: ['bridge', 'mess'], position: { x: 4, y: 1, angle: 90 } }),
      door({ id: 'two', rooms: ['bridge', 'mess'], position: { x: 4, y: 3, angle: 90 } }),
    ];
    const result = normalizeDoorsLenient(authored, fixtureTwoRectRooms);
    expect(result.doors.map((d) => d.id)).toEqual(['one', 'two']);
    expect(result.dropped).toEqual([]);
  });

  it('empty input → no doors, nothing dropped', () => {
    expect(normalizeDoorsLenient([], fixtureTwoRectRooms)).toEqual({ doors: [], dropped: [] });
  });

  it('of two overlapping doors the LATER one in list order is dropped, naming both labels', () => {
    const authored: AuthoredDoor[] = [
      door({ id: 'first', rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } }),
      door({ id: 'second', rooms: ['bridge', 'mess'], position: { x: 4, y: 2.5, angle: 90 } }),
    ];
    const result = normalizeDoorsLenient(authored, fixtureTwoRectRooms);
    expect(result.doors.map((d) => d.id)).toEqual(['first']);
    expect(result.dropped).toHaveLength(1);
    expect(result.dropped[0]).toMatchObject({ index: 1, label: 'second', reason: 'overlap' });
    expect(result.dropped[0].message).toContain('second');
    expect(result.dropped[0].message).toContain('first');
  });

  it('reversing the list order drops the other door', () => {
    const authored: AuthoredDoor[] = [
      door({ id: 'second', rooms: ['bridge', 'mess'], position: { x: 4, y: 2.5, angle: 90 } }),
      door({ id: 'first', rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } }),
    ];
    const result = normalizeDoorsLenient(authored, fixtureTwoRectRooms);
    expect(result.doors.map((d) => d.id)).toEqual(['second']);
    expect(result.dropped.map((d) => d.label)).toEqual(['first']);
  });

  it('a chain A-B-C where B overlaps A and C but A and C do not drops only B', () => {
    // width 1: A at y=1, B at y=1.8, C at y=2.6. A-B gap 0.8 < 1 overlap; B-C gap 0.8 overlap; A-C gap 1.6 clear.
    const authored: AuthoredDoor[] = [
      door({ id: 'A', rooms: ['bridge', 'mess'], position: { x: 4, y: 1, angle: 90 } }),
      door({ id: 'B', rooms: ['bridge', 'mess'], position: { x: 4, y: 1.8, angle: 90 } }),
      door({ id: 'C', rooms: ['bridge', 'mess'], position: { x: 4, y: 2.6, angle: 90 } }),
    ];
    const result = normalizeDoorsLenient(authored, fixtureTwoRectRooms);
    expect(result.doors.map((d) => d.id)).toEqual(['A', 'C']);
    expect(result.dropped.map((d) => [d.label, d.reason])).toEqual([['B', 'overlap']]);
  });

  it('a door off its wall is dropped with reason geometry and every other door is kept in list order', () => {
    const authored: AuthoredDoor[] = [
      door({ id: 'good_1', rooms: ['bridge', 'mess'], position: { x: 4, y: 1, angle: 90 } }),
      door({ id: 'off_wall', rooms: ['bridge', 'mess'], position: { x: 7, y: 7, angle: 0 } }),
      door({ id: 'good_2', rooms: ['bridge', 'mess'], position: { x: 4, y: 3, angle: 90 } }),
    ];
    const result = normalizeDoorsLenient(authored, fixtureTwoRectRooms);
    expect(result.doors.map((d) => d.id)).toEqual(['good_1', 'good_2']);
    expect(result.dropped).toHaveLength(1);
    expect(result.dropped[0]).toMatchObject({ index: 1, label: 'off_wall', reason: 'geometry' });
    expect(result.dropped[0].message).toMatch(/does not lie on shared edge/);
  });

  it('never throws on an along door or an id-less door; both are dropped with reason geometry', () => {
    const authored: AuthoredDoor[] = [
      legacy({ id: 'old', rooms: ['bridge', 'mess'], along: 0.5, type: 'standard', status: 'CLOSED' }),
      legacy({ rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 }, type: 'standard', status: 'CLOSED' }),
      door({ id: 'fine', rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } }),
    ];
    const result = normalizeDoorsLenient(authored, fixtureTwoRectRooms);
    expect(result.doors.map((d) => d.id)).toEqual(['fine']);
    expect(result.dropped.map((d) => [d.index, d.label, d.reason])).toEqual([
      [0, 'old', 'geometry'],
      [1, '[bridge, mess]', 'geometry'],
    ]);
  });

  it('dropped list is sorted by original index', () => {
    const authored: AuthoredDoor[] = [
      door({ id: 'p', rooms: ['bridge', 'mess'], position: { x: 4, y: 2, angle: 90 } }),
      door({ id: 'q', rooms: ['bridge', 'mess'], position: { x: 4, y: 2.2, angle: 90 } }),
      door({ id: 'r', rooms: ['bridge', 'mess'], position: { x: 9, y: 9, angle: 0 } }),
    ];
    const result = normalizeDoorsLenient(authored, fixtureTwoRectRooms);
    expect(result.dropped.map((d) => d.index)).toEqual([1, 2]);
  });
});

// -----------------------------------------------------------------------------
// Mixed scenarios
// -----------------------------------------------------------------------------

describe('normalizeDoors — mixed scenarios', () => {
  it('processes interior and exterior doors across room pairs', () => {
    const authored: AuthoredDoor[] = [
      door({ rooms: ['a', 'b'], position: { x: 4, y: 2, angle: 90 } }),
      door({ rooms: ['b', 'c'], position: { x: 8, y: 2, angle: 90 } }),
      door({ rooms: ['c'], position: { x: 12, y: 2, angle: 90 } }),
    ];
    const doors = normalizeDoors(authored, fixtureThreeRectRooms);
    expect(doors).toHaveLength(3);
    expect(doors[0].roomA).toBe('a');
    expect(doors[0].roomB).toBe('b');
    expect(doors[1].roomA).toBe('b');
    expect(doors[1].roomB).toBe('c');
    expect(doors[2].roomB).toBeNull();
  });

  it('first failing entry reports itself via attached authored input', () => {
    const bad = door({ rooms: ['nope', 'mess'], position: { x: 4, y: 2, angle: 90 } });
    const authored: AuthoredDoor[] = [
      door({ rooms: ['bridge', 'mess'], position: { x: 4, y: 1, angle: 90 } }),
      bad,
    ];
    try {
      normalizeDoors(authored, fixtureTwoRectRooms);
      expect.fail('should have thrown');
    } catch (e) {
      expect((e as DoorNormalizationError).authored).toBe(bad);
    }
  });

  it('empty input → empty output', () => {
    expect(normalizeDoors([], fixtureTwoRectRooms)).toEqual([]);
  });
});
