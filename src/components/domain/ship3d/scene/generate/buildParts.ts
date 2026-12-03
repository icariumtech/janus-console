/**
 * buildParts: the headless half of the generated-ship renderer (Phase 38 plan 11).
 */
import * as THREE from 'three';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { HoloExtras } from '@/components/domain/hologram/hologramStyle';
import type { HoloMaterial } from '@/components/domain/hologram/holoMaterial';
import type { SceneModel, SceneNode } from '../buildSceneModel';

export interface PartSurface {
  material: HoloMaterial;
  extras: HoloExtras;
}

export interface GeneratedPart {
  id: string;
  kind: SceneNode['kind'];
  extras: HoloExtras;
  mesh: THREE.Mesh;
  outline: THREE.LineSegments | null;
  surfaces: PartSurface[];
  edgeMaterial: THREE.LineBasicMaterial | null;
}

export interface StyleContext {
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  currentDeckId?: string;
  isGM?: boolean;
}

export function buildParts(_model: SceneModel): GeneratedPart[] {
  return [];
}

export function assembleRoot(_parts: GeneratedPart[]): { root: THREE.Group; box: THREE.Box3 } {
  return { root: new THREE.Group(), box: new THREE.Box3() };
}

export function applyNodeStyles(_parts: GeneratedPart[], _ctx: StyleContext): void {}

export function disposeParts(_parts: GeneratedPart[]): void {}
