/**
 * useDisplayedDeckContent — keeps the PREVIOUS deck's map and tokens on screen
 * until the transition hook has swapped the displayed deck.
 *
 * Why: a top-down deck switch fades the wrapper out, swaps the deck at opacity 0
 * and fades back in (D-12). Props already describe the NEW deck from the first
 * commit, so without this the map content would change while still visible and
 * the fade would hide nothing. While the displayed deck id lags the requested
 * one, the last content captured for the displayed deck is returned instead.
 * In iso the displayed deck changes in the same commit as the request, so it
 * never lags there.
 *
 * The captured content is only written when NOT lagging, so a stale snapshot is
 * never overwritten by the incoming deck's props.
 */
import { useLayoutEffect, useRef } from 'react';

interface Args<M, T> {
  mapData: M;
  tokens: T;
  requestedDeckId: string | undefined;
  displayedDeckId: string | undefined;
  /** A location change always cuts, so content never lags across locations. */
  locationKey: string | undefined;
}

interface Captured<M, T> {
  deckId: string | undefined;
  locationKey: string | undefined;
  mapData: M;
  tokens: T;
}

export function useDisplayedDeckContent<M, T>({
  mapData,
  tokens,
  requestedDeckId,
  displayedDeckId,
  locationKey,
}: Args<M, T>): { mapData: M; tokens: T } {
  const lastRef = useRef<Captured<M, T>>({
    deckId: requestedDeckId,
    locationKey,
    mapData,
    tokens,
  });

  const last = lastRef.current;
  const lagging =
    requestedDeckId !== undefined &&
    displayedDeckId !== undefined &&
    requestedDeckId !== displayedDeckId &&
    last.deckId === displayedDeckId &&
    last.locationKey === locationKey;

  // No dependency list: capture the latest non-lagging content after every commit.
  useLayoutEffect(() => {
    if (!lagging) {
      lastRef.current = { deckId: requestedDeckId, locationKey, mapData, tokens };
    }
  });

  return lagging ? { mapData: last.mapData, tokens: last.tokens } : { mapData, tokens };
}
