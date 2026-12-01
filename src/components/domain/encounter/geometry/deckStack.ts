/**
 * deckStack — pure model for the stacked-deck (ghost layer) view.
 *
 * No React, no GSAP, no DOM. Decides which neighbouring decks are drawn, how
 * far each is offset along the vertical screen axis and how faded it is.
 *
 * Decisions: D-01 (neighbours are +/-2 decks by level order), D-02 (opacity
 * ramp, tuned in UAT), D-14 (slide timing constants), D-20 (one place to flip
 * the stack direction).
 *
 * G-35-1: the vertical distance between adjacent layers is computed from the
 * geometry (`computeStackSpacing`): the tallest vertical slice of the union of
 * every deck's projected hull plus one grid cell. The fixed 3-cell step
 * (`stackStepY`) survives only as the last-resort fallback for a location with
 * neither a hull nor a room outline.
 */
import type {
  DeckHullEntry,
  DeckStackInput,
  GhostDeck,
  GhostPoi,
  HullDef,
  MultiDeckMapData,
  ShaftContinuation,
  ShaftSize,
} from '../../../../types/encounterMap';
import { mergeHulls } from '../hull/hullNormalizer';
import { normalizeShaftSize } from './shaftRules';
import { buildProjection, type RotationOffset, type ViewProjection } from './viewOrientation';

/** Decks either side of the active deck that join the stack. */
export const STACK_RADIUS = 2;
/**
 * Fixed vertical distance between adjacent layers, in grid cells. Since G-35-1
 * this is only the LAST-RESORT fallback of `computeStackSpacing`, used when the
 * stacked decks have neither a hull nor a room outline to measure.
 */
export const STACK_STEP_UNITS = 3;
/** The single flip point for stack direction: -1 draws higher levels higher on screen. */
export const STACK_Y_DIRECTION = -1;
/** Duration of the deck-switch slide, in seconds (consumed by the GSAP plan). */
export const STACK_SLIDE_SECONDS = 0.7;
/** Easing of the deck-switch slide. */
export const STACK_SLIDE_EASE = 'power2.inOut';

export interface StackLayer {
  deckId: string;
  /** Signed distance from the active deck in level order: 0 = active, +1 = next level up. */
  slot: number;
}

/**
 * Lay decks out around the active one. Dedupes by id (first occurrence wins),
 * sorts by level ascending and keeps entries within STACK_RADIUS slots.
 * Returns [] when the active id is not among the decks.
 */
export function stackLayers(decks: { id: string; level: number }[], activeId: string): StackLayer[] {
  const seen = new Set<string>();
  const unique = decks.filter((d) => {
    if (seen.has(d.id)) return false;
    seen.add(d.id);
    return true;
  });
  const ordered = [...unique].sort((a, b) => a.level - b.level);
  const activeIndex = ordered.findIndex((d) => d.id === activeId);
  if (activeIndex < 0) return [];
  return ordered
    .map((d, i) => ({ deckId: d.id, slot: i - activeIndex }))
    .filter((l) => Math.abs(l.slot) <= STACK_RADIUS);
}

/** Ghost opacity by slot distance: 1, 0.5, 0.25 for 0, 1, 2; 0 beyond (UI-SPEC Ghost treatment, D-02). */
export function ghostOpacity(distance: number): number {
  if (distance === 0) return 1;
  if (distance === 1) return 0.5;
  if (distance === 2) return 0.25;
  return 0;
}

/**
 * The fixed vertical gap between adjacent layers in SVG pixels. Last-resort
 * fallback only (G-35-1): the step actually drawn comes from `computeStackSpacing`.
 */
export function stackStepY(unitSize: number): number {
  return STACK_STEP_UNITS * unitSize;
}

/** A point in SVG pixels. */
export interface StackPoint {
  x: number;
  y: number;
}

