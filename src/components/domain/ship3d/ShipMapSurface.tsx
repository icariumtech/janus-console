/** Skeleton for the RED commit: right exports, always the 2D fallback. */
import type { ReactNode } from 'react';
import type { ViewOrientation } from '../encounter/geometry/viewOrientation';
import type { SceneInput } from './scene/sceneInput';

export type ShipSurfaceKind = 'bridge' | 'status' | 'preview';

export function shipPoseSlug(_kind: ShipSurfaceKind, _id: string): string {
  return '';
}

export interface ShipMapSurfaceProps {
  dev3d: boolean | undefined;
  input: SceneInput | null;
  isGM: boolean;
  fallback: ReactNode;
  kind: ShipSurfaceKind;
  mapId: string;
  activeDeckId: string | undefined;
  orientation: ViewOrientation;
}

export function ShipMapSurface({ fallback }: ShipMapSurfaceProps) {
  return <>{fallback}</>;
}
