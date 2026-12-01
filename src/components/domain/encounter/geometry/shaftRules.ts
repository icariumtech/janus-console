/**
 * shaftRules — the client copy of the shaft rule set (Phase 36, D-01 to D-04, D-15 and D-23).
 *
 * No React, no GSAP, no DOM. The Python module `core/encounter_shafts.py` (`validate_shafts`,
 * with the size normalisers of plan 36-14 and the `shafts:` block validation of plan 36-19)
 * is CANONICAL, exactly as the client rule `roomVisibility[id] !== false` mirrors the server
 * rule in Phase 35. This file follows it step by step, and the shared golden files
 * `core/tests/fixtures/shaft_vectors.json` and `shaft_size_vectors.json` hold both to the same
 * verdicts (the TypeScript suite reads them through Node fs).
 *
 * A shaft is an optional author-chosen id (`shaft: main_ladder`) on a ladder or elevator POI
 * (D-01, D-02). Stops of one id are grouped across the decks of one location, ordered by deck
 * level (a level with no stop is passed through, D-04) and must line up within
 * `SHAFT_ALIGN_TOLERANCE_CELLS` grid cells, pairwise and Euclidean (D-03). Nine issue codes
 * explain why a shaft is not drawn or a shaft id is ignored (D-15). The function is fog-free:
 * callers decide which decks and stops to pass.
 *
 * The optional authored `shafts:` block gives every drawable shaft a `size` (the usable entry for
 * its id, else 1 by 1) and adds two issue codes: `invalid-shaft-size` and `shaft-entry-without-stops`
 * (D-23). With no block those two are never emitted and `size` is the only addition.
 *
 * Input decks are `{id, level, poi}` with `poi` ALREADY flattened (room-level entries merged
 * and given their room-centre position), which is what `normalizeClientPoi` produces. A
 * position that is absent here is therefore unresolved: only a room-level POI gets the centre
 * fallback, and that happens before this module.
 *
 * Robustness (T-36-12): never throws, never mutates its input. Only finite non-boolean numbers
 * count as coordinates, and non-array poi lists and non-object entries are ignored.
 */

import type { ShaftSize } from '../../../../types/encounterMap';

export type ShaftKind = 'ladder' | 'elevator';

export type ShaftIssueCode =
  | 'misaligned'
  | 'icon-not-ladder-or-elevator'
  | 'mixed-kinds'
  | 'single-stop'
  | 'duplicate-stop-on-deck'
  | 'invalid-shaft-id'
  | 'unresolved-position'
  | 'invalid-shaft-size'
  | 'shaft-entry-without-stops';

export interface ShaftIssue {
  code: ShaftIssueCode;
  /** The shaft id, or null for `invalid-shaft-id` and for a `shafts:` block or key that is not usable. */
  shaft: string | null;
  /** Deck ids the issue concerns, in the order the Python rule set reports them. */
  decks: string[];
  /** Only on `icon-not-ladder-or-elevator`: the authored icon, or '' when it is not a string. */
  icon?: string;
}

/** One stop of a drawable shaft: a ladder or elevator POI with a usable position. */
export interface ShaftStop {
  shaft: string;
  deck: string;
  level: number;
  icon: string;
  kind: ShaftKind;
  x: number;
  y: number;
  room: string | null;
}

/** The POI fields the rules read. Authored data, so every field is `unknown`. */
export interface ShaftPoiInput {
  shaft?: unknown;
  icon?: unknown;
  position?: unknown;
  room?: unknown;
}

/** A deck as the rules see it: id, level and the flattened POI list. */
export interface ShaftRulesDeck {
  id: string;
  level?: number;
  poi?: unknown;
}

export interface ValidShaft {
  kind: ShaftKind;
  /** Ordered by deck level, ties in input order. */
  stops: ShaftStop[];
  /** Footprint in grid cells (D-23): the usable `shafts:` entry for this id, else a new 1 by 1. */
  size: ShaftSize;
}

export interface ShaftReport {
  issues: ShaftIssue[];
  /** Drawable shafts only, keyed by shaft id. */
  shafts: Record<string, ValidShaft>;
}

/** Exact icon names that make a POI a shaft stop (D-02). Membership is exact: no prefix match. */
export const LADDER_ICONS: readonly string[] = ['ladder', 'ladder top', 'ladder bottom'];
export const ELEVATOR_ICONS: readonly string[] = ['elevator', 'elevator to top', 'elevator to bottom'];

