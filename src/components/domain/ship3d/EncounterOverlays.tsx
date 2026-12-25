/**
 * EncounterOverlays — R3F component that mounts the overlay content of the active deck: blueprint detail linework,
 * vent polylines, POI floor decals and door status icons (Phase 39 plan 10, VIEW-04, VIEW-05, DET-04).
 *
 * The content is pure three.js (`scene/overlayContent`) built from the viewer-aware overlay model (`overlayModel`),
 * so fog is decided there and never here: a player's model follows exactly the rooms that are drawn (a room still
 * growing counts, a pending reveal does not) and the GM's follows `roomVisibility` with ghosts. This component only
 * decides when to rebuild, keeps the icon sprites at 16 CSS px for the viewport pixel ratio, and releases GPU
 * resources. A player's doors, details and POIs leave with the end of their room's fall (retention, plan 39-18);
 * vents stay a layer of their own (D-R1) and follow the GM's switch alone.
 *
 * The scene fields arrive as props that match `SceneContext` structurally (this file does not import the scene
 * component): the composition (plan 12) passes the context fields in. Must be rendered inside a <Canvas>.
 *
 * Content is built in an effect, not a memo, so disposal in the cleanup is safe under double-invoked effects.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import type { DoorAnchor } from './scene/buildEncounterContent';
import { DOOR_STATUSES, type Centre, type DoorStatus } from './scene/contract';
import { createIconProvider, type IconProvider } from './scene/iconTextures';
import { buildOverlayContent, type OverlayContent, type PoiAnchor } from './scene/overlayContent';
import { overlayContentKey, type EncounterOverlayInput } from './scene/overlayInput';
import { buildOverlayModel, createOverlayRetention, type OverlayRetention } from './scene/overlayModel';

export interface EncounterOverlaysProps {
  overlay: EncounterOverlayInput | null;
  viewer: 'player' | 'gm';
  roomVisibility: RoomVisibilityState;
  ventsVisible: boolean;
  doorStatus: DoorStatusState;
  /** The rooms currently drawn (player fog); a room mid-hide still counts. */
  drawnRoomIds: ReadonlySet<string>;
  doors: readonly DoorAnchor[];
  centre: Centre;
  floorY: number;
  /** Told the POI anchors whenever the content is rebuilt (the picker and the overlay UI read them). */
  onPoiAnchors?: (anchors: PoiAnchor[]) => void;
}

function isDoorStatus(value: unknown): value is DoorStatus {
  return typeof value === 'string' && (DOOR_STATUSES as readonly string[]).includes(value);
}

export function EncounterOverlays({
  overlay,
  viewer,
  roomVisibility,
  ventsVisible,
  doorStatus,
  drawnRoomIds,
  doors,
  centre,
  floorY,
  onPoiAnchors,
}: EncounterOverlaysProps) {
  const invalidate = useThree((state) => state.invalidate);
  const dpr = useThree((state) => state.viewport.dpr);
  const [icons, setIcons] = useState<IconProvider | null>(null);
  const [content, setContent] = useState<OverlayContent | null>(null);

  // One icon provider per mount; a late-loading icon asks the demand loop for a frame.
  useEffect(() => {
    const provider = createIconProvider({ onTextureReady: () => invalidate() });
    setIcons(provider);
    return () => {
      provider.dispose();
      setIcons(null);
    };
  }, [invalidate]);

  // What this viewer may see: a player's items follow the drawn rooms, the GM's follow roomVisibility ghosts.
  // A hiding room keeps its POIs and detail groups until its fall ends. `apply` is idempotent for equal inputs, so a
  // double-invoked memo is harmless.
  const retentionRef = useRef<OverlayRetention | null>(null);
  if (!retentionRef.current) retentionRef.current = createOverlayRetention();
  const contentKey = overlayContentKey(overlay);
  const model = useMemo(() => {
    const retention = retentionRef.current!;
    if (!overlay) {
      retention.reset();
      return null;
    }
    const base = buildOverlayModel(
      overlay,
      { kind: viewer },
      { roomVisibility, presentRoomIds: viewer === 'player' ? drawnRoomIds : undefined, ventsVisible },
    );
    return retention.apply(base, { viewer, deckId: overlay.deckId, drawnRoomIds, roomVisibility });
  },
    // The content key stands for the overlay payload: the model is rebuilt when content changes, not per poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contentKey, viewer, roomVisibility, drawnRoomIds, ventsVisible],
  );

  // The anchors with the live status, so an icon follows a door status change without a scene rebuild.
  const liveDoors = useMemo(
    () => doors.map((door) => (isDoorStatus(doorStatus[door.id]) ? { ...door, status: doorStatus[door.id] } : door)),
    [doors, doorStatus],
  );

  // A door is a ghost for the GM when every one of its rooms is hidden.
  const ghostDoorIds = useMemo(() => {
    const ids = new Set<string>();
    if (viewer !== 'gm') return ids;
    for (const door of doors) {
      if (door.roomIds.length > 0 && door.roomIds.every((roomId) => roomVisibility[roomId] === false)) ids.add(door.id);
    }
    return ids;
  }, [viewer, doors, roomVisibility]);

  useEffect(() => {
    if (!model || !icons) {
      setContent(null);
      return;
    }
    const built = buildOverlayContent({ overlay: model, centre, floorY, doors: liveDoors, ghostDoorIds, icons, dpr });
    setContent(built);
    invalidate();
    return () => built.dispose();
    // dpr is applied below through setDpr: a ratio change must not rebuild the content. The centre is keyed on
    // its numbers so a parent that makes a new object each render does not rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, icons, centre.cx, centre.cy, floorY, liveDoors, ghostDoorIds, invalidate]);

  useEffect(() => {
    content?.setDpr(dpr);
    invalidate();
  }, [content, dpr, invalidate]);

  useEffect(() => {
    if (content) onPoiAnchors?.(content.poiAnchors);
    else onPoiAnchors?.([]);
  }, [content, onPoiAnchors]);

  if (!overlay || !content) return null;
  return <primitive object={content.root} />;
}
