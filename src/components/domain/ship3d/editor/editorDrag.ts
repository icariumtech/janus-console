/**
 * editorDrag - pure verdicts and state for the 3D editor drag (Phase 42 plan 05, D-01, D-02, D-03, D-12, UI-4,
 * T-42-12, T-42-19).
 *
 * Every drag and tap of the editor layers resolves through here: a ground point (ship-root space, which is
 * deck space because `groundPointAt` converts through the rotated root) becomes a POI drop verdict by the same
 * membership rule the YAML builders use, so the room a drag shows is the room the edit writes.
 *
 * Pure: no React, no three library, no clock (times arrive as arguments). Never throws; non-finite input is
 * a refusal. `editorDragKey` wraps the string id slot of the Phase 40 `tokenDrag` machine instead of forking
 * it (D-01).
 */
import type { GridRoom } from '@/types/encounterMap';
import { membershipPoint, roomAtGrid } from '@/components/domain/encounter/geometry/roomMembership';
import type { Centre } from '../scene/contract';
import { cellFromGround, type Cell } from '../tokens/tokenDrop';
import { clampAlongWall, type DoorWall } from '@/components/domain/encounter/doors/doorWall';

/** What an editor drag carries: a POI or a door. */
export type EditorDragKind = 'poi' | 'door';

const KINDS: readonly EditorDragKind[] = ['poi', 'door'];

/** The key a drag carries in the string id slot of `tokenDrag`: `kind:id`. */
export function editorDragKey(kind: EditorDragKind, id: string): string {
  return `${kind}:${id}`;
}

/**
 * The pair a key was built from, or null for a key with no colon, an unknown kind or an empty id. Only the
 * first colon splits, so an id may contain colons.
 */
export function parseEditorDragKey(key: string): { kind: EditorDragKind; id: string } | null {
  if (typeof key !== 'string') return null;
  const at = key.indexOf(':');
  if (at <= 0) return null;
  const kind = key.slice(0, at) as EditorDragKind;
  const id = key.slice(at + 1);
  if (!KINDS.includes(kind) || id.length === 0) return null;
  return { kind, id };
}

export type PoiRefuseReason = 'no-ground' | 'no-room';

export type PoiDropVerdict =
  | { verdict: 'commit'; cell: Cell; roomId: string }
  | { verdict: 'refuse'; reason: PoiRefuseReason; cell?: Cell };

export interface PoiDropInput {
  /** The ground point under the pointer in ship-root (deck) space, or null when the ray missed the plane. */
  ground: { x: number; z: number } | null;
  centre: Centre;
  rooms: readonly GridRoom[];
}

/**
 * Decide a POI drop (UI-4). The cell is the floor of the ground point (`cellFromGround`); the drop is valid
 * only when that cell's centre lies on a room floor (`roomAtGrid` at `membershipPoint`), the rule
 * `buildPoiRoomMoveEdit` and `buildAddPoiEdit` apply. A drop outside every room is refused with its cell, so
 * the ghost can slide home. The 2D editor accepts any cell for a POI; 3D narrows this on purpose.
 */
export function poiDropVerdict(input: PoiDropInput): PoiDropVerdict {
  const cell = input.ground ? cellFromGround(input.ground, input.centre) : null;
  if (!cell) return { verdict: 'refuse', reason: 'no-ground' };
  const at = membershipPoint(cell);
  const roomId = roomAtGrid(input.rooms, at.x, at.y);
  if (roomId === null) return { verdict: 'refuse', reason: 'no-room', cell };
  return { verdict: 'commit', cell, roomId };
}

export type DoorRefuseReason = 'no-ground' | 'no-wall';

export type DoorDragVerdict =
  | { verdict: 'commit'; x: number; y: number; t: number }
  | { verdict: 'refuse'; reason: DoorRefuseReason };

export interface DoorDragInput {
  ground: { x: number; z: number } | null;
  centre: Centre;
  wall: DoorWall | null;
  width: number;
}

