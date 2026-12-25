/**
 * TokenPlacementLayer - the pointer adapter of armed token placement (Phase 40 plan 10; TOKN-08, D-04, D-16,
 * D-20; T-40-32, T-40-34).
 *
 * R3F glue that renders nothing, mounted by the hub only on a GM surface that has an armed palette token and an
 * `onPlace` callback. The rule is plan 03's `resolveDrop` (viewer `gm`, no `movingId`, so an occupied cell, a point
 * outside every room and a missing ground point are refused) and `nextArmed` (one token per arming). This file only
 * turns pointer events into those calls and shows the result.
 *
 * Hover (a mouse or a pen; a touch has no hover, so the ghost appears after a first touch moves) casts the pointer
 * onto the room slab plane (`groundPointAt`, the same path as the drag, top-down and orbit alike), snaps to a cell
 * and shows the ghost disc at 0.6 opacity and the target marker through the token content handle: teal and solid
 * when the cell would take the token, dashed hazard when not. A tap (`isTap`: under 10 px and 300 ms) that commits
 * calls `onPlace(type, name, x, y, imageUrl, roomId)` and then `onDisarm()`; a refused tap places nothing and the
 * token stays armed. A press that included a second pointer (a pinch or twist) is never a placement.
 *
 * The preview is imperative (the content handle), so hovering never re-renders the canvas (Phase 38 memo rule). The
 * preview is cleared on unmount, which is also how it goes away when the token is placed or disarmed. No timing is
 * read here.
 */
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import type * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { GridRoom, RoomVisibilityState, TokenState, TokenType } from '@/types/encounterMap';
import { isTap, type PointerSample } from '../camera/gestures';
import { ROOM_T, type Centre } from '../scene/contract';
import { groundPointAt } from '../ui/roomPick';
import type { TokenContentHandle } from './tokenContent';
import { resolveDrop, type DropVerdict } from './tokenDrop';
import { nextArmed } from './tokenPlacement';
import type { ArmedToken } from './tokenSurface';

export interface TokenPlacementLayerProps {
  /** The ship root whose local space the ground point is in (the same root the picker uses). */
  root: RefObject<THREE.Object3D | null>;
  centre: Centre;
  floorY: number;
  rooms: readonly GridRoom[];
  roomVisibility: RoomVisibilityState;
  tokens: TokenState;
  armed: ArmedToken;
  /** Points at the token content on screen now, kept current by `TokenSceneLayer`. */
  handleRef: MutableRefObject<TokenContentHandle | null>;
  onPlace: (type: TokenType, name: string, x: number, y: number, imageUrl: string, roomId: string) => void;
  onDisarm: () => void;
}

export function TokenPlacementLayer(props: TokenPlacementLayerProps) {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const canvas = gl.domElement;
    // The primary press being tracked, and whether a second pointer joined it (a gesture, never a placement).
    let down: PointerSample | null = null;
    let gesture = false;

    const sample = (e: MouseEvent): PointerSample => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp };
    };

    const verdictAt = (screen: { x: number; y: number }): DropVerdict => {
      const { root, centre, floorY, rooms, roomVisibility, tokens } = latest.current;
      camera.updateMatrixWorld();
      const ground = groundPointAt(screen, camera, size, root.current, floorY + ROOM_T);
      return resolveDrop({ ground, centre, rooms, tokens, roomVisibility, viewer: 'gm' });
    };

    const clearPreview = (): void => {
      latest.current.handleRef.current?.clearPreview();
      invalidate();
    };

    const showAt = (screen: { x: number; y: number }): void => {
      const { handleRef, armed } = latest.current;
      const verdict = verdictAt(screen);
      const cell = verdict.cell;
      if (!cell) {
        clearPreview();
        return;
      }
      handleRef.current?.setPlacementPreview({ cell, valid: verdict.verdict === 'commit', type: armed.type, showMarker: true });
      invalidate();
    };

    const onHover = (e: Event): void => {
      const pe = e as PointerEvent;
      // A touch has no hover; a pressed button is a camera drag, not a hover.
      if (pe.pointerType === 'touch' || pe.buttons) return;
      showAt(sample(pe));
    };

    const onDown = (e: Event): void => {
      const pe = e as PointerEvent;
      if (pe.isPrimary === false) {
        // A second pointer joined the press: a pinch or a twist.
        if (down) gesture = true;
        return;
      }
      if ((pe.button ?? 0) !== 0) return;
      gesture = false;
      down = sample(pe);
    };

    const onUp = (e: Event): void => {
      const pe = e as PointerEvent;
      if (pe.isPrimary === false || (pe.button ?? 0) !== 0) return;
      const started = down;
      const wasGesture = gesture;
      down = null;
      gesture = false;
      if (!started || wasGesture) return;
      const up = sample(pe);
      if (!isTap(started, up)) return;
      const { armed, onPlace, onDisarm } = latest.current;
      const verdict = verdictAt(up);
      if (verdict.verdict === 'commit') {
        onPlace(armed.type, armed.name, verdict.cell.x, verdict.cell.y, armed.imageUrl, verdict.roomId);
        // One armed token places one token (D-04): `placed` disarms.
        if (nextArmed(armed, 'placed') === null) onDisarm();
        return;
      }
      // Refused (no ground, no room, occupied): nothing is placed and the token stays armed (D-20).
      if (nextArmed(armed, 'refused') === null) onDisarm();
    };

    const onCancel = (): void => {
      down = null;
      gesture = false;
    };

    canvas.addEventListener('pointermove', onHover);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    return () => {
      canvas.removeEventListener('pointermove', onHover);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      clearPreview();
    };
  }, [gl, camera, size, invalidate]);

  // A different armed token changes the ghost colour: drop the stale preview until the pointer moves again.
  const { handleRef, armed } = props;
  useEffect(() => {
    handleRef.current?.clearPreview();
    invalidate();
  }, [armed, handleRef, invalidate]);

  return null;
}