/**
 * D-03: every pair of positioned stops of one shaft must be within this many grid cells
 * (Euclidean, inclusive). The one constant tuned in UAT; the server uses the same value.
 */
export const SHAFT_ALIGN_TOLERANCE_CELLS = 1;

/**
 * D-23: each side of a shaft footprint is above 0 and at most this many grid cells (the server uses
 * the same cap), so a hostile or typo'd size cannot produce an enormous polygon (T-36-29).
 */
export const SHAFT_SIZE_MAX_CELLS = 20;

/** The footprint of a shaft with no usable size: one grid cell. */
export const DEFAULT_SHAFT_SIZE: Readonly<ShaftSize> = Object.freeze({ w: 1, h: 1 });

/** D-15: the nine issue codes in canonical order. The last three extend D-15; the last two (D-23) judge the `shafts:` block. */
export const ISSUE_ORDER: readonly ShaftIssueCode[] = [
  'misaligned',
  'icon-not-ladder-or-elevator',
  'mixed-kinds',
  'single-stop',
  'duplicate-stop-on-deck',
  'invalid-shaft-id',
  'unresolved-position',
  'invalid-shaft-size',
  'shaft-entry-without-stops',
];

/** 'ladder', 'elevator' or null by exact icon membership; a non-string gives null. */
export function shaftKind(icon: unknown): ShaftKind | null {
  if (typeof icon !== 'string') return null;
  if (LADDER_ICONS.includes(icon)) return 'ladder';
  if (ELEVATOR_ICONS.includes(icon)) return 'elevator';
  return null;
}

/** A side of a footprint: a finite non-boolean number above 0 and within `SHAFT_SIZE_MAX_CELLS`. */
const isSizeSide = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= SHAFT_SIZE_MAX_CELLS;

/**
 * A new `{w, h}` for a usable size, else null (the caller falls back to `DEFAULT_SHAFT_SIZE`). Usable
 * means a plain object whose `w` and `h` both pass `isSizeSide`; extra keys are ignored. Never throws,
 * even for an object whose getters do (T-36-29).
 */
export function normalizeShaftSize(raw: unknown): ShaftSize | null {
  try {
    if (!isRecord(raw)) return null;
    const { w, h } = raw;
    return isSizeSide(w) && isSizeSide(h) ? { w, h } : null;
  } catch {
    return null;
  }
}

/**
 * `{id: {w, h}}` for the usable entries of an authored `shafts:` block, built on a prototype-free object.
 *
 * Only a plain, non-array object is read, and only its OWN enumerable entries. An entry counts when its key
 * is a non-empty string, it is a plain object and its `size` passes `normalizeShaftSize`. Anything else
 * (including a hostile object whose traps or getters throw) gives an empty record; never throws.
 */
export function normalizeShaftSizes(block: unknown): Record<string, ShaftSize> {
  const sizes = Object.create(null) as Record<string, ShaftSize>;
  try {
    if (!isRecord(block)) return sizes;
    for (const id of Object.keys(block)) {
      if (id === '') continue;
      const size = entrySize(block, id);
      if (size !== null) sizes[id] = size;
    }
  } catch {
    // An unreadable block has no usable sizes (T-36-40).
  }
  return sizes;
}

/** The usable size of entry `id` of `block`, else null. A getter that throws makes the entry unusable, never the block. */
function entrySize(block: Record<string, unknown>, id: string): ShaftSize | null {
  try {
    const entry = block[id];
    return isRecord(entry) ? normalizeShaftSize(entry.size) : null;
  } catch {
    return null;
  }
}

/** A stop before the rules ran; x and y are both null when the position is unusable. */
interface RawStop {
  shaft: string;
  deck: string;
  level: number;
  icon: string;
  kind: ShaftKind;
  x: number | null;
  y: number | null;
  room: string | null;
}

function emptyReport(): ShaftReport {
  return { issues: [], shafts: Object.create(null) as Record<string, ValidShaft> };
}

