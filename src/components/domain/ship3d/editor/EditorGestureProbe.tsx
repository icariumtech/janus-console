/**
 * EditorGestureProbe - THROWAWAY touch-picking probe of the 3D deckplan editor (Phase 42 plan 04; deleted by plan 08).
 *
 * Mounted by SceneLayers only when `editor.probe` is true (URL flag `editorProbe=1`). R3F glue that renders nothing:
 * a capture-phase press on the canvas parent is projected through the pure pick rules of `ui/editorPick` and the
 * result is printed into a small readout, so the device gate of plan 06 can measure what each press resolves to
 * on the GM touch screen and with the laptop pointer. A press on a door or POI takes the camera drag lock synchronously, before
 * camera-controls reads the same press, and releases it at pointer up or cancel. Each finished gesture prints one
 * line: `TAP`, `DRAG-START` and `DRAG-END` for an element press (the Phase 40 `tokenDrag` machine), or the
 * `editorGesture` outcome (`PICK room`, `ADD floor`, `CLEAR`, `DEAD`) for a label or floor press, always followed by
 * whether the camera moved, so "an element drag never pans" and "a pan never picks" can be read off the screen.
 *
 * The readout is one monospace `pre` appended to the canvas parent and written only through `textContent`
 * (authored ids never become markup, T-42-01). Every listener and the element are removed on unmount.
 */
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { GridRoom } from '@/types/encounterMap';
import type { DragLock } from '../camera/dragLock';
import type { LabelInput } from '../camera/labelOverlap';
import type { PoiAnchor } from '../scene/overlayContent';
import type { DoorAnchor } from '../scene/buildEncounterContent';
import type { Centre } from '../scene/contract';
import type { LabelAnchor } from '../ui/labelAnchors';
import { labelBoxFor } from '../ui/RoomLabelLayer';
import { editorGesture, labelProxyTargets, pickEditorTarget, type EditorPickTarget } from '../ui/editorPick';
import { groundPointAt, roomAtGrid } from '../ui/roomPick';
import { projectToScreen } from '../ui/ScenePicker';
import { ROOM_T } from '../scene/contract';
import type { PointerSample } from '../camera/gestures';
import { IDLE, cancelDrag, moveDrag, pressToken, releaseDrag, type DragState } from '../tokens/tokenDrag';
import { cellFromGround } from '../tokens/tokenDrop';

export interface EditorGestureProbeProps {
  /** The ship root whose local space the anchors live in. */
  root: RefObject<THREE.Object3D | null>;
  doors: readonly DoorAnchor[];
  pois: readonly PoiAnchor[];
  labels: readonly LabelAnchor[];
  rooms: readonly GridRoom[];
  centre: Centre;
  floorY: number;
  dragLock: DragLock;
}

const READOUT_LINES = 8;