/**
 * The tallest vertical slice through the union of the polygons, in pixels.
 *
 * Exact, not sampled. Between two consecutive vertex x values the upper
 * boundary of a polygon set is a maximum of straight lines and the lower one a
 * minimum of straight lines, so their difference is convex and peaks at an end:
 * measuring at every vertex column is enough, with no sample count to tune. At
 * each column every edge whose x range contains it contributes the y of its
 * crossing (a vertical edge both endpoints, an edge ending exactly there that
 * vertex's own y), and the slice is the highest crossing minus the lowest. So a
 * slice through two parts, or through a cavity, counts the span between its
 * outer crossings: a copy of the slab can never nest into a gap, which is what
 * the user asked for. Non-finite points are ignored; no data gives 0.
 */
export function verticalClearance(polygons: StackPoint[][]): number {
  const rings = polygons
    .map((ring) => ring.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)))
    .filter((ring) => ring.length > 0);
  const columns = new Set<number>();
  for (const ring of rings) for (const p of ring) columns.add(p.x);

  let tallest = 0;
  columns.forEach((x) => {
    let lo = Infinity;
    let hi = -Infinity;
    const see = (y: number) => {
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    };
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        if (a.x === b.x) {
          if (a.x === x) {
            see(a.y);
            see(b.y);
          }
        } else if (x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x)) {
          if (x === a.x) see(a.y);
          else if (x === b.x) see(b.y);
          else see(a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
        }
      }
    }
    if (hi - lo > tallest) tallest = hi - lo;
  });
  return tallest;
}

/** What `computeStackSpacing` needs from a deck of the hull list (a `DeckHullEntry` satisfies it). */
export interface StackHullSource {
  id: string;
  unit_size?: number;
  rotation?: number;
  hull?: HullDef;
}

export interface StackSpacingInput {
  /** The decks the renderer holds (ghosts plus the displayed active deck). */
  decks: GhostDeck[];
  /** The full-location hull list (`deckStack.deckHulls`); when non-empty the hull stage reads it instead of `decks`. */
  hullDecks?: readonly StackHullSource[];
  /** The shared manifest hull every deck draws. */
  manifestHull: HullDef | undefined;
  /** The DISPLAYED projection and rotation offset, so the step follows what is on screen. */
  projection: ViewProjection;
  rotationOffset: RotationOffset;
  /**
   * Room stage only: whether a room id may be measured (default: every room). The caller
   * decides the fog and collision rules (D-06, D-08, D-22); the hull stage never calls it.
   */
  isRoomIncluded?: (roomId: string) => boolean;
}

export type StackSpacingSource = 'hull' | 'rooms' | 'fixed';

export interface StackSpacing {
  stepY: number;
  source: StackSpacingSource;
  /** Lowest and highest projected y of the measured outlines; null for the fixed fallback. */
  bounds: { minY: number; maxY: number } | null;
}

const DEFAULT_UNIT = 40;

/** A usable unit size is finite and positive; anything else reads as the renderer default. */
function usableUnit(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : DEFAULT_UNIT;
}

function usableRotation(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function boundsOf(polygons: StackPoint[][]): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const ring of polygons) {
    for (const p of ring) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return { minY, maxY };
}

const CIRCLE_SEGMENTS = 32;

/** Grid-space outlines of one room: rect corners (a chamfer is ignored so the step is never too small), the polygon outer boundary, a circle ring. */
function roomOutlines(room: unknown): [number, number][][] {
  const r = room as {
    rects?: unknown;
    polygon?: unknown;
    circle?: { cx?: unknown; cy?: unknown; r?: unknown };
  };
  const out: [number, number][][] = [];
  if (Array.isArray(r.rects)) {
    for (const rc of r.rects) {
      if (!rc || typeof rc !== 'object') continue;
      const { x, y, w, h } = rc as Record<string, unknown>;
      if ([x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n))) {
        const [x0, y0, x1, y1] = [x as number, y as number, (x as number) + (w as number), (y as number) + (h as number)];
        out.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
      }
    }
  }
  if (Array.isArray(r.polygon) && r.polygon.length >= 3) {
    out.push(r.polygon.filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2) as [number, number][]);
  }
  const c = r.circle;
  if (c && typeof c === 'object' && [c.cx, c.cy, c.r].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    const ring: [number, number][] = [];
    for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
      const angle = (2 * Math.PI * i) / CIRCLE_SEGMENTS;
      ring.push([(c.cx as number) + (c.r as number) * Math.cos(angle), (c.cy as number) + (c.r as number) * Math.sin(angle)]);
    }
    out.push(ring);
  }
  return out;
}

