/**
 * EditorInteractionLayer (Phase 42 plan 08, D-01, D-03, D-12, D-13, A7, A10, UI-4, T-42-13, T-42-14, T-42-15).
 *
 * WebGL does not exist in jsdom, so useThree is mocked with a REAL orthographic top-down camera and a real canvas
 * element, and drei Html renders its children inline. The ground raycast, the pick rules and the drop verdict are
 * the real modules, so a layer that forgets the ship root fails the rotated-deck cases.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as THREE from 'three';
import type { GridRoom } from '@/types/encounterMap';

const state: {
  gl: { domElement: HTMLCanvasElement };
  camera: THREE.OrthographicCamera;
  size: { width: number; height: number };
  invalidate: () => void;
  /** The latest `useFrame` callback the layer registered; a test runs a frame by calling it. */
  frame: (() => void) | null;
} = {
  gl: { domElement: document.createElement('canvas') },
  camera: new THREE.OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 100),
  size: { width: 800, height: 600 },
  invalidate: vi.fn(),
  frame: null,
};

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
  useFrame: (cb: () => void) => {
    state.frame = cb;
  },
}));
vi.mock('@react-three/drei', () => ({
  Html: ({ children }: { children?: ReactNode }) => <div data-testid="html">{children}</div>,
}));

import { createDragLock } from '../../camera/dragLock';
import { ROOM_T, shipRootRotationY, type Centre } from '../../scene/contract';
import type { DoorAnchor } from '../../scene/buildEncounterContent';
import { poiColour, type PoiAnchor } from '../../scene/overlayContent';
import { projectToScreen } from '../../ui/ScenePicker';
import { doorIconSpec } from '../../scene/generate/doorIcons';
import { createEditorHighlight, createEditorParseSignal, type EditorParseSignal } from '../editorSignals';
import { roomLabelAnchors, type LabelAnchor } from '../../ui/labelAnchors';
import { EditorInteractionLayer, type EditorInteractionLayerProps } from '../EditorInteractionLayer';
import type { DoorWall } from '@/components/domain/encounter/doors/doorWall';

/** An asymmetric ship centre, so a layer that ignores it reports the wrong cell. */
const CENTRE: Centre = { cx: 5, cy: 2 };
const ROOMS: GridRoom[] = [
  { id: 'r1', name: 'Room One', rects: [{ x: 3, y: 0, w: 4, h: 3 }] } as GridRoom,
  { id: 'r2', name: 'Room Two', rects: [{ x: 8, y: 0, w: 4, h: 3 }] } as GridRoom,
];
const DECAL_Y = ROOM_T + 0.03;
/** The real label anchors of the two rooms, as the label layer is given them. */
const LABELS: LabelAnchor[] = roomLabelAnchors(ROOMS, CENTRE, () => 0, { presentRoomIds: null, roomVisibility: {} });
/** A label anchor at a grid point with a short text (a narrow box), for the overlap cases. */
const labelAt = (id: string, gx: number, gy: number, text = 'AAAA'): LabelAnchor => ({
  id,
  text,
  position: [gx - CENTRE.cx, ROOM_T + 0.02, gy - CENTRE.cy],
  ghost: false,
});

const poi = (id: string, gx: number, gy: number, type: PoiAnchor['poi']['type'] = 'item'): PoiAnchor => ({
  id,
  position: [gx - CENTRE.cx, DECAL_Y, gy - CENTRE.cy],
  ghost: false,
  poi: { id, type, room: 'r1', position: { x: gx, y: gy }, name: id, icon: 'marker' },
});
const door = (id: string, gx: number, gy: number): DoorAnchor => ({
  id,
  position: [gx - CENTRE.cx, 0.5, gy - CENTRE.cy],
  status: 'CLOSED',
  doorType: undefined,
  roomIds: [],
});

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  const cam = state.camera;
  cam.zoom = 1;
  cam.up.set(0, 0, -1);
  cam.position.set(0, 20, 0);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  state.frame = null;
  state.gl.domElement.remove();
  vi.useRealTimers();
});

function rootFor(deg: number): THREE.Group {
  const g = new THREE.Group();
  g.rotation.y = shipRootRotationY(deg);
  g.updateMatrixWorld(true);
  return g;
}

/** Canvas CSS px of a ship-root-local point, seen through `root`. */
function screenOfLocal(root: THREE.Object3D, p: [number, number, number]): { x: number; y: number } {
  root.updateMatrixWorld(true);
  const s = projectToScreen(root.localToWorld(new THREE.Vector3(...p)), state.camera, state.size);
  if (!s) throw new Error('point is off screen');
  return s;
}
/** Canvas CSS px of the middle of a grid cell on the slab top. */
const cellScreen = (root: THREE.Object3D, x: number, y: number) =>
  screenOfLocal(root, [x + 0.5 - CENTRE.cx, ROOM_T, y + 0.5 - CENTRE.cy]);
/** Canvas CSS px of a POI anchor. */
const poiScreen = (root: THREE.Object3D, p: PoiAnchor) => screenOfLocal(root, p.position);

function fire(
  type: string,
  init: { x?: number; y?: number; pointerId?: number; t?: number; key?: string; isPrimary?: boolean; button?: number },
  target: EventTarget = state.gl.domElement,
) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(ev, {
    clientX: { value: init.x ?? 0 },
    clientY: { value: init.y ?? 0 },
    timeStamp: { value: init.t ?? 0 },
    pointerId: { value: init.pointerId ?? 1 },
    isPrimary: { value: init.isPrimary },
    button: { value: init.button ?? 0 },
    key: { value: init.key },
  });
  target.dispatchEvent(ev);
  return ev;
}

interface Harness {
  props: EditorInteractionLayerProps;
  container: HTMLDivElement;
  lock: ReturnType<typeof createDragLock>;
  onPoiDrop: ReturnType<typeof vi.fn>;
  onPick: ReturnType<typeof vi.fn>;
  onFloorAdd: ReturnType<typeof vi.fn>;
  highlight: ReturnType<typeof createEditorHighlight>;
  rerender(patch?: Partial<EditorInteractionLayerProps>): Promise<void>;
  unmount(): Promise<void>;
  ghost(): HTMLElement | null;
  marker(): SVGPolygonElement | null;
  ring(): HTMLElement | null;
}

async function mountLayer(patch: Partial<EditorInteractionLayerProps> = {}): Promise<Harness> {
  document.body.appendChild(state.gl.domElement);
  const lock = createDragLock();
  const onPoiDrop = vi.fn((_id: string, _cell: { x: number; y: number }) => true);
  const onPick = vi.fn((_kind: 'door' | 'poi' | 'room', _id: string) => {});
  const onFloorAdd = vi.fn((_cell: { x: number; y: number }): string | null => 'poi_new');
  const highlight = createEditorHighlight();
  const props: EditorInteractionLayerProps = {
    root: { current: rootFor(0) },
    doors: [],
    pois: [poi('p1', 4, 1)],
    rooms: ROOMS,
    labels: LABELS,
    deckId: 'd1',
    centre: CENTRE,
    floorY: 0,
    dragLock: lock,
    viewKey: 'top-down:0:d1',
    reducedMotion: true,
    ...patch,
    editor: { onPoiDrop, onPick, onFloorAdd, highlight, ...patch.editor },
  };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const render = (p: EditorInteractionLayerProps) => act(async () => root.render(<EditorInteractionLayer {...p} />));
  await render(props);
  const harness: Harness = {
    props,
    container,
    lock,
    onPoiDrop,
    onPick,
    onFloorAdd,
    highlight,
    async rerender(next = {}) {
      harness.props = { ...harness.props, ...next };
      await render(harness.props);
    },
    async unmount() {
      await act(async () => root.unmount());
      mounted = mounted.filter((m) => m.root !== root);
      container.remove();
    },
    ghost: () => container.querySelector<HTMLElement>('[data-editor-ghost]'),
    marker: () => container.querySelector<SVGPolygonElement>('[data-editor-marker]'),
    ring: () => container.querySelector<HTMLElement>('[data-editor-ring]'),
  };
  return harness;
}

/** The screen centre of the ghost ring, from its translate(x, y) (the ring is 24 px wide). */
function ghostCentre(h: Harness): { x: number; y: number } | null {
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(h.ghost()?.style.transform ?? '');
  return m ? { x: Number(m[1]) + 12, y: Number(m[2]) + 12 } : null;
}

const visible = (el: HTMLElement | SVGElement | null) => !!el && el.style.display !== 'none';

/** Press the POI, move 20 px away (the drag starts) and on to `to`. */
function dragTo(h: Harness, p: PoiAnchor, to: { x: number; y: number }, pointerId = 1) {
  const from = poiScreen(h.props.root.current!, p);
  fire('pointerdown', { ...from, pointerId });
  fire('pointermove', { x: from.x + 20, y: from.y, pointerId });
  fire('pointermove', { ...to, pointerId });
}

