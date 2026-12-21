/**
 * EditorInteractionLayer - the press, POI drag, ghost, target marker and drop layer of the 3D deckplan editor
 * (Phase 42 plan 08; EDIT-07, D-01, D-03, D-12, D-13, A7, A10, UI-4; T-42-13, T-42-14, T-42-15).
 *
 * R3F glue that draws nothing into the scene. The rules are pure modules: `editorPick` (which element a press
 * lands on), the Phase 40 `tokenDrag` machine (the 5 px start, tap, release and cancel, reused through the string id
 * slot with `editorDragKey`) and `editorDrag` (`poiDropVerdict`, the same room rule the YAML builders use). This file
 * only turns pointer events into those calls and shows the result, following `TokenDragLayer` (D-01).
 *
 * Flow: a capture-phase `pointerdown` on the canvas parent projects the POI and door anchors and picks the element
 * under the press. A POI press takes the camera drag lock synchronously, before camera-controls reads the same press,
 * captures the pointer and listens on the window until the press ends. A door press wins over a POI under it; a
 * door with a wall to slide on (`editor.doorWallOf`, read once at press, plan 10) takes the same lock and starts a door
 * drag, and a door without one is a tap target and the camera pans. Moving 5 CSS px starts the drag; each move
 * casts the pointer onto the slab plane with the ship root passed to `groundPointAt` (the root undoes the deck
 * rotation, A7), and shows the ghost under the pointer and an outline of the cell under it. Releasing over a room
 * cell calls `editor.onPoiDrop(poiId, cell)` once; every other outcome calls nothing.
 * A door drag shows the ghost at the position `doorDragVerdict` snaps to on the held wall and calls
 * `editor.onDoorDrop(doorId, position)` once for a drop at a new snapped position (D-05, D-06, D-07).
 *
 * After a release the ghost stays honest (D-12, D-13): a refusal (outside every room, a handler that returns false or
 * throws, the POI's own cell) slides it back to the press point over 200 ms (instant under reduced motion). An applied
 * drop holds it at the written grid point until the debounced re-parse lands (`parseSignal`), then removes it two
 * animation frames later, because the scene input commits in the React tree and the canvas draws a frame after that;
 * a failed parse slides it home, and with no signal `HOLD_SAFETY_MS` releases it. The frame loop runs only while a
 * slide or a hold is active (the canvas is `frameloop="demand"` and the ghost is DOM, so it needs no invalidate).
 *
 * Every exit goes through `endSession`, the one place that removes the listeners, releases the pointer capture and
 * unlocks the camera, so the camera is never left locked. Pointer-move work is imperative (refs and DOM writes,
 * as `RoomLabelLayer` does): a drag never re-renders the canvas.
 *
 * The layer is GM-only by construction: it exists only when the GM console passes the `editor` option (T-42-14).
 */
import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { GridRoom } from '@/types/encounterMap';
import type { DoorWall } from '@/components/domain/encounter/doors/doorWall';
import { prefersReducedMotion } from '../../encounter/useOrientationTransition';
import type { DragLock } from '../camera/dragLock';
import type { PointerSample } from '../camera/gestures';
import { poiColour, type PoiAnchor } from '../scene/overlayContent';
import { doorIconSpec } from '../scene/generate/doorIcons';
import type { DoorAnchor } from '../scene/buildEncounterContent';
import { ROOM_T, type Centre } from '../scene/contract';
import type { LabelInput } from '../camera/labelOverlap';
import {
  EDITOR_PROXY_HALF_PX,
  editorGesture,
  labelProxyTargets,
  pickEditorTarget,
  type EditorPickTarget,
  type EditorTargetKind,
} from '../ui/editorPick';
import type { LabelAnchor } from '../ui/labelAnchors';
import { labelBoxFor } from '../ui/RoomLabelLayer';
import { groundPointAt } from '../ui/roomPick';
import { projectToScreen } from '../ui/ScenePicker';
import { IDLE, cancelDrag, moveDrag, pressToken, releaseDrag, shouldCancelOnViewChange, type CancelReason, type DragState } from '../tokens/tokenDrag';
import type { Cell } from '../tokens/tokenDrop';
import {
  createGhostHold,
  doorDragVerdict,
  editorDragKey,
  poiDropVerdict,
  slideHomeProgress,
  type EditorDragKind,
  type PoiDropVerdict,
} from './editorDrag';
import type { EditorSurfaceOptions } from './editorOptions';
import type { EditorHighlight } from './editorSignals';

/** Ghost ring diameter in CSS px (UI-SPEC). */
const GHOST_PX = 24;
const GHOST_OPACITY = 0.6;
/** The ghost colour until the POI-type colour is wired (UI-SPEC teal). */
const GHOST_NEUTRAL = '#4a6b6b';
/** Target-cell marker: solid teal when the cell takes the drop, dashed red when it is refused (UI-SPEC). */
const MARKER_VALID = '#7ab8b8';
const MARKER_INVALID = '#8b5555';
const MARKER_OPACITY = 0.8;
/** The pick ring: 2 px solid teal, never amber (UI-8). */
const RING_COLOUR = '#7ab8b8';
/**
 * The door ghost bar is this thick in CSS px and the wall-run marker this wide: the stock door bar is hard to see at the
 * default zoom, and the ghost and the run it slides on have to be clear (the stock door rendering is not changed).
 */
