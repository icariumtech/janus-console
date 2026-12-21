/**
 * EditorInteractionLayer - STUB (Phase 42 plan 08 RED step). Replaced by the real layer in the GREEN commit.
 */
import type { RefObject } from 'react';
import type * as THREE from 'three';
import type { GridRoom } from '@/types/encounterMap';
import type { DragLock } from '../camera/dragLock';
import type { PoiAnchor } from '../scene/overlayContent';
import type { DoorAnchor } from '../scene/buildEncounterContent';
import type { Centre } from '../scene/contract';
import type { EditorSurfaceOptions } from './editorOptions';

export interface EditorInteractionLayerProps {
  root: RefObject<THREE.Object3D | null>;
  doors: readonly DoorAnchor[];
  pois: readonly PoiAnchor[];
  rooms: readonly GridRoom[];
  centre: Centre;
  floorY: number;
  dragLock: DragLock;
  viewKey: string;
  editor: EditorSurfaceOptions;
  reducedMotion?: boolean;
}

export function EditorInteractionLayer(_props: EditorInteractionLayerProps) {
  return null;
}
