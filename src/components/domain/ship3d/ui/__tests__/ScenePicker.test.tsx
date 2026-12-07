/**
 * ScenePicker: screen-space tap picking of door and POI anchors (Phase 39 plan 14, D-09, D-12,
 * UI-SPEC "Tap versus drag", Pitfall 18, T-39-31). WebGL does not exist in jsdom, so useThree is mocked
 * with a real PerspectiveCamera and a real canvas element; the projection and the gesture rules are real.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import * as THREE from 'three';

const state: { gl: { domElement: HTMLCanvasElement }; camera: THREE.PerspectiveCamera; size: { width: number; height: number } } = {
  gl: { domElement: document.createElement('canvas') },
  camera: new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100),
  size: { width: 800, height: 600 },
};

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
}));

import { ScenePicker, projectToScreen, type PickableAnchor } from '../ScenePicker';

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

type Pick = { kind: 'door' | 'poi'; id: string; screen: { x: number; y: number } } | null;

async function mountPicker(opts: { doors?: PickableAnchor[]; pois?: PickableAnchor[]; allowDoorPick: boolean }) {
  pointCamera();
  const picks: Pick[] = [];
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
        onPick={(p) => picks.push(p)}
      />,
    ),
  );
  return { picks, root };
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
