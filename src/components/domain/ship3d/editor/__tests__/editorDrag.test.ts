/**
 * editorDrag: pure verdicts and state of the 3D editor drag (Phase 42 plan 05, D-02, D-03, D-12, UI-4, A7,
 * T-42-12, T-42-19). The rotation goldens drive a real orthographic camera and a rotated ship root through
 * groundPointAt, so a caller that drops the root fails here.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { parse as parseYaml } from 'yaml';
import type { AuthoredDoor, GridRoom } from '@/types/encounterMap';
import { planDoorMove, planPoiMove } from '@/components/gm/views/deckplan/deckplanEditorActions';
import { resolveDoorWall } from '@/components/domain/encounter/doors/doorWall';
import { applyTextEdits } from '@/components/gm/views/deckplan/__tests__/applyTextEdits';
import { ROOM_T, shipRootRotationY } from '../../scene/contract';
import { groundPointAt } from '../../ui/roomPick';
import { projectToScreen } from '../../ui/ScenePicker';
import {
  createGhostHold,
  doorDragVerdict,
  editorDragKey,
  HOLD_SAFETY_MS,
  parseEditorDragKey,
  poiDropVerdict,
  SLIDE_HOME_MS,
  slideHomeProgress,
} from '../editorDrag';

const SIZE = { width: 800, height: 600 };
/** An asymmetric ship centre, so a missing unrotation changes the answer. */
const CENTRE = { cx: 5, cy: 2 };

/** Orthographic camera straight above the origin, screen up = world -Z (the roomPick.test camera). */
function orthoDown(): THREE.OrthographicCamera {
  const cam = new THREE.OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 100);
  cam.up.set(0, 0, -1);
  cam.position.set(0, 20, 0);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

/** The ship root a deck of `deg` degrees carries. */
function rootFor(deg: number): THREE.Group {
  const g = new THREE.Group();
  g.rotation.y = shipRootRotationY(deg);
  g.updateMatrixWorld(true);
  return g;
}

/** The screen point of a grid point on the slab top, seen through the rotated root. */
function screenOfGrid(gx: number, gy: number, root: THREE.Object3D, cam: THREE.Camera): { x: number; y: number } {
  const world = root.localToWorld(new THREE.Vector3(gx - CENTRE.cx, ROOM_T, gy - CENTRE.cy));
  const screen = projectToScreen(world, cam, SIZE);
  if (!screen) throw new Error('test point is off screen');
  return screen;
}

const ROOMS: GridRoom[] = [
  { id: 'r1', name: 'Room One', rects: [{ x: 3, y: 0, w: 4, h: 3 }] },
  { id: 'r2', name: 'Room Two', rects: [{ x: 8, y: 0, w: 4, h: 3 }] },
];

describe('poiDropVerdict', () => {
  it('commits a ground point whose cell centre is inside a room, with that cell and room id', () => {
    const v = poiDropVerdict({ ground: { x: 1.5, z: -0.5 }, centre: CENTRE, rooms: ROOMS });
    expect(v).toEqual({ verdict: 'commit', cell: { x: 6, y: 1 }, roomId: 'r1' });
  });

  it('uses the floor of the ground point, so a negative coordinate goes to the lower cell', () => {
    const rooms: GridRoom[] = [{ id: 'neg', name: 'N', rects: [{ x: -2, y: -2, w: 2, h: 2 }] }];
    const v = poiDropVerdict({ ground: { x: -0.5, z: -0.5 }, centre: { cx: 0, cy: 0 }, rooms });
    expect(v).toEqual({ verdict: 'commit', cell: { x: -1, y: -1 }, roomId: 'neg' });
  });

  it('refuses no-room, carrying the cell, when the cell centre is outside every room', () => {
    const v = poiDropVerdict({ ground: { x: 20, z: 20 }, centre: CENTRE, rooms: ROOMS });
    expect(v).toEqual({ verdict: 'refuse', reason: 'no-room', cell: { x: 25, y: 22 } });
  });

  it('tests the cell centre, not the pointer: a pointer inside a room whose cell centre is outside is refused', () => {
    const rooms: GridRoom[] = [{ id: 'thin', name: 'T', rects: [{ x: 0, y: 0, w: 1, h: 0.4 }] }];
    const v = poiDropVerdict({ ground: { x: 0.5, z: 0.2 }, centre: { cx: 0, cy: 0 }, rooms });
    expect(v).toMatchObject({ verdict: 'refuse', reason: 'no-room' });
  });

  it('refuses no-ground for a null or non-finite ground point and never throws', () => {
    expect(poiDropVerdict({ ground: null, centre: CENTRE, rooms: ROOMS })).toEqual({
      verdict: 'refuse',
      reason: 'no-ground',
    });
    expect(poiDropVerdict({ ground: { x: Number.NaN, z: 0 }, centre: CENTRE, rooms: ROOMS })).toMatchObject({
      verdict: 'refuse',
      reason: 'no-ground',
    });
    expect(poiDropVerdict({ ground: { x: 0, z: Number.POSITIVE_INFINITY }, centre: CENTRE, rooms: ROOMS })).toMatchObject({
      verdict: 'refuse',
      reason: 'no-ground',
    });
  });
});

