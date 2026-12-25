/**
 * ScenePicker: screen-space tap picking of door and POI anchors (Phase 39 plan 14, D-09, D-12,
 * UI-SPEC "Tap versus drag", Pitfall 18, T-39-31). WebGL does not exist in jsdom, so useThree is mocked
 * with a real PerspectiveCamera and a real canvas element; the projection and the gesture rules are real.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import * as THREE from 'three';

const state: { gl: { domElement: HTMLCanvasElement }; camera: THREE.PerspectiveCamera; size: { width: number; height: number } } = {
  gl: { domElement: document.createElement('canvas') },
  camera: new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100),
  size: { width: 800, height: 600 },
};

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
}));

import { ScenePicker, pickTokenDisc, projectToScreen, type PickableAnchor, type ScenePick } from '../ScenePicker';
import type { RoomPickInput } from '../roomPick';
import { ROOM_T } from '../../scene/contract';

let mounted: { root: Root }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root } of mounted) await act(async () => root.unmount());
  mounted = [];
});

function pointCamera() {
  const cam = state.camera;
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

/** Where a world point lands on screen with the test camera. */
function screenOf(p: [number, number, number]) {
  const s = projectToScreen(new THREE.Vector3(...p), state.camera, state.size);
  if (!s) throw new Error('fixture point is off screen');
  return s;
}

function fire(type: string, init: { x: number; y: number; t: number; button?: number; isPrimary?: boolean; pointerId?: number }) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(ev, {
    clientX: { value: init.x },
    clientY: { value: init.y },
    timeStamp: { value: init.t },
    button: { value: init.button ?? 0 },
    isPrimary: { value: init.isPrimary ?? true },
    pointerId: { value: init.pointerId ?? 1 },
  });
  state.gl.domElement.dispatchEvent(ev);
  return ev;
}

type Pick = ScenePick | null;
type TokenPress = Parameters<NonNullable<ComponentProps<typeof ScenePicker>['onTokenPress']>>[0];

