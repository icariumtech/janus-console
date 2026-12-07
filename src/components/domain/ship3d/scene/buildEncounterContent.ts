/**
 * buildEncounterContent — scaffold (RED). Replaced by the real builder in the GREEN commit.
 */
import type * as THREE from 'three';
import type { DoorStatus, DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { RevealAnim } from '@/components/domain/encounter/animation/scheduleReveal';
import type { SceneModel, SceneRoomNode } from './buildSceneModel';
import type { NodeGeometryCache } from './nodeGeometryCache';
import type { GeneratedPart } from './generate/buildParts';

export interface DoorAnchor {
  id: string;
  position: [number, number, number];
  status: DoorStatus;
  doorType: string | undefined;
  roomIds: string[];
}

export interface TransientRoom {
  id: string;
  anim: RevealAnim;
  group: THREE.Group;
  slab: THREE.Mesh;
  outline: THREE.LineSegments;
  walls: THREE.Mesh;
  setProgress(p: number): void;
}

export interface EncounterContent {
  root: THREE.Group;
  transient: Map<string, TransientRoom>;
  plateParts: GeneratedPart[];
  doors: DoorAnchor[];
  stats: { rooms: number; doors: number; buckets: number };
  dispose(): void;
}

export interface BuildEncounterOptions {
  viewer: 'player' | 'gm';
  doorStatus?: DoorStatusState;
  roomVisibility?: RoomVisibilityState;
  retainedRooms?: SceneRoomNode[];
  animating?: ReadonlyMap<string, { anim: RevealAnim; progress: number }>;
  wallHeight?: number;
  cache: NodeGeometryCache;
  currentDeckId?: string;
}

export function buildEncounterContent(_model: SceneModel, _options: BuildEncounterOptions): EncounterContent {
  throw new Error('buildEncounterContent: not implemented');
}
