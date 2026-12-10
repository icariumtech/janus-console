/**
 * useDeckFade: the previous-deck snapshot and the two-deck fade state (Phase 40 plan 12, D-09, D-10, D-13).
 *
 * The wire carries only the current deck's tokens and props (RESEARCH Pitfall 6), so the outgoing deck cannot be
 * rebuilt from it. Instead the hook keeps the last committed snapshot of the deck being drawn (the viewer's own
 * previous render, already fogged for a player) and hands it back as `outgoing` when the deck id changes. It is
 * dropped when the fade ends, so at most two decks exist (D-10).
 *
 * - No fade on first paint, reload or reconnect: the first render only records the snapshot (Pitfall 8, D-13).
 * - The state change runs in a layout effect, so the re-render with the outgoing deck lands before any frame can
 *   draw the new deck at full opacity.
 * - A switch during a fade makes the deck that was fading in the outgoing one and drops the one fading out
 *   (`switchDeck`); a switch to another location, or under reduced motion, is a cut.
 *
 * The clock read lives here (`performance.now`, the same clock the driver ticks with); the state machine is pure.
 */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { DoorStatusState, GridRoom, RoomVisibilityState, TokenState } from '@/types/encounterMap';
import { initialDeckFade, switchDeck, type DeckFade } from './deckCrossfade';
import type { SceneModel } from './buildSceneModel';
import type { EncounterOverlayInput } from './overlayInput';

/** Everything the canvas draws for one deck: enough to keep drawing it while the wire has moved on. */
export interface DeckSnapshot {
  deckId: string;
  /** The location slug; a change of location is a cut, never a crossfade of one ship into another. */
  mapIdentity?: string;
  model: SceneModel;
  rooms: GridRoom[];
  overlay: EncounterOverlayInput | null;
  tokens: TokenState | undefined;
  ventsVisible: boolean;
  roomVisibility: RoomVisibilityState;
  doorStatus: DoorStatusState;
}

export interface UseDeckFadeOptions {
  deckId: string;
  snapshot: DeckSnapshot;
  reducedMotion: boolean;
}

export interface DeckFadeResult {
  /** The snapshot of the deck fading out, or null when one deck is on screen. */
  outgoing: DeckSnapshot | null;
  /** The running fade (two decks), or null. */
  fade: DeckFade | null;
  /** The fade finished. Pass the `startMs` of the fade it belongs to, so a late notice never ends a newer fade. */
  onDone(startMs?: number): void;
}

interface FadeState {
  deck: DeckFade;
  outgoing: DeckSnapshot | null;
}

export function useDeckFade({ deckId, snapshot, reducedMotion }: UseDeckFadeOptions): DeckFadeResult {
  const [state, setState] = useState<FadeState>(() => ({ deck: initialDeckFade(deckId), outgoing: null }));
  // The last committed snapshot: what the deck on screen looked like before this render.
  const committed = useRef<DeckSnapshot>(snapshot);

  useLayoutEffect(() => {
    const previous = committed.current;
    committed.current = snapshot;
    const sameLocation = previous.mapIdentity === snapshot.mapIdentity;
    if (previous.deckId === deckId) return;
    setState((current) => {
      const next = sameLocation ? switchDeck(current.deck, deckId, performance.now(), reducedMotion) : initialDeckFade(deckId);
      if (next === current.deck) return current;
      return { deck: next, outgoing: next.outgoing === null ? null : previous };
    });
  });

  const onDone = useCallback((startMs?: number) => {
    setState((current) => {
      if (current.outgoing === null) return current;
      if (startMs !== undefined && current.deck.fade?.startMs !== startMs) return current;
      return { deck: initialDeckFade(current.deck.current), outgoing: null };
    });
  }, []);

  return { outgoing: state.outgoing, fade: state.deck.fade ? state.deck : null, onDone };
}
