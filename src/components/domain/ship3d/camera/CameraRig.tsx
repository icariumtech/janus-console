/**
 * CameraRig — the camera of the 3D encounter view (Phase 39, D-01, D-02, D-04). R3F content: it must render inside
 * a <Canvas>, as the `cameraRig` of HologramCanvas, where it takes the place of the default OrbitControls.
 *
 * It owns two cameras, an orthographic one for the top-down mode and a perspective one for the orbit mode, and
 * makes the active one the default camera of the R3F store. drei `CameraControls` is keyed on the mode, so a
 * change of mode is a clean remount with the new camera (an instant cut, no interpolation: assumption 2).
 *
 * Whenever `sharedKey` changes (a GM change of mode or rotation offset) the camera jumps to the shared rest
 * pose with no transition (D-02) and the stored local pose is cleared (D-14). A deck switch is not a trigger: the
 * camera stays where it is while the decks crossfade (D-19). Pan, zoom and orbit by the user survive everything
 * else, including the polling re-renders and a model that gains a revealed room: the effect depends on the key alone.
 *
 * With a `pose` context the rig restores the display's own look-around after a reload (D-13, D-14): the shared rest
 * pose goes on first, then a stored pose that matches the wire is applied on top of it, and a gesture end saves it.
 *
 * No drei auto-fit wrapper anywhere on this path: it writes the camera in its own frame loop and fights the controls.
 * camera-controls' box-fit helpers are unsupported for orthographic cameras, so the rest pose comes from
 * `cameraModes` instead.
 */
import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { CameraControls, CameraControlsImpl } from '@react-three/drei';
import {
  ORBIT_FOV_DEG,
  controlActionsFor,
  panOnlyActionsFor,
  controlLimitsFor,
  poseDiffers,
  poseFromControls,
  restPoseFor,
  type CameraMode,
  type Extent,
  type RestPose,
} from './cameraModes';
import { prefersReducedMotion } from '../../encounter/useOrientationTransition';
import { useTwistGesture } from './useTwistGesture';
import type { DragLock } from './dragLock';
import type { PoseWire, StorageLike } from './poseStore';
import { usePoseRestore } from './usePoseRestore';
import type { FollowPose, PoseReport } from './poseStore';

/** Stands in when no drag lock is given: never locked, nothing to subscribe to. */
const NO_LOCK_SUBSCRIBE = () => () => {};
const NEVER_LOCKED = () => false;
/** Stands in when the rig has no pose context: a wire with no slug never stores or restores anything. */
const NO_WIRE: PoseWire = { slug: '', projection: '', rotationOffset: 0, deckId: '' };

export interface CameraRigProps {
  mode: CameraMode;
  /** World-unit footprint of the drawn deck, after the ship yaw. */
  extent: Extent;
  /** World Y of the drawn deck's floor. */
  floorY: number;
  /** Changes when the camera must snap back to the rest pose: mode or rotation offset. Never the deck (D-19). */
  sharedKey: string;
  /**
   * Called when the local pose starts or stops differing from the shared pose (D-02): after a user control ends
   * or the camera comes to rest away from it, and after RESET VIEW or a shared-view change brings it back.
   * Called on a change only, never with the initial not-diverged state.
   */
  onPoseDiverged?: (diverged: boolean) => void;
  /**
   * The token drag lock (Phase 40, D-01). While it is held the controls and the twist gesture are off, so a drag
   * never falls through to an orbit, pan, zoom or twist. Applied synchronously from the lock's own notification.
   */
  dragLock?: DragLock;
  /** Two-finger twist yaws the view (default true). A passive map surface turns it off (Phase 41 D-05). */
  twist?: boolean;
  /**
   * Editor surface (Phase 42 D-09): one pointer pans and nothing rotates. Applies to the top-down camera only; the
   * stock top-down map (left drag yaws) and the orbit camera are unchanged.
   */
  panOnly?: boolean;
  /**
   * The local pose store and the wire values a saved pose must match (D-13, D-14). Absent: no restore and no save.
   * `storage` is null when the browser refuses sessionStorage.
   */
  pose?: { storage: StorageLike | null; wire: PoseWire };
  /** The terminal reports its pose here (see `usePoseRestore`). Absent: nothing is reported. */
  onPoseReport?: (report: PoseReport | null) => void;
  /**
   * A pose to mirror (the GM Player View card): applied over the shared rest pose, with the orthographic zoom scaled
   * to this canvas. Null: the shared rest pose. Absent: no mirroring.
   */
  followPose?: FollowPose | null;
}

