/**
 * deckplanFault: the one place the GM detail lines of a refused deckplan are composed (Phase 38 plan 05,
 * D-13, D-17). The 2D map wrapper (EncounterMapRenderer) and the 3D surface (Ship3DView) both call
 * `deckplanFaultDetails`, so a door fault reads the same words on both and a rotation fault never borrows
 * the door text. Pure module: no React.
 *
 * Quick 261204-cq4 adds a third independent part: the wire-spelled non-finite number lines
 * (`wireNonFiniteLines`), shown after the rotation part.
 */
import { ANOTHER_DECK_ROTATION_LINE } from '../ship3d/scene/deckRotation';

/** The GM line when `door_structure_fault` is set but the displayed deck's own doors are fine (D-10). */
export const ANOTHER_DECK_FAULT_LINE =
  'Another deck of this deckplan has a door error. Open the deckplan editor to see every deck\'s errors.';

export interface DeckplanFaultInput {
  /** The displayed deck's own door errors, one message each. */
  doorMessages?: readonly string[];
  /** `door_structure_fault`: some deck of the deckplan has a door fault. */
  doorFlag?: boolean;
  /** The GM rotation lines computed from the decks the viewer holds (`rotationFaultLines`). */
  rotationLines?: readonly string[];
  /** `rotation_structure_fault`: some deck of the deckplan has a rotation fault. */
  rotationFlag?: boolean;
  /** The GM non-finite lines from the decks the viewer holds (`wireNonFiniteLines`). */
  nonFiniteLines?: readonly string[];
}

/**
 * The detail lines for the GM: the door part first (the messages, else the fixed neighbour-deck door line
 * when only the flag is set), then the rotation part (the lines, else the fixed neighbour-deck rotation
 * line when only the flag is set), then the non-finite number lines. [] when there is nothing to say.
 */
export function deckplanFaultDetails({
  doorMessages,
  doorFlag,
  rotationLines,
  rotationFlag,
  nonFiniteLines,
}: DeckplanFaultInput): string[] {
  const details: string[] = [];
  if (doorMessages && doorMessages.length > 0) details.push(...doorMessages);
  else if (doorFlag === true) details.push(ANOTHER_DECK_FAULT_LINE);
  if (rotationLines && rotationLines.length > 0) details.push(...rotationLines);
  else if (rotationFlag === true) details.push(ANOTHER_DECK_ROTATION_LINE);
  if (nonFiniteLines && nonFiniteLines.length > 0) details.push(...nonFiniteLines);
  return details;
}
