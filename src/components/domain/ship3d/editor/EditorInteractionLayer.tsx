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
 * captures the pointer and listens on the window until the press ends. A door press is recognised (so a door wins
 * over a POI under it) but takes no lock in this plan: the camera pans. Moving 5 CSS px starts the drag; each move
 * casts the pointer onto the slab plane with the ship root passed to `groundPointAt` (the root undoes the deck
 * rotation, A7), and shows the ghost under the pointer and an outline of the cell under it. Releasing over a room
 * cell calls `editor.onPoiDrop(poiId, cell)` once; every other outcome calls nothing.
 *
 * Every exit goes through `endSession`, the one place that removes the listeners, releases the pointer capture and
 * unlocks the camera, so the camera is never left locked. Pointer-move work is imperative (refs and DOM writes,
 * as `RoomLabelLayer` does): a drag never re-renders the canvas.
 *
 * The layer is GM-only by construction: it exists only when the GM console passes the `editor` option (T-42-14).
 */
import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { GridRoom } from '@/types/encounterMap';
import type { DragLock } from '../camera/dragLock';
import type { PointerSample } from '../camera/gestures';
import type { PoiAnchor } from '../scene/overlayContent';
import type { DoorAnchor } from '../scene/buildEncounterContent';
import { ROOM_T, type Centre } from '../scene/contract';
import { pickEditorTarget, type EditorPickTarget } from '../ui/editorPick';
import { groundPointAt } from '../ui/roomPick';
import { projectToScreen } from '../ui/ScenePicker';
import { IDLE, cancelDrag, moveDrag, pressToken, releaseDrag, shouldCancelOnViewChange, type CancelReason, type DragState } from '../tokens/tokenDrag';
import type { Cell } from '../tokens/tokenDrop';
import { editorDragKey, poiDropVerdict, type PoiDropVerdict } from './editorDrag';
import type { EditorSurfaceOptions } from './editorOptions';

/** Ghost ring diameter in CSS px (UI-SPEC). */
const GHOST_PX = 24;
const GHOST_OPACITY = 0.6;
/** The ghost colour until the POI-type colour is wired (UI-SPEC teal). */
const GHOST_NEUTRAL = '#4a6b6b';
/** Target-cell marker: solid teal when the cell takes the drop, dashed red when it is refused (UI-SPEC). */
const MARKER_VALID = '#7ab8b8';
const MARKER_INVALID = '#8b5555';
const MARKER_OPACITY = 0.8;

export interface EditorInteractionLayerProps {
  /** The ship root whose local space the anchors live in; its rotation is the deck rotation (A7). */
  root: RefObject<THREE.Object3D | null>;
  doors: readonly DoorAnchor[];
  pois: readonly PoiAnchor[];
  rooms: readonly GridRoom[];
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
}

interface Session {
  poiId: string;
  pointerId: number;
  press: PointerSample;
  /** Remove the window listeners. */
  detach: () => void;
}

const viewKeyOf = (props: EditorInteractionLayerProps): string => `${props.viewKey}|${props.centre.cx},${props.centre.cy}`;

const sameCell = (a: Cell, b: { x: number; y: number }): boolean => a.x === b.x && a.y === b.y;

