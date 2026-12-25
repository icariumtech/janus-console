/**
 * buildEncounterContent — the encounter view's draw content as a few merged meshes (Phase 39 plan 07, D-06, D-12).
 *
 * Pure three.js, no React. Every SETTLED room slab, outline, wall and door bar is merged into one mesh per style
 * bucket (colour, fill, edge and dim), so a whole deck stays inside the phone draw-call budget (VIEW-08). Only a
 * room that is mid-animation becomes its own `TransientRoom` (slab, outline and walls scaling about the floor);
 * a pending reveal is not drawn yet, and a pending hide stays in the settled merge until it starts.
 *
 * Fog is decided here, before any geometry exists (T-39-15): once rooms are merged, a hidden one cannot be told
 * apart from the rest. A player's content holds only the model's rooms plus explicitly retained hiding rooms,
 * and a retained room is drawn only while its animation entry is running. The GM draws every room, hidden ones as
 * ghost buckets at HIDDEN_ROOM_DIM, never animated and never retained.
 *
 * Per-node geometry comes from the `NodeGeometryCache` (built once per geometry key) and is never disposed here;
 * `dispose()` releases only what this build created: merged geometries, materials and the plate parts.
 * Plates and hull shells keep the Phase 38 `buildParts` path unchanged and are returned beside the root.
 */
import * as THREE from 'three';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import { createEdgeMaterial, createHoloMaterial } from '@/components/domain/hologram/holoMaterial';
import { nodeDim, styleFor } from '@/components/domain/hologram/hologramStyle';
import type { SceneDoorNode, SceneModel, SceneRoomNode } from './buildSceneModel';
import type { DoorStatus } from './contract';
import { applyNodeStyles, buildParts, disposeParts, type GeneratedPart } from './generate/buildParts';
import { doorBarPlacement } from './generate/doors';
import { mergeBucket, mergeSegmentPositions } from './generate/mergeParts';
import { wallBaseY, wallHeightFor } from './generate/walls';
import type { NodeGeometryCache } from './nodeGeometryCache';

/** Wall fill is the room fill times this, capped at WALL_FILL_CAP, so walls read against the slab (assumption). */
const WALL_FILL_FACTOR = 1.5;
const WALL_FILL_CAP = 0.6;
/** A transient wall never scales to exactly 0 (a degenerate matrix breaks normals and picking). */
const MIN_WALL_SCALE = 0.001;

/** The anchor of one drawn door: the icon and the picker read this, so both agree with the drawn bar. */
export interface DoorAnchor {
  id: string;
  /** World position of the bar centre, in ship-root space. */
  position: [number, number, number];
  status: DoorStatus;
  doorType: string | undefined;
  roomIds: string[];
}

/** A room mid-animation: its own meshes, owned materials, cache-owned geometry. */
export interface TransientRoom {
  id: string;
  anim: RevealAnim;
  group: THREE.Group;
  slab: THREE.Mesh;
  outline: THREE.LineSegments;
  walls: THREE.Mesh;
  /** 0 hidden to 1 shown: walls scale about the floor (never below MIN_WALL_SCALE); slab and outline show above 0. */
  setProgress(p: number): void;
}

export interface EncounterContent {
  /** The settled merged buckets (slabs, outlines, walls, door bars). Transient rooms and plates are not in it. */
  root: THREE.Group;
  transient: Map<string, TransientRoom>;
  /** Deck plates and hull shells, through the Phase 38 builder. */
  plateParts: GeneratedPart[];
  doors: DoorAnchor[];
  stats: { rooms: number; doors: number; buckets: number };
  dispose(): void;
}

export interface BuildEncounterOptions {
  viewer: 'player' | 'gm';
  doorStatus?: DoorStatusState;
  roomVisibility?: RoomVisibilityState;
  /** Previous nodes of rooms that are hiding right now (player only); drawn only while `animating` has them. */
  retainedRooms?: SceneRoomNode[];
  /**
   * Previous door nodes of hiding rooms (player only). A door is drawn only while one of its rooms is a retained room
   * drawn in this same build and the door is not already a door node of the model (plan 39-18, T-39-48).
   */
  retainedDoors?: SceneDoorNode[];
  /** Rooms with a reveal or hide entry and their eased progress (player only; the GM never animates). */
  animating?: ReadonlyMap<string, { anim: RevealAnim; progress: number }>;
  wallHeight?: number;
  cache: NodeGeometryCache;
  currentDeckId?: string;
}

type RoomMode = 'settled' | 'transient' | 'skip';

