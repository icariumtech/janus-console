/**
 * shapes — room outlines for every footprint kind (Phase 38). RED stub: replaced by the implementation commit.
 */
import type { SceneRoomGeometry } from '../buildSceneModel';
import type { Pt } from '../windingNormalise';

export interface Outline {
  outer: Pt[];
  holes: Pt[][];
}

export function circlePolygon(_cx: number, _cy: number, _r: number, _segments?: number): Pt[] {
  return [];
}

export function roomOutlines(_room: { id: string; geometry: SceneRoomGeometry }): Outline[] {
  return [];
}
