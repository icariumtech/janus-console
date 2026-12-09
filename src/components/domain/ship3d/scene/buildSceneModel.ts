/**
 * buildSceneModel — the pure, viewer-aware scene model (Phase 38, D-09).
 *
 * Input: a `SceneInput` and who is looking. Output: plain data (outline rings, numbers, strings), no meshes and
 * no DOM, so every rule here is testable headless. The renderer (plan 11) turns each node into a mesh; the generators (`generate/`) turn a
 * node's geometry fields into vertices.
 *
 * - The ship centre is always the server's `grid_center` (D-10). Without one there is nothing to centre on, so
 *   the model has zero nodes.
 * - The fault gate (`sceneFault`) runs first: a stamped flag on a held deck, or the same rotation and door checks
 *   as 2D over every deck held, gives zero nodes and a fault marker for every viewer (D-02, D-12, D-13, D-17).
 * - A player never receives a hidden room, or a door whose rooms are all hidden, and a door never names a hidden
 *   neighbour. The GM keeps them, flagged `revealed: false` (D-09).
 * - One deck plate per deck with at least one outline: a player's outlines come from revealed rooms only, so the
 *   plate never outlines a hidden room (D-16). One hull shell per hull deck, merged shared plus deck hull (D-05).
 * - Decks stack at (level - lowestLevel) * deckSpacing; the levels come from the location-wide list, never from
 *   the viewer's window, so player and GM stacks align.
 * - Room nodes carry geometry fields only, never a name or description, and the accent of that room only.
 *   The raw accents mapping is never stored.
 * - Rotation is never baked into vertices: `rotationDeg` is applied once at the ship root (D-01).
 * - The optional third argument `{ quiet: true }` silences every warning and error on this path for a caller that
 *   only probes the model (`drawableOf`, review IN-01); it never changes the model or its key.
 */
import { isRevealed } from '@/components/domain/hologram/hologramStyle';
import { normalizeDoorsLenient } from '@/components/domain/encounter/doors/doorNormalizer';
import type { GridRoom } from '@/types/encounterMap';
import { normalizedRotation } from './deckRotation';
import { hullShellOutlines, hullShellRange } from './generate/hull';
import { roomOutlines, type Outline } from './generate/shapes';
import { sceneFault, type SceneFault } from './sceneFault';
import { sceneLogFor, type SceneBuildOptions } from './sceneLog';
import {
  JANUS_TYPES,
  deckFloorY,
  resolveDeckSpacing,
  type Centre,
  type DoorStatus,
} from './contract';
import { geometryKey } from './geometryKey';
import type { SceneInput, Viewer } from './sceneInput';

export type { SceneFault, SceneBuildOptions };

/** The userData keys `styleFor`, `roomsOf` and `isRevealed` read, so glb and generated nodes share one style table. */
export interface SceneNodeUserData {
  janus_type: string;
  deck_id: string;
  room_id?: string;
  door_id?: string;
  /** Door only: comma-separated room ids, as the glb extras carry them. */
  rooms?: string;
  door_type?: string;
  accent?: string;
}

/** The geometry-defining fields of a room (the whole of what a generator needs). */
export interface SceneRoomGeometry {
  rects?: { x: number; y: number; w: number; h: number; chamfer?: number }[];
  polygon?: [number, number][];
  holes?: [number, number][][];
  circle?: { cx: number; cy: number; r: number };
}

export interface SceneRoomNode {
  kind: 'room';
  id: string;
  /** World Y of this deck's floor. */
  floorY: number;
  revealed: boolean;
  userData: SceneNodeUserData;
  geometry: SceneRoomGeometry;
}

export interface SceneDoorNode {
  kind: 'door';
  id: string;
  floorY: number;
  revealed: boolean;
  userData: SceneNodeUserData;
  /** Door centre in grid coordinates, slot angle in degrees, width in cells. */
  x: number;
  y: number;
  angle: number;
  width: number;
  /** Drives the door colour; not part of the geometry key. */
  status: DoorStatus;
}

/** The flat slab under a deck's rooms. A player's outlines come from revealed rooms only (D-16). */
export interface SceneDeckPlateNode {
  kind: 'deck_floor';
  id: string;
  floorY: number;
  revealed: boolean;
  userData: SceneNodeUserData;
  outlines: Outline[];
}

/** One deck's default hull shell: the merged hull outlines standing from `y0` to `y1` (D-05). */
export interface SceneHullNode {
  kind: 'hull';
  id: string;
  floorY: number;
  revealed: boolean;
  userData: SceneNodeUserData;
  outlines: Outline[];
  y0: number;
  y1: number;
}

export type SceneNode = SceneRoomNode | SceneDoorNode | SceneDeckPlateNode | SceneHullNode;

