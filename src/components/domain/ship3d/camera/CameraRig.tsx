/**
 * CameraRig — the camera of the 3D encounter view (Phase 39, D-01, D-02, D-04). R3F content: it must render inside
 * a <Canvas>, as the `cameraRig` of HologramCanvas, where it takes the place of the default OrbitControls.
 *
 * It owns two cameras, an orthographic one for the top-down mode and a perspective one for the orbit mode, and
 * makes the active one the default camera of the R3F store. drei `CameraControls` is keyed on the mode, so a
 * change of mode is a clean remount with the new camera (an instant cut, no interpolation: assumption 2).
 *
 * Whenever `sharedKey` changes (a GM change of mode, rotation offset or deck) the camera jumps to the shared rest
 * pose with no transition (D-02). Pan, zoom and orbit by the user survive everything else, including the polling
 * re-renders and a model that gains a revealed room: the effect depends on the key alone.
 *
 * No drei auto-fit wrapper anywhere on this path: it writes the camera in its own frame loop and fights the controls.
 * camera-controls' box-fit helpers are unsupported for orthographic cameras, so the rest pose comes from
 * `cameraModes` instead.
 */
import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { CameraControls, CameraControlsImpl } from '@react-three/drei';
import {
  ORBIT_FOV_DEG,
  controlActionsFor,
  controlLimitsFor,
  restPoseFor,
  type CameraMode,
  type Extent,
} from './cameraModes';
import { useTwistGesture } from './useTwistGesture';

export interface CameraRigProps {
  mode: CameraMode;
  /** World-unit footprint of the drawn deck, after the ship yaw. */
  extent: Extent;
  /** World Y of the drawn deck's floor. */
  floorY: number;
  /** Changes when the camera must snap back to the rest pose: mode, rotation offset or deck. */
  sharedKey: string;
  /** Called when the local pose starts or stops differing from the shared pose (scaffold: never called). */
  onPoseDiverged?: (diverged: boolean) => void;
}

/** Imperative handle of the rig (scaffold: resetView does nothing yet). */
export interface CameraRigHandle {
  resetView(): void;
}

const NEAR = 0.1;
const FAR = 5000;
const { ACTION } = CameraControlsImpl;

export const CameraRig = forwardRef<CameraRigHandle, CameraRigProps>(function CameraRig(
  { mode, extent, floorY, sharedKey },
  handleRef,
) {
  useImperativeHandle(handleRef, () => ({ resetView() {} }), []);
  const size = useThree((state) => state.size);
  const set = useThree((state) => state.set);
  const gl = useThree((state) => state.gl);
  const controlsRef = useRef<CameraControlsImpl | null>(null);
  // The same instance as state, so the twist hook re-binds when the keyed controls remount on a mode change.
  const [controls, setControls] = useState<CameraControlsImpl | null>(null);
  const bindControls = useCallback((instance: CameraControlsImpl | null) => {
    controlsRef.current = instance;
    setControls(instance);
  }, []);
  // Two-finger twist yaws the view in both modes (D-04); camera-controls has no twist action of its own.
  useTwistGesture({ controls, element: gl.domElement, enabled: true });

  const orthographic = useMemo(() => new THREE.OrthographicCamera(-1, 1, 1, -1, NEAR, FAR), []);
  const perspective = useMemo(() => new THREE.PerspectiveCamera(ORBIT_FOV_DEG, 1, NEAR, FAR), []);
  const camera = mode === 'top-down' ? orthographic : perspective;

  // The active camera becomes the default one, before the first frame is drawn.
  useLayoutEffect(() => {
    set({ camera });
  }, [camera, set]);

  // The orthographic frustum is the canvas in CSS px, so its zoom is CSS px per grid cell. Keep the perspective
  // aspect in step too, whichever camera is active.
  useLayoutEffect(() => {
    orthographic.left = size.width / -2;
    orthographic.right = size.width / 2;
    orthographic.top = size.height / 2;
    orthographic.bottom = size.height / -2;
    orthographic.updateProjectionMatrix();
    perspective.aspect = size.width / Math.max(size.height, 1);
    perspective.updateProjectionMatrix();
  }, [orthographic, perspective, size.width, size.height]);

  // Limits and actions of the active mode (D-04). Re-derived when the footprint or the canvas changes; the
  // action objects are cached per mode, so their identity is stable across renders (drei re-applies props).
  const { width, height } = size;
  const limits = useMemo(
    () => controlLimitsFor(mode, { width: extent.width, depth: extent.depth }, { width, height }, floorY),
    [mode, extent.width, extent.depth, width, height, floorY],
  );
  const { mouseButtons, touches } = controlActionsFor(mode, ACTION);

  // The pan target stays inside the footprint grown by 25 percent. Runs again for the fresh controls of a mode
  // change (mode is part of `limits`), and before the rest pose below so the pose is clamped by the same box.
  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.setBoundary(new THREE.Box3(new THREE.Vector3(...limits.boundary.min), new THREE.Vector3(...limits.boundary.max)));
  }, [limits]);

  // The latest framing numbers, read by the snap below without making it depend on them.
  const framing = useRef({ extent, floorY, width, height });
  framing.current = { extent, floorY, width, height };

  // Snap to the rest pose on a GM change (D-02): no transition. Depends on the key alone, so polling re-renders
  // and a model that gains a revealed room never undo the player's own pan and zoom.
  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const f = framing.current;
    const pose = restPoseFor(mode, f.extent, { width: f.width, height: f.height }, f.floorY);
    controls.setLookAt(...pose.position, ...pose.target, false);
    controls.zoomTo(pose.zoom, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedKey]);

  // Only the limits that apply to the active camera are passed, and never `undefined`. The controls are keyed on
  // the mode, so each instance starts from the camera-controls defaults for its own camera type.
  const limitProps =
    mode === 'top-down'
      ? { minZoom: limits.minZoom, maxZoom: limits.maxZoom }
      : { minDistance: limits.minDistance, maxDistance: limits.maxDistance };
  return (
    <CameraControls
      key={mode}
      ref={bindControls}
      makeDefault
      camera={camera}
      minPolarAngle={limits.minPolarAngle}
      maxPolarAngle={limits.maxPolarAngle}
      // The action numbers are the camera-controls ACTION constants; the library types them as literal unions.
      mouseButtons={mouseButtons as CameraControlsImpl['mouseButtons']}
      touches={touches as CameraControlsImpl['touches']}
      {...limitProps}
    />
  );
});
