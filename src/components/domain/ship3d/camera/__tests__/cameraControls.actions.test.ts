/**
 * controlActionsFor: the per-mode mouse and touch actions of the encounter cameras (Phase 39 plan 01, D-04).
 * `ACTION` comes from the installed camera-controls class, so a renamed or removed constant fails here instead of
 * silently becoming `undefined` (which camera-controls would read as "no action").
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CameraControlsImpl } from '@react-three/drei';
import { TOP_DOWN_POLAR_RAD, controlActionsFor, panOnlyActionsFor } from '../cameraModes';

const { ACTION } = CameraControlsImpl;

describe('controlActionsFor', () => {
  it('knows every action constant it uses', () => {
    for (const key of ['NONE', 'ROTATE', 'TRUCK', 'ZOOM', 'DOLLY', 'TOUCH_ROTATE', 'TOUCH_TRUCK', 'TOUCH_ZOOM_TRUCK', 'TOUCH_DOLLY_TRUCK'] as const) {
      expect(typeof ACTION[key]).toBe('number');
    }
  });

  it('top-down: one finger pans, two fingers pan and zoom, left drag yaws, right drag pans, wheel zooms', () => {
    const { mouseButtons, touches } = controlActionsFor('top-down', ACTION);
    expect(touches).toEqual({ one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.TOUCH_TRUCK });
    expect(mouseButtons).toEqual({ left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.ZOOM });
  });

  it('orbit: one finger orbits, two fingers pan and pinch, left drag orbits, right drag pans, wheel dollies', () => {
    const { mouseButtons, touches } = controlActionsFor('orbit', ACTION);
    expect(touches).toEqual({ one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_DOLLY_TRUCK, three: ACTION.TOUCH_TRUCK });
    expect(mouseButtons).toEqual({ left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.DOLLY });
  });

  it('returns the same objects on every call, so the rig re-applies identical props each render', () => {
    expect(controlActionsFor('top-down', ACTION)).toBe(controlActionsFor('top-down', ACTION));
    expect(controlActionsFor('orbit', ACTION)).toBe(controlActionsFor('orbit', ACTION));
  });
});

describe('panOnlyActionsFor (Phase 42 D-09)', () => {
  it('left, right and one finger all pan; the wheel and a pinch zoom; nothing rotates', () => {
    const { mouseButtons, touches } = panOnlyActionsFor(ACTION);
    expect(mouseButtons).toEqual({ left: ACTION.TRUCK, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.ZOOM });
    expect(touches).toEqual({ one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.TOUCH_TRUCK });
    const all = [...Object.values(mouseButtons), ...Object.values(touches)];
    expect(all).not.toContain(ACTION.ROTATE);
    expect(all).not.toContain(ACTION.TOUCH_ROTATE);
  });

  it('returns the same object for the same ACTION', () => {
    expect(panOnlyActionsFor(ACTION)).toBe(panOnlyActionsFor(ACTION));
  });

  it('leaves the stock top-down map unchanged (left is still ROTATE)', () => {
    expect(controlActionsFor('top-down', ACTION).mouseButtons.left).toBe(ACTION.ROTATE);
    expect(panOnlyActionsFor(ACTION)).not.toBe(controlActionsFor('top-down', ACTION));
  });
});

describe('a real camera-controls instance accepts the actions', () => {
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

  function apply(camera: THREE.OrthographicCamera | THREE.PerspectiveCamera, mode: 'top-down' | 'orbit') {
    const controls = new CameraControlsImpl(camera, document.createElement('div'));
    const { mouseButtons, touches } = controlActionsFor(mode, ACTION);
    Object.assign(controls.mouseButtons, mouseButtons);
    Object.assign(controls.touches, touches);
    return controls;
  }

  it('orthographic camera takes the top-down actions and the polar lock', () => {
    const controls = apply(new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 5000), 'top-down');
    controls.minPolarAngle = TOP_DOWN_POLAR_RAD;
    controls.maxPolarAngle = TOP_DOWN_POLAR_RAD;
    expect(controls.touches.one).toBe(ACTION.TOUCH_TRUCK);
    expect(controls.touches.two).toBe(ACTION.TOUCH_ZOOM_TRUCK);
    expect(controls.mouseButtons.wheel).toBe(ACTION.ZOOM);
    expect(controls.mouseButtons.left).toBe(ACTION.ROTATE);
    expect(controls.minPolarAngle).toBe(TOP_DOWN_POLAR_RAD);
    controls.dispose();
  });

  it('perspective camera takes the orbit actions', () => {
    const controls = apply(new THREE.PerspectiveCamera(35, 1.6, 0.1, 5000), 'orbit');
    expect(controls.touches.one).toBe(ACTION.TOUCH_ROTATE);
    expect(controls.touches.two).toBe(ACTION.TOUCH_DOLLY_TRUCK);
    expect(controls.mouseButtons.wheel).toBe(ACTION.DOLLY);
    controls.dispose();
  });
});