describe('editorDragKey', () => {
  it('joins kind and id with a colon and the parser returns the pair', () => {
    expect(editorDragKey('poi', 'beacon')).toBe('poi:beacon');
    expect(editorDragKey('door', 'door_1')).toBe('door:door_1');
    expect(parseEditorDragKey('poi:beacon')).toEqual({ kind: 'poi', id: 'beacon' });
  });

  it('splits at the first colon only, so an id may contain colons', () => {
    const key = editorDragKey('door', 'a:b:c');
    expect(parseEditorDragKey(key)).toEqual({ kind: 'door', id: 'a:b:c' });
  });

  it('parses nothing from a key with no colon, an unknown kind or an empty id', () => {
    expect(parseEditorDragKey('poi')).toBeNull();
    expect(parseEditorDragKey('token:x')).toBeNull();
    expect(parseEditorDragKey('poi:')).toBeNull();
    expect(parseEditorDragKey('')).toBeNull();
  });
});

describe('rotation goldens: a POI drop on a rotated deck writes the cell under the pointer in deck coordinates (A7, T-42-19)', () => {
  const deckYaml = (deg: number): string => `# rotated deck
decks:
- id: d1   # deck one
  rotation: ${deg}   # rotated
  rooms:
  - id: r1
    name: Room One   # first room
    rects: [{x: 3, y: 0, w: 4, h: 3}]
    poi:
    - {id: p1, name: Beacon, type: marker, icon: marker, position: {x: 4, y: 1}}   # beacon
  - id: r2
    name: Room Two
    rects: [{x: 8, y: 0, w: 4, h: 3}]
`;
  const posOf = (text: string, roomId: string, poiId: string) =>
    (
      (parseYaml(text) as { decks: { rooms: { id: string; poi?: { id: string; position: unknown }[] }[] }[] }).decks[0].rooms
        .find((r) => r.id === roomId)
        ?.poi?.find((p) => p.id === poiId)?.position
    );

  it.each([0, 90, 270])('same-room drop at %i degrees commits the cell and writes its position', (deg) => {
    const cam = orthoDown();
    const root = rootFor(deg);
    const screen = screenOfGrid(6.5, 1.5, root, cam);
    const ground = groundPointAt(screen, cam, SIZE, root, ROOM_T);
    const verdict = poiDropVerdict({ ground, centre: CENTRE, rooms: ROOMS });
    expect(verdict).toEqual({ verdict: 'commit', cell: { x: 6, y: 1 }, roomId: 'r1' });
    if (verdict.verdict !== 'commit') return;
    const text = deckYaml(deg);
    const plan = planPoiMove(text, 'd1', 'p1', verdict.cell)!;
    expect(plan).toHaveLength(1);
    expect(posOf(applyTextEdits(text, plan), 'r1', 'p1')).toEqual({ x: 6, y: 1 });
  });

  it.each([90, 270])('cross-room drop at %i degrees lands in the room under the pointer', (deg) => {
    const cam = orthoDown();
    const root = rootFor(deg);
    const screen = screenOfGrid(9.5, 2.5, root, cam);
    const ground = groundPointAt(screen, cam, SIZE, root, ROOM_T);
    const verdict = poiDropVerdict({ ground, centre: CENTRE, rooms: ROOMS });
    expect(verdict).toEqual({ verdict: 'commit', cell: { x: 9, y: 2 }, roomId: 'r2' });
    if (verdict.verdict !== 'commit') return;
    const text = deckYaml(deg);
    const plan = planPoiMove(text, 'd1', 'p1', verdict.cell)!;
    expect(plan).toHaveLength(2);
    const out = applyTextEdits(text, plan);
    expect(posOf(out, 'r1', 'p1')).toBeUndefined();
    expect(posOf(out, 'r2', 'p1')).toEqual({ x: 9, y: 2 });
  });

  it.each([90, 270])('negative control: dropping the root at %i degrees gives a different cell', (deg) => {
    const cam = orthoDown();
    const root = rootFor(deg);
    const screen = screenOfGrid(6.5, 1.5, root, cam);
    const wrong = groundPointAt(screen, cam, SIZE, null, ROOM_T);
    const verdict = poiDropVerdict({ ground: wrong, centre: CENTRE, rooms: ROOMS });
    const cell = verdict.cell;
    expect(cell).toBeDefined();
    expect(cell).not.toEqual({ x: 6, y: 1 });
  });
});

