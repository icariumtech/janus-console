/**
 * TokenDragLayer (Phase 40 plan 08, D-01, D-03, D-05, D-16, D-20, T-40-25 to T-40-28). WebGL does not exist in
 * jsdom, so useThree is mocked with a real perspective camera and a real canvas element; the ground raycast, the
 * snap and the drop rules (plan 03) are real. The token content handle is a recording stub.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as THREE from 'three';
import type { GridRoom, TokenData, TokenState } from '@/types/encounterMap';

const state: {
  gl: { domElement: HTMLCanvasElement };
  camera: THREE.PerspectiveCamera;
  size: { width: number; height: number };
  invalidate: () => void;
} = {
  gl: { domElement: document.createElement('canvas') },
  camera: new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 200),
  size: { width: 800, height: 600 },
  invalidate: vi.fn(),
};

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
}));

import { createDragLock } from '../../camera/dragLock';
import { ROOM_T, type Centre } from '../../scene/contract';
import { projectToScreen } from '../../ui/ScenePicker';
import { TokenDragLayer, COMMIT_SAFETY_MS, type TokenDragLayerHandle, type TokenDragLayerProps } from '../TokenDragLayer';

const CENTRE: Centre = { cx: 0, cy: 0 } as Centre;
const ROOMS: GridRoom[] = [
  { id: 'r1', name: 'Room One', rects: [{ x: -3, y: -3, w: 6, h: 6 }] } as GridRoom,
  { id: 'r2', name: 'Room Two', rects: [{ x: 4, y: -3, w: 3, h: 3 }] } as GridRoom,
];

function token(type: TokenData['type'], x: number, y: number): TokenData {
  return { type, x, y, name: type, status: [], image_url: '', room_id: '' };
}

const TOKENS: TokenState = {
  gm1: token('npc', 0, 0),
  p1: token('player', 1, 0),
  blocker: token('creature', 2, 1),
};

let mounted: { root: Root }[] = [];
let handle: { setDragPreview: ReturnType<typeof vi.fn>; setPlacementPreview: ReturnType<typeof vi.fn>; clearPreview: ReturnType<typeof vi.fn> };

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  handle = { setDragPreview: vi.fn(), setPlacementPreview: vi.fn(), clearPreview: vi.fn() };
  const cam = state.camera;
  cam.position.set(0, 20, 5);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
});

afterEach(async () => {
  for (const { root } of mounted) await act(async () => root.unmount());
  mounted = [];
  vi.useRealTimers();
});

/** The arguments of the most recent drag preview. */
function lastPreview() {
  const calls = handle.setDragPreview.mock.calls;
  return calls[calls.length - 1][0];
}

/** Screen point of a grid cell centre on the slab plane (the root group is the identity, the centre is 0,0). */
function cellScreen(x: number, y: number) {
  const s = projectToScreen(new THREE.Vector3(x + 0.5, ROOM_T, y + 0.5), state.camera, state.size);
  if (!s) throw new Error(`cell ${x},${y} is off screen`);
  return s;
}

function fire(type: string, init: { x?: number; y?: number; pointerId?: number; t?: number; key?: string }, target: EventTarget = state.gl.domElement) {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(ev, {
    clientX: { value: init.x ?? 0 },
    clientY: { value: init.y ?? 0 },
    timeStamp: { value: init.t ?? 0 },
    pointerId: { value: init.pointerId ?? 1 },
    key: { value: init.key },
  });
  target.dispatchEvent(ev);
  return ev;
}

interface Harness {
  props: TokenDragLayerProps;
  ref: React.RefObject<TokenDragLayerHandle | null>;
  rerender(patch?: Partial<TokenDragLayerProps>): Promise<void>;
  lock: ReturnType<typeof createDragLock>;
  onMove: ReturnType<typeof vi.fn>;
  onTap: ReturnType<typeof vi.fn>;
  onDragStart: ReturnType<typeof vi.fn>;
  press(id: string, pointerId?: number, at?: { x: number; y: number }): void;
  unmount(): Promise<void>;
}

