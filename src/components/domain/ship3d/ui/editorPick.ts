/**
 * editorPick - pure pick and gesture rules of the 3D deckplan editor (Phase 42 plan 04, D-04, D-11).
 *
 * No React, no three, no clock: every input is a number in the canvas element's own CSS px space.
 */
import { PICK_RADIUS_PX, TAP_MAX_MOVE_PX, TAP_MAX_MS } from '../camera/gestures';
import { placeLabels, type LabelInput } from '../camera/labelOverlap';
import { DRAG_THRESHOLD_PX } from '../tokens/tokenDrag';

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

const KIND_RANK: Record<EditorTargetKind, number> = { door: 0, poi: 1, room: 2 };

const isFinitePoint = (t: { x: number; y: number }): boolean => Number.isFinite(t.x) && Number.isFinite(t.y);

/**
 * What a press at `pointer` lands on, or null (bare floor). Door beats POI beats room label; inside one kind the
 * nearest anchor wins and an exact tie goes to the earlier entry. The test is a box (the 44 px square proxy of
 * UI-SPEC), not the circle of `pickNearest`. A target or pointer with a non-finite coordinate is ignored.
 */
export function pickEditorTarget(
  targets: readonly EditorPickTarget[],
  pointer: { x: number; y: number },
): EditorPickTarget | null {
  if (!isFinitePoint(pointer)) return null;
  let best: EditorPickTarget | null = null;
  let bestRank = Infinity;
  let bestD = Infinity;
  for (const t of targets) {
    if (!isFinitePoint(t)) continue;
    const dx = Math.abs(t.x - pointer.x);
    const dy = Math.abs(t.y - pointer.y);
    if (dx > (t.halfW ?? EDITOR_PROXY_HALF_PX) || dy > (t.halfH ?? EDITOR_PROXY_HALF_PX)) continue;
    const rank = KIND_RANK[t.kind];
    const d = dx * dx + dy * dy;
    if (rank < bestRank || (rank === bestRank && d < bestD)) {
      best = t;
      bestRank = rank;
      bestD = d;
    }
  }
  return best;
}

/**
 * One `room` target per label that is DRAWN (A15). Labels whose centre is off the canvas are dropped first (the
 * filter RoomLabelLayer applies), then the Phase 39 greedy overlap rule culls the rest, so a culled label has no
 * proxy. A proxy is the label box wide and at least 44 px tall.
 */
export function labelProxyTargets(
  labels: readonly LabelInput[],
  canvas: { width: number; height: number },
): EditorPickTarget[] {
  const onCanvas = labels.filter((l) => l.x >= 0 && l.y >= 0 && l.x <= canvas.width && l.y <= canvas.height);
  const { visible } = placeLabels(onCanvas);
  const out: EditorPickTarget[] = [];
  for (const l of onCanvas) {
    if (!visible.has(l.id)) continue;
    out.push({
      kind: 'room',
      id: l.id,
      x: l.x,
      y: l.y,
      halfW: l.width / 2,
      halfH: Math.max(l.height / 2, EDITOR_PROXY_HALF_PX),
    });
  }
  return out;
}

export type EditorGestureOutcome = 'pick' | 'drag' | 'floor-add' | 'clear' | 'dead';

export interface EditorGestureInput {
  /** What the press landed on, or null for bare floor. */
  hit: EditorPickTarget | null;
  /** Distance from the press to the release, in CSS px. */
  movedPx: number;
  /** Time from the press to the release, in ms. */
  elapsedMs: number;
  /** Whether the pressed floor point lies inside a room (only read for a no-hit press). */
  insideRoom: boolean;
}

/**
 * What a finished press means in the editor (assumption UI-9).
 * - door or POI: under DRAG_THRESHOLD_PX is a pick whatever the time, from there on a drag;
 * - room label: within EDITOR_TAP_MAX_MOVE_PX is a pick, further is dead;
 * - bare floor: within EDITOR_TAP_MAX_MOVE_PX and strictly under EDITOR_FLOOR_TAP_MAX_MS is a floor add inside a
 *   room and a clear outside every room; anything else (held, or moved, which is a camera pan) is dead.
 */
export function editorGesture(input: EditorGestureInput): EditorGestureOutcome {
  const { hit, movedPx, elapsedMs, insideRoom } = input;
  if (!Number.isFinite(movedPx) || !Number.isFinite(elapsedMs)) return 'dead';
  if (hit && (hit.kind === 'door' || hit.kind === 'poi')) return movedPx < DRAG_THRESHOLD_PX ? 'pick' : 'drag';
  if (hit) return movedPx <= EDITOR_TAP_MAX_MOVE_PX ? 'pick' : 'dead';
  if (movedPx <= EDITOR_TAP_MAX_MOVE_PX && elapsedMs < EDITOR_FLOOR_TAP_MAX_MS) return insideRoom ? 'floor-add' : 'clear';
  return 'dead';
}