/**
 * The vertical distance between adjacent stack layers (G-35-1): the tallest
 * vertical slice through the union of every stacked deck's projected hull plus
 * one grid cell, measured under the displayed projection so no part of a deck
 * overlaps the deck one slot away.
 *
 * Stage order: the hull union, then the projected room outlines of `decks`, then
 * the fixed `stackStepY` step. The room stage is a safety net for a location with
 * no hull anywhere and is entered only then; it measures only the rooms the
 * caller holds (a player holds the active deck and the +/-2 window only) and only
 * those `isRoomIncluded` allows (the caller applies fog and collision rules,
 * D-06, D-08, D-22). The hull path reads no room. The hull stage reads `hullDecks` (the full location) when
 * given, else `decks`; each deck contributes `mergeHulls(manifestHull, deck.hull)`
 * projected with that deck's own unit size and rotation, exactly as its layer
 * draws it. The one-cell margin is the largest usable unit size among them.
 * The result never depends on which deck is active.
 */
export function computeStackSpacing(input: StackSpacingInput): StackSpacing {
  const { decks, hullDecks, manifestHull, projection, rotationOffset } = input;
  const hullStageDecks: readonly StackHullSource[] = hullDecks && hullDecks.length > 0 ? hullDecks : decks;
  const margin = hullStageDecks.length > 0 ? Math.max(...hullStageDecks.map((d) => usableUnit(d.unit_size))) : DEFAULT_UNIT;

  const outlines: StackPoint[][] = [];
  for (const deck of hullStageDecks) {
    const merged = mergeHulls(manifestHull, deck.hull);
    if (!merged) continue;
    const proj = buildProjection(projection, rotationOffset, usableUnit(deck.unit_size), usableRotation(deck.rotation));
    for (const poly of merged.polygons) outlines.push(poly.map(([gx, gy]) => proj.project({ gx, gy })));
  }
  if (outlines.length > 0) {
    const clearance = verticalClearance(outlines);
    if (clearance > 0) return { stepY: clearance + margin, source: 'hull', bounds: boundsOf(outlines) };
    // A hull exists but is degenerate (no height): rooms are never read once any hull polygon exists.
    return { stepY: stackStepY(margin), source: 'fixed', bounds: null };
  }

  const roomOutlinesProjected: StackPoint[][] = [];
  const include = input.isRoomIncluded ?? (() => true);
  for (const deck of decks) {
    if (!Array.isArray(deck.rooms)) continue;
    const proj = buildProjection(projection, rotationOffset, usableUnit(deck.unit_size), usableRotation(deck.rotation));
    for (const room of deck.rooms as unknown[]) {
      if (!room || typeof room !== 'object') continue;
      const id = (room as { id?: unknown }).id;
      if (typeof id !== 'string' || !include(id)) continue;
      for (const ring of roomOutlines(room)) {
        roomOutlinesProjected.push(ring.map(([gx, gy]) => proj.project({ gx, gy })));
      }
    }
  }
  if (roomOutlinesProjected.length > 0) {
    const clearance = verticalClearance(roomOutlinesProjected);
    if (clearance > 0) {
      return { stepY: clearance + margin, source: 'rooms', bounds: boundsOf(roomOutlinesProjected) };
    }
  }
  return { stepY: stackStepY(margin), source: 'fixed', bounds: null };
}

/**
 * Upper bound of the vertical svg-box multiplier (T-35-20): 12 times the active
 * deck's band. Malformed or enormous ghost geometry can widen the box no further.
 */
export const STACK_MARGIN_MULTIPLIER_MAX = 12;

export interface StackMarginInput {
  /** Lowest and highest projected y of the union hull (`StackSpacing.bounds`); null when nothing was measured. */
  bounds: { minY: number; maxY: number } | null;
  /** Vertical distance between adjacent layers, in SVG pixels. */
  stepY: number;
  /** Decks of the whole location (the radius is min(STACK_RADIUS, deckCount - 1)). */
  deckCount: number;
  /** The active deck's band (top and bottom y in SVG pixels). */
  band: { top: number; bottom: number };
  /** One-sided padding added beyond the stack, in SVG pixels. */
  pad: number;
  /** The normal margin multiplier, returned whenever the stack needs no more. */
  base: number;
}