/** Imperative handle of the rig: the RESET VIEW button of the overlay UI calls `resetView`. */
export interface CameraRigHandle {
  /** Return to the shared pose over 0.5 s, or instantly under reduced motion (D-02). */
  resetView(): void;
}

const NEAR = 0.1;
const FAR = 5000;
const { ACTION } = CameraControlsImpl;
/** camera-controls smooth time for the RESET VIEW return: about 0.5 s (UI-SPEC), restored at the next rest or drag. */
export const RESET_SMOOTH_TIME_S = 0.5;

export const CameraRig = forwardRef<CameraRigHandle, CameraRigProps>(function CameraRig(
  { mode, extent, floorY, sharedKey, onPoseDiverged, dragLock, pose, twist = true, panOnly, onPoseReport, followPose },
  handleRef,
) {
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const set = useThree((state) => state.set);
  const gl = useThree((state) => state.gl);
  const controlsRef = useRef<CameraControlsImpl | null>(null);
  // The same instance as state, so the twist hook re-binds when the keyed controls remount on a mode change.
  const [controls, setControls] = useState<CameraControlsImpl | null>(null);
  const bindControls = useCallback((instance: CameraControlsImpl | null) => {
    controlsRef.current = instance;
    setControls(instance);
  }, []);
  // The token drag lock as a boolean for React (the twist hook). The controls themselves are switched below from the
  // lock's own synchronous notification, never from this state, which only updates after the press has been seen.
  const dragLocked = useSyncExternalStore(
    dragLock ? dragLock.subscribe : NO_LOCK_SUBSCRIBE,
    dragLock ? dragLock.isLocked : NEVER_LOCKED,
  );
  // Two-finger twist yaws the view in both modes (D-04); camera-controls has no twist action of its own.
  useTwistGesture({ controls, element: gl.domElement, enabled: twist && !dragLocked });

  // Lock the controls synchronously (D-01): the subscriber runs inside `lock()`, in the capture-phase press, before
  // camera-controls reads the same pointer-down. Re-applied for the fresh controls a mode change remounts.
  useLayoutEffect(() => {
    if (!controls || !dragLock) return undefined;
    const apply = () => {
      controls.enabled = !dragLock.isLocked();
    };
    apply();
    const unsubscribe = dragLock.subscribe(apply);
    return () => {
      unsubscribe();
      controls.enabled = true;
    };
  }, [controls, dragLock]);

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
  const { mouseButtons, touches } =
    panOnly === true && mode === 'top-down' ? panOnlyActionsFor(ACTION) : controlActionsFor(mode, ACTION);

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

  // Whether the local pose has been reported as diverged, and the pose last applied as the shared one. The applied
  // pose is read back from the controls, not taken from `restPoseFor`: the controls clamp it (the top-down polar
  // lock moves the camera a hair off vertical), and the comparison must be against what the controls really hold.
  const divergedRef = useRef(false);
  const appliedRef = useRef<RestPose | null>(null);
  const onPoseDivergedRef = useRef(onPoseDiverged);
  onPoseDivergedRef.current = onPoseDiverged;
  const savedSmoothTime = useRef<number | null>(null);
  const scratch = useMemo(() => ({ position: new THREE.Vector3(), target: new THREE.Vector3() }), []);

  const report = (diverged: boolean) => {
    if (divergedRef.current === diverged) return;
    divergedRef.current = diverged;
    onPoseDivergedRef.current?.(diverged);
  };

  // Put the controls on the shared rest pose, with or without the smooth transition. The end values are read back
  // straight away: they are set synchronously, so the applied pose is known before the transition has run.
  const applyRestPose = (transition: boolean) => {
    const instance = controlsRef.current;
    if (!instance) return;
    const f = framing.current;
    const pose = restPoseFor(mode, f.extent, { width: f.width, height: f.height }, f.floorY);
    instance.setLookAt(...pose.position, ...pose.target, transition);
    instance.zoomTo(pose.zoom, transition);
    instance.getPosition(scratch.position, true);
    instance.getTarget(scratch.target, true);
    appliedRef.current = poseFromControls(scratch.position, scratch.target, pose.zoom);
  };
  // The imperative handle and the control listeners below outlive a render; they call the latest closure.
  const applyRestPoseRef = useRef(applyRestPose);
  applyRestPoseRef.current = applyRestPose;

  // Compare the local pose with the shared one and report a change of divergence.
  const evaluatePose = () => {
    const instance = controlsRef.current;
    const applied = appliedRef.current;
    if (!instance || !applied) return;
    instance.getPosition(scratch.position, true);
    instance.getTarget(scratch.target, true);
    const zoom = mode === 'top-down' ? orthographic.zoom : 1;
    const current = poseFromControls(scratch.position, scratch.target, zoom);
    report(poseDiffers(applied, current, framing.current.extent));
  };
  const evaluatePoseRef = useRef(evaluatePose);
  evaluatePoseRef.current = evaluatePose;

  // The stored local pose (D-13, D-14): applied on top of the shared rest pose when the controls appear, saved at the
  // end of a gesture, cleared by RESET VIEW and by a GM change. A restored pose differs from the shared one, so
  // the divergence is reported.
  const restoreWire = pose?.wire ?? NO_WIRE;
  const { clear: clearStoredPose } = usePoseRestore({
    controls,
    storage: pose?.storage ?? null,
    wire: restoreWire,
    onRestored: () => evaluatePoseRef.current(),
    onReport: onPoseReport,
    viewHeight: size.height,
  });

  // Snap to the rest pose on a GM change (D-02): no transition, and a GM change always ends a local look-around,
  // so the stored pose goes too (D-14). The first run (mount, reload, reconnect) keeps it for the restore above.
  // Depends on the key alone, so polling re-renders and a model that gains a revealed room never undo the
  // player's own pan and zoom.
  const lastSharedKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    const previous = lastSharedKey.current;
    lastSharedKey.current = sharedKey;
    if (!controlsRef.current) return;
    applyRestPoseRef.current(false);
    report(false);
    if (previous !== null && previous !== sharedKey) clearStoredPose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedKey]);

  // Mirror a reported pose (the GM Player View card). The shared rest pose is applied first (above), then the pose
  // on top of it with no transition; a null pose, or a shared-view change, returns to the rest pose. An orthographic
  // zoom is px per grid cell, so it is scaled by this canvas' height over the reporting canvas' height.
  const followedRef = useRef(false);
  useLayoutEffect(() => {
    if (followPose === undefined || !controls) return;
    // The canvas runs frameloop "demand": a camera move with no transition draws nothing until a frame is requested.
    if (!followPose) {
      if (followedRef.current) {
        applyRestPoseRef.current(false);
        invalidate();
      }
      followedRef.current = false;
      return;
    }
    controls.setLookAt(...followPose.position, ...followPose.target, false);
    if (mode === 'top-down') controls.zoomTo(followPose.zoom * (size.height / followPose.viewHeight), false);
    followedRef.current = true;
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls, followPose, sharedKey, size.height, mode]);

  useImperativeHandle(
    handleRef,
    () => ({
      resetView() {
        const instance = controlsRef.current;
        if (!instance) return;
        const instant = prefersReducedMotion();
        if (!instant) {
          if (savedSmoothTime.current === null) savedSmoothTime.current = instance.smoothTime;
          instance.smoothTime = RESET_SMOOTH_TIME_S;
        }
        applyRestPoseRef.current(!instant);
        clearStoredPose();
        // The animated return reports not diverged when the camera comes to rest on the shared pose.
        if (instant) report(false);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Watch the local pose: after a user control ends and whenever the camera comes to rest (a twist, a damped
  // glide and the RESET VIEW return all end in a rest), compare it with the shared pose.
  useLayoutEffect(() => {
    if (!controls) return undefined;
    const restoreSmoothTime = () => {
      if (savedSmoothTime.current === null) return;
      controls.smoothTime = savedSmoothTime.current;
      savedSmoothTime.current = null;
    };
    const evaluate = () => evaluatePoseRef.current();
    const onControlStart = () => restoreSmoothTime();
    const onRest = () => {
      restoreSmoothTime();
      evaluate();
    };
    controls.addEventListener('controlstart', onControlStart);
    controls.addEventListener('controlend', evaluate);
    controls.addEventListener('rest', onRest);
    return () => {
      controls.removeEventListener('controlstart', onControlStart);
      controls.removeEventListener('controlend', evaluate);
      controls.removeEventListener('rest', onRest);
      savedSmoothTime.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls, mode, orthographic, scratch]);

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
