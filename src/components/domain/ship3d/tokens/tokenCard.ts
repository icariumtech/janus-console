/**
 * tokenCard - the content model of the 3D token card and its remove two-tap rule (Phase 40 plan 07, D-07,
 * TOKN-09, T-40-23, T-40-24).
 *
 * The card lists the name, the uppercase type, one line per active status (or NO STATUS) and, for a viewer
 * who can edit, the four status rows and a remove row. A viewer who cannot edit gets `rows: null` and
 * `remove: null`, so a player card carries no control at all (D-16). Status labels and order come from
 * `TOKEN_STATUS_OPTIONS`, the one list the 2D popup also uses; row colours come from `GLYPH_SPECS`, so the
 * row matches the glyph on the token. `hidden` adds no line (the GM sees a hidden token dimmed in the scene).
 *
 * Pure: no React, no 3D library, no clock. Time is a parameter.
 */
import type { TokenData, TokenStatus } from '@/types/encounterMap';
import { TOKEN_COLORS, TOKEN_STATUS_OPTIONS } from '@/components/domain/encounter/tokenConstants';
import { GLYPH_SPECS } from './tokenGlyphs';

/** The second tap on REMOVE TOKEN must come within this many ms of the first, or the row reverts. */
export const REMOVE_CONFIRM_MS = 3000;

export const NO_STATUS_LINE = 'NO STATUS';
export const REMOVE_LABEL = 'REMOVE TOKEN';
export const CONFIRM_REMOVE_LABEL = 'CONFIRM REMOVE';

export interface CardRow {
  status: TokenStatus;
  label: string;
  active: boolean;
  /** The status colour, the same as its glyph on the token. */
  colour: string;
}

export interface CardRemove {
  label: typeof REMOVE_LABEL | typeof CONFIRM_REMOVE_LABEL;
  confirm: boolean;
}

export interface CardModel {
  id: string;
  name: string;
  typeLabel: string;
  borderColour: string;
  statusLines: string[];
  rows: CardRow[] | null;
  remove: CardRemove | null;
}

export interface CardModelInput {
  id: string;
  token: TokenData;
  /** True only for a viewer who may edit (GM). False gives a read-only card. */
  canEdit: boolean;
  /** When the remove row was armed (ms), or null when it is not armed. */
  removeArmedAtMs: number | null;
  nowMs: number;
}

const FALLBACK_BORDER = TOKEN_COLORS.object;

/** True while a remove armed at `armedAtMs` is still inside its confirm window at `nowMs`. */
function confirmWindowOpen(armedAtMs: number | null, nowMs: number): boolean {
  return armedAtMs !== null && nowMs - armedAtMs < REMOVE_CONFIRM_MS;
}

/** Status list read defensively: a missing or non-array `status` counts as no status. */
function activeStatuses(token: TokenData): Set<string> {
  const raw: unknown = token?.status;
  return new Set(Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string') : []);
}

export function buildCardModel({ id, token, canEdit, removeArmedAtMs, nowMs }: CardModelInput): CardModel {
  const typeLabel = typeof token?.type === 'string' ? token.type.toUpperCase() : '';
  const rawName = typeof token?.name === 'string' ? token.name.trim() : '';
  const active = activeStatuses(token);

  const statusLines = TOKEN_STATUS_OPTIONS.filter((o) => active.has(o.status)).map((o) => o.label);

  const colourOf = (status: TokenStatus): string =>
    GLYPH_SPECS.find((g) => g.status === status)?.colour ?? FALLBACK_BORDER;

  const rows: CardRow[] | null = canEdit
    ? TOKEN_STATUS_OPTIONS.map((o) => ({
        status: o.status,
        label: o.label,
        active: active.has(o.status),
        colour: colourOf(o.status),
      }))
    : null;

  const confirm = confirmWindowOpen(removeArmedAtMs, nowMs);
  const remove: CardRemove | null = canEdit
    ? { label: confirm ? CONFIRM_REMOVE_LABEL : REMOVE_LABEL, confirm }
    : null;

  return {
    id,
    // An empty name falls back to the type as the heading.
    name: rawName || typeLabel,
    typeLabel,
    borderColour: TOKEN_COLORS[token?.type] ?? FALLBACK_BORDER,
    statusLines: statusLines.length > 0 ? statusLines : [NO_STATUS_LINE],
    rows,
    remove,
  };
}

export interface RemovePress {
  action: 'arm' | 'remove';
  armedAtMs: number | null;
}

/**
 * One press on the remove row. The first press arms; a second inside REMOVE_CONFIRM_MS removes; a press
 * after the window arms again (T-40-24, UI-SPEC Open Item 5).
 */
export function pressRemove(armedAtMs: number | null, nowMs: number): RemovePress {
  if (confirmWindowOpen(armedAtMs, nowMs)) return { action: 'remove', armedAtMs: null };
  return { action: 'arm', armedAtMs: nowMs };
}
