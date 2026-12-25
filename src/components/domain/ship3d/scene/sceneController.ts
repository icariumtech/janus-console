/**
 * sceneController — the live encounter scene as a headless object (Phase 39 plan 09, D-05, D-06, VIEW-03, DET-04).
 *
 * three.js only: no React, no timers and no clock reads; every time is a parameter of `tick`, so the whole motion
 * runs in Vitest. The controller owns:
 * - one stable `group` whose children are swapped imperatively (settled merged root, the transient rooms, the
 *   plate and hull parts), never React state per frame;
 * - the partition of rooms into settled, animating and retained (a hiding room stays alive only while its
 *   entry runs, T-39-19), driven by the 2D map's `RoomAnimEntry` map and the pure `revealState` functions;
 * - the retained doors of hiding rooms: the last door node of every door is remembered, and a door that left the model
 *   with its rooms is offered to the content builder while one of its rooms is retained, so the bar and the status
 *   anchor follow the room's fall (plan 39-18);
 * - the shared per-node geometry cache, so a rebuild does not re-extrude every room (T-39-20);
 * - the drawn-room set and the door anchors that overlays (details, POIs, vents, door icons) follow.
 *
 * A rebuild happens only when the model, the viewer, door status, visibility, the deck emphasis or the animation
 * membership changes (a room starts or finishes animating); between those, `tick` only moves the wall heights of
 * the transient rooms. Mounted children are `content.root`, the transient groups and the assembled plate parts:
 * the last two are not children of `content.root` (plan 07).
 */
import * as THREE from 'three';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import type { RoomAnimEntry } from '@/components/domain/encounter/animation/useRoomRevealAnimations';
import type { SceneDoorNode, SceneModel, SceneRoomNode } from './buildSceneModel';
import { buildEncounterContent, type DoorAnchor, type EncounterContent } from './buildEncounterContent';
import { assembleRoot } from './generate/buildParts';
import { wallHeightFor } from './generate/walls';
import { createNodeGeometryCache, type NodeGeometryCache } from './nodeGeometryCache';
import { hidingRoomIds, partitionRooms, revealProgress } from './revealState';

export interface SceneControllerInputs {
  model: SceneModel;
  viewer: 'player' | 'gm';
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** The 2D cascade's animation entries (from `useRoomRevealAnimations`); ignored for the GM and under reduced motion. */
  entries: ReadonlyMap<string, RoomAnimEntry>;
  reducedMotion: boolean;
  currentDeckId?: string;
  wallHeight?: number;
}

export interface TickResult {
  /** True when this tick swapped the content (the caller should draw a frame; it already will). */
  contentChanged: boolean;
  /** True while any reveal or hide entry is running or pending: keep the demand loop going. */
  animating: boolean;
  drawnRoomIds: ReadonlySet<string>;
}

