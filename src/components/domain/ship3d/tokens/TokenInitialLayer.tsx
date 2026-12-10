/**
 * TokenInitialLayer - the initial letter on an imageless token disc (Phase 40 plan 10; TOKN-08, D-06, T-40-33).
 *
 * R3F child following `RoomLabelLayer`: one drei `Html` (fullscreen, pointer-events none) holds one absolutely
 * positioned div per token, created once per entry set. The letters are DOM, never meshes, so they add no draw call
 * (prohibition). Every rendered frame each disc is projected: the label moves to the disc centre and is shown only
 * when `discScreenDiameterPx` says the disc is at least 24 CSS px across (`shouldShowInitial`); below that the type
 * colour alone identifies the token. Position, `display` and `opacity` are written straight to the elements, so there
 * is never React state or a re-render per frame. The canvas runs frameloop "demand": `useFrame` fires on rendered
 * frames, plan 09's camera invalidation covers a camera move, and a change of the entry set invalidates once.
 *
 * Style (UI-SPEC Typography, Label bold): 12 px bold Cascadia Code, #d0d0d0, centred. The letter is one character
 * from `tokenInitial` (the first letter of the trimmed name) and a React text child, so markup in a name stays inert
 * text (T-40-33). A token with no usable initial (an empty name) gets no label. The opacity follows the disc's alpha
 * (a fade out, or the GM dim of a concealed token) and a fully faded disc hides its letter.
 *
 * Html is anchored at the canvas centre (calculatePosition) and never occludes or hides itself (onOcclude), so
 * `fullscreen` covers the canvas exactly whatever the camera does.
 */
import { useEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { ROOM_T, type Centre } from '../scene/contract';
import { projectToScreen } from '../ui/ScenePicker';
import { DISC_LIFT, DISC_RADIUS, hasCell } from './tokenContent';
import { cellCentreWorld } from './tokenDrop';
import { shouldShowInitial, tokenInitial } from './tokenGlyphs';
import { discScreenDiameterPx } from './tokenScreenSize';
import type { TokenEntry } from './tokenVisibility';

export const INITIAL_COLOUR = '#d0d0d0';
/** A disc this faded shows no letter. */
const MIN_ALPHA = 0.02;

export interface TokenInitialLayerProps {
  /** The ship root whose local space the disc centres live in. */
  root: RefObject<THREE.Object3D | null>;
  /** The tokens drawn WITHOUT an image: the type-colour discs only. */
  entries: readonly TokenEntry[];
  centre: Centre;
  floorY: number;
  /** The alpha each disc is drawn at now, by id (fade and GM dim); a missing id counts as 1. */
  alphasRef?: RefObject<ReadonlyMap<string, number>>;
}

const BASE_STYLE: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  display: 'none',
  fontFamily: "'Cascadia Code', monospace",
  fontSize: '12px',
  fontWeight: 700,
  lineHeight: 1,
  color: INITIAL_COLOUR,
  textAlign: 'center',
  pointerEvents: 'none',
  userSelect: 'none',
};

interface Letter {
  id: string;
  text: string;
  position: [number, number, number];
}

const world = new THREE.Vector3();
const noop = () => {};

export function TokenInitialLayer({ root, entries, centre, floorY, alphasRef }: TokenInitialLayerProps) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const els = useRef(new Map<string, HTMLDivElement>());

  // The centre is keyed on its numbers so a parent that makes a new object each render does not rebuild.
  const { cx, cy } = centre;
  const letters = useMemo<Letter[]>(() => {
    const y = floorY + ROOM_T + DISC_LIFT;
    const out: Letter[] = [];
    for (const entry of entries) {
      if (!hasCell(entry)) continue;
      const text = tokenInitial(entry.token.name);
      if (text === '') continue;
      const at = cellCentreWorld({ x: entry.token.x, y: entry.token.y }, { cx, cy } as Centre);
      out.push({ id: entry.id, text, position: [at.x, y, at.z] });
    }
    return out;
  }, [entries, cx, cy, floorY]);

  useEffect(() => {
    invalidate();
  }, [letters, size, invalidate]);

  useFrame(() => {
    camera.updateMatrixWorld();
    root.current?.updateWorldMatrix(true, false);
    const alphas = alphasRef?.current;
    for (const letter of letters) {
      const el = els.current.get(letter.id);
      if (!el) continue;
      world.set(...letter.position);
      root.current?.localToWorld(world);
      const alpha = alphas?.get(letter.id) ?? 1;
      const diameter = discScreenDiameterPx(world, DISC_RADIUS, camera, size);
      const at = diameter === null || alpha < MIN_ALPHA ? null : projectToScreen(world, camera, size);
      if (at && diameter !== null && shouldShowInitial(diameter)) {
        el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`;
        el.style.opacity = String(alpha);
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
      {letters.map((letter) => (
        <div
          key={letter.id}
          data-token-initial={letter.id}
          ref={(el) => {
            if (el) els.current.set(letter.id, el);
            else els.current.delete(letter.id);
          }}
          style={BASE_STYLE}
        >
          {letter.text}
        </div>
      ))}
    </Html>
  );
}
