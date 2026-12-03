/**
 * Scene contract — the one pure module that owns how a deckplan becomes a 3D scene (Phase 38, D-01).
 *
 * Every number here mirrors the Blender pipeline (tools/blender/deckplan_to_blend.py and holo_lib.py);
 * plan 08 pins each one against the Blender text. Nothing in this file touches three.js, React or the DOM.
 *
 * Space: grid x right, grid y down. World X = x - cx, world Z = y - cy, world Y is height.
 * Rotation is never baked into vertices: the model carries rotation degrees and the ship root rotates once.
 */

// The one TypeScript list of door statuses lives in encounterMap.ts (D-07); re-export, never copy.
export { DOOR_STATUSES } from '@/types/encounterMap';
export type { DoorStatus } from '@/types/encounterMap';

/** deckplan_to_blend.py `OVR.get('deck_spacing', 3.2)`: floor-to-floor height. */
export const DEFAULT_DECK_SPACING = 3.2;
/** deckplan_to_blend.py FLOOR_T: deck plate thickness (below the deck's Y). */
export const FLOOR_T = 0.08;
/** deckplan_to_blend.py ROOM_T: room floor slab thickness (above the deck's Y). */
export const ROOM_T = 0.12;
/** deckplan_to_blend.py DOOR_H and DOOR_T: the low door bar across a doorway. */
export const DOOR_H = 0.3;
export const DOOR_T = 0.35;
/** holo_lib.py CIRCLE_SEGS: tessellation of a circular room or hull. */
export const CIRCLE_SEGMENTS = 48;

/** Ship centre in grid units; always the server's `model_settings.grid_center` (D-10). */
export interface Centre {
  cx: number;
  cy: number;
}

/** Node vocabulary: the `janus_type` values a generated node carries (same words as the glb extras). */
export const JANUS_TYPES = {
  room: 'room',
  corridor: 'corridor',
  door: 'door',
  hull: 'hull',
  hullCap: 'hull_cap',
  deckFloor: 'deck_floor',
} as const;

export type JanusType = (typeof JANUS_TYPES)[keyof typeof JANUS_TYPES];

/** The userData keys `styleFor`, `roomsOf` and `isRevealed` read (hologramStyle.ts), shared by both render paths. */
export const USERDATA_KEYS = [
  'janus_type',
  'accent',
  'room_id',
  'deck_id',
  'door_id',
  'door_type',
  'rooms',
  'edge_style',
  'edge_angle',
] as const;

/** Grid (x right, y down) to world [X, Z]. */
export function gridToWorld(x: number, y: number, centre: Centre): [number, number] {
  return [x - centre.cx, y - centre.cy];
}

/** Height of a deck's floor: the same rule as deckplan_to_blend.py `deck_z`. */
export function deckFloorY(level: number, lowestLevel: number, deckSpacing: number = DEFAULT_DECK_SPACING): number {
  return (level - lowestLevel) * deckSpacing;
}

/**
 * Ship-root `rotation.y` in radians for a deck rotation in degrees. The sign is derived from the 2D
 * projection and pinned by the goldens at 90 and 270 (plan 08).
 */
export function shipRootRotationY(degrees: number): number {
  return (-degrees * Math.PI) / 180;
}

/**
 * Floor-to-floor spacing from the payload. A finite number above zero is used as given; an absent value is
 * the normal case and gets the default silently; anything else gets the default and exactly one console.warn.
 * Never a fault (D-11).
 */
export function resolveDeckSpacing(raw: unknown): number {
  if (raw === undefined) return DEFAULT_DECK_SPACING;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  console.warn(`ship3d: ignoring invalid deck_spacing ${String(raw)}; using ${DEFAULT_DECK_SPACING}`);
  return DEFAULT_DECK_SPACING;
}