/**
 * Vertical margin multiplier of the svg viewBox and CSS box (G-35-1).
 *
 * The box and viewBox are the active band times `base`, centred on it. A stack of
 * radius r reaches r steps above and below the union hull, which can be more than
 * `base` allows. This returns the smallest multiplier that covers
 * `[bounds.minY - r * stepY - pad, bounds.maxY + r * stepY + pad]` while staying
 * centred on the band: growth is symmetric (the larger side decides), so the active
 * deck stays centred and, with the CSS box grown by the same factor, the `meet` fit
 * scale is unchanged (D-05). The bounds are the union hull's, so the result does not
 * depend on which deck is active and a deck switch does not pan the camera (D-09).
 * Never below `base`, never above the larger of `base` and
 * `STACK_MARGIN_MULTIPLIER_MAX`; any non-finite number, no bounds, fewer than two
 * decks or an empty band return `base` (T-35-20).
 */
export function stackMarginMultiplier(input: StackMarginInput): number {
  const { bounds, stepY, deckCount, band, pad, base } = input;
  if (!bounds || deckCount < 2) return base;
  const numbers = [bounds.minY, bounds.maxY, stepY, deckCount, band.top, band.bottom, pad, base];
  if (!numbers.every((n) => Number.isFinite(n))) return base;
  const bandHeight = band.bottom - band.top;
  if (!(bandHeight > 0)) return base;
  const radius = Math.min(STACK_RADIUS, deckCount - 1);
  const above = Math.max(0, band.top - (bounds.minY - radius * stepY));
  const below = Math.max(0, bounds.maxY + radius * stepY - band.bottom);
  const need = (bandHeight + 2 * (Math.max(above, below) + pad)) / bandHeight;
  if (!Number.isFinite(need)) return base;
  return Math.max(base, Math.min(need, Math.max(base, STACK_MARGIN_MULTIPLIER_MAX)));
}

/** Y offset of a slot. The trailing `+ 0` turns slot 0 into a positive zero, never negative zero. */
export function slotOffsetY(slot: number, stepY: number): number {
  return STACK_Y_DIRECTION * slot * stepY + 0;
}

/**
 * Copy the five hull-entry keys of a deck into a NEW object (G-35-1): id, level
 * and, when defined, unit_size, rotation and hull. Any other key (rooms, names)
 * is left behind, so both mounts hand the renderer hull data only.
 */
export function toDeckHullEntry(source: {
  id: string;
  level: number;
  unit_size?: number;
  rotation?: number;
  hull?: DeckHullEntry['hull'];
}): DeckHullEntry {
  const entry: DeckHullEntry = { id: source.id, level: source.level };
  if (source.unit_size !== undefined) entry.unit_size = source.unit_size;
  if (source.rotation !== undefined) entry.rotation = source.rotation;
  if (source.hull !== undefined) entry.hull = source.hull;
  return entry;
}

/**
 * Turn a multi-deck payload map into the renderer's `deckStack` prop. Returns
 * undefined unless the map names its active deck and carries a non-empty
 * `adjacent_decks` list (single-deck locations and ship_deck_* maps, D-21).
 * `deck_hulls` (every deck of the location, G-35-1) is copied into `deckHulls`
 * with unusable entries dropped, and `shaft_continuations` (Phase 36, D-07) into
 * `shaftContinuations` the same way. `hidden_shaft_stops` (D-13 amendment) becomes
 * `hiddenActiveStops`, each entry rebuilt to exactly `shaft`, `icon` and `position: {x, y}`
 * (an entry with a `room` key is a fault and is dropped), and `shaft_sizes` (D-23) becomes
 * `shaftSizes` through `sanitizeShaftSizes`. The payload itself is never mutated and the
 * result shares no object with it.
 */
