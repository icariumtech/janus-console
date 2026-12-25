/**
 * ScenePicker - screen-space tap picking of door and POI anchors, and of rooms, for the 3D encounter view
 * (Phase 39 plan 14, D-09, D-12; UI-SPEC "Tap versus drag"; Pitfall 18; T-39-31; plan 17, U-01, U-03, T-39-41).
 *
 * R3F child: it renders nothing. Door and POI anchors are projected to CSS px and the nearest one within
 * PICK_RADIUS_PX of a tap wins, so picking adds no proxy mesh, no ray test and no draw call to the budget.
 * A room is picked only when no door or POI is hit: the tap point is turned into a ground point on the room
 * slab plane and tested against the room footprints (analytic, roomPick.ts), so rooms add no mesh either.
 *
 * - A drag never picks: only a pointer-up that passes isTap (under 10 px and 300 ms) reports anything.
 * - Door anchors take part only when `allowDoorPick` is true. The player surface passes false, so a player
 *   display can never select a door (read-only players, T-39-31).
 * - Rooms take part only when `allowRoomPick` is true and `roomPick` is supplied. A player surface gives
 *   neither, so a player display can never select a room (read-only players, T-39-41).
 * - A tap that lands on nothing reports null so an open card closes. So does any tap that began while a card was
 *   open (`isCardOpen`): the first tap outside a card only dismisses it, a second tap selects.
 * - Shaft stubs (Phase 40 plan 11, D-11): anchors at the column tops are picked on a primary tap after tokens, doors
 *   and POIs and before rooms; a right-click never picks one.
 * - Tokens (Phase 40 plan 08, D-01): token anchors are picked first, ahead of doors, POIs and rooms (UI-SPEC Open
 *   Item 6). A press on a DRAGGABLE token is claimed in the capture phase on the canvas parent, so the hub can
 *   lock the camera controls before camera-controls sees the same pointer-down; the matching release then
 *   reports nothing (the drag layer owns the gesture) and a second pointer during it is ignored.
 * - While `suspended` (Phase 40 plan 10, D-04: a palette token is armed for placement) the picker reports nothing at
 *   all: no token press, no pick, no null report, no context-menu pick. The placement layer owns the tap, so a tap
 *   that places a token never also opens a room, door or POI card.
 * - A press during which a second pointer went down (pinch, twist, two-finger pan) never resolves to a room;
 *   door and POI picking and the null report are unchanged (U-03).
 * - The canvas has no browser menu: contextmenu is always default-prevented. It picks a door only when the
 *   right button barely moved since its pointer-down, so a right-drag pan on Windows (where contextmenu
 *   fires on release) does not open the door menu (Pitfall 18).
 *
 * Anchors are structural (an id and a ship-root-space position): a DoorAnchor or PoiAnchor from the scene
 * builders is assignable, and this module imports neither.
 */
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { PICK_RADIUS_PX, isTap, pickNearest, type PointerSample } from '../camera/gestures';
import { groundPointAt, roomAtGrid, type RoomPickInput } from './roomPick';

export interface PickableAnchor {
  id: string;
  /** Position in ship-root space. */
  position: [number, number, number];
}

export interface ScenePick {
  kind: 'door' | 'poi' | 'room' | 'token' | 'shaft';
  id: string;
  /** Projected anchor in CSS px relative to the canvas element. */
  screen: { x: number; y: number };
  /** Room only: the tapped floor point in ship-root space, where the room card anchors. */
  point?: [number, number, number];
}

