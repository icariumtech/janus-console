/**
 * labelOverlap - greedy room-label placement for the 3D encounter view
 * (Phase 39 plan 06, UI-SPEC "Room labels" overlap rule).
 *
 * Pure: inputs are CSS px label boxes in canvas space. Labels are walked in
 * screen-space y-ascending order (ties by id) and a label is kept only when its
 * axis-aligned box does not strictly overlap an already kept box. The order is
 * a deliberate reading of the UI-SPEC rule for DOM labels that must stay stable
 * under camera rotation (it depends only on projected positions, never on input
 * order); plan 13 records this in PARITY.
 */

/** Cascadia Code advance at 12 px is about 0.6 em. */
export const LABEL_ADVANCE_PX = 7.2;
/** UI-SPEC label letter spacing. */
export const LABEL_LETTER_SPACING_PX = 1;
/** UI-SPEC label font size (12 px) and line height multiplier. */
export const LABEL_FONT_PX = 12;
export const LABEL_LINE_HEIGHT = 1.2;
/** Total horizontal / vertical padding added to the text box. */
export const LABEL_PAD_X_PX = 8;
export const LABEL_PAD_Y_PX = 4;

export interface LabelInput {
  id: string;
  /** Screen CSS px of the label box centre. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LabelPlacement {
  /** Ids of labels that stay visible. */
  visible: Set<string>;
  /** Visible ids in the order they were placed (y ascending, then id). */
  order: string[];
}

/** Estimated CSS px size of an uppercase 12 px label with 1 px letter spacing. */
export function estimateLabelSize(text: string): { width: number; height: number } {
  return {
    width: text.length * (LABEL_ADVANCE_PX + LABEL_LETTER_SPACING_PX) + LABEL_PAD_X_PX,
    height: LABEL_FONT_PX * LABEL_LINE_HEIGHT + LABEL_PAD_Y_PX,
  };
}

const isUsable = (l: LabelInput): boolean =>
  Number.isFinite(l.x) &&
  Number.isFinite(l.y) &&
  Number.isFinite(l.width) &&
  Number.isFinite(l.height);

/** Strict axis-aligned overlap: boxes that only touch along an edge do not overlap. */
function overlaps(a: LabelInput, b: LabelInput): boolean {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2
  );
}

/**
 * Greedy y-ascending placement. Labels with a non-finite anchor or size are
 * hidden. The input list is never mutated.
 */
export function placeLabels(labels: readonly LabelInput[]): LabelPlacement {
  const sorted = labels
    .filter(isUsable)
    .slice()
    .sort((a, b) => a.y - b.y || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const kept: LabelInput[] = [];
  for (const label of sorted) {
    if (!kept.some((k) => overlaps(k, label))) kept.push(label);
  }
  return { visible: new Set(kept.map((l) => l.id)), order: kept.map((l) => l.id) };
}
