/**
 * DeckFadeDriver: R3F glue that runs the deck crossfade (Phase 40 plan 12, D-09). Renders nothing.
 *
 * Mounted only while a fade runs, after both scenes, so its frame callback runs after theirs: a content swap made
 * earlier in the same frame is faded before it is drawn. Each frame it reads the clock once, asks `tickDeckFade`
 * for the two opacities and writes them through `applyFade`, which multiplies every material's base opacity, so
 * the GM ghost dim survives. No React state is touched per frame; `onDone` runs once, when the fade has run out.
 */
import { useEffect, useRef, type RefObject } from 'react';
import type * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { tickDeckFade, type DeckFade } from './deckCrossfade';
import { applyFade, isHullObject } from './fadeMaterials';

export interface DeckFadeDriverProps {
  fade: DeckFade | null;
  incomingRoot: RefObject<THREE.Object3D | null>;
  outgoingRoot: RefObject<THREE.Object3D | null>;
  /** Told the `startMs` of the fade that ended. */
  onDone: (startMs: number) => void;
}

/** Only one hull is ever drawn: the outgoing deck's shell is hidden, the incoming deck's stays as it is. */
function hideHull(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (isHullObject(object)) object.visible = false;
  });
}

export function DeckFadeDriver({ fade, incomingRoot, outgoingRoot, onDone }: DeckFadeDriverProps) {
  const invalidate = useThree((state) => state.invalidate);
  const latest = useRef({ fade, onDone });
  latest.current = { fade, onDone };
  const finished = useRef<number | null>(null);

  // Wake the demand loop for a new fade.
  useEffect(() => {
    finished.current = null;
    invalidate();
  }, [fade, invalidate]);

  useFrame(() => {
    const current = latest.current.fade;
    if (!current || !current.fade) return;
    const tick = tickDeckFade(current, performance.now());
    const incoming = incomingRoot.current;
    const outgoing = outgoingRoot.current;
    if (!tick.done) {
      if (incoming) applyFade(incoming, tick.in);
      if (outgoing) {
        applyFade(outgoing, tick.out);
        hideHull(outgoing);
      }
      invalidate();
      return;
    }
    if (incoming) applyFade(incoming, 1);
    if (outgoing) applyFade(outgoing, 0);
    const startMs = current.fade.startMs;
    if (finished.current === startMs) return;
    finished.current = startMs;
    latest.current.onDone(startMs);
  });

  return null;
}
