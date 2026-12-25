/**
 * RoomLabelLayer - the single room-label DOM layer of the 3D encounter view
 * (Phase 39 plan 14, VIEW-05, VIEW-08, D-R5, T-39-30).
 *
 * R3F child: one drei Html (fullscreen, pointer-events none) holds one absolutely positioned div per label,
 * created once per label set. Every frame the labels are projected, run through the greedy y-ascending
 * overlap rule and written straight to the elements (transform and display), so there is never React state
 * or a re-render per frame. The canvas runs frameloop "demand": useFrame fires only on rendered frames, and
 * plan 09 invalidates on a camera change, so the labels follow the camera exactly when it moves. A change of
 * the label set invalidates once so new labels get a position.
 *
 * Style (UI-SPEC): 12 px uppercase Cascadia Code, 1 px letter spacing, #7ab8b8; ghost (GM-only) labels at
 * 0.22. Authored room names are React text children only: markup in a name stays inert text.
 *
 * Html is anchored at the canvas centre (calculatePosition) and never occludes or hides itself
 * (onOcclude), so `fullscreen` covers the canvas exactly whatever the camera does.
 */
import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { LABEL_LINE_HEIGHT, estimateLabelSize, placeLabels, type LabelInput } from '../camera/labelOverlap';
import type { LabelAnchor } from './labelAnchors';
import { projectToScreen } from './ScenePicker';

export const LABEL_COLOUR = '#7ab8b8';
export const LABEL_GHOST_OPACITY = 0.22;

export interface RoomLabelLayerProps {
  /** The ship root whose local space the label anchors live in. */
  root: RefObject<THREE.Object3D | null>;
  labels: readonly LabelAnchor[];
}

const BASE_STYLE: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  display: 'none',
  fontFamily: "'Cascadia Code', monospace",
  fontSize: '12px',
  lineHeight: LABEL_LINE_HEIGHT,
  textTransform: 'uppercase',
  letterSpacing: '1px',
  color: LABEL_COLOUR,
  whiteSpace: 'pre',
  textAlign: 'center',
  pointerEvents: 'none',
  userSelect: 'none',
};

/**
 * Estimated box of a possibly multi-line label: widest line by line count. Exported so the editor's pick proxies
 * (Phase 42) and the drawn labels share one estimate.
 */
export function labelBoxFor(text: string): { width: number; height: number } {
  const lines = text.split('\n');
  const widest = lines.reduce((a, b) => (b.length > a.length ? b : a), '');
  const one = estimateLabelSize(widest);
  return { width: one.width, height: one.height * lines.length };
}

const scratch = new THREE.Vector3();
const noop = () => {};

export function RoomLabelLayer({ root, labels }: RoomLabelLayerProps) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const els = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    invalidate();
  }, [labels, size, invalidate]);

  useFrame(() => {
    camera.updateMatrixWorld();
    root.current?.updateWorldMatrix(true, false);
    const inputs: LabelInput[] = [];
    const screens = new Map<string, { x: number; y: number }>();
    for (const l of labels) {
      scratch.set(...l.position);
      root.current?.localToWorld(scratch);
      const s = projectToScreen(scratch, camera, size);
      if (!s || s.x < 0 || s.y < 0 || s.x > size.width || s.y > size.height) continue;
      screens.set(l.id, s);
      inputs.push({ id: l.id, x: s.x, y: s.y, ...labelBoxFor(l.text) });
    }
    const { visible } = placeLabels(inputs);
    for (const l of labels) {
      const el = els.current.get(l.id);
      if (!el) continue;
      const s = screens.get(l.id);
      if (s && visible.has(l.id)) {
        el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
        el.style.display = 'block';
      } else {
        el.style.display = 'none';
      }
    }
  });

  return (
    <Html
      fullscreen
      calculatePosition={() => [size.width / 2, size.height / 2]}
      onOcclude={noop}
      zIndexRange={[5, 0]}
      pointerEvents="none"
      style={{ pointerEvents: 'none', overflow: 'hidden' }}
    >
      {labels.map((l) => (
        <div
          key={l.id}
          data-room-label={l.id}
          ref={(el) => {
            if (el) els.current.set(l.id, el);
            else els.current.delete(l.id);
          }}
          style={l.ghost ? { ...BASE_STYLE, opacity: LABEL_GHOST_OPACITY } : BASE_STYLE}
        >
          {l.text}
        </div>
      ))}
    </Html>
  );
}
