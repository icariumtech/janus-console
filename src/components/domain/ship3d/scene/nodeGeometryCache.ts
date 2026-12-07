/**
 * nodeGeometryCache — per-node geometry built once and reused across rebuilds (Phase 39 plan 07, D-12).
 *
 * A reveal step rebuilds the merged buckets, but must not re-extrude every room: each node's slab, outline and
 * walls (and each door's placed bar) live here, keyed by `geometryKey` over the node's geometry key part, the
 * ship centre and the wall height. Door status is not part of the key, so a status change reuses its entry.
 *
 * The cache owns every geometry it hands out. Callers merge or read them and never dispose them; only `prune`
 * (entries no longer live) and `dispose` release geometry, each geometry exactly once.
 */
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { nodeGeometryKeyPart, type SceneNode } from './buildSceneModel';
import type { Centre } from './contract';
import { geometryKey } from './geometryKey';
import { doorBarGeometry, doorBarPlacement } from './generate/doors';
import { roomOutlineSegments, roomSlabGeometry } from './generate/rooms';
import { roomWallGeometry } from './generate/walls';

/** What the cache holds for one node. Fields a node kind does not use are null. */
export interface CachedNodeGeometry {
  /** Room slab, in ship-root space. */
  slab: BufferGeometry | null;
  /** Room outline segments on the slab top, in ship-root space. */
  outline: BufferGeometry | null;
  /** Room walls with their Y baked at the slab top (settled rooms, merged). */
  wallBaked: BufferGeometry | null;
  /** Room walls from Y 0 to the wall height (transient rooms scale about the floor). */
  wallLocal: BufferGeometry | null;
  /** Door bar with its placement already applied (ship-root space). */
  bar: BufferGeometry | null;
}

export interface NodeGeometryCache {
  /** The node's geometry, built on first use and memoised under `keyOf`. */
  get(node: SceneNode, centre: Centre, wallHeight: number): CachedNodeGeometry;
  /** The cache key of a node, so a builder can name the live set for `prune`. */
  keyOf(node: SceneNode, centre: Centre, wallHeight: number): string;
  /** Dispose and drop every entry whose key is not in `liveKeys`. */
  prune(liveKeys: ReadonlySet<string>): void;
  /** Dispose and drop everything. */
  dispose(): void;
}

function hasPositions(geometry: BufferGeometry): boolean {
  const position = geometry.getAttribute('position');
  return !!position && position.count > 0;
}

interface Entry {
  value: CachedNodeGeometry;
  /** Every geometry built for this entry, for a single dispose. */
  built: BufferGeometry[];
  /** Set once the entry was released: a stale reference then builds nothing, so nothing can leak. */
  released: boolean;
}

type Slot = keyof CachedNodeGeometry;

/** A lazy entry: each slot builds on first read and is memoised, an empty result becoming null. */
function lazyEntry(node: SceneNode, centre: Centre, wallHeight: number): Entry {
  const built: BufferGeometry[] = [];
  const state = { released: false };
  const memo = new Map<Slot, BufferGeometry | null>();
  const once = (slot: Slot, make: () => BufferGeometry | null): BufferGeometry | null => {
    if (memo.has(slot)) return memo.get(slot) ?? null;
    if (state.released) return null;
    const made = make();
    let kept: BufferGeometry | null = null;
    if (made) {
      if (hasPositions(made)) {
        kept = made;
        built.push(made);
      } else {
        made.dispose();
      }
    }
    memo.set(slot, kept);
    return kept;
  };
  const room = node.kind === 'room' ? node : null;
  const door = node.kind === 'door' ? node : null;
  const value: CachedNodeGeometry = {
    get slab() {
      return once('slab', () => (room ? roomSlabGeometry(room, centre) : null));
    },
    get outline() {
      return once('outline', () => (room ? roomOutlineSegments(room, centre) : null));
    },
    get wallBaked() {
      return once('wallBaked', () => (room ? roomWallGeometry(room, centre, { height: wallHeight }) : null));
    },
    get wallLocal() {
      return once('wallLocal', () => (room ? roomWallGeometry(room, centre, { height: wallHeight, local: true }) : null));
    },
    get bar() {
      return once('bar', () => {
        if (!door) return null;
        const placement = doorBarPlacement(door, centre);
        const geometry = doorBarGeometry(door);
        if (!placement || !geometry) {
          geometry?.dispose();
          return null;
        }
        const matrix = new Matrix4().compose(
          new Vector3(...placement.position),
          new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), placement.rotationY),
          new Vector3(1, 1, 1),
        );
        return geometry.applyMatrix4(matrix);
      });
    },
  };
  return {
    value,
    built,
    get released() {
      return state.released;
    },
    set released(next: boolean) {
      state.released = next;
    },
  };
}

export function createNodeGeometryCache(): NodeGeometryCache {
  const entries = new Map<string, Entry>();

  const keyOf = (node: SceneNode, centre: Centre, wallHeight: number): string =>
    geometryKey({ part: nodeGeometryKeyPart(node), centre, wallHeight });

  const release = (entry: Entry): void => {
    entry.released = true;
    for (const geometry of entry.built) geometry.dispose();
    entry.built.length = 0;
  };

  return {
    keyOf,
    get(node, centre, wallHeight) {
      const key = keyOf(node, centre, wallHeight);
      let entry = entries.get(key);
      if (!entry) {
        entry = lazyEntry(node, centre, wallHeight);
        entries.set(key, entry);
      }
      return entry.value;
    },
    prune(liveKeys) {
      for (const [key, entry] of entries) {
        if (liveKeys.has(key)) continue;
        release(entry);
        entries.delete(key);
      }
    },
    dispose() {
      for (const entry of entries.values()) release(entry);
      entries.clear();
    },
  };
}
