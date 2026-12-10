/**
 * useTwistGesture (Phase 39 plan 08, D-04): two touch pointers rotating about each other yaw the camera-controls
 * view about its vertical axis. The rotate sign is pinned by a golden against a real camera-controls instance on
 * a top-down orthographic camera, so it is measured, not guessed.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { CameraControlsImpl } from '@react-three/drei';
import { TWIST_DEADBAND_RAD } from '../gestures';
import { TWIST_SIGN, useTwistGesture } from '../useTwistGesture';

CameraControlsImpl.install({
  THREE: {
    Box3: THREE.Box3,
    MathUtils: { clamp: THREE.MathUtils.clamp },
    Matrix4: THREE.Matrix4,
    Quaternion: THREE.Quaternion,
    Raycaster: THREE.Raycaster,
    Sphere: THREE.Sphere,
    Spherical: THREE.Spherical,
    Vector2: THREE.Vector2,
    Vector3: THREE.Vector3,
    Vector4: THREE.Vector4,
  },
});

const DEG = Math.PI / 180;

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

type RotateControls = { rotate: (azimuth: number, polar: number, enableTransition?: boolean) => unknown };

function Harness({ controls, element, enabled }: { controls: CameraControlsImpl | RotateControls | null; element: HTMLElement | null; enabled: boolean }) {
  useTwistGesture({ controls: controls as CameraControlsImpl | null, element, enabled });
  return null;
}

async function mount(controls: CameraControlsImpl | RotateControls | null, element: HTMLElement | null, enabled = true) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(<Harness controls={controls} element={element} enabled={enabled} />));
  return { root, container };
}

function fire(el: HTMLElement, type: string, init: { pointerId: number; x: number; y: number; pointerType?: string }) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, {
    pointerId: init.pointerId,
    pointerType: init.pointerType ?? 'touch',
    clientX: init.x,
    clientY: init.y,
  });
  el.dispatchEvent(event);
  return event;
}

/** Pointer positions for a pair centred on (100, 100), 40 px apart, at `angleDeg` (y down: clockwise positive). */
function pair(angleDeg: number) {
  const a = angleDeg * DEG;
  return [
    { x: 100 - 20 * Math.cos(a), y: 100 - 20 * Math.sin(a) },
    { x: 100 + 20 * Math.cos(a), y: 100 + 20 * Math.sin(a) },
  ];
}

function startPair(el: HTMLElement) {
  const [p0, p1] = pair(0);
  fire(el, 'pointerdown', { pointerId: 1, ...p0 });
  fire(el, 'pointerdown', { pointerId: 2, ...p1 });
}

function twistTo(el: HTMLElement, angleDeg: number) {
  const [p0, p1] = pair(angleDeg);
  fire(el, 'pointermove', { pointerId: 1, ...p0 });
  fire(el, 'pointermove', { pointerId: 2, ...p1 });
}

function totalAzimuth(rotate: ReturnType<typeof vi.fn>) {
  return rotate.mock.calls.reduce((sum, call) => sum + (call[0] as number), 0);
}