async function mountLayer(patch: Partial<TokenDragLayerProps> = {}): Promise<Harness> {
  document.body.appendChild(state.gl.domElement);
  const lock = createDragLock();
  const onMove = vi.fn();
  const onTap = vi.fn();
  const onDragStart = vi.fn();
  const ref = createRef<TokenDragLayerHandle>();
  const props: TokenDragLayerProps = {
    root: { current: new THREE.Group() },
    tokens: TOKENS,
    centre: CENTRE,
    floorY: 0,
    rooms: ROOMS,
    roomVisibility: {},
    viewer: 'gm',
    handleRef: { current: handle },
    dragLock: lock,
    onMove,
    onTap,
    onDragStart,
    viewKey: 'top-down:0:main',
    reducedMotion: true,
    ...patch,
  };
  const container = document.createElement('div');
  const root = createRoot(container);
  mounted.push({ root });
  const render = (p: TokenDragLayerProps) => act(async () => root.render(<TokenDragLayer ref={ref} {...p} />));
  await render(props);
  const harness: Harness = {
    props,
    ref,
    lock,
    onMove,
    onTap,
    onDragStart,
    async rerender(next = {}) {
      harness.props = { ...harness.props, ...next };
      await render(harness.props);
    },
    press(id, pointerId = 1, at) {
      const tk = harness.props.tokens[id];
      const s = at ?? cellScreen(tk.x, tk.y);
      ref.current!.press(id, pointerId, { x: s.x, y: s.y, t: 0 });
    },
    async unmount() {
      await act(async () => root.unmount());
      mounted = mounted.filter((m) => m.root !== root);
    },
  };
  return harness;
}

describe('TokenDragLayer: the lock and the tap', () => {
  it('takes the drag lock on a press, captures the pointer, and a release before 5 px is a tap that unlocks', async () => {
    const capture = vi.fn();
    const release = vi.fn();
    Object.assign(state.gl.domElement, { setPointerCapture: capture, releasePointerCapture: release, hasPointerCapture: () => true });
    const h = await mountLayer();
    const s = cellScreen(0, 0);
    h.press('gm1', 3);
    expect(h.lock.isLocked()).toBe(true);
    expect(capture).toHaveBeenCalledWith(3);

    fire('pointermove', { x: s.x + 2, y: s.y + 1, pointerId: 3 });
    fire('pointerup', { x: s.x + 2, y: s.y + 1, pointerId: 3 });
    expect(h.onTap).toHaveBeenCalledWith('gm1');
    expect(h.onDragStart).not.toHaveBeenCalled();
    expect(h.onMove).not.toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);
    expect(release).toHaveBeenCalledWith(3);
  });

  it('a tap has no time limit', async () => {
    const h = await mountLayer();
    const s = cellScreen(0, 0);
    h.press('gm1');
    fire('pointerup', { x: s.x, y: s.y, t: 60_000 });
    expect(h.onTap).toHaveBeenCalledWith('gm1');
  });
});

