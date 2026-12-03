/**
 * buildSceneModel — the pure, viewer-aware scene model (Phase 38, D-09).
 *
 * Input: a `SceneInput` and who is looking. Output: plain data, no three.js and no DOM, so every rule here is
 * testable headless. The renderer (plan 11) turns each node into a mesh; the generators (`generate/`) turn a
 * node's geometry fields into vertices.
 *
 * - The ship centre is always the server's `grid_center` (D-10). Without one there is nothing to centre on, so
 *   the model has zero nodes.
 * - A structural-fault flag on the deck the viewer holds gives zero nodes and a fault marker: a single-deck
 *   player display of a faulty deckplan can never be drawn in 3D (D-02, D-13, D-17).
 * - A player never receives a hidden room, or a door whose rooms are all hidden. The GM keeps them, flagged
 *   `revealed: false` (D-09).
 * - Room nodes carry geometry fields only, never a name or description, and the accent of that room only.
 *   The raw accents mapping is never stored.
 * - Rotation is never baked into vertices: `rotationDeg` is applied once at the ship root (D-01).
 */
import { isRevealed } from '@/components/domain/hologram/hologramStyle';
import { normalizeDoorsLenient } from '@/components/domain/encounter/doors/doorNormalizer';
import type { GridRoom } from '@/types/encounterMap';
import {
  JANUS_TYPES,
  deckFloorY,
  resolveDeckSpacing,
  type Centre,
  type DoorStatus,
} from './contract';
import { geometryKey } from './geometryKey';
import type { SceneInput, Viewer } from './sceneInput';
import type { Outline } from './generate/shapes';

/** Which structural fault stopped the model (flags only, never a room or door name). */
export interface SceneFault {
  rotation: boolean;
  door: boolean;
}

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
  /** Ship-root rotation in degrees. Plan 10 replaces this with the shared, validated rotation. */
  rotationDeg: number;
  /** Null exactly when the server sent no usable centre (the model then has zero nodes). */
  centre: Centre | null;
  deckSpacing: number;
  lowestLevel: number;
  /** Height of the whole deck stack: (maxLevel - lowestLevel + 1) * deckSpacing. 0 for a model with no stack. */
  stackHeight: number;
  nodes: SceneNode[];
  /** Set when a structural fault stopped the model; null otherwise. */
  fault: SceneFault | null;
  /** Content fingerprint of the geometry-defining fields (never of `revealed` or door status). */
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

function nodeGeometryKeyPart(node: SceneNode): unknown {
  if (node.kind === 'room') return { kind: node.kind, id: node.id, floorY: node.floorY, geometry: node.geometry };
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
    nodes: model.nodes.map(nodeGeometryKeyPart),
  });
  return { ...model, key };
}

export function buildSceneModel(input: SceneInput, viewer: Viewer): SceneModel {
  const { settings, faultFlags, roomVisibility } = input;
  const deck = input.decks[0] ?? { id: '', level: 0, rotation: undefined, rooms: [], doors: [] };
  const deckSpacing = resolveDeckSpacing(settings.deckSpacing);
  const lowestLevel = Math.min(deck.level, ...input.levels);
  const rotationDeg = typeof deck.rotation === 'number' && Number.isFinite(deck.rotation) ? deck.rotation : 0;
  const empty = { rotationDeg, deckSpacing, lowestLevel, stackHeight: 0, nodes: [] as SceneNode[] };

  if (faultFlags.rotation || faultFlags.door) {
    return finish({
      ...empty,
      centre: settings.gridCenter ? { cx: settings.gridCenter[0], cy: settings.gridCenter[1] } : null,
      fault: { rotation: faultFlags.rotation, door: faultFlags.door },
    });
  }
  if (!settings.gridCenter) return finish({ ...empty, centre: null, fault: null });

  const centre: Centre = { cx: settings.gridCenter[0], cy: settings.gridCenter[1] };
  const floorY = deckFloorY(deck.level, lowestLevel, deckSpacing);
  const player = viewer.kind === 'player';
  const nodes: SceneNode[] = [];

  for (const room of deck.rooms) {
    const userData: SceneNodeUserData = {
      janus_type: room.type === 'corridor' ? JANUS_TYPES.corridor : JANUS_TYPES.room,
      room_id: room.id,
      deck_id: deck.id,
    };
    const accent = settings.accents[room.id];
    if (accent !== undefined) userData.accent = accent;
    const revealed = isRevealed(userData, roomVisibility);
    if (player && !revealed) continue;
    nodes.push({ kind: 'room', id: room.id, floorY, revealed, userData, geometry: roomGeometry(room) });
  }

  for (const door of normalizeDoorsLenient(deck.doors, deck.rooms).doors) {
    const userData: SceneNodeUserData = {
      janus_type: JANUS_TYPES.door,
      door_id: door.id,
      rooms: [door.roomA, door.roomB].filter((id): id is string => id !== null).join(','),
      door_type: door.type,
      deck_id: deck.id,
    };
    const revealed = isRevealed(userData, roomVisibility);
    if (player && !revealed) continue;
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

  return finish({ ...empty, centre, nodes, fault: null });
}
