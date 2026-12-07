/**
 * GeneratedShip — R3F scene content that draws a `SceneModel` as a see-through hologram, the generated
 * counterpart of hologram/ShipHologram (which loads a glb). Same look (additive fresnel surface plus an outline,
 * coloured by `styleFor` from the encounter-map palette) and the same fog and dim rules (`isRevealed`,
 * `nodeDim`), so the two renderers read as one system.
 *
 * Every node kind is drawn, each with its own material: rooms and corridors, door bars, deck plates and the
 * stepped hull shells (`generate/buildParts`). The whole ship sits under one root group turned by the shared
 * deck rotation, and the camera frames the stack through drei `Bounds`.
 *
 * Geometry is built synchronously, once per `model.key` (never per object identity), so there is no loading
 * state. Nothing here is interactive: no node has an event handler. Must be rendered inside a <Canvas>.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Bounds } from '@react-three/drei';
import { COLORS } from '../encounter/renderer/mapColors';
import type { DoorStatusState, RoomVisibilityState } from '../../../types/encounterMap';
import { shipRootRotationY } from './scene/contract';
import type { SceneModel } from './scene/buildSceneModel';
import { applyNodeStyles, assembleRoot, buildParts, disposeParts } from './scene/generate/buildParts';

export interface GeneratedShipProps {
  model: SceneModel;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** Deck to emphasise; others are dimmed. Empty = no emphasis. */
  currentDeckId?: string;
  /** GM sees hidden rooms (dimmed); players do not see them at all. */
  isGM?: boolean;
  /**
   * Frame the stack with drei `Bounds` (default). The encounter view passes false: its CameraRig owns the camera
   * and `Bounds` would fight it from its own frame loop.
   */
  fit?: boolean;
  /** Extra yaw in degrees on top of the authored deck rotation (the GM's rotation offset). Default 0. */
  yawDeg?: number;
}

export function GeneratedShip({
  model,
  roomVisibility,
  doorStatus,
  currentDeckId = '',
  isGM = false,
  fit = true,
  yawDeg = 0,
}: GeneratedShipProps) {
  // Keyed on the content key string: the model object is rebuilt on every poll, its geometry only when it changes.
  const { root, parts, box } = useMemo(() => {
    const built = buildParts(model);
    return { parts: built, ...assembleRoot(built) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.key]);

  useEffect(() => () => disposeParts(parts), [parts]);

  // Visibility, emphasis and door status: update uniforms in place, no rebuild.
  useEffect(() => {
    applyNodeStyles(parts, { roomVisibility, doorStatus, currentDeckId, isGM });
  }, [parts, roomVisibility, doorStatus, currentDeckId, isGM]);

  const rotationY = shipRootRotationY(model.rotationDeg + yawDeg);
  const gridProps = useMemo(() => {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    center.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
    // The root turns, so size the grid by the footprint diagonal rather than the unrotated width.
    const extent = Math.ceil(Math.hypot(size.x, size.z) * 1.2);
    return { extent, position: [center.x, box.min.y - 2, center.z] as const };
  }, [box, rotationY]);

  if (parts.length === 0) return null;
  const turned = (
    <group rotation-y={rotationY}>
      <primitive object={root} />
    </group>
  );
  return (
    <>
      {fit ? (
        <Bounds fit clip observe margin={0.9}>
          {turned}
        </Bounds>
      ) : (
        turned
      )}
      <gridHelper
        args={[gridProps.extent, Math.max(10, Math.round(gridProps.extent / 4)), COLORS.borderMain, COLORS.borderSubtle]}
        position={[...gridProps.position]}
        material-transparent
        material-opacity={0.22}
        material-depthWrite={false}
      />
    </>
  );
}
