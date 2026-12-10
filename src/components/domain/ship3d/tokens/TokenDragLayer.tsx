/**
 * TokenDragLayer - the pointer adapter of a 3D token drag (Phase 40 plan 08; TOKN-08, D-01, D-02, D-03, D-05,
 * D-16, D-20; T-40-25 to T-40-28).
 *
 * R3F glue that renders nothing. The rules are plan 03's pure modules: `tokenDrag` (the pending, dragging,
 * release and cancel machine, `canDragToken`, the view key) and `tokenDrop` (`resolveDrop`, the one verdict for a
 * cell). This file only turns pointer events into those calls and shows the result.
 *
 * Flow: the picker claims a press on a draggable token in the capture phase and calls `press` (below) before
 * camera-controls sees the same pointer-down. `press` takes the drag lock (the rig then disables the controls and
 * the twist hook), captures the pointer and listens on the canvas and the window until the press ends. Moving
 * 5 CSS px starts the drag (the open card is closed through `onDragStart`); each move casts the pointer onto the
 * room slab plane (`groundPointAt`, one path in top-down and orbit, D-02), snaps to a cell, and shows the ghost
 * disc and the target marker through the token content handle. Releasing before the drag starts is a tap.
 *
 * Release on a committing cell calls `onMove(id, x, y, roomId)` and keeps the ghost on that cell until the token
 * content next changes (the layer rebuilds, so the preview disappears with the old content) or 2 s have passed
 * (the move was refused: the ghost is cleared and the token is back). Any refusal (no ground, occupied, outside
 * every room, a hidden room for a player, the same cell) calls nothing and slides the ghost home over 200 ms
 * (instant under reduced motion). A change of camera mode, ship rotation or deck (`viewKey`), Escape, a pointer
 * cancel and a second pointer all cancel with no commit.
 *
 * Every exit path goes through `endSession`, the one place that removes the listeners, releases the pointer
 * capture and calls `dragLock.unlock()`, so the camera is never left locked (T-40-27). The drag state and the
 * previews are imperative (refs and the content handle): a drag never re-renders the canvas (Phase 38 memo rule,
 * T-40-28). All timing is read in this file.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, type MutableRefObject, type RefObject } from 'react';
import type * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { GridRoom, RoomVisibilityState, TokenData, TokenState, TokenType } from '@/types/encounterMap';
import { prefersReducedMotion } from '../../encounter/useOrientationTransition';
import type { DragLock } from '../camera/dragLock';
import type { PointerSample } from '../camera/gestures';
import { ROOM_T, type Centre } from '../scene/contract';
import { groundPointAt } from '../ui/roomPick';
import type { TokenContentHandle } from './tokenContent';
import {
  IDLE,
  canDragToken,
  cancelDrag,
  moveDrag,
  pressToken,
  releaseDrag,
  shouldCancelOnViewChange,
  type CancelReason,
  type DragState,
} from './tokenDrag';
import { resolveDrop, type Cell, type DropVerdict } from './tokenDrop';
import type { Viewer } from './tokenVisibility';

/** The snap-back slide of a refused drop (UI-SPEC), ease-out. */
export const SNAP_BACK_MS = 200;
/** A committed ghost that is still showing after this long means the move was refused: clear it. */
export const COMMIT_SAFETY_MS = 2000;

export interface TokenDragLayerHandle {
  /** Start a press on a draggable token. Called by the hub from the picker's capture-phase `onTokenPress`. */
  press(id: string, pointerId: number, sample: PointerSample): void;
}

export interface TokenDragLayerProps {
  /** The ship root whose local space the ground point is in (the same root the picker uses). */
  root: RefObject<THREE.Object3D | null>;
  tokens: TokenState;
  centre: Centre;
  floorY: number;
  rooms: readonly GridRoom[];
  roomVisibility: RoomVisibilityState;
  viewer: Viewer;
  /** Points at the token content on screen now, kept current by `TokenSceneLayer`. */
  handleRef: MutableRefObject<TokenContentHandle | null>;
  dragLock: DragLock;
  /** The surface move callback. Absent means no drag at all (D-16). */
  onMove?: (id: string, x: number, y: number, roomId: string) => void;
  /** A press released before the drag started. */
  onTap: (id: string) => void;
  /** The drag has started (closes an open token card). */
  onDragStart: () => void;
  /** Changes with the camera mode, ship rotation or deck: an active drag is cancelled (D-05). */
  viewKey: string;
  /** Tests force it; defaults to the user's `prefers-reduced-motion`. */
  reducedMotion?: boolean;
}

interface Env {
  props: TokenDragLayerProps;
  canvas: HTMLElement;
  camera: THREE.Camera;
  size: { width: number; height: number };
  invalidate: () => void;
}

interface Session {
  tokenId: string;
  type: TokenType;
  origin: Cell;
  pointerId: number;
  /** Remove the listeners. */
  detach: () => void;
}

const sameCell = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x === b.x && a.y === b.y;

function originOf(token: TokenData): Cell {
  return { x: token.x, y: token.y };
}

