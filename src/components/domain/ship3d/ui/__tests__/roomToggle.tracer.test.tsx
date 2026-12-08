/**
 * Room toggle tracer (Phase 39 plan 17, U-01, U-02, U-03, D-06, D-09, D-11, T-39-41, T-39-43, T-39-44).
 *
 * One real chain on real camera maths: a canvas pointer sequence over a real orthographic top-down camera,
 * through the real ScenePicker, selection store, EncounterOverlayUi and RoomCard, to onRoomToggle. Only
 * @react-three/fiber's useThree is mocked (WebGL does not exist in jsdom): the camera, the canvas element,
 * the projection and the gesture rules are real.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import * as THREE from 'three';
import type { GridRoom } from '@/types/encounterMap';

const state: { gl: { domElement: HTMLCanvasElement }; camera: THREE.OrthographicCamera; size: { width: number; height: number } } = {
  gl: { domElement: document.createElement('canvas') },
  camera: new THREE.OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 100),
  size: { width: 800, height: 600 },
};

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
}));

import { ScenePicker, projectToScreen, type ScenePick } from '../ScenePicker';
import { EncounterOverlayUi } from '../EncounterOverlayUi';
import { RoomCard } from '../RoomCard';
import { createSelectionStore, type SelectionStore } from '../selectionStore';
import { ROOM_T, gridToWorld, type Centre } from '../../scene/contract';

const CENTRE: Centre = { cx: 10, cy: 10 };

/** Three clear 4 by 4 rooms: hid (hidden ghost), open (revealed), hall (a nameless corridor). */
function makeRooms(openName = 'Open Bay'): GridRoom[] {
  return [
    { id: 'hid', name: 'Hidden Lab', rects: [{ x: 2, y: 2, w: 4, h: 4 }] },
    { id: 'open', name: openName, rects: [{ x: 12, y: 12, w: 4, h: 4 }] },
    { id: 'hall', name: '', rects: [{ x: 2, y: 12, w: 4, h: 4 }] },
  ];
}

const VISIBILITY = { hid: false };

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.body.appendChild(state.gl.domElement);
});

afterAll(() => {
  state.gl.domElement.remove();
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

/** A real orthographic camera looking straight down, screen up = grid up. */
function pointCameraDown() {
  const cam = state.camera;
  cam.up.set(0, 0, -1);
  cam.position.set(0, 20, 0);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

/** Screen point of the centre of a rect room at the room slab top. */
function screenOfRoom(rooms: GridRoom[], id: string) {
  const r = rooms.find((x) => x.id === id)!.rects![0];
  const [wx, wz] = gridToWorld(r.x + r.w / 2, r.y + r.h / 2, CENTRE);
  const s = projectToScreen(new THREE.Vector3(wx, ROOM_T, wz), state.camera, state.size);
  if (!s) throw new Error('fixture room is off screen');
  return s;
}

function fire(type: string, init: { x: number; y: number; t: number; button?: number; isPrimary?: boolean }) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(ev, {
    clientX: { value: init.x },
    clientY: { value: init.y },
    timeStamp: { value: init.t },
    button: { value: init.button ?? 0 },
    isPrimary: { value: init.isPrimary ?? true },
  });
  state.gl.domElement.dispatchEvent(ev);
  return ev;
}

let clock = 1000;
async function tap(x: number, y: number) {
  clock += 1000;
  await act(async () => {
    fire('pointerdown', { x, y, t: clock });
    fire('pointerup', { x, y, t: clock + 100 });
  });
}

interface MountOpts {
  rooms?: GridRoom[];
  allowRoomPick?: boolean;
  roomsAllowed?: boolean;
  withCallback?: boolean;
}

async function mount(opts: MountOpts = {}) {
  pointCameraDown();
  const rooms = opts.rooms ?? makeRooms();
  const store: SelectionStore = createSelectionStore({
    doorsAllowed: false,
    roomsAllowed: opts.roomsAllowed ?? true,
  });
  const onRoomToggle = vi.fn();
  const rootObj = new THREE.Group();
  rootObj.updateMatrixWorld(true);
  const ref = { current: rootObj as THREE.Object3D | null };
  const onPick = (p: ScenePick | null) => {
    store.select(p ? { kind: p.kind, id: p.id } : null);
    if (p?.kind === 'room') {
      const s = screenOfRoom(rooms, p.id);
      store.setAnchorScreen({ x: s.x, y: s.y, visible: true });
    }
  };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const pickerProps = {
    root: ref,
    doors: [],
    pois: [],
    allowDoorPick: false,
    allowRoomPick: opts.allowRoomPick ?? true,
    roomPick: { rooms, centre: CENTRE, groundY: ROOM_T },
    onPick,
  };
  await act(async () => {
    root.render(
      <>
        <ScenePicker {...pickerProps} />
        <EncounterOverlayUi
          store={store}
          poiAnchors={[]}
          doors={[]}
          emptyState={false}
          projection="top-down"
          onReset={() => {}}
          rooms={rooms.map((r) => ({ id: r.id, name: r.name }))}
          roomVisibility={VISIBILITY}
          onRoomToggle={opts.withCallback === false ? undefined : onRoomToggle}
        />
      </>,
    );
  });
  // Let the card's deferred outside-pointerdown listener attach whenever a card opens.
  return { store, rooms, onRoomToggle, container };
}

const flushTimers = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));
const card = () => document.querySelector<HTMLElement>('[data-room-card]');
const toggleButton = () => document.querySelector<HTMLButtonElement>('[data-room-toggle]');

