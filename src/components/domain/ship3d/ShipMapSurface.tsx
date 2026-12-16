/**
 * ShipMapSurface: the one 2D/3D switch for the three ship map surfaces (Phase 41 plan 04): the BRIDGE ship tab,
 * the STATUS map and the GM preview. A caller passes its own 2D map as `fallback` and never reads `dev_3d` itself.
 *
 * The surface renders 3D only when `dev3d` is the boolean `true` (T-41-14), the narrowed active deck has rooms, a
 * usable ship centre and a scene model that builds (`show3DEncounter`, T-41-13), and a WebGL lease is free (D-01,
 * D-02). Every other case shows the caller's 2D map, so a surface is never blank. With the switch off nothing is
 * built and no lease is taken: the 2D output is unchanged (T-38-41 precedent).
 *
 * Players see every ship room (D-08): `roomVisibility` is passed through as given and never invented here.
 */
import { useMemo, type ReactNode } from 'react';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { ViewOrientation } from '../encounter/geometry/viewOrientation';
import { Ship3DView, type EncounterSurface } from './Ship3DView';
import { narrowToActiveDeck } from './scene/activeDeck';
import type { EncounterOverlayInput } from './scene/overlayInput';
import type { SceneInput } from './scene/sceneInput';
import { buildableOf, deckCountOf, hasCentreOf, show3DEncounter } from './surfaceChoice';
import { useWebGLLease } from './surface/useWebGLLease';

export type ShipSurfaceKind = 'bridge' | 'status' | 'preview';

/** The pose key of a surface: distinct per kind, and never the Phase 40 encounter key (T-41-16). */
export function shipPoseSlug(kind: ShipSurfaceKind, id: string): string {
  return `${kind}.${id}`;
}

export interface ShipMapSurfaceProps {
  /** The developer switch off the wire; only the boolean `true` turns 3D on. */
  dev3d: boolean | undefined;
  /** The scene input; callers pass null when `dev3d` is not true (nothing is built then). */
  input: SceneInput | null;
  isGM: boolean;
  /** The caller's 2D map, shown whenever the surface is not 3D. */
  fallback: ReactNode;
  kind: ShipSurfaceKind;
  /** `'campaign_ship'` or a location slug. */
  mapId: string;
  activeDeckId: string | undefined;
  /** The shared pose off the wire. */
  orientation: ViewOrientation;
  overlay?: EncounterOverlayInput | null;
  ventsVisible?: boolean;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  modelUrl?: string;
  currentDeckId?: string;
  label?: string;
  /** GM-only pass-through fields of the encounter surface. */
  gm?: Pick<EncounterSurface, 'onDoorStatusChange' | 'onVentsToggle' | 'onRoomToggle' | 'tokens' | 'shafts'>;
}

export function ShipMapSurface({
  dev3d,
  input,
  isGM,
  fallback,
  kind,
  mapId,
  activeDeckId,
  orientation,
  overlay,
  ventsVisible,
  roomVisibility,
  doorStatus,
  modelUrl,
  currentDeckId,
  label,
  gm,
}: ShipMapSurfaceProps) {
  // The probe runs only with the switch on; it asks the same questions the encounter view asks (Phase 39).
  const want3D = useMemo(() => {
    // Strict: a string or a number off the wire never enables 3D (T-41-14).
    if (!(dev3d === true) || !input) return false;
    const narrowed = narrowToActiveDeck(roomVisibility ? { ...input, roomVisibility } : input, activeDeckId);
    return show3DEncounter({
      dev3d,
      modelUrl,
      deckCount: deckCountOf(narrowed),
      hasCentre: hasCentreOf(narrowed),
      buildable: buildableOf(narrowed, isGM, roomVisibility),
    });
  }, [dev3d, input, roomVisibility, activeDeckId, modelUrl, isGM]);

  // Hooks may not be conditional: the lease hook always runs and does nothing while disabled.
  const lease = useWebGLLease(want3D);

  if (!want3D || lease === 'refused') return <>{fallback}</>;
  // Pending resolves in the layout effect before paint, so no blank frame is shown.
  if (lease === 'pending') return null;

  const encounter: EncounterSurface = {
    viewOrientation: orientation,
    activeDeckId,
    overlay: overlay ?? null,
    ventsVisible: ventsVisible ?? false,
    mapIdentity: shipPoseSlug(kind, mapId),
    ...gm,
  };

  return (
    <Ship3DView
      isGM={isGM}
      input={input}
      modelUrl={modelUrl}
      roomVisibility={roomVisibility}
      doorStatus={doorStatus}
      currentDeckId={currentDeckId}
      label={label}
      encounter={encounter}
    />
  );
}