/** The drag logic as plain closures, so React only has to forward the latest props and the lifecycle. */
function createController(read: () => Env) {
  let drag: DragState = IDLE;
  let session: Session | null = null;
  let prevViewKey = viewKeyOf(read().props);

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

  /** Door and POI anchors as pick targets in canvas CSS px. */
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
    return out;
  };

  const showGhost = (x: number, y: number): void => {
    const el = read().ghost();
    if (!el) return;
    el.style.display = 'block';
    el.style.transform = `translate(${(x - GHOST_PX / 2).toFixed(1)}px, ${(y - GHOST_PX / 2).toFixed(1)}px)`;
  };
  const hideGhost = (): void => {
    const el = read().ghost();
    if (el) el.style.display = 'none';
  };

  const hideMarker = (): void => {
    const el = read().marker();
    if (el) el.style.display = 'none';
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

  /** Cancel with no callback: everything shown is removed at once. */
  const cancel = (reason: CancelReason): void => {
    drag = cancelDrag(drag, reason);
    endSession();
    hideGhost();
    hideMarker();
  };

  const showAt = (screen: { x: number; y: number }): void => {
    showGhost(screen.x, screen.y);
    const verdict = verdictAt(screen);
    if (verdict.verdict === 'commit') showMarker(verdict.cell, true);
    else if (verdict.cell) showMarker(verdict.cell, false);
    else hideMarker();
  };

  /** The release of a started drag: one callback for a drop inside a room, nothing for any refusal. */
  const finishDrop = (poiId: string, release: PointerSample): void => {
    const { props } = read();
    const verdict = verdictAt(release);
    const anchor = props.pois.find((p) => p.id === poiId);
    hideMarker();
    // A POI that left the scene mid-drag, a refused cell, or the POI's own cell: nothing to write.
    if (verdict.verdict !== 'commit' || !anchor || sameCell(verdict.cell, anchor.poi.position)) {
      hideGhost();
      return;
    }
    hideGhost();
    props.editor.onPoiDrop?.(poiId, verdict.cell);
  };

  const onDown = (e: Event): void => {
    const pe = e as PointerEvent;
    // A second pointer (a second finger) ends a drag: it would otherwise be a pinch with the camera locked.
    if (session && (pe.pointerId !== session.pointerId || pe.isPrimary === false)) {
      cancel('pointer-cancel');
      return;
    }
    if (pe.isPrimary === false || (pe.button ?? 0) !== 0) return;
    // A new primary press of the same pointer means the old one ended without this layer seeing its release.
    if (session) cancel('pointer-cancel');

    const press = sampleOf(pe);
    const hit = pickEditorTarget(targetsAt(), press);
    // Only a POI press is draggable here; a door press is recognised (it wins over a POI under it) but pans.
    if (!hit || hit.kind !== 'poi') return;
    const { props, canvas } = read();
    if (!props.pois.some((p) => p.id === hit.id)) return;
    const next = pressToken(IDLE, editorDragKey('poi', hit.id), press);
    if (next.phase === 'idle') return;

    const onMove = (ev: Event): void => {
      const m = ev as PointerEvent;
      if (!session || m.pointerId !== session.pointerId) return;
      const at = sampleOf(m);
      const moved = moveDrag(drag, at);
      drag = moved.state;
      if (drag.phase === 'dragging') showAt(at);
    };
    const onUp = (ev: Event): void => {
      const u = ev as PointerEvent;
      if (!session || u.pointerId !== session.pointerId) return;
      const { poiId } = session;
      const at = sampleOf(u);
      const released = releaseDrag(drag, at);
      endSession();
      if (released.outcome === 'drop') finishDrop(poiId, at);
      else {
        hideGhost();
        hideMarker();
      }
    };
    const onCancel = (ev: Event): void => {
      if (session && (ev as PointerEvent).pointerId === session.pointerId) cancel('pointer-cancel');
    };
    const onKey = (ev: Event): void => {
      if (session && (ev as KeyboardEvent).key === 'Escape') cancel('escape');
    };
    const listeners: [string, (ev: Event) => void][] = [
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onCancel],
      ['keydown', onKey],
    ];
    const detach = (): void => {
      for (const [type, fn] of listeners) window.removeEventListener(type, fn);
    };

    drag = next;
    session = { poiId: hit.id, pointerId: pe.pointerId, press, detach };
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

  return {
    onDown,
    /** The camera mode, yaw, deck or ship centre changed: an active drag is cancelled with no callback (A10). */
    viewChanged(): void {
      const next = viewKeyOf(read().props);
      const cancelling = shouldCancelOnViewChange(prevViewKey, next, drag);
      prevViewKey = next;
      if (cancelling) cancel('view-change');
    },
    /** Unmount: end any press with the lock released and nothing left showing. */
    dispose(): void {
      cancel('unmount');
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
const MARKER_SVG_STYLE: CSSProperties = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' };
const MARKER_STYLE: CSSProperties = { display: 'none' };
const noop = () => {};

export function EditorInteractionLayer(props: EditorInteractionLayerProps) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<SVGPolygonElement | null>(null);
  const current = (): Env => ({
    props,
    canvas: gl.domElement,
    camera,
    size,
    ghost: () => ghostRef.current,
    marker: () => markerRef.current,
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
        </svg>
        <div ref={ghostRef} data-editor-ghost style={GHOST_STYLE} />
      </div>
    </Html>
  );
}
