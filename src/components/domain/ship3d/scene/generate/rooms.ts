// RED stub: real implementation lands in the GREEN commit.
import { BufferGeometry } from 'three';
import type { Centre } from '../contract';
import type { SceneRoomNode } from '../buildSceneModel';

export function roomSlabGeometry(_node: SceneRoomNode, _centre: Centre): BufferGeometry {
  return new BufferGeometry();
}

export function roomOutlineSegments(_node: SceneRoomNode, _centre: Centre): BufferGeometry {
  return new BufferGeometry();
}
