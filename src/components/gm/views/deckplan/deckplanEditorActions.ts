/**
 * deckplanEditorActions - pure plans that turn a cell or a position into TextEdits (Phase 42 plan 05).
 * Signature-only stub for the RED step; the GREEN step replaces the bodies.
 */
import type { TextEdit } from './deckplanYamlEdits';

/** An integer grid cell. */
export interface PlanCell {
  x: number;
  y: number;
}

export function planPoiMove(_text: string, _deckId: string, _poiId: string, _cell: PlanCell): TextEdit[] | null {
  return null;
}

export function planPoiAdd(_text: string, _deckId: string, _cell: PlanCell, _poiId: string): TextEdit | null {
  return null;
}