/** A plain object (a Python dict): not null, not an array. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The value when it is a finite number (a boolean, string, NaN and infinity are not), else null. */
function coord(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The deck level when it is a finite number, else 0. */
function levelOf(deck: Record<string, unknown>): number {
  return coord(deck.level) ?? 0;
}

/** `[x, y]` for a usable position (an object with finite numeric x and y), else `[null, null]`. */
function stopPosition(entry: Record<string, unknown>): [number | null, number | null] {
  const position = entry.position;
  if (isRecord(position)) {
    const x = coord(position.x);
    const y = coord(position.y);
    if (x !== null && y !== null) return [x, y];
  }
  return [null, null];
}

/** The distinct deck ids of `stops`, in the order given. */
function distinctDecks(stops: readonly RawStop[]): string[] {
  return [...new Set(stops.map((stop) => stop.deck))];
}

/** True when any two stops are farther apart than the tolerance (inclusive, Euclidean). */
function isMisaligned(stops: readonly RawStop[]): boolean {
  for (let i = 0; i < stops.length; i++) {
    for (let j = i + 1; j < stops.length; j++) {
      const distance = Math.hypot((stops[i].x as number) - (stops[j].x as number), (stops[i].y as number) - (stops[j].y as number));
      if (distance > SHAFT_ALIGN_TOLERANCE_CELLS) return true;
    }
  }
  return false;
}

/** The issues of one shaft; `stops` are already in level order. Empty means drawable. */
function shaftIssues(shaftId: string, stops: readonly RawStop[]): ShaftIssue[] {
  const issues: ShaftIssue[] = [];
  const decks = distinctDecks(stops);
  const positioned = stops.every((stop) => stop.x !== null);
  for (const deckId of distinctDecks(stops.filter((stop) => stop.x === null))) {
    issues.push({ code: 'unresolved-position', shaft: shaftId, decks: [deckId] });
  }
  if (new Set(stops.map((stop) => stop.kind)).size > 1) {
    issues.push({ code: 'mixed-kinds', shaft: shaftId, decks });
  }
  const counts = new Map<string, number>();
  for (const stop of stops) counts.set(stop.deck, (counts.get(stop.deck) ?? 0) + 1);
  for (const deckId of decks) {
    if ((counts.get(deckId) ?? 0) > 1) issues.push({ code: 'duplicate-stop-on-deck', shaft: shaftId, decks: [deckId] });
  }
  if (stops.length === 1) issues.push({ code: 'single-stop', shaft: shaftId, decks });
  if (positioned && isMisaligned(stops)) issues.push({ code: 'misaligned', shaft: shaftId, decks });
  return issues;
}

/** Plain code-point comparison, never locale compare, so the order matches Python's. */
function compareText(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Shaft id (null first), then canonical code order, then the deck id list element by element. */
function compareIssues(a: ShaftIssue, b: ShaftIssue): number {
  if ((a.shaft === null) !== (b.shaft === null)) return a.shaft === null ? -1 : 1;
  const byShaft = compareText(a.shaft ?? '', b.shaft ?? '');
  if (byShaft !== 0) return byShaft;
  const byCode = ISSUE_ORDER.indexOf(a.code) - ISSUE_ORDER.indexOf(b.code);
  if (byCode !== 0) return byCode;
  for (let i = 0; i < Math.min(a.decks.length, b.decks.length); i++) {
    const byDeck = compareText(a.decks[i], b.decks[i]);
    if (byDeck !== 0) return byDeck;
  }
  return a.decks.length - b.decks.length;
}

/**
 * Collect the shaft stops and the per-POI issues of the decks, in input order.
 *
 * A deck that is not an object with a string id is skipped, and so is a deck that throws
 * while it is read (its stops and issues are dropped as a unit, like the Python rule set).
 */
function collectStops(decks: readonly unknown[]): { byShaft: Map<string, RawStop[]>; issues: ShaftIssue[] } {
  const byShaft = new Map<string, RawStop[]>();
  const issues: ShaftIssue[] = [];
  for (const deck of decks) {
    if (!isRecord(deck) || typeof deck.id !== 'string') continue;
    try {
      const deckId = deck.id;
      const level = levelOf(deck);
      const deckStops: RawStop[] = [];
      const deckIssues: ShaftIssue[] = [];
      for (const entry of Array.isArray(deck.poi) ? deck.poi : []) {
        if (!isRecord(entry) || entry.shaft === undefined || entry.shaft === null) continue;
        const shaft = entry.shaft;
        if (typeof shaft !== 'string' || shaft === '') {
          deckIssues.push({ code: 'invalid-shaft-id', shaft: null, decks: [deckId] });
          continue;
        }
        const kind = shaftKind(entry.icon);
        if (kind === null) {
          deckIssues.push({
            code: 'icon-not-ladder-or-elevator',
            shaft,
            decks: [deckId],
            icon: typeof entry.icon === 'string' ? entry.icon : '',
          });
          continue;
        }
        const [x, y] = stopPosition(entry);
        deckStops.push({
          shaft,
          deck: deckId,
          level,
          icon: entry.icon as string,
          kind,
          x,
          y,
          room: typeof entry.room === 'string' ? entry.room : null,
        });
      }
      issues.push(...deckIssues);
      for (const stop of deckStops) {
        const list = byShaft.get(stop.shaft);
        if (list) list.push(stop);
        else byShaft.set(stop.shaft, [stop]);
      }
    } catch {
      // A deck whose data cannot be read contributes nothing (T-36-12).
    }
  }
  return { byShaft, issues };
}

/** One `invalid-shaft-size` issue; `decks` is always empty for the block issues. */
const sizeIssue = (shaft: string | null): ShaftIssue => ({ code: 'invalid-shaft-size', shaft, decks: [] });

/**
 * The issues of an authored `shafts:` block (D-23), judged against the collected stops; never throws.
 *
 * A block that is not a plain object is one `invalid-shaft-size` with no shaft, and so is one that cannot be
 * read. In an object, an empty key is one with no shaft; an entry that is not an object or whose `size` is
 * not usable (`normalizeShaftSize`) is one for its id; an id with no ladder or elevator stop is
 * `shaft-entry-without-stops`. The two checks on a valid id are independent, so one id can get both.
 */
function blockIssues(shafts: unknown, stopped: ReadonlyMap<string, unknown>): ShaftIssue[] {
  if (!isRecord(shafts)) return [sizeIssue(null)];
  const issues: ShaftIssue[] = [];
  try {
    for (const id of Object.keys(shafts)) {
      if (id === '') {
        issues.push(sizeIssue(null));
        continue;
      }
      if (entrySize(shafts, id) === null) issues.push(sizeIssue(id));
      if (!stopped.has(id)) issues.push({ code: 'shaft-entry-without-stops', shaft: id, decks: [] });
    }
  } catch {
    return [sizeIssue(null)];
  }
  return issues;
}

/**
 * The issues and the drawable shafts for one list of decks (D-01 to D-04, D-15, D-23).
 *
 * Pure and fog-free. Stops of one shaft id are the object POIs with a `shaft` key whose icon is
 * a ladder or elevator icon (D-02). They are ordered by deck `level`, never list order. A shaft
 * is drawable only when none of these hold: a stop with no usable position, mixed kinds, two
 * stops on one deck, a single stop in total, or two stops farther apart than
 * `SHAFT_ALIGN_TOLERANCE_CELLS` (D-03). Issues sort by shaft id (null first), canonical code
 * order, then deck ids; identical issues are listed once. Never throws, never mutates `decks`.
 *
 * `shafts` is the authored `shafts:` block. Every drawable shaft carries `size`: its usable entry, else a
 * new 1 by 1, with or without a block. `undefined` and `null` mean no block and add no issue; any other
 * value is judged by `blockIssues` (an unusable size never stops a shaft being drawn).
 */
export function validateShafts(decks: readonly ShaftRulesDeck[] | null | undefined, shafts?: unknown): ShaftReport {
  try {
    const report = emptyReport();
    const { byShaft, issues } = collectStops(Array.isArray(decks) ? decks : []);
    const sizes = normalizeShaftSizes(shafts);
    for (const [shaftId, found] of byShaft) {
      const stops = [...found].sort((a, b) => a.level - b.level); // stable: ties keep input order
      const shaftProblems = shaftIssues(shaftId, stops);
      if (shaftProblems.length > 0) {
        issues.push(...shaftProblems);
      } else {
        report.shafts[shaftId] = {
          kind: stops[0].kind,
          stops: stops.map((stop) => ({ ...stop, x: stop.x as number, y: stop.y as number })),
          size: { ...(sizes[shaftId] ?? DEFAULT_SHAFT_SIZE) },
        };
      }
    }
    if (shafts !== undefined && shafts !== null) issues.push(...blockIssues(shafts, byShaft));
    const unique = new Map<string, ShaftIssue>();
    for (const issue of issues) {
      const key = JSON.stringify([issue.code, issue.shaft, issue.decks, issue.icon ?? null]);
      if (!unique.has(key)) unique.set(key, issue);
    }
    report.issues = [...unique.values()].sort(compareIssues);
    return report;
  } catch {
    return emptyReport();
  }
}