/** Two rect rooms sharing the vertical wall x = 6 from y = 0 to y = 6 (run length 6). */
const DOOR_ROOMS: GridRoom[] = [
  { id: 'a', name: 'A', rects: [{ x: 0, y: 0, w: 6, h: 6 }] },
  { id: 'b', name: 'B', rects: [{ x: 6, y: 0, w: 6, h: 6 }] },
];
const DOOR: Pick<AuthoredDoor, 'rooms' | 'position' | 'width'> = { rooms: ['a', 'b'], position: { x: 6, y: 3, angle: 90 }, width: 1 };

describe('doorDragVerdict', () => {
  const wall = resolveDoorWall(DOOR, DOOR_ROOMS)!;

  it('resolves the test wall (the fixture is the run x = 6, length 6)', () => {
    expect(wall).not.toBeNull();
    expect(wall.length).toBeCloseTo(6, 9);
  });

  it('commits the 0.5 snap of the pointer along the wall and keeps the wall-normal coordinate', () => {
    const v = doorDragVerdict({ ground: { x: 3, z: 1.3 }, centre: CENTRE, wall, width: 1 });
    expect(v).toEqual({ verdict: 'commit', x: 6, y: 3.5, t: 3.5 });
  });

  it('puts a pointer on the other side of the wall on the same wall line', () => {
    const v = doorDragVerdict({ ground: { x: -1, z: 1.3 }, centre: CENTRE, wall, width: 1 });
    expect(v).toEqual({ verdict: 'commit', x: 6, y: 3.5, t: 3.5 });
  });

  it('clamps to the end stops with the whole door width inside the run', () => {
    const lo = doorDragVerdict({ ground: { x: 3, z: -50 }, centre: CENTRE, wall, width: 2 });
    const hi = doorDragVerdict({ ground: { x: 3, z: 50 }, centre: CENTRE, wall, width: 2 });
    expect(lo).toEqual({ verdict: 'commit', x: 6, y: 1, t: 1 });
    expect(hi).toEqual({ verdict: 'commit', x: 6, y: 5, t: 5 });
  });

  it('never leaves the wall, whatever the pointer does', () => {
    for (let gx = -30; gx <= 30; gx += 7.3) {
      for (let gz = -30; gz <= 30; gz += 3.7) {
        const v = doorDragVerdict({ ground: { x: gx, z: gz }, centre: CENTRE, wall, width: 1 });
        expect(v.verdict).toBe('commit');
        if (v.verdict !== 'commit') continue;
        expect(v.x).toBe(6);
        expect(v.y).toBeGreaterThanOrEqual(0.5);
        expect(v.y).toBeLessThanOrEqual(5.5);
        expect((v.y * 2) % 1).toBe(0);
      }
    }
  });

  it('refuses no-ground for a null or non-finite ground point', () => {
    expect(doorDragVerdict({ ground: null, centre: CENTRE, wall, width: 1 })).toEqual({
      verdict: 'refuse',
      reason: 'no-ground',
    });
    expect(doorDragVerdict({ ground: { x: Number.NaN, z: 0 }, centre: CENTRE, wall, width: 1 })).toEqual({
      verdict: 'refuse',
      reason: 'no-ground',
    });
  });

  it('refuses no-wall for a null wall and for a door wider than its run', () => {
    expect(doorDragVerdict({ ground: { x: 3, z: 1.3 }, centre: CENTRE, wall: null, width: 1 })).toEqual({
      verdict: 'refuse',
      reason: 'no-wall',
    });
    expect(doorDragVerdict({ ground: { x: 3, z: 1.3 }, centre: CENTRE, wall, width: 8 })).toEqual({
      verdict: 'refuse',
      reason: 'no-wall',
    });
  });
});