describe('room toggle tracer: select, then confirm', () => {
  it('Test 1: a tap on a hidden ghost room selects it, shows HIDDEN and REVEAL, and only the button sends', async () => {
    const { store, rooms, onRoomToggle } = await mount();
    const s = screenOfRoom(rooms, 'hid');
    await tap(s.x, s.y);

    expect(store.getSnapshot().selection).toEqual({ kind: 'room', id: 'hid' });
    expect(card()).not.toBeNull();
    expect(card()!.textContent).toContain('Hidden Lab');
    expect(card()!.textContent).toContain('HIDDEN');
    expect(toggleButton()!.textContent).toBe('REVEAL');
    expect(onRoomToggle).not.toHaveBeenCalled();

    await flushTimers();
    await act(async () => toggleButton()!.click());
    expect(onRoomToggle).toHaveBeenCalledTimes(1);
    expect(onRoomToggle).toHaveBeenCalledWith('hid', true);
    expect(store.getSnapshot().selection).toBeNull();
    expect(card()).toBeNull();
  });

  it('Test 2: a revealed room shows REVEALED and HIDE; a nameless room shows its id', async () => {
    const { rooms, onRoomToggle } = await mount();
    const o = screenOfRoom(rooms, 'open');
    await tap(o.x, o.y);
    expect(card()!.textContent).toContain('REVEALED');
    expect(toggleButton()!.textContent).toBe('HIDE');
    await flushTimers();
    await act(async () => toggleButton()!.click());
    expect(onRoomToggle).toHaveBeenCalledTimes(1);
    expect(onRoomToggle).toHaveBeenCalledWith('open', false);

    const h = screenOfRoom(rooms, 'hall');
    await tap(h.x, h.y);
    expect(card()!.textContent).toContain('hall');
  });

  it('Test 3: Escape closes the card and a tap on empty floor closes it, neither sending anything', async () => {
    const { store, rooms, onRoomToggle } = await mount();
    const s = screenOfRoom(rooms, 'open');
    await tap(s.x, s.y);
    expect(card()).not.toBeNull();
    await flushTimers();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(card()).toBeNull();
    expect(store.getSnapshot().selection).toBeNull();

    await tap(s.x, s.y);
    expect(card()).not.toBeNull();
    // Grid (10, 10) is the ship centre: inside no room.
    const empty = projectToScreen(new THREE.Vector3(0, ROOM_T, 0), state.camera, state.size)!;
    await tap(empty.x, empty.y);
    expect(card()).toBeNull();
    expect(onRoomToggle).not.toHaveBeenCalled();
  });

  it('Test 4: a pointerdown on a non-canvas page element closes the card; a canvas pointerdown does not; another room replaces it', async () => {
    const { store, rooms, onRoomToggle } = await mount();
    const a = screenOfRoom(rooms, 'open');
    await tap(a.x, a.y);
    await flushTimers();

    await act(async () => {
      fire('pointerdown', { x: a.x, y: a.y, t: 50 });
    });
    expect(card()).not.toBeNull();

    const b = screenOfRoom(rooms, 'hid');
    await tap(b.x, b.y);
    expect(store.getSnapshot().selection).toEqual({ kind: 'room', id: 'hid' });
    expect(card()!.textContent).toContain('Hidden Lab');
    await flushTimers();

    const elsewhere = document.createElement('div');
    document.body.appendChild(elsewhere);
    await act(async () => {
      elsewhere.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    elsewhere.remove();
    expect(card()).toBeNull();
    expect(onRoomToggle).not.toHaveBeenCalled();
  });

  it('Test 5: chrome is 44 px, Cascadia Code, chamfered, nothing under 12 px, and a markup name stays text', async () => {
    const { rooms } = await mount({ rooms: makeRooms('<img src=x onerror=alert(1)>') });
    const s = screenOfRoom(rooms, 'open');
    await tap(s.x, s.y);
    const c = card()!;
    expect(c.style.fontFamily).toContain('Cascadia Code');
    expect(c.style.clipPath).toContain('polygon');
    expect(toggleButton()!.style.minHeight).toBe('44px');
    for (const el of [c, ...Array.from(c.querySelectorAll<HTMLElement>('*:not([data-chamfer-edge]):not([data-chamfer-edge] *)'))]) {
      expect(parseFloat(getComputedStyle(el).fontSize)).toBeGreaterThanOrEqual(12);
    }
    expect(c.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(c.querySelector('img')).toBeNull();
  });

  it('Test 6: the store, the overlay and the picker each refuse the room path without their GM flag', async () => {
    // Store without roomsAllowed ignores a room selection.
    const closed = createSelectionStore({ doorsAllowed: true });
    closed.select({ kind: 'room', id: 'open' });
    expect(closed.getSnapshot().selection).toBeNull();

    // A store that allows it but no onRoomToggle prop: no card.
    const noCb = await mount({ withCallback: false });
    const s = screenOfRoom(noCb.rooms, 'open');
    await tap(s.x, s.y);
    expect(noCb.store.getSnapshot().selection).toEqual({ kind: 'room', id: 'open' });
    expect(card()).toBeNull();

    // A picker with allowRoomPick false reports null for a tap over a room even with roomPick data.
    for (const { root, container } of mounted) {
      await act(async () => root.unmount());
      container.remove();
    }
    mounted = [];
    const off = await mount({ allowRoomPick: false });
    await tap(s.x, s.y);
    expect(off.store.getSnapshot().selection).toBeNull();
    expect(card()).toBeNull();
    expect(off.onRoomToggle).not.toHaveBeenCalled();
  });

  it('Test 6b: RoomCard mounted without onToggle renders nothing', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ root, container });
    await act(async () => {
      root.render(
        <RoomCard roomId="open" name="Open Bay" visible anchor={{ x: 100, y: 100 }} viewport={{ width: 800, height: 600 }} onClose={() => {}} />,
      );
    });
    expect(container.querySelector('[data-room-card]')).toBeNull();
    expect(container.innerHTML).toBe('');
  });
});
