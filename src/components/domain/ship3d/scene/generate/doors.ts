/**
 * doors — the low door bar across a doorway (Phase 38).
 *
 * STUB: replaced in the GREEN commit.
 */
import { BoxGeometry } from 'three';
import type { Centre } from '../contract';
import type { SceneDoorNode } from '../buildSceneModel';

export interface DoorBarPlacement {
  position: [number, number, number];
  rotationY: number;
  size: [number, number, number];
}

export function doorBarPlacement(_node: SceneDoorNode, _centre: Centre): DoorBarPlacement | null {
  return null;
}

export function doorBarGeometry(_node: SceneDoorNode): BoxGeometry | null {
  return null;
}
