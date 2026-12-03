// RED stub: real implementation lands in the GREEN commit.
import type { AuthoredDoor, GridRoom, RoomVisibilityState } from '@/types/encounterMap';

export interface SceneSettings {
  gridCenter: [number, number] | null;
  deckSpacing: unknown;
  accents: Record<string, string>;
}

export interface SceneFaultFlags {
  rotation: boolean;
  door: boolean;
}

export interface SceneDeckInput {
  id: string;
  level: number;
  rotation: unknown;
  rooms: GridRoom[];
  doors: AuthoredDoor[];
}

export interface SceneInput {
  deck: SceneDeckInput;
  levels: number[];
  settings: SceneSettings;
  faultFlags: SceneFaultFlags;
  roomVisibility: RoomVisibilityState;
}

export interface Viewer {
  kind: 'player' | 'gm';
}

export function playerSceneInput(_locationData: unknown): SceneInput {
  return {
    deck: { id: '', level: 0, rotation: undefined, rooms: [], doors: [] },
    levels: [],
    settings: { gridCenter: null, deckSpacing: undefined, accents: {} },
    faultFlags: { rotation: false, door: false },
    roomVisibility: {},
  };
}
