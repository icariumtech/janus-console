/**
 * EditorGestureProbe - THROWAWAY touch-picking probe of the 3D deckplan editor (Phase 42 plan 04; deleted by plan 08).
 *
 * Mounted by SceneLayers only when `editor.probe` is true (URL flag `editorProbe=1`). R3F glue that renders nothing:
 * a capture-phase press on the canvas parent is projected through the pure pick rules of `ui/editorPick` and the
 * result is printed into a small readout, so the device gate of plan 06 can measure what each press resolves to
 * on a real iPad and on desktop. A press on a door or POI takes the camera drag lock synchronously, before
 * camera-controls reads the same press, and releases it at pointer up or cancel.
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
import { labelProxyTargets, pickEditorTarget, type EditorPickTarget } from '../ui/editorPick';
import { projectToScreen } from '../ui/ScenePicker';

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

    let locked = false;
    const unlock = (): void => {
      if (!locked) return;
      locked = false;
      latest.current.dragLock.unlock();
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

    const onDown = (e: Event): void => {
      const pe = e as PointerEvent;
      if (pe.isPrimary === false || (pe.button ?? 0) !== 0) return;
      const rect = canvas.getBoundingClientRect();
      const hit = pickEditorTarget(targetsAt(), { x: pe.clientX - rect.left, y: pe.clientY - rect.top });
      log(hit ? `PRESS ${hit.kind} ${hit.id}` : 'PRESS floor');
      // A door or POI press owns the gesture: lock the camera before camera-controls reads this same press.
      if (hit && (hit.kind === 'door' || hit.kind === 'poi')) {
        locked = true;
        latest.current.dragLock.lock();
      }
    };

    host.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', unlock);
    window.addEventListener('pointercancel', unlock);
    return () => {
      host.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', unlock);
      window.removeEventListener('pointercancel', unlock);
      unlock();
      readout.remove();
    };
  }, [gl, camera, size]);

  return null;
}
