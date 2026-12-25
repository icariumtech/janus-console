/**
 * deckRotation: the TypeScript mirror of core/deck_rotation.py (Phase 38 plan 05).
 *
 * The whole ship rotates as one (D-01), so every deck of a deckplan carries the same `rotation`, and that
 * value is exactly 0, 90, 180 or 270 (D-12). An omitted or null rotation reads 0 and takes part in the
 * comparison. `rotationFaultKind` reports at most one fault: `invalid` (a rotation outside the four values,
 * including 45, -90, 360, 90.5, a string, a boolean, NaN and infinity; an integral float such as 90.0 equals
 * 90) wins over `mixed` (all valid but not all equal).
 *
 * Pure module: no React, no DOM, never mutates its input and never throws on malformed authored data. The
 * golden file core/tests/fixtures/deck_rotation_vectors.json pins both the kind and the GM detail lines for
 * this module and for the Python one.
 */

export const VALID_ROTATIONS: readonly number[] = [0, 90, 180, 270];

/** What the GM sees on a deck of the deckplan the viewer does not hold, never mentioning a door (D-13, D-18). */
export const ANOTHER_DECK_ROTATION_LINE =
  "Another deck of this deckplan has a rotation error. Open the deckplan editor to see every deck's rotations.";

const MIXED_HEADING = 'Mixed deck rotation: every deck must share one rotation.';
const MIXED_CLOSING = 'Set the same rotation on every deck in deckplan.yaml.';
const INVALID_HEADING = 'Invalid deck rotation: use 0, 90, 180 or 270.';
const INVALID_CLOSING = 'Set a rotation of 0, 90, 180 or 270 on every deck in deckplan.yaml.';

export type RotationFaultKind = 'mixed' | 'invalid';

/**
 * The deck rotation as one of VALID_ROTATIONS, or null when `value` is not a valid rotation.
 * An absent or null value reads 0. A boolean is rejected on purpose, so `false` never passes as 0.
 */
export function normalizedRotation(value: unknown): number | null {
  if (value === undefined || value === null) return 0;
  if (typeof value !== 'number') return null;
  // `+ 0` turns -0 into 0; NaN and both infinities are not in the list.
  const plain = value + 0;
  return VALID_ROTATIONS.includes(plain) ? plain : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The mapping entries of a decks list; [] when `decks` is not an array. */
function decksOnly(decks: unknown): Record<string, unknown>[] {
  return Array.isArray(decks) ? decks.filter(isRecord) : [];
}

/** null for a clean deckplan, else 'invalid' or 'mixed'. A single valid deck is never mixed. */
export function rotationFaultKind(decks: unknown): RotationFaultKind | null {
  const rotations = decksOnly(decks).map((deck) => normalizedRotation(deck.rotation));
  if (rotations.some((rotation) => rotation === null)) return 'invalid';
  return new Set(rotations).size > 1 ? 'mixed' : null;
}

/** A raw rotation as the vector file writes it: strings verbatim, anything else as compact JSON. */
function rawText(value: unknown): string {
  if (value === undefined || value === null) return '0';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * The GM detail lines for a faulty deckplan, in file order, one per deck with no truncation: the heading
 * for the fault kind, `<deck_id>: rotation <N>` per deck (N is the raw value, 0 when absent; an id that is
 * not a string lists as empty), then the closing line. [] when there is no fault.
 */
export function rotationFaultLines(decks: unknown): string[] {
  const kind = rotationFaultKind(decks);
  if (kind === null) return [];
  const rows = decksOnly(decks).map((deck) => {
    const id = typeof deck.id === 'string' ? deck.id : '';
    return `${id}: rotation ${rawText(deck.rotation)}`;
  });
  return kind === 'invalid'
    ? [INVALID_HEADING, ...rows, INVALID_CLOSING]
    : [MIXED_HEADING, ...rows, MIXED_CLOSING];
}
