/**
 * EncounterScene — the live 3D encounter scene as thin R3F glue (Phase 39 plan 09, D-03, D-05, D-06, VIEW-02,
 * VIEW-03, DET-04). Must be rendered inside a <Canvas>.
 *
 * The logic lives in headless classes: `createSceneController` (reveal partition, retained hiding rooms, content swap,
 * transient wall heights, drawn-room set) and `createYawDriver` (the 0.5 s eased shortest-path turn). This component
 * mounts them once, feeds the controller the model, viewer, fog, door status and the 2D cascade's animation entries
 * (`useRoomRevealAnimations`, enabled for players without reduced motion), and runs both from `useFrame`.
 *
 * With `frameloop="demand"` a frame is requested only when something changes (new inputs, a yaw offset) or while a
 * reveal or a yaw tween is running; React state is never touched per frame. The drawn set and the door anchors reach
 * React through `useSyncExternalStore`, which re-renders only when the controller says they changed.
 *
 * The camera is owned by CameraRig: no auto-fit wrapper and no grid helper here. The wire offset is applied through
 * the yaw group's rotation only, never baked into the model or its key (D-R2, Pitfall 1). Every clock read of the scene
 * lives in this file; the controller and the driver take time as a parameter.
 *
 * No jsdom render test: R3F intrinsic elements need a WebGL canvas. The behaviour is covered by the controller and
 * driver tests, `tsc` and the plan 12 browser check.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
} from 'react';
import type * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { DoorStatusState, GridRoom, RoomVisibilityState } from '@/types/encounterMap';
import { useRoomRevealAnimations, type RoomAnimEntry } from '../encounter/animation/useRoomRevealAnimations';
import type { RotationOffset } from '../encounter/geometry/viewOrientation';
import { prefersReducedMotion } from '../encounter/useOrientationTransition';
import { createYawDriver, type YawDriver } from './camera/yawDriver';
import type { DoorAnchor } from './scene/buildEncounterContent';
import type { SceneModel } from './scene/buildSceneModel';
import { createSceneController, type SceneController } from './scene/sceneController';

/** What overlay children get: the drawn rooms (details, POIs and vents follow them), the door anchors and the yawed root. */
export interface SceneContext {
  drawnRoomIds: ReadonlySet<string>;
  /** The current content's door anchors, so overlays and the picker use the same points as the drawn bars. */
  doors: readonly DoorAnchor[];
  /** The yaw group: picking and label projection read its world matrix. */
  root: RefObject<THREE.Object3D | null>;
}

export interface EncounterSceneProps {
  model: SceneModel;
  viewer: 'player' | 'gm';
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** The active deck's rooms, for the reveal hook. Keep the identity stable between polls. */
  rooms: GridRoom[];
  /** Changes when the map changes, so the hook does not animate a map switch. */
  mapIdentity: string;
  /** The GM's rotation offset off the wire. */
  rotationOffset: RotationOffset;
  currentDeckId?: string;
  /** Receives the yaw group (the yawed root), for picking and label projection outside this component. */
  rootRef?: MutableRefObject<THREE.Group | null>;
  /** Overlay slot, rendered inside the yaw group so it turns with the ship. */
  children?: (ctx: SceneContext) => ReactNode;
}

interface Handle {
  controller: SceneController;
  driver: YawDriver;
}

const NO_ENTRIES: ReadonlyMap<string, RoomAnimEntry> = new Map();

function makeHandle(authoredDeg: number, offsetDeg: number): Handle {
  return { controller: createSceneController(), driver: createYawDriver({ authoredDeg, offsetDeg }) };
}

export function EncounterScene({
  model,
  viewer,
  roomVisibility,
  doorStatus,
  rooms,
  mapIdentity,
  rotationOffset,
  currentDeckId,
  rootRef,
  children,
}: EncounterSceneProps) {
  const invalidate = useThree((state) => state.invalidate);
  const reducedMotion = prefersReducedMotion();
  const [handle, setHandle] = useState<Handle>(() => makeHandle(model.rotationDeg, rotationOffset));
  const { controller, driver } = handle;
  const yawGroup = useRef<THREE.Group | null>(null);

  // Dispose once on unmount. A disposed controller cannot be reused (a re-run of the effect after its cleanup), so a
  // fresh handle replaces it.
  useEffect(() => {
    if (controller.isDisposed()) {
      setHandle(makeHandle(model.rotationDeg, rotationOffset));
      return undefined;
    }
    return () => controller.dispose();
    // The replacement handle reads the props of this render on purpose; they are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);

  const animations = useRoomRevealAnimations({
    visibility: roomVisibility,
    rooms,
    mapIdentity,
    enabled: viewer === 'player' && !reducedMotion,
  });
  const entries = viewer === 'player' && !reducedMotion ? animations : NO_ENTRIES;

  useLayoutEffect(() => {
    controller.setInputs({ model, viewer, roomVisibility, doorStatus, entries, reducedMotion, currentDeckId });
    invalidate();
  }, [controller, model, viewer, roomVisibility, doorStatus, entries, reducedMotion, currentDeckId, invalidate]);

  // The authored deck rotation: no tween, and applied before the first frame so the ship never flashes unrotated.
  useLayoutEffect(() => {
    driver.setAuthored(model.rotationDeg);
    if (yawGroup.current) driver.apply(yawGroup.current, performance.now());
    invalidate();
  }, [driver, model.rotationDeg, invalidate]);

  // The wire offset: a change turns the ship through the shortest 0.5 s tween.
  useEffect(() => {
    driver.setOffset(rotationOffset, performance.now(), reducedMotion);
    invalidate();
  }, [driver, rotationOffset, reducedMotion, invalidate]);

  useFrame(() => {
    const now = performance.now();
    const tick = controller.tick(now);
    const yaw = yawGroup.current ? driver.apply(yawGroup.current, now) : { animating: false };
    if (tick.animating || tick.contentChanged || yaw.animating) invalidate();
  });

  const drawnRoomIds = useSyncExternalStore(controller.subscribe, controller.drawnRoomIds);
  const doors = useSyncExternalStore(controller.subscribe, controller.doors);

  return (
    <group
      ref={(group: THREE.Group | null) => {
        yawGroup.current = group;
        if (rootRef) rootRef.current = group;
      }}
    >
      <primitive object={controller.group} />
      {children?.({ drawnRoomIds, doors, root: yawGroup })}
    </group>
  );
}