export function EditorGestureProbe(props: EditorGestureProbeProps) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const canvas = gl.domElement;
    const host = canvas.parentElement ?? canvas;
    const readout = document.createElement('pre');
    Object.assign(readout.style, {
      position: 'absolute',
      left: '8px',
      bottom: '8px',
      margin: '0',
      padding: '4px 6px',
      font: '12px monospace',
      color: '#7ab8b8',
      background: 'rgba(8, 14, 14, 0.8)',
      pointerEvents: 'none',
      zIndex: '20',
    });
    host.appendChild(readout);
    const lines: string[] = [];
    const log = (line: string): void => {
      lines.push(line);
      if (lines.length > READOUT_LINES) lines.shift();
      readout.textContent = lines.join('\n');
    };

    let ring: HTMLDivElement | null = null;
    const showRing = (x: number, y: number): void => {
      if (!ring) {
        ring = document.createElement('div');
        Object.assign(ring.style, {
          position: 'absolute',
          left: '0',
          top: '0',
          width: '24px',
          height: '24px',
          border: '2px solid #8b7355',
          borderRadius: '50%',
          pointerEvents: 'none',
          zIndex: '20',
        });
        host.appendChild(ring);
      }
      ring.style.transform = `translate(${x - 12}px, ${y - 12}px)`;
    };
    const hideRing = (): void => {
      ring?.remove();
      ring = null;
    };

    interface Press {
      pointerId: number;
      hit: EditorPickTarget | null;
      sample: PointerSample;
      camera: string;
    }
    let press: Press | null = null;
    let drag: DragState = IDLE;
    let locked = false;

    const cameraKey = (): string => {
      const c = camera as THREE.OrthographicCamera;
      return [c.position.x, c.position.y, c.position.z, c.zoom ?? 1].map((n) => n.toFixed(4)).join(',');
    };
    const sampleOf = (e: PointerEvent): PointerSample => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp };
    };
    type ElementTarget = EditorPickTarget & { kind: 'door' | 'poi' };
    const isElement = (hit: EditorPickTarget | null): hit is ElementTarget =>
      hit !== null && (hit.kind === 'door' || hit.kind === 'poi');

    /** The one place a press ends: state cleared, ring gone, camera unlocked. */
    const endPress = (): void => {
      press = null;
      drag = IDLE;
      hideRing();
      if (locked) {
        locked = false;
        latest.current.dragLock.unlock();
      }
    };

    /** The room whose floor lies under the press, by the cell centre (the point plan 02's membershipPoint returns). */
    const roomUnder = (at: { x: number; y: number }): string | null => {
      const { root, centre, floorY, rooms } = latest.current;
      camera.updateMatrixWorld();
      const ground = groundPointAt(at, camera, size, root.current, floorY + ROOM_T);
      const cell = ground ? cellFromGround(ground, centre) : null;
      return cell ? roomAtGrid(rooms, cell.x + 0.5, cell.y + 0.5) : null;
    };

    const targetsAt = (): EditorPickTarget[] => {
      const { root, doors, pois, labels } = latest.current;
      camera.updateMatrixWorld();
      root.current?.updateWorldMatrix(true, false);
      const out: EditorPickTarget[] = [];
      const project = (position: [number, number, number]) => {
        const world = new THREE.Vector3(...position);
        root.current?.localToWorld(world);
        return projectToScreen(world, camera, size);
      };
      for (const d of doors) {
        const s = project(d.position);
        if (s) out.push({ kind: 'door', id: d.id, x: s.x, y: s.y });
      }
      for (const p of pois) {
        const s = project(p.position);
        if (s) out.push({ kind: 'poi', id: p.id, x: s.x, y: s.y });
      }
      const inputs: LabelInput[] = [];
      for (const l of labels) {
        const s = project(l.position);
        if (s) inputs.push({ id: l.id, x: s.x, y: s.y, ...labelBoxFor(l.text) });
      }
      return out.concat(labelProxyTargets(inputs, size));
    };

    const cancelPress = (why: string): void => {
      if (!press) return;
      drag = cancelDrag(drag, 'pointer-cancel');
      log(`CANCEL (${why})`);
      endPress();
    };

    const onDown = (e: Event): void => {
      const pe = e as PointerEvent;
      // A second pointer (a second finger) ends a press: it would otherwise be a pinch with the camera locked.
      if (pe.isPrimary === false) {
        cancelPress('second pointer');
        return;
      }
      if ((pe.button ?? 0) !== 0) return;
      // A new primary press means the old one ended without this probe seeing its release.
      endPress();
      const sample = sampleOf(pe);
      const hit = pickEditorTarget(targetsAt(), sample);
      log(hit ? `PRESS ${hit.kind} ${hit.id}` : 'PRESS floor');
      press = { pointerId: pe.pointerId, hit, sample, camera: cameraKey() };
      // A door or POI press owns the gesture: lock the camera before camera-controls reads this same press.
      if (isElement(hit)) {
        drag = pressToken(IDLE, `${hit.kind}:${hit.id}`, sample);
        locked = true;
        latest.current.dragLock.lock();
      }
    };

    const onMove = (e: Event): void => {
      const pe = e as PointerEvent;
      if (!press || pe.pointerId !== press.pointerId || !isElement(press.hit)) return;
      const at = sampleOf(pe);
      const moved = moveDrag(drag, at);
      drag = moved.state;
      if (moved.started) log(`DRAG-START ${press.hit.kind} ${press.hit.id}`);
      if (drag.phase === 'dragging') showRing(at.x, at.y);
    };

    const onUp = (e: Event): void => {
      const pe = e as PointerEvent;
      if (!press || pe.pointerId !== press.pointerId) return;
      const { hit, sample: down, camera: before } = press;
      const up = sampleOf(pe);
      const movedPx = Math.hypot(up.x - down.x, up.y - down.y);
      let line: string;
      if (isElement(hit)) {
        const released = releaseDrag(drag, up);
        line = released.outcome === 'tap' ? `TAP ${hit.kind} ${hit.id}` : `DRAG-END ${hit.kind} ${hit.id} moved ${movedPx.toFixed(0)}px`;
      } else {
        const room = roomUnder(down);
        const outcome = editorGesture({ hit, movedPx, elapsedMs: up.t - down.t, insideRoom: room !== null });
        line =
          outcome === 'pick'
            ? `PICK room ${hit?.id ?? ''}`
            : outcome === 'floor-add'
              ? `ADD floor (room ${room ?? ''})`
              : outcome === 'clear'
                ? 'CLEAR (outside rooms)'
                : 'DEAD';
      }
      endPress();
      log(`${line} | CAMERA MOVED ${cameraKey() === before ? 'no' : 'yes'}`);
    };

    const onCancel = (e: Event): void => {
      if (press && (e as PointerEvent).pointerId === press.pointerId) cancelPress('pointer cancel');
    };
    const onKey = (e: Event): void => {
      if ((e as KeyboardEvent).key === 'Escape') cancelPress('escape');
    };

    host.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    return () => {
      host.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
      endPress();
      readout.remove();
    };
  }, [gl, camera, size]);

  return null;
}
