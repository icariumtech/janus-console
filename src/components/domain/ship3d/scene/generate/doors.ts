/**
 * doors — the low door bar across a doorway (Phase 38).
 *
 * Same marker as deckplan_to_blend.py: a box scaled (width, DOOR_T, DOOR_H) centred at the door position,
 * DOOR_H / 2 above the deck floor, turned by `-angle` (grid y points down, which is world +Z here). The along-wall
 * direction is (cos a, sin a) in grid space, the same vector `mapView.doorTransform` uses in 2D.
 */
import { BoxGeometry } from 'three';
import { DOOR_H, DOOR_T, gridToWorld, type Centre } from '../contract';
import type { SceneDoorNode } from '../buildSceneModel';

export interface DoorBarPlacement {
  /** World position of the bar centre [X, Y, Z]. */
  position: [number, number, number];
  /** Rotation about world Y in radians: the bar's local +x ends up along (cos a, 0, sin a). */
  rotationY: number;
  /** Box size [width, DOOR_H, DOOR_T]. */
  size: [number, number, number];
}

/** Placement of a door's bar, or null (with one console.warn) when its authored numbers are unusable. */
export function doorBarPlacement(node: SceneDoorNode, centre: Centre): DoorBarPlacement | null {
  const { x, y, angle, width, floorY } = node;
  const usable =
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Number.isFinite(angle) &&
    Number.isFinite(width) &&
    width > 0 &&
    Number.isFinite(floorY);
  if (!usable) {
    console.warn(`ship3d: skipped door ${String(node.id)} with a non-finite position, angle or a non-positive width`);
    return null;
  }
  const [X, Z] = gridToWorld(x, y, centre);
  return {
    position: [X, floorY + DOOR_H / 2, Z],
    rotationY: (-angle * Math.PI) / 180,
    size: [width, DOOR_H, DOOR_T],
  };
}

/** The bar's box geometry (centred on its own origin; position and rotate it with `doorBarPlacement`). */
export function doorBarGeometry(node: SceneDoorNode): BoxGeometry | null {
  const { width } = node;
  if (!Number.isFinite(width) || width <= 0) {
    console.warn(`ship3d: skipped door ${String(node.id)} with a non-positive width`);
    return null;
  }
  return new BoxGeometry(width, DOOR_H, DOOR_T);
}
