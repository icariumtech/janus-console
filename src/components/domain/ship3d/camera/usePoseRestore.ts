/**
 * usePoseRestore: the local camera pose across a reload or reconnect (Phase 40 plan 12, D-13, D-14, VIEW-09).
 *
 * - When a controls instance appears (first mount, and again for the fresh controls of a mode change) the stored
 *   pose is applied, with no transition, only when `loadPose` says all four wire values still match. The caller has
 *   already put the controls on the shared rest pose, so the wire state is the first paint and the local pose follows.
 * - At the end of a user gesture (`controlend`, never every frame) the current pose is saved with the current wire.
 * - `clear()` removes the stored entry: RESET VIEW, and a GM mode or 90 degree change (the GM wins, D-14).
 *
 * The stored value is untrusted: only `loadPose` output is applied (finite, bounded numbers, T-40-39). Every storage
 * call is guarded by the codec and wrapped again here, so a storage that throws never throws out of the hook.
 */
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CameraControlsImpl } from '@react-three/drei';
import { clearPose, loadPose, savePose, type PoseWire, type StorageLike } from './poseStore';

export interface UsePoseRestoreOptions {
  controls: CameraControlsImpl | null;
  /** `sessionStorage`, or null when the browser refuses it. */
  storage: StorageLike | null;
  /** The live wire values a saved pose must match, and is saved against. */
  wire: PoseWire;
  /** Called after a stored pose was applied, so the rig can report the divergence from the shared pose. */
  onRestored?: () => void;
}

export interface PoseRestore {
  /** Remove the stored pose of this location. A no-op without a storage. */
  clear(): void;
}

const isOrthographic = (camera: unknown): camera is THREE.OrthographicCamera =>
  (camera as THREE.OrthographicCamera | undefined)?.isOrthographicCamera === true;

export function usePoseRestore({ controls, storage, wire, onRestored }: UsePoseRestoreOptions): PoseRestore {
  const wireRef = useRef(wire);
  wireRef.current = wire;
  const onRestoredRef = useRef(onRestored);
  onRestoredRef.current = onRestored;
  const scratch = useRef({ position: new THREE.Vector3(), target: new THREE.Vector3() });

  // Restore once per controls instance, before the next paint.
  useLayoutEffect(() => {
    if (!controls || !storage || wireRef.current.slug === '') return;
    try {
      const pose = loadPose(storage, wireRef.current);
      if (!pose) return;
      controls.setLookAt(...pose.position, ...pose.target, false);
      if (isOrthographic(controls.camera)) controls.zoomTo(pose.zoom, false);
      onRestoredRef.current?.();
    } catch {
      // a refused restore leaves the shared pose on screen
    }
  }, [controls, storage]);

  // Save at the end of each user gesture.
  useEffect(() => {
    if (!controls || !storage) return undefined;
    const onEnd = () => {
      try {
        const { position, target } = scratch.current;
        controls.getPosition(position, true);
        controls.getTarget(target, true);
        const zoom = controls.camera.zoom;
        savePose(storage, wireRef.current, {
          position: [position.x, position.y, position.z],
          target: [target.x, target.y, target.z],
          zoom,
        });
      } catch {
        // an unwritable storage only costs the restore
      }
    };
    controls.addEventListener('controlend', onEnd);
    return () => controls.removeEventListener('controlend', onEnd);
  }, [controls, storage]);

  const clear = useCallback(() => {
    if (!storage || wireRef.current.slug === '') return;
    try {
      clearPose(storage, wireRef.current.slug);
    } catch {
      // nothing to clear
    }
  }, [storage]);

  return { clear };
}