describe('EditorInteractionLayer: the press and the lock (D-01, T-42-13)', () => {
  it('takes the drag lock synchronously inside the capture-phase press, before a later handler runs', async () => {
    const h = await mountLayer();
    let lockedWhenCanvasSawIt: boolean | null = null;
    const probe = () => {
      lockedWhenCanvasSawIt = h.lock.isLocked();
    };
    state.gl.domElement.addEventListener('pointerdown', probe);
    const at = poiScreen(h.props.root.current!, h.props.pois[0]);
    fire('pointerdown', at);
    state.gl.domElement.removeEventListener('pointerdown', probe);
    expect(lockedWhenCanvasSawIt).toBe(true);
    expect(h.lock.isLocked()).toBe(true);
  });

  it('a press on bare floor takes no lock, so the camera pans', async () => {
    const h = await mountLayer();
    fire('pointerdown', cellScreen(h.props.root.current!, 5, 1));
    expect(h.lock.isLocked()).toBe(false);
    fire('pointermove', { x: 300, y: 300 });
    fire('pointerup', { x: 300, y: 300 });
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a press on a door with no draggable wall takes no lock, and a door wins over the POI under it', async () => {
    const h = await mountLayer({ doors: [door('d1', 4, 1)] });
    const at = poiScreen(h.props.root.current!, h.props.pois[0]);
    fire('pointerdown', at);
    expect(h.lock.isLocked()).toBe(false);
    fire('pointermove', { x: at.x + 40, y: at.y });
    fire('pointerup', { x: at.x + 40, y: at.y });
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a press on a POI far from a door still locks (the door is not under the press)', async () => {
    const h = await mountLayer({ doors: [door('d1', 11, 2)] });
    fire('pointerdown', poiScreen(h.props.root.current!, h.props.pois[0]));
    expect(h.lock.isLocked()).toBe(true);
  });

  it('captures the pointer and releases the capture when the press ends', async () => {
    const capture = vi.fn();
    const release = vi.fn();
    Object.assign(state.gl.domElement, { setPointerCapture: capture, releasePointerCapture: release, hasPointerCapture: () => true });
    const h = await mountLayer();
    const at = poiScreen(h.props.root.current!, h.props.pois[0]);
    fire('pointerdown', { ...at, pointerId: 7 });
    expect(capture).toHaveBeenCalledWith(7);
    fire('pointerup', { ...at, pointerId: 7 });
    expect(release).toHaveBeenCalledWith(7);
  });
});

describe('EditorInteractionLayer: the drag and the drop (D-01, D-03, UI-4)', () => {
  it('a move under 5 px starts nothing visible and a release is not a drop', async () => {
    const h = await mountLayer();
    const at = poiScreen(h.props.root.current!, h.props.pois[0]);
    fire('pointerdown', at);
    fire('pointermove', { x: at.x + 3, y: at.y + 1 });
    expect(visible(h.ghost())).toBe(false);
    expect(visible(h.marker())).toBe(false);
    fire('pointerup', { x: at.x + 3, y: at.y + 1 });
    expect(h.onPoiDrop).not.toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);
  });

  it('a move of 5 px starts the drag: the ghost follows the pointer and the marker outlines the cell under it', async () => {
    const h = await mountLayer();
    const root = h.props.root.current!;
    const to = cellScreen(root, 5, 1);
    dragTo(h, h.props.pois[0], to);
    expect(visible(h.ghost())).toBe(true);
    expect(ghostCentre(h)!.x).toBeCloseTo(to.x, 0);
    expect(ghostCentre(h)!.y).toBeCloseTo(to.y, 0);
    expect(visible(h.marker())).toBe(true);
    const nums = h.marker()!.getAttribute('points')!.split(/[ ,]+/).map(Number);
    expect(nums).toHaveLength(8);
    expect(nums.every(Number.isFinite)).toBe(true);
    // The valid marker is solid teal; it is a room cell.
    expect(h.marker()!.getAttribute('stroke')).toBe('#7ab8b8');
    expect(h.marker()!.getAttribute('stroke-dasharray')).toBeNull();
    expect(h.lock.isLocked()).toBe(true);
  });

  it('a release over a room cell calls onPoiDrop exactly once with the integer cell and unlocks', async () => {
    const h = await mountLayer();
    const to = cellScreen(h.props.root.current!, 6, 1);
    dragTo(h, h.props.pois[0], to);
    fire('pointerup', to);
    expect(h.onPoiDrop).toHaveBeenCalledTimes(1);
    expect(h.onPoiDrop).toHaveBeenCalledWith('p1', { x: 6, y: 1 });
    expect(h.lock.isLocked()).toBe(false);
    // The listeners are gone: a second release changes nothing.
    fire('pointerup', to);
    expect(h.onPoiDrop).toHaveBeenCalledTimes(1);
  });

  it('shows the refused marker (dashed, red) over a cell outside every room, and a release does not call onPoiDrop', async () => {
    const h = await mountLayer();
    const to = cellScreen(h.props.root.current!, 0, 0);
    dragTo(h, h.props.pois[0], to);
    expect(h.marker()!.getAttribute('stroke')).toBe('#8b5555');
    expect(h.marker()!.getAttribute('stroke-dasharray')).not.toBeNull();
    fire('pointerup', to);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);
  });

  it('a drop on the POI own cell is no change: onPoiDrop is not called', async () => {
    const h = await mountLayer();
    const to = cellScreen(h.props.root.current!, 4, 1);
    dragTo(h, h.props.pois[0], to);
    fire('pointerup', to);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);
  });

  it.each([0, 90, 270])(
    'on a deck rotated %i degrees a release over the projected centre of cell (6, 1) reports that deck cell (A7, T-42-19)',
    async (deg) => {
      const root = rootFor(deg);
      const h = await mountLayer({ root: { current: root } });
      const to = cellScreen(root, 6, 1);
      dragTo(h, h.props.pois[0], to);
      fire('pointerup', to);
      expect(h.onPoiDrop).toHaveBeenCalledTimes(1);
      expect(h.onPoiDrop).toHaveBeenCalledWith('p1', { x: 6, y: 1 });
    },
  );
});