export interface ScenePickerProps {
  /** The ship root whose local space the anchors live in. */
  root: RefObject<THREE.Object3D | null>;
  doors: readonly PickableAnchor[];
  pois: readonly PickableAnchor[];
  allowDoorPick: boolean;
  /** GM only: false (the default) means a tap never selects a room. */
  allowRoomPick?: boolean;
  /** Room footprints and the slab plane to pick against; null or absent means no room pick. */
  roomPick?: RoomPickInput | null;
  /** The disc centres of the drawn tokens (Phase 40): picked ahead of every other kind. */
  tokens?: readonly PickableAnchor[];
  /** The token ids a press on may start a drag; absent or empty means a token can only be tapped. */
  draggableIds?: ReadonlySet<string>;
  /**
   * A press on a draggable token, reported synchronously from the capture phase (before the camera controls see
   * the press) so the hub can take the drag lock. The picker then reports nothing for that press.
   */
  onTokenPress?(press: TokenPress): void;
  /**
   * The tappable shaft stubs (Phase 40 plan 11, D-11), one anchor at each column top. Picked after tokens, doors
   * and POIs and before rooms. The hub passes them on a GM surface with a jump callback only; absent or empty
   * means a tap never reports a shaft.
   */
  shafts?: readonly PickableAnchor[];
  /** Placement is armed: report nothing and claim nothing (default false). */
  suspended?: boolean;
  /**
   * True while a card or menu is open. Read at pointer-down, before any outside-click handler of the card can
   * close it: a primary tap that began with a card open only dismisses it (reports null) and never selects a
   * token, door, POI or room. A shaft stub still jumps the deck, it is not a card.
   */
  isCardOpen?(): boolean;
  onPick(pick: ScenePick | null): void;
}

export interface TokenPress {
  id: string;
  pointerId: number;
  /** Press position in CSS px relative to the canvas, with the event time. */
  sample: PointerSample;
}

/** A point further outside the clip volume than this (20 percent) is treated as not on screen. */
const CLIP_MARGIN = 1.2;

/** Lift above the room slab so the card anchor never sits inside the floor. */
const ROOM_CARD_LIFT = 0.02;

const scratch = new THREE.Vector3();

/**
 * Project a world point to CSS px in the canvas (origin top-left, y down). Null when the point is behind
 * the camera or more than 20 percent outside the clip volume. The camera's matrices must be current.
 */
export function projectToScreen(
  world: THREE.Vector3,
  camera: THREE.Camera,
  size: { width: number; height: number },
): { x: number; y: number } | null {
  scratch.copy(world).applyMatrix4(camera.matrixWorldInverse);
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera && scratch.z >= 0) return null;
  scratch.applyMatrix4(camera.projectionMatrix);
  const { x, y, z } = scratch;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  if (Math.abs(x) > CLIP_MARGIN || Math.abs(y) > CLIP_MARGIN || z > 1 || z < -1) return null;
  return { x: (x * 0.5 + 0.5) * size.width, y: (-y * 0.5 + 0.5) * size.height };
}

interface Target {
  /** Unique key across both kinds. */
  id: string;
  x: number;
  y: number;
  kind: 'door' | 'poi' | 'token' | 'shaft';
  anchorId: string;
  /** Token only: screen offsets of one pick radius along the grid x and z axes (the projected disc ellipse). */
  disc?: { ax: number; ay: number; bx: number; by: number };
}

/**
 * Token pick radius in grid cells: the disc (0.45) and its rim (0.5) plus a little slack, so a tap anywhere on or
 * just around the drawn disc hits it however the camera foreshortens it (a 3/4 view squashes the disc to an ellipse
 * far wider than the fixed touch circle is tall, and zoomed out it is smaller than that circle).
 */
export const TOKEN_PICK_RADIUS_CELLS = 0.6;

/**
 * The token under a point: inside the projected pick ellipse of the disc OR within the PICK_RADIUS_PX touch circle
 * around its centre, whichever is the closer fit. The lowest normalised distance wins (1 is the edge); null when
 * none reaches 1. Pure, no WebGL.
 */
export function pickTokenDisc<T extends { x: number; y: number; disc?: Target['disc'] }>(
  targets: readonly T[],
  point: { x: number; y: number },
  radiusPx: number = PICK_RADIUS_PX,
): T | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  let best: T | null = null;
  let bestScore = 1;
  for (const t of targets) {
    const dx = point.x - t.x;
    const dy = point.y - t.y;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) continue;
    let score = Math.hypot(dx, dy) / radiusPx;
    const d = t.disc;
    if (d) {
      const det = d.ax * d.by - d.ay * d.bx;
      // Edge-on (near-zero determinant): the circle alone decides.
      if (Math.abs(det) > 1e-6) {
        const a = (dx * d.by - dy * d.bx) / det;
        const b = (d.ax * dy - d.ay * dx) / det;
        score = Math.min(score, Math.hypot(a, b));
      }
    }
    if (score <= bestScore) {
      best = t;
      bestScore = score;
    }
  }
  return best;
}

const NO_ANCHORS: readonly PickableAnchor[] = [];

