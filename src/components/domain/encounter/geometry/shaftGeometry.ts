/**
 * shaftGeometry — pure model of the ladder and elevator shafts drawn in the iso
 * stacked-deck view (Phase 36).
 *
 * No React, no GSAP, no DOM. `buildShaftModel` turns the stack layers' shaft stops
 * into columns (one per consecutive pair of stops of a shaft) and caps (one per stop);
 * `shaftFrame` turns that model plus the live per-layer values into the polygon points
 * and opacities to write; `restFrameValues` gives the values of a stack at rest.
 *
 * Decisions: D-05 (emphasis), D-06 (the layer sits above the stack), D-09 and D-10
 * (translucent column with diamond caps, identical shape for ladders and elevators),
 * D-11 and D-12 (pass-through decks draw nothing). The column is a solid iso PRISM (D-09
 * amendment, UAT 2026-11-24, replacing UI-SPEC G2 and G3): its vertical sides run at the left
 * and right corners of the LOWER stop's footprint (G1), at the lower end the outline follows
 * that footprint's two lower edges to its bottom corner and at the upper end the upper
 * footprint's two upper edges to its top corner, so the column fills the whole floor cell at
 * each end. For a column between two real ends the polygon has six vertices, clockwise from
 * the upper end's top corner: upper top, upper right, lower right, lower bottom, lower left,
 * upper left. Active ends and ghost ends have the same shape, so activeness moves no vertex
 * (emphasis only). Every vertex of an end's face is that end's own plane offset plus a fixed
 * corner offset, so the prism stretches and moves with the deck planes during a slide (D-14).
 * Ghost caps are solid and the active cap is an outline (G4, G5), drawn on top of the columns.
 *
 * Footprint (D-23): each stop's footprint is the rectangle centred on its position, 1 by 1
 * cells unless `shaftSizes` gives a usable size (see `normalizeShaftSize`), projected through
 * the deck's own projection. The size never changes validation, which compares stop centres.
 *
 * Gated model (36-06): every layer and stop is sanitised first, a stop is dropped by the
 * client fog (a player never gets a stop in a room `isRoomVisible` rejects, D-13, defence in
 * depth after the server withholding; the GM keeps it, dimmed) and by the colliding-room rule
 * (D-22), and the surviving in-window stops are validated by the shared `shaftRules` mirror, so
 * a shaft the server would flag (misaligned, mixed kinds, duplicate stop on a deck, single stop,
 * non-ladder icon) draws nothing. Top-down produces no geometry at all (D-14).
 *
 * Visible rules (36-10): a deck with no stop is passed through by one unbroken column (D-04,
 * D-12); a column is full when one end sits on the active deck and faint otherwise, with faint
 * columns and caps listed first so the active shaft paints over them (D-05, G8); and a shaft the
 * server says runs on past the window gets a final clip column to the outermost drawn deck, flat
 * ended with no cap (D-07, G10). The stack-timeline motion belongs to 36-08.
 * Pure and total: malformed input is ignored and `buildShaftModel` never throws (T-36-14).
 */
import type { PoiPosition, ShaftContinuation, ShaftSize } from '../../../../types/encounterMap';
import { restValues } from './deckStack';
import { DEFAULT_SHAFT_SIZE, normalizeShaftSize, validateShafts, type ShaftKind } from './shaftRules';
import { buildProjection, type RotationOffset, type ViewProjection } from './viewOrientation';

export type { ShaftKind } from './shaftRules';

/** Column fill opacity when one end is on the active deck (UI-SPEC G7, UAT-tunable). */
export const SHAFT_COLUMN_OPACITY = 0.3;
/** A faint segment (no end on the active deck) is this fraction of a full one (UI-SPEC G7). */
export const SHAFT_FAINT_FACTOR = 0.5;
/**
 * A node on a GM-only hidden room is drawn at this fraction of its normal opacity, the same
 * 0.3 the PoiLayer gives a hidden-room icon (D-13).
 */
