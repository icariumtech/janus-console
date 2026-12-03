/**
 * Ship3DView: the one 3D surface of a ship (Phase 38 plan 11, D-02, D-08, D-12, D-13, D-17).
 *
 * Order of decisions:
 * 1. The fault gate runs first, on every path. A structurally faulty deckplan (a stamped flag on the deck the
 *    viewer holds, or the same rotation and door checks as the 2D map over every deck held) shows
 *    DECKPLAN DATA CORRUPT and mounts nothing, glb-backed maps included. Players get the fixed text only; the GM
 *    also gets the exact lines the 2D map shows (`sceneFaultDetails`).
 * 2. A map with a model.glb keeps the glb hologram (D-08).
 * 3. A model with no nodes renders nothing, so no empty canvas.
 * 4. Otherwise the generated ship is drawn in the shared canvas, with the error boundary keyed on the model key.
 *
 * The viewer kind comes from `isGM` alone, so a player model never holds a hidden room (T-38-17, T-38-21).
 */
import { memo, useMemo } from 'react';
import type { DoorStatusState, RoomVisibilityState } from '@/types/encounterMap';
import { DeckplanFaultScreen } from '../encounter/DeckplanFaultScreen';
import { GM_HOLOGRAM_HINT, HologramCanvas } from '../hologram/HologramCanvas';
import { ShipHologramView } from '../hologram/ShipHologramView';
import { GeneratedShip } from './GeneratedShip';
import { buildSceneModel, type SceneModel } from './scene/buildSceneModel';
import { sceneFaultDetails } from './scene/sceneFault';
import type { SceneInput } from './scene/sceneInput';

export interface Ship3DViewProps {
  /** What the model is built from (`playerSceneInput` or `gmSceneInput`); null when there is no deck data yet. */
  input: SceneInput | null;
  /** The map's model.glb; when set the glb hologram is used instead of the generated ship. */
  modelUrl?: string;
  /** Live room visibility; overrides the payload's own when given. */
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  /** Deck to emphasise; others are dimmed. Empty = no emphasis. */
  currentDeckId?: string;
  isGM: boolean;
  /** Caption shown top-left. */
  label?: string;
}

function sameRecord(a?: Record<string, unknown>, b?: Record<string, unknown>): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

interface GeneratedHologramProps {
  model: SceneModel;
  label?: string;
  roomVisibility?: RoomVisibilityState;
  doorStatus?: DoorStatusState;
  currentDeckId?: string;
  isGM: boolean;
}

/**
 * Memoized on content: consoles re-render every few seconds (polling) with a fresh model object, and any
 * re-render of the Canvas children makes EffectComposer rebuild its bloom pass (see HologramCanvas).
 */
const GeneratedHologram = memo(
  function GeneratedHologram({ model, label, roomVisibility, doorStatus, currentDeckId, isGM }: GeneratedHologramProps) {
    return (
      <HologramCanvas resetKey={model.key} label={label} isGM={isGM} gmHint={GM_HOLOGRAM_HINT}>
        <GeneratedShip
          model={model}
          roomVisibility={roomVisibility}
          doorStatus={doorStatus}
          currentDeckId={currentDeckId}
          isGM={isGM}
        />
      </HologramCanvas>
    );
  },
  (prev, next) =>
    prev.model.key === next.model.key &&
    prev.model.rotationDeg === next.model.rotationDeg &&
    prev.label === next.label &&
    prev.currentDeckId === next.currentDeckId &&
    prev.isGM === next.isGM &&
    sameRecord(prev.roomVisibility, next.roomVisibility) &&
    sameRecord(prev.doorStatus, next.doorStatus),
);

export function Ship3DView({ input, modelUrl, roomVisibility, doorStatus, currentDeckId, isGM, label }: Ship3DViewProps) {
  const model = useMemo(
    () =>
      input
        ? buildSceneModel(
            roomVisibility ? { ...input, roomVisibility } : input,
            { kind: isGM ? 'gm' : 'player' },
          )
        : null,
    [input, roomVisibility, isGM],
  );
  // The detail lines are the GM's alone: a player never receives a deck id or a detail line (D-09 of Phase 37).
  const faultDetails = useMemo(
    () => (input && model?.fault && isGM ? sceneFaultDetails(input) : undefined),
    [input, model, isGM],
  );

  if (model?.fault) return <DeckplanFaultScreen details={faultDetails} />;
  if (modelUrl) {
    return (
      <ShipHologramView
        url={modelUrl}
        roomVisibility={roomVisibility ?? input?.roomVisibility}
        doorStatus={doorStatus}
        currentDeckId={currentDeckId}
        isGM={isGM}
        label={label}
      />
    );
  }
  if (!model || model.nodes.length === 0) return null;
  return (
    <GeneratedHologram
      model={model}
      label={label}
      roomVisibility={roomVisibility ?? input?.roomVisibility}
      doorStatus={doorStatus}
      currentDeckId={currentDeckId}
      isGM={isGM}
    />
  );
}