const DOOR_BAR_PX = 10;
const WALL_STROKE_PX = 3;

export interface EditorInteractionLayerProps {
  /** The ship root whose local space the anchors live in; its rotation is the deck rotation (A7). */
  root: RefObject<THREE.Object3D | null>;
  doors: readonly DoorAnchor[];
  pois: readonly PoiAnchor[];
  rooms: readonly GridRoom[];
  /** The room labels that the label layer draws from (plan 09): the pick proxies come from the DRAWN subset (A15). */
  labels: readonly LabelAnchor[];
  /** The deck on screen; a change clears the highlight (UI-SPEC Open Item 8). */
  deckId?: string | null;
  centre: Centre;
  floorY: number;
  dragLock: DragLock;
  /** Camera mode, yaw and deck (`dragViewKey`); a change cancels a drag (A10). The ship centre is added here. */
  viewKey: string;
  editor: EditorSurfaceOptions;
  /** Tests force it; defaults to the user's `prefers-reduced-motion`. */
  reducedMotion?: boolean;
}

interface Env {
  props: EditorInteractionLayerProps;
  canvas: HTMLCanvasElement;
  camera: THREE.Camera;
  size: { width: number; height: number };
  ghost: () => HTMLElement | null;
  marker: () => SVGPolygonElement | null;
  ring: () => HTMLElement | null;
  /** The door ghost bar and the wall-run marker of a door drag (plan 10). */
  bar: () => HTMLElement | null;
  wall: () => SVGPolylineElement | null;
}

/** What the ghost is doing after a release: sliding home, or held at the written grid point. */
type GhostAnim =
  | { kind: 'slide'; from: { x: number; y: number }; to: { x: number; y: number }; start: number }
  | {
      kind: 'hold';
      /** The written grid point in ship-root space; re-projected every frame so a camera pan keeps the ghost on it. */
      local: [number, number, number];
      /** Where a failed parse slides the ghost back to: the press point. */
      home: { x: number; y: number };
      /** Frames left before removal once the re-parse landed; null while waiting for it. */
      framesLeft: number | null;
    };

/** A door drag's own state: the wall and width are read ONCE at press and held for the whole drag (T-42-25). */
interface DoorDrag {
  wall: DoorWall;
  width: number;
  /** Height of the door bar's centre in ship-root space: the ghost is placed at it. */
  anchorY: number;
  /** Where the door is now, snapped as a drop would snap it; a drop here is a no-op. Null when it is not on its wall. */
  current: { x: number; y: number } | null;
}

interface Session {
  kind: EditorDragKind;
  id: string;
  pointerId: number;
  press: PointerSample;
  /** Set for a door drag, null for a POI drag. */
  door: DoorDrag | null;
  /** Remove the window listeners. */
  detach: () => void;
}

/**
 * A press that is not a POI drag: a door, room-label or bare-floor press, decided when it ends (plan 09). It takes no
 * lock, so the camera pans under it.
 */
interface TapSession {
  pointerId: number;
  press: PointerSample;
  /** What the press landed on; null for bare floor. */
  hit: EditorPickTarget | null;
  /** For a bare-floor press: the cell under the press and whether it is a room floor (UI-4). Taken at press time. */
  floor: PoiDropVerdict | null;
  /** Remove the window listeners. */
  detach: () => void;
}

const viewKeyOf = (props: EditorInteractionLayerProps): string => `${props.viewKey}|${props.centre.cx},${props.centre.cy}`;

/** Typed text goes to these; a window Escape listener must leave them alone (T-42-20). Includes Monaco's own textarea. */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, select')) return true;
  const editable = target.closest('[contenteditable]');
  return editable !== null && editable.getAttribute('contenteditable') !== 'false';
}

const sameCell = (a: Cell, b: { x: number; y: number }): boolean => a.x === b.x && a.y === b.y;