export const SHAFT_DIM_FACTOR = 0.3;
/**
 * A layer's activeness runs from 0 at this opacity (the plus or minus 1 ghost) to 1 at opacity 1
 * (the active layer). Emphasis follows the live layer opacities, so it needs no state of its own.
 */
export const ACTIVENESS_FLOOR = 0.5;
/**
 * Cube shading (UAT 2026-11-29): extra kind-colour fill on the lit left face, a black shade on the
 * right face and a lighter top face, each times the column's own multiplier (emphasis, fade, dim),
 * so a column reads as a solid glass box rather than a flat silhouette. UAT-tunable.
 */
export const SHAFT_LIT_OPACITY = 0.15;
export const SHAFT_SHADE_OPACITY = 0.35;
export const SHAFT_TOP_OPACITY = 0.2;
/** Front edges of the box (solid) and back edges seen through it (dashed, faint). UAT-tunable. */
export const SHAFT_EDGE_OPACITY = 0.7;
export const SHAFT_BACK_EDGE_OPACITY = 0.25;
/** The renderer's default grid unit, used when a layer's unit size is unusable. */
const DEFAULT_UNIT_SIZE = 40;

/** One authored or wire stop of a shaft on one layer. */
export interface ShaftStopInput {
  shaft: string;
  icon: string;
  position: PoiPosition;
  room?: string;
}

/** What the model needs to know about one stack layer. */
export interface ShaftLayerInput {
  /** The stack wrapper key (the deck id). */
  key: string;
  /** Signed distance from the active deck in level order; 0 is the active slot. */
  slot: number;
  level: number;
  unitSize: number;
  rotation: number;
  /** True for a layer that is only still mounted while it slides out. */
  exiting: boolean;
  stops: readonly ShaftStopInput[];
}

export interface BuildShaftModelInput {
  layers: readonly ShaftLayerInput[];
  projection: ViewProjection;
  rotationOffset: RotationOffset;
  /** The GM sees a hidden-room stop dimmed; anyone else (the default) does not see it at all. */
  isGM?: boolean;
  /** Room fog predicate (the PoiLayer rule). Absent means every room is visible. */
  isRoomVisible?: (roomId: string) => boolean;
  /** Room ids shared across decks (D-22); a stop in one is kept only on the current active layer. */
  collidingRoomIds?: ReadonlySet<string>;
  /**
   * Shafts the server says run on past the stack window, with the side (D-07). Malformed entries
   * are ignored. A flagged shaft gets a clip column from its outermost in-window stop to the plane
   * of the outermost drawn deck.
   */
  continuations?: readonly ShaftContinuation[];
  /**
   * Footprint of each shaft by id, in grid cells (D-23). Untrusted: an entry that is not a usable
   * size (see `normalizeShaftSize`) is 1 by 1, and only own entries count (no prototype lookup).
   */
  shaftSizes?: Readonly<Record<string, unknown>>;
}

export interface ShaftPoint {
  x: number;
  y: number;
}

/** One stop on its layer's plane, in SVG pixels before the layer's own y offset. */
export interface ShaftEnd {
  layerKey: string;
  level: number;
  exiting: boolean;
  /** Projected centre of the stop's cell. */
  cx: number;
  cy: number;
  /** Half the footprint's projected width and height. */
  halfW: number;
  halfH: number;
  /** The footprint's corners, in the order (-,-), (+,-), (+,+), (-,+). */
  corners: readonly [ShaftPoint, ShaftPoint, ShaftPoint, ShaftPoint];
  /**
   * The footprint's extreme corners by screen position: smallest y, largest x, largest y and
   * smallest x (a tie goes to the earlier corner in `corners` order). The prism silhouette uses them.
   */
  top: ShaftPoint;
  right: ShaftPoint;
  bottom: ShaftPoint;
  left: ShaftPoint;
  /** True for a stop in a room only the GM may see (drawn at `SHAFT_DIM_FACTOR`). */
  dim: boolean;
  /** True for the far end of a clip column: the same grid point on the outermost drawn layer, no stop and no cap. */
  virtual?: boolean;
}

