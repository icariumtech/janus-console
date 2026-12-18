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
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { ViewOrientation, ViewProjection } from '../encounter/geometry/viewOrientation';
import type { EditorSurfaceOptions } from './editor/editorOptions';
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

/**
 * Catches a throw from the 3D tree that the canvas's own boundary did not (the model, the camera rig, the overlay
 * UI). It renders nothing and reports once; the surface then shows its 2D map and releases its lease (T-41-13).
 */
class SurfaceErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Opt in behaviour of a surface; each field reaches the encounter surface unchanged. */
export interface ShipMapSurfaceBehaviour {
  /** No ScenePicker: no room pick, POI card, token press or door menu (S1 and S2). */
  passive?: boolean;
  /** False drops the room labels (S2). */
  roomLabels?: boolean;
  /** A transparent canvas so the DOM behind it shows through (S2). */
  transparent?: boolean;
  /** False turns the two-finger twist off (S3). */
  twist?: boolean;
  /**
   * Pan-only top-down camera: one pointer pans, nothing rotates (the editor preview, Phase 42 D-09). Deliberately
   * not `localMode`, which would add the ORBIT VIEW button.
   */
  panOnly?: boolean;
  /** The camera-mode control changes this display only and never writes the wire (S1 and S2, D-05). */
  localMode?: boolean;
  /**
   * What a render error inside the canvas does. 'fallback-2d' shows the 2D map (S2, whose backdrop must never show
   * an error text); the default keeps the in-canvas error text (UI-SPEC Open Item 12).
   */
  failure?: 'signal-lost' | 'fallback-2d';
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
  behaviour?: ShipMapSurfaceBehaviour;
  /**
   * The editor option (Phase 42): forwarded into the encounter object only when `isGM` is true (T-42-02). The caller
   * memoises it; the hologram memo compares it by identity.
   */
  editor?: EditorSurfaceOptions;
  /**
   * A change snaps the camera to the shared pose and clears any local camera mode and stored local pose: the
   * set-ship-location snap (D-06, amended 2026-12-16). Camera only: no deck switch and no backend change.
   */
  resetToken?: string;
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
  behaviour,
  editor,
  resetToken,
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

  // A failure (lost context, render error, a throw) shows the 2D map until the next mount: one warn, no retry loop.
  // The ref makes the warn once even when two failures arrive in one tick.
  const failedRef = useRef(false);
  const [failed, setFailed] = useState(false);
  const fail = useCallback((reason: string) => {
    if (failedRef.current) return;
    failedRef.current = true;
    console.warn(`3D map surface failed (${reason}): showing the 2D map for this surface.`);
    setFailed(true);
  }, []);
  const onContextLost = useCallback(() => fail('WebGL context lost'), [fail]);
  const onRenderError = useCallback(() => fail('render error'), [fail]);
  const onBoundaryError = useCallback(() => fail('the 3D view threw'), [fail]);

  const active = want3D && !failed;
  // Hooks may not be conditional: the lease hook always runs and does nothing while disabled. Failing releases it.
  const lease = useWebGLLease(active);

  // The local camera-mode override (D-05). It lives only in this component: no API call, never the wire. It belongs
  // to one wire projection, rotation and reset token, so any change of those clears it (D-06); the effect also
  // drops the stale entry so a wire that later returns to the old value does not revive it.
  const wireKey = `${orientation.projection}|${orientation.rotationOffset}|${resetToken ?? ''}`;
  const [local, setLocal] = useState<{ projection: ViewProjection; key: string } | null>(null);
  const localProjection = local && local.key === wireKey ? local.projection : null;
  useEffect(() => {
    if (local && local.key !== wireKey) setLocal(null);
  }, [local, wireKey]);
  const wireProjection = orientation.projection;
  const localMode = behaviour?.localMode === true;
  const onProjectionChange = useMemo(
    () =>
      localMode
        ? (next: ViewProjection) => setLocal(next === wireProjection ? null : { projection: next, key: wireKey })
        : undefined,
    [localMode, wireProjection, wireKey],
  );
  const onReset = useCallback(() => setLocal(null), []);
  const effectiveOrientation = useMemo<ViewOrientation>(
    () => (localProjection ? { projection: localProjection, rotationOffset: orientation.rotationOffset } : orientation),
    [localProjection, orientation],
  );

  const twist = behaviour?.twist;
  const panOnly = behaviour?.panOnly;
  const camera = useMemo(
    () => ({ twist, panOnly, localMode, localDiverged: localProjection !== null, onReset, resetToken }),
    [twist, panOnly, localMode, localProjection, onReset, resetToken],
  );
  const transparent = behaviour?.transparent;
  const renderErrorToFallback = behaviour?.failure === 'fallback-2d';
  const canvas = useMemo(
    () => ({ transparent, onContextLost, onRenderError: renderErrorToFallback ? onRenderError : undefined }),
    [transparent, onContextLost, renderErrorToFallback, onRenderError],
  );

  if (!active || lease === 'refused') return <>{fallback}</>;
  // Pending resolves in the layout effect before paint, so no blank frame is shown.
  if (lease === 'pending') return null;

  const encounter: EncounterSurface = {
    viewOrientation: effectiveOrientation,
    activeDeckId,
    overlay: overlay ?? null,
    ventsVisible: ventsVisible ?? false,
    mapIdentity: shipPoseSlug(kind, mapId),
    onProjectionChange,
    passive: behaviour?.passive,
    roomLabels: behaviour?.roomLabels,
    camera,
    canvas,
    ...gm,
    ...(isGM && editor ? { editor } : {}),
  };

  return (
    <SurfaceErrorBoundary onError={onBoundaryError}>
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
    </SurfaceErrorBoundary>
  );
}