/**
 * Decide a door drag (D-05, D-06, UI-4, T-42-24). The wall is an input resolved once at press time
 * (`resolveDoorWall`) and never searched for here, so no pointer position can select another wall: this is
 * where "a door is valid only on its own wall" holds structurally. The grid point under the pointer is
 * projected onto that wall, snapped to the 0.5 step and clamped so the whole width stays inside the run
 * (`clampAlongWall`), so a commit always lies on the wall. A null wall, or a door wider than its run, is
 * refused `no-wall`.
 */
export function doorDragVerdict(input: DoorDragInput): DoorDragVerdict {
  const { ground, centre, wall, width } = input;
  if (!ground || !Number.isFinite(ground.x) || !Number.isFinite(ground.z)) {
    return { verdict: 'refuse', reason: 'no-ground' };
  }
  if (!wall) return { verdict: 'refuse', reason: 'no-wall' };
  const grid = { x: ground.x + centre.cx, y: ground.z + centre.cy };
  if (!Number.isFinite(grid.x) || !Number.isFinite(grid.y)) return { verdict: 'refuse', reason: 'no-ground' };
  const along = clampAlongWall(wall, grid, width);
  if (!along) return { verdict: 'refuse', reason: 'no-wall' };
  return { verdict: 'commit', x: along.x, y: along.y, t: along.t };
}

/**
 * Length of the slide home, 200 ms ease-out (UI-SPEC Motion). The same value as the Phase 40 `SNAP_BACK_MS`,
 * defined here so this module stays free of the R3F layer import.
 */
export const SLIDE_HOME_MS = 200;

/**
 * Longest the ghost is held after an applied drop when no parse signal arrives (for example the edit changed
 * nothing). Not `COMMIT_SAFETY_MS` of the token layer: that is a fixed 2000 ms timer for a server round
 * trip, which would hold the ghost long after a local re-parse. D-13 ties the hold to the parse; this is
 * only the backstop.
 */
export const HOLD_SAFETY_MS = 1000;

/**
 * Eased progress 0..1 of the slide home after `elapsedMs`: cubic ease-out over `SLIDE_HOME_MS`, exactly 1 at
 * or after it, and 1 at once under reduced motion. A negative or non-finite elapsed time is 0 (1 under
 * reduced motion).
 */
export function slideHomeProgress(elapsedMs: number, reducedMotion: boolean): number {
  if (reducedMotion) return 1;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  if (elapsedMs >= SLIDE_HOME_MS) return 1;
  const left = 1 - elapsedMs / SLIDE_HOME_MS;
  return 1 - left * left * left;
}

/** What the layer does with a held ghost: drop it, slide it back, or leave it where it is. */
export type HoldAction = 'release' | 'slide-home' | 'keep';

export interface GhostHold {
  /** Hold the ghost at the drop. `revAtDrop` is the parse revision when the edit was applied. A second begin replaces the first. */
  begin(revAtDrop: number, now: number): void;
  /** A parse landed: release when it is newer than the drop and ok, slide home when newer and failed, else keep. */
  onSignal(status: { rev: number; ok: boolean }, now: number): HoldAction;
  /** A clock tick: release once `HOLD_SAFETY_MS` has passed since `begin`, else keep. */
  onTick(now: number): HoldAction;
  isHeld(): boolean;
}

/**
 * The ghost hold machine (D-12, D-13): the ghost stays at the dropped cell until the re-parse the edit
 * caused lands, so it never flickers back to the old place between the edit and the new scene. All times are
 * injected, so it needs no timer and the tests use plain numbers. Idle answers `keep` to everything; a
 * release or a slide home returns it to idle. A non-finite time is ignored.
 */
export function createGhostHold(): GhostHold {
  let held: { rev: number; since: number } | null = null;
  return {
    begin(revAtDrop, now) {
      held = { rev: revAtDrop, since: now };
    },
    onSignal(status) {
      if (!held || !status || !Number.isFinite(status.rev) || !(status.rev > held.rev)) return 'keep';
      held = null;
      return status.ok ? 'release' : 'slide-home';
    },
    onTick(now) {
      if (!held || !Number.isFinite(now) || now - held.since < HOLD_SAFETY_MS) return 'keep';
      held = null;
      return 'release';
    },
    isHeld: () => held !== null,
  };
}