/** The drag logic as plain closures, so React only has to forward the latest props and the lifecycle. */
function createController(read: () => Env) {
  let drag: DragState = IDLE;
  let session: Session | null = null;
  let tap: TapSession | null = null;
  let prevViewKey = viewKeyOf(read().props);
  let prevDeck = read().props.deckId;
  /** The parse revision that was current when the highlight was last set (UI-SPEC Open Item 8). */
  let highlightRev = 0;
  /** Animation frames of the element-gone checks that are waiting for a parse to be drawn. */
  const goneFrames = new Set<number>();
  let anim: GhostAnim | null = null;
  let hold = createGhostHold();
  let unsubscribe: (() => void) | null = null;
  let frame: number | null = null;
  /** Where the ghost is on screen now (written by `showGhost`), the start of a slide. */
  let ghostAt: { x: number; y: number } | null = null;
  /**
   * The door whose bar the ghost is, from the press until the ghost is removed (the hold and the slide home outlive the
   * session). While it is set the ghost is the door bar and the POI ring is hidden; null means the POI ring.
   */
  let ghostDoor: DoorDrag | null = null;
  /** Length and angle in CSS px and radians of the door bar as projected now. */
  let barShape: { len: number; angle: number } | null = null;
  /** The verdict last drawn for the active door drag, so a camera frame can draw it again. */
  let doorVerdict: ReturnType<typeof doorDragVerdict> | null = null;

  const sampleOf = (e: PointerEvent): PointerSample => {
    const rect = read().canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp };
  };

  /** The slab plane point under a screen point, in ship-root (deck) space (A7: the root is passed). */
  const groundAt = (screen: { x: number; y: number }) => {
    const { props, camera, size } = read();
    camera.updateMatrixWorld();
    return groundPointAt(screen, camera, size, props.root.current, props.floorY + ROOM_T);
  };

  const verdictAt = (screen: { x: number; y: number }): PoiDropVerdict => {
    const { props } = read();
    return poiDropVerdict({ ground: groundAt(screen), centre: props.centre, rooms: props.rooms });
  };

  /** Screen position of a ship-root-local point, or null behind the camera. */
  const projectLocal = (local: [number, number, number]): { x: number; y: number } | null => {
    const { props, camera, size } = read();
    const world = new THREE.Vector3(...local);
    props.root.current?.localToWorld(world);
    return projectToScreen(world, camera, size);
  };

  /**
   * One `room` proxy per label that is DRAWN (A15): the anchors are projected and boxed as `RoomLabelLayer` does, and
   * `labelProxyTargets` applies the same off-canvas filter and the same overlap rule, so a culled label has no proxy.
   */
  const labelTargets = (): EditorPickTarget[] => {
    const { props, size } = read();
    const inputs: LabelInput[] = [];
    for (const l of props.labels) {
      const s = projectLocal(l.position);
      if (s) inputs.push({ id: l.id, x: s.x, y: s.y, ...labelBoxFor(l.text) });
    }
    return labelProxyTargets(inputs, size);
  };

  /** Door, POI and drawn room-label anchors as pick targets in canvas CSS px. */
  const targetsAt = (): EditorPickTarget[] => {
    const { props, camera } = read();
    camera.updateMatrixWorld();
    props.root.current?.updateWorldMatrix(true, false);
    const out: EditorPickTarget[] = [];
    for (const d of props.doors) {
      const s = projectLocal(d.position);
      if (s) out.push({ kind: 'door', id: d.id, x: s.x, y: s.y });
    }
    for (const p of props.pois) {
      const s = projectLocal(p.position);
      if (s) out.push({ kind: 'poi', id: p.id, x: s.x, y: s.y });
    }
    out.push(...labelTargets());
    return out;
  };

  /** Mark an element with the pick ring (its own store, UI-8). */
  const mark = (next: EditorHighlight): void => {
    read().props.editor.highlight?.set(next);
  };

  /** Place the ring on the marked element's proxy, or hide it while that element has no anchor. */
  const syncRing = (): void => {
    const el = read().ring();
    if (!el) return;
    const marked = read().props.editor.highlight?.get();
    const target = marked ? targetsAt().find((t) => t.kind === marked.kind && t.id === marked.id) : undefined;
    if (!target) {
      el.style.display = 'none';
      return;
    }
    const halfW = target.halfW ?? EDITOR_PROXY_HALF_PX;
    const halfH = target.halfH ?? EDITOR_PROXY_HALF_PX;
    el.style.width = `${(halfW * 2).toFixed(1)}px`;
    el.style.height = `${(halfH * 2).toFixed(1)}px`;
    el.style.transform = `translate(${(target.x - halfW).toFixed(1)}px, ${(target.y - halfH).toFixed(1)}px)`;
    el.style.display = 'block';
  };

  /** A tap landed on an element: mark it and jump Monaco to it (D-11). The jump handler may throw; the mark stays. */
  const pick = (kind: EditorTargetKind, id: string): void => {
    mark({ kind, id });
    try {
      read().props.editor.onPick?.(kind, id);
    } catch {
      // A failed jump must not break the press handling; the ring already marks the element.
    }
  };

  /** Place the ghost centred on a screen point: the door bar for a door drag, the POI ring otherwise. */
  const showGhost = (x: number, y: number): void => {
    const { ghost, bar } = read();
    const ring = ghost();
    const barEl = bar();
    ghostAt = { x, y };
    if (ghostDoor && barShape) {
      if (ring) ring.style.display = 'none';
      if (!barEl) return;
      barEl.style.display = 'block';
      barEl.style.width = `${barShape.len.toFixed(1)}px`;
      barEl.style.height = `${DOOR_BAR_PX}px`;
      barEl.style.transform = `translate(${(x - barShape.len / 2).toFixed(1)}px, ${(y - DOOR_BAR_PX / 2).toFixed(1)}px) rotate(${barShape.angle.toFixed(4)}rad)`;
      return;
    }
    if (barEl) barEl.style.display = 'none';
    if (!ring) return;
    ring.style.display = 'block';
    ring.style.transform = `translate(${(x - GHOST_PX / 2).toFixed(1)}px, ${(y - GHOST_PX / 2).toFixed(1)}px)`;
  };
  const hideGhost = (): void => {
    ghostAt = null;
    ghostDoor = null;
    barShape = null;
    const { ghost, bar } = read();
    const ring = ghost();
    const barEl = bar();
    if (ring) ring.style.display = 'none';
    if (barEl) barEl.style.display = 'none';
  };
  /** The ghost wears the colour of the POI type it stands for (UI-SPEC). */
  const colourGhost = (anchor: PoiAnchor): void => {
    const el = read().ghost();
    if (el) el.style.borderColor = poiColour(anchor.poi.type);
  };

  /** Length and angle of the door bar: the door width laid along the wall axis at `local`, projected (so it follows the camera). */
  const updateBarShape = (door: DoorDrag, local: [number, number, number]): void => {
    const half = door.width / 2;
    const { dir } = door.wall;
    const a = projectLocal([local[0] - dir.x * half, local[1], local[2] - dir.y * half]);
    const b = projectLocal([local[0] + dir.x * half, local[1], local[2] + dir.y * half]);
    if (!a || !b) return;
    barShape = { len: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) };
  };

  /** The door ghost is the door bar in the status colour of the door it stands for (UI-SPEC). */
  const startDoorGhost = (doorId: string, door: DoorDrag): void => {
    const barEl = read().bar();
    const anchor = read().props.doors.find((d) => d.id === doorId);
    if (!barEl || !anchor) return;
    barEl.style.backgroundColor = doorIconSpec(anchor.status).colour;
    ghostDoor = door;
    updateBarShape(door, anchor.position);
  };

  /** Stop the frame loop and the parse subscription; the ghost itself is left as it is. */
  const stopAnim = (): void => {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
    unsubscribe?.();
    unsubscribe = null;
    anim = null;
    hold = createGhostHold();
  };
  /** Remove the ghost at once: no slide, no hold, nothing waiting. */
  const clearGhost = (): void => {
    stopAnim();
    hideGhost();
  };

  const tick = (): void => {
    frame = null;
    if (!anim) return;
    const t = performance.now();
    if (anim.kind === 'slide') {
      const k = slideHomeProgress(t - anim.start, false);
      if (k >= 1) {
        clearGhost();
        return;
      }
      showGhost(anim.from.x + (anim.to.x - anim.from.x) * k, anim.from.y + (anim.to.y - anim.from.y) * k);
    } else {
      if (ghostDoor) updateBarShape(ghostDoor, anim.local);
      const s = projectLocal(anim.local);
      if (s) showGhost(s.x, s.y);
      if (anim.framesLeft !== null) {
        anim.framesLeft -= 1;
        if (anim.framesLeft <= 0) {
          clearGhost();
          return;
        }
      } else if (hold.onTick(t) === 'release') {
        // No parse signal arrived (the edit may have changed nothing): the backstop releases the hold.
        clearGhost();
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  };
  const runLoop = (): void => {
    if (frame === null) frame = requestAnimationFrame(tick);
  };

  /** Slide the ghost from where it is to `to`, then remove it. Instant under reduced motion or with no ghost. */
  const slideHome = (to: { x: number; y: number }): void => {
    const from = ghostAt;
    const { props } = read();
    const reduced = props.reducedMotion ?? prefersReducedMotion();
    stopAnim();
    if (!from || reduced) {
      hideGhost();
      return;
    }
    anim = { kind: 'slide', from, to, start: performance.now() };
    runLoop();
  };

  const hideMarker = (): void => {
    doorVerdict = null;
    const el = read().marker();
    if (el) el.style.display = 'none';
    const wall = read().wall();
    if (wall) wall.style.display = 'none';
  };
  /** Draw the wall run of a door drag: solid teal for a commit verdict, dashed red for a refusal (UI-SPEC). */
  const showWall = (door: DoorDrag, valid: boolean): void => {
    const el = read().wall();
    if (!el) return;
    const { centre } = read().props;
    const ends = [door.wall.start, door.wall.end].map((p) => projectLocal([p.x - centre.cx, door.anchorY, p.y - centre.cy]));
    if (!ends[0] || !ends[1]) {
      el.style.display = 'none';
      return;
    }
    const colour = valid ? MARKER_VALID : MARKER_INVALID;
    el.setAttribute('points', ends.map((e) => `${e!.x.toFixed(1)},${e!.y.toFixed(1)}`).join(' '));
    el.setAttribute('stroke', colour);
    if (valid) el.removeAttribute('stroke-dasharray');
    else el.setAttribute('stroke-dasharray', '6 4');
    el.style.display = 'block';
  };
  /** Outline the four projected corners of `cell`: solid teal when valid, dashed red when refused. */
  const showMarker = (cell: Cell, valid: boolean): void => {
    const el = read().marker();
    if (!el) return;
    const { props } = read();
    const y = props.floorY + ROOM_T;
    const corners: [number, number][] = [
      [cell.x, cell.y],
      [cell.x + 1, cell.y],
      [cell.x + 1, cell.y + 1],
      [cell.x, cell.y + 1],
    ];
    const pts: string[] = [];
    for (const [gx, gy] of corners) {
      const s = projectLocal([gx - props.centre.cx, y, gy - props.centre.cy]);
      if (!s) {
        el.style.display = 'none';
        return;
      }
      pts.push(`${s.x.toFixed(1)},${s.y.toFixed(1)}`);
    }
    const colour = valid ? MARKER_VALID : MARKER_INVALID;
    el.setAttribute('points', pts.join(' '));
    el.setAttribute('stroke', colour);
    el.setAttribute('fill', colour);
    if (valid) el.removeAttribute('stroke-dasharray');
    else el.setAttribute('stroke-dasharray', '6 4');
    el.style.display = 'block';
  };

  /** The one place a press ends: listeners off, capture released, camera unlocked. */
  const endSession = (): void => {
    const ended = session;
    session = null;
    drag = IDLE;
    if (!ended) return;
    ended.detach();
    const { canvas, props } = read();
    try {
      if (canvas.hasPointerCapture?.(ended.pointerId)) canvas.releasePointerCapture(ended.pointerId);
    } catch {
      // The pointer is already gone; nothing to release.
    }
    props.dragLock.unlock();
  };

  /** End a door or label press without a verdict: its listeners go. */
  const endTap = (): void => {
    const ended = tap;
    tap = null;
    ended?.detach();
  };

  /** A quick tap on a room floor adds a POI; the one it returns is marked, a null return marks nothing (D-02). */
  const floorAdd = (cell: Cell): void => {
    const { props } = read();
    if (!props.editor.onFloorAdd) return;
    let id: string | null = null;
    try {
      id = props.editor.onFloorAdd(cell);
    } catch {
      // A handler that cannot add (no editor yet) adds nothing; the press is simply over.
    }
    if (id) mark({ kind: 'poi', id });
  };

  /** The release of a door, label or floor press: `editorGesture` decides (UI-9). A door dragged 5 px or more is plan 10's. */
  const finishTap = (press: PointerSample, hit: EditorPickTarget | null, floor: PoiDropVerdict | null, release: PointerSample): void => {
    // A floor press whose ray missed the slab plane has no cell: neither an add nor a clear.
    if (!hit && (!floor || (floor.verdict === 'refuse' && floor.reason === 'no-ground'))) return;
    const outcome = editorGesture({
      hit,
      movedPx: Math.hypot(release.x - press.x, release.y - press.y),
      elapsedMs: release.t - press.t,
      insideRoom: floor?.verdict === 'commit',
    });
    if (outcome === 'pick' && hit) pick(hit.kind, hit.id);
    else if (outcome === 'floor-add' && floor?.verdict === 'commit') floorAdd(floor.cell);
    else if (outcome === 'clear') read().props.editor.highlight?.clear();
  };

  const beginTap = (pe: PointerEvent, press: PointerSample, hit: EditorPickTarget | null): void => {
    const onUp = (ev: Event): void => {
      const u = ev as PointerEvent;
      if (!tap || u.pointerId !== tap.pointerId) return;
      const { press: down, hit: target, floor } = tap;
      endTap();
      finishTap(down, target, floor, sampleOf(u));
    };
    const onCancel = (ev: Event): void => {
      if (tap && (ev as PointerEvent).pointerId === tap.pointerId) endTap();
    };
    const listeners: [string, (ev: Event) => void][] = [
      ['pointerup', onUp],
      ['pointercancel', onCancel],
    ];
    const detach = (): void => {
      for (const [type, fn] of listeners) window.removeEventListener(type, fn);
    };
    for (const [type, fn] of listeners) window.addEventListener(type, fn);
    // The cell is read where the press began: a camera pan under a tap would move the ground under the pointer.
    tap = { pointerId: pe.pointerId, press, hit, floor: hit ? null : verdictAt(press), detach };
  };

  /** Cancel with no callback: everything shown is removed at once. */
  const cancel = (reason: CancelReason): void => {
    drag = cancelDrag(drag, reason);
    endTap();
    endSession();
    clearGhost();
    hideMarker();
  };

  const showAt = (screen: { x: number; y: number }): void => {
    showGhost(screen.x, screen.y);
    const verdict = verdictAt(screen);
    if (verdict.verdict === 'commit') showMarker(verdict.cell, true);
    else if (verdict.cell) showMarker(verdict.cell, false);
    else hideMarker();
  };

  /**
   * The door drag of a press, or null when the door cannot be dragged. The wall comes from `doorWallOf`, which is read
   * exactly once, here, and never again for this drag: a re-parse mid-drag cannot move the wall (T-42-25).
   */
  const beginDoor = (doorId: string): DoorDrag | null => {
    const { props } = read();
    const anchor = props.doors.find((d) => d.id === doorId);
    if (!anchor || !props.editor.onDoorDrop) return null;
    let found: ReturnType<NonNullable<EditorSurfaceOptions['doorWallOf']>> = null;
    try {
      found = props.editor.doorWallOf?.(doorId) ?? null;
    } catch {
      // A wall that cannot be resolved makes the door a tap target only.
    }
    if (!found) return null;
    const { wall, width } = found;
    const at = doorDragVerdict({ ground: { x: anchor.position[0], z: anchor.position[2] }, centre: props.centre, wall, width });
    return { wall, width, anchorY: anchor.position[1], current: at.verdict === 'commit' ? { x: at.x, y: at.y } : null };
  };

  const doorVerdictAt = (screen: { x: number; y: number }, door: DoorDrag) =>
    doorDragVerdict({ ground: groundAt(screen), centre: read().props.centre, wall: door.wall, width: door.width });

  /** Ship-root-local point of a door position (grid x, y) at the door bar's height. */
  const doorLocal = (door: DoorDrag, x: number, y: number): [number, number, number] => {
    const { centre } = read().props;
    return [x - centre.cx, door.anchorY, y - centre.cy];
  };

  /** Draw a door drag: the wall run, and the ghost bar at the snapped position the verdict gives (D-05). */
  const drawDoor = (door: DoorDrag, verdict: ReturnType<typeof doorDragVerdict>): void => {
    doorVerdict = verdict;
    showWall(door, verdict.verdict === 'commit');
    if (verdict.verdict !== 'commit') return; // a ray that missed the slab plane: the ghost stays where it was
    const local = doorLocal(door, verdict.x, verdict.y);
    updateBarShape(door, local);
    const at = projectLocal(local);
    if (at) showGhost(at.x, at.y);
  };

  const showDoorAt = (screen: { x: number; y: number }, door: DoorDrag): void => {
    drawDoor(door, doorVerdictAt(screen, door));
  };

  /** The parse the drop caused has been published: release after two frames, or slide home when it failed (D-13). */
  const onSignal = (signal: NonNullable<EditorSurfaceOptions['parseSignal']>): void => {
    if (anim?.kind !== 'hold') return;
    const home = anim.home;
    const action = hold.onSignal(signal.get(), performance.now());
    if (action === 'release') {
      anim.framesLeft = 2;
      unsubscribe?.();
      unsubscribe = null;
    } else if (action === 'slide-home') slideHome(home);
  };

  /** Hold the ghost at the written point (ship-root space) until the re-parse lands. `revAtDrop` was read before the edit was applied. */
  const startHold = (local: [number, number, number], home: { x: number; y: number }, revAtDrop: number): void => {
    const { props } = read();
    stopAnim();
    hold.begin(revAtDrop, performance.now());
    anim = { kind: 'hold', local, home, framesLeft: null };
    const at = projectLocal(local);
    if (at) showGhost(at.x, at.y);
    const signal = props.editor.parseSignal;
    if (signal) {
      unsubscribe = signal.subscribe(() => onSignal(signal));
      // A parse that landed between the edit and this subscription is still seen.
      if (signal.get().rev > revAtDrop) onSignal(signal);
    }
    if (anim) runLoop();
  };

  /** The release of a started drag: one callback for a drop inside a room, nothing for any refusal. */
  const finishDrop = (poiId: string, press: PointerSample, release: PointerSample): void => {
    const { props } = read();
    const verdict = verdictAt(release);
    const anchor = props.pois.find((p) => p.id === poiId);
    const home = { x: press.x, y: press.y };
    hideMarker();
    if (!anchor) {
      // The POI left the scene mid-drag (an edit re-parsed): there is nothing to write or slide back to.
      clearGhost();
      return;
    }
    // A refused cell or the POI's own cell: nothing is written and the ghost goes home.
    if (verdict.verdict !== 'commit' || sameCell(verdict.cell, anchor.poi.position) || !props.editor.onPoiDrop) {
      slideHome(home);
      return;
    }
    // Read the revision BEFORE the call, so a parse that lands between the call and the subscription is still seen.
    const revAtDrop = props.editor.parseSignal?.get().rev ?? 0;
    let applied = false;
    try {
      applied = props.editor.onPoiDrop(poiId, verdict.cell);
    } catch {
      // A handler that throws made no edit: the same as a refusal.
      applied = false;
    }
    if (applied) startHold([verdict.cell.x - props.centre.cx, props.floorY + ROOM_T, verdict.cell.y - props.centre.cy], home, revAtDrop);
    else slideHome(home);
  };

  /**
   * The release of a started door drag: one callback for a drop that lands on a new snapped position of its own wall,
   * nothing for a no-op or a refusal (D-07). The ghost slides home to the door, or is held at the written position.
   */
  const finishDoorDrop = (doorId: string, door: DoorDrag, press: PointerSample, release: PointerSample): void => {
    const { props } = read();
    const anchor = props.doors.find((d) => d.id === doorId);
    hideMarker();
    if (!anchor) {
      // The door left the scene mid-drag (an edit re-parsed): there is nothing to write or slide back to.
      clearGhost();
      return;
    }
    const home = projectLocal(anchor.position) ?? { x: press.x, y: press.y };
    const verdict = doorVerdictAt(release, door);
    const same =
      verdict.verdict === 'commit' && door.current !== null && Math.abs(verdict.x - door.current.x) < 1e-6 && Math.abs(verdict.y - door.current.y) < 1e-6;
    if (verdict.verdict !== 'commit' || same || !props.editor.onDoorDrop) {
      slideHome(home);
      return;
    }
    // Read the revision BEFORE the call, so a parse that lands between the call and the subscription is still seen.
    const revAtDrop = props.editor.parseSignal?.get().rev ?? 0;
    let applied = false;
    try {
      applied = props.editor.onDoorDrop(doorId, { x: verdict.x, y: verdict.y });
    } catch {
      // A handler that throws made no edit: the same as a refusal.
      applied = false;
    }
    if (applied) startHold(doorLocal(door, verdict.x, verdict.y), home, revAtDrop);
    else slideHome(home);
  };

  const onDown = (e: Event): void => {
    const pe = e as PointerEvent;
    // A second pointer (a second finger) ends a drag: it would otherwise be a pinch with the camera locked. It also
    // ends a door or label press, which a pinch is not.
    const active = session ?? tap;
    if (active && (pe.pointerId !== active.pointerId || pe.isPrimary === false)) {
      cancel('pointer-cancel');
      return;
    }
    if (pe.isPrimary === false || (pe.button ?? 0) !== 0) return;
    // A new primary press of the same pointer means the old one ended without this layer seeing its release.
    if (active) cancel('pointer-cancel');
    // A press on anything but the canvas (a button laid over it) is not a press on the scene.
    if (pe.target !== read().canvas) return;
    // A new press removes a held or sliding ghost at once.
    clearGhost();

    const press = sampleOf(pe);
    const hit = pickEditorTarget(targetsAt(), press);
    // A door beats a POI under it. A door with a wall to slide on is a drag target; one without is a tap target.
    const door = hit?.kind === 'door' ? beginDoor(hit.id) : null;
    // A label, bare-floor or undraggable-door press takes no lock: the camera pans, and the release decides whether it was a tap.
    if (!hit || hit.kind === 'room' || (hit.kind === 'door' && !door)) {
      beginTap(pe, press, hit);
      return;
    }
    const { props, canvas } = read();
    const kind: EditorDragKind = hit.kind === 'door' ? 'door' : 'poi';
    const anchor = kind === 'poi' ? props.pois.find((p) => p.id === hit.id) : undefined;
    if (kind === 'poi' && !anchor) return;
    const next = pressToken(IDLE, editorDragKey(kind, hit.id), press);
    if (next.phase === 'idle') return;

    const onMove = (ev: Event): void => {
      const m = ev as PointerEvent;
      if (!session || m.pointerId !== session.pointerId) return;
      const at = sampleOf(m);
      const moved = moveDrag(drag, at);
      drag = moved.state;
      if (drag.phase === 'dragging') {
        if (session.door) showDoorAt(at, session.door);
        else showAt(at);
      }
    };
    const onUp = (ev: Event): void => {
      const u = ev as PointerEvent;
      if (!session || u.pointerId !== session.pointerId) return;
      const { kind: ended, id, press: down, door: doorDrag } = session;
      const at = sampleOf(u);
      const released = releaseDrag(drag, at);
      endSession();
      if (released.outcome === 'drop') {
        if (doorDrag) finishDoorDrop(id, doorDrag, down, at);
        else finishDrop(id, down, at);
      } else if (released.outcome === 'tap') {
        clearGhost();
        hideMarker();
        pick(ended, id);
      } else {
        clearGhost();
        hideMarker();
      }
    };
    const onCancel = (ev: Event): void => {
      if (session && (ev as PointerEvent).pointerId === session.pointerId) cancel('pointer-cancel');
    };
    const listeners: [string, (ev: Event) => void][] = [
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onCancel],
    ];
    const detach = (): void => {
      for (const [type, fn] of listeners) window.removeEventListener(type, fn);
    };

    if (anchor) colourGhost(anchor);
    else if (door) startDoorGhost(hit.id, door);
    drag = next;
    session = { kind, id: hit.id, pointerId: pe.pointerId, press, door, detach };
    // Lock first, synchronously, so the controls are off before camera-controls reads this same press.
    props.dragLock.lock();
    try {
      for (const [type, fn] of listeners) window.addEventListener(type, fn);
      canvas.setPointerCapture?.(pe.pointerId);
    } catch {
      // A pointer that is already gone cannot be captured; the press is over before it began.
      cancel('pointer-cancel');
    }
  };

  /** Whether the scene still has the element: by its anchor, whether or not that is on screen. */
  const hasAnchor = (el: EditorHighlight): boolean => {
    const { props } = read();
    if (el.kind === 'door') return props.doors.some((d) => d.id === el.id);
    if (el.kind === 'poi') return props.pois.some((p) => p.id === el.id);
    return props.labels.some((l) => l.id === el.id);
  };

  return {
    onDown,
    syncRing,
    /** A rendered frame: the ring follows the camera, and so do the ghost bar and the wall run of an active door drag. */
    onFrame(): void {
      syncRing();
      if (session?.door && doorVerdict) drawDoor(session.door, doorVerdict);
    },
    /**
     * The window `keydown` listener (one for the layer's life). Escape cancels a drag and nothing else; with no drag it
     * clears the highlight, unless the key was typed into an editable element such as Monaco, whose own Escape (the
     * find widget, say) is none of this layer's business. It never calls preventDefault or stopPropagation (T-42-20).
     */
    onKey(ev: Event): void {
      if ((ev as KeyboardEvent).key !== 'Escape') return;
      if (session) {
        cancel('escape');
        return;
      }
      if (isEditableTarget(ev.target)) return;
      read().props.editor.highlight?.clear();
    },
    /** The highlight changed: remember the parse revision it was set at, then place the ring. */
    highlightChanged(): void {
      const { props } = read();
      if (props.editor.highlight?.get()) highlightRev = props.editor.parseSignal?.get().rev ?? 0;
      syncRing();
    },
    /** A parse was published: once a good parse has landed after the mark, a vanished element loses its mark. */
    parsed(signal: NonNullable<EditorSurfaceOptions['parseSignal']>): void {
      const status = signal.get();
      const marked = read().props.editor.highlight?.get();
      if (!marked || !status.ok || status.rev <= highlightRev) return;
      // The scene input commits in the React tree and the canvas draws a frame after that (as the ghost hold waits).
      const first = requestAnimationFrame(() => {
        goneFrames.delete(first);
        const second = requestAnimationFrame(() => {
          goneFrames.delete(second);
          const { props } = read();
          const now = props.editor.highlight?.get();
          if (now && now.kind === marked.kind && now.id === marked.id && !hasAnchor(now)) props.editor.highlight?.clear();
        });
        goneFrames.add(second);
      });
      goneFrames.add(first);
    },
    /** The deck on screen changed: the mark belongs to the old deck. */
    deckChanged(): void {
      const next = read().props.deckId;
      if (next === prevDeck) return;
      prevDeck = next;
      read().props.editor.highlight?.clear();
    },
    /** The camera mode, yaw, deck or ship centre changed: an active drag is cancelled with no callback (A10). */
    viewChanged(): void {
      const next = viewKeyOf(read().props);
      const changed = next !== prevViewKey;
      const cancelling = shouldCancelOnViewChange(prevViewKey, next, drag);
      prevViewKey = next;
      if (changed) endTap();
      if (cancelling) cancel('view-change');
      // A ghost waiting for a re-parse belongs to the old view: it would sit in the wrong place in the new one.
      else if (changed && session === null) clearGhost();
    },
    /** Unmount: end any press with the lock released and nothing left showing. */
    dispose(): void {
      cancel('unmount');
      for (const id of goneFrames) cancelAnimationFrame(id);
      goneFrames.clear();
      // The ring goes with the layer, so the mark does too: a layer that mounts again starts clean.
      read().props.editor.highlight?.clear();
    },
  };
}

