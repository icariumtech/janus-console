/**
 * roomPick: ground-plane room picking (Phase 39 plan 17, U-01, U-03, D-06, D-12, T-39-46).
 * Real three.js cameras (orthographic top-down and perspective orbit); no mocks.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { GridRoom } from '@/types/encounterMap';
import { ROOM_T, gridToWorld } from '../../scene/contract';
import { groundPointAt, roomAnchors, roomAtGrid } from '../roomPick';
import { projectToScreen } from '../ScenePicker';

const SIZE = { width: 800, height: 600 };

/** Orthographic camera straight above the origin, screen up = world -Z, extents +-10 by +-7.5. */
function orthoDown(): THREE.OrthographicCamera {
  const cam = new THREE.OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 100);
  cam.up.set(0, 0, -1);
  cam.position.set(0, 20, 0);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

function persp(position: [number, number, number], target: [number, number, number]): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(50, SIZE.width / SIZE.height, 0.1, 100);
  cam.position.set(...position);
  cam.lookAt(...target);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

describe('groundPointAt: orthographic top-down', () => {
  it('maps the screen centre to the ground point under the camera', () => {
    const p = groundPointAt({ x: 400, y: 300 }, orthoDown(), SIZE, null, ROOM_T)!;
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(0, 6);
  });

  it('maps 100 px right and 50 px down to the offset the camera extents imply', () => {
    const p = groundPointAt({ x: 500, y: 350 }, orthoDown(), SIZE, null, ROOM_T)!;
    expect(p.x).toBeCloseTo(2.5, 6);
    expect(p.z).toBeCloseTo(1.25, 6);
  });

  it('does not depend on the plane height for a straight-down camera', () => {
    const cam = orthoDown();
    const a = groundPointAt({ x: 123, y: 456 }, cam, SIZE, null, 0)!;
    const b = groundPointAt({ x: 123, y: 456 }, cam, SIZE, null, ROOM_T)!;
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.z).toBeCloseTo(b.z, 6);
  });
});

describe('groundPointAt: perspective orbit', () => {
  it('maps the centre pixel to the look-at point on the slab plane and a pixel to the right to a positive x', () => {
    const cam = persp([0, 12, 12], [0, ROOM_T, 0]);
    const c = groundPointAt({ x: 400, y: 300 }, cam, SIZE, null, ROOM_T)!;
    expect(c.x).toBeCloseTo(0, 6);
    expect(c.z).toBeCloseTo(0, 6);
    const r = groundPointAt({ x: 500, y: 300 }, cam, SIZE, null, ROOM_T)!;
    expect(r.x).toBeGreaterThan(0);
  });

  it('gives null above the horizon, for a zero-sized canvas, NaN input and a camera looking along the plane', () => {
    const flat = persp([0, 2, 12], [0, ROOM_T, 0]);
    expect(groundPointAt({ x: 400, y: 0 }, flat, SIZE, null, ROOM_T)).toBeNull();
    expect(groundPointAt({ x: 400, y: 300 }, flat, { width: 0, height: 0 }, null, ROOM_T)).toBeNull();
    expect(groundPointAt({ x: Number.NaN, y: 300 }, flat, SIZE, null, ROOM_T)).toBeNull();
    expect(groundPointAt({ x: 400, y: 300 }, flat, SIZE, null, Number.NaN)).toBeNull();
    const along = persp([0, 5, 10], [0, 5, 0]);
    expect(groundPointAt({ x: 400, y: 300 }, along, SIZE, null, ROOM_T)).toBeNull();
  });
});

