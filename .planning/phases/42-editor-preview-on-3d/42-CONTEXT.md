# Phase 42: Editor Preview on 3D - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

The deckplan editor's live preview (bottom pane of the 60/40 split beside Monaco) renders the Phase 39/40 3D view top-down. POI drag, POI add and a new door drag along its wall each write a surgical YAML text edit into the Monaco buffer; comments and formatting elsewhere stay untouched. Deck tabs and click-to-jump keep working.

Requirements: EDIT-07, EDIT-08.

Not in this phase: Blender pipeline (43), glb models (44), props (45), deleting the 2D renderer (47), moving a door to a different wall, orbit in the editor.

Carried from earlier phases (locked): 3D view behind the `MapPreview` / `ShipMapSurface` facade, one Canvas per visible surface that releases its WebGL lease on unmount (41 D-01/D-02), fixed-position doors only (37), Phase 40 token drag mechanics, phone budget ~150 draw calls / DPR cap 1.5 / `frameloop="demand"`. `/gmconsole/` is never phone-tested.

</domain>

<decisions>
## Implementation Decisions

### POI drag and add (EDIT-07)
- **D-01:** POI drag **reuses the Phase 40 token drag**: ground-plane drag that starts after 5 px, locks the camera while held, shows a ghost and a target marker, and snaps the drop to a grid cell.
- **D-02:** A **tap on an empty floor cell adds a POI** (parity with today's `onEmptyCellClick` → `buildAddPoiEdit`, then Monaco jumps to the new POI).
- **D-03:** A POI dropped in another room keeps using **`buildPoiRoomMoveEdit`** (moves the POI between a room's `poi:` list and the deck list, as the 2D editor does). Position-only edits use `buildPositionEdit`.

### Door drag (EDIT-08)
- **D-04:** The GM **drags the door icon directly** (same 5 px start and camera lock). The touch hit radius must be enlarged (44 px minimum).
- **D-05:** The door **snaps to a grid step along its wall**, clamped so the door and its width stay on the wall segment.
- **D-06:** The door **stays on the wall it started on** and clamps at the segment ends; it never jumps to another wall. Moving a door to another wall remains a YAML edit.
- **D-07:** New builder **`buildDoorPositionEdit`** in `deckplanYamlEdits.ts` writes the door's fixed `position` (never `along`), surgical like the POI builders. Drag target is the door's stable `id` (Phase 37).

### Preview surface and camera
- **D-08:** The editor preview is **3D always, with 2D as the fallback** when WebGL is unavailable or the deck has no buildable rooms, via `ShipMapSurface` (as GM previews already do). It is not kept behind the dev switch. — **Reversibility:** costly — the editor stops using the 2D body as its primary path; Phase 47 would otherwise delete it anyway.
- **D-09:** **Top-down only** (orthographic, pan and zoom). No orbit and no projection toggle in the editor. Drags need the flat ground plane.
- **D-10:** Door, shaft and rotation faults keep **refusing** exactly as today (`withFaults` marks the map data, the 3D view refuses to draw, the warning strips explain it).

### Picking and feedback
- **D-11:** A tap on a room, door or POI **jumps Monaco** (`jumpToElement`) **and highlights** the picked element in 3D.
- **D-12:** A drag shows a **ghost plus target marker**; a refused edit (builder returns null or invalid drop) **slides the ghost home over 200 ms**, like Phase 40 token drag.
- **D-13:** After a drop the **ghost is held at the drop cell until the debounced (200 ms) re-parse lands**, so there is no flash back to the old position. If the parse fails the ghost slides home.

### Claude's Discretion
- Wrapper API and where the editor-mode picking and drag callbacks attach to `ShipMapSurface`/`EncounterScene`.
- Selection highlight style and how it reuses `selectionStore`.
- Whether the grid step for doors is whole or half cells, per the existing door `position` conventions in the shipped decks.
- How the existing 2D editor callbacks (`onPoiMove`, `onEmptyCellClick`, `onDoorClick`) map onto the 3D picker.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/ROADMAP.md` §"Phase 42" (goal, criteria, Reuses, Notes)
- `.planning/REQUIREMENTS.md` — EDIT-07, EDIT-08
- `.planning/PARITY.md` — finish the editor rows (Phase 42 owns them); each new row needs a "glb ship parity" line per 41 D-09
- `.planning/phases/41-map-surfaces-on-3d/41-CONTEXT.md` — context strategy, facade, local pose
- `.planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-CONTEXT.md` — token drag, camera lock
- `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-CONTEXT.md` — camera, gestures, budget
- `.planning/phases/37-fixed-position-doors/` — door model (id plus fixed position, no `along`)

### Schema
- `docs/schemas/schema-galaxy.md`, `docs/schemas/schema-encounters.md` — deckplan door/POI field shape (update only if a field changes)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/gm/views/deckplan/deckplanYamlEdits.ts`: `buildPositionEdit`, `buildAddPoiEdit`, `buildPoiRoomMoveEdit` (add `buildDoorPositionEdit` here)
- `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx`: debounced re-parse, last-good state, deck selector, fault strips; renders `MapPreview` with `editable`, `viewControl={{ mode: 'local' }}` and no `scene3d` today
- `src/components/gm/MapPreview.tsx` → `ShipMapSurface` (`scene3d` prop picks 3D with the 2D body as fallback)
- `src/components/gm/views/FileEditorView.tsx` (~L276–453): `onPoiMove`, `onEmptyCellClick`, `jumpToElement`, applies `TextEdit`s to Monaco
- `src/components/domain/ship3d/` — token drag layers (`tokens/tokenDrag`, `dragLock`), `ScenePicker`, `selectionStore`, `CameraRig`

### Established Patterns
- Surgical edits via the `yaml` CST (`parseDocument` with `LineCounter`), returning a `TextEdit` or null; never `yaml.dump`
- Camera pose: local mode in the editor; one Canvas per visible surface

### Integration Points
- `DeckplanPreviewPane` ↔ `FileEditorView` callbacks; `ShipMapSurface` ↔ `EncounterScene` picking

</code_context>

<specifics>
## Specific Ideas

- ROADMAP Notes: picking in a top-down 3D view on touch hardware needs a prototype before planning (the plan should include an early prototype or spike task).

</specifics>

<deferred>
## Deferred Ideas

- Moving a door onto a different wall by drag — YAML edit only for now.
- Orbit/perspective in the editor preview — not needed for authoring.

</deferred>

---

*Phase: 42-Editor Preview on 3D*
*Context gathered: 2026-12-17*
