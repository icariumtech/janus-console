/**
 * ShaftStubLayer: the shaft stubs of the active deck in the 3D encounter view (Phase 40 plan 11; VIEW-06, D-11,
 * D-12, D-17, D-10). R3F glue only: `deriveShaftStubs` (plan 04) decides which stubs exist for this viewer under
 * the fog rules, `buildShaftStubContent` draws them in at most three draw calls, and this component mounts that
 * group and writes one DOM label per stub.
 *
 * Labels follow the room label layer (one drei Html, one div per label, positioned each frame by writing style
 * directly so there is no React state per frame): 12 px uppercase #7ab8b8, pointer-events none, 4 px above the
 * 16 px marker. Every frame the labels are projected and run through `placeLabels` (greedy, y ascending), so an
 * overlapping label is hidden (UI-SPEC, Phase 39 rule). A GM stub in a hidden room keeps its 0.22 dim.
 *
 * Nothing here is pickable: picking is analytic in the scene picker, against the anchors the hub supplies.
 * The stub text is a React text child, so markup in a deck name stays inert.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { RoomVisibilityState } from '@/types/encounterMap';
import { LABEL_LINE_HEIGHT, estimateLabelSize, placeLabels, type LabelInput } from '../camera/labelOverlap';
import { projectToScreen } from '../ui/ScenePicker';
import type { Centre } from './contract';
import { shaftLabelAnchors, type ShaftLabelAnchor } from './shaftAnchors';
import type { ShaftSourceInput } from './shaftInput';
import { buildShaftStubContent, SHAFT_STUB_COLOUR, STUB_MARKER_CSS_PX, type ShaftStubContent } from './shaftStubContent';
import { deriveShaftStubs, type ShaftStub } from './shaftStubs';

export interface ShaftStubLayerProps {
  input: ShaftSourceInput;
  viewer: 'player' | 'gm';
  roomVisibility: RoomVisibilityState;
  centre: Centre;
  floorY: number;
  /** The ship root whose local space the label anchors live in. */
  root: RefObject<THREE.Object3D | null>;
}

/** Gap between the marker's top edge and the label's bottom edge, in CSS px (UI-SPEC Shafts: Label). */
export const STUB_LABEL_GAP_PX = 4;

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
  color: SHAFT_STUB_COLOUR,
  whiteSpace: 'pre',
  textAlign: 'center',
  pointerEvents: 'none',
  userSelect: 'none',
};

/** Distance from the column-top point to the label's bottom edge: half the marker plus the gap. */
const LABEL_RISE_PX = STUB_MARKER_CSS_PX / 2 + STUB_LABEL_GAP_PX;

const scratch = new THREE.Vector3();

interface LabelsProps {
  root: RefObject<THREE.Object3D | null>;
  labels: readonly ShaftLabelAnchor[];
}

/** One drei Html with a div per stub, positioned and overlap-hidden every frame. */
function ShaftStubLabels({ root, labels }: LabelsProps) {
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
      const box = estimateLabelSize(l.text);
      // The overlap box is centred above the marker, where the label is drawn.
      const centre = { x: s.x, y: s.y - LABEL_RISE_PX - box.height / 2 };
      screens.set(l.id, s);
      inputs.push({ id: l.id, x: centre.x, y: centre.y, ...box });
    }
    const { visible } = placeLabels(inputs);
    for (const l of labels) {
      const el = els.current.get(l.id);
      if (!el) continue;
      const s = screens.get(l.id);
      if (s && visible.has(l.id)) {
        el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - LABEL_RISE_PX).toFixed(1)}px) translate(-50%, -100%)`;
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
      onOcclude={() => {}}
      zIndexRange={[5, 0]}
      pointerEvents="none"
      style={{ pointerEvents: 'none', overflow: 'hidden' }}
    >
      {labels.map((l) => (
        <div
          key={l.id}
          data-shaft-label={l.id}
          title={l.title}
          ref={(el) => {
            if (el) els.current.set(l.id, el);
            else els.current.delete(l.id);
          }}
          style={l.dim < 1 ? { ...BASE_STYLE, opacity: l.dim } : BASE_STYLE}
        >
          {l.text}
        </div>
      ))}
    </Html>
  );
}

export function ShaftStubLayer({ input, viewer, roomVisibility, centre, floorY, root }: ShaftStubLayerProps) {
  const invalidate = useThree((s) => s.invalidate);
  const dpr = useThree((s) => s.viewport.dpr);

  const stubs = useMemo<ShaftStub[]>(
    () => deriveShaftStubs({ ...input, viewer, roomVisibility }),
    [input, viewer, roomVisibility],
  );
  const labels = useMemo(() => shaftLabelAnchors(stubs, centre, floorY), [stubs, centre, floorY]);

  // Built in an effect, not a memo, so the disposal in the cleanup is safe under double-invoked effects.
  const [content, setContent] = useState<ShaftStubContent | null>(null);
  useEffect(() => {
    if (stubs.length === 0) {
      setContent(null);
      return;
    }
    const built = buildShaftStubContent({ stubs, centre, floorY, dpr });
    setContent(built);
    invalidate();
    return () => built.dispose();
    // The centre is keyed on its numbers so a parent that makes a new object each render does not rebuild; the
    // device pixel ratio is applied below through setDpr, so a ratio change never rebuilds either.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stubs, centre.cx, centre.cy, floorY, invalidate]);

  useEffect(() => {
    content?.setDpr(dpr);
    invalidate();
  }, [content, dpr, invalidate]);

  if (!content) return null;
  return (
    <>
      <primitive object={content.group} />
      <ShaftStubLabels root={root} labels={labels} />
    </>
  );
}