export interface SceneModel {
  /** Ship-root rotation in degrees: the shared validated rotation of the decks, 0 when none is set. */
  rotationDeg: number;
  /** Null exactly when the server sent no usable centre (the model then has zero nodes). */
  centre: Centre | null;
  deckSpacing: number;
  lowestLevel: number;
  /** Height of the whole deck stack: (maxLevel - lowestLevel + 1) * deckSpacing. 0 for a model with no stack. */
  stackHeight: number;
  nodes: SceneNode[];
  /**
   * What the camera frames: the outlines of EVERY room of the drawn decks (hidden ones too, for a player) and the
   * hulls, plus the floor height of the first deck. Fog never changes it, so revealing or hiding a room cannot move
   * the ship. Not part of `key`: it follows the same inputs as the nodes and only ever widens the reveal-independent
   * footprint. Client-side framing only; nothing here is drawn.
   */
  frame?: { outlines: Outline[]; floorY: number };
  /** Set when a structural fault stopped the model; null otherwise. */
  fault: SceneFault | null;
  /**
   * Content fingerprint of the geometry-defining fields and the room accent (the accent is baked into a part's
   * colour at build time). Never covers `revealed` or door status, which update in place.
   */
  key: string;
}

function roomGeometry(room: GridRoom): SceneRoomGeometry {
  const geometry: SceneRoomGeometry = {};
  if (room.rects) geometry.rects = room.rects.map((r) => ({ ...r }));
  if (room.polygon) geometry.polygon = room.polygon.map(([x, y]) => [x, y] as [number, number]);
  if (room.holes) geometry.holes = room.holes.map((h) => h.map(([x, y]) => [x, y] as [number, number]));
  if (room.circle) geometry.circle = { ...room.circle };
  return geometry;
}

export function nodeGeometryKeyPart(node: SceneNode): unknown {
  if (node.kind === 'room') {
    // The accent is baked into the part colour at build time, so it belongs to the key (WR-04, D-09).
    return { kind: node.kind, id: node.id, floorY: node.floorY, geometry: node.geometry, accent: node.userData.accent };
  }
  if (node.kind === 'deck_floor') return { kind: node.kind, id: node.id, floorY: node.floorY, outlines: node.outlines };
  if (node.kind === 'hull') {
    return { kind: node.kind, id: node.id, y0: node.y0, y1: node.y1, outlines: node.outlines };
  }
  return {
    kind: node.kind,
    id: node.id,
    floorY: node.floorY,
    x: node.x,
    y: node.y,
    angle: node.angle,
    width: node.width,
    type: node.userData.door_type,
  };
}

function finish(model: Omit<SceneModel, 'key'>): SceneModel {
  const key = geometryKey({
    centre: model.centre,
    deckSpacing: model.deckSpacing,
    rotationDeg: model.rotationDeg,
    stackHeight: model.stackHeight,
    nodes: model.nodes.map(nodeGeometryKeyPart),
  });
  return { ...model, key };
}

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** The ship-root rotation: the first valid deck rotation (every deck shares one when there is no fault), else 0. */
function sharedRotation(decks: { rotation: unknown }[], hullDecks: { rotation: unknown }[]): number {
  for (const deck of [...decks, ...hullDecks]) {
    const rotation = normalizedRotation(deck.rotation);
    if (rotation !== null) return rotation;
  }
  return 0;
}

/** Sorted distinct levels of the location: the manifest list, else the levels of the decks the input holds. */
function distinctLevels(input: SceneInput, decks: { level: unknown }[], hullDecks: { level: unknown }[]): number[] {
  const listed = Array.isArray(input.levels) ? input.levels.filter(finite) : [];
  const levels = listed.length > 0 ? listed : [...decks, ...hullDecks].map((d) => d.level).filter(finite);
  return [...new Set(levels)].sort((a, b) => a - b);
}

/**
 * Build the model for one viewer. Order of the checks: the structural-fault gate first (it needs no centre),
 * then a missing centre or no deck at all (zero nodes, no fault), then the nodes.
 */