/** The drag logic as plain closures, so React only has to forward the latest props and the lifecycle. */
function createDragController(read: () => Env) {
  let state: DragState = IDLE;
  let session: Session | null = null;
  let ghost: { x: number; y: number } | null = null;
  let lastSample: PointerSample | null = null;
  let prevViewKey = read().props.viewKey;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;
  let frame: number | null = null;

  const handle = (): TokenContentHandle | null => read().props.handleRef.current;

  const stopTimers = (): void => {
    if (safetyTimer !== null) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };

  const clearPreview = (): void => {
    stopTimers();
    ghost = null;
    handle()?.clearPreview();
    read().invalidate();
  };

  /** The one place a drag ends: listeners off, capture released, camera unlocked (T-40-27). */
  const endSession = (): void => {
    const ended = session;
    session = null;
    state = IDLE;
    lastSample = null;
    if (ended) {
      ended.detach();
      const { canvas } = read();
      try {
        if (canvas.hasPointerCapture?.(ended.pointerId)) canvas.releasePointerCapture(ended.pointerId);
      } catch {
        // The pointer is already gone; nothing to release.
      }
    }
    read().props.dragLock.unlock();
  };

  const verdictAt = (screen: { x: number; y: number }, tokenId: string): DropVerdict => {
    const { props, camera, size } = read();
    camera.updateMatrixWorld();
    const ground = groundPointAt(screen, camera, size, props.root.current, props.floorY + ROOM_T);
    return resolveDrop({
      ground,
      centre: props.centre,
      rooms: props.rooms,
      tokens: props.tokens,
      movingId: tokenId,
      roomVisibility: props.roomVisibility,
      viewer: props.viewer,
    });
  };

  /** Show the ghost and the marker for the pointer's cell; returns the verdict that drove them. */
  const showAt = (screen: { x: number; y: number }): DropVerdict | null => {
    if (!session) return null;
    const verdict = verdictAt(screen, session.tokenId);
    const cell = verdict.cell;
    const target = cell ?? session.origin;
    ghost = { x: target.x, y: target.y };
    handle()?.setDragPreview({
      tokenId: session.tokenId,
      cell: target,
      valid: verdict.verdict === 'commit',
      type: session.type,
      showMarker: cell !== undefined,
    });
    read().invalidate();
    return verdict;
  };

  /** Slide the ghost from where it is back to the token's own cell, then clear. Instant under reduced motion. */
  const slideBack = (tokenId: string, type: TokenType, to: Cell): void => {
    stopTimers();
    const from = ghost;
    const { props, invalidate } = read();
    const reduced = props.reducedMotion ?? prefersReducedMotion();
    if (reduced || !from || sameCell(from, to)) {
      clearPreview();
      return;
    }
    const start = performance.now();
    const step = (): void => {
      const t = Math.min(1, (performance.now() - start) / SNAP_BACK_MS);
      const k = 1 - (1 - t) ** 3;
      const at = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
      ghost = at;
      handle()?.setDragPreview({ tokenId, cell: at, valid: false, type, showMarker: false });
      invalidate();
      if (t < 1) {
        frame = requestAnimationFrame(step);
      } else {
        frame = null;
        clearPreview();
      }
    };
    frame = requestAnimationFrame(step);
  };

  /** Cancel with no commit (D-05): the ghost slides home (or is cleared at once on an unmount). */
  const cancel = (reason: CancelReason): void => {
    if (!session) {
      state = cancelDrag(state, reason);
      return;
    }
    const { tokenId, type, origin } = session;
    const wasDragging = state.phase === 'dragging';
    state = cancelDrag(state, reason);
    endSession();
    if (reason === 'unmount' || !wasDragging) clearPreview();
    else slideBack(tokenId, type, origin);
  };

  const finishDrop = (tokenId: string, type: TokenType, origin: Cell, release: PointerSample): void => {
    const { props } = read();
    const token = props.tokens?.[tokenId];
    const verdict = verdictAt(release, tokenId);
    const allowed = !!token && canDragToken(token, props.viewer, props.onMove !== undefined);
    if (verdict.verdict === 'commit' && allowed && props.onMove && !sameCell(verdict.cell, origin)) {
      // Keep the ghost on the target until the content changes; the safety clear covers a refused move.
      ghost = { x: verdict.cell.x, y: verdict.cell.y };
      handle()?.setDragPreview({ tokenId, cell: verdict.cell, valid: true, type, showMarker: false });
      read().invalidate();
      props.onMove(tokenId, verdict.cell.x, verdict.cell.y, verdict.roomId);
      stopTimers();
      safetyTimer = setTimeout(() => {
        safetyTimer = null;
        clearPreview();
      }, COMMIT_SAFETY_MS);
      return;
    }
    // Refused, or dropped back on its own cell: nothing is called and the ghost goes home.
    slideBack(tokenId, type, origin);
  };

  const press = (id: string, pointerId: number, sample: PointerSample): void => {
    const { props, canvas } = read();
    if (state.phase !== 'idle') return;
    const token = props.tokens?.[id];
    if (!token || !Number.isFinite(token.x) || !Number.isFinite(token.y)) return;
    if (!canDragToken(token, props.viewer, props.onMove !== undefined)) return;
    const next = pressToken(IDLE, id, sample);
    if (next.phase === 'idle') return;

    clearPreview();
    state = next;
    lastSample = sample;
    // The seen set drops the second delivery of an event that reaches both the canvas and the window.
    const seen = new WeakSet<Event>();
    const fresh = (e: Event): boolean => {
      if (seen.has(e)) return false;
      seen.add(e);
      return true;
    };
    const screenOf = (e: PointerEvent): PointerSample => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp };
    };
    const mine = (e: PointerEvent): boolean => session !== null && e.pointerId === session.pointerId;

    const onMove = (e: Event): void => {
      const pe = e as PointerEvent;
      if (!fresh(e) || !mine(pe)) return;
      const at = screenOf(pe);
      lastSample = at;
      const moved = moveDrag(state, at);
      state = moved.state;
      if (moved.started) read().props.onDragStart();
      if (state.phase === 'dragging') showAt(at);
    };
    const onUp = (e: Event): void => {
      const pe = e as PointerEvent;
      if (!fresh(e) || !mine(pe) || !session) return;
      const { tokenId, type, origin } = session;
      const at = screenOf(pe);
      const released = releaseDrag(state, at);
      endSession();
      if (released.outcome === 'tap') {
        read().props.onTap(tokenId);
        clearPreview();
      } else if (released.outcome === 'drop') {
        finishDrop(tokenId, type, origin, at);
      } else {
        clearPreview();
      }
    };
    const onCancel = (e: Event): void => {
      if (!fresh(e) || !mine(e as PointerEvent)) return;
      cancel('pointer-cancel');
    };
    // A second pointer (a second finger, say) ends the drag: it would otherwise be a pinch with the camera locked.
    const onDown = (e: Event): void => {
      if (!fresh(e) || !session || (e as PointerEvent).pointerId === session.pointerId) return;
      cancel('pointer-cancel');
    };
    const onKey = (e: Event): void => {
      if (!fresh(e) || (e as KeyboardEvent).key !== 'Escape') return;
      cancel('escape');
    };

    const targets: [EventTarget, [string, (e: Event) => void][]][] = [
      [canvas, [['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onCancel], ['pointerdown', onDown]]],
      [window, [['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onCancel], ['pointerdown', onDown], ['keydown', onKey]]],
    ];
    const detach = (): void => {
      for (const [target, listeners] of targets) for (const [type, fn] of listeners) target.removeEventListener(type, fn);
    };

    session = { tokenId: id, type: token.type, origin: originOf(token), pointerId, detach };
    // Lock first, so the controls are off before anything else can happen (D-01).
    props.dragLock.lock();
    try {
      for (const [target, listeners] of targets) for (const [type, fn] of listeners) target.addEventListener(type, fn);
      canvas.setPointerCapture?.(pointerId);
    } catch {
      // A pointer that is already gone cannot be captured; the press is over before it began.
      cancel('pointer-cancel');
    }
  };

  return {
    press,
    /** The camera mode, ship rotation or deck changed: cancel an active drag, clear a waiting ghost (D-05). */
    viewChanged(next: string): void {
      const changed = next !== prevViewKey;
      const cancelling = shouldCancelOnViewChange(prevViewKey, next, state);
      prevViewKey = next;
      if (cancelling) cancel('view-change');
      else if (changed && session === null) clearPreview();
    },
    /** The token content was rebuilt: its previews are gone with it, so the waiting timers are moot. */
    tokensChanged(): void {
      if (!session) {
        clearPreview();
        return;
      }
      const token = read().props.tokens?.[session.tokenId];
      if (!token) {
        cancel('view-change');
        return;
      }
      session.origin = originOf(token);
      if (state.phase === 'dragging' && lastSample) showAt(lastSample);
    },
    /** Unmount: end any press with the lock released and nothing left showing. */
    dispose(): void {
      cancel('unmount');
      clearPreview();
    },
  };
}

export const TokenDragLayer = forwardRef<TokenDragLayerHandle, TokenDragLayerProps>(function TokenDragLayer(props, ref) {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const env = useRef<Env>({ props, canvas: gl.domElement, camera, size, invalidate });
  env.current = { props, canvas: gl.domElement, camera, size, invalidate };
  const controller = useRef<ReturnType<typeof createDragController> | null>(null);
  if (!controller.current) controller.current = createDragController(() => env.current);
  const drag = controller.current;

  useImperativeHandle(ref, () => ({ press: drag.press }), [drag]);

  // The previews live on the content that exists now, so a rebuild (the new tokens) ends any waiting ghost.
  useEffect(() => {
    drag.tokensChanged();
  }, [drag, props.tokens]);

  useEffect(() => {
    drag.viewChanged(props.viewKey);
  }, [drag, props.viewKey]);

  useEffect(() => () => drag.dispose(), [drag]);

  return null;
});
