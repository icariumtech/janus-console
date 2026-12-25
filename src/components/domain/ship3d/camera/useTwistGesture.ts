/**
 * useTwistGesture: the two-finger twist of the 3D encounter view (Phase 39, D-04). camera-controls 3.1.2 has no
 * twist action (its two-finger touch actions are pinch and slide), so this adds one beside it: two touch
 * pointers turning about each other yaw the view about its vertical axis, in both camera modes (the polar angle
 * of the top-down mode is locked, so rotate there is a pure yaw).
 *
 * The listeners are passive observers. They never cancel or stop an event: camera-controls owns the pointer
 * capture and the canvas element already has `touch-action: none`, and cancelling here would break its own
 * two-finger zoom and truck. Mouse and pen pointers are ignored (the mouse yaw is the camera-controls left drag).
 * At most two pointers are tracked; a third is ignored.
 */
import { useEffect } from 'react';
import type { CameraControlsImpl } from '@react-three/drei';
import { createTwistTracker, updateTwist, type TwistTracker } from './gestures';

/**
 * Multiplies the clockwise-positive twist delta of `updateTwist` into the azimuth argument of camera-controls
 * `rotate`. Measured, not guessed: increasing the azimuth carries the scene clockwise on screen, so a twist that
 * turns clockwise on screen turns the view clockwise on screen. Pinned by the sign golden in
 * `useTwistGesture.test.tsx` (a real camera-controls instance on a top-down orthographic camera).
 */
export const TWIST_SIGN = 1;

export interface UseTwistGestureOptions {
  /** Only `rotate` is used, so a camera-controls instance or a stand-in both fit. */
  controls: Pick<CameraControlsImpl, 'rotate'> | null;
  /** The element the pointer events arrive on (the R3F canvas). */
  element: HTMLElement | null;
  enabled: boolean;
}

const MAX_POINTERS = 2;

export function useTwistGesture({ controls, element, enabled }: UseTwistGestureOptions): void {
  useEffect(() => {
    if (!enabled || !controls || !element) return undefined;

    // Insertion order is the pair order, and updating a key keeps its place, so the pair never swaps.
    const pointers = new Map<number, { x: number; y: number }>();
    let tracker: TwistTracker = createTwistTracker();

    const isTouch = (event: PointerEvent) => event.pointerType === 'touch';

    const step = () => {
      const result = updateTwist(tracker, [...pointers.values()]);
      tracker = result.tracker;
      if (result.active && result.deltaRad !== 0) controls.rotate(TWIST_SIGN * result.deltaRad, 0, false);
    };

    const onDown = (event: PointerEvent) => {
      if (!isTouch(event) || pointers.size >= MAX_POINTERS) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      tracker = createTwistTracker();
      if (pointers.size === MAX_POINTERS) step();
    };

    const onMove = (event: PointerEvent) => {
      if (!isTouch(event) || !pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === MAX_POINTERS) step();
    };

    const onEnd = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId)) return;
      tracker = createTwistTracker();
    };

    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onEnd);
    element.addEventListener('pointercancel', onEnd);
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onEnd);
      element.removeEventListener('pointercancel', onEnd);
    };
  }, [controls, element, enabled]);
}