export function buildSceneModel(input: SceneInput, viewer: Viewer, options: SceneBuildOptions = {}): SceneModel {
  const log = sceneLogFor(options);
  const { settings, roomVisibility } = input;
  const decks = (Array.isArray(input.decks) ? input.decks : []).filter(isObj) as unknown as SceneInput['decks'];
  const hullDecks = (Array.isArray(input.hullDecks) ? input.hullDecks : []).filter(isObj) as unknown as SceneInput['hullDecks'];
  const deckSpacing = resolveDeckSpacing(settings.deckSpacing, log);
  const levels = distinctLevels(input, decks, hullDecks);
  const lowestLevel = levels.length > 0 ? levels[0] : 0;
  const maxLevel = levels.length > 0 ? levels[levels.length - 1] : 0;
  const rotationDeg = sharedRotation(decks, hullDecks);
  const centre: Centre | null = settings.gridCenter ? { cx: settings.gridCenter[0], cy: settings.gridCenter[1] } : null;
  const empty = {
    rotationDeg,
    centre,
    deckSpacing,
    lowestLevel,
    stackHeight: 0,
    nodes: [] as SceneNode[],
    frame: { outlines: [] as Outline[], floorY: 0 },
    fault: null,
  };

  const fault = sceneFault(input, log);
  if (fault) return finish({ ...empty, fault });
  if (!centre || (decks.length === 0 && hullDecks.length === 0)) return finish(empty);

  const player = viewer.kind === 'player';
  const nodes: SceneNode[] = [];
  const frameOutlines: Outline[] = [];
  let frameFloorY: number | null = null;

  for (const deck of decks) {
    if (!finite(deck.level)) continue;
    const floorY = deckFloorY(deck.level, lowestLevel, deckSpacing);
    frameFloorY ??= floorY;
    const plateOutlines: Outline[] = [];

    for (const room of Array.isArray(deck.rooms) ? deck.rooms : []) {
      if (!isObj(room) || typeof room.id !== 'string') continue;
      const userData: SceneNodeUserData = {
        janus_type: room.type === 'corridor' ? JANUS_TYPES.corridor : JANUS_TYPES.room,
        room_id: room.id,
        deck_id: deck.id,
      };
      const accent = settings.accents[room.id];
      if (accent !== undefined) userData.accent = accent;
      const revealed = isRevealed(userData, roomVisibility);
      const geometry = roomGeometry(room);
      frameOutlines.push(...roomOutlines({ id: room.id, geometry }, log));
      if (player && !revealed) continue;
      nodes.push({ kind: 'room', id: room.id, floorY, revealed, userData, geometry });
      // D-16: a player's plate is the footprint of revealed rooms only; the GM plate uses every room.
      plateOutlines.push(...roomOutlines({ id: room.id, geometry }, log));
    }

    const { doors, dropped } = normalizeDoorsLenient(Array.isArray(deck.doors) ? deck.doors : [], deck.rooms ?? []);
    if (dropped.length > 0) {
      log.warn(`ship3d: dropped ${dropped.length} door(s) on deck ${deck.id}: ${dropped.map((d) => d.label).join(', ')}`);
    }
    for (const door of doors) {
      const roomIds = [door.roomA, door.roomB].filter((id): id is string => id !== null);
      const userData: SceneNodeUserData = {
        janus_type: JANUS_TYPES.door,
        door_id: door.id,
        rooms: roomIds.join(','),
        door_type: door.type,
        deck_id: deck.id,
      };
      const revealed = isRevealed(userData, roomVisibility);
      if (player && !revealed) continue;
      // A player's door never names a hidden neighbour: only revealed room ids stay in `rooms`.
      if (player) userData.rooms = roomIds.filter((id) => roomVisibility[id] !== false).join(',');
      nodes.push({
        kind: 'door',
        id: door.id,
        floorY,
        revealed,
        userData,
        x: door.x,
        y: door.y,
        angle: door.angle,
        width: door.width,
        status: door.status,
      });
    }

    if (plateOutlines.length > 0) {
      nodes.push({
        kind: 'deck_floor',
        id: `deck_floor:${deck.id}`,
        floorY,
        revealed: true,
        userData: { janus_type: JANUS_TYPES.deckFloor, deck_id: deck.id },
        outlines: plateOutlines,
      });
    }
  }

  // Hull shells never carry fog: one per deck of the location, from the shared hull plus that deck's own (D-05).
  for (const hullDeck of hullDecks) {
    if (!finite(hullDeck.level)) continue;
    const outlines = hullShellOutlines(input.sharedHull, hullDeck.hull, log);
    if (outlines.length === 0) continue;
    const { y0, y1 } = hullShellRange(hullDeck.level, levels, lowestLevel, deckSpacing);
    frameOutlines.push(...outlines);
    nodes.push({
      kind: 'hull',
      id: `hull:${hullDeck.id}`,
      floorY: y0,
      revealed: true,
      userData: { janus_type: JANUS_TYPES.hull, deck_id: hullDeck.id },
      outlines,
      y0,
      y1,
    });
  }

  const stackHeight = levels.length > 0 ? (maxLevel - lowestLevel + 1) * deckSpacing : 0;
  return finish({ ...empty, stackHeight, nodes, frame: { outlines: frameOutlines, floorY: frameFloorY ?? 0 } });
}