describe('rotation goldens: a door drag on a rotated deck writes deck-space numbers (A7, T-42-19, T-42-24)', () => {
  const doorYaml = (deg: number): string => `# rotated deck with a door
decks:
- id: d1   # deck one
  rotation: ${deg}   # rotated
  rooms:
  - {id: a, name: A, rects: [{x: 0, y: 0, w: 6, h: 6}]}
  - {id: b, name: B, rects: [{x: 6, y: 0, w: 6, h: 6}]}
  doors:   # doors list
  - {id: door_1, rooms: [a, b], position: {x: 6, y: 3, angle: 90}, width: 1, type: standard, status: closed}   # the door
`;
  const doorPos = (text: string) =>
    (parseYaml(text) as { decks: { doors: { id: string; position: unknown }[] }[] }).decks[0].doors[0].position;
  const wall = resolveDoorWall(DOOR, DOOR_ROOMS)!;

  /** Drive a pointer at grid point (gx, gy) through the rotated root, the verdict and the edit plan. */
  function drag(deg: number, gx: number, gy: number, width = 1) {
    const cam = orthoDown();
    const root = rootFor(deg);
    const screen = screenOfGrid(gx, gy, root, cam);
    const ground = groundPointAt(screen, cam, SIZE, root, ROOM_T);
    const verdict = doorDragVerdict({ ground, centre: CENTRE, wall, width });
    if (verdict.verdict !== 'commit') return { verdict, out: null as string | null };
    const text = doorYaml(deg);
    const plan = planDoorMove(text, 'd1', 'door_1', { x: verdict.x, y: verdict.y });
    return { verdict, out: plan ? applyTextEdits(text, plan) : null };
  }

  it.each([90, 270])('a pointer 2 cells off the wall and 0.3 along it snaps on the wall at %i degrees', (deg) => {
    for (const gx of [8, 4]) {
      const { verdict, out } = drag(deg, gx, 3.3);
      expect(verdict).toEqual({ verdict: 'commit', x: 6, y: 3.5, t: 3.5 });
      expect(out).not.toBeNull();
      expect(doorPos(out!)).toEqual({ x: 6, y: 3.5, angle: 90 });
    }
  });

  it.each([90, 270])('a drag far past each end commits the end stop at %i degrees', (deg) => {
    const lo = drag(deg, 8, -5);
    const hi = drag(deg, 8, 10);
    expect(lo.verdict).toEqual({ verdict: 'commit', x: 6, y: 0.5, t: 0.5 });
    expect(hi.verdict).toEqual({ verdict: 'commit', x: 6, y: 5.5, t: 5.5 });
    expect(doorPos(lo.out!)).toEqual({ x: 6, y: 0.5, angle: 90 });
    expect(doorPos(hi.out!)).toEqual({ x: 6, y: 5.5, angle: 90 });
  });

  it.each([90, 270])('negative control: dropping the root at %i degrees puts the door elsewhere', (deg) => {
    const cam = orthoDown();
    const root = rootFor(deg);
    const screen = screenOfGrid(8, 3.3, root, cam);
    const wrong = groundPointAt(screen, cam, SIZE, null, ROOM_T);
    const v = doorDragVerdict({ ground: wrong, centre: CENTRE, wall, width: 1 });
    expect(v).not.toEqual({ verdict: 'commit', x: 6, y: 3.5, t: 3.5 });
  });
});