describe('EditorInteractionLayer: every exit path releases the lock and calls nothing (T-42-13)', () => {
  async function startDrag() {
    const h = await mountLayer();
    const to = cellScreen(h.props.root.current!, 6, 1);
    dragTo(h, h.props.pois[0], to);
    expect(h.lock.isLocked()).toBe(true);
    return { h, to };
  }

  it('Escape ends the drag with no callback and no ghost', async () => {
    const { h, to } = await startDrag();
    fire('keydown', { key: 'Escape' }, window);
    expect(h.lock.isLocked()).toBe(false);
    expect(visible(h.ghost())).toBe(false);
    fire('pointerup', to);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a pointer cancel ends the drag', async () => {
    const { h, to } = await startDrag();
    fire('pointercancel', { pointerId: 1 });
    expect(h.lock.isLocked()).toBe(false);
    fire('pointerup', to);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a second pointer ends the drag (it would be a pinch with the camera locked)', async () => {
    const { h, to } = await startDrag();
    fire('pointerdown', { x: 10, y: 10, pointerId: 2, isPrimary: false });
    expect(h.lock.isLocked()).toBe(false);
    fire('pointerup', to);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a pointer event of another pointer does not move or end the drag', async () => {
    const { h, to } = await startDrag();
    fire('pointerup', { ...to, pointerId: 9 });
    expect(h.lock.isLocked()).toBe(true);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it.each([
    ['camera mode', { viewKey: 'orbit:0:d1' }],
    ['yaw', { viewKey: 'top-down:90:d1' }],
    ['deck id', { viewKey: 'top-down:0:d2' }],
    ['ship centre', { centre: { cx: 6, cy: 2 } }],
  ] as [string, Partial<EditorInteractionLayerProps>][])('a change of the %s mid-drag cancels with no callback (A10)', async (_name, patch) => {
    const { h, to } = await startDrag();
    await h.rerender(patch);
    expect(h.lock.isLocked()).toBe(false);
    expect(visible(h.ghost())).toBe(false);
    fire('pointerup', to);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('an unrelated prop change mid-drag does not cancel it', async () => {
    const { h, to } = await startDrag();
    await h.rerender({ pois: [poi('p1', 4, 1), poi('p2', 9, 1)] });
    expect(h.lock.isLocked()).toBe(true);
    fire('pointerup', to);
    expect(h.onPoiDrop).toHaveBeenCalledTimes(1);
  });

  it('unmounting mid-drag releases the lock and removes the listeners', async () => {
    const { h, to } = await startDrag();
    await h.unmount();
    expect(h.lock.isLocked()).toBe(false);
    fire('pointerup', to);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('the drop calls the latest handler, not the one from the first render', async () => {
    const h = await mountLayer();
    const later = vi.fn(() => true);
    await h.rerender({ editor: { onPoiDrop: later } });
    const to = cellScreen(h.props.root.current!, 6, 1);
    dragTo(h, h.props.pois[0], to);
    fire('pointerup', to);
    expect(later).toHaveBeenCalledTimes(1);
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });
});

describe('EditorInteractionLayer: the ghost after a drop (D-12, D-13, UI-4)', () => {
  /** Fake the frame loop and the clock the layer reads; set up AFTER mounting so React's act is not starved. */
  const clock = () => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
  const FRAME = 17;

  /** Mount with motion allowed and a controllable parse signal; the drop handler is `onPoiDrop`. */
  async function mountWithSignal(result: boolean | (() => boolean) = true) {
    const signal = createEditorParseSignal();
    const onPoiDrop = vi.fn((_id: string, _cell: { x: number; y: number }) => (typeof result === 'function' ? result() : result));
    const h = await mountLayer({ reducedMotion: false, editor: { onPoiDrop, parseSignal: signal } });
    clock();
    return { h, signal, onPoiDrop };
  }

  /** Drag p1 from its decal to (cellX, cellY) and release; returns the press and release screen points. */
  function dropAt(h: Harness, cellX: number, cellY: number) {
    const root = h.props.root.current!;
    const press = poiScreen(root, h.props.pois[0]);
    const to = cellScreen(root, cellX, cellY);
    dragTo(h, h.props.pois[0], to);
    fire('pointerup', to);
    return { press, to };
  }

  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  it('a drop outside every room slides the ghost home over 200 ms and removes it; the lock is released at pointer-up', async () => {
    const { h, onPoiDrop } = await mountWithSignal();
    const { press, to } = dropAt(h, 0, 0);
    expect(h.lock.isLocked()).toBe(false);
    expect(onPoiDrop).not.toHaveBeenCalled();
    expect(visible(h.ghost())).toBe(true);
    expect(visible(h.marker())).toBe(false);

    vi.advanceTimersByTime(100);
    const mid = ghostCentre(h)!;
    expect(dist(mid, press)).toBeLessThan(dist(to, press));
    expect(dist(mid, press)).toBeGreaterThan(1);
    expect(visible(h.ghost())).toBe(true);

    vi.advanceTimersByTime(200 + FRAME);
    expect(visible(h.ghost())).toBe(false);
  });

  it('a drop the handler refuses (false) slides home the same way and the callback was made once', async () => {
    const { h, onPoiDrop } = await mountWithSignal(false);
    const { press, to } = dropAt(h, 6, 1);
    expect(onPoiDrop).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(100);
    expect(dist(ghostCentre(h)!, press)).toBeLessThan(dist(to, press));
    vi.advanceTimersByTime(200 + FRAME);
    expect(visible(h.ghost())).toBe(false);
  });

  it('a handler that throws is a refusal: the ghost slides home instead of hanging', async () => {
    const { h } = await mountWithSignal(() => {
      throw new Error('boom');
    });
    dropAt(h, 6, 1);
    vi.advanceTimersByTime(200 + 2 * FRAME);
    expect(visible(h.ghost())).toBe(false);
  });

  it('an applied drop holds the ghost at the written grid point until the re-parse lands, then removes it after two frames', async () => {
    const { h, signal } = await mountWithSignal(true);
    const root = h.props.root.current!;
    dropAt(h, 6, 1);
    // The written position is the integer grid point (6, 1), where the decal will be drawn (A12), not the cell centre.
    const written = screenOfLocal(root, [6 - CENTRE.cx, ROOM_T, 1 - CENTRE.cy]);
    expect(ghostCentre(h)!.x).toBeCloseTo(written.x, 0);
    expect(ghostCentre(h)!.y).toBeCloseTo(written.y, 0);

    vi.advanceTimersByTime(900);
    expect(visible(h.ghost())).toBe(true);

    act(() => signal.publish(true));
    expect(visible(h.ghost())).toBe(true);
    vi.advanceTimersByTime(FRAME);
    expect(visible(h.ghost())).toBe(true);
    vi.advanceTimersByTime(FRAME + 1);
    expect(visible(h.ghost())).toBe(false);
  });

  it('an applied drop followed by a FAILED parse slides the ghost home', async () => {
    const { h, signal } = await mountWithSignal(true);
    const { press } = dropAt(h, 6, 1);
    const held = ghostCentre(h)!;
    vi.advanceTimersByTime(300);
    signal.publish(false);
    expect(visible(h.ghost())).toBe(true);
    vi.advanceTimersByTime(100);
    expect(dist(ghostCentre(h)!, press)).toBeLessThan(dist(held, press));
    vi.advanceTimersByTime(200 + FRAME);
    expect(visible(h.ghost())).toBe(false);
  });

  it('with no signal the hold is released at 1000 ms (HOLD_SAFETY_MS)', async () => {
    const { h } = await mountWithSignal(true);
    dropAt(h, 6, 1);
    vi.advanceTimersByTime(990 - FRAME);
    expect(visible(h.ghost())).toBe(true);
    vi.advanceTimersByTime(FRAME * 2 + 20);
    expect(visible(h.ghost())).toBe(false);
  });

  it('a parse that landed inside the drop call is still seen (the revision is read before the call)', async () => {
    const signal = createEditorParseSignal();
    const onPoiDrop = vi.fn(() => {
      signal.publish(true);
      return true;
    });
    const h = await mountLayer({ reducedMotion: false, editor: { onPoiDrop, parseSignal: signal } });
    clock();
    dropAt(h, 6, 1);
    vi.advanceTimersByTime(FRAME * 2 + 5);
    expect(visible(h.ghost())).toBe(false);
  });

  it('a parse older than the drop does not release the hold', async () => {
    const signal = createEditorParseSignal();
    signal.publish(true);
    const onPoiDrop = vi.fn(() => true);
    const h = await mountLayer({ reducedMotion: false, editor: { onPoiDrop, parseSignal: signal } });
    clock();
    dropAt(h, 6, 1);
    vi.advanceTimersByTime(FRAME * 4);
    expect(visible(h.ghost())).toBe(true);
  });

  it('reduced motion makes every slide instant', async () => {
    const signal: EditorParseSignal = createEditorParseSignal();
    const refused = await mountLayer({ reducedMotion: true, editor: { onPoiDrop: vi.fn(() => true), parseSignal: signal } });
    dropAt(refused, 0, 0);
    expect(visible(refused.ghost())).toBe(false);
    await refused.unmount();

    const failed = await mountLayer({ reducedMotion: true, editor: { onPoiDrop: vi.fn(() => true), parseSignal: signal } });
    clock();
    dropAt(failed, 6, 1);
    expect(visible(failed.ghost())).toBe(true);
    signal.publish(false);
    expect(visible(failed.ghost())).toBe(false);
  });

  it('a new press while a ghost is held removes it at once', async () => {
    const { h } = await mountWithSignal(true);
    dropAt(h, 6, 1);
    expect(visible(h.ghost())).toBe(true);
    fire('pointerdown', cellScreen(h.props.root.current!, 5, 2));
    expect(visible(h.ghost())).toBe(false);
  });

  it('a cancel during the drag removes the ghost at once, with no slide', async () => {
    const { h } = await mountWithSignal(true);
    const to = cellScreen(h.props.root.current!, 6, 1);
    dragTo(h, h.props.pois[0], to);
    fire('keydown', { key: 'Escape' }, window);
    expect(visible(h.ghost())).toBe(false);
  });

  it('a view change while a ghost is held removes it', async () => {
    const { h } = await mountWithSignal(true);
    dropAt(h, 6, 1);
    await h.rerender({ viewKey: 'top-down:0:d2' });
    expect(visible(h.ghost())).toBe(false);
  });

  it('unsubscribes from the parse signal when the hold ends and on unmount', async () => {
    const signal = createEditorParseSignal();
    // Every subscription gets its own unsubscribe spy: the layer holds one for the highlight (plan 09) from mount on,
    // and the ghost hold takes another for as long as it waits for the re-parse.
    const unsubscribes: ReturnType<typeof vi.fn>[] = [];
    const subscribe = vi.spyOn(signal, 'subscribe').mockImplementation(() => {
      const off = vi.fn();
      unsubscribes.push(off);
      return off;
    });
    const h = await mountLayer({ reducedMotion: false, editor: { onPoiDrop: vi.fn(() => true), parseSignal: signal } });
    clock();
    const beforeDrop = subscribe.mock.calls.length;
    dropAt(h, 6, 1);
    expect(subscribe.mock.calls.length).toBe(beforeDrop + 1);
    const holdOff = unsubscribes[unsubscribes.length - 1];
    expect(holdOff).not.toHaveBeenCalled();
    await h.unmount();
    expect(holdOff).toHaveBeenCalledTimes(1);
    expect(unsubscribes.every((off) => off.mock.calls.length >= 1)).toBe(true);
  });

  it('the ghost takes the colour of the POI type it stands for', async () => {
    const h = await mountLayer({ pois: [poi('p1', 4, 1, 'hazard')] });
    const to = cellScreen(h.props.root.current!, 6, 1);
    dragTo(h, h.props.pois[0], to);
    const reference = document.createElement('div');
    reference.style.borderColor = poiColour('hazard');
    expect(h.ghost()!.style.borderColor).toBe(reference.style.borderColor);
    expect(h.ghost()!.style.borderColor).not.toBe('');
  });
});

/** Press and release at one place (or at `to`), `dt` ms apart: the shape of a tap or a short stroke. */
function tap(at: { x: number; y: number }, opts: { dt?: number; to?: { x: number; y: number }; pointerId?: number } = {}) {
  const { dt = 100, to = at, pointerId = 1 } = opts;
  fire('pointerdown', { ...at, pointerId, t: 1000 });
  fire('pointermove', { ...to, pointerId, t: 1000 + dt / 2 });
  fire('pointerup', { ...to, pointerId, t: 1000 + dt });
}

/** The ring's box: centre from its translate and size, as the layer wrote them. */
function ringBox(h: Harness): { x: number; y: number; w: number; h: number } | null {
  const el = h.ring();
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el?.style.transform ?? '');
  if (!el || !m) return null;
  const w = parseFloat(el.style.width);
  const ht = parseFloat(el.style.height);
  return { x: Number(m[1]) + w / 2, y: Number(m[2]) + ht / 2, w, h: ht };
}

const labelScreen = (root: THREE.Object3D, l: LabelAnchor) => screenOfLocal(root, l.position);

describe('EditorInteractionLayer: pick and highlight (plan 09, D-11, UI-8, UI-9)', () => {
  it('a tap on a door with no draggable wall calls onPick once, marks the door, takes no lock and starts no drag', async () => {
    const h = await mountLayer({ doors: [door('d1', 11, 2)] });
    const at = screenOfLocal(h.props.root.current!, h.props.doors[0].position);
    fire('pointerdown', { ...at, t: 1000 });
    expect(h.lock.isLocked()).toBe(false);
    fire('pointerup', { ...at, t: 1080 });
    expect(h.onPick).toHaveBeenCalledTimes(1);
    expect(h.onPick).toHaveBeenCalledWith('door', 'd1');
    expect(h.highlight.get()).toEqual({ kind: 'door', id: 'd1' });
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a tap on a POI calls onPick once, marks the POI, and a tap is never a drop', async () => {
    const h = await mountLayer();
    const at = poiScreen(h.props.root.current!, h.props.pois[0]);
    tap(at);
    expect(h.onPick).toHaveBeenCalledTimes(1);
    expect(h.onPick).toHaveBeenCalledWith('poi', 'p1');
    expect(h.highlight.get()).toEqual({ kind: 'poi', id: 'p1' });
    expect(h.onPoiDrop).not.toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);
  });

  it('a tap on a drawn room label calls onPick with the room, marks it and takes no lock', async () => {
    const h = await mountLayer({ pois: [] });
    const at = labelScreen(h.props.root.current!, LABELS[0]);
    fire('pointerdown', { ...at, t: 1000 });
    expect(h.lock.isLocked()).toBe(false);
    fire('pointerup', { ...at, t: 1100 });
    expect(h.onPick).toHaveBeenCalledTimes(1);
    expect(h.onPick).toHaveBeenCalledWith('room', LABELS[0].id);
    expect(h.highlight.get()).toEqual({ kind: 'room', id: LABELS[0].id });
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a label press that moves 10 px or less is a pick; one that moves further is a pan and picks nothing', async () => {
    const h = await mountLayer({ pois: [] });
    const at = labelScreen(h.props.root.current!, LABELS[0]);
    tap(at, { to: { x: at.x + 9, y: at.y } });
    expect(h.onPick).toHaveBeenCalledTimes(1);
    tap(at, { to: { x: at.x + 14, y: at.y } });
    expect(h.onPick).toHaveBeenCalledTimes(1);
  });

  it('a press on a door with no draggable wall that moves 5 px or more is ignored', async () => {
    const h = await mountLayer({ doors: [door('d1', 11, 2)] });
    const at = screenOfLocal(h.props.root.current!, h.props.doors[0].position);
    tap(at, { to: { x: at.x + 8, y: at.y } });
    expect(h.onPick).not.toHaveBeenCalled();
    expect(h.highlight.get()).toBeNull();
    expect(h.onPoiDrop).not.toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);
  });

  it('a POI that is pressed and dragged away is not a pick', async () => {
    const h = await mountLayer();
    const root = h.props.root.current!;
    dragTo(h, h.props.pois[0], cellScreen(root, 0, 0));
    fire('pointerup', cellScreen(root, 0, 0));
    expect(h.onPick).not.toHaveBeenCalled();
    expect(h.highlight.get()).toBeNull();
  });

  it('with no onPick handler a tap still marks the element and nothing throws', async () => {
    const h = await mountLayer({ editor: { onPick: undefined } });
    tap(poiScreen(h.props.root.current!, h.props.pois[0]));
    expect(h.highlight.get()).toEqual({ kind: 'poi', id: 'p1' });
  });

  it('a throwing onPick leaves the element marked and the camera unlocked', async () => {
    const h = await mountLayer({
      editor: {
        onPick: () => {
          throw new Error('jump failed');
        },
      },
    });
    tap(poiScreen(h.props.root.current!, h.props.pois[0]));
    expect(h.highlight.get()).toEqual({ kind: 'poi', id: 'p1' });
    expect(h.lock.isLocked()).toBe(false);
  });

  describe('overlapping room labels (A15)', () => {
    // 'b' is 16 px right and 4 px below 'a' at zoom 1: the boxes overlap, so the y-ascending rule draws 'a' and culls 'b'.
    const OVERLAP = [labelAt('a', 4, 1), labelAt('b', 4.4, 1.1)];

    it('a tap at the hidden label anchor never picks the hidden room', async () => {
      const h = await mountLayer({ pois: [], labels: OVERLAP });
      tap(labelScreen(h.props.root.current!, OVERLAP[1]));
      expect(h.onPick.mock.calls.every(([kind, id]) => !(kind === 'room' && id === 'b'))).toBe(true);
      expect(h.highlight.get()?.id).not.toBe('b');
    });

    it('the drawn label is pickable at its own anchor', async () => {
      const h = await mountLayer({ pois: [], labels: OVERLAP });
      tap(labelScreen(h.props.root.current!, OVERLAP[0]));
      expect(h.onPick).toHaveBeenCalledWith('room', 'a');
    });

    it('once the camera separates the labels both are pickable', async () => {
      state.camera.zoom = 4;
      state.camera.updateProjectionMatrix();
      state.camera.updateMatrixWorld(true);
      const h = await mountLayer({ pois: [], labels: OVERLAP });
      tap(labelScreen(h.props.root.current!, OVERLAP[1]));
      expect(h.onPick).toHaveBeenLastCalledWith('room', 'b');
      tap(labelScreen(h.props.root.current!, OVERLAP[0]));
      expect(h.onPick).toHaveBeenLastCalledWith('room', 'a');
    });

    it('a label whose anchor is off the canvas has no proxy', async () => {
      // A wide box, so a proxy built for it would reach well onto the canvas.
      const far = labelAt('far', 15.5, 1, 'A WIDE ROOM NAME HERE');
      const h = await mountLayer({ pois: [], labels: [far] });
      const at = labelScreen(h.props.root.current!, far);
      expect(at.x).toBeGreaterThan(state.size.width);
      tap({ x: state.size.width - 20, y: at.y });
      expect(h.onPick).not.toHaveBeenCalled();
    });
  });

  describe('the ring (UI-8)', () => {
    const colourOf = (c: string) => {
      const ref = document.createElement('div');
      ref.style.borderColor = c;
      return ref.style.borderColor;
    };

    it('is a 2 px solid #7ab8b8 box, never amber, hidden until something is marked', async () => {
      const h = await mountLayer();
      expect(h.ring()).not.toBeNull();
      expect(visible(h.ring())).toBe(false);
      tap(poiScreen(h.props.root.current!, h.props.pois[0]));
      const ring = h.ring()!;
      expect(visible(ring)).toBe(true);
      expect(ring.style.borderStyle).toBe('solid');
      expect(ring.style.borderWidth).toBe('2px');
      expect(ring.style.borderColor).toBe(colourOf('#7ab8b8'));
      expect(ring.style.borderColor).not.toBe(colourOf('#8b7355'));
    });

    it('sits on a POI as a 44 px square centred on its anchor', async () => {
      const h = await mountLayer();
      const at = poiScreen(h.props.root.current!, h.props.pois[0]);
      tap(at);
      const box = ringBox(h)!;
      expect(box.w).toBe(44);
      expect(box.h).toBe(44);
      expect(box.x).toBeCloseTo(at.x, 0);
      expect(box.y).toBeCloseTo(at.y, 0);
    });

    it('takes the size of a room label proxy: the label box wide, at least 44 px tall', async () => {
      const h = await mountLayer({ pois: [], labels: [labelAt('a', 4, 1)] });
      tap(labelScreen(h.props.root.current!, h.props.labels[0]));
      const box = ringBox(h)!;
      expect(box.w).toBeCloseTo(4 * 8.2 + 8, 1);
      expect(box.h).toBe(44);
    });

    it('follows a camera pan on the next frame', async () => {
      const h = await mountLayer();
      const root = h.props.root.current!;
      tap(poiScreen(root, h.props.pois[0]));
      state.camera.position.set(1, 20, 0);
      state.camera.updateMatrixWorld(true);
      act(() => state.frame?.());
      const moved = poiScreen(root, h.props.pois[0]);
      const box = ringBox(h)!;
      expect(box.x).toBeCloseTo(moved.x, 0);
      expect(box.y).toBeCloseTo(moved.y, 0);
    });

    it('is hidden while the marked element has no anchor, and shows when the anchor appears', async () => {
      const h = await mountLayer({ pois: [] });
      act(() => h.highlight.set({ kind: 'poi', id: 'later' }));
      expect(visible(h.ring())).toBe(false);
      await h.rerender({ pois: [poi('later', 5, 1)] });
      expect(visible(h.ring())).toBe(true);
      expect(ringBox(h)!.x).toBeCloseTo(poiScreen(h.props.root.current!, h.props.pois[0]).x, 0);
    });

    it('a marked room label that the overlap rule hides has no ring until the labels separate', async () => {
      const OVERLAP = [labelAt('a', 4, 1), labelAt('b', 4.4, 1.1)];
      const h = await mountLayer({ pois: [], labels: OVERLAP });
      act(() => h.highlight.set({ kind: 'room', id: 'b' }));
      expect(visible(h.ring())).toBe(false);
      state.camera.zoom = 4;
      state.camera.updateProjectionMatrix();
      state.camera.updateMatrixWorld(true);
      act(() => state.frame?.());
      expect(visible(h.ring())).toBe(true);
      expect(ringBox(h)!.x).toBeCloseTo(labelScreen(h.props.root.current!, OVERLAP[1]).x, 0);
    });

    it('is a plain DOM box in the editor layer, so a press on it reaches the canvas (pointer events none)', async () => {
      const h = await mountLayer();
      expect(h.ring()!.style.pointerEvents).toBe('none');
    });
  });
});

describe('EditorInteractionLayer: the floor-tap add (plan 09, D-02, UI-4, UI-9, A7)', () => {
  // Cell (6, 2) is a room floor of r1 that no door, POI or label proxy covers.
  const CELL = { x: 6, y: 2 };

  it('a quick tap on bare floor inside a room calls onFloorAdd once with the integer cell and takes no lock', async () => {
    const h = await mountLayer();
    const at = cellScreen(h.props.root.current!, CELL.x, CELL.y);
    fire('pointerdown', { ...at, t: 1000 });
    expect(h.lock.isLocked()).toBe(false);
    fire('pointerup', { ...at, t: 1100 });
    expect(h.onFloorAdd).toHaveBeenCalledTimes(1);
    expect(h.onFloorAdd).toHaveBeenCalledWith(CELL);
    expect(h.onPick).not.toHaveBeenCalled();
    expect(h.onPoiDrop).not.toHaveBeenCalled();
  });

  it('a tap that drifts up to 10 px is still an add, at the cell of the press', async () => {
    const h = await mountLayer();
    const at = cellScreen(h.props.root.current!, CELL.x, CELL.y);
    tap(at, { dt: 120, to: { x: at.x + 7, y: at.y + 2 } });
    expect(h.onFloorAdd).toHaveBeenCalledTimes(1);
    expect(h.onFloorAdd).toHaveBeenCalledWith(CELL);
  });

  it('a slow tap (300 ms or more) adds nothing', async () => {
    const h = await mountLayer();
    tap(cellScreen(h.props.root.current!, CELL.x, CELL.y), { dt: 300 });
    tap(cellScreen(h.props.root.current!, CELL.x, CELL.y), { dt: 900 });
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('a held press that moved 5 to 10 px adds nothing', async () => {
    const h = await mountLayer();
    const at = cellScreen(h.props.root.current!, CELL.x, CELL.y);
    tap(at, { dt: 700, to: { x: at.x + 8, y: at.y } });
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('a pan of more than 10 px adds nothing', async () => {
    const h = await mountLayer();
    const at = cellScreen(h.props.root.current!, CELL.x, CELL.y);
    tap(at, { dt: 100, to: { x: at.x + 30, y: at.y } });
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('a tap outside every room adds nothing', async () => {
    const h = await mountLayer();
    tap(cellScreen(h.props.root.current!, 0, 0));
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('a tap on a cell of the gap between two rooms adds nothing', async () => {
    const h = await mountLayer();
    tap(cellScreen(h.props.root.current!, 7, 2));
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it.each([0, 90, 180, 270])('on a deck rotated %i degrees a tap at the projected centre of cell (6, 2) reports that deck cell (A7)', async (deg) => {
    const root = rootFor(deg);
    const h = await mountLayer({ root: { current: root } });
    tap(cellScreen(root, CELL.x, CELL.y));
    expect(h.onFloorAdd).toHaveBeenCalledTimes(1);
    expect(h.onFloorAdd).toHaveBeenCalledWith(CELL);
  });

  it('a second finger during a floor press cancels it (a pinch is not a tap)', async () => {
    const h = await mountLayer();
    const at = cellScreen(h.props.root.current!, CELL.x, CELL.y);
    fire('pointerdown', { ...at, pointerId: 1, t: 1000 });
    fire('pointerdown', { x: at.x + 50, y: at.y, pointerId: 2, isPrimary: false, t: 1010 });
    fire('pointerup', { ...at, pointerId: 1, t: 1100 });
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('a pointer cancel ends the floor press without an add', async () => {
    const h = await mountLayer();
    const at = cellScreen(h.props.root.current!, CELL.x, CELL.y);
    fire('pointerdown', { ...at, t: 1000 });
    fire('pointercancel', { ...at, t: 1050 });
    fire('pointerup', { ...at, t: 1100 });
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('a press on an element other than the canvas (a button laid over it) is not a floor press', async () => {
    const h = await mountLayer();
    const at = cellScreen(h.props.root.current!, CELL.x, CELL.y);
    const button = document.createElement('button');
    document.body.appendChild(button);
    fire('pointerdown', { ...at, t: 1000 }, button);
    fire('pointerup', { ...at, t: 1100 });
    button.remove();
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('with no onFloorAdd handler a floor tap does nothing and nothing throws', async () => {
    const h = await mountLayer({ editor: { onFloorAdd: undefined } });
    expect(() => tap(cellScreen(h.props.root.current!, CELL.x, CELL.y))).not.toThrow();
  });

  it('a throwing onFloorAdd is swallowed and marks nothing', async () => {
    const h = await mountLayer({
      editor: {
        onFloorAdd: () => {
          throw new Error('no editor');
        },
      },
    });
    expect(() => tap(cellScreen(h.props.root.current!, CELL.x, CELL.y))).not.toThrow();
    expect(h.highlight.get()).toBeNull();
  });

  it('marks the POI whose id onFloorAdd returns', async () => {
    const h = await mountLayer();
    tap(cellScreen(h.props.root.current!, CELL.x, CELL.y));
    expect(h.highlight.get()).toEqual({ kind: 'poi', id: 'poi_new' });
  });

  it('a null return marks nothing and leaves an earlier mark alone', async () => {
    const h = await mountLayer({ editor: { onFloorAdd: vi.fn(() => null) } });
    act(() => h.highlight.set({ kind: 'door', id: 'd1' }));
    tap(cellScreen(h.props.root.current!, CELL.x, CELL.y));
    expect(h.highlight.get()).toEqual({ kind: 'door', id: 'd1' });
  });

  it('a just-added POI with no anchor yet is hidden, not cleared', async () => {
    const h = await mountLayer();
    tap(cellScreen(h.props.root.current!, CELL.x, CELL.y));
    expect(h.highlight.get()).toEqual({ kind: 'poi', id: 'poi_new' });
    expect(visible(h.ring())).toBe(false);
  });
});

describe('EditorInteractionLayer: the highlight lifetime (plan 09, UI-SPEC Open Item 8, UI-8)', () => {
  const marked = { kind: 'poi', id: 'p1' } as const;

  it('a quick click on bare space outside every room clears the highlight', async () => {
    const h = await mountLayer();
    act(() => h.highlight.set(marked));
    tap(cellScreen(h.props.root.current!, 0, 0));
    expect(h.highlight.get()).toBeNull();
    expect(h.onFloorAdd).not.toHaveBeenCalled();
  });

  it('a pan that moves over 10 px over bare space does not clear it', async () => {
    const h = await mountLayer();
    act(() => h.highlight.set(marked));
    const at = cellScreen(h.props.root.current!, 0, 0);
    tap(at, { dt: 100, to: { x: at.x + 40, y: at.y } });
    expect(h.highlight.get()).toEqual(marked);
  });

  it('a slow press on bare space outside every room does not clear it', async () => {
    const h = await mountLayer();
    act(() => h.highlight.set(marked));
    tap(cellScreen(h.props.root.current!, 0, 0), { dt: 800 });
    expect(h.highlight.get()).toEqual(marked);
  });

  it('a new pick replaces the mark', async () => {
    const h = await mountLayer({ doors: [door('d1', 11, 2)] });
    act(() => h.highlight.set(marked));
    tap(screenOfLocal(h.props.root.current!, h.props.doors[0].position));
    expect(h.highlight.get()).toEqual({ kind: 'door', id: 'd1' });
  });

  describe('Escape (T-42-20)', () => {
    it('with no drag in progress clears the highlight', async () => {
      const h = await mountLayer();
      act(() => h.highlight.set(marked));
      fire('keydown', { key: 'Escape' }, window);
      expect(h.highlight.get()).toBeNull();
    });

    it('other keys do not clear it', async () => {
      const h = await mountLayer();
      act(() => h.highlight.set(marked));
      fire('keydown', { key: 'Enter' }, window);
      fire('keydown', { key: 'a' }, window);
      expect(h.highlight.get()).toEqual(marked);
    });

    const editables: [string, () => HTMLElement][] = [
      ['a textarea (Monaco own input)', () => document.createElement('textarea')],
      ['an input', () => document.createElement('input')],
      ['a select', () => document.createElement('select')],
      [
        'a contenteditable element',
        () => {
          const el = document.createElement('div');
          el.setAttribute('contenteditable', 'true');
          return el;
        },
      ],
      [
        'a child of a contenteditable element',
        () => {
          const outer = document.createElement('div');
          outer.setAttribute('contenteditable', '');
          const inner = document.createElement('span');
          outer.appendChild(inner);
          document.body.appendChild(outer);
          return inner;
        },
      ],
    ];
    it.each(editables)('typed in %s it is ignored: the highlight stays and the event is left alone', async (_name, make) => {
      const h = await mountLayer();
      act(() => h.highlight.set(marked));
      const target = make();
      if (!target.isConnected) document.body.appendChild(target);
      const ev = fire('keydown', { key: 'Escape' }, target);
      expect(h.highlight.get()).toEqual(marked);
      expect(ev.defaultPrevented).toBe(false);
      expect(ev.cancelBubble).toBe(false);
      (target.closest('[contenteditable]') ?? target).remove();
    });

    it('a contenteditable="false" element is not editable: Escape there clears', async () => {
      const h = await mountLayer();
      act(() => h.highlight.set(marked));
      const el = document.createElement('div');
      el.setAttribute('contenteditable', 'false');
      document.body.appendChild(el);
      fire('keydown', { key: 'Escape' }, el);
      el.remove();
      expect(h.highlight.get()).toBeNull();
    });

    it('never calls preventDefault or stopPropagation, even when it clears', async () => {
      const h = await mountLayer();
      act(() => h.highlight.set(marked));
      const ev = fire('keydown', { key: 'Escape' }, window);
      expect(ev.defaultPrevented).toBe(false);
      expect(ev.cancelBubble).toBe(false);
    });

    it('during a drag cancels the drag only and leaves the highlight', async () => {
      const h = await mountLayer();
      act(() => h.highlight.set({ kind: 'door', id: 'd1' }));
      dragTo(h, h.props.pois[0], cellScreen(h.props.root.current!, 6, 1));
      expect(h.lock.isLocked()).toBe(true);
      fire('keydown', { key: 'Escape' }, window);
      expect(h.lock.isLocked()).toBe(false);
      expect(h.highlight.get()).toEqual({ kind: 'door', id: 'd1' });
      // With the drag over, the next Escape clears it.
      fire('keydown', { key: 'Escape' }, window);
      expect(h.highlight.get()).toBeNull();
    });

    it('the listener is removed on unmount', async () => {
      const h = await mountLayer();
      act(() => h.highlight.set(marked));
      const removed = vi.spyOn(window, 'removeEventListener');
      await h.unmount();
      expect(removed.mock.calls.some(([type]) => type === 'keydown')).toBe(true);
      removed.mockRestore();
      h.highlight.set(marked);
      fire('keydown', { key: 'Escape' }, window);
      expect(h.highlight.get()).toEqual(marked);
    });
  });

  it('clears on a deck change and not on a rerender of the same deck', async () => {
    const h = await mountLayer();
    act(() => h.highlight.set(marked));
    await h.rerender({ deckId: 'd1' });
    expect(h.highlight.get()).toEqual(marked);
    await h.rerender({ deckId: 'd2', viewKey: 'top-down:0:d2' });
    expect(h.highlight.get()).toBeNull();
  });

  it('clears when the layer unmounts', async () => {
    const h = await mountLayer();
    act(() => h.highlight.set(marked));
    await h.unmount();
    expect(h.highlight.get()).toBeNull();
  });

  describe('after a parse that shows the element is gone', () => {
    const clock = () => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const FRAMES = 40;

    async function mountMarked(extra: Partial<EditorInteractionLayerProps> = {}) {
      const signal = createEditorParseSignal();
      const h = await mountLayer({ editor: { parseSignal: signal }, ...extra });
      act(() => h.highlight.set(marked));
      clock();
      return { h, signal };
    }

    it('a good parse after which the POI has no anchor clears the highlight', async () => {
      const { h, signal } = await mountMarked();
      await h.rerender({ pois: [] });
      act(() => signal.publish(true));
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toBeNull();
    });

    it('a good parse after which the element is still there keeps it', async () => {
      const { h, signal } = await mountMarked();
      act(() => signal.publish(true));
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toEqual(marked);
    });

    it('a FAILED parse never clears it, even with the anchor gone', async () => {
      const { h, signal } = await mountMarked();
      await h.rerender({ pois: [] });
      act(() => signal.publish(false));
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toEqual(marked);
    });

    it('no parse, no clear: an anchor that vanishes by itself leaves the mark (the ring is simply hidden)', async () => {
      const { h } = await mountMarked();
      await h.rerender({ pois: [] });
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toEqual(marked);
      expect(visible(h.ring())).toBe(false);
    });

    it('a signal that is not newer than the mark does not clear it', async () => {
      const signal = createEditorParseSignal();
      signal.publish(true);
      signal.publish(true);
      let notify: (() => void) | null = null;
      const real = signal.subscribe.bind(signal);
      vi.spyOn(signal, 'subscribe').mockImplementation((listener) => {
        notify = listener;
        return real(listener);
      });
      const h = await mountLayer({ editor: { parseSignal: signal }, pois: [] });
      act(() => h.highlight.set(marked));
      clock();
      // The listener fires with revision 2, the one current when the mark was set: it says nothing about the mark.
      act(() => notify?.());
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toEqual(marked);
    });

    it('a door or room that is gone clears the same way', async () => {
      const signal = createEditorParseSignal();
      const h = await mountLayer({ editor: { parseSignal: signal }, doors: [door('d1', 11, 2)] });
      act(() => h.highlight.set({ kind: 'door', id: 'd1' }));
      clock();
      await h.rerender({ doors: [] });
      act(() => signal.publish(true));
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toBeNull();

      act(() => h.highlight.set({ kind: 'room', id: LABELS[0].id }));
      await h.rerender({ labels: [] });
      act(() => signal.publish(true));
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toBeNull();
    });

    it('a just-added POI survives the first parse after the add once its anchor exists', async () => {
      const signal = createEditorParseSignal();
      const h = await mountLayer({ editor: { parseSignal: signal } });
      clock();
      tap(cellScreen(h.props.root.current!, 6, 2));
      expect(h.highlight.get()).toEqual({ kind: 'poi', id: 'poi_new' });
      await h.rerender({ pois: [...h.props.pois, poi('poi_new', 6, 2)] });
      act(() => signal.publish(true));
      vi.advanceTimersByTime(FRAMES);
      expect(h.highlight.get()).toEqual({ kind: 'poi', id: 'poi_new' });
      expect(visible(h.ring())).toBe(true);
    });

    it('unsubscribes from the parse signal on unmount', async () => {
      const signal = createEditorParseSignal();
      const unsubscribe = vi.fn();
      vi.spyOn(signal, 'subscribe').mockImplementation(() => unsubscribe);
      const h = await mountLayer({ editor: { parseSignal: signal } });
      await h.unmount();
      expect(unsubscribe).toHaveBeenCalled();
    });
  });
});

describe('EditorInteractionLayer: door drag (plan 10, EDIT-08, D-05, D-06, D-07, A7, T-42-25)', () => {
  /** A vertical wall at x = 7 from y 0 to 3 (the east side of r1), and a horizontal one at y = 3 from x 3 to 7. */
  const VWALL: DoorWall = { start: { x: 7, y: 0 }, end: { x: 7, y: 3 }, dir: { x: 0, y: 1 }, length: 3 };
  const HWALL: DoorWall = { start: { x: 3, y: 3 }, end: { x: 7, y: 3 }, dir: { x: 1, y: 0 }, length: 4 };
  const clock = () => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
  const FRAME = 17;

  async function mountDoor(
    patch: Partial<EditorInteractionLayerProps> = {},
    opts: { wall?: DoorWall | null; width?: number; drop?: () => boolean } = {},
  ) {
    const { wall = VWALL, width = 1, drop = () => true } = opts;
    const doorWallOf = vi.fn((_id: string) => (wall ? { wall, width } : null));
    const onDoorDrop = vi.fn((_id: string, _position: { x: number; y: number }) => drop());
    const h = await mountLayer({
      doors: [door('d1', 7, 1.5)],
      pois: [],
      ...patch,
      editor: { doorWallOf, onDoorDrop, ...patch.editor },
    });
    return { h, doorWallOf, onDoorDrop };
  }

  /** Canvas CSS px of the grid point (gx, gy) on the slab top, seen through the layer's ship root. */
  const gridScreen = (root: THREE.Object3D, gx: number, gy: number) => screenOfLocal(root, [gx - CENTRE.cx, ROOM_T, gy - CENTRE.cy]);
  const doorScreen = (h: Harness, i = 0) => screenOfLocal(h.props.root.current!, h.props.doors[i].position);

  /** Press the door, move 20 px away (the drag starts) and on to `to`. */
  function dragDoor(h: Harness, to: { x: number; y: number }, pointerId = 1) {
    const from = doorScreen(h);
    fire('pointerdown', { ...from, pointerId, t: 1000 });
    fire('pointermove', { x: from.x + 20, y: from.y, pointerId, t: 1010 });
    fire('pointermove', { ...to, pointerId, t: 1020 });
  }

  /** The door ghost bar (its own element, not the POI ring) and the wall-run marker. */
  const doorGhost = (h: Harness) => h.container.querySelector<HTMLElement>('[data-editor-door-ghost]');
  const wallMarker = (h: Harness) => h.container.querySelector<SVGPolylineElement>('[data-editor-wall-marker]');

  /** The door ghost bar's centre from its translate and size. */
  function ghostAtPoint(h: Harness): { x: number; y: number } | null {
    const el = doorGhost(h);
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el?.style.transform ?? '');
    return el && m ? { x: Number(m[1]) + parseFloat(el.style.width) / 2, y: Number(m[2]) + parseFloat(el.style.height) / 2 } : null;
  }

  describe('the press and the lock (D-04, T-42-13)', () => {
    it('takes the drag lock synchronously inside the capture-phase press, and reads the wall exactly once', async () => {
      const { h, doorWallOf } = await mountDoor();
      let lockedWhenCanvasSawIt: boolean | null = null;
      const probe = () => {
        lockedWhenCanvasSawIt = h.lock.isLocked();
      };
      state.gl.domElement.addEventListener('pointerdown', probe);
      fire('pointerdown', doorScreen(h));
      state.gl.domElement.removeEventListener('pointerdown', probe);
      expect(lockedWhenCanvasSawIt).toBe(true);
      expect(doorWallOf).toHaveBeenCalledTimes(1);
      expect(doorWallOf).toHaveBeenCalledWith('d1');
    });

    it('the wall is held for the whole drag: a later move or drop does not read it again', async () => {
      const { h, doorWallOf, onDoorDrop } = await mountDoor();
      const to = gridScreen(h.props.root.current!, 9, 2.4);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(doorWallOf).toHaveBeenCalledTimes(1);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
    });

    it('a door with no resolvable wall takes no lock and a plain tap still picks it', async () => {
      const { h, onDoorDrop } = await mountDoor({}, { wall: null });
      const at = doorScreen(h);
      fire('pointerdown', { ...at, t: 1000 });
      expect(h.lock.isLocked()).toBe(false);
      fire('pointerup', { ...at, t: 1080 });
      expect(h.onPick).toHaveBeenCalledWith('door', 'd1');
      expect(onDoorDrop).not.toHaveBeenCalled();
    });

    it('a door press with a drop handler missing is not draggable: no lock', async () => {
      const { h } = await mountDoor({ editor: { onDoorDrop: undefined } });
      fire('pointerdown', doorScreen(h));
      expect(h.lock.isLocked()).toBe(false);
    });

    it('a move under 5 px starts nothing; the release is a pick, not a drop, and unlocks', async () => {
      const { h, onDoorDrop } = await mountDoor();
      const at = doorScreen(h);
      fire('pointerdown', { ...at, t: 1000 });
      fire('pointermove', { x: at.x + 3, y: at.y + 1, t: 1010 });
      expect(visible(doorGhost(h))).toBe(false);
      fire('pointerup', { x: at.x + 3, y: at.y + 1, t: 1050 });
      expect(onDoorDrop).not.toHaveBeenCalled();
      expect(h.onPick).toHaveBeenCalledWith('door', 'd1');
      expect(h.lock.isLocked()).toBe(false);
    });

    it('a move of 5 px starts the drag and the ghost shows', async () => {
      const { h } = await mountDoor();
      dragDoor(h, gridScreen(h.props.root.current!, 9, 2.4));
      expect(visible(doorGhost(h))).toBe(true);
      expect(h.lock.isLocked()).toBe(true);
    });

    it('a door beats a POI under it at press time; the drag moves the door, not the POI', async () => {
      const { h, onDoorDrop } = await mountDoor(
        { doors: [door('d1', 4, 1)], pois: [poi('p1', 4, 1)] },
        { wall: { start: { x: 4, y: 0 }, end: { x: 4, y: 3 }, dir: { x: 0, y: 1 }, length: 3 } },
      );
      const to = gridScreen(h.props.root.current!, 6, 2.4);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
      expect(h.onPoiDrop).not.toHaveBeenCalled();
    });

    it('a POI press away from every door still starts a POI drag', async () => {
      const { h, doorWallOf, onDoorDrop } = await mountDoor({ doors: [door('d1', 7, 1.5)], pois: [poi('p1', 4, 1)] });
      const root = h.props.root.current!;
      const to = cellScreen(root, 6, 1);
      dragTo(h, h.props.pois[0], to);
      fire('pointerup', to);
      expect(h.onPoiDrop).toHaveBeenCalledWith('p1', { x: 6, y: 1 });
      expect(onDoorDrop).not.toHaveBeenCalled();
      expect(doorWallOf).not.toHaveBeenCalled();
    });
  });

  describe('the drop (D-05, D-06, D-07)', () => {
    it('drops onto the wall line at the 0.5 snap, calling onDoorDrop exactly once with finite numbers, and unlocks', async () => {
      const { h, onDoorDrop } = await mountDoor();
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
      const [id, position] = onDoorDrop.mock.calls[0];
      expect(id).toBe('d1');
      expect(Number.isFinite(position.x) && Number.isFinite(position.y)).toBe(true);
      // The wall-normal coordinate (x) never changes and the along coordinate snaps to 0.5.
      expect(position.x).toBeCloseTo(7, 6);
      expect(position.y).toBeCloseTo(2, 6);
      expect(h.lock.isLocked()).toBe(false);
      // The listeners are gone: a second release changes nothing.
      fire('pointerup', to);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
    });

    it('moves along a horizontal wall by its x coordinate and keeps y on the wall', async () => {
      const { h, onDoorDrop } = await mountDoor({ doors: [door('d1', 5, 3)] }, { wall: HWALL });
      const to = gridScreen(h.props.root.current!, 6.2, 5);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
      const position = onDoorDrop.mock.calls[0][1];
      expect(position.x).toBeCloseTo(6, 6);
      expect(position.y).toBeCloseTo(3, 6);
    });

    it('clamps the whole door width inside the run: an end drop of a wide door stops half a width short', async () => {
      const { h, onDoorDrop } = await mountDoor({}, { width: 2 });
      const to = gridScreen(h.props.root.current!, 7, 9);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
      expect(onDoorDrop.mock.calls[0][1].x).toBeCloseTo(7, 6);
      expect(onDoorDrop.mock.calls[0][1].y).toBeCloseTo(2, 6);
    });

    it('a drop at the door current snapped position is refused as a no-op: no callback', async () => {
      const { h, onDoorDrop } = await mountDoor();
      const to = gridScreen(h.props.root.current!, 7.2, 1.6);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
      expect(h.lock.isLocked()).toBe(false);
    });

    it('the drop calls the latest handler, not the one from the first render', async () => {
      const { h, onDoorDrop } = await mountDoor();
      const later = vi.fn(() => true);
      await h.rerender({ editor: { ...h.props.editor, onDoorDrop: later } });
      const to = gridScreen(h.props.root.current!, 9, 2.4);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(later).toHaveBeenCalledTimes(1);
      expect(onDoorDrop).not.toHaveBeenCalled();
    });

    it.each([0, 90, 270])(
      'on a deck rotated %i degrees a release two cells off the wall and 0.3 along it writes the snapped coordinate on the wall line (A7, T-42-25)',
      async (deg) => {
        const root = rootFor(deg);
        const { h, onDoorDrop } = await mountDoor({ root: { current: root } });
        const to = gridScreen(root, 9, 1.8);
        dragDoor(h, to);
        fire('pointerup', to);
        expect(onDoorDrop).toHaveBeenCalledTimes(1);
        const position = onDoorDrop.mock.calls[0][1];
        expect(position.x).toBeCloseTo(7, 6);
        expect(position.y).toBeCloseTo(2, 6);
      },
    );

    it.each([90, 270])('on a deck rotated %i degrees a horizontal wall keeps its own y (A7, T-42-25)', async (deg) => {
      const root = rootFor(deg);
      const { h, onDoorDrop } = await mountDoor({ root: { current: root }, doors: [door('d1', 5, 3)] }, { wall: HWALL });
      const to = gridScreen(root, 6.2, 5);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
      const position = onDoorDrop.mock.calls[0][1];
      expect(position.x).toBeCloseTo(6, 6);
      expect(position.y).toBeCloseTo(3, 6);
    });
  });

  describe('the ghost (D-12, D-13)', () => {
    async function mountWithSignal(drop: () => boolean = () => true) {
      const signal = createEditorParseSignal();
      const out = await mountDoor({ reducedMotion: false, editor: { parseSignal: signal } }, { drop });
      clock();
      return { ...out, signal };
    }
    const writtenAt = (h: Harness, x: number, y: number) => screenOfLocal(h.props.root.current!, [x - CENTRE.cx, 0.5, y - CENTRE.cy]);
    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

    it('the ghost sits at the snapped position under the drag, not at the pointer', async () => {
      const { h } = await mountDoor();
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      const snapped = writtenAt(h, 7, 2);
      expect(ghostAtPoint(h)!.x).toBeCloseTo(snapped.x, 0);
      expect(ghostAtPoint(h)!.y).toBeCloseTo(snapped.y, 0);
    });

    it('an applied drop holds the ghost at the written position until the re-parse lands, then removes it after two frames', async () => {
      const { h, signal } = await mountWithSignal();
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      fire('pointerup', to);
      const written = writtenAt(h, 7, 2);
      expect(ghostAtPoint(h)!.x).toBeCloseTo(written.x, 0);
      expect(ghostAtPoint(h)!.y).toBeCloseTo(written.y, 0);
      vi.advanceTimersByTime(900);
      expect(visible(doorGhost(h))).toBe(true);
      act(() => signal.publish(true));
      vi.advanceTimersByTime(FRAME);
      expect(visible(doorGhost(h))).toBe(true);
      vi.advanceTimersByTime(FRAME + 1);
      expect(visible(doorGhost(h))).toBe(false);
    });

    it('a refused drop (the handler returns false) slides the ghost home over 200 ms and removes it', async () => {
      const { h, onDoorDrop } = await mountWithSignal(() => false);
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      const snapped = ghostAtPoint(h)!;
      fire('pointerup', to);
      expect(onDoorDrop).toHaveBeenCalledTimes(1);
      const home = doorScreen(h);
      vi.advanceTimersByTime(100);
      expect(dist(ghostAtPoint(h)!, home)).toBeLessThan(dist(snapped, home));
      expect(visible(doorGhost(h))).toBe(true);
      vi.advanceTimersByTime(200 + FRAME);
      expect(visible(doorGhost(h))).toBe(false);
    });

    it('a no-op drop slides the ghost home with no callback', async () => {
      const { h, onDoorDrop } = await mountWithSignal();
      const to = gridScreen(h.props.root.current!, 7.2, 1.6);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
      vi.advanceTimersByTime(200 + 2 * FRAME);
      expect(visible(doorGhost(h))).toBe(false);
    });

    it('a handler that throws is a refusal: the ghost slides home instead of hanging', async () => {
      const { h } = await mountWithSignal(() => {
        throw new Error('boom');
      });
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      fire('pointerup', to);
      vi.advanceTimersByTime(200 + 2 * FRAME);
      expect(visible(doorGhost(h))).toBe(false);
      expect(h.lock.isLocked()).toBe(false);
    });

    it('an applied drop followed by a FAILED parse slides the ghost home', async () => {
      const { h, signal } = await mountWithSignal();
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      fire('pointerup', to);
      const held = ghostAtPoint(h)!;
      const home = doorScreen(h);
      vi.advanceTimersByTime(300);
      signal.publish(false);
      vi.advanceTimersByTime(100);
      expect(dist(ghostAtPoint(h)!, home)).toBeLessThan(dist(held, home));
      vi.advanceTimersByTime(200 + FRAME);
      expect(visible(doorGhost(h))).toBe(false);
    });
  });

  describe('every exit path releases the lock and calls nothing (T-42-13, A10)', () => {
    async function startDrag(deg = 0) {
      const root = rootFor(deg);
      const out = await mountDoor({ root: { current: root } });
      const to = gridScreen(root, 9, 1.8);
      dragDoor(out.h, to);
      expect(out.h.lock.isLocked()).toBe(true);
      return { ...out, to };
    }

    it('Escape ends the drag with no callback and no ghost', async () => {
      const { h, onDoorDrop, to } = await startDrag();
      fire('keydown', { key: 'Escape' }, window);
      expect(h.lock.isLocked()).toBe(false);
      expect(visible(doorGhost(h))).toBe(false);
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
    });

    it('a pointer cancel ends the drag', async () => {
      const { h, onDoorDrop, to } = await startDrag();
      fire('pointercancel', { pointerId: 1 });
      expect(h.lock.isLocked()).toBe(false);
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
    });

    it('a second pointer ends the drag', async () => {
      const { h, onDoorDrop, to } = await startDrag();
      fire('pointerdown', { x: 10, y: 10, pointerId: 2, isPrimary: false });
      expect(h.lock.isLocked()).toBe(false);
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
    });

    it.each([
      ['camera mode', { viewKey: 'orbit:0:d1' }],
      ['yaw', { viewKey: 'top-down:90:d1' }],
      ['deck id', { viewKey: 'top-down:0:d2' }],
      ['ship centre', { centre: { cx: 6, cy: 2 } }],
    ] as [string, Partial<EditorInteractionLayerProps>][])('a change of the %s mid-drag cancels with no callback', async (_name, patch) => {
      const { h, onDoorDrop, to } = await startDrag();
      await h.rerender(patch);
      expect(h.lock.isLocked()).toBe(false);
      expect(visible(doorGhost(h))).toBe(false);
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
    });

    it('unmounting mid-drag releases the lock and removes the listeners', async () => {
      const { h, onDoorDrop, to } = await startDrag();
      await h.unmount();
      expect(h.lock.isLocked()).toBe(false);
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
    });

    it('a door that left the scene mid-drag writes nothing', async () => {
      const { h, onDoorDrop, to } = await startDrag();
      await h.rerender({ doors: [] });
      fire('pointerup', to);
      expect(onDoorDrop).not.toHaveBeenCalled();
      expect(h.lock.isLocked()).toBe(false);
    });
  });

  describe('the ghost bar and the wall-run marker (EDIT-08, D-05, D-06, UI-SPEC door ghost)', () => {
    /** A colour as the browser normalises it, so a hex and an rgb() form compare equal. */
    const normalised = (colour: string) => {
      const el = document.createElement('div');
      el.style.backgroundColor = colour;
      return el.style.backgroundColor;
    };
    const wallPoints = (h: Harness) =>
      (wallMarker(h)!.getAttribute('points') ?? '').split(/[ ,]+/).filter(Boolean).map(Number);
    /** Screen points of the wall run's two ends at the door bar's height. */
    const wallEnds = (h: Harness, wall: DoorWall) => [
      screenOfLocal(h.props.root.current!, [wall.start.x - CENTRE.cx, 0.5, wall.start.y - CENTRE.cy]),
      screenOfLocal(h.props.root.current!, [wall.end.x - CENTRE.cx, 0.5, wall.end.y - CENTRE.cy]),
    ];

    it('the ghost bar wears the status colour of the dragged door at 0.6 opacity', async () => {
      const { h } = await mountDoor({ doors: [{ ...door('d1', 7, 1.5), status: 'LOCKED' }] });
      dragDoor(h, gridScreen(h.props.root.current!, 9, 1.8));
      expect(doorGhost(h)!.style.backgroundColor).toBe(normalised(doorIconSpec('LOCKED').colour));
      expect(doorGhost(h)!.style.backgroundColor).not.toBe('');
      expect(doorGhost(h)!.style.opacity).toBe('0.6');
    });

    it('a CLOSED door and a LOCKED door get different bar colours (the colour is the door own)', async () => {
      const closed = await mountDoor();
      dragDoor(closed.h, gridScreen(closed.h.props.root.current!, 9, 1.8));
      expect(closed.h.container.querySelector<HTMLElement>('[data-editor-door-ghost]')!.style.backgroundColor).toBe(
        normalised(doorIconSpec('CLOSED').colour),
      );
      expect(normalised(doorIconSpec('CLOSED').colour)).not.toBe(normalised(doorIconSpec('LOCKED').colour));
    });

    it('the bar lies along the wall axis and is as long as the door width in projected pixels', async () => {
      const { h } = await mountDoor({}, { width: 2 });
      dragDoor(h, gridScreen(h.props.root.current!, 9, 1.8));
      const root = h.props.root.current!;
      const a = screenOfLocal(root, [7 - CENTRE.cx - 0, 0.5, 2 - 1 - CENTRE.cy]);
      const b = screenOfLocal(root, [7 - CENTRE.cx + 0, 0.5, 2 + 1 - CENTRE.cy]);
      const el = doorGhost(h)!;
      expect(parseFloat(el.style.width)).toBeCloseTo(Math.hypot(b.x - a.x, b.y - a.y), 0);
      const angle = Number(/rotate\((-?[\d.e-]+)rad\)/.exec(el.style.transform)![1]);
      expect(angle).toBeCloseTo(Math.atan2(b.y - a.y, b.x - a.x), 2);
      // The long side is the length, not the thickness.
      expect(parseFloat(el.style.width)).toBeGreaterThan(parseFloat(el.style.height));
    });

    it.each([90, 270])('on a deck rotated %i degrees the bar still lies along the projected wall axis', async (deg) => {
      const root = rootFor(deg);
      const { h } = await mountDoor({ root: { current: root } });
      dragDoor(h, gridScreen(root, 9, 1.8));
      const a = screenOfLocal(root, [7 - CENTRE.cx, 0.5, 2 - 0.5 - CENTRE.cy]);
      const b = screenOfLocal(root, [7 - CENTRE.cx, 0.5, 2 + 0.5 - CENTRE.cy]);
      const el = doorGhost(h)!;
      const angle = Number(/rotate\((-?[\d.e-]+)rad\)/.exec(el.style.transform)![1]);
      expect(angle).toBeCloseTo(Math.atan2(b.y - a.y, b.x - a.x), 2);
    });

    it('the wall-run marker follows the wall end points, solid teal at 0.8 opacity on a commit verdict', async () => {
      const { h } = await mountDoor();
      expect(visible(wallMarker(h))).toBe(false);
      dragDoor(h, gridScreen(h.props.root.current!, 9, 1.8));
      expect(visible(wallMarker(h))).toBe(true);
      const [a, b] = wallEnds(h, VWALL);
      const pts = wallPoints(h);
      expect(pts).toHaveLength(4);
      expect(pts[0]).toBeCloseTo(a.x, 0);
      expect(pts[1]).toBeCloseTo(a.y, 0);
      expect(pts[2]).toBeCloseTo(b.x, 0);
      expect(pts[3]).toBeCloseTo(b.y, 0);
      expect(wallMarker(h)!.getAttribute('stroke')).toBe('#7ab8b8');
      expect(wallMarker(h)!.getAttribute('stroke-dasharray')).toBeNull();
      expect(wallMarker(h)!.getAttribute('stroke-opacity')).toBe('0.8');
    });

    it('the wall-run marker is dashed red while the verdict is a refusal (the ray misses the slab plane)', async () => {
      const { h, onDoorDrop } = await mountDoor();
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      try {
        // Pull the far plane in front of the slab plane: the door bar is still on screen, the ground under the pointer is not.
        state.camera.far = 19.7;
        state.camera.updateProjectionMatrix();
        state.camera.updateMatrixWorld(true);
        fire('pointermove', { x: to.x + 1, y: to.y, t: 1030 });
        expect(wallMarker(h)!.getAttribute('stroke')).toBe('#8b5555');
        expect(wallMarker(h)!.getAttribute('stroke-dasharray')).not.toBeNull();
        fire('pointerup', { x: to.x + 1, y: to.y, t: 1040 });
        expect(onDoorDrop).not.toHaveBeenCalled();
      } finally {
        state.camera.far = 100;
        state.camera.updateProjectionMatrix();
      }
    });

    it('the marker goes back to solid when the verdict is a commit again', async () => {
      const { h } = await mountDoor();
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      try {
        state.camera.far = 19.7;
        state.camera.updateProjectionMatrix();
        state.camera.updateMatrixWorld(true);
        fire('pointermove', { x: to.x + 1, y: to.y, t: 1030 });
        expect(wallMarker(h)!.getAttribute('stroke')).toBe('#8b5555');
      } finally {
        state.camera.far = 100;
        state.camera.updateProjectionMatrix();
        state.camera.updateMatrixWorld(true);
      }
      fire('pointermove', { ...to, t: 1040 });
      expect(wallMarker(h)!.getAttribute('stroke')).toBe('#7ab8b8');
      expect(wallMarker(h)!.getAttribute('stroke-dasharray')).toBeNull();
    });

    it('the ghost and the marker follow a camera change on the next frame while the drag is active', async () => {
      const { h } = await mountDoor();
      dragDoor(h, gridScreen(h.props.root.current!, 9, 1.8));
      const before = wallPoints(h);
      const barBefore = parseFloat(doorGhost(h)!.style.width);
      state.camera.zoom = 2;
      state.camera.updateProjectionMatrix();
      state.camera.updateMatrixWorld(true);
      act(() => state.frame?.());
      const after = wallPoints(h);
      const [a, b] = wallEnds(h, VWALL);
      expect(after[1]).not.toBeCloseTo(before[1], 0);
      expect(after[1]).toBeCloseTo(a.y, 0);
      expect(after[3]).toBeCloseTo(b.y, 0);
      expect(parseFloat(doorGhost(h)!.style.width)).toBeCloseTo(barBefore * 2, 0);
    });

    it('the marker is removed after a completed drop and after an Escape, and no frame brings it back', async () => {
      const { h } = await mountDoor();
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      fire('pointerup', to);
      expect(visible(wallMarker(h))).toBe(false);
      act(() => state.frame?.());
      expect(visible(wallMarker(h))).toBe(false);

      dragDoor(h, to);
      expect(visible(wallMarker(h))).toBe(true);
      fire('keydown', { key: 'Escape' }, window);
      expect(visible(wallMarker(h))).toBe(false);
      expect(visible(doorGhost(h))).toBe(false);
    });

    it.each([
      ['a refused drop', () => false],
      ['an applied drop that is never parsed (the hold times out)', () => true],
    ])('no ghost bar or marker is left behind after %s once the ghost has gone', async (_name, drop) => {
      const { h } = await mountDoor({ reducedMotion: true }, { drop });
      dragDoor(h, gridScreen(h.props.root.current!, 9, 1.8));
      fire('pointerup', gridScreen(h.props.root.current!, 9, 1.8));
      expect(visible(wallMarker(h))).toBe(false);
      if (!drop()) expect(visible(doorGhost(h))).toBe(false);
    });

    it('a press after a door drag removes the bar, and a POI drag then shows the POI ring and no bar', async () => {
      const { h } = await mountDoor({ pois: [poi('p1', 4, 1)] });
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      fire('pointerup', to);
      const root = h.props.root.current!;
      dragTo(h, h.props.pois[0], cellScreen(root, 6, 1), 3);
      expect(visible(h.ghost())).toBe(true);
      expect(visible(doorGhost(h))).toBe(false);
      expect(visible(wallMarker(h))).toBe(false);
    });

    it('a held ghost bar follows the camera on every frame of the hold (it is re-projected, not left where it was drawn)', async () => {
      const signal = createEditorParseSignal();
      const { h } = await mountDoor({ reducedMotion: false, editor: { parseSignal: signal } });
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
      const to = gridScreen(h.props.root.current!, 9, 1.8);
      dragDoor(h, to);
      fire('pointerup', to);
      const heldLen = parseFloat(doorGhost(h)!.style.width);
      state.camera.zoom = 2;
      state.camera.updateProjectionMatrix();
      state.camera.updateMatrixWorld(true);
      vi.advanceTimersByTime(40);
      expect(parseFloat(doorGhost(h)!.style.width)).toBeCloseTo(heldLen * 2, 0);
      const written = screenOfLocal(h.props.root.current!, [7 - CENTRE.cx, 0.5, 2 - CENTRE.cy]);
      expect(ghostAtPoint(h)!.x).toBeCloseTo(written.x, 0);
      expect(ghostAtPoint(h)!.y).toBeCloseTo(written.y, 0);
    });

    it('a door drag shows the bar and no POI ring', async () => {
      const { h } = await mountDoor();
      dragDoor(h, gridScreen(h.props.root.current!, 9, 1.8));
      expect(visible(doorGhost(h))).toBe(true);
      expect(visible(h.ghost())).toBe(false);
    });
  });
});