/** Bucket tag on a merged mesh's userData, for tests and tooling. */
function tag(object: THREE.Object3D, bucket: string, ghost: boolean): void {
  object.userData = { janus_bucket: bucket, ghost };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** How a player's room is drawn: pending reveal and finished hide are not drawn; mid-animation is transient. */
function playerMode(
  node: SceneRoomNode,
  retained: boolean,
  entry: { anim: RevealAnim; progress: number } | undefined,
): RoomMode {
  if (!node.revealed) return 'skip';
  if (!entry) return retained ? 'skip' : 'settled';
  const { anim, progress } = entry;
  if (!Number.isFinite(progress)) return 'skip';
  if (anim === 'revealing') {
    if (progress <= 0) return 'skip';
    return progress >= 1 ? 'settled' : 'transient';
  }
  if (progress >= 1) return 'settled';
  return progress <= 0 ? 'skip' : 'transient';
}

interface RoomBucket {
  color: string;
  fill: number;
  edge: number;
  dim: number;
  ghost: boolean;
  slabs: THREE.BufferGeometry[];
  outlines: Float32Array[];
  walls: THREE.BufferGeometry[];
}

interface DoorBucket {
  color: string;
  fill: number;
  dim: number;
  ghost: boolean;
  bars: THREE.BufferGeometry[];
}

export function buildEncounterContent(model: SceneModel, options: BuildEncounterOptions): EncounterContent {
  const { viewer, cache, currentDeckId = '' } = options;
  const player = viewer === 'player';
  const root = new THREE.Group();
  const transient = new Map<string, TransientRoom>();
  const doors: DoorAnchor[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const stats = { rooms: 0, doors: 0, buckets: 0 };
  const { centre } = model;
  let disposed = false;

  // Plates and hull shells keep the Phase 38 path: separate meshes, styled in place (no fog on either).
  const plateModel: SceneModel = { ...model, nodes: model.nodes.filter((n) => n.kind === 'deck_floor' || n.kind === 'hull') };
  const plateParts: GeneratedPart[] = buildParts(plateModel);
  applyNodeStyles(plateParts, {
    roomVisibility: options.roomVisibility,
    doorStatus: options.doorStatus,
    currentDeckId,
    isGM: !player,
  });

  const content: EncounterContent = {
    root,
    transient,
    plateParts,
    doors,
    stats,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.length = 0;
      materials.length = 0;
      disposeParts(plateParts);
      transient.clear();
      root.clear();
    },
  };
  if (!centre) return content;

  const wallHeight = options.wallHeight ?? wallHeightFor(model.deckSpacing);
  const otherDeckOf = (deckId: string | undefined): boolean => !!currentDeckId && !!deckId && deckId !== currentDeckId;

  // (1) Rooms: the model's rooms plus, for a player, the explicitly retained hiding rooms.
  const rooms: { node: SceneRoomNode; retained: boolean }[] = [];
  const seen = new Set<string>();
  for (const node of model.nodes) {
    if (node.kind !== 'room') continue;
    seen.add(node.id);
    rooms.push({ node, retained: false });
  }
  if (player) {
    for (const node of options.retainedRooms ?? []) {
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      rooms.push({ node, retained: true });
    }
  }

  // (2) Settled rooms into style buckets; transient rooms into their own meshes.
  const roomBuckets = new Map<string, RoomBucket>();
  /** Retained rooms that are drawn in this build: the only rooms whose doors may be retained too. */
  const drawnRetainedRoomIds = new Set<string>();
  for (const { node, retained } of rooms) {
    const mode = player ? playerMode(node, retained, options.animating?.get(node.id)) : 'settled';
    if (mode === 'skip') continue;
    if (retained) drawnRetainedRoomIds.add(node.id);
    const style = styleFor(node.userData);
    if (!style) continue;
    const dim = nodeDim({ revealed: node.revealed, otherDeck: otherDeckOf(node.userData.deck_id) });
    const cached = cache.get(node, centre, wallHeight);
    if (!cached.slab) continue;

    if (mode === 'transient') {
      const entry = options.animating!.get(node.id)!;
      const slabMaterial = createHoloMaterial(style.color, style.fill * dim);
      const wallMaterial = createHoloMaterial(style.color, Math.min(WALL_FILL_CAP, style.fill * WALL_FILL_FACTOR * dim));
      const edgeMaterial = createEdgeMaterial(style.color, style.edge * dim);
      materials.push(slabMaterial, wallMaterial, edgeMaterial);
      const group = new THREE.Group();
      const slab = new THREE.Mesh(cached.slab, slabMaterial);
      const outline = new THREE.LineSegments(cached.outline ?? new THREE.BufferGeometry(), edgeMaterial);
      if (!cached.outline) geometries.push(outline.geometry);
      outline.renderOrder = 1;
      const walls = new THREE.Mesh(cached.wallLocal ?? new THREE.BufferGeometry(), wallMaterial);
      if (!cached.wallLocal) geometries.push(walls.geometry);
      walls.position.y = wallBaseY(node);
      group.add(slab, outline, walls);
      tag(group, 'transient', false);
      const room: TransientRoom = {
        id: node.id,
        anim: entry.anim,
        group,
        slab,
        outline,
        walls,
        setProgress(p) {
          const progress = Number.isFinite(p) ? clamp01(p) : 0;
          walls.scale.y = Math.max(MIN_WALL_SCALE, progress);
          slab.visible = progress > 0;
          outline.visible = progress > 0;
        },
      };
      room.setProgress(entry.progress);
      transient.set(node.id, room);
      stats.rooms += 1;
      continue;
    }

    const ghost = !node.revealed;
    const key = `${style.color}|${style.fill}|${style.edge}|${dim}`;
    let bucket = roomBuckets.get(key);
    if (!bucket) {
      bucket = { color: style.color, fill: style.fill, edge: style.edge, dim, ghost, slabs: [], outlines: [], walls: [] };
      roomBuckets.set(key, bucket);
    }
    bucket.slabs.push(cached.slab);
    const outlinePositions = cached.outline?.getAttribute('position');
    if (outlinePositions) bucket.outlines.push(outlinePositions.array as Float32Array);
    if (cached.wallBaked) bucket.walls.push(cached.wallBaked);
    stats.rooms += 1;
  }

  for (const bucket of roomBuckets.values()) {
    const slabGeometry = mergeBucket(bucket.slabs);
    if (slabGeometry) {
      const material = createHoloMaterial(bucket.color, bucket.fill * bucket.dim);
      geometries.push(slabGeometry);
      materials.push(material);
      const mesh = new THREE.Mesh(slabGeometry, material);
      tag(mesh, 'room_slab', bucket.ghost);
      root.add(mesh);
    }
    const outlineGeometry = mergeSegmentPositions(bucket.outlines);
    if (outlineGeometry) {
      const material = createEdgeMaterial(bucket.color, bucket.edge * bucket.dim);
      geometries.push(outlineGeometry);
      materials.push(material);
      const lines = new THREE.LineSegments(outlineGeometry, material);
      lines.renderOrder = 1;
      tag(lines, 'room_outline', bucket.ghost);
      root.add(lines);
    }
    const wallGeometry = mergeBucket(bucket.walls);
    if (wallGeometry) {
      const material = createHoloMaterial(bucket.color, Math.min(WALL_FILL_CAP, bucket.fill * WALL_FILL_FACTOR * bucket.dim));
      geometries.push(wallGeometry);
      materials.push(material);
      const mesh = new THREE.Mesh(wallGeometry, material);
      tag(mesh, 'room_wall', bucket.ghost);
      root.add(mesh);
    }
    stats.buckets += 1;
  }

  // (3) Doors: bucketed by their resolved style, which carries the status colour. A model door switches with its
  // model presence; for a player, a retained door of a hiding room is drawn as well, but only while one of its rooms
  // is a retained room drawn in this build, so it leaves with the end of that room's fall (T-39-48, D-12: it merges
  // into the same bucket as any door of its style).
  const doorBuckets = new Map<string, DoorBucket>();
  const doorNodes: SceneDoorNode[] = [];
  const doorIds = new Set<string>();
  for (const node of model.nodes) {
    if (node.kind !== 'door') continue;
    doorIds.add(node.id);
    doorNodes.push(node);
  }
  if (player && drawnRetainedRoomIds.size > 0) {
    for (const node of options.retainedDoors ?? []) {
      if (doorIds.has(node.id)) continue;
      const roomIds = (node.userData.rooms ?? '').split(',').filter(Boolean);
      if (!roomIds.some((id) => drawnRetainedRoomIds.has(id))) continue;
      doorIds.add(node.id);
      doorNodes.push(node);
    }
  }
  for (const door of doorNodes) {
    if (player && !door.revealed) continue;
    const status = options.doorStatus?.[door.id] ?? door.status;
    const style = styleFor(door.userData, { [door.id]: status });
    if (!style) continue;
    const bar = cache.get(door, centre, wallHeight).bar;
    const placement = bar ? doorBarPlacement(door, centre) : null;
    if (!bar || !placement) continue;
    const dim = nodeDim({ revealed: door.revealed, otherDeck: otherDeckOf(door.userData.deck_id) });
    const key = `${style.color}|${style.fill}|${dim}`;
    let bucket = doorBuckets.get(key);
    if (!bucket) {
      bucket = { color: style.color, fill: style.fill, dim, ghost: !door.revealed, bars: [] };
      doorBuckets.set(key, bucket);
    }
    bucket.bars.push(bar);
    doors.push({
      id: door.id,
      position: placement.position,
      status,
      doorType: door.userData.door_type,
      roomIds: (door.userData.rooms ?? '').split(',').filter(Boolean),
    });
    stats.doors += 1;
  }
  for (const bucket of doorBuckets.values()) {
    const geometry = mergeBucket(bucket.bars);
    if (!geometry) continue;
    const material = createHoloMaterial(bucket.color, bucket.fill * bucket.dim);
    geometries.push(geometry);
    materials.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    tag(mesh, 'door', bucket.ghost);
    root.add(mesh);
    stats.buckets += 1;
  }

  return content;
}