describe('useTwistGesture', () => {
  it('rotates by the twist beyond the dead band, polar 0, no transition', async () => {
    const el = document.createElement('div');
    const rotate = vi.fn();
    await mount({ rotate }, el);
    startPair(el);
    for (let angle = 5; angle <= 30; angle += 5) twistTo(el, angle);
    expect(rotate).toHaveBeenCalled();
    for (const call of rotate.mock.calls) {
      expect(call[1]).toBe(0);
      expect(call[2]).toBe(false);
    }
    expect(Math.abs(totalAzimuth(rotate))).toBeCloseTo(30 * DEG - TWIST_DEADBAND_RAD, 9);
    expect(Math.sign(totalAzimuth(rotate))).toBe(TWIST_SIGN);
  });

  it('yaws a real top-down camera clockwise on screen for a clockwise twist (sign golden)', async () => {
    const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 5000);
    const controls = new CameraControlsImpl(camera, document.createElement('div'));
    controls.setLookAt(0, 100, 0.1, 0, 0, 0, false);
    controls.update(0);
    const screenAngle = () => {
      camera.updateMatrixWorld();
      const projected = new THREE.Vector3(10, 0, 0).project(camera);
      // Screen y is down, so negate NDC y: positive is clockwise on screen.
      return Math.atan2(-projected.y, projected.x);
    };
    expect(screenAngle()).toBeCloseTo(0, 3);

    const el = document.createElement('div');
    await mount(controls, el);
    startPair(el);
    for (let angle = 5; angle <= 30; angle += 5) twistTo(el, angle);
    controls.update(0);

    expect(screenAngle()).toBeCloseTo(30 * DEG - TWIST_DEADBAND_RAD, 4);
    controls.dispose();
  });

  it('never rotates for one pointer, a mouse, a pen, and ignores a third pointer', async () => {
    const el = document.createElement('div');
    const rotate = vi.fn();
    await mount({ rotate }, el);

    fire(el, 'pointerdown', { pointerId: 1, x: 80, y: 100 });
    fire(el, 'pointermove', { pointerId: 1, x: 90, y: 140 });
    expect(rotate).not.toHaveBeenCalled();
    fire(el, 'pointerup', { pointerId: 1, x: 90, y: 140 });

    fire(el, 'pointerdown', { pointerId: 1, x: 80, y: 100, pointerType: 'mouse' });
    fire(el, 'pointerdown', { pointerId: 2, x: 120, y: 100, pointerType: 'mouse' });
    twistTo(el, 40);
    fire(el, 'pointerdown', { pointerId: 1, x: 80, y: 100, pointerType: 'pen' });
    fire(el, 'pointerdown', { pointerId: 2, x: 120, y: 100, pointerType: 'pen' });
    expect(rotate).not.toHaveBeenCalled();

    // A third touch pointer is ignored and does not break the tracked pair.
    const el2 = document.createElement('div');
    const rotate2 = vi.fn();
    await mount({ rotate: rotate2 }, el2);
    startPair(el2);
    fire(el2, 'pointerdown', { pointerId: 3, x: 300, y: 300 });
    fire(el2, 'pointermove', { pointerId: 3, x: 10, y: 10 });
    for (let angle = 5; angle <= 30; angle += 5) twistTo(el2, angle);
    expect(Math.abs(totalAzimuth(rotate2))).toBeCloseTo(30 * DEG - TWIST_DEADBAND_RAD, 9);
  });

  it('starts a fresh pair after either finger lifts or is cancelled', async () => {
    const el = document.createElement('div');
    const rotate = vi.fn();
    await mount({ rotate }, el);
    startPair(el);
    twistTo(el, 4);
    fire(el, 'pointerup', { pointerId: 2, x: 120, y: 100 });
    // The finger comes back where the pair was (4 degrees on); the first 4 degrees must not count towards the dead band.
    fire(el, 'pointerdown', { pointerId: 2, ...pair(4)[1] });
    twistTo(el, 8);
    expect(rotate).not.toHaveBeenCalled();

    fire(el, 'pointercancel', { pointerId: 1, x: 0, y: 0 });
    fire(el, 'pointerdown', { pointerId: 1, ...pair(8)[0] });
    twistTo(el, 12);
    expect(rotate).not.toHaveBeenCalled();
  });

  it('removes its listeners on unmount and when disabled', async () => {
    const el = document.createElement('div');
    const added = vi.spyOn(el, 'addEventListener');
    const removed = vi.spyOn(el, 'removeEventListener');
    const { root, container } = await mount({ rotate: vi.fn() }, el);
    expect(added.mock.calls.map((call) => call[0]).sort()).toEqual(['pointercancel', 'pointerdown', 'pointermove', 'pointerup']);

    await act(async () => root.render(<Harness controls={{ rotate: vi.fn() }} element={el} enabled={false} />));
    expect(removed.mock.calls.map((call) => call[0]).sort()).toEqual(['pointercancel', 'pointerdown', 'pointermove', 'pointerup']);

    removed.mockClear();
    await act(async () => root.render(<Harness controls={{ rotate: vi.fn() }} element={el} enabled />));
    await act(async () => root.unmount());
    mounted = mounted.filter((m) => m.root !== root);
    container.remove();
    expect(removed.mock.calls.map((call) => call[0]).sort()).toEqual(['pointercancel', 'pointerdown', 'pointermove', 'pointerup']);
  });

  it('ignores a twist while disabled (the drag lock) and works again once re-enabled', async () => {
    const el = document.createElement('div');
    const rotate = vi.fn();
    const { root } = await mount({ rotate }, el, false);
    startPair(el);
    for (let angle = 5; angle <= 30; angle += 5) twistTo(el, angle);
    expect(rotate).not.toHaveBeenCalled();

    await act(async () => root.render(<Harness controls={{ rotate }} element={el} enabled />));
    startPair(el);
    for (let angle = 5; angle <= 30; angle += 5) twistTo(el, angle);
    expect(rotate).toHaveBeenCalled();
  });

  it('a pure pinch (distance change, same angle) calls no rotate', async () => {
    const el = document.createElement('div');
    const rotate = vi.fn();
    await mount({ rotate }, el);
    startPair(el);
    fire(el, 'pointermove', { pointerId: 1, x: 40, y: 100 });
    fire(el, 'pointermove', { pointerId: 2, x: 160, y: 100 });
    expect(rotate).not.toHaveBeenCalled();
  });

  it('never cancels or stops the pointer events', async () => {
    const el = document.createElement('div');
    await mount({ rotate: vi.fn() }, el);
    const [p0, p1] = pair(0);
    const events = [
      fire(el, 'pointerdown', { pointerId: 1, ...p0 }),
      fire(el, 'pointerdown', { pointerId: 2, ...p1 }),
      fire(el, 'pointermove', { pointerId: 1, ...pair(20)[0] }),
    ];
    for (const event of events) expect(event.defaultPrevented).toBe(false);
  });
});