describe('groundPointAt: yawed ship root', () => {
  it('returns root space, so the yaw group rotation is honoured', () => {
    const cam = orthoDown();
    const root = new THREE.Group();
    root.rotation.y = Math.PI / 2;
    root.updateMatrixWorld(true);
    const tap = { x: 500, y: 350 };
    const local = groundPointAt(tap, cam, SIZE, root, ROOM_T)!;
    const world = root.localToWorld(new THREE.Vector3(local.x, ROOM_T, local.z));
    expect(world.x).toBeCloseTo(2.5, 6);
    expect(world.z).toBeCloseTo(1.25, 6);
    expect(world.y).toBeCloseTo(ROOM_T, 6);
  });

  it('finds the same room as the unrotated ship for the correspondingly rotated tap', () => {
    const cam = orthoDown();
    const rooms: GridRoom[] = [{ id: 'r', name: 'R', rects: [rect(2, 1, 1, 1)] }];
    const centre = { cx: 0, cy: 0 };
    const rootOf = (yaw: number) => {
      const g = new THREE.Group();
      g.rotation.y = yaw;
      g.updateMatrixWorld(true);
      return g;
    };
    const resolve = (yaw: number) => {
      const root = rootOf(yaw);
      // The slab-top centre of the room, in ship-root space, seen by the camera through the yawed root.
      const world = root.localToWorld(new THREE.Vector3(2.5, ROOM_T, 1.5));
      const screen = projectToScreen(world, cam, SIZE)!;
      const g = groundPointAt(screen, cam, SIZE, root, ROOM_T)!;
      return roomAtGrid(rooms, g.x + centre.cx, g.z + centre.cy);
    };
    expect(resolve(0)).toBe('r');
    expect(resolve(Math.PI / 2)).toBe('r');
  });
});

