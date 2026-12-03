/**
 * rotationWarnings — the row of the editor rotation warning strip (Phase 38 plan 09, D-02, D-12, D-18).
 *
 * Pure. A deckplan whose decks disagree on rotation, or carry a rotation outside 0, 90, 180 and 270,
 * gets exactly one row holding the same GM lines the console fault screen shows; the rule and the copy
 * are deckRotation's, nothing here re-implements them. Deck ids are authored text: the string returned
 * is data and must reach the DOM only as a React text child, never through a raw-markup API (T-38-29).
 */
import { rotationFaultLines } from '@/components/domain/ship3d/scene/deckRotation';

export interface RotationWarningRow {
  /** Stable and unique within one list, for React keys. */
  key: string;
  /** The GM lines joined with a newline, in file order. */
  text: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The rows for a parsed deckplan document: [] when it is clean or has no decks, else one row. Never throws. */
export function rotationWarningRows(doc: unknown): RotationWarningRow[] {
  if (!isRecord(doc) || !Array.isArray(doc.decks)) return [];
  const lines = rotationFaultLines(doc.decks);
  return lines.length === 0 ? [] : [{ key: 'rotation', text: lines.join('\n') }];
}
