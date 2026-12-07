/**
 * sceneController — SCAFFOLD (Phase 39 plan 09, task 1 RED). Signatures only; the GREEN commit replaces the body.
 */
import * as THREE from 'three';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { RoomAnimEntry } from '@/components/domain/encounter/animation/useRoomRevealAnimations';
import type { SceneModel } from './buildSceneModel';
import type { DoorAnchor, EncounterContent } from './buildEncounterContent';
import type { NodeGeometryCache } from './nodeGeometryCache';

export interface SceneControllerInputs {
  model: SceneModel;
  viewer: 'player' | 'gm';
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  entries: ReadonlyMap<string, RoomAnimEntry>;
  reducedMotion: boolean;
  currentDeckId?: string;
  wallHeight?: number;
}

export interface TickResult {
  contentChanged: boolean;
  animating: boolean;
  drawnRoomIds: ReadonlySet<string>;
}

export interface SceneController {
  readonly group: THREE.Group;
  setInputs(inputs: SceneControllerInputs): void;
  tick(nowMs: number): TickResult;
  drawnRoomIds(): ReadonlySet<string>;
  doors(): readonly DoorAnchor[];
  content(): EncounterContent | null;
  subscribe(listener: () => void): () => void;
  isDisposed(): boolean;
  dispose(): void;
}

export function createSceneController(_options: { cache?: NodeGeometryCache } = {}): SceneController {
  throw new Error('sceneController: not implemented');
}
