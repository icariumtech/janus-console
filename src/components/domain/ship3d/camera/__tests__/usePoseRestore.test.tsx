/**
 * usePoseRestore (Phase 40 plan 12, D-13, D-14, VIEW-09, T-40-39): restore the display's own look-around when the
 * controls appear, save it at the end of a gesture, clear it on demand. Uses a real camera-controls instance on a
 * real orthographic camera, so the applied numbers are the ones the controls hold.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { CameraControlsImpl } from '@react-three/drei';
import { POSE_KEY_PREFIX, loadPose, savePose, type PoseReport, type PoseWire, type StorageLike } from '../poseStore';
import { usePoseRestore } from '../usePoseRestore';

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

const WIRE: PoseWire = { slug: 'base_alpha', projection: 'top-down', rotationOffset: 90, deckId: 'main' };
const KEY = `${POSE_KEY_PREFIX}base_alpha`;
const POSE = { position: [3, 80, 4] as [number, number, number], target: [3, 0, 4] as [number, number, number], zoom: 2.5 };

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { map: Map<string, string> } {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function makeControls() {
  const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 5000);
  const controls = new CameraControlsImpl(camera, document.createElement('div'));
  controls.setLookAt(0, 100, 0.1, 0, 0, 0, false);
  controls.zoomTo(1, false);
  controls.update(0);
  return { camera, controls };
}

function positionOf(controls: CameraControlsImpl) {
  return controls.getPosition(new THREE.Vector3(), true);
}

let mounted: { root: Root; container: HTMLDivElement }[] = [];
let api: { clear: () => void } | null = null;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  api = null;
});

function Harness(props: {
  controls: CameraControlsImpl | null;
  storage: StorageLike | null;
  wire: PoseWire;
  onRestored?: () => void;
  onReport?: (report: PoseReport | null) => void;
  viewHeight?: number;
}) {
  api = usePoseRestore(props);
  return null;
}

async function mount(props: {
  controls: CameraControlsImpl | null;
  storage: StorageLike | null;
  wire?: PoseWire;
  onRestored?: () => void;
  onReport?: (report: PoseReport | null) => void;
  viewHeight?: number;
}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const render = (next: typeof props) => act(async () => root.render(<Harness {...next} wire={next.wire ?? WIRE} />));
  await render(props);
  return { render };
}

const end = (controls: CameraControlsImpl) => controls.dispatchEvent({ type: 'controlend' } as never);

describe('usePoseRestore: restore on appear (Test 3, D-13, D-14)', () => {
  it('applies a stored pose that matches the wire once, and reports it', async () => {
    const storage = memoryStorage();
    savePose(storage, WIRE, POSE);
    const { camera, controls } = makeControls();
    const onRestored = vi.fn();
    const { render } = await mount({ controls, storage, onRestored });
    const p = positionOf(controls);
    expect([p.x, p.y, p.z].map((n) => Math.round(n))).toEqual([3, 80, 4]);
    controls.update(0);
    expect(camera.zoom).toBeCloseTo(2.5, 5);
    expect(onRestored).toHaveBeenCalledTimes(1);
    // A re-render with the same controls never re-applies it.
    controls.setLookAt(9, 90, 9, 9, 0, 9, false);
    await render({ controls, storage, onRestored });
    expect(positionOf(controls).x).toBeCloseTo(9, 3);
    expect(onRestored).toHaveBeenCalledTimes(1);
  });

  it('applies nothing for no entry, a malformed entry, or any single mismatching wire value', async () => {
    const mismatches: PoseWire[] = [
      { ...WIRE, projection: 'iso' },
      { ...WIRE, rotationOffset: 180 },
      { ...WIRE, deckId: 'deck_up' },
    ];
    const cases: (StorageLike | null)[] = [memoryStorage(), memoryStorage({ [KEY]: '{"v":1,' }), memoryStorage({ [KEY]: '"x"' }), null];
    for (const wire of mismatches) {
      const s = memoryStorage();
      savePose(s, WIRE, POSE);
      cases.push(s);
      // The storage holds a pose for WIRE; the live wire differs.
      const { controls } = makeControls();
      const onRestored = vi.fn();
      await mount({ controls, storage: s, wire, onRestored });
      expect(positionOf(controls).y).toBeCloseTo(100, 3);
      expect(onRestored).not.toHaveBeenCalled();
    }
    for (const storage of cases.slice(0, 4)) {
      const { controls } = makeControls();
      const onRestored = vi.fn();
      await mount({ controls, storage, onRestored });
      expect(positionOf(controls).y).toBeCloseTo(100, 3);
      expect(onRestored).not.toHaveBeenCalled();
    }
  });

  it('applies the stored pose again to the fresh controls of a mode change', async () => {
    const storage = memoryStorage();
    savePose(storage, WIRE, POSE);
    const first = makeControls();
    const { render } = await mount({ controls: null, storage });
    expect(positionOf(first.controls).y).toBeCloseTo(100, 3);
    await render({ controls: first.controls, storage });
    expect(positionOf(first.controls).y).toBeCloseTo(80, 3);
    const second = makeControls();
    await render({ controls: second.controls, storage });
    expect(positionOf(second.controls).y).toBeCloseTo(80, 3);
  });
});

describe('usePoseRestore: save at the end of a gesture (Test 4, D-14)', () => {
  it('saves the current pose with the current wire once per controlend, and never on mount', async () => {
    const storage = memoryStorage();
    const setItem = vi.spyOn(storage, 'setItem');
    const { camera, controls } = makeControls();
    await mount({ controls, storage });
    expect(setItem).not.toHaveBeenCalled();
    controls.setLookAt(5, 60, 6, 5, 0, 6, false);
    camera.zoom = 3;
    end(controls);
    expect(setItem).toHaveBeenCalledTimes(1);
    const saved = loadPose(storage, WIRE);
    expect(saved?.position.map(Math.round)).toEqual([5, 60, 6]);
    expect(saved?.target.map((n) => Math.round(n))).toEqual([5, 0, 6]);
    expect(saved?.zoom).toBe(3);
    end(controls);
    expect(setItem).toHaveBeenCalledTimes(2);
  });

  it('stops listening when the controls go away', async () => {
    const storage = memoryStorage();
    const setItem = vi.spyOn(storage, 'setItem');
    const { controls } = makeControls();
    const { render } = await mount({ controls, storage });
    await render({ controls: null, storage });
    end(controls);
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe('usePoseRestore: clear (Test 5)', () => {
  it('removes the stored entry', async () => {
    const storage = memoryStorage();
    savePose(storage, WIRE, POSE);
    const { controls } = makeControls();
    await mount({ controls, storage });
    expect(storage.map.has(KEY)).toBe(true);
    api?.clear();
    expect(storage.map.has(KEY)).toBe(false);
  });

  it('does nothing without a storage', async () => {
    const { controls } = makeControls();
    await mount({ controls, storage: null });
    expect(() => api?.clear()).not.toThrow();
  });
});

describe('usePoseRestore: a hostile storage (Test 6, T-40-39)', () => {
  it('never throws out of the hook, on load, save or clear', async () => {
    const boom = () => {
      throw new Error('storage disabled');
    };
    const storage: StorageLike = { getItem: boom, setItem: boom, removeItem: boom };
    const { controls } = makeControls();
    await mount({ controls, storage });
    expect(positionOf(controls).y).toBeCloseTo(100, 3);
    expect(() => end(controls)).not.toThrow();
    expect(() => api?.clear()).not.toThrow();
  });
});

describe('usePoseRestore: reporting the pose to the server (Phase 41, the GM Player View card)', () => {
  it('reports the pose with its wire and canvas height after a gesture, and reports null when cleared', async () => {
    const { controls } = makeControls();
    const onReport = vi.fn();
    await mount({ controls, storage: memoryStorage(), onReport, viewHeight: 1080 });
    controls.setLookAt(3, 80, 4, 3, 0, 4, false);
    controls.zoomTo(2.5, false);
    controls.update(0);
    end(controls);
    expect(onReport).toHaveBeenCalledTimes(1);
    const report = onReport.mock.calls[0][0] as PoseReport;
    expect(report.wire).toEqual(WIRE);
    expect(report.viewHeight).toBe(1080);
    expect(report.pose.zoom).toBeCloseTo(2.5, 5);
    expect(report.pose.position.map(Math.round)).toEqual([3, 80, 4]);
    await act(async () => api!.clear());
    expect(onReport).toHaveBeenLastCalledWith(null);
  });

  it('reports a wheel zoom once the camera rests (the wheel emits no controlend), and not a programmatic move', async () => {
    const { controls } = makeControls();
    const onReport = vi.fn();
    await mount({ controls, storage: memoryStorage(), onReport, viewHeight: 700 });
    // A programmatic move that rests reports nothing.
    controls.dispatchEvent({ type: 'rest' } as never);
    expect(onReport).not.toHaveBeenCalled();
    // A wheel on the element marks a gesture; the report waits for the rest, then carries the settled zoom.
    (controls as unknown as { _domElement: HTMLElement })._domElement.dispatchEvent(new Event('wheel'));
    expect(onReport).not.toHaveBeenCalled();
    controls.zoomTo(3, false);
    controls.update(0);
    controls.dispatchEvent({ type: 'rest' } as never);
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(onReport.mock.calls[0][0].pose.zoom).toBeCloseTo(3, 5);
    controls.dispatchEvent({ type: 'rest' } as never);
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it('reports a pose it restored, so a reloaded terminal tells the server again', async () => {
    const storage = memoryStorage();
    savePose(storage, WIRE, POSE);
    const { controls } = makeControls();
    const onReport = vi.fn();
    await mount({ controls, storage, onReport, viewHeight: 900 });
    expect(onReport).toHaveBeenCalledTimes(1);
    expect((onReport.mock.calls[0][0] as PoseReport).viewHeight).toBe(900);
  });

  it('reports nothing without a callback (the GM console and the other surfaces)', async () => {
    const { controls } = makeControls();
    await mount({ controls, storage: memoryStorage() });
    end(controls);
    await act(async () => api!.clear());
  });
});