export interface ShaftColumn {
  /** `shaft|loLayerKey|hiLayerKey` */
  key: string;
  shaft: string;
  kind: ShaftKind;
  lo: ShaftEnd;
  hi: ShaftEnd;
  /** True when either end is dim. */
  dim: boolean;
  /** True when a real end sits on the current active deck (D-05); full columns are listed after faint ones. */
  full: boolean;
  /**
   * True when the column's upper end is on or below the active deck: it is drawn before the active
   * deck so the deck's floor covers it (UAT 2026-11-29). Otherwise it is drawn after the active deck.
   */
  below: boolean;
}

export interface ShaftCap {
  /** `shaft|layerKey` */
  key: string;
  shaft: string;
  kind: ShaftKind;
  end: ShaftEnd;
  /** Keys of the columns that touch this cap. */
  columnKeys: readonly string[];
  /** True when the cap's own end is dim. */
  dim: boolean;
  /** True when the cap is on the active deck or touches a full column; full caps are listed after faint ones. */
  full: boolean;
  /** True when the cap sits on a deck below the active deck (drawn before the active deck). */
  below: boolean;
}

export interface ShaftModel {
  columns: readonly ShaftColumn[];
  caps: readonly ShaftCap[];
}

export const EMPTY_SHAFT_MODEL: ShaftModel = { columns: [], caps: [] };

/** The live values of one stack layer: vertical offset, displayed opacity and the layer's enter/leave fade. */
export interface ShaftLayerValues {
  y: number;
  opacity: number;
  fade: number;
}

export interface ShaftColumnFrame {
  /** `x,y` pairs, or null to leave the node's points unchanged. */
  points: string | null;
  fillOpacity: number;
  /** The two visible side faces and the top face (null for a clip column's flat top), as `x,y` pairs. */
  faces: { left: string | null; right: string | null; top: string | null };
  /** SVG path data for the front edges and the back edges seen through the box. */
  edges: string | null;
  backEdges: string | null;
  litOpacity: number;
  shadeOpacity: number;
  topOpacity: number;
  edgeOpacity: number;
  backEdgeOpacity: number;
}

export interface ShaftCapFrame {
  points: string | null;
  solidOpacity: number;
  outlineOpacity: number;
}