describe('slideHomeProgress (UI-SPEC motion: 200 ms ease-out)', () => {
  it('is 200 ms long', () => {
    expect(SLIDE_HOME_MS).toBe(200);
  });

  it('starts at 0, ends at exactly 1 at and after 200 ms', () => {
    expect(slideHomeProgress(0, false)).toBe(0);
    expect(slideHomeProgress(SLIDE_HOME_MS, false)).toBe(1);
    expect(slideHomeProgress(5000, false)).toBe(1);
  });

  it('eases out: past the linear value in the first half, rising and bounded', () => {
    const quarter = slideHomeProgress(SLIDE_HOME_MS / 4, false);
    const half = slideHomeProgress(SLIDE_HOME_MS / 2, false);
    expect(quarter).toBeGreaterThan(0.25);
    expect(half).toBeGreaterThan(0.5);
    expect(half).toBeGreaterThan(quarter);
    expect(half).toBeLessThan(1);
  });

  it('is instant under reduced motion', () => {
    expect(slideHomeProgress(0, true)).toBe(1);
    expect(slideHomeProgress(50, true)).toBe(1);
    expect(slideHomeProgress(-10, true)).toBe(1);
    expect(slideHomeProgress(Number.NaN, true)).toBe(1);
  });

  it('is 0 for a negative or non-finite elapsed time', () => {
    expect(slideHomeProgress(-1, false)).toBe(0);
    expect(slideHomeProgress(Number.NaN, false)).toBe(0);
    expect(slideHomeProgress(Number.POSITIVE_INFINITY, false)).toBe(0);
  });
});

describe('createGhostHold (D-12, D-13)', () => {
  it('is 1000 ms safety', () => {
    expect(HOLD_SAFETY_MS).toBe(1000);
  });

  it('releases when a later revision parsed ok', () => {
    const hold = createGhostHold();
    hold.begin(4, 100);
    expect(hold.isHeld()).toBe(true);
    expect(hold.onSignal({ rev: 5, ok: true }, 120)).toBe('release');
    expect(hold.isHeld()).toBe(false);
  });

  it('slides home when a later revision failed to parse', () => {
    const hold = createGhostHold();
    hold.begin(4, 100);
    expect(hold.onSignal({ rev: 5, ok: false }, 120)).toBe('slide-home');
    expect(hold.isHeld()).toBe(false);
  });

  it('keeps holding for a signal that is not newer than the drop, ok or not', () => {
    const hold = createGhostHold();
    hold.begin(4, 100);
    expect(hold.onSignal({ rev: 4, ok: true }, 110)).toBe('keep');
    expect(hold.onSignal({ rev: 3, ok: false }, 111)).toBe('keep');
    expect(hold.isHeld()).toBe(true);
  });

  it('keeps before 1000 ms and releases at 1000 ms with no signal', () => {
    const hold = createGhostHold();
    hold.begin(0, 500);
    expect(hold.onTick(500)).toBe('keep');
    expect(hold.onTick(1499)).toBe('keep');
    expect(hold.isHeld()).toBe(true);
    expect(hold.onTick(1500)).toBe('release');
    expect(hold.isHeld()).toBe(false);
  });

  it('lets a second begin replace the first, including its start time and revision', () => {
    const hold = createGhostHold();
    hold.begin(1, 0);
    hold.begin(7, 900);
    expect(hold.onTick(1000)).toBe('keep');
    expect(hold.onSignal({ rev: 5, ok: true }, 1001)).toBe('keep');
    expect(hold.onSignal({ rev: 8, ok: true }, 1002)).toBe('release');
  });

  it('answers keep for everything while idle, and after a release', () => {
    const hold = createGhostHold();
    expect(hold.isHeld()).toBe(false);
    expect(hold.onSignal({ rev: 1, ok: true }, 0)).toBe('keep');
    expect(hold.onTick(99999)).toBe('keep');
    hold.begin(0, 0);
    expect(hold.onSignal({ rev: 1, ok: true }, 1)).toBe('release');
    expect(hold.onSignal({ rev: 2, ok: false }, 2)).toBe('keep');
    expect(hold.onTick(5000)).toBe('keep');
  });

  it('ignores a non-finite time instead of releasing', () => {
    const hold = createGhostHold();
    hold.begin(0, 0);
    expect(hold.onTick(Number.NaN)).toBe('keep');
    expect(hold.isHeld()).toBe(true);
  });
});
