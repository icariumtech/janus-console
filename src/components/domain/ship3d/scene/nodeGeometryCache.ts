/**
 * nodeGeometryCache — scaffold (RED). Replaced by the real cache in the GREEN commit.
 */
import type * as THREE from 'three';
import type { SceneNode } from './buildSceneModel';
import type { Centre } from './contract';

export interface CachedNodeGeometry {
  slab: THREE.BufferGeometry | null;
  outline: THREE.BufferGeometry | null;
  wallBaked: THREE.BufferGeometry | null;
  wallLocal: THREE.BufferGeometry | null;
  bar: THREE.BufferGeometry | null;
}

export interface NodeGeometryCache {
  get(node: SceneNode, centre: Centre, wallHeight: number): CachedNodeGeometry;
  keyOf(node: SceneNode, centre: Centre, wallHeight: number): string;
  prune(liveKeys: ReadonlySet<string>): void;
  dispose(): void;
}

export function createNodeGeometryCache(): NodeGeometryCache {
  throw new Error('createNodeGeometryCache: not implemented');
}