export interface ShaftFrame {
  columns: Record<string, ShaftColumnFrame>;
  caps: Record<string, ShaftCapFrame>;
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const round3 = (n: number) => Math.round(n * 1e3) / 1e3 + 0;
const pointsString = (pts: readonly ShaftPoint[]) => pts.map((p) => `${round3(p.x)},${round3(p.y)}`).join(' ');
/** An open polyline as SVG path data. */
const polyline = (pts: readonly ShaftPoint[]) => `M${pts.map((p) => `${round3(p.x)},${round3(p.y)}`).join(' L')}`;

/** A stop after sanitising and the fog and collision gates. */
interface GatedStop {
  shaft: string;
  icon: string;
  position: { x: number; y: number };
  room?: string;
  dim: boolean;
}

/** A layer after sanitising: safe numbers and the stops that passed the gates. */
interface CleanLayer {
  key: string;
  level: number;
  unitSize: number;
  rotation: number;
  exiting: boolean;
  /** The current active layer: slot 0 and not still sliding out (an exiting layer can keep slot 0). */
  active: boolean;
  stops: GatedStop[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A stop reduced to plain safe data, or null: it needs a non-empty string shaft id, a string icon
 * and finite non-boolean coordinates. A room that is present but not a string fails closed (the
 * stop is dropped) because the fog could not be applied to it.
 */
function sanitiseStop(raw: unknown): Omit<GatedStop, 'dim'> | null {
  if (!isRecord(raw)) return null;
  const { shaft, icon, position, room } = raw;
  if (typeof shaft !== 'string' || shaft === '' || typeof icon !== 'string') return null;
  if (!isRecord(position) || !finite(position.x) || !finite(position.y)) return null;
  if (room !== undefined && room !== null && typeof room !== 'string') return null;
  const stop: Omit<GatedStop, 'dim'> = { shaft, icon, position: { x: position.x, y: position.y } };
  if (typeof room === 'string') stop.room = room;
  return stop;
}

/**
 * Sanitise the layers and apply the fog and collision gates to their stops. A layer that is not
 * an object or has no string key is ignored; a later layer with an already seen key is ignored.
 */
function cleanLayers(
  rawLayers: unknown,
  { isGM, isRoomVisible, collidingRoomIds }: Pick<BuildShaftModelInput, 'isGM' | 'isRoomVisible' | 'collidingRoomIds'>,
): CleanLayer[] {
  if (!Array.isArray(rawLayers)) return [];
  const seen = new Set<string>();
  const layers: CleanLayer[] = [];
  for (const raw of rawLayers) {
    if (!isRecord(raw) || typeof raw.key !== 'string' || seen.has(raw.key)) continue;
    seen.add(raw.key);
    const exiting = raw.exiting === true;
    // Only the current, non-exiting active layer keeps a stop in a colliding room (D-22).
    const isActiveLayer = raw.slot === 0 && !exiting;
    const stops: GatedStop[] = [];
    for (const entry of Array.isArray(raw.stops) ? raw.stops : []) {
      const stop = sanitiseStop(entry);
      if (!stop) continue;
      let dim = false;
      if (stop.room !== undefined) {
        if (!isActiveLayer && collidingRoomIds?.has(stop.room)) continue;
        if (isRoomVisible && !isRoomVisible(stop.room)) {
          if (isGM !== true) continue;
          dim = true;
        }
      }
      stops.push({ ...stop, dim });
    }
    layers.push({
      key: raw.key,
      level: finite(raw.level) ? raw.level : 0,
      unitSize: finite(raw.unitSize) && raw.unitSize > 0 ? raw.unitSize : DEFAULT_UNIT_SIZE,
      rotation: finite(raw.rotation) ? raw.rotation : 0,
      exiting,
      active: isActiveLayer,
      stops,
    });
  }
  return layers;
}

/** The continuation list as shaft id to the sides it runs on; anything malformed is ignored. */
function continuationSides(raw: unknown): Map<string, Set<'up' | 'down'>> {
  const sides = new Map<string, Set<'up' | 'down'>>();
  if (!Array.isArray(raw)) return sides;
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.shaft !== 'string' || entry.shaft === '') continue;
    if (entry.direction !== 'up' && entry.direction !== 'down') continue;
    const set = sides.get(entry.shaft) ?? new Set<'up' | 'down'>();
    set.add(entry.direction);
    sides.set(entry.shaft, set);
  }
  return sides;
}

/** The same grid point on another layer's plane: the far end of a clip column (no stop, no cap). */
const virtualEnd = (end: ShaftEnd, layer: CleanLayer): ShaftEnd => ({
  ...end,
  layerKey: layer.key,
  level: layer.level,
  exiting: false,
  virtual: true,
});

/** The usable sizes by shaft id: own entries of a plain object only, each through `normalizeShaftSize`. */
function usableSizes(raw: unknown): Map<string, ShaftSize> {
  const sizes = new Map<string, ShaftSize>();
  if (!isRecord(raw)) return sizes;
  for (const id of Object.keys(raw)) {
    const size = normalizeShaftSize(raw[id]);
    if (size) sizes.set(id, size);
  }
  return sizes;
}

/**
 * The projected footprint of one stop on its layer: centre, the corners of the `size` rectangle
 * centred on the stop (grid x by `w`, grid y by `h`), their extreme corners and half extents.
 */
function buildEnd(
  layer: CleanLayer,
  x: number,
  y: number,
  size: Readonly<ShaftSize>,
  dim: boolean,
  projection: ViewProjection,
  rotationOffset: RotationOffset,
): ShaftEnd {
  const { project } = buildProjection(projection, rotationOffset, layer.unitSize, layer.rotation);
  const centre = project({ gx: x, gy: y });
  const hw = size.w / 2;
  const hh = size.h / 2;
  const corners = [
    project({ gx: x - hw, gy: y - hh }),
    project({ gx: x + hw, gy: y - hh }),
    project({ gx: x + hw, gy: y + hh }),
    project({ gx: x - hw, gy: y + hh }),
  ] as const;
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  // Strict comparison, so a tie keeps the earlier corner in the corners order.
  const extreme = (better: (candidate: ShaftPoint, best: ShaftPoint) => boolean) =>
    corners.reduce((best, candidate) => (better(candidate, best) ? candidate : best));
  return {
    layerKey: layer.key,
    level: layer.level,
    exiting: layer.exiting,
    cx: centre.x,
    cy: centre.y,
    halfW: (Math.max(...xs) - Math.min(...xs)) / 2,
    halfH: (Math.max(...ys) - Math.min(...ys)) / 2,
    corners: [corners[0], corners[1], corners[2], corners[3]],
    top: extreme((a, b) => a.y < b.y),
    right: extreme((a, b) => a.x > b.x),
    bottom: extreme((a, b) => a.y > b.y),
    left: extreme((a, b) => a.x < b.x),
    dim,
  };
}

/**
 * Build the shaft model of a stack. Iso only; any other projection gives the empty model
 * (D-14). Layers and stops are sanitised, gated by the fog and collision rules and validated by
 * the shared rule set over the in-window stops: only a shaft the rule set accepts is drawn
 * (D-02, D-03, D-04). Ends are ordered by level ascending; one column joins each consecutive
 * pair, a clip column runs on to the outermost drawn deck for a flagged continuation (D-07), and
 * one cap sits at each real end. Output order is deterministic: shaft id ascending, then level,
 * with faint columns and caps listed before full ones (G8). Never throws: on any unexpected failure the empty model is returned.
 */
export function buildShaftModel(input: BuildShaftModelInput): ShaftModel {
  const { projection, rotationOffset } = input;
  if (projection !== 'iso') return EMPTY_SHAFT_MODEL;
  try {
    const layers = cleanLayers(input.layers, input);
    const sizes = usableSizes(input.shaftSizes);
    const layerByKey = new Map(layers.map((layer) => [layer.key, layer]));
    const dimByStop = new Map<string, Map<string, boolean>>();
    for (const layer of layers) {
      dimByStop.set(layer.key, new Map(layer.stops.map((stop) => [stop.shaft, stop.dim])));
    }
    const report = validateShafts(
      layers.map((layer) => ({
        id: layer.key,
        level: layer.level,
        poi: layer.stops.map(({ shaft, icon, position, room }) => ({ shaft, icon, position, room })),
      })),
    );

    // The drawn window: layers still in the stack. A layer that is only sliding out does not count.
    const windowLayers = layers.filter((layer) => !layer.exiting);
    const outerTop = windowLayers.reduce<CleanLayer | undefined>((best, l) => (!best || l.level > best.level ? l : best), undefined);
    const outerBottom = windowLayers.reduce<CleanLayer | undefined>((best, l) => (!best || l.level < best.level ? l : best), undefined);
    const sides = continuationSides(input.continuations);
    const isActiveEnd = (end: ShaftEnd) => !end.virtual && layerByKey.get(end.layerKey)?.active === true;
    // Paint split (UAT 2026-11-29): what lies under the active deck is drawn before it.
    const activeLevel = layers.find((layer) => layer.active)?.level;
    const columnBelow = (hi: ShaftEnd) => activeLevel !== undefined && hi.level <= activeLevel;
    const clipColumn = (shaft: string, kind: ShaftKind, lo: ShaftEnd, hi: ShaftEnd): ShaftColumn => ({
      key: `${shaft}|${lo.layerKey}|${hi.layerKey}|clip`,
      shaft,
      kind,
      lo,
      hi,
      dim: lo.dim || hi.dim,
      full: isActiveEnd(lo) || isActiveEnd(hi),
      below: columnBelow(hi),
    });

    const columns: ShaftColumn[] = [];
    const caps: ShaftCap[] = [];
    for (const shaft of Object.keys(report.shafts).sort()) {
      const { kind, stops } = report.shafts[shaft];
      const ends = stops
        .map((stop) => buildEnd(layerByKey.get(stop.deck)!, stop.x, stop.y, sizes.get(shaft) ?? DEFAULT_SHAFT_SIZE, dimByStop.get(stop.deck)?.get(shaft) === true, projection, rotationOffset))
        .sort((a, b) => a.level - b.level || (a.layerKey < b.layerKey ? -1 : a.layerKey > b.layerKey ? 1 : 0));
      const shaftColumns: ShaftColumn[] = [];
      for (let i = 0; i + 1 < ends.length; i++) {
        const lo = ends[i];
        const hi = ends[i + 1];
        shaftColumns.push({
          key: `${shaft}|${lo.layerKey}|${hi.layerKey}`,
          shaft,
          kind,
          lo,
          hi,
          dim: lo.dim || hi.dim,
          full: isActiveEnd(lo) || isActiveEnd(hi),
          below: columnBelow(hi),
        });
      }
      // D-07: a shaft that runs on past the window ends at the outermost drawn deck, flat.
      const flagged = sides.get(shaft);
      const bottom = ends[0];
      const top = ends[ends.length - 1];
      if (flagged?.has('down') && outerBottom && bottom.level > outerBottom.level) {
        shaftColumns.unshift(clipColumn(shaft, kind, virtualEnd(bottom, outerBottom), bottom));
      }
      if (flagged?.has('up') && outerTop && top.level < outerTop.level) {
        shaftColumns.push(clipColumn(shaft, kind, top, virtualEnd(top, outerTop)));
      }
      for (const end of ends) {
        const touching = shaftColumns.filter((column) => column.lo === end || column.hi === end);
        caps.push({
          key: `${shaft}|${end.layerKey}`,
          shaft,
          kind,
          end,
          columnKeys: touching.map((column) => column.key),
          dim: end.dim,
          full: isActiveEnd(end) || touching.some((column) => column.full),
          below: activeLevel !== undefined && end.level < activeLevel,
        });
      }
      columns.push(...shaftColumns);
    }
    // G8: faint first, so the active shaft paints over the faint ones (sort is stable).
    columns.sort((a, b) => Number(a.full) - Number(b.full));
    caps.sort((a, b) => Number(a.full) - Number(b.full));
    return columns.length === 0 ? EMPTY_SHAFT_MODEL : { columns, caps };
  } catch {
    // The model sits on the render path: a hostile payload must never blank the map (T-36-14).
    return EMPTY_SHAFT_MODEL;
  }
}

/**
 * How active a layer is, from its live opacity: 1 at the active layer (opacity 1), 0 at
 * `ACTIVENESS_FLOOR` (the plus or minus 1 ghost) or below, linear between. Emphasis therefore
 * follows the live layer opacities during a slide with no extra state.
 */
function activeness(values: ShaftLayerValues | undefined): number {
  if (!values) return 0;
  return Math.min(1, Math.max(0, (values.opacity - ACTIVENESS_FLOOR) / (1 - ACTIVENESS_FLOOR)));
}

/** A clip column's virtual end is never active: it has no stop, so it never takes emphasis. Activeness drives emphasis only, never geometry. */
const endActiveness = (end: ShaftEnd, values: Record<string, ShaftLayerValues>) =>
  end.virtual ? 0 : activeness(values[end.layerKey]);

/** Emphasis of a column: faint (0.5) when neither end is active, 1 when one is (UI-SPEC G7). */
function columnEmphasis(column: ShaftColumn, values: Record<string, ShaftLayerValues>): number {
  const a = Math.max(endActiveness(column.lo, values), endActiveness(column.hi, values));
  return SHAFT_FAINT_FACTOR + (1 - SHAFT_FAINT_FACTOR) * a;
}

/** A column whose layer has no live values: every node keeps its points and is fully transparent. */
const HIDDEN_COLUMN: ShaftColumnFrame = {
  points: null,
  fillOpacity: 0,
  faces: { left: null, right: null, top: null },
  edges: null,
  backEdges: null,
  litOpacity: 0,
  shadeOpacity: 0,
  topOpacity: 0,
  edgeOpacity: 0,
  backEdgeOpacity: 0,
};

/**
 * The polygon points and opacities of every node for the given live layer values.
 *
 * A layer missing from `values` hides every node that touches it: zero opacity and null
 * points (unchanged). A clip column's virtual end is never active, so it takes no emphasis,
 * but its layer's fade still applies. A column is the prism of the D-09 amendment: both faces
 * take the LOWER end's corner offsets at the lower stop's x, each placed on its own end's plane
 * centre line (`cy` plus the layer's live `y`), so a changed plane offset moves only that end's
 * vertices (D-14). A clip column keeps the prism at its real end and a flat edge at the virtual
 * end's plane centre line. Column opacity is `SHAFT_COLUMN_OPACITY` times emphasis times the
 * smaller layer fade; a ghost cap is solid at `(1 - a)` times the larger emphasis of its columns
 * times fade, the active cap an outline at `a` times fade (G4, G5, G7). A dim column or cap (a
 * GM-only hidden room) is scaled by `SHAFT_DIM_FACTOR`. Each column also gets cube shading (UAT
 * 2026-11-29): its left and right side faces (the lower end's left, bottom and right corners), its
 * top face (none at a clip column's flat top), front edges and the back edges seen through it, at
 * the `SHAFT_LIT_OPACITY` ... `SHAFT_BACK_EDGE_OPACITY` fractions of the same multiplier.
 */
export function shaftFrame(model: ShaftModel, values: Record<string, ShaftLayerValues>): ShaftFrame {
  const columns: Record<string, ShaftColumnFrame> = {};
  const emphasis: Record<string, number> = {};
  for (const column of model.columns) {
    emphasis[column.key] = columnEmphasis(column, values);
    const loV = values[column.lo.layerKey];
    const hiV = values[column.hi.layerKey];
    if (!loV || !hiV) {
      columns[column.key] = HIDDEN_COLUMN;
      continue;
    }
    const loY = column.lo.cy + loV.y;
    const hiY = column.hi.cy + hiV.y;
    // Both faces are the LOWER end's footprint corners (x kept, y relative to its centre), each placed
    // on its own plane's centre line, so the sides stay vertical (G1) and a plane move shifts one face.
    // A virtual end is a copy of the real end, so a clip column's real face is the same shape either way.
    const { lo } = column;
    const at = (corner: ShaftPoint, planeY: number): ShaftPoint => ({ x: corner.x, y: planeY + (corner.y - lo.cy) });
    const flat = (corner: ShaftPoint, planeY: number): ShaftPoint => ({ x: corner.x, y: planeY });
    let polygon: ShaftPoint[];
    if (column.hi.virtual) {
      // Clip going up: a flat top edge on the virtual plane, the real end's right, bottom and left below it.
      polygon = [flat(lo.left, hiY), flat(lo.right, hiY), at(lo.right, loY), at(lo.bottom, loY), at(lo.left, loY)];
    } else if (column.lo.virtual) {
      // Clip going down: the real end's top and right corners above a flat bottom edge on the virtual plane.
      polygon = [at(lo.top, hiY), at(lo.right, hiY), flat(lo.right, loY), flat(lo.left, loY), at(lo.left, hiY)];
    } else {
      polygon = [at(lo.top, hiY), at(lo.right, hiY), at(lo.right, loY), at(lo.bottom, loY), at(lo.left, loY), at(lo.left, hiY)];
    }
    // Cube faces and edges: each end is the prism face (its own plane) or, for a virtual end, flat.
    const up = (corner: ShaftPoint) => (column.hi.virtual ? flat(corner, hiY) : at(corner, hiY));
    const down = (corner: ShaftPoint) => (column.lo.virtual ? flat(corner, loY) : at(corner, loY));
    const front = [
      polyline([up(lo.left), down(lo.left)]),
      polyline([up(lo.bottom), down(lo.bottom)]),
      polyline([up(lo.right), down(lo.right)]),
      column.hi.virtual
        ? polyline([up(lo.left), up(lo.right)])
        : polyline([up(lo.left), up(lo.top), up(lo.right), up(lo.bottom), up(lo.left)]),
    ];
    if (!column.lo.virtual) front.push(polyline([down(lo.left), down(lo.bottom), down(lo.right)]));
    const back = [polyline([up(lo.top), down(lo.top)])];
    if (!column.lo.virtual) back.push(polyline([down(lo.left), down(lo.top), down(lo.right)]));
    const k = emphasis[column.key] * Math.min(loV.fade, hiV.fade) * (column.dim ? SHAFT_DIM_FACTOR : 1);
    columns[column.key] = {
      points: pointsString(polygon),
      fillOpacity: SHAFT_COLUMN_OPACITY * k,
      faces: {
        left: pointsString([up(lo.left), up(lo.bottom), down(lo.bottom), down(lo.left)]),
        right: pointsString([up(lo.bottom), up(lo.right), down(lo.right), down(lo.bottom)]),
        top: column.hi.virtual ? null : pointsString([up(lo.top), up(lo.right), up(lo.bottom), up(lo.left)]),
      },
      edges: front.join(' '),
      backEdges: back.join(' '),
      litOpacity: SHAFT_LIT_OPACITY * k,
      shadeOpacity: SHAFT_SHADE_OPACITY * k,
      topOpacity: column.hi.virtual ? 0 : SHAFT_TOP_OPACITY * k,
      edgeOpacity: SHAFT_EDGE_OPACITY * k,
      backEdgeOpacity: SHAFT_BACK_EDGE_OPACITY * k,
    };
  }

  const caps: Record<string, ShaftCapFrame> = {};
  for (const cap of model.caps) {
    const v = values[cap.end.layerKey];
    if (!v) {
      caps[cap.key] = { points: null, solidOpacity: 0, outlineOpacity: 0 };
      continue;
    }
    const a = activeness(v);
    const strongest = Math.max(...cap.columnKeys.map((k) => emphasis[k] ?? 0));
    const dim = cap.dim ? SHAFT_DIM_FACTOR : 1;
    caps[cap.key] = {
      points: pointsString(cap.end.corners.map((p) => ({ x: p.x, y: p.y + v.y }))),
      solidOpacity: (1 - a) * strongest * v.fade * dim,
      outlineOpacity: a * v.fade * dim,
    };
  }
  return { columns, caps };
}

/** The live values of a stack at rest: each layer's slot offset and ghost opacity, fully faded in. */
export function restFrameValues(
  layers: readonly { key: string; slot: number }[],
  stepY: number,
): Record<string, ShaftLayerValues> {
  const values: Record<string, ShaftLayerValues> = {};
  for (const layer of layers) values[layer.key] = { ...restValues(layer.slot, stepY), fade: 1 };
  return values;
}
