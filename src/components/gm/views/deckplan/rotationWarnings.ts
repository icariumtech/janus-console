/**
 * rotationWarnings — the row of the editor rotation warning strip (Phase 38 plan 09, D-02, D-12, D-18).
 */

export interface RotationWarningRow {
  key: string;
  text: string;
}

export function rotationWarningRows(_doc: unknown): RotationWarningRow[] {
  return [];
}
