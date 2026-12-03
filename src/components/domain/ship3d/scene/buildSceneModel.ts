// RED stub: real implementation lands in the GREEN commit.
import type { Centre } from './contract';
import type { SceneInput, Viewer } from './sceneInput';

export interface SceneFault {
  rotation: boolean;
  door: boolean;
}

export interface SceneNodeUserData {
  janus_type: string;
  deck_id: string;
  room_id?: string;
  door_id?: string;
  rooms?: string;
  door_type?: string;
  accent?: string;
}

export interface SceneRoomNode {
  kind: 'room';
  id: string;
  floorY: number;
  revealed: boolean;
  userData: SceneNodeUserData;
  geometry: {
    rects?: { x: number; y: number; w: number; h: number; chamfer?: number }[];
    polygon?: [number, number][];
    holes?: [number, number][][];
    circle?: { cx: number; cy: number; r: number };
  };
}

export interface SceneDoorNode {
  kind: 'door';
  id: string;
  floorY: number;
  revealed: boolean;
  userData: SceneNodeUserData;
  x: number;
  y: number;
  angle: number;
  width: number;
  status: string;
}

export type SceneNode = SceneRoomNode | SceneDoorNode;

export interface SceneModel {
  rotationDeg: number;
  centre: Centre | null;
  deckSpacing: number;
  lowestLevel: number;
  nodes: SceneNode[];
  fault: SceneFault | null;
  key: string;
}

export function buildSceneModel(_input: SceneInput, _viewer: Viewer): SceneModel {
  return { rotationDeg: 0, centre: null, deckSpacing: 0, lowestLevel: 0, nodes: [], fault: null, key: '' };
}