export function ScenePicker(props: ScenePickerProps) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const el = gl.domElement;
    const downByButton = new Map<number, PointerSample>();
    // True once a second pointer went down during the tracked primary press: a pinch, twist or two-finger pan
    // that must never resolve to a room (U-03). Cleared by the next primary pointer-down and by pointer-cancel.
    let gesturePress = false;
    // True when a card was open as the tracked primary press went down: its release only dismisses.
    let dismissPress = false;

    const sample = (e: MouseEvent): PointerSample => {
      const rect = el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp };
    };

    // The pointer of a press the drag layer owns: its release and cancel report nothing, and a second pointer
    // during it is ignored.
    let ownedPointerId: number | null = null;

    const targetsFor = (kinds: { doors: boolean; pois: boolean; tokens?: boolean | 'draggable'; shafts?: boolean }): Target[] => {
      const { root, doors, pois, allowDoorPick, tokens = NO_ANCHORS, draggableIds, shafts = NO_ANCHORS } = latest.current;
      camera.updateMatrixWorld();
      root.current?.updateWorldMatrix(true, false);
      const out: Target[] = [];
      const add = (list: readonly PickableAnchor[], kind: 'door' | 'poi' | 'token' | 'shaft') => {
        for (const a of list) {
          const world = new THREE.Vector3(...a.position);
          root.current?.localToWorld(world);
          const s = projectToScreen(world, camera, size);
          if (!s) continue;
          const target: Target = { id: `${kind}:${a.id}`, x: s.x, y: s.y, kind, anchorId: a.id };
          if (kind === 'token') {
            const along = (dx: number, dz: number) => {
              const w = new THREE.Vector3(a.position[0] + dx, a.position[1], a.position[2] + dz);
              root.current?.localToWorld(w);
              return projectToScreen(w, camera, size);
            };
            const px = along(TOKEN_PICK_RADIUS_CELLS, 0);
            const pz = along(0, TOKEN_PICK_RADIUS_CELLS);
            if (px && pz) target.disc = { ax: px.x - s.x, ay: px.y - s.y, bx: pz.x - s.x, by: pz.y - s.y };
          }
          out.push(target);
        }
      };
      if (kinds.doors && allowDoorPick) add(doors, 'door');
      if (kinds.pois) add(pois, 'poi');
      if (kinds.tokens === 'draggable') add(tokens.filter((a) => draggableIds?.has(a.id)), 'token');
      else if (kinds.tokens) add(tokens, 'token');
      if (kinds.shafts) add(shafts, 'shaft');
      return out;
    };

    const toPick = (t: Target): ScenePick => ({ kind: t.kind, id: t.anchorId, screen: { x: t.x, y: t.y } });

    /** The room whose floor lies under a screen point, or null (also when room picking is off). */
    const roomAt = (point: { x: number; y: number }): ScenePick | null => {
      const { root, allowRoomPick, roomPick } = latest.current;
      if (!allowRoomPick || !roomPick) return null;
      camera.updateMatrixWorld();
      const ground = groundPointAt(point, camera, size, root.current, roomPick.groundY);
      if (!ground) return null;
      // The inverse of gridToWorld: grid x = world X + cx, grid y = world Z + cy.
      const id = roomAtGrid(roomPick.rooms, ground.x + roomPick.centre.cx, ground.z + roomPick.centre.cy);
      return id === null
        ? null
        : {
            kind: 'room',
            id,
            screen: { x: point.x, y: point.y },
            point: [ground.x, roomPick.groundY + ROOM_CARD_LIFT, ground.z],
          };
    };

    /**
     * Capture phase on the canvas parent (D-01): claim a press on a draggable token before any listener on the
     * canvas, including camera-controls, has run. `onTokenPress` is called synchronously so the hub's drag lock
     * is already held when the controls read this same pointer-down.
     */
    const onTokenDown = (e: Event) => {
      const pe = e as PointerEvent;
      // A new primary press means the owned one has ended without this picker seeing its release.
      if (ownedPointerId !== null && pe.isPrimary !== false) ownedPointerId = null;
      if (ownedPointerId !== null || pe.isPrimary === false || (pe.button ?? 0) !== 0) return;
      const { onTokenPress, draggableIds, suspended } = latest.current;
      if (suspended || !onTokenPress || !draggableIds || draggableIds.size === 0) return;
      const press = sample(pe);
      const hit = pickTokenDisc(targetsFor({ doors: false, pois: false, tokens: 'draggable' }), press);
      if (!hit) return;
      ownedPointerId = pe.pointerId;
      onTokenPress({ id: hit.anchorId, pointerId: pe.pointerId, sample: press });
    };

    const onDown = (e: Event) => {
      const pe = e as PointerEvent;
      if (ownedPointerId !== null) {
        // The drag layer owns this gesture: the picker neither tracks the press nor marks a second pointer.
        if (pe.pointerId === ownedPointerId) downByButton.clear();
        return;
      }
      if (pe.isPrimary === false) {
        if (downByButton.size > 0) gesturePress = true;
        return;
      }
      gesturePress = false;
      if ((pe.button ?? 0) === 0) dismissPress = latest.current.isCardOpen?.() === true;
      downByButton.set(pe.button ?? 0, sample(pe));
    };

    const onUp = (e: Event) => {
      const pe = e as PointerEvent;
      if (ownedPointerId !== null) {
        if (pe.pointerId === ownedPointerId) {
          ownedPointerId = null;
          downByButton.clear();
        }
        return;
      }
      if (pe.isPrimary === false) return;
      const button = pe.button ?? 0;
      const down = downByButton.get(button);
      // A right-button release is handled by contextmenu, never as a primary pick. Its down sample stays
      // until contextmenu has read it: on Windows contextmenu fires after pointerup (WR-02).
      if (button !== 0) return;
      downByButton.delete(button);
      if (!down || latest.current.suspended) return;
      const up = sample(pe);
      if (!isTap(down, up)) return;
      // The tap that began with a card open only closes it; a shaft stub is not a card and still jumps.
      if (dismissPress) {
        dismissPress = false;
        const stub = pickNearest(targetsFor({ doors: false, pois: false, shafts: true }), up, PICK_RADIUS_PX);
        latest.current.onPick(stub ? toPick(stub) : null);
        return;
      }
      // A token wins over every other kind within its radius (UI-SPEC Open Item 6).
      const tokenHit = pickTokenDisc(targetsFor({ doors: false, pois: false, tokens: true }), up);
      if (tokenHit) {
        latest.current.onPick(toPick(tokenHit));
        return;
      }
      const hit = pickNearest(targetsFor({ doors: true, pois: true }), up, PICK_RADIUS_PX);
      // Door and POI picks keep priority; a shaft stub comes next, and a room only when none is hit (U-03).
      const shaftHit = hit ? null : pickNearest(targetsFor({ doors: false, pois: false, shafts: true }), up, PICK_RADIUS_PX);
      latest.current.onPick(hit ? toPick(hit) : shaftHit ? toPick(shaftHit) : gesturePress ? null : roomAt(up));
    };

    const onCancel = (e: Event) => {
      const pe = e as PointerEvent;
      if (ownedPointerId !== null) {
        if (pe.pointerId === ownedPointerId) ownedPointerId = null;
        downByButton.clear();
        return;
      }
      downByButton.clear();
      gesturePress = false;
      dismissPress = false;
    };

    const onContextMenu = (e: Event) => {
      const me = e as MouseEvent;
      me.preventDefault();
      if (latest.current.suspended || (!latest.current.allowDoorPick && !latest.current.allowRoomPick)) return;
      const here = sample(me);
      const down = downByButton.get(2) ?? downByButton.get(0);
      downByButton.delete(2);
      // Movement only: contextmenu fires on release on Windows, so elapsed time says nothing about a drag.
      if (down && !isTap(down, { ...here, t: down.t })) return;
      const hit = pickNearest(targetsFor({ doors: true, pois: false }), here, PICK_RADIUS_PX);
      // A door near the pointer wins; otherwise a right-click selects the room under it (never during a gesture).
      const pick = hit ? toPick(hit) : gesturePress ? null : roomAt(here);
      if (pick) latest.current.onPick(pick);
    };

    const captureTarget = el.parentElement ?? el;
    captureTarget.addEventListener('pointerdown', onTokenDown, true);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('contextmenu', onContextMenu);
    return () => {
      captureTarget.removeEventListener('pointerdown', onTokenDown, true);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('contextmenu', onContextMenu);
    };
  }, [gl, camera, size]);

  return null;
}
