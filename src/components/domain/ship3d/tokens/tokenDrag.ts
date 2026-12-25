/**
 * tokenDrag - pure pending / dragging / commit / cancel state machine for the 3D token drag
 * (Phase 40 plan 03, D-01, D-05, D-16; T-40-08, T-40-10).
 *
 * The drag layer (plan 08) is a thin pointer adapter over this module. A press on a token is `pending`;
 * once the pointer has moved DRAG_THRESHOLD_PX CSS px from the press it is `dragging`. A release while
 * pending is a tap (no time limit, unlike the camera tap rule, UI-SPEC Open Item 7); a release while
 * dragging is a drop attempt, decided by `resolveDrop`. A drag is cancelled with no commit by a change of
 * camera mode, ship rotation or deck, by Escape, and by a pointer cancel.
 *
 * Pure: no React, no 3D library, no clock; sample times arrive in the samples. Non-finite input is ignored
 * and never throws.
 */
import type { TokenData } from '@/types/encounterMap';
import type { PointerSample } from '../camera/gestures';
import type { Viewer } from './tokenVisibility';

/** Movement from the press, in CSS px, at which a press becomes a drag (the 2D `DRAG_THRESHOLD`, D-01). */
export const DRAG_THRESHOLD_PX = 5;

export type DragState =
  | { phase: 'idle' }
  | { phase: 'pending'; tokenId: string; press: PointerSample }
  | { phase: 'dragging'; tokenId: string; press: PointerSample; last: PointerSample };

export type CancelReason = 'view-change' | 'escape' | 'pointer-cancel' | 'unmount';

export type ReleaseOutcome = 'tap' | 'drop' | 'none';

export const IDLE: DragState = { phase: 'idle' };

const finiteSample = (s: PointerSample | null | undefined): s is PointerSample =>
  !!s && Number.isFinite(s.x) && Number.isFinite(s.y);

/** Start a press on a token. Ignored unless idle (a second press during a drag changes nothing). */
export function pressToken(state: DragState, tokenId: string, sample: PointerSample): DragState {
  if (state.phase !== 'idle' || !finiteSample(sample)) return state;
  return { phase: 'pending', tokenId, press: sample };
}

/**
 * Feed a pointer move. Pending becomes dragging once the Euclidean distance from the press reaches
 * DRAG_THRESHOLD_PX (`started` is true on that move only); dragging records the last sample.
 */
export function moveDrag(state: DragState, sample: PointerSample): { state: DragState; started: boolean } {
  if (state.phase === 'idle' || !finiteSample(sample)) return { state, started: false };
  if (state.phase === 'dragging') {
    return { state: { ...state, last: sample }, started: false };
  }
  const dx = sample.x - state.press.x;
  const dy = sample.y - state.press.y;
  if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return { state, started: false };
  return {
    state: { phase: 'dragging', tokenId: state.tokenId, press: state.press, last: sample },
    started: true,
  };
}

/**
 * Release the pointer. Pending is a tap (however long the press lasted), dragging is a drop attempt, idle
 * has no outcome. Always returns to idle.
 */
export function releaseDrag(
  state: DragState,
  _sample: PointerSample,
): { state: DragState; outcome: ReleaseOutcome; tokenId?: string } {
  if (state.phase === 'idle') return { state: IDLE, outcome: 'none' };
  return { state: IDLE, outcome: state.phase === 'pending' ? 'tap' : 'drop', tokenId: state.tokenId };
}

/** Cancel with no commit (D-05). A no-op while idle. */
export function cancelDrag(state: DragState, _reason: CancelReason): DragState {
  return state.phase === 'idle' ? state : IDLE;
}

/** Stable key over what must cancel a drag when it changes: camera mode, ship rotation and deck. */
export function dragViewKey(mode: string, yawDeg: number, deckId: string | null | undefined): string {
  return `${mode}:${yawDeg}:${deckId ?? ''}`;
}

/** D-05: cancel only while a press or drag is active and the view key changed (as 2D `shouldCancelDrag`). */
export function shouldCancelOnViewChange(prevKey: string, nextKey: string, state: DragState): boolean {
  return state.phase !== 'idle' && prevKey !== nextKey;
}

/**
 * D-16: the GM may drag any token; a player only a `player`-type token. Never without a move callback
 * (the 2D `isTokenDraggable`). The server re-checks (plan 01).
 */
export function canDragToken(token: Pick<TokenData, 'type'>, viewer: Viewer, hasMoveCallback: boolean): boolean {
  if (!hasMoveCallback) return false;
  return viewer === 'gm' || token?.type === 'player';
}