describe('roomAtGrid: shapes', () => {
  it('holds a point in either rect of a two-rect room and misses the gap', () => {
    const rooms: GridRoom[] = [{ id: 'two', name: 'Two', rects: [rect(0, 0, 2, 2), rect(4, 0, 2, 2)] }];
    expect(roomAtGrid(rooms, 1, 1)).toBe('two');
    expect(roomAtGrid(rooms, 5, 1)).toBe('two');
    expect(roomAtGrid(rooms, 3, 1)).toBeNull();
  });

  it('holds a point inside a circle (radius inclusive) and misses outside', () => {
    const rooms: GridRoom[] = [{ id: 'c', name: 'C', circle: { cx: 5, cy: 5, r: 2 } }];
    expect(roomAtGrid(rooms, 5, 5)).toBe('c');
    expect(roomAtGrid(rooms, 7, 5)).toBe('c');
    expect(roomAtGrid(rooms, 7.1, 5)).toBeNull();
    expect(roomAtGrid(rooms, 6.5, 6.5)).toBeNull();
  });

  it('misses the notch of a concave L polygon', () => {
    const l: [number, number][] = [
      [0, 0],
      [4, 0],
      [4, 2],
      [2, 2],
      [2, 4],
      [0, 4],
    ];
    const rooms: GridRoom[] = [{ id: 'l', name: 'L', polygon: l }];
    expect(roomAtGrid(rooms, 1, 1)).toBe('l');
    expect(roomAtGrid(rooms, 1, 3)).toBe('l');
    expect(roomAtGrid(rooms, 3, 1)).toBe('l');
    expect(roomAtGrid(rooms, 3, 3)).toBeNull();
  });

  it('misses a hole punched in a polygon room', () => {
    const rooms: GridRoom[] = [
      {
        id: 'ring',
        name: 'Ring',
        polygon: [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
        holes: [
          [
            [4, 4],
            [6, 4],
            [6, 6],
            [4, 6],
          ],
        ],
      },
    ];
    expect(roomAtGrid(rooms, 2, 2)).toBe('ring');
    expect(roomAtGrid(rooms, 5, 5)).toBeNull();
  });

  it('gives null for a point outside every room and for an empty list', () => {
    const rooms: GridRoom[] = [{ id: 'a', name: 'A', rects: [rect(0, 0, 2, 2)] }];
    expect(roomAtGrid(rooms, 50, 50)).toBeNull();
    expect(roomAtGrid([], 1, 1)).toBeNull();
  });
});

describe('roomAtGrid: overlap and corridors', () => {
  it('lets the room with the smaller floor area win where two hold the point', () => {
    const rooms: GridRoom[] = [
      { id: 'big', name: 'Big', rects: [rect(0, 0, 10, 10)] },
      { id: 'small', name: 'Small', rects: [rect(4, 4, 2, 2)] },
    ];
    expect(roomAtGrid(rooms, 5, 5)).toBe('small');
    expect(roomAtGrid(rooms, 1, 1)).toBe('big');
    // Order does not matter: the smaller area wins either way round.
    expect(roomAtGrid([...rooms].reverse(), 5, 5)).toBe('small');
  });

  it('gives an equal area to the earlier room', () => {
    const rooms: GridRoom[] = [
      { id: 'first', name: 'First', rects: [rect(0, 0, 4, 4)] },
      { id: 'second', name: 'Second', rects: [rect(2, 2, 4, 4)] },
    ];
    expect(roomAtGrid(rooms, 3, 3)).toBe('first');
  });

  it('treats a nameless corridor as a normal candidate', () => {
    const rooms: GridRoom[] = [{ id: 'hall', name: '', rects: [rect(0, 0, 8, 1)] }];
    expect(roomAtGrid(rooms, 4, 0.5)).toBe('hall');
  });
});

describe('roomAtGrid: malformed input never throws', () => {
  it('skips bad rooms and gives null for bad query points', () => {
    const bad = [
      { id: 'nan', name: 'x', rects: [{ x: Number.NaN, y: 0, w: 2, h: 2 }] },
      { id: 'str', name: 'x', rects: [{ x: '0', y: 0, w: 2, h: 2 }] },
      { id: 'notarray', name: 'x', rects: 'nope' },
      { id: 'short', name: 'x', polygon: [[0, 0], [5, 5]] },
      undefined,
      null,
      { id: 'good', name: 'Good', rects: [rect(0, 0, 4, 4)] },
    ] as unknown as GridRoom[];
    expect(() => roomAtGrid(bad, 1, 1)).not.toThrow();
    expect(roomAtGrid(bad, 1, 1)).toBe('good');
    expect(roomAtGrid(bad, 20, 20)).toBeNull();
    expect(roomAtGrid(bad, Number.NaN, 1)).toBeNull();
    expect(roomAtGrid(bad, 1, Number.POSITIVE_INFINITY)).toBeNull();
    expect(roomAtGrid(undefined as unknown as GridRoom[], 1, 1)).toBeNull();
  });
});

describe('roomAnchors', () => {
  const rooms: GridRoom[] = [
    { id: 'a', name: 'A', rects: [rect(2, 2, 4, 4)] },
    { id: 'b', name: '', circle: { cx: 10, cy: 8, r: 2 } },
    { id: 'c', name: 'C', rects: [rect(0, 0, 2, 2)], label_offset: [3, 3] },
  ];
  const centre = { cx: 5, cy: 5 };

  it('gives one anchor per room, nameless ones included, at the label point lifted above the slab', () => {
    const out = roomAnchors(rooms, centre, () => 0);
    expect(out.map((o) => o.id)).toEqual(['a', 'b', 'c']);
    const [ax, az] = gridToWorld(4, 4, centre);
    expect(out[0].position[0]).toBeCloseTo(ax, 9);
    expect(out[0].position[1]).toBeCloseTo(ROOM_T + 0.02, 9);
    expect(out[0].position[2]).toBeCloseTo(az, 9);
    const [bx, bz] = gridToWorld(10, 8, centre);
    expect([out[1].position[0], out[1].position[2]]).toEqual([bx, bz]);
    // label_offset is not applied: the card sits on the room's label point itself.
    const [cx, cz] = gridToWorld(1, 1, centre);
    expect([out[2].position[0], out[2].position[2]]).toEqual([cx, cz]);
    expect(new Set(out.map((o) => o.id)).size).toBe(out.length);
  });

  it('honours a different floor per room', () => {
    const out = roomAnchors(rooms, centre, (id) => (id === 'b' ? 3.2 : 0));
    expect(out[0].position[1]).toBeCloseTo(ROOM_T + 0.02, 9);
    expect(out[1].position[1]).toBeCloseTo(3.2 + ROOM_T + 0.02, 9);
  });
});