describe('TokenDragLayer: dragging and the drop rules', () => {
  it('starts after 5 px, closes the card once, previews the snapped cell and commits a drop inside a room with its room id', async () => {
    const h = await mountLayer();
    const from = cellScreen(0, 0);
    const to = cellScreen(-2, -1);
    h.press('gm1');
    fire('pointermove', { x: from.x + 20, y: from.y });
    fire('pointermove', { x: to.x, y: to.y });
    expect(h.onDragStart).toHaveBeenCalledTimes(1);
    expect(h.lock.isLocked()).toBe(true);
    const last = lastPreview();
    expect(last).toMatchObject({ tokenId: 'gm1', cell: { x: -2, y: -1 }, valid: true, type: 'npc', showMarker: true });

    fire('pointerup', { x: to.x, y: to.y });
    expect(h.onMove).toHaveBeenCalledTimes(1);
    expect(h.onMove).toHaveBeenCalledWith('gm1', -2, -1, 'r1');
    expect(h.onTap).not.toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);
  });

  it('keeps the ghost on a committed cell until the tokens change, and clears it after 2 s if they never do', async () => {
    vi.useFakeTimers();
    const h = await mountLayer();
    const to = cellScreen(-2, -1);
    h.press('gm1');
    const from = cellScreen(0, 0);
    fire('pointermove', { x: from.x + 20, y: from.y });
    fire('pointermove', { x: to.x, y: to.y });
    handle.clearPreview.mockClear();
    fire('pointerup', { x: to.x, y: to.y });
    expect(handle.clearPreview).not.toHaveBeenCalled();
    vi.advanceTimersByTime(COMMIT_SAFETY_MS - 1);
    expect(handle.clearPreview).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(handle.clearPreview).toHaveBeenCalled();

    // A changed token set ends the wait at once, and the timer is gone.
    handle.clearPreview.mockClear();
    h.press('gm1');
    fire('pointermove', { x: from.x + 20, y: from.y });
    fire('pointerup', { x: to.x, y: to.y });
    handle.clearPreview.mockClear();
    await h.rerender({ tokens: { ...TOKENS, gm1: token('npc', -2, -1) } });
    expect(handle.clearPreview).toHaveBeenCalled();
    handle.clearPreview.mockClear();
    vi.advanceTimersByTime(COMMIT_SAFETY_MS * 2);
    expect(handle.clearPreview).not.toHaveBeenCalled();
  });

  it('snaps back with no commit for a drop outside every room, on an occupied cell, and on the token own cell', async () => {
    const h = await mountLayer();
    const from = cellScreen(0, 0);
    const drop = async (cell: [number, number], id = 'gm1') => {
      h.press(id);
      const here = cellScreen(h.props.tokens[id].x, h.props.tokens[id].y);
      fire('pointermove', { x: here.x + 20, y: here.y });
      const to = cellScreen(cell[0], cell[1]);
      fire('pointermove', { x: to.x, y: to.y });
      const preview = lastPreview();
      handle.clearPreview.mockClear();
      fire('pointerup', { x: to.x, y: to.y });
      return preview;
    };

    const outside = await drop([8, 6]);
    expect(outside.valid).toBe(false);
    expect(handle.clearPreview).toHaveBeenCalled();
    expect(h.lock.isLocked()).toBe(false);

    const occupied = await drop([2, 1]);
    expect(occupied.valid).toBe(false);
    expect(occupied.cell).toEqual({ x: 2, y: 1 });

    await drop([0, 0]);
    expect(h.onMove).not.toHaveBeenCalled();
    expect(from).toBeDefined();
  });

  it('refuses a player drop into a hidden room, and the GM may drop there', async () => {
    const player = await mountLayer({ viewer: 'player', roomVisibility: { r2: false } });
    const home = cellScreen(1, 0);
    const hidden = cellScreen(5, -2);
    player.press('p1');
    fire('pointermove', { x: home.x + 20, y: home.y });
    fire('pointermove', { x: hidden.x, y: hidden.y });
    expect(lastPreview().valid).toBe(false);
    fire('pointerup', { x: hidden.x, y: hidden.y });
    expect(player.onMove).not.toHaveBeenCalled();
    await player.unmount();

    const gm = await mountLayer({ viewer: 'gm', roomVisibility: { r2: false } });
    gm.press('p1');
    fire('pointermove', { x: home.x + 20, y: home.y });
    fire('pointermove', { x: hidden.x, y: hidden.y });
    fire('pointerup', { x: hidden.x, y: hidden.y });
    expect(gm.onMove).toHaveBeenCalledWith('p1', 5, -2, 'r2');
  });

  it('slides the ghost home over 200 ms with the marker hidden, then clears it, when motion is allowed', async () => {
    const h = await mountLayer({ reducedMotion: false });
    const here = cellScreen(0, 0);
    const outside = cellScreen(8, 6);
    h.press('gm1');
    fire('pointermove', { x: here.x + 20, y: here.y });
    fire('pointermove', { x: outside.x, y: outside.y });
    handle.setDragPreview.mockClear();
    handle.clearPreview.mockClear();
    // The slide runs on requestAnimationFrame and performance.now: drive both from a fake clock, so a loaded
    // machine cannot starve the real frames inside a wall-clock wait (deferred-items.md, plan 40-10).
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
    fire('pointerup', { x: outside.x, y: outside.y });
    expect(h.lock.isLocked()).toBe(false);
    expect(h.onMove).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(handle.setDragPreview).toHaveBeenCalled();
    for (const [call] of handle.setDragPreview.mock.calls) expect(call.showMarker).toBe(false);
    expect(handle.clearPreview).toHaveBeenCalled();
  });
});