export function deckStackFromPayload(
  map: MultiDeckMapData | null | undefined,
  fallbackLevel: number,
): DeckStackInput | undefined {
  if (!map?.current_deck_id) return undefined;
  const decks: GhostDeck[] | undefined = map.adjacent_decks;
  if (!Array.isArray(decks) || decks.length === 0) return undefined;
  const activeInfo = map.manifest?.decks?.find((d) => d.id === map.current_deck_id);
  const input: DeckStackInput = {
    activeDeckId: map.current_deck_id,
    activeLevel: activeInfo?.level ?? fallbackLevel,
    decks,
  };
  const colliding = map.colliding_room_ids;
  if (Array.isArray(colliding) && colliding.length > 0) {
    input.collidingRoomIds = new Set(colliding.filter((id): id is string => typeof id === 'string'));
  }
  if (Array.isArray(map.deck_hulls)) {
    const deckHulls = map.deck_hulls
      .filter((e): e is DeckHullEntry => !!e && typeof e === 'object' && typeof e.id === 'string')
      .map(toDeckHullEntry);
    if (deckHulls.length > 0) input.deckHulls = deckHulls;
  }
  if (Array.isArray(map.shaft_continuations)) {
    const shaftContinuations = map.shaft_continuations
      .filter(
        (e): e is ShaftContinuation =>
          !!e && typeof e === 'object' && typeof e.shaft === 'string' && e.shaft !== '' && (e.direction === 'up' || e.direction === 'down'),
      )
      .map((e) => ({ shaft: e.shaft, direction: e.direction }));
    if (shaftContinuations.length > 0) input.shaftContinuations = shaftContinuations;
  }
  if (Array.isArray(map.hidden_shaft_stops)) {
    const hidden = map.hidden_shaft_stops.map(sanitizeHiddenStop).filter((e): e is GhostPoi => e !== null);
    if (hidden.length > 0) input.hiddenActiveStops = hidden;
  }
  const shaftSizes = sanitizeShaftSizes(map.shaft_sizes);
  if (shaftSizes) input.shaftSizes = shaftSizes;
  return input;
}

/** A finite, non-boolean number (a boolean or numeric string is never a coordinate). */
function isCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * One `hidden_shaft_stops` entry rebuilt key by key (T-36-36): a NEW `{shaft, icon, position: {x, y}}`,
 * or null when the entry is not an object, carries a `room` key (the server never sends one there, so
 * a room means a fault) or has an unusable field. Every other key is left behind. Never throws.
 */
function sanitizeHiddenStop(raw: unknown): GhostPoi | null {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const entry = raw as Record<string, unknown>;
    if ('room' in entry) return null;
    const { shaft, icon, position } = entry;
    if (typeof shaft !== 'string' || shaft === '' || typeof icon !== 'string') return null;
    if (!position || typeof position !== 'object' || Array.isArray(position)) return null;
    const { x, y } = position as Record<string, unknown>;
    if (!isCoordinate(x) || !isCoordinate(y)) return null;
    return { shaft, icon, position: { x, y } };
  } catch {
    return null;
  }
}

/**
 * The shaft footprints of an untrusted `shaft_sizes` value (Phase 36, D-23, T-36-37): a plain object's
 * OWN entries, each through `normalizeShaftSize` (a usable entry is stored as the new `{w, h}` it
 * returns, anything else is dropped), collected on an object with no prototype so ids such as
 * `__proto__` and `constructor` stay ordinary ids. Undefined when the value is not a plain object or
 * nothing usable is left. Shared by the player and GM stacks.
 */
export function sanitizeShaftSizes(raw: unknown): Record<string, ShaftSize> | undefined {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const out = Object.create(null) as Record<string, ShaftSize>;
    let count = 0;
    for (const id of Object.keys(raw)) {
      const size = normalizeShaftSize((raw as Record<string, unknown>)[id]);
      if (size) {
        out[id] = { w: size.w, h: size.h };
        count += 1;
      }
    }
    return count > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}

/** Where a layer is drawn: vertical offset in SVG pixels and opacity. */
export interface LayerValues {
  y: number;
  opacity: number;
}

/** One layer's slide: animate `from` to `to`; `leaving` layers are unmounted by the caller at completion. */
export interface StackTween {
  deckId: string;
  from: LayerValues;
  to: LayerValues;
  leaving: boolean;
}

