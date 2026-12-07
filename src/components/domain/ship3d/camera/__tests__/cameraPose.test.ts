/**
 * Local look-around, divergence report and RESET VIEW (Phase 39 plan 08, D-02): the pure pose helpers, and the
 * CameraRig behaviour against a fake camera-controls instance (no WebGL in jsdom; drei and fiber are mocked).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, createRef, type Ref } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { poseDiffers, poseFromControls, restPoseFor, type CameraMode, type Extent, type RestPose } from '../cameraModes';
import { CameraRig, type CameraRigHandle } from '../CameraRig';

type Listener = () => void;
interface FakeControls {
  camera: { zoom: number };
  smoothTime: number;
  pos: [number, number, number];
  tgt: [number, number, number];
  setLookAt: ReturnType<typeof vi.fn>;
  zoomTo: ReturnType<typeof vi.fn>;
  setBoundary: ReturnType<typeof vi.fn>;
  emit: (type: string) => void;
}

const h = vi.hoisted(() => ({
  fake: null as unknown as FakeControls,
  reduced: false,
  listenerCount: 0,
}));

vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: unknown) => unknown) =>
    selector({ size: { width: 800, height: 600 }, set: () => {}, gl: { domElement: document.createElement('canvas') } }),
}));
vi.mock('@react-three/drei', async () => {
  const React = await import('react');
  const ACTION = {
    NONE: 0, ROTATE: 1, TRUCK: 2, DOLLY: 3, ZOOM: 4, TOUCH_ROTATE: 5, TOUCH_TRUCK: 6, TOUCH_ZOOM_TRUCK: 7, TOUCH_DOLLY_TRUCK: 8,
  };
  const CameraControls = React.forwardRef(function FakeCameraControls(props: { camera: { zoom: number } }, ref: React.Ref<unknown>) {
    const fake = React.useMemo(() => {
      const listeners: Record<string, Listener[]> = {};
      const f = {
        camera: props.camera,
        smoothTime: 0.25,
        pos: [0, 0, 0] as [number, number, number],
        tgt: [0, 0, 0] as [number, number, number],
        setLookAt: vi.fn((px: number, py: number, pz: number, tx: number, ty: number, tz: number) => {
          f.pos = [px, py, pz];
          f.tgt = [tx, ty, tz];
        }),
        zoomTo: vi.fn((zoom: number) => {
          f.camera.zoom = zoom;
        }),
        setBoundary: vi.fn(),
        getPosition: (v: { set: (x: number, y: number, z: number) => unknown }) => v.set(...f.pos),
        getTarget: (v: { set: (x: number, y: number, z: number) => unknown }) => v.set(...f.tgt),
        addEventListener: (type: string, fn: Listener) => {
          (listeners[type] ??= []).push(fn);
          h.listenerCount += 1;
        },
        removeEventListener: (type: string, fn: Listener) => {
          listeners[type] = (listeners[type] ?? []).filter((l) => l !== fn);
          h.listenerCount -= 1;
        },
        emit: (type: string) => (listeners[type] ?? []).slice().forEach((fn) => fn()),
      };
      return f;
    }, [props.camera]);
    React.useImperativeHandle(ref, () => fake, [fake]);
    h.fake = fake as unknown as FakeControls;
    return null;
  });
  return { CameraControls, CameraControlsImpl: { ACTION } };
});
vi.mock('../../../encounter/useOrientationTransition', () => ({ prefersReducedMotion: () => h.reduced }));

const EXTENT: Extent = { width: 20, depth: 10 };
const VIEWPORT = { width: 800, height: 600 };
const FLOOR_Y = 0;

const base: RestPose = { position: [0, 40, 0], target: [0, 0, 0], zoom: 30 };
const moved = (patch: Partial<RestPose>): RestPose => ({ ...base, ...patch });

describe('poseDiffers', () => {
  it('is false within the tolerances and true beyond them', () => {
    // Position and target tolerance: 1e-3 world units scaled by the larger extent side (20): 0.02.
    expect(poseDiffers(base, moved({ position: [0.01, 40, 0] }), EXTENT)).toBe(false);
    expect(poseDiffers(base, moved({ position: [0.05, 40, 0] }), EXTENT)).toBe(true);
    expect(poseDiffers(base, moved({ target: [0, 0, 0.01] }), EXTENT)).toBe(false);
    expect(poseDiffers(base, moved({ target: [0, 0, 0.05] }), EXTENT)).toBe(true);
    // Zoom tolerance: 1e-3 relative.
    expect(poseDiffers(base, moved({ zoom: 30.01 }), EXTENT)).toBe(false);
    expect(poseDiffers(base, moved({ zoom: 30.2 }), EXTENT)).toBe(true);
  });

  it('counts a non-finite pose as differing', () => {
    expect(poseDiffers(base, moved({ position: [Number.NaN, 40, 0] }), EXTENT)).toBe(true);
    expect(poseDiffers(base, moved({ zoom: Number.NaN }), EXTENT)).toBe(true);
    expect(poseDiffers(moved({ target: [0, Number.POSITIVE_INFINITY, 0] }), base, EXTENT)).toBe(true);
  });
});

describe('poseFromControls', () => {
  it('returns a plain RestPose that equals the rest pose when the camera has not moved', () => {
    const rest = restPoseFor('top-down', EXTENT, VIEWPORT, FLOOR_Y);
    const read = poseFromControls(
      { x: rest.position[0], y: rest.position[1], z: rest.position[2] },
      { x: rest.target[0], y: rest.target[1], z: rest.target[2] },
      rest.zoom,
    );
    expect(read).toEqual(rest);
    expect(poseDiffers(rest, read, EXTENT)).toBe(false);
  });
});

describe('CameraRig look-around and RESET VIEW', () => {
  let mounted: { root: Root; container: HTMLDivElement }[] = [];

  beforeAll(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  beforeEach(() => {
    h.reduced = false;
    h.listenerCount = 0;
  });

  afterEach(async () => {
    for (const { root, container } of mounted) {
      await act(async () => root.unmount());
      container.remove();
    }
    mounted = [];
  });

  function rig(mode: CameraMode, sharedKey: string, onPoseDiverged: (d: boolean) => void, ref: Ref<CameraRigHandle>) {
    return createElement(CameraRig, { mode, extent: EXTENT, floorY: FLOOR_Y, sharedKey, onPoseDiverged, ref });
  }

  async function mount(mode: CameraMode = 'top-down', sharedKey = 'a') {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ root, container });
    const onPoseDiverged = vi.fn();
    const ref = createRef<CameraRigHandle>();
    await act(async () => root.render(rig(mode, sharedKey, onPoseDiverged, ref)));
    return { root, onPoseDiverged, ref };
  }

  const lastCall = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls[fn.mock.calls.length - 1];

  it('reports a diverged pose after a control end, and not diverged again once RESET VIEW settles', async () => {
    const { onPoseDiverged, ref } = await mount();
    const rest = restPoseFor('top-down', EXTENT, VIEWPORT, FLOOR_Y);
    expect(onPoseDiverged).not.toHaveBeenCalled();

    await act(async () => {
      h.fake.pos = [5, rest.position[1], 0];
      h.fake.emit('controlend');
    });
    expect(onPoseDiverged.mock.calls).toEqual([[true]]);

    // A second event while still diverged reports nothing new.
    await act(async () => h.fake.emit('rest'));
    expect(onPoseDiverged.mock.calls).toEqual([[true]]);

    h.fake.setLookAt.mockClear();
    h.fake.zoomTo.mockClear();
    await act(async () => ref.current?.resetView());
    expect(lastCall(h.fake.setLookAt)).toEqual([...rest.position, ...rest.target, true]);
    expect(lastCall(h.fake.zoomTo)).toEqual([rest.zoom, true]);

    await act(async () => h.fake.emit('rest'));
    expect(onPoseDiverged.mock.calls).toEqual([[true], [false]]);
  });

  it('reports a zoom change as diverged', async () => {
    const { onPoseDiverged } = await mount();
    await act(async () => {
      h.fake.camera.zoom = h.fake.camera.zoom * 2;
      h.fake.emit('controlend');
    });
    expect(onPoseDiverged.mock.calls).toEqual([[true]]);
  });

  it('resets with no transition under reduced motion', async () => {
    h.reduced = true;
    const { onPoseDiverged, ref } = await mount();
    await act(async () => {
      h.fake.pos = [5, 40, 0];
      h.fake.emit('controlend');
    });
    h.fake.setLookAt.mockClear();
    h.fake.zoomTo.mockClear();
    await act(async () => ref.current?.resetView());
    expect(lastCall(h.fake.setLookAt)?.[6]).toBe(false);
    expect(lastCall(h.fake.zoomTo)?.[1]).toBe(false);
    expect(lastCall(onPoseDiverged)).toEqual([false]);
  });

  it('snaps to the rest pose with no transition when the shared key changes, and reports not diverged', async () => {
    const { root, onPoseDiverged, ref } = await mount('top-down', 'a');
    await act(async () => {
      h.fake.pos = [5, 40, 0];
      h.fake.emit('controlend');
    });
    expect(lastCall(onPoseDiverged)).toEqual([true]);

    h.fake.setLookAt.mockClear();
    await act(async () => root.render(rig('top-down', 'b', onPoseDiverged, ref)));
    expect(h.fake.setLookAt).toHaveBeenCalledTimes(1);
    expect(lastCall(h.fake.setLookAt)?.[6]).toBe(false);
    expect(lastCall(onPoseDiverged)).toEqual([false]);
  });

  it('sets the 0.5 s return through smoothTime for the reset only, and restores it afterwards', async () => {
    const { ref } = await mount();
    expect(h.fake.smoothTime).toBe(0.25);
    await act(async () => ref.current?.resetView());
    expect(h.fake.smoothTime).toBe(0.5);
    await act(async () => h.fake.emit('rest'));
    expect(h.fake.smoothTime).toBe(0.25);

    // A new drag also restores it, so dragging stays responsive.
    await act(async () => ref.current?.resetView());
    expect(h.fake.smoothTime).toBe(0.5);
    await act(async () => h.fake.emit('controlstart'));
    expect(h.fake.smoothTime).toBe(0.25);
  });

  it('removes its controls listeners on unmount', async () => {
    const { root } = await mount();
    expect(h.listenerCount).toBeGreaterThan(0);
    await act(async () => root.unmount());
    mounted = [];
    expect(h.listenerCount).toBe(0);
  });
});
