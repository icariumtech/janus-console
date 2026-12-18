/**
 * editorPick - pure pick and gesture rules of the 3D deckplan editor (Phase 42 plan 04, D-04, D-11).
 *
 * No React, no three, no clock: every input is a number in the canvas element's own CSS px space.
 */
import { PICK_RADIUS_PX, TAP_MAX_MOVE_PX, TAP_MAX_MS } from '../camera/gestures';
import { placeLabels, type LabelInput } from '../camera/labelOverlap';

/** Half of the 44 px touch proxy of a door or POI (the one number is `PICK_RADIUS_PX`, D-04). */
export const EDITOR_PROXY_HALF_PX = PICK_RADIUS_PX;
/** A bare-floor or room-label press within this many CSS px of its press is a tap (UI-9). */
export const EDITOR_TAP_MAX_MOVE_PX = TAP_MAX_MOVE_PX;
/** A bare-floor press strictly under this many ms is a floor tap (UI-9). */
export const EDITOR_FLOOR_TAP_MAX_MS = TAP_MAX_MS;

export type EditorTargetKind = 'door' | 'poi' | 'room';

export interface EditorPickTarget {
  kind: EditorTargetKind;
  id: string;
  /** Projected anchor in canvas CSS px. */
  x: number;
  y: number;
  /** Half extents of the proxy box; absent means EDITOR_PROXY_HALF_PX. */
  halfW?: number;
  halfH?: number;
}

export function pickEditorTarget(
  _targets: readonly EditorPickTarget[],
  _pointer: { x: number; y: number },
): EditorPickTarget | null {
  return null;
}

export function labelProxyTargets(
  _labels: readonly LabelInput[],
  _canvas: { width: number; height: number },
): EditorPickTarget[] {
  void placeLabels;
  return [];
}
