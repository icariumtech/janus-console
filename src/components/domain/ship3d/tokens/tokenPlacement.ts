/**
 * tokenPlacement - armed placement state, hint copy and the GM empty-state line (Phase 40 plan 03, D-04).
 *
 * Placement arms from a palette token by tap (never an HTML5 drag onto the canvas). A tap inside a free
 * room cell places it and disarms after one token; a tap outside every room or on an occupied cell leaves
 * it armed; CANCEL PLACE, Escape or tapping the same palette token again disarms. The placement decision
 * itself is `resolveDrop` from tokenDrop with `viewer: 'gm'` and no `movingId`; it is not repeated here.
 *
 * Pure: no React, no 3D library, no clock.
 */
import type { Viewer } from './tokenVisibility';
import type { ArmedToken } from './tokenSurface';

export type { ArmedToken } from './tokenSurface';

/** UI-SPEC Copywriting Contract: the GM empty-state line, bottom-centre. */
export const EMPTY_DECK_LINE = 'NO TOKENS ON THIS DECK. ADD ONE FROM THE TOKEN PALETTE';

/** Longest palette name shown in the hint before it is cut with an ellipsis. */
const HINT_NAME_MAX = 24;

/** The armed hint line, `TAP A ROOM TO PLACE {NAME}`; empty when nothing is armed. */
export function placementHint(armed: Pick<ArmedToken, 'name'> | null | undefined): string {
  if (!armed) return '';
  const name = typeof armed.name === 'string' ? armed.name : '';
  const shown = name.length > HINT_NAME_MAX ? `${name.slice(0, HINT_NAME_MAX)}…` : name;
  return `TAP A ROOM TO PLACE ${shown}`.toUpperCase();
}

export type PlacementEvent = 'placed' | 'refused' | 'cancel' | 'toggle';

const sameTemplate = (a: ArmedToken, b: ArmedToken) =>
  a.type === b.type && a.name === b.name && a.imageUrl === b.imageUrl;

/**
 * The armed token after an event. `placed` disarms (one token per arming); `refused` keeps the same armed
 * token; `cancel` disarms; `toggle` (a palette tap) disarms on the same template and arms a different one.
 */
export function nextArmed(
  armed: ArmedToken | null,
  event: PlacementEvent,
  template?: ArmedToken | null,
): ArmedToken | null {
  switch (event) {
    case 'placed':
    case 'cancel':
      return null;
    case 'refused':
      return armed;
    case 'toggle':
      if (!template) return armed;
      return armed && sameTemplate(armed, template) ? null : template;
  }
}

/** The GM empty-state line shows only for the GM, with zero tokens on the active deck and nothing armed. */
export function showEmptyDeckLine(input: {
  viewer: Viewer;
  tokenCount: number;
  armed: ArmedToken | null | undefined;
}): boolean {
  return input.viewer === 'gm' && input.tokenCount === 0 && !input.armed;
}
