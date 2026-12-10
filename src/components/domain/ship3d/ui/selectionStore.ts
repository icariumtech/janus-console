/**
 * selectionStore - one external store for the encounter view's selected POI, door, room or token, the selected
 * anchor's screen position and the pose-divergence flag (Phase 39 plan 15, VIEW-04, VIEW-05, T-39-32; plan 17
 * adds the GM-only room selection, T-39-41; Phase 40 plan 07 adds the token selection, D-07, behind
 * tokensAllowed).
 *
 * No React in here. The store keeps everything that changes with a tap outside the Canvas children, so
 * opening or closing a POI card never re-renders them and the bloom pass is not rebuilt (Phase 38
 * memoisation rule). The DOM overlay reads it with useSyncExternalStore, so every snapshot is an immutable
 * object replaced only on a real change.
 */

export type Selection = {
  kind: 'poi' | 'door' | 'room' | 'token';
  id: string;
  /**
   * Room only: the tapped point on the room floor in ship-root space. The card anchors here, not at the room's
   * label point, which can be far from the tap (and off screen) on a large room.
   */
  point?: [number, number, number];
} | null;

export interface AnchorScreen {
  x: number;
  y: number;
  visible: boolean;
}

export interface StoreSnapshot {
  selection: Selection;
  /** Selected anchor in CSS px of the canvas; null with no selection or before the first projection. */
  anchor: AnchorScreen | null;
  /** True when this display's pose differs from the shared pose (shows RESET VIEW). */
  diverged: boolean;
}

export interface SelectionStore {
  getSnapshot(): StoreSnapshot;
  subscribe(listener: () => void): () => void;
  select(selection: Selection): void;
  setAnchorScreen(anchor: AnchorScreen | null): void;
  setDiverged(diverged: boolean): void;
}

export interface SelectionStoreOptions {
  /**
   * False on a player display: a door selection is then ignored, a second line of defence behind the
   * picker's allowDoorPick (T-39-32).
   */
  doorsAllowed: boolean;
  /**
   * True only on the GM surface: a room selection is then accepted. Omitted or false (fail closed) on a
   * player display, where a room selection is ignored, the second line of defence behind the picker's
   * allowRoomPick (T-39-41).
   */
  roomsAllowed?: boolean;
  /**
   * True only where a token card may open (the surface has tokens to show). Omitted or false (fail closed):
   * a token selection is then ignored, so no card opens (D-07).
   */
  tokensAllowed?: boolean;
}

type Point3 = [number, number, number];

function samePoint(a: Point3 | undefined, b: Point3 | undefined): boolean {
  if (a === b) return true;
  return !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

export function createSelectionStore({
  doorsAllowed,
  roomsAllowed = false,
  tokensAllowed = false,
}: SelectionStoreOptions): SelectionStore {
  let snapshot: StoreSnapshot = { selection: null, anchor: null, diverged: false };
  const listeners = new Set<() => void>();

  const commit = (next: StoreSnapshot): void => {
    snapshot = next;
    // Copy so a listener that unsubscribes during the loop does not skip another.
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        console.error('ship3d: a selection store subscriber threw', error);
      }
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    select(selection) {
      if (selection?.kind === 'door' && !doorsAllowed) return;
      if (selection?.kind === 'room' && !roomsAllowed) return;
      if (selection?.kind === 'token' && !tokensAllowed) return;
      const current = snapshot.selection;
      if (current === selection) return;
      if (
        current &&
        selection &&
        current.kind === selection.kind &&
        current.id === selection.id &&
        samePoint(current.point, selection.point)
      ) {
        return;
      }
      // A new selection starts without an anchor: the old one belongs to the previous target.
      commit({ ...snapshot, selection, anchor: null });
    },
    setAnchorScreen(anchor) {
      const current = snapshot.anchor;
      if (anchor === null) {
        if (current === null) return;
        commit({ ...snapshot, anchor: null });
        return;
      }
      const next: AnchorScreen = { x: Math.round(anchor.x), y: Math.round(anchor.y), visible: anchor.visible };
      if (current && current.x === next.x && current.y === next.y && current.visible === next.visible) return;
      commit({ ...snapshot, anchor: next });
    },
    setDiverged(diverged) {
      if (snapshot.diverged === diverged) return;
      commit({ ...snapshot, diverged });
    },
  };
}