export interface StackTweenPlan {
  seconds: number;
  ease: string;
  tweens: StackTween[];
}

export interface PlanStackTweenInput {
  prev: StackLayer[];
  next: StackLayer[];
  /** Live values of layers currently mounted (a slide that was interrupted, D-13). */
  current?: Record<string, LayerValues>;
  stepY: number;
}

/** Resting values of a slot: its offset and ghost opacity. */
export function restValues(slot: number, stepY: number): LayerValues {
  return { y: slotOffsetY(slot, stepY), opacity: ghostOpacity(Math.abs(slot)) };
}

/**
 * Plan the whole deck-switch slide as plain data (D-09, D-10, D-11, D-13).
 *
 * Every layer moves on one plan. Layers entering the window start transparent one
 * stack shift behind their slot; layers leaving slide one shift beyond their old
 * slot and fade out. Starting values come from `current` (live values of a slide
 * in progress) when supplied, otherwise from the previous rest values. Pure: no
 * viewer-specific input and no mutation of the arguments.
 */
export function planStackTween({ prev, next, current, stepY }: PlanStackTweenInput): StackTweenPlan {
  const prevById = new Map(prev.map((l) => [l.deckId, l]));
  const nextIds = new Set(next.map((l) => l.deckId));

  const shared = next.find((l) => prevById.has(l.deckId));
  const shiftY = shared
    ? restValues(shared.slot, stepY).y - restValues(prevById.get(shared.deckId)!.slot, stepY).y
    : 0;

  const tweens: StackTween[] = next.map((layer) => {
    const to = restValues(layer.slot, stepY);
    const before = prevById.get(layer.deckId);
    const live = current?.[layer.deckId];
    const from = live
      ? { ...live }
      : before
        ? restValues(before.slot, stepY)
        : { y: to.y - shiftY, opacity: 0 };
    return { deckId: layer.deckId, from, to, leaving: false };
  });

  for (const layer of prev) {
    if (nextIds.has(layer.deckId)) continue;
    const rest = restValues(layer.slot, stepY);
    const live = current?.[layer.deckId];
    tweens.push({
      deckId: layer.deckId,
      from: live ? { ...live } : rest,
      to: { y: rest.y + shiftY, opacity: 0 },
      leaving: true,
    });
  }

  return { seconds: STACK_SLIDE_SECONDS, ease: STACK_SLIDE_EASE, tweens };
}

/** A layer's drawn values at one moment of a slide: y, opacity and its enter/leave fade (0..1). */
export interface FrameLayerValues extends LayerValues {
  fade: number;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/**
 * Every layer's values at progress `t` of a planned slide (Phase 36, D-14): the layer wrapper's
 * y and opacity, plus the layer's enter/leave `fade` that the shaft frame multiplies in.
 *
 * `t` is the EASED progress: this is the same linear interpolation the GSAP layer tweens
 * produce once the ease is applied, so the caller (the motion hook's proxy tween, which carries
 * the plan's ease) passes its tweened value. It is clamped to 0..1 and a non-finite value
 * counts as 0. A leaving layer's fade is its opacity over where it started (1 falling to 0);
 * an entering layer (opacity 0 rising to a positive target) fades by its opacity over its
 * target (0 rising to 1); every other layer is 1. A layer that re-enters from a live opacity
 * above 0 (an interrupted slide) keeps fade 1: no fade is reconstructed for it. Pure: no DOM,
 * no mutation, one entry per tween.
 */
export function valuesAt(plan: StackTweenPlan, t: number): Record<string, FrameLayerValues> {
  const p = clamp01(t);
  const out: Record<string, FrameLayerValues> = {};
  for (const { deckId, from, to, leaving } of plan.tweens) {
    const y = from.y + (to.y - from.y) * p;
    const opacity = from.opacity + (to.opacity - from.opacity) * p;
    let fade = 1;
    if (leaving) fade = from.opacity > 0 ? clamp01(opacity / from.opacity) : 0;
    else if (from.opacity === 0 && to.opacity > 0) fade = clamp01(opacity / to.opacity);
    out[deckId] = { y, opacity, fade };
  }
  return out;
}
