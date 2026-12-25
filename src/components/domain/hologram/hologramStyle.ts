/**
 * hologramStyle — pure mapping from a ship model node's glTF extras to its
 * hologram look (color, fill opacity, edge strength), using the encounter-map
 * palette so the 3D view reads as the same system as the 2D map.
 *
 * Extras come from the ship.blend via tools/blender/export_ship.py (see tools/blender/README.md):
 * janus_type, accent, door_type, rooms, deck_id, room_id, edge_style, edge_angle.
 */
import { COLORS, CONNECTION_STYLES } from '../encounter/renderer/mapColors';
import type { DoorStatus, DoorStatusState, RoomVisibilityState } from '../../../types/encounterMap';

export interface HoloExtras {
  janus_type?: string;
  accent?: string;
  room_id?: string;
  deck_id?: string;
  door_id?: string;
  door_type?: string;
  rooms?: string;
  /** 'none' = no crease outlines (smooth curved parts, where a fixed crease angle leaves
   *  broken fragments; the fresnel rim outlines them). Default: crease outlines. */
  edge_style?: string;
  /** Crease angle in degrees for this node's outlines. Low values (e.g. 1) suit flat-panelled
   *  hard-surface hulls: every real crease is outlined, coplanar faces are not. */
  edge_angle?: number;
}

/** Default crease angle for outlines (degrees). */
export const DEFAULT_EDGE_ANGLE = 20;

export interface HoloStyle {
  color: string;
  /** Base fill opacity of the see-through surface. */
  fill: number;
  /** Multiplier on the edge-line color (values > 1 feed bloom). */
  edge: number;
}

const ACCENT_COLORS: Record<string, string> = {
  amber: COLORS.amberBright,
  hazard: COLORS.hazard,
  corridor: COLORS.teal,
  room: '#7aa5a5',
};

/** Dim of a room node the viewer may not see (GM only). */
export const HIDDEN_ROOM_DIM = 0.22;
/** Dim of a node that sits on a deck other than the current one. */
export const OTHER_DECK_DIM = 0.3;

/**
 * The one dim rule shared by the glb and generated renderers: a hidden room and another deck each dim a node,
 * and the two multiply.
 */
export function nodeDim({ revealed, otherDeck }: { revealed: boolean; otherDeck: boolean }): number {
  return (revealed ? 1 : HIDDEN_ROOM_DIM) * (otherDeck ? OTHER_DECK_DIM : 1);
}

/**
 * Door statuses drawn in the hazard colour: a subset of DOOR_STATUSES (D-05, D-07). LOCKED is not one of them:
 * it follows the 2D amber (Phase 39 D-08, D-R5), so a locked door reads as a deliberate lock, not as damage.
 */
export const DOOR_ALERT_STATUSES: ReadonlySet<DoorStatus> = new Set<DoorStatus>(['SEALED', 'DAMAGED']);

/** Style for a node, or null when the node is not drawn (unknown type). */
export function styleFor(extras: HoloExtras, doorStatus: DoorStatusState = {}): HoloStyle | null {
  switch (extras.janus_type) {
    case 'hull':
      return { color: COLORS.teal, fill: 0.05, edge: 1.4 };
    case 'hull_cap': // faint top and bottom cap of a generated hull shell (D-06): fill only, no edge line
      return { color: COLORS.teal, fill: 0.02, edge: 0 };
    case 'deck_floor':
      return { color: COLORS.hullFill, fill: 0.35, edge: 0.5 };
    case 'engine':
      return { color: COLORS.teal, fill: 0.06, edge: 1.2 };
    case 'outline': // explicit panel lines of a hull/engine (drawn as lines, fill unused)
      return { color: COLORS.teal, fill: 0, edge: 1.4 };
    case 'engine_glow':
      return { color: COLORS.amberBright, fill: 0.6, edge: 3.0 };
    case 'corridor':
      return { color: ACCENT_COLORS.corridor, fill: 0.05, edge: 0.9 };
    case 'room': {
      const color = ACCENT_COLORS[extras.accent ?? 'room'] ?? ACCENT_COLORS.room;
      const accented = extras.accent === 'amber' || extras.accent === 'hazard';
      return { color, fill: accented ? 0.1 : 0.06, edge: accented ? 2.2 : 1.5 };
    }
    case 'door': {
      const status = extras.door_id ? doorStatus[extras.door_id] : undefined;
      if (status && DOOR_ALERT_STATUSES.has(status)) return { color: COLORS.hazard, fill: 0.35, edge: 2.4 };
      if (status === 'LOCKED') return { color: COLORS.amber, fill: 0.35, edge: 2.4 };
      const typeColor = CONNECTION_STYLES[extras.door_type ?? 'standard']?.doorFill ?? COLORS.teal;
      return { color: typeColor === COLORS.teal ? '#7aa5a5' : typeColor, fill: status === 'OPEN' ? 0.08 : 0.25, edge: 1.8 };
    }
    default:
      return null;
  }
}

/** Crease angle (degrees) for a node's EdgesGeometry outlines, or null for no outlines. */
export function edgeAngle(extras: HoloExtras): number | null {
  if (extras.edge_style === 'none') return null;
  const a = Number(extras.edge_angle);
  return Number.isFinite(a) && a > 0 ? a : DEFAULT_EDGE_ANGLE;
}

/** Room ids a node depends on for player visibility ([] = always visible). */
export function roomsOf(extras: HoloExtras): string[] {
  if (extras.janus_type === 'room' || extras.janus_type === 'corridor') return extras.room_id ? [extras.room_id] : [];
  if (extras.janus_type === 'door') return (extras.rooms ?? '').split(',').filter(Boolean);
  return [];
}

/**
 * Same rule as the 2D map: a room is visible unless explicitly hidden, and a
 * door is visible when at least one of its rooms is visible.
 */
export function isRevealed(extras: HoloExtras, roomVisibility: RoomVisibilityState = {}): boolean {
  const rooms = roomsOf(extras);
  return rooms.length === 0 || rooms.some((id) => roomVisibility[id] !== false);
}
