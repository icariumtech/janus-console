/**
 * EditorSurfaceOptions: the one option object that carries editor behaviour into the 3D scene (Phase 42).
 *
 * It travels `ShipMapSurface` -> `Ship3DView` (`EncounterSurface.editor`) -> `EncounterHologram` ->
 * `EncounterCanvasContent` -> `SceneLayers`, where the editor layers mount from it. `ShipMapSurface` forwards it only
 * for a GM surface (T-42-02), and `Ship3DView` returns the DECKPLAN DATA CORRUPT screen before the hologram mounts,
 * so no editor layer can exist while a deckplan is faulty (D-10, T-42-11).
 *
 * Identity matters: the hologram memo compares this object by identity (`prev.editor === next.editor`), so the pane
 * must memoise it. Later plans add callbacks and stable signal objects here, never per-render closures.
 */
import type { Cell } from '../tokens/tokenDrop';
import type { EditorHighlightStore, EditorParseSignal } from './editorSignals';

/** The caption of the editor's 3D preview: not gated, so no (DEV) suffix (UI-SPEC, assumption UI-7). */
export const EDITOR_CAPTION = '3D PREVIEW';

export interface EditorSurfaceOptions {
  /** The editor caption line of the surface; the pane sets it to `EDITOR_CAPTION` (plan 07). */
  caption?: string;
  /**
   * A POI was dropped on `cell` (plan 08, D-01, D-03). Returns false when the edit was refused (no edit was made),
   * so the ghost slides home; true (or the pane having no handler) means an edit was applied. Stable: the pane keeps
   * the latest handler in a ref behind this wrapper.
   */
  onPoiDrop?(poiId: string, cell: Cell): boolean;
  /** Published after each committed parse (plan 08): the ghost of a drop is held until the re-parse lands (D-13). */
  parseSignal?: EditorParseSignal;
  /**
   * A door, a POI or a drawn room label was tapped (plan 09, D-11). The pane maps it to the Monaco jump
   * (`onDoorClick`, `onPoiClick`, `onRoomClick`). Stable, like `onPoiDrop`.
   */
  onPick?(kind: 'door' | 'poi' | 'room', id: string): void;
  /**
   * A quick tap on bare floor inside a room (plan 09, D-02). Returns the id of the POI that was added, or null when
   * nothing was added; the layer marks the returned POI. Stable, like `onPoiDrop`.
   */
  onFloorAdd?(cell: Cell): string | null;
  /** The marked element of the 3D preview (plan 09, D-11, UI-8): its own store, never the stock selection store. */
  highlight?: EditorHighlightStore;
}