describe('TokenDragLayer: every exit path releases the lock (T-40-27)', () => {
  async function startDrag() {
    const h = await mountLayer();
    const from = cellScreen(0, 0);
    h.press('gm1');
    fire('pointermove', { x: from.x + 20, y: from.y });
    expect(h.lock.isLocked()).toBe(true);
    return h;
  }

  it('Escape cancels with no commit, removes the listeners and unlocks', async () => {
    const h = await startDrag();
    const before = handle.setDragPreview.mock.calls.length;
    fire('keydown', { key: 'Escape' }, window);
    expect(h.lock.isLocked()).toBe(false);
    expect(h.onMove).not.toHaveBeenCalled();
    fire('pointermove', { x: 300, y: 300 });
    expect(handle.setDragPreview.mock.calls.length).toBe(before);
    fire('pointerup', { x: 300, y: 300 });
    expect(h.onMove).not.toHaveBeenCalled();
    expect(h.onTap).not.toHaveBeenCalled();
  });

  it('another key does not cancel', async () => {
    const h = await startDrag();
    fire('keydown', { key: 'a' }, window);
    expect(h.lock.isLocked()).toBe(true);
  });

  it('a pointer cancel ends the drag with no commit', async () => {
    const h = await startDrag();
    fire('pointercancel', {});
    expect(h.lock.isLocked()).toBe(false);
    expect(h.onMove).not.toHaveBeenCalled();
  });

  it('a second pointer ends the drag with no commit', async () => {
    const h = await startDrag();
    fire('pointerdown', { pointerId: 2 });
    expect(h.lock.isLocked()).toBe(false);
    expect(h.onMove).not.toHaveBeenCalled();
  });

  it('a change of the view key ends an active drag, and an unchanged key does not', async () => {
    const h = await startDrag();
    await h.rerender({ tokens: { ...TOKENS } });
    expect(h.lock.isLocked()).toBe(true);
    await h.rerender({ viewKey: 'orbit:90:main' });
    expect(h.lock.isLocked()).toBe(false);
    expect(h.onMove).not.toHaveBeenCalled();
  });

  it('an unmount mid-drag unlocks and releases the capture', async () => {
    const release = vi.fn();
    Object.assign(state.gl.domElement, { setPointerCapture: vi.fn(), releasePointerCapture: release, hasPointerCapture: () => true });
    const h = await startDrag();
    await h.unmount();
    expect(h.lock.isLocked()).toBe(false);
    expect(release).toHaveBeenCalled();
  });

  it('the dragged token vanishing from the payload cancels the drag', async () => {
    const h = await startDrag();
    const { gm1: _gone, ...rest } = TOKENS;
    void _gone;
    await h.rerender({ tokens: rest });
    expect(h.lock.isLocked()).toBe(false);
  });
});

describe('TokenDragLayer: who may drag (D-16, T-40-25)', () => {
  it('ignores a press with no move callback and takes no lock', async () => {
    const h = await mountLayer({ onMove: undefined, viewer: 'player' });
    h.press('p1');
    expect(h.lock.isLocked()).toBe(false);
  });

  it('ignores a press on a non-player token for a player, and a press on an unknown id', async () => {
    const h = await mountLayer({ viewer: 'player' });
    h.press('gm1');
    expect(h.lock.isLocked()).toBe(false);
    h.ref.current!.press('ghost', 1, { x: 1, y: 1, t: 0 });
    expect(h.lock.isLocked()).toBe(false);
  });

  it('lets a player drag a player token', async () => {
    const h = await mountLayer({ viewer: 'player' });
    h.press('p1');
    expect(h.lock.isLocked()).toBe(true);
  });

  it('ignores a second press while one is active', async () => {
    const h = await mountLayer();
    h.press('gm1');
    h.press('p1', 2);
    fire('pointerup', {});
    expect(h.onTap).toHaveBeenCalledTimes(1);
    expect(h.onTap).toHaveBeenCalledWith('gm1');
  });
});