/** Reposition the module-level camera to look down at the floor from a pose; mountPicker restores the default. */
function pointCameraDown(position: [number, number, number] = [0, 12, 6]) {
  const cam = state.camera;
  cam.position.set(...position);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

async function mountPicker(opts: {
  doors?: PickableAnchor[];
  pois?: PickableAnchor[];
  allowDoorPick: boolean;
  allowRoomPick?: boolean;
  roomPick?: RoomPickInput | null;
  cameraDown?: [number, number, number] | true;
  tokens?: PickableAnchor[];
  draggableIds?: ReadonlySet<string>;
  suspended?: boolean;
  shafts?: PickableAnchor[];
  isCardOpen?: () => boolean;
}) {
  pointCamera();
  if (opts.cameraDown) pointCameraDown(opts.cameraDown === true ? undefined : opts.cameraDown);
  const picks: Pick[] = [];
  const presses: TokenPress[] = [];
  const rootObj = new THREE.Group();
  rootObj.updateMatrixWorld(true);
  const ref = { current: rootObj as THREE.Object3D | null };
  const container = document.createElement('div');
  const root = createRoot(container);
  mounted.push({ root });
  await act(async () =>
    root.render(
      <ScenePicker
        root={ref}
        doors={opts.doors ?? []}
        pois={opts.pois ?? []}
        allowDoorPick={opts.allowDoorPick}
        allowRoomPick={opts.allowRoomPick}
        roomPick={opts.roomPick}
        onPick={(p) => picks.push(p)}
        isCardOpen={opts.isCardOpen}
        tokens={opts.tokens}
        draggableIds={opts.draggableIds}
        onTokenPress={(press) => presses.push(press)}
        suspended={opts.suspended}
        shafts={opts.shafts}
      />,
    ),
  );
  return { picks, presses, root };
}

const tap = (x: number, y: number, t0 = 1000, dt = 100) => {
  fire('pointerdown', { x, y, t: t0 });
  fire('pointerup', { x, y, t: t0 + dt });
};

describe('projectToScreen', () => {
  it('maps the origin to the viewport centre and a point behind the camera to null', () => {
    pointCamera();
    const c = screenOf([0, 0, 0]);
    expect(Math.abs(c.x - 400)).toBeLessThan(0.5);
    expect(Math.abs(c.y - 300)).toBeLessThan(0.5);
    expect(projectToScreen(new THREE.Vector3(0, 0, 20), state.camera, state.size)).toBeNull();
  });
});

describe('ScenePicker taps', () => {
  it('reports a poi for a quick tap near its anchor, and nothing for a drag or a slow press', async () => {
    const { picks } = await mountPicker({ pois: [{ id: 'p1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x + 3, s.y - 2);
    expect(picks).toHaveLength(1);
    expect(picks[0]?.kind).toBe('poi');
    expect(picks[0]?.id).toBe('p1');
    expect(Math.round(picks[0]!.screen.x)).toBe(Math.round(s.x));

    picks.length = 0;
    fire('pointerdown', { x: s.x, y: s.y, t: 5000 });
    fire('pointerup', { x: s.x + 20, y: s.y, t: 5100 });
    expect(picks).toHaveLength(0);

    fire('pointerdown', { x: s.x, y: s.y, t: 9000 });
    fire('pointerup', { x: s.x, y: s.y, t: 9300 });
    expect(picks).toHaveLength(0);
  });

  it('never reports a door when allowDoorPick is false, and reports it when true', async () => {
    const doors = [{ id: 'd1', position: [0, 0, 0] as [number, number, number] }];
    const off = await mountPicker({ doors, allowDoorPick: false });
    const s = screenOf([0, 0, 0]);
    tap(s.x, s.y);
    expect(off.picks).toEqual([null]);

    const on = await mountPicker({ doors, allowDoorPick: true });
    tap(s.x, s.y, 2000);
    expect(on.picks).toHaveLength(1);
    expect(on.picks[0]?.kind).toBe('door');
    expect(on.picks[0]?.id).toBe('d1');
  });

  it('picks the nearest of a door and a poi within 22 px', async () => {
    const { picks } = await mountPicker({
      doors: [{ id: 'd1', position: [0, 0, 0] }],
      pois: [{ id: 'p1', position: [0.2, 0, 0] }],
      allowDoorPick: true,
    });
    const d = screenOf([0, 0, 0]);
    const p = screenOf([0.2, 0, 0]);
    expect(p.x - d.x).toBeGreaterThan(8);
    expect(p.x - d.x).toBeLessThan(40);
    tap(p.x + 1, p.y);
    expect(picks[0]?.id).toBe('p1');
    tap(d.x - 1, d.y, 3000);
    expect(picks[1]?.id).toBe('d1');
  });

  it('reports null for a tap on empty space', async () => {
    const { picks } = await mountPicker({ pois: [{ id: 'p1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x + 100, s.y + 100);
    expect(picks).toEqual([null]);
  });

  it('zero doors offers no door pick and one door has exactly one target', async () => {
    const none = await mountPicker({ doors: [], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x, s.y);
    expect(none.picks).toEqual([null]);

    const one = await mountPicker({ doors: [{ id: 'only', position: [1, 0, 0] }], allowDoorPick: true });
    const o = screenOf([1, 0, 0]);
    tap(o.x, o.y, 4000);
    expect(one.picks[one.picks.length - 1]?.id).toBe('only');
    expect(Math.round(one.picks[one.picks.length - 1]!.screen.x)).toBe(Math.round(o.x));
    tap(o.x + 60, o.y, 6000);
    expect(one.picks[one.picks.length - 1]).toBeNull();
  });
});

describe('ScenePicker context menu', () => {
  it('picks the nearest door for a right-button tap and prevents the browser menu', async () => {
    const { picks } = await mountPicker({ doors: [{ id: 'd1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    fire('pointerdown', { x: s.x, y: s.y, t: 100, button: 2 });
    const ev = fire('contextmenu', { x: s.x + 2, y: s.y, t: 120, button: 2 });
    expect(ev.defaultPrevented).toBe(true);
    expect(picks).toHaveLength(1);
    expect(picks[0]?.kind).toBe('door');
  });

  it('a right-drag does not open the door menu (Pitfall 18)', async () => {
    const { picks } = await mountPicker({ doors: [{ id: 'd1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    fire('pointerdown', { x: s.x + 40, y: s.y, t: 100, button: 2 });
    const ev = fire('contextmenu', { x: s.x, y: s.y, t: 900, button: 2 });
    expect(picks).toHaveLength(0);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('prevents the default menu but picks nothing when door picking is off', async () => {
    const { picks } = await mountPicker({ doors: [{ id: 'd1', position: [0, 0, 0] }], allowDoorPick: false });
    const s = screenOf([0, 0, 0]);
    fire('pointerdown', { x: s.x, y: s.y, t: 100, button: 2 });
    const ev = fire('contextmenu', { x: s.x, y: s.y, t: 110, button: 2 });
    expect(ev.defaultPrevented).toBe(true);
    expect(picks).toHaveLength(0);
  });
});

describe('ScenePicker listeners', () => {
  it('tracks only the primary pointer and removes its listeners on unmount', async () => {
    const { picks, root } = await mountPicker({ pois: [{ id: 'p1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    fire('pointerdown', { x: s.x, y: s.y, t: 100, isPrimary: false });
    fire('pointerup', { x: s.x, y: s.y, t: 150, isPrimary: false });
    expect(picks).toHaveLength(0);

    await act(async () => root.unmount());
    mounted = [];
    tap(s.x, s.y, 8000);
    expect(picks).toHaveLength(0);
  });
});

// -- Rooms (plan 17, U-01, U-03, T-39-41) ------------------------------------------------------------------

const ROOMS: RoomPickInput = {
  rooms: [{ id: 'r1', name: 'Room One', rects: [{ x: -3, y: -3, w: 6, h: 6 }] }],
  centre: { cx: 0, cy: 0 },
  groundY: ROOM_T,
};

/** Screen point of a ship-root ground point on the room slab plane, with the camera looking down. */
const floorScreen = (x: number, z: number) => screenOf([x, ROOM_T, z]);

describe('ScenePicker rooms: priority (Test 8)', () => {
  it('a door within 22 px wins over the room under it, a poi likewise, and a room is reported only when neither is hit', async () => {
    const door = await mountPicker({
      doors: [{ id: 'd1', position: [0, ROOM_T, 0] }],
      allowDoorPick: true,
      allowRoomPick: true,
      roomPick: ROOMS,
      cameraDown: true,
    });
    const d = floorScreen(0, 0);
    tap(d.x + 4, d.y);
    expect(door.picks[0]?.kind).toBe('door');
    const away = floorScreen(2, 2);
    tap(away.x, away.y, 3000);
    expect(door.picks[1]?.kind).toBe('room');
    expect(door.picks[1]?.id).toBe('r1');

    const poi = await mountPicker({
      pois: [{ id: 'p1', position: [0, ROOM_T, 0] }],
      allowDoorPick: false,
      allowRoomPick: true,
      roomPick: ROOMS,
      cameraDown: true,
    });
    tap(d.x, d.y + 3, 6000);
    expect(poi.picks[0]?.kind).toBe('poi');
    tap(away.x, away.y, 9000);
    expect(poi.picks[1]?.kind).toBe('room');
  });
});

describe('ScenePicker rooms: player and fail closed (Test 9)', () => {
  it('reports null for a tap over a room when allowRoomPick is false or roomPick is null', async () => {
    const off = await mountPicker({ allowDoorPick: false, allowRoomPick: false, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    tap(s.x, s.y);
    expect(off.picks).toEqual([null]);

    const none = await mountPicker({ allowDoorPick: false, allowRoomPick: true, roomPick: null, cameraDown: true });
    tap(s.x, s.y, 3000);
    expect(none.picks).toEqual([null]);

    const omitted = await mountPicker({ allowDoorPick: false, roomPick: ROOMS, cameraDown: true });
    tap(s.x, s.y, 6000);
    expect(omitted.picks).toEqual([null]);
  });
});

describe('ScenePicker rooms: gestures (Test 10)', () => {
  it('a drag of 20 px or a press of 300 ms or more over a room reports nothing', async () => {
    const { picks } = await mountPicker({ allowDoorPick: false, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    fire('pointerdown', { x: s.x, y: s.y, t: 100 });
    fire('pointerup', { x: s.x + 20, y: s.y, t: 200 });
    fire('pointerdown', { x: s.x, y: s.y, t: 1000 });
    fire('pointerup', { x: s.x, y: s.y, t: 1300 });
    expect(picks).toHaveLength(0);
  });

  it('a press that included a second pointer never picks a room, and the next single tap does', async () => {
    const { picks } = await mountPicker({ allowDoorPick: false, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    fire('pointerdown', { x: s.x, y: s.y, t: 100 });
    fire('pointerdown', { x: s.x + 80, y: s.y, t: 120, isPrimary: false });
    fire('pointerup', { x: s.x, y: s.y, t: 180 });
    expect(picks.some((p) => p?.kind === 'room')).toBe(false);
    expect(picks).toEqual([null]);

    tap(s.x, s.y, 5000);
    expect(picks[1]?.kind).toBe('room');
  });

  it('a gesture press over a door still picks the door', async () => {
    const { picks } = await mountPicker({
      doors: [{ id: 'd1', position: [0, ROOM_T, 0] }],
      allowDoorPick: true,
      allowRoomPick: true,
      roomPick: ROOMS,
      cameraDown: true,
    });
    const d = floorScreen(0, 0);
    fire('pointerdown', { x: d.x, y: d.y, t: 100 });
    fire('pointerdown', { x: d.x + 80, y: d.y, t: 120, isPrimary: false });
    fire('pointerup', { x: d.x, y: d.y, t: 180 });
    expect(picks[0]?.kind).toBe('door');
  });

  it('pointer-cancel clears the gesture mark', async () => {
    const { picks } = await mountPicker({ allowDoorPick: false, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    fire('pointerdown', { x: s.x, y: s.y, t: 100 });
    fire('pointerdown', { x: s.x + 80, y: s.y, t: 120, isPrimary: false });
    fire('pointercancel', { x: s.x, y: s.y, t: 130 });
    tap(s.x, s.y, 4000);
    expect(picks).toHaveLength(1);
    expect(picks[0]?.kind).toBe('room');
  });
});

describe('ScenePicker rooms: right-click (Test 11)', () => {
  it('a right-button tap over a room with no door near it reports the room and prevents the browser menu', async () => {
    const { picks } = await mountPicker({ allowDoorPick: true, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    fire('pointerdown', { x: s.x, y: s.y, t: 100, button: 2 });
    const ev = fire('contextmenu', { x: s.x + 2, y: s.y, t: 120, button: 2 });
    expect(ev.defaultPrevented).toBe(true);
    expect(picks).toHaveLength(1);
    expect(picks[0]?.kind).toBe('room');
    expect(picks[0]?.id).toBe('r1');
  });

  it('a door near the right-click wins over the room', async () => {
    const { picks } = await mountPicker({
      doors: [{ id: 'd1', position: [0, ROOM_T, 0] }],
      allowDoorPick: true,
      allowRoomPick: true,
      roomPick: ROOMS,
      cameraDown: true,
    });
    const d = floorScreen(0, 0);
    fire('pointerdown', { x: d.x, y: d.y, t: 100, button: 2 });
    fire('contextmenu', { x: d.x + 2, y: d.y, t: 120, button: 2 });
    expect(picks[0]?.kind).toBe('door');
  });

  it('a right-drag of more than 10 px reports nothing, and with allowRoomPick false the menu is still prevented', async () => {
    const drag = await mountPicker({ allowDoorPick: true, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    fire('pointerdown', { x: s.x + 40, y: s.y, t: 100, button: 2 });
    const ev1 = fire('contextmenu', { x: s.x, y: s.y, t: 900, button: 2 });
    expect(ev1.defaultPrevented).toBe(true);
    expect(drag.picks).toHaveLength(0);

    const off = await mountPicker({ allowDoorPick: true, allowRoomPick: false, roomPick: ROOMS, cameraDown: true });
    fire('pointerdown', { x: s.x, y: s.y, t: 100, button: 2 });
    const ev2 = fire('contextmenu', { x: s.x, y: s.y, t: 110, button: 2 });
    expect(ev2.defaultPrevented).toBe(true);
    expect(off.picks).toHaveLength(0);
  });
});

describe('ScenePicker rooms: WR-01 tap point and WR-02 right-drag order', () => {
  it('a room pick carries the tapped floor point in ship-root space', async () => {
    const { picks } = await mountPicker({ allowDoorPick: true, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    tap(s.x, s.y);
    expect(picks[0]?.kind).toBe('room');
    const [px, py, pz] = picks[0]!.point!;
    expect(px).toBeCloseTo(1, 1);
    expect(pz).toBeCloseTo(1, 1);
    expect(py).toBeGreaterThan(ROOM_T);
  });

  it('a right-drag whose contextmenu fires after pointerup (Windows order) reports nothing', async () => {
    const { picks } = await mountPicker({ allowDoorPick: true, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    fire('pointerdown', { x: s.x + 40, y: s.y, t: 100, button: 2 });
    fire('pointerup', { x: s.x, y: s.y, t: 900, button: 2 });
    fire('contextmenu', { x: s.x, y: s.y, t: 905, button: 2 });
    expect(picks).toHaveLength(0);
  });

  it('a right-click whose contextmenu fires after pointerup still picks the room', async () => {
    const { picks } = await mountPicker({ allowDoorPick: true, allowRoomPick: true, roomPick: ROOMS, cameraDown: true });
    const s = floorScreen(1, 1);
    fire('pointerdown', { x: s.x, y: s.y, t: 100, button: 2 });
    fire('pointerup', { x: s.x, y: s.y, t: 120, button: 2 });
    fire('contextmenu', { x: s.x, y: s.y, t: 125, button: 2 });
    expect(picks[0]?.kind).toBe('room');
  });
});

describe('ScenePicker rooms: orbit (Test 12)', () => {
  it('a tap on the pixel of a room projected centre reports that room under a perspective camera', async () => {
    const { picks } = await mountPicker({
      allowDoorPick: false,
      allowRoomPick: true,
      roomPick: ROOMS,
      cameraDown: [6, 9, 9],
    });
    const s = floorScreen(0, 0);
    tap(s.x, s.y);
    expect(picks[0]?.kind).toBe('room');
    expect(picks[0]?.id).toBe('r1');
    const outside = floorScreen(5, 5);
    tap(outside.x, outside.y, 3000);
    expect(picks[1]).toBeNull();
  });
});

// -- Tokens (Phase 40 plan 08, D-01, UI-SPEC Open Item 6) ---------------------------------------------------

describe('ScenePicker tokens: priority', () => {
  it('a tap within 22 px of a token anchor reports kind token with its id', async () => {
    const { picks } = await mountPicker({ tokens: [{ id: 't1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x + 5, s.y - 4);
    expect(picks).toHaveLength(1);
    expect(picks[0]?.kind).toBe('token');
    expect(picks[0]?.id).toBe('t1');
  });

  it('a token wins over a door and a poi that are also in range, and the others still pick when no token is near', async () => {
    const { picks } = await mountPicker({
      tokens: [{ id: 't1', position: [0, 0, 0] }],
      doors: [{ id: 'd1', position: [0.2, 0, 0] }],
      pois: [{ id: 'p1', position: [-0.2, 0, 0] }],
      allowDoorPick: true,
    });
    const d = screenOf([0.2, 0, 0]);
    const t = screenOf([0, 0, 0]);
    // The pointer sits right on the door, yet the token anchor is still within 22 px.
    expect(Math.hypot(d.x - t.x, d.y - t.y)).toBeLessThan(22);
    tap(d.x, d.y);
    expect(picks[0]?.kind).toBe('token');

    const far = screenOf([2, 0, 0]);
    const other = await mountPicker({
      tokens: [{ id: 't1', position: [0, 0, 0] }],
      doors: [{ id: 'd1', position: [2, 0, 0] }],
      allowDoorPick: true,
    });
    tap(far.x, far.y, 4000);
    expect(other.picks[0]?.kind).toBe('door');
  });
});

describe('ScenePicker tokens: the capture-phase press', () => {
  it('a press within 22 px of a draggable token calls onTokenPress once with the id, pointer id and sample, and the release picks nothing', async () => {
    const { picks, presses } = await mountPicker({
      tokens: [{ id: 't1', position: [0, 0, 0] }],
      draggableIds: new Set(['t1']),
      allowDoorPick: true,
    });
    const s = screenOf([0, 0, 0]);
    fire('pointerdown', { x: s.x + 3, y: s.y, t: 100, pointerId: 7 });
    expect(presses).toHaveLength(1);
    expect(presses[0].id).toBe('t1');
    expect(presses[0].pointerId).toBe(7);
    expect(presses[0].sample.t).toBe(100);
    fire('pointerup', { x: s.x + 3, y: s.y, t: 160, pointerId: 7 });
    expect(picks).toHaveLength(0);
    expect(presses).toHaveLength(1);
  });

  it('a press near a token that is not draggable is a normal tap pick and no press', async () => {
    const { picks, presses } = await mountPicker({
      tokens: [{ id: 't1', position: [0, 0, 0] }],
      draggableIds: new Set<string>(),
      allowDoorPick: true,
    });
    const s = screenOf([0, 0, 0]);
    tap(s.x, s.y);
    expect(presses).toHaveLength(0);
    expect(picks[0]?.kind).toBe('token');
  });

  it('a second pointer during an owned press is ignored and does not start another press', async () => {
    const { picks, presses } = await mountPicker({
      tokens: [{ id: 't1', position: [0, 0, 0] }, { id: 't2', position: [2, 0, 0] }],
      draggableIds: new Set(['t1', 't2']),
      allowDoorPick: true,
    });
    const a = screenOf([0, 0, 0]);
    const b = screenOf([2, 0, 0]);
    fire('pointerdown', { x: a.x, y: a.y, t: 100, pointerId: 1 });
    fire('pointerdown', { x: b.x, y: b.y, t: 120, pointerId: 2, isPrimary: false });
    expect(presses).toHaveLength(1);
    fire('pointerup', { x: a.x, y: a.y, t: 180, pointerId: 1 });
    expect(picks).toHaveLength(0);
  });

  it('detects the press in the capture phase on the canvas parent, before a listener on the canvas itself', async () => {
    const parent = document.createElement('div');
    parent.appendChild(state.gl.domElement);
    document.body.appendChild(parent);
    try {
      const order: string[] = [];
      state.gl.domElement.addEventListener('pointerdown', () => order.push('canvas'));
      const mount = await mountPicker({
        tokens: [{ id: 't1', position: [0, 0, 0] }],
        draggableIds: new Set(['t1']),
        allowDoorPick: true,
      });
      const origPush = mount.presses.push.bind(mount.presses);
      mount.presses.push = (...items) => {
        order.push('press');
        return origPush(...items);
      };
      const s = screenOf([0, 0, 0]);
      fire('pointerdown', { x: s.x, y: s.y, t: 100 });
      expect(order).toEqual(['press', 'canvas']);
    } finally {
      parent.remove();
    }
  });

  it('removes the capture listener on unmount', async () => {
    const parent = document.createElement('div');
    parent.appendChild(state.gl.domElement);
    document.body.appendChild(parent);
    try {
      const { presses, root } = await mountPicker({
        tokens: [{ id: 't1', position: [0, 0, 0] }],
        draggableIds: new Set(['t1']),
        allowDoorPick: true,
      });
      await act(async () => root.unmount());
      mounted = [];
      const s = screenOf([0, 0, 0]);
      fire('pointerdown', { x: s.x, y: s.y, t: 100 });
      expect(presses).toHaveLength(0);
    } finally {
      parent.remove();
    }
  });
});

describe('ScenePicker suspended (Phase 40 plan 10, D-04)', () => {
  const ROOM: RoomPickInput = {
    rooms: [{ id: 'r1', name: 'R1', rects: [{ x: -4, y: -4, w: 8, h: 8 }] }] as RoomPickInput['rooms'],
    centre: { cx: 0, cy: 0 } as RoomPickInput['centre'],
    groundY: ROOM_T,
  };

  it('reports nothing for a tap near a door, a poi, a token or inside a room while suspended', async () => {
    const { picks, presses } = await mountPicker({
      doors: [{ id: 'd1', position: [3, 0, 0] }],
      pois: [{ id: 'p1', position: [-3, 0, 0] }],
      tokens: [{ id: 't1', position: [0, 0, 0] }],
      draggableIds: new Set(['t1']),
      allowDoorPick: true,
      allowRoomPick: true,
      roomPick: ROOM,
      cameraDown: true,
      suspended: true,
    });
    for (const at of [[3, 0, 0], [-3, 0, 0], [0, 0, 0], [1, ROOM_T, 1]] as [number, number, number][]) {
      const s = screenOf(at);
      tap(s.x, s.y, 1000 + at[0] * 100);
    }
    expect(picks).toEqual([]);
    expect(presses).toEqual([]);
  });

  it('a right-click while suspended reports nothing and still prevents the browser menu', async () => {
    const { picks } = await mountPicker({
      doors: [{ id: 'd1', position: [0, 0, 0] }],
      allowDoorPick: true,
      allowRoomPick: true,
      roomPick: ROOM,
      suspended: true,
    });
    const s = screenOf([0, 0, 0]);
    fire('pointerdown', { x: s.x, y: s.y, t: 1000, button: 2 });
    fire('pointerup', { x: s.x, y: s.y, t: 1050, button: 2 });
    const ev = fire('contextmenu', { x: s.x, y: s.y, t: 1060, button: 2 });
    expect(ev.defaultPrevented).toBe(true);
    expect(picks).toEqual([]);
  });

  it('does not suspend by default: a tap near a token still picks it', async () => {
    const { picks } = await mountPicker({ tokens: [{ id: 't1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x, s.y);
    expect(picks[0]?.kind).toBe('token');
  });

  it('claims a draggable press only while not suspended', async () => {
    const parent = document.createElement('div');
    parent.appendChild(state.gl.domElement);
    document.body.appendChild(parent);
    try {
      const { presses } = await mountPicker({
        tokens: [{ id: 't1', position: [0, 0, 0] }],
        draggableIds: new Set(['t1']),
        allowDoorPick: true,
        suspended: true,
      });
      const s = screenOf([0, 0, 0]);
      fire('pointerdown', { x: s.x, y: s.y, t: 100 });
      expect(presses).toHaveLength(0);
    } finally {
      parent.remove();
    }
  });
});

describe('ScenePicker shafts (Phase 40 plan 11, D-11)', () => {
  const ROOM: RoomPickInput = {
    rooms: [{ id: 'r1', name: 'R1', rects: [{ x: -4, y: -4, w: 8, h: 8 }] }] as RoomPickInput['rooms'],
    centre: { cx: 0, cy: 0 } as RoomPickInput['centre'],
    groundY: ROOM_T,
  };

  it('a tap within 22 px of a shaft anchor reports kind shaft with the stub id', async () => {
    const { picks } = await mountPicker({ shafts: [{ id: 'S1|up', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x + 6, s.y - 3);
    expect(picks).toHaveLength(1);
    expect(picks[0]?.kind).toBe('shaft');
    expect(picks[0]?.id).toBe('S1|up');
  });

  it('a token, a door and a poi in range all win over a shaft', async () => {
    const shafts = [{ id: 'S1|up', position: [0, 0, 0] as [number, number, number] }];
    const s = screenOf([0, 0, 0]);
    const withToken = await mountPicker({ shafts, tokens: [{ id: 't1', position: [0.1, 0, 0] }], allowDoorPick: true });
    tap(s.x, s.y, 1000);
    expect(withToken.picks.map((p) => p?.kind)).toEqual(['token']);
    const withDoor = await mountPicker({ shafts, doors: [{ id: 'd1', position: [0.1, 0, 0] }], allowDoorPick: true });
    tap(s.x, s.y, 3000);
    expect(withDoor.picks.map((p) => p?.kind)).toEqual(['door']);
    const withPoi = await mountPicker({ shafts, pois: [{ id: 'p1', position: [0.1, 0, 0] }], allowDoorPick: true });
    tap(s.x, s.y, 5000);
    expect(withPoi.picks.map((p) => p?.kind)).toEqual(['poi']);
  });

  it('a shaft wins over the room under it, and the room is picked again away from the shaft', async () => {
    const { picks } = await mountPicker({
      shafts: [{ id: 'S1|up', position: [0, ROOM_T, 0] }],
      allowDoorPick: true,
      allowRoomPick: true,
      roomPick: ROOM,
      cameraDown: true,
    });
    const at = screenOf([0, ROOM_T, 0]);
    tap(at.x, at.y, 1000);
    expect(picks[0]?.kind).toBe('shaft');
    const away = screenOf([3, ROOM_T, 3]);
    tap(away.x, away.y, 3000);
    expect(picks[1]?.kind).toBe('room');
  });

  it('with no shaft anchors every existing case is unchanged', async () => {
    const { picks } = await mountPicker({ pois: [{ id: 'p1', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x, s.y);
    expect(picks[0]?.kind).toBe('poi');
    const none = await mountPicker({ allowDoorPick: true });
    tap(s.x, s.y, 4000);
    expect(none.picks).toEqual([null]);
  });

  it('a suspended picker reports nothing for a shaft', async () => {
    const { picks } = await mountPicker({ shafts: [{ id: 'S1|up', position: [0, 0, 0] }], allowDoorPick: true, suspended: true });
    const s = screenOf([0, 0, 0]);
    tap(s.x, s.y);
    expect(picks).toEqual([]);
  });

  it('a right-click near a shaft never picks it', async () => {
    const { picks } = await mountPicker({ shafts: [{ id: 'S1|up', position: [0, 0, 0] }], allowDoorPick: true });
    const s = screenOf([0, 0, 0]);
    fire('pointerdown', { x: s.x, y: s.y, t: 1000, button: 2 });
    fire('pointerup', { x: s.x, y: s.y, t: 1050, button: 2 });
    fire('contextmenu', { x: s.x, y: s.y, t: 1060, button: 2 });
    expect(picks.filter((p) => p?.kind === 'shaft')).toEqual([]);
  });
});

describe('pickTokenDisc (token hit area follows the projected disc)', () => {
  // A 3/4 view: the disc is a wide, flat ellipse, 60 px across and 24 px tall.
  const flat = { id: 't', x: 100, y: 100, disc: { ax: 30, ay: 0, bx: 0, by: 12 } };

  it('hits near the wide edge of a foreshortened disc, beyond the 22 px circle', () => {
    expect(pickTokenDisc([flat], { x: 100 + 28, y: 100 })).toBe(flat);
  });

  it('misses outside the ellipse and outside the circle', () => {
    expect(pickTokenDisc([flat], { x: 100 + 40, y: 100 })).toBeNull();
    expect(pickTokenDisc([flat], { x: 100, y: 100 + 30 })).toBeNull();
  });

  it('keeps the touch circle for a disc smaller than it', () => {
    const tiny = { id: 'u', x: 50, y: 50, disc: { ax: 4, ay: 0, bx: 0, by: 4 } };
    expect(pickTokenDisc([tiny], { x: 50 + 18, y: 50 })).toBe(tiny);
  });

  it('falls back to the circle for an edge-on disc and picks the closer of two', () => {
    const edge = { id: 'e', x: 10, y: 10, disc: { ax: 20, ay: 0, bx: 40, by: 0 } };
    expect(pickTokenDisc([edge], { x: 10, y: 40 })).toBeNull();
    const near = { id: 'n', x: 105, y: 100 };
    expect(pickTokenDisc([flat, near], { x: 106, y: 100 })).toBe(near);
  });
});

describe('ScenePicker dismiss-first (a tap that begins with a card open only closes it)', () => {
  it('reports null instead of a token, and the next tap with no card open selects it', async () => {
    let open = true;
    const { picks } = await mountPicker({
      tokens: [{ id: 't1', position: [0, 0, 0] }],
      allowDoorPick: false,
      isCardOpen: () => open,
    });
    const s = screenOf([0, 0, 0]);
    tap(s.x, s.y, 1000);
    expect(picks).toEqual([null]);
    open = false;
    tap(s.x, s.y, 2000);
    expect(picks[1]?.kind).toBe('token');
  });

  it('a shaft stub still jumps with a card open, and a miss with a card open reports null', async () => {
    const { picks } = await mountPicker({
      shafts: [{ id: 's1', position: [2, 0, 0] }],
      allowDoorPick: false,
      isCardOpen: () => true,
    });
    const s = screenOf([2, 0, 0]);
    tap(s.x, s.y, 1000);
    expect(picks[0]?.kind).toBe('shaft');
    tap(5, 5, 2000);
    expect(picks[1]).toBeNull();
  });
});
