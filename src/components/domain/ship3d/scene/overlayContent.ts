/**
 * overlayContent — scaffold for the RED step; replaced by the implementation in the GREEN commit.
 */
import type * as THREE from 'three';
import type { PoiData } from '@/types/encounterMap';
import type { DoorAnchor } from './buildEncounterContent';
import type { Centre } from './contract';
import type { IconProvider } from './iconTextures';
import type { OverlayModel } from './overlayModel';

export interface PoiAnchor {
  id: string;
  position: [number, number, number];
  poi: PoiData;
  ghost: boolean;
}

export interface OverlayContent {
  root: THREE.Group;
  poiAnchors: PoiAnchor[];
  stats: { drawCalls: number };
  setDpr(dpr: number): void;
  dispose(): void;
}

export interface BuildOverlayArgs {
  overlay: OverlayModel;
  centre: Centre;
  floorY: number;
  doors: readonly DoorAnchor[];
  ghostDoorIds: ReadonlySet<string>;
  icons: IconProvider;
  dpr: number;
}

export function buildOverlayContent(_args: BuildOverlayArgs): OverlayContent {
  throw new Error('not implemented');
}