const LAYER_STYLE: CSSProperties = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none' };
const GHOST_STYLE: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: GHOST_PX,
  height: GHOST_PX,
  boxSizing: 'border-box',
  border: `2px solid ${GHOST_NEUTRAL}`,
  borderRadius: '50%',
  opacity: GHOST_OPACITY,
  display: 'none',
  pointerEvents: 'none',
};
const BAR_STYLE: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  height: DOOR_BAR_PX,
  opacity: GHOST_OPACITY,
  display: 'none',
  pointerEvents: 'none',
  transformOrigin: 'center',
};
const WALL_STYLE: CSSProperties = { display: 'none' };
const RING_STYLE: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  boxSizing: 'border-box',
  border: `2px solid ${RING_COLOUR}`,
  display: 'none',
  pointerEvents: 'none',
};
const MARKER_SVG_STYLE: CSSProperties = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' };
const MARKER_STYLE: CSSProperties = { display: 'none' };
const noop = () => {};

export function EditorInteractionLayer(props: EditorInteractionLayerProps) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<SVGPolygonElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const wallRef = useRef<SVGPolylineElement | null>(null);
  const current = (): Env => ({
    props,
    canvas: gl.domElement,
    camera,
    size,
    ghost: () => ghostRef.current,
    marker: () => markerRef.current,
    ring: () => ringRef.current,
    bar: () => barRef.current,
    wall: () => wallRef.current,
  });
  const env = useRef<Env>(current());
  env.current = current();
  const controller = useRef<ReturnType<typeof createController> | null>(null);
  if (!controller.current) controller.current = createController(() => env.current);
  const drag = controller.current;

  // The capture-phase press on the canvas parent runs before camera-controls' own listeners on the canvas.
  useEffect(() => {
    const canvas = gl.domElement;
    const host = canvas.parentElement ?? canvas;
    host.addEventListener('pointerdown', drag.onDown, true);
    return () => {
      host.removeEventListener('pointerdown', drag.onDown, true);
    };
  }, [gl, drag]);

  const key = viewKeyOf(props);
  useEffect(() => {
    drag.viewChanged();
  }, [drag, key]);

  // The ring follows the marked element: on a change of the store, of the anchors it is placed from, and on every
  // rendered frame (a camera pan or zoom moves the anchors). The canvas is demand-driven, so a change asks for a frame.
  const invalidate = useThree((s) => s.invalidate);
  const highlight = props.editor.highlight;
  useEffect(() => {
    drag.highlightChanged();
    return highlight?.subscribe(() => {
      drag.highlightChanged();
      invalidate();
    });
  }, [drag, highlight, invalidate]);
  useEffect(() => {
    drag.syncRing();
  }, [drag, props.doors, props.pois, props.labels, key]);
  useFrame(() => drag.onFrame());

  // Escape clears the highlight (and cancels a drag): one window listener for the life of the layer, removed on unmount.
  useEffect(() => {
    window.addEventListener('keydown', drag.onKey);
    return () => window.removeEventListener('keydown', drag.onKey);
  }, [drag]);

  // A good parse after which the marked element has no anchor clears the mark (UI-SPEC Open Item 8).
  const parseSignal = props.editor.parseSignal;
  useEffect(() => {
    if (!parseSignal) return;
    return parseSignal.subscribe(() => drag.parsed(parseSignal));
  }, [drag, parseSignal]);

  // A deck change clears the mark.
  const deckId = props.deckId;
  useEffect(() => {
    drag.deckChanged();
  }, [drag, deckId]);

  useEffect(() => () => drag.dispose(), [drag]);

  return (
    <Html
      fullscreen
      calculatePosition={() => [size.width / 2, size.height / 2]}
      onOcclude={noop}
      zIndexRange={[6, 0]}
      pointerEvents="none"
      style={{ pointerEvents: 'none', overflow: 'hidden' }}
    >
      <div data-editor-layer style={LAYER_STYLE}>
        <svg style={MARKER_SVG_STYLE}>
          <polygon
            ref={markerRef}
            data-editor-marker
            style={MARKER_STYLE}
            fillOpacity={0.15}
            strokeWidth={2}
            strokeOpacity={MARKER_OPACITY}
            points=""
          />
          <polyline
            ref={wallRef}
            data-editor-wall-marker
            style={WALL_STYLE}
            fill="none"
            strokeWidth={WALL_STROKE_PX}
            strokeOpacity={MARKER_OPACITY}
            strokeLinecap="round"
            points=""
          />
        </svg>
        <div ref={ghostRef} data-editor-ghost style={GHOST_STYLE} />
        <div ref={barRef} data-editor-door-ghost style={BAR_STYLE} />
        <div ref={ringRef} data-editor-ring style={RING_STYLE} />
      </div>
    </Html>
  );
}