export interface SceneController {
  /** Stable identity: mount it once, its children are swapped in place. */
  readonly group: THREE.Group;
  setInputs(inputs: SceneControllerInputs): void;
  tick(nowMs: number): TickResult;
  /** Rooms that are drawn right now (settled, animating, and a pending hide); excludes a pending reveal. */
  drawnRoomIds(): ReadonlySet<string>;
  /** Door anchors of the current content, one per drawn door; the same array until the anchors change. */
  doors(): readonly DoorAnchor[];
  /** The current merged content, or null before the first build and after dispose. */
  content(): EncounterContent | null;
  /** Called when the drawn set or the door anchors change. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  isDisposed(): boolean;
  dispose(): void;
}

/**
 * How long a node that left the model is remembered with no hiding entry. The hook delivers its entries one render
 * after the visibility change, so the node must survive that gap. It is memory only: a node is drawn solely while a
 * hiding entry runs (T-39-19).
 */
const ABSENT_GRACE_MS = 1500;

const NO_ENTRIES: ReadonlyMap<string, RoomAnimEntry> = new Map();
const NO_ROOMS: ReadonlySet<string> = new Set();

type DrawMode = 'settled' | 'transient' | 'skip';

/** The same decision `buildEncounterContent` makes for a player's room, so the drawn set matches the geometry. */
function drawModeOf(entry: { anim: RevealAnim; progress: number } | undefined, retained: boolean): DrawMode {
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

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

function roomsOf(door: SceneDoorNode): string[] {
  return (door.userData.rooms ?? '').split(',').filter(Boolean);
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function doorSignature(doors: readonly DoorAnchor[]): string {
  return doors
    .map((d) => `${d.id}:${d.status}:${d.position.map(round).join(',')}`)
    .sort()
    .join('|');
}

/** Everything but time that decides what the merged content looks like. */
function inputSignature(inputs: SceneControllerInputs): string {
  const { model, viewer, doorStatus, roomVisibility } = inputs;
  const parts: string[] = [model.key, viewer, inputs.currentDeckId ?? '', String(inputs.wallHeight ?? '')];
  for (const node of model.nodes) {
    if (node.kind === 'room') parts.push(`${node.id}${node.revealed ? '+' : '-'}`);
    else if (node.kind === 'door') parts.push(`${node.id}${node.revealed ? '+' : '-'}${doorStatus?.[node.id] ?? node.status}`);
  }
  if (roomVisibility) {
    for (const id of Object.keys(roomVisibility).sort()) parts.push(`v${id}${roomVisibility[id] ? 1 : 0}`);
  }
  return parts.join('#');
}

export function createSceneController(options: { cache?: NodeGeometryCache } = {}): SceneController {
  const cache = options.cache ?? createNodeGeometryCache();
  const group = new THREE.Group();
  const listeners = new Set<() => void>();

  let inputs: SceneControllerInputs | null = null;
  let signature = '';
  let builtSignature: string | null = null;
  let builtAnimKey = '';
  let current: EncounterContent | null = null;
  let drawn: ReadonlySet<string> = NO_ROOMS;
  let doorList: readonly DoorAnchor[] = [];
  let doorSig = '';
  let disposed = false;

  /** Last node of every room the model held, so a room that just left it can fall (read only for a running hide). */
  const lastKnown = new Map<string, SceneRoomNode>();
  /** Last node of every door the model held, so a door of a hiding room can stay with it (read only for a running hide). */
  const lastDoors = new Map<string, SceneDoorNode>();
  const absentSince = new Map<string, number>();
  /** Entry per room as first seen, and when: an entry is new when its direction or delay differs. */
  const seen = new Map<string, RoomAnimEntry>();
  const startedAt = new Map<string, number>();

  function syncStartTimes(entries: ReadonlyMap<string, RoomAnimEntry>, nowMs: number): void {
    for (const [id, entry] of entries) {
      const known = seen.get(id);
      if (known && known.anim === entry.anim && known.delayMs === entry.delayMs) continue;
      seen.set(id, { anim: entry.anim, delayMs: entry.delayMs });
      startedAt.set(id, nowMs);
    }
    for (const id of [...seen.keys()]) {
      if (entries.has(id)) continue;
      seen.delete(id);
      startedAt.delete(id);
    }
  }

  function notify(): void {
    for (const listener of [...listeners]) listener();
  }

  function rebuild(
    next: SceneControllerInputs,
    retained: SceneRoomNode[],
    animating: Map<string, { anim: RevealAnim; progress: number }>,
    retainedDoors: SceneDoorNode[],
  ): void {
    const { model } = next;
    const wallHeight = next.wallHeight ?? wallHeightFor(model.deckSpacing);
    const content = buildEncounterContent(model, {
      viewer: next.viewer,
      doorStatus: next.doorStatus,
      roomVisibility: next.roomVisibility,
      retainedRooms: retained,
      retainedDoors,
      animating,
      wallHeight,
      cache,
      currentDeckId: next.currentDeckId,
    });

    const previous = current;
    group.clear();
    const transientRoot = new THREE.Group();
    for (const room of content.transient.values()) transientRoot.add(room.group);
    group.add(content.root, transientRoot, assembleRoot(content.plateParts).root);
    current = content;
    previous?.dispose();

    // The new content holds the cache geometry of its live nodes; everything else is released (T-39-20).
    const live = new Set<string>();
    const { centre } = model;
    if (centre) {
      for (const node of model.nodes) {
        if (node.kind === 'room' || node.kind === 'door') live.add(cache.keyOf(node, centre, wallHeight));
      }
      for (const node of retained) live.add(cache.keyOf(node, centre, wallHeight));
      for (const node of retainedDoors) live.add(cache.keyOf(node, centre, wallHeight));
    }
    cache.prune(live);
  }

  return {
    group,

    setInputs(next) {
      if (disposed) return;
      inputs = next;
      signature = inputSignature(next);
      for (const node of next.model.nodes) {
        if (node.kind === 'room') lastKnown.set(node.id, node);
        else if (node.kind === 'door') lastDoors.set(node.id, node);
      }
    },

    tick(nowMs) {
      if (disposed || !inputs) return { contentChanged: false, animating: false, drawnRoomIds: drawn };
      const next = inputs;
      const player = next.viewer === 'player';
      const animate = player && !next.reducedMotion;
      const entries = animate ? next.entries : NO_ENTRIES;
      syncStartTimes(entries, nowMs);

      const modelRooms: SceneRoomNode[] = [];
      for (const node of next.model.nodes) if (node.kind === 'room') modelRooms.push(node);
      const modelIds = new Set(modelRooms.map((n) => n.id));

      // Forget a node that left the model and has no hiding entry, after the hook's one-render lag.
      for (const id of [...lastKnown.keys()]) {
        if (modelIds.has(id) || entries.get(id)?.anim === 'hiding') {
          absentSince.delete(id);
          continue;
        }
        const since = absentSince.get(id) ?? nowMs;
        absentSince.set(id, since);
        if (nowMs - since > ABSENT_GRACE_MS) {
          lastKnown.delete(id);
          absentSince.delete(id);
        }
      }

      // Forget a door that left the model once none of its rooms is remembered any more.
      const modelDoorIds = new Set<string>();
      for (const node of next.model.nodes) if (node.kind === 'door') modelDoorIds.add(node.id);
      for (const [id, node] of [...lastDoors]) {
        if (modelDoorIds.has(id)) continue;
        if (roomsOf(node).some((roomId) => lastKnown.has(roomId))) continue;
        lastDoors.delete(id);
      }

      // A hiding room is retained only while its entry still has progress above zero (T-39-19).
      const retained: SceneRoomNode[] = [];
      if (animate) {
        const hiding = hidingRoomIds(entries, startedAt, nowMs);
        for (const id of hiding) {
          const node = lastKnown.get(id);
          if (node && !modelIds.has(id)) retained.push(node);
        }
      }

      // A door that left the model with a hiding room stays while one of its rooms is retained (player, animated only).
      const retainedDoors: SceneDoorNode[] = [];
      if (animate && retained.length > 0) {
        const hidingIds = new Set(retained.map((n) => n.id));
        for (const [id, node] of lastDoors) {
          if (modelDoorIds.has(id)) continue;
          if (roomsOf(node).some((roomId) => hidingIds.has(roomId))) retainedDoors.push(node);
        }
      }

      const roomIds = [...modelIds, ...retained.map((n) => n.id)];
      const partition = partitionRooms(roomIds, entries, startedAt, nowMs);
      const animating = new Map<string, { anim: RevealAnim; progress: number }>();
      const retainedIds = new Set(retained.map((n) => n.id));
      const animKeyParts: string[] = [];
      for (const room of partition.animating) {
        animating.set(room.id, { anim: room.anim, progress: room.progress });
        animKeyParts.push(`${room.id}:${drawModeOf(room, retainedIds.has(room.id))}:${room.anim}`);
      }
      animKeyParts.sort();
      const animKey = animKeyParts.join('|');

      const drawnNext = new Set<string>();
      for (const node of [...modelRooms, ...retained]) {
        if (!player) {
          drawnNext.add(node.id);
          continue;
        }
        if (!node.revealed) continue;
        if (drawModeOf(animating.get(node.id), retainedIds.has(node.id)) !== 'skip') drawnNext.add(node.id);
      }

      let contentChanged = false;
      if (builtSignature !== signature || builtAnimKey !== animKey) {
        rebuild(next, retained, animating, retainedDoors);
        builtSignature = signature;
        builtAnimKey = animKey;
        contentChanged = true;
        const drawnSame = sameSet(drawn, drawnNext);
        const doors = current?.doors ?? [];
        const nextDoorSig = doorSignature(doors);
        const doorsChanged = nextDoorSig !== doorSig;
        if (!drawnSame) drawn = drawnNext;
        if (doorsChanged) {
          doorSig = nextDoorSig;
          doorList = doors;
        }
        if (!drawnSame || doorsChanged) notify();
      }

      // Every tick: the wall heights of the rooms that are mid-animation.
      if (current) {
        for (const [id, room] of current.transient) {
          const entry = entries.get(id);
          const start = startedAt.get(id);
          if (entry && start !== undefined) room.setProgress(revealProgress(entry, start, nowMs));
        }
      }

      return { contentChanged, animating: animating.size > 0, drawnRoomIds: drawn };
    },

    drawnRoomIds: () => drawn,
    doors: () => doorList,
    content: () => current,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    isDisposed: () => disposed,

    dispose() {
      if (disposed) return;
      disposed = true;
      group.clear();
      current?.dispose();
      current = null;
      cache.dispose();
      listeners.clear();
      lastKnown.clear();
      lastDoors.clear();
      absentSince.clear();
      seen.clear();
      startedAt.clear();
      drawn = NO_ROOMS;
      doorList = [];
      inputs = null;
    },
  };
}
