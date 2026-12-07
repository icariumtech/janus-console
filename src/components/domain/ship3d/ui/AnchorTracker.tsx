/**
 * AnchorTracker - R3F child that projects the selected anchor into the selection store each rendered frame
 * (Phase 39 plan 15, D-11, VIEW-05).
 *
 * It renders nothing and subscribes to nothing, so it never re-renders the Canvas children. The store
 * ignores a sub-pixel move, so a still camera notifies nobody. An anchor that projects outside the canvas
 * (or behind the camera) is reported as not visible, which closes the card (D-11).
 */
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { anchorVisible } from '../camera/floatingPlacement';
import { projectToScreen } from './ScenePicker';
import type { SelectionStore } from './selectionStore';

export interface TrackedAnchor {
  id: string;
  /** Position in ship-root space. */
  position: [number, number, number];
}

export interface AnchorTrackerProps {
  /** The ship root whose local space the anchor lives in. */
  root: RefObject<THREE.Object3D | null>;
  /** The selected anchor, or null with no selection. */
  selected: TrackedAnchor | null;
  store: SelectionStore;
}

const world = new THREE.Vector3();

export function AnchorTracker({ root, selected, store }: AnchorTrackerProps) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const latest = useRef(selected);
  latest.current = selected;

  // A new selection must project even when the demand frameloop is idle.
  useEffect(() => {
    invalidate();
  }, [selected, invalidate]);

  useFrame(() => {
    const target = latest.current;
    if (!target) {
      store.setAnchorScreen(null);
      return;
    }
    world.set(...target.position);
    root.current?.updateWorldMatrix(true, false);
    root.current?.localToWorld(world);
    const screen = projectToScreen(world, camera, size);
    if (!screen) {
      store.setAnchorScreen({ x: 0, y: 0, visible: false });
      return;
    }
    store.setAnchorScreen({ x: screen.x, y: screen.y, visible: anchorVisible(screen, size) });
  });

  return null;
}
