# Phase 42: Editor Preview on 3D - Research

**Researched:** 2026-12-17
**Domain:** Deckplan editor live preview (React 19, R3F 9.5 ship3d surface), pointer drag, surgical YAML text patches
**Confidence:** MEDIUM overall. Code facts are HIGH (read in this session, cited by path and line). Touch picking at 44 px is LOW until the prototype gate runs on the GM touch screen. Planner decisions are tagged [ASSUMED] and listed in the Assumptions Log.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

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

### Deferred Ideas (OUT OF SCOPE)
- Moving a door onto a different wall by drag — YAML edit only for now.
- Orbit/perspective in the editor preview — not needed for authoring.

### Scope notes from CONTEXT (not locked decisions)
Not in this phase: Blender pipeline (43), glb models (44), props (45), deleting the 2D renderer (47), moving a door to a different wall, orbit in the editor. Carried from Phases 37, 40 and 41: 3D view behind the `MapPreview` / `ShipMapSurface` facade, one Canvas per visible surface that releases its WebGL lease on unmount, fixed-position doors only, phone budget of about 150 draw calls with DPR cap 1.5 and `frameloop="demand"`.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description (REQUIREMENTS.md) | Research Support |
|----|-------------------------------|------------------|
| EDIT-07 | The deckplan editor's live preview is 3D top-down; POI drag and add still make surgical YAML edits | `MapPreview` 3D path via `ShipMapSurface` (Architecture Pattern 1); reuse of `tokenDrag.ts` state machine and `dragLock` (Pattern 3); `buildPoiRoomMoveEdit` and `buildAddPoiEdit` (Findings B1, B6); picker rules (Finding B5) |
| EDIT-08 | GM can drag a door along a wall in the editor preview, writing its fixed position | New `buildDoorPositionEdit` must patch only the `x` and `y` scalars (Finding B2); wall-run rule from `doorNormalizer.ts` (Pattern 5); door pick proxy at 44 px (`PICK_RADIUS_PX`, Finding B5) |
</phase_requirements>

## Summary

Phase 42 wires an existing 3D surface into the deckplan editor and adds two drag gestures. Almost every building block already exists in the repo: the `ShipMapSurface` facade with its lease and 2D fallback, the Phase 40 token drag state machine (`tokenDrag.ts`), the camera lock (`dragLock.ts`), the ground-plane pick (`groundPointAt`), the door wall-fit rules in `doorNormalizer.ts`, and the CST-based YAML builders. The work is mostly integration, with a few gaps the CONTEXT and UI-SPEC do not mention.

The most important findings are blockers, not details. (1) The YAML builders test room membership against `polygon` only, but 79 of 196 rooms in the shipped decks are `rects`, including 74 of 76 on the `cronus` ship. (2) Passing a door's position through `buildPositionEdit` would silently delete its `angle`. (3) The 3D stack refuses to draw unless `dev3d` is the literal `true` and a `grid_center` exists, and the editor has neither as-is. (4) The stock top-down camera maps left-drag to yaw, and the picker treats element taps as 300 ms taps, which conflicts with the UI-SPEC. Each is detailed below with evidence.

Recommended order: run the touch-screen prototype gate first (ROADMAP note; it is a device check, not something research can settle), then fix the builders and add goldens, then wire the surface, then add the drag layers.

**Primary recommendation:** Build the editor surface on `ShipMapSurface` with a client-side `gridCenter` derived from the buffer and a literal `dev3d` of `true`. Reuse `tokenDrag.ts` and `dragLock.ts` for the drag machine, and write a new pure door clamp that reuses the `doorNormalizer.ts` wall-run logic after exporting it. Make `buildDoorPositionEdit` patch the two scalars, and make room membership footprint-aware (rects, circles, holes) and identical between the verdict and the builder.

## Findings That Change the Plan (verified this session)

Each finding gives the evidence and what the planner must do about it. Tags follow the provenance rules: `[VERIFIED: path:lines]` means the source was read in this session and the quoted text appears beside the claim.

### B1. Builders ignore rect and circle rooms (blocking for cronus and for D-03)

`[VERIFIED: src/components/gm/views/deckplan/deckplanYamlEdits.ts:373-377]`
```
function _findRoomForPoint(rooms: DeckplanRoom[], x: number, y: number): DeckplanRoom | null {
  for (const room of rooms) {
    if (Array.isArray(room.polygon) && _pointInPolygon(x, y, room.polygon)) return room;
  }
```

`[VERIFIED: docs/schemas/schema-encounters.md:182]` `Exactly one of \`rects\`, \`polygon\`, or \`circle\` must be present (shape field).`

Counts from parsing the shipped decks with PyYAML in this session (`.venv/bin/python`):

| Deck file | rects | polygon | circle |
|---|---|---|---|
| data/ships/cronus/deckplan.yaml | 74 | 2 | 0 |
| data/ships/demeter/deckplan.yaml | 0 | 70 | 0 |
| data/ships/somnus/deckplan.yaml | 0 | 15 | 0 |
| data/ships/patrol_gunboat/deckplan.yaml | 0 | 12 | 0 |
| data/campaign/ship/deckplan.yaml | 0 | 18 | 0 |
| data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml | 5 | 0 | 0 |
| **Total** | **79** | **117** | **0** |

Consequences, which follow from the code above:
- `buildAddPoiEdit` on a rect room sends the POI to the deck-level `poi:` list (fallback at `deckplanYamlEdits.ts:240-241`: `// Fallback: no room found (click outside all polygons) — add to deck-level poi list.`).
- `buildPoiRoomMoveEdit` treats a rect-room drop as "no target room" and returns a position-only edit (`deckplanYamlEdits.ts:564-566`), so a cross-room drop leaves the POI in its old room list.
- `buildPoiRoomMoveEdit` has no test at all. `grep` finds it only in `deckplanYamlEdits.ts` and `FileEditorView.tsx`, and the existing test file covers `buildPositionEdit` and `buildAddPoiEdit` only.
- The 3D verdict uses footprint-aware membership (`roomAtGrid`, Finding B6), so the 3D verdict and the builder disagree on rect rooms.

Planner action: make membership footprint-aware in the builders (rects, circle with inclusive radius, polygon, holes, matching `roomPick.ts` `footprintOf`/`holdsPoint`). Move that pure logic out of `ship3d/ui/roomPick.ts` if the builder should not import three.js (`roomPick.ts` imports `three`). Add goldens for rect, circle, polygon and hole rooms, and for `buildPoiRoomMoveEdit` in general, before reusing it.

### B2. `buildPositionEdit` would delete a door's angle (blocking for EDIT-08)

`[VERIFIED: deckplanYamlEdits.ts:161]` `text: \`{x: ${newX}, y: ${newY}}\`,`

Door positions are `{x, y, angle}`:
- `[VERIFIED: docs/schemas/schema-encounters.md:215]` `| \`position\` | mapping | yes | \`{x, y, angle}\`: door center in grid coords |`
- `[VERIFIED: data/ships/cronus/deckplan.yaml:110]` `    position: {x: 26, y: 32, angle: 0}`

Reusing `buildPositionEdit` on a door would replace `{x: 26, y: 32, angle: 0}` with `{x: 27, y: 33}`, which drops `angle` and fails the door structure check (the loader's "missing position" fault). `buildDoorPositionEdit` must replace only the `x` and `y` scalar ranges, leaving `angle` and the rest of the text alone. UI-SPEC's test list already says this. The planner must not copy `buildPositionEdit`'s whole-value approach.

Shipped door values are not all whole numbers. The UI-SPEC says 14 quarter-cell coordinates. A parse this session finds 15 quarter values (`.25` or `.75`) across 210 doors:
`[VERIFIED: PyYAML parse of the six shipped deckplans, this session]` quarter values = 15, doors = 210, doors with width > 1 = 99.

### B3. The 3D stack refuses to draw without `dev3d` and a centre

`[VERIFIED: src/components/domain/ship3d/ShipMapSurface.tsx:122]` `if (!(dev3d === true) || !input) return false;`

`[VERIFIED: src/components/domain/ship3d/surfaceChoice.ts:92-95]`
```
export function show3DEncounter({ dev3d, modelUrl, deckCount, hasCentre, buildable }: Show3DEncounterArgs): boolean {
  if (dev3d !== true) return false;
  if (typeof modelUrl === 'string' && modelUrl.length > 0) return true;
  return deckCount >= 1 && hasCentre === true && buildable === true;
```

The editor cannot simply turn the switch on for the same reason the 3D view needs a centre:
- `[VERIFIED: src/components/domain/ship3d/scene/contract.ts:29]` `/** Ship centre in grid units; always the server's \`model_settings.grid_center\` (D-10). */`
- `hasCentreOf` checks `settings.gridCenter` (`surfaceChoice.ts`), and `gmSceneInput` fills it only from `model_settings.grid_center` (`scene/sceneInput.ts`, `readGridCenter`).
- The server formula is `[VERIFIED: core/ship_scene.py:99-102]`: `if not xs: return None` / `center = [(min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2]`. Inputs are hull vertices (shared and per-deck, `holes` excluded), room polygon vertices, circle extents (`cx ± r`) and rect corners, and hidden rooms count.

Planner action: a pure client `gridCentre` function that mirrors this formula, pinned to a shared golden file (Validation Architecture). Pass `dev3d={true}` from the editor caller with a comment that it is deliberate (UI-SPEC Finding 4 and D-08). Do not pass `modelUrl`: a glb would make `show3DEncounter` return true without a deck check, and the editor has no glb (UI-SPEC open item 11).

A wrong centre cannot corrupt a write. Both the pointer-to-grid conversion and the drawing use the same centre, so the centre only changes framing and the `hasCentre` gate. This matches UI-SPEC Open Item 2.

### B4. Stock top-down controls yaw on left-drag, and twist is on by default

`[VERIFIED: src/components/domain/ship3d/camera/cameraModes.ts:211-213]`
```
'top-down': {
  mouseButtons: { left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.ZOOM },
  touches: { one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.TOUCH_TRUCK },
```
`[VERIFIED: cameraModes.ts:202-203]` `camera-controls 3.1.2 has no Shift binding and no twist gesture` and the comment on the same block says left drag is "the rotate action (a yaw, because the polar angle is locked)".

UI-SPEC requires "left-drag on bare floor pans. No yaw on E1". So the editor needs its own pan-only action map, which is a change to `controlActionsFor` (a new variant, not `'top-down'`). Also pass `twist={false}`: `[VERIFIED: src/components/domain/ship3d/camera/CameraRig.tsx:68-69]` `/** Two-finger twist yaws the view (default true). A passive map surface turns it off (Phase 41 D-05). */`. `[VERIFIED: ui/ViewControls.tsx]` shows the control cluster only when a rotate, projection, vents or cancel callback is supplied (`showCluster = Boolean(onRotate || onProjectionChange || onVentsToggle || onCancelPlace)`). So the editor passes none of those, and gets only RESET VIEW.

### B5. Picking rules conflict with the UI-SPEC

`[VERIFIED: src/components/domain/ship3d/camera/gestures.ts:14-18]` `TAP_MAX_MOVE_PX = 10`, `TAP_MAX_MS = 300`, `PICK_RADIUS_PX = 22` (comment: "Pick radius: half of the 44 CSS px touch target (D-09)").

- The existing `ScenePicker` reports door, POI and room picks only on `isTap` (10 px and under 300 ms). UI-SPEC says element taps have no time limit (Phase 40 token rule, `tokenDrag.ts`). Choose one. Recommendation: element picks use the 10 px rule with no time limit, which matches the token precedent and removes a slow-press dead zone. The floor add keeps the 300 ms limit. [ASSUMED: planner decision.]
- `ScenePicker` room pick is floor-based: `roomAt` returns the room under any floor point (`ui/ScenePicker.tsx` from L241, `roomAtGrid(roomPick.rooms, ground.x + roomPick.centre.cx, ground.z + roomPick.centre.cy)`). D-11 requires a label-proxy jump, and D-02 requires a floor tap to add a POI. Those cannot share the floor target. The editor needs a picker mode that ignores floor taps for jumps and uses room label anchors (`roomLabelAnchors`, already used in `EncounterHologram.tsx`) as the room proxy.
- `ScenePicker` `onPick` feeds the GM card store (the room card, POI card and door menu). The editor must intercept `onPick` and route to `jumpToElement` and the selection highlight, or the GM cards will open over the editor.

### B6. The verdict and the builder test different points

`[VERIFIED: src/components/domain/ship3d/tokens/tokenDrop.ts:75]` `const roomId = roomAtGrid(input.rooms, cell.x + 0.5, cell.y + 0.5);` (cell centre)

`[VERIFIED: deckplanYamlEdits.ts:226-230]` the add path calls `_findRoomForPoint(plainDeck.rooms ?? [], x, y)` with the integer `x, y` it was given. `FileEditorView` passes the snapped integer cell from `getGridCellViaView`.

Integer corners sit on room edges for integer-vertex polygons, and the ray-casting test is undefined on an edge. A floor tap that the verdict accepts can therefore fall through to the deck-level list. Pick one membership point and use it everywhere. Recommendation: the cell centre `(x + 0.5, y + 0.5)`, because it is never on an integer-vertex edge and matches the token convention. This changes the 2D fallback too, so add goldens. [ASSUMED: planner decision.]

### B7. 2D "empty-cell click" is really a room context-menu action

`[VERIFIED: src/components/domain/encounter/EncounterMapRenderer.tsx:1555-1556]` `onAddPoi={editable && onEmptyCellClick && popover.payload.gridX !== undefined ? () => { onEmptyCellClick(popover.payload.gridX!, popover.payload.gridY!);`

The `gridX` and `gridY` come from `handleRoomContextMenu` (`EncounterMapRenderer.tsx:947-969`), which runs on a room's right-click. So 2D never adds a POI from a tap on a floor cell outside a room. CONTEXT D-02 describes a floor tap as "parity with today's `onEmptyCellClick`", which is loose. The 3D floor tap is a new trigger, and the planner should say so in the plan.

This also resolves UI-SPEC Open Item 4 (below).

### B8. A POI without `position` cannot be dragged

`[VERIFIED: docs/schemas/schema-encounters.md:302]` `| \`position\` | mapping | no | \`{x, y}\` grid coords; omit to center on room |`

`[VERIFIED: deckplanYamlEdits.ts:149-150]` `const posValue = _valueNode(poiNode, 'position'); if (!posValue?.range) return null;`

A centred POI cannot be position-edited, so a drag would be refused silently and the ghost would slide home. The shipped decks have 9 POIs and all carry `position` (PyYAML parse this session). The rule still needs a decision: refuse the drag, or write a position (which changes the POI from centred to fixed). [ASSUMED: planner decision; recommend refuse with a ghost slide-home and a note in the plan.]

### B9. Several UI-SPEC copy claims are not on the editor path

- `DECK MAP UNAVAILABLE` appears in `gm/views/BridgeView.tsx:823` and `dashboard/sections/StatusSection.tsx:583`, not in the editor path. The editor shows `NO DECK DATA` (`DeckplanPreviewPane.tsx:322`) when there is no map data. The zero-room behaviour of the 2D body was not verified and is an open item.
- `NO MAP DATA AVAILABLE` appears in `encounter/EncounterMapDisplay.tsx:243`, not the editor.

No new copy is needed. The planner should either keep the existing strings and state where they come from, or confirm the zero-room text with the user.

## Open Items: Resolution from Code

| UI-SPEC item | Status | Evidence and resolution |
|---|---|---|
| 1. D-02 vs D-11 conflict | Needs confirmation (CONTEXT wording) | Floor tap add and room-label jump can coexist once rooms jump via their label proxy (B5). 2D never had a floor-tap add (B7), so no existing behaviour is lost. |
| 2. Client grid centre | Confirmed needed; mirror is feasible | Formula at `core/ship_scene.py:77-102` (B3). The shared golden pattern already exists (`core/tests/fixtures/*.json` read by both Python and TS tests). Add a `grid_center` vector file. |
| 3. Door grid step | Decision | Shipped doors use whole, half, and 15 quarter values (B2). A 0.5 step reaches every whole and half value. |
| 4. "2D POI accepts any cell (unverified)" | RESOLVED: yes, 2D accepts any cell | Drag: `renderer/PoiLayer.tsx:119-144` has no room test and calls `onPoiMove` on any cell. Writes: `buildPoiRoomMoveEdit` returns a position-only edit when no room holds the point (`deckplanYamlEdits.ts:564-566`). Add: the deck-level fallback accepts any point (`deckplanYamlEdits.ts:240-241`). Caveat: the 2D add trigger is a room context menu (B7). The UI-SPEC's narrowing to room floor is a deliberate change from 2D. |
| 5. 2D fallback without door drag | Consistent with code | `ShipMapSurface` returns the caller's `fallback` when not 3D (`ShipMapSurface.tsx:187`). The 2D body keeps `onPoiMove` and `onEmptyCellClick`. |
| 6. No yaw, no twist | Needs an action override (B4) | Left-drag is ROTATE in the stock top-down map. The planner must add a pan-only action set and pass `twist={false}`. The explicit deck-rotation unrotation in UI-SPEC open item 6 may be unnecessary: the picker and drag already convert through the yaw group (`groundPointAt(..., root)` in `ui/roomPick.ts`). Verify with a 90 and 270 golden. [ASSUMED: unverified until a test runs.] |
| 7. Caption `3D PREVIEW` | Confirm wording | Existing captions are `3D PREVIEW (DEV)` in `gm/views/EncounterView.tsx:75` and `encounter/EncounterView.tsx:114`. The UI-SPEC's un-gated `3D PREVIEW` is a deliberate change. |
| 8. Highlight | Feasible | `selectionStore` kinds are `'poi' \| 'door' \| 'room' \| 'token'` (`ui/selectionStore.ts:14`), so `room`, `poi` and `door` already fit. A teal ring is new drawing work. |
| 9. Room labels in the editor | Feasible | `roomLabelAnchors` and `RoomLabelLayer` already exist (`EncounterHologram.tsx`). The `roomLabels` option controls them (`ShipMapSurface` `behaviour.roomLabels`). |
| 10. Fault behaviour | Consistent | Structural faults make the 3D view refuse to draw (`Ship3DView.tsx` header: `DECKPLAN DATA CORRUPT` and mounts nothing). The UI-SPEC's "no 2D map under the fault" matches. |
| 11. Stale glb warning | Consistent | Do not pass `modelUrl` in the editor (B3). The stale warning is Phase 44 BLND-04. |
| 12. Phase 41 S3 | Not a Phase 42 input | Not checked further. |
| 13. Touch picking at 44 px | OPEN, gated by prototype | Cannot be settled from code. `PICK_RADIUS_PX = 22` (B5) gives a 44 px diameter. The drag start is 5 px (`DRAG_THRESHOLD_PX`). The prototype decides whether these hold on an iPad. |

Two more gaps the UI-SPEC does not list:
- **Door clamp** needs a wall-run helper that is not exported (Pattern 5).
- **Drop held until re-parse** needs a parse-revision signal, since no drag layer can see the debounced `doParse` today (`DeckplanPreviewPane.tsx:145-184`).

## Standard Stack

No new packages. Everything is in the repo, and the versions below are the ones already installed.

### Core
| Library | Version | Purpose | Why this one |
|---------|---------|---------|--------------|
| three | ^0.182.0 | Ground-plane picking, scene geometry | `[VERIFIED: package.json; node_modules/three/package.json reports 0.182.0]` |
| @react-three/fiber | ^9.5.0 | Canvas, `useThree`, `frameloop="demand"` | `[VERIFIED: package.json]` |
| @react-three/drei | ^10.7.7 | `CameraControls` (camera-controls 3.1.2 per `cameraModes.ts` comment) | `[VERIFIED: package.json]` |
| yaml | ^2.9.0 | `parseDocument` with `LineCounter` and CST ranges (the surgical edit engine) | `[VERIFIED: package.json]`; used throughout `deckplanYamlEdits.ts` |
| React | ^19.2.3 | UI | `[VERIFIED: package.json]` |

### Reuse map (in-repo, not packages)
| Module | Role in this phase |
|--------|--------------------|
| `ship3d/ShipMapSurface.tsx` | 2D/3D switch, lease, fallback (`MapPreview` passes `scene3d`) |
| `ship3d/Ship3DView.tsx` | Canvas host and `DECKPLAN DATA CORRUPT` screen |
| `ship3d/camera/dragLock.ts` | Synchronous camera lock (`createDragLock`) |
| `ship3d/tokens/tokenDrag.ts` | Pure press, drag, release, cancel machine; `DRAG_THRESHOLD_PX = 5`; `dragViewKey` already includes the deck id, so a deck switch cancels a drag |
| `ship3d/ui/roomPick.ts` | `groundPointAt(screen, camera, size, root, groundY)` (already in deck coordinates via the yaw group); `roomAtGrid` |
| `ship3d/ui/ScenePicker.tsx` | Projection and nearest-anchor picking (`projectToScreen`, `pickNearest`, `pickTokenDisc`) |
| `ship3d/ui/selectionStore.ts` | Selection state for the highlight |
| `encounter/doors/doorNormalizer.ts` | Door-on-wall rules (`roomBoundary`, `findAllSharedEdges`, `exteriorPolyline`, `EPS`), not yet exported |
| `gm/views/deckplan/useDeckplanModel.ts` | `buildIdRangeMap` (indexes rooms, room and deck POIs, and deck doors for jump) |
| `gm/views/deckplan/deckplanYamlEdits.ts` | Builders; add `buildDoorPositionEdit` |
| `ship3d/scene/sceneInput.ts` | `gmSceneInput` builds the scene input from a listing (`decks`, `manifest.hull`, `model_settings`) |

### Alternatives considered
| Instead of | Could use | Trade-off |
|------------|-----------|-----------|
| `TokenDragLayer` directly for POIs and doors | A new pointer adapter over `tokenDrag.ts` (recommended) | `TokenDragLayer` is token-specific: `resolveDrop` checks occupancy and hidden rooms, `canDragToken` is token-only, and `COMMIT_SAFETY_MS = 2000` (`TokenDragLayer.tsx:55`) clears the held ghost on a timer. D-13 requires a hold until the re-parse lands, so the timer rule is wrong here. |
| Stock `controlActionsFor('top-down')` | A pan-only action variant (recommended) | The stock map yaws on left-drag (B4). |
| Stock `ScenePicker` room pick | An editor pick mode (recommended) | Floor pick conflicts with D-02 and D-11 (B5). |

**Installation:** none.

**Version verification:** `[VERIFIED: package.json]` and `[VERIFIED: node_modules/three/package.json]` give the installed versions. No registry lookup is needed because no package is added.

## Package Legitimacy Audit

No external packages are installed or recommended by this phase. Every dependency listed above is already in `package.json`. No `gsd-tools query package-legitimacy` check is required, and no `checkpoint:human-verify` is needed for installs.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| (none added) | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none.
**Packages flagged as suspicious [SUS]:** none.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| 3D top-down preview of the unsaved buffer | Browser / Client | — | The buffer is client state (Monaco). The server does not see unsaved text, so the preview must be built in the browser. |
| Grid centre for the editor | Browser / Client | Server (game views only) | Only saved files get a server `grid_center` (`ship_scene.py`). The editor mirrors the formula client-side and does not change the server's centre for the game views (UI-SPEC Open Item 2). |
| POI and door drag, pick, add | Browser / Client | — | Pointer events on the canvas. |
| Surgical YAML text edits | Browser / Client | — | Pure builders return `TextEdit` values, applied to Monaco with `executeEdits`. The 3D surface never writes a file (UI-SPEC E1). |
| Persisting the buffer | Existing Save path | Server validation | Unchanged. The existing PUT and server door-structure check remain the authority on save. |
| Door wall geometry | Browser / Client | — | Shared with the drawing path (`doorNormalizer.ts`), so the clamp and the drawing agree. |
| Access control for editing | Browser (GM console only) | Server (existing) | Players never receive editor callbacks (`ShipMapSurface` passes `gm` pass-through only for GM). CLAUDE.md: players read-only. |

## Standard Stack Alternatives and Decisions

See the Standard Stack section above. There are no alternatives to decide between beyond the three in the reuse table.

## Architecture Patterns

### Recommended module layout (Claude's discretion, names are suggestions)

```
src/components/gm/views/deckplan/
├── deckplanYamlEdits.ts          # + buildDoorPositionEdit; footprint-aware membership
├── editorSceneInput.ts           # NEW: parsed buffer -> GmListing -> gmSceneInput (+ gridCentre)
└── DeckplanPreviewPane.tsx       # MapPreview with scene3d, parse-revision signal
src/components/domain/ship3d/
├── scene/gridCentre.ts           # NEW: pure mirror of compute_grid_center
├── ui/editorPick.ts              # NEW: pure priority, proxies, tap rules for the editor
├── editor/editorDrag.ts          # NEW: thin over tokenDrag.ts (drag, slide-home, hold)
├── editor/EditorDragLayer.tsx    # NEW: R3F pointer adapter (pattern: TokenDragLayer.tsx)
camera/cameraModes.ts             # + pan-only top-down action variant
encounter/doors/doorWall.ts       # NEW or export from doorNormalizer.ts: wall-run helpers
```

Keep the new pure modules free of `three` so the builder and the tests can import them. `ship3d/ui/roomPick.ts` imports `three`, so its footprint logic should move to a shared module rather than be imported by the builder.

### Pattern 1: Editor surface through the existing facade

`MapPreview` takes an optional `scene3d` prop and passes it to `ShipMapSurface`, which takes `fallback` and does the 2D/3D choice. The editor currently omits `scene3d` (`DeckplanPreviewPane.tsx:295-307`). The change:

- `dev3d` is the literal `true` (B3), with a comment explaining D-08.
- `input` comes from `gmSceneInput({ decks, manifest: { hull }, model_settings: { grid_center } })`, with `grid_center` from the client `gridCentre` function over the parsed buffer.
- `kind: 'preview'` and `mapId` = the file identity. `shipPoseSlug` gives `preview.<mapId>`, which is distinct from the other surfaces (`ShipMapSurface.tsx:25-27`).
- `orientation`: `DEFAULT_VIEW_ORIENTATION` (top-down, offset 0).
- `behaviour`: `{ localMode: true, twist: false }`, and no `onProjectionChange` or `onRotate`, so no camera-mode or rotate buttons appear (B4).
- `isGM: true`. Editor callbacks go only through the GM path.
- No `modelUrl`.

`[ASSUMED: sketch; names verified above.]` The planner should check `behaviour.roomLabels` default and `failure` default against UI-SPEC (the default keeps the in-canvas signal-lost text; UI-SPEC wants that).

### Pattern 2: Surgical door patch (two scalar replacements)

Do not reuse `buildPositionEdit`'s whole-value replacement (B2). The door builder should find the door by `id` in the deck's `doors:` sequence, refuse `along` and missing `id`, locate the `position` mapping, and replace only the `x` and `y` value ranges. Two non-overlapping `TextEdit`s, the same shape `buildPoiRoomMoveEdit` already returns.

`[ASSUMED: sketch. Helpers _findDeckNode and _valueNode exist at deckplanYamlEdits.ts:71 and :26.]`
```ts
export function buildDoorPositionEdit(yamlText: string, deckId: string, doorId: string, x: number, y: number): TextEdit[] | null {
  // 1. parseDocument with LineCounter and keepSourceTokens; refuse on any doc.errors
  // 2. deckNode = _findDeckNode(decks, deckId); doorNode = door in deckNode.doors with id === doorId
  // 3. refuse when doorNode has an 'along' key, or when x or y is not Number.isFinite
  // 4. posMap = _valueNode(doorNode, 'position'); xNode = _valueNode(posMap, 'x'); yNode = _valueNode(posMap, 'y')
  // 5. emit a TextEdit per scalar whose text changes (no-op drop returns [])
}
```

### Pattern 3: Drag machine reused, adapter new

`tokenDrag.ts` gives `pressToken`, `moveDrag` (5 px Euclidean, `DRAG_THRESHOLD_PX`), `releaseDrag` (pending is a tap, dragging is a drop), `cancelDrag`, `dragViewKey` (mode, yaw, deck) and `shouldCancelOnViewChange`. Use them as they are.

`dragLock.ts` gives a synchronous lock that `CameraRig` subscribes to (`CameraRig.tsx:125-131` sets `controls.enabled = !dragLock.isLocked()`). Use it.

The new adapter needs its own:
- verdict (POI: builder membership at the chosen point; door: wall-run clamp),
- hold-until-re-parse logic (D-13) with a parse-revision signal,
- slide-home over 200 ms, instant under reduced motion (the same `prefersReducedMotion` as `TokenDragLayer`).

### Pattern 4: Editor picker

Priority door, then POI, then room label, then nothing. Use the same screen projection as `ScenePicker` (`projectToScreen`) and the 22 px radius (`PICK_RADIUS_PX`). Floor taps are not picks: a floor tap in a room is an add, and a tap outside every room does nothing (UI-SPEC pick table). Route results to `jumpToElement` and the highlight, not to the GM cards (B5).

### Pattern 5: Door clamp from the wall-run rule

The rule already exists in `doorNormalizer.ts`:
- A door is on a wall when its centre lies on a shared run between its two rooms, or on the exterior polyline for a one-room door. `[VERIFIED: doorNormalizer.ts:597]` `if (!best || best.perp > EPS * 100) {` with `[VERIFIED: doorNormalizer.ts:61]` `const EPS = 1e-6;`.
- The width must fit the run: `[VERIFIED: doorNormalizer.ts:604]` `if (width > edgeLen + EPS) {`.
- Hole boundaries count as walls: `[VERIFIED: doorNormalizer.ts:226]` `/** Dispatch by room shape. Hole boundaries are included — they are valid` (the comment continues, "walls where doors can be placed").

The clamp: find the run the door starts on (`findAllSharedEdges` for two rooms, the exterior polyline for one), project the pointer onto the run's direction, snap to the step, and clamp the centre so `[centre - width/2, centre + width/2]` stays inside the run. Diagonal doors (`angle` not 0 or 90) slide along `(cos a, sin a)`, which is the convention in `generate/doors.ts` (`rotationY: (-angle * Math.PI) / 180`, placed at `gridToWorld(x, y)`).

Export the helpers from `doorNormalizer.ts` (or a new `doorWall.ts`) and import them. Do not reimplement the wall test. Note the clamp can land on a quarter value (run start plus half of a 1.5 width gives `.75`); decide whether to keep the clamp exact or step inward to the 0.5 grid [ASSUMED: planner decision].

### Anti-patterns to avoid
- **`buildPositionEdit` for doors:** drops `angle` (B2).
- **`TokenDragLayer` for POI or door drag:** token-specific verdict and a 2-second safety timer that conflicts with D-13 (Alternatives table).
- **Stock top-down action map:** left-drag yaws (B4).
- **`display: none` or the `hidden` class to hide the Canvas:** UI-SPEC mount rule (conditional rendering only).
- **Remounting the Canvas on keystroke:** loses the lease and pose (UI-SPEC Mount rule). See Pitfall 5.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Drag thresholds, press, release, cancel | A new state machine | `tokenDrag.ts` | Already tested (`tokens/__tests__/tokenDrag.test.ts`) and includes deck-change cancel. |
| Camera lock during drag | A React state flag | `dragLock.ts` | Must lock synchronously before camera-controls reads the pointer down (`dragLock.ts` header). |
| Ground-plane pick to deck coordinates | Manual rotation math | `groundPointAt(…, root)` | The yaw group already applies the authored rotation, so the result is in unrotated deck coordinates. Verify with a 90 and 270 golden rather than adding an extra conversion. |
| Door-on-wall test and clamp | A new wall algorithm | `doorNormalizer.ts` rules, exported | The drawing already drops off-wall doors with it. A second implementation would disagree on edge cases. |
| Room membership | A new point-in-room test | One footprint-aware function for builders and verdict | Two tests disagree on rect rooms and on edge corners (B1, B6). |
| Grid snap | A new rounding rule | `getGridCellViaView` semantics (`Math.floor`) for POIs; a 0.5 step for doors | POI snap must match the 2D `Math.floor` rule (UI-SPEC Finding 7). |
| Grid centre | An invented bounds rule | A line-for-line mirror of `compute_grid_center` | The writes do not depend on it, but framing and the `hasCentre` gate do. A shared golden keeps the two in step. |

## Common Pitfalls

### Pitfall 1: Door angle lost by a whole-value rewrite
**What goes wrong:** `buildPositionEdit` rewrites `{x, y, angle}` as `{x, y}`, so the door fails the structure check on save.
**Why it happens:** `deckplanYamlEdits.ts:161` writes `{x: ${newX}, y: ${newY}}` over the whole value.
**How to avoid:** `buildDoorPositionEdit` patches only the two scalar ranges (Pattern 2).
**Warning signs:** a door disappears from the preview after a drop, or a save reports a missing-position fault.

### Pitfall 2: Rect and circle rooms are invisible to the builders
**What goes wrong:** a POI dropped on a rect room is written as position-only (cross-room move) or to the deck list (add). On `cronus`, 74 of 76 rooms are rects.
**Why it happens:** `_findRoomForPoint` checks `polygon` only (B1).
**How to avoid:** footprint-aware membership shared with the verdict, with goldens for rect, circle, polygon and hole rooms.
**Warning signs:** add-POI on a rect room produces a line under `poi:` at deck level, not under the room.

### Pitfall 3: Edge corners decide the room
**What goes wrong:** a floor tap that the verdict accepts is refused by the builder, or the reverse. The builder falls back to the deck list.
**Why it happens:** the verdict tests the cell centre and the builder tests the integer corner (B6).
**How to avoid:** one membership point for both. The cell centre avoids integer-vertex edges.

### Pitfall 4: POI without `position` silently refuses
**What goes wrong:** dragging a centred POI does nothing and the ghost slides home with no explanation.
**Why it happens:** `buildPositionEdit` returns null with no `position` key (B8).
**How to avoid:** decide the policy in the plan and test it. Shipped data has none.

### Pitfall 5: The preview remounts during typing
**What goes wrong:** the lease and camera pose are lost on each keystroke.
**Why it happens:** `ShipMapSurface` flips `want3D` false when a buffer is valid YAML but not buildable (`buildableOf` false), or when `hasCentre` goes false (a room removed so the centre cannot be computed). `want3D` then returns false and the surface renders the fallback, unmounting the Canvas. A render error also sets `failed` until the next mount (`ShipMapSurface.tsx:133-147`).
**How to avoid:** keep the last good `SceneInput` and centre across a failed derivation, as `DeckplanPreviewPane` already does for YAML parse errors (`lastGoodParsedRef`). Test that a keystroke does not remount the Canvas (UI-SPEC Mount rule).

### Pitfall 6: A stock control set yaws the editor
**What goes wrong:** left-drag rotates the map and two-finger twist turns the drawing.
**Why it happens:** the stock top-down mapping uses `ROTATE` on left (`cameraModes.ts:212`), and twist defaults to true (`CameraRig.tsx:68-69`).
**How to avoid:** pan-only action variant, `twist={false}` (B4).

### Pitfall 7: Picks open GM cards
**What goes wrong:** tapping a door opens the door menu, a POI opens the POI card, a room opens the room card over the editor.
**Why it happens:** `ScenePicker` `onPick` goes to the store-backed cards (B5).
**How to avoid:** the editor intercepts `onPick`, or passes its own picker mode.

### Pitfall 8: Tap rules disagree with the UI-SPEC
**What goes wrong:** a slow press on a door or POI does nothing, or a slightly moved floor tap adds a POI.
**Why it happens:** `isTap` requires under 300 ms (`gestures.ts:16`), and the UI-SPEC says element taps have no time limit.
**How to avoid:** the editor's pick rule is decided in the plan and tested (Validation map).

### Pitfall 9: A re-parse moves the whole drawing under a held drag
**What goes wrong:** the centre is computed from room extents, so editing a room moves every element. A held ghost or a live drag now points at different geometry.
**Why it happens:** the centre is derived from the buffer (B3).
**How to avoid:** decide whether the centre is frozen during a drag, or the drag cancels on a centre change. Writes stay correct either way, because the pointer and the drawing share one centre.

### Pitfall 10: Floating-point values written to YAML
**What goes wrong:** a drag writes `10.750000000000002` or `NaN` into the buffer.
**Why it happens:** the clamp and snap arithmetic, and a non-finite pointer.
**How to avoid:** reject non-finite values and round to the step before formatting. Test the written text, not only the numbers.

### Pitfall 11: Stale geometry for the verdict, live text for the write
**What goes wrong:** a drop is judged against up to 200 ms of old geometry and written to newer text.
**Why it happens:** the verdict reads the parsed model, and the builder reads the live Monaco text (UI-SPEC "Live buffer at interaction time").
**How to avoid:** the builder finds the element by `id` in the live text and refuses if it is gone. Accept the stale verdict as a known, bounded case.

### Pitfall 12: Two edits that overlap
**What goes wrong:** Monaco rejects or mangles overlapping `executeEdits` ranges.
**Why it happens:** the door builder emits two edits on one line (`x` and `y`).
**How to avoid:** the two scalar ranges never overlap in valid YAML. Test on a flow-style door (the shipped form) and on a block-style door.

### Pitfall 13: A deck switch mid-drag
**What goes wrong:** a drag continues on the wrong deck.
**Why it happens:** not handled.
**How to avoid:** `dragViewKey` already includes the deck id (`tokenDrag.ts:77-79`), so a deck change cancels through `shouldCancelOnViewChange`. Reuse it.

## Code Examples

The ones that matter are the builder skeleton (Pattern 2) and the scene-input adapter below. Both are sketches; the names they use exist as cited. `[ASSUMED: sketch, to be checked by the planner against the code]`.

### Scene input from the parsed buffer
```ts
// Sketch. gmSceneInput takes a GmListing (decks, manifest, model_settings).
const listing = {
  decks: parsed.decks,                       // each carries rooms, doors, hull, level, rotation
  manifest: { hull: parsed.hull },           // the top-level (shared) hull
  model_settings: { grid_center: gridCentre(parsed) }, // client mirror; null when no extent
};
const input = gmSceneInput(listing);         // sceneInput.ts, GM adapter
```

### Client grid centre (mirror, pinned to a shared golden)
The formula is `[VERIFIED: core/ship_scene.py:99-102]` (quoted in B3): the midpoint of the min and max over the shared hull and deck hull vertices, room polygon vertices, circle extents `cx ± r`, and rect corners. Holes do not count. Hidden rooms do count. Output is null when nothing finite remains, and each element must be finite.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Editor preview is the 2D body only | Editor preview is `ShipMapSurface` with 2D fallback (D-08) | Phase 42 | `dev_3d` no longer gates the editor |
| POI room move via `buildPoiRoomMoveEdit` | Same builder, now also driven from 3D (D-03) | Phase 42 | The builder needs goldens before reuse (B1) |
| 2D renderer is the only map | 3D is the default in the editor; 2D stays as fallback until Phase 47 | Phase 42 to 47 | Phase 47 deletes the 2D renderer after the parity gate (PARITY.md) |

**Deprecated / to avoid:**
- Whole-value `position` rewrites for doors (B2).
- `TokenDragLayer` as a general drag layer (Alternatives).

## Assumptions Log

> Claims tagged `[ASSUMED]` in this research. The planner and discuss-phase use this section to decide what needs user confirmation.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Door grid step is 0.5 cell (UI-SPEC Open Item 3) | Door Drag, Pattern 5 | Quarter values unreachable by drag; or a finer step adds noise |
| A2 | Membership point is the cell centre (x + 0.5, y + 0.5) for both verdict and builder | B6, Pitfall 3 | Edge-case POIs fall to the deck list; 2D fallback changes |
| A3 | Element picks use the 10 px rule with no time limit; floor add keeps 300 ms | B5, Pitfall 8 | Slow presses dead, or accidental adds |
| A4 | A POI with no `position` refuses the drag (ghost slides home) | B8, Pitfall 4 | Users confused by silent refusal; a different policy writes a position |
| A5 | Passing a literal `dev3d={true}` from the editor is acceptable (vs. a new surface flag) | B3, Pattern 1 | A reviewer may prefer an explicit option |
| A6 | Diagonal doors (angle not 0 or 90) slide along `(cos a, sin a)`; UI-SPEC is silent | Pattern 5 | Wrong drag axis for diagonal walls (rare in shipped data) |
| A7 | Deck rotation needs no explicit unrotation: the yaw group applies it, so `groundPointAt(…, root)` gives deck coordinates | B4, Open Item 6 | An extra conversion would double-rotate; verify with a 90 and 270 golden |
| A8 | `behaviour.roomLabels` and `failure` defaults give the UI-SPEC behaviour | Pattern 1 | Labels or error text wrong in the editor |
| A9 | The zero-room 2D body shows an acceptable state (not verified) | B9 | Blank pane for a deck with no rooms |
| A10 | Centre change mid-drag: freeze, or cancel the drag | Pitfall 9 | Ghost or drag points at moved geometry |
| A11 | The prototype (GM touch screen, 44 px, 5 px start, 10 px pan) passes | Open Item 13 | The drag start or proxy size changes; plan re-sequence |

**If this table were empty:** it is not. Items A1 to A4 and A11 need user confirmation before the plan locks, because they touch CONTEXT wording or device behaviour.

## Open Questions (RESOLVED)

Each question below is resolved by a recorded default that the plans apply. Every default is user-vetoable: the veto point names the one place a change would be made, and the assumption ID matches the Assumptions table of the plan that implements it.

1. **Membership for rect and circle rooms (B1).** RESOLVED. Recorded default: extend the builder to the same footprint rule as `roomAtGrid`, in a three-free `roomMembership.ts`. Implemented in plan 42-02 task 1 (blocker fix, no separate assumption ID). User-vetoable; veto point: `_findRoomForPoint` in `deckplanYamlEdits.ts` and `roomMembership.ts`.
2. **Membership point (B6, A2).** RESOLVED. Recorded default: the cell centre (A2). Implemented in plan 42-02 (assumption A2) and relied on by plan 42-05 `poiDropVerdict`. User-vetoable; veto point: `membershipPoint` and `MEMBERSHIP_OFFSET` in `roomMembership.ts`.
3. **Element tap time limit (B5, A3).** RESOLVED. Recorded default: no time limit for a door or POI pick, a 10 px and 300 ms limit for a bare-floor add, a clear outside every room (A3, the same default as plan assumption UI-9). Implemented in plan 42-04 (UI-9) and consumed by plan 42-09. User-vetoable; veto point: `editorGesture`, `EDITOR_TAP_MAX_MOVE_PX` and `EDITOR_FLOOR_TAP_MAX_MS` in `editorPick.ts`.
4. **POI without `position` (B8, A4).** RESOLVED. Recorded default: refuse the drop and slide the ghost home (A4, the same default as plan assumption B8). Implemented in plans 42-05 and 42-08. User-vetoable; veto point: `planPoiMove` returning null in `deckplanEditorActions.ts`.
5. **Door snap to quarter values (A1).** RESOLVED. Recorded default: 0.5 cell steps, and the end clamp wins over the snap, so a quarter value can occur at an end stop (A1, the same default as plan assumption UI-3). Implemented in plan 42-02 and consumed by plans 42-05 and 42-10. User-vetoable; veto point: `DOOR_STEP_CELLS` and `clampAlongWall` in `doorWall.ts`.
6. **Explicit `dev3d` literal vs a surface flag (A5).** RESOLVED. Recorded default: the explicit literal with a comment (A5). Implemented in plan 42-01 (assumption A5). User-vetoable; veto point: `EDITOR_SCENE_DEV3D` in `editorSceneInput.ts`.
7. **Zero-room state (B9, A9).** RESOLVED. Recorded default: a clean deck with zero rooms shows the unchanged 2D fallback body and the editor does not hold the last good scene for it (A9). Implemented in plan 42-07 (assumption A9). User-vetoable; veto point: `chooseEditorInput` in `editorSceneInput.ts`.
8. **Centre during drag (Pitfall 9, A10).** RESOLVED. Recorded default: a change of the ship centre mid-drag cancels the drag (A10). Implemented in plan 42-08 (assumption A10). User-vetoable; veto point: the drag view key in `EditorInteractionLayer.tsx`.
9. **Caption (`3D PREVIEW`, UI-SPEC OI 7).** RESOLVED. Recorded default: the wording `3D PREVIEW`, ungated (UI-7). Implemented in plan 42-07 task 2. User-vetoable; veto point: `EDITOR_CAPTION` in `editorOptions.ts`.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Vitest, typecheck, build | yes | v24.19.0 | — |
| pnpm | `pnpm vitest`, `pnpm run typecheck` | yes | 10.32.0 | — |
| Vitest | Unit tests | yes | ^2.1.9 (in package.json; `node_modules/.bin/vitest` present) | — |
| Python venv | Django tests, PyYAML scans | yes | Python 3.14.4 at `.venv/bin/python` | — |
| three (WebGL build) | 3D surface | yes | 0.182.0 installed | — |
| GM secondary touch screen | Prototype gate and touch checks | no in this session | — | None: a device check is required and the plan must schedule it |
| Desktop browser with WebGL | Browser checks | Not probed | — | Manual check per UI-SPEC |

**Missing dependencies with no fallback:**
- The GM console's secondary touch screen (or a touch emulation that is not a substitute) for the prototype gate. The plan's first task must be a device check, not an automated test.

**Missing dependencies with fallback:**
- None blocking.

## Validation Architecture

> `workflow.nyquist_validation` is absent from config, so this section is included.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest ^2.1.9, jsdom ^25.0.1 (`vitest.config.ts`) |
| Config file | `vitest.config.ts` (include `src/**/__tests__/**/*.test.{ts,tsx}`) |
| Quick run command | `pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d` |
| Full suite command | `pnpm test` |
| Typecheck | `pnpm run typecheck` |
| Python (goldens, if vectors change) | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_ship_scene core.tests.test_deckplan_passthrough` |

Existing relevant suites: `src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts` (28 tests, `buildPositionEdit` and `buildAddPoiEdit` only), `ship3d/tokens/__tests__/tokenDrag.test.ts`, `TokenDragLayer.test.tsx` (R3F mocked), `ship3d/ui/__tests__/ScenePicker.test.tsx` (R3F mocked), `ship3d/__tests__/ShipMapSurface.test.tsx`, `ship3d/__tests__/surfaceChoice.test.ts`, and three `DeckplanPreviewPane.*.test.tsx` (these mock `@/components/gm/MapPreview`, so a new `scene3d` prop passes through).

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|--------------|
| EDIT-07 | POI drop writes only that POI's position (same room) | unit | `pnpm vitest run src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts` | yes (extend) |
| EDIT-07 | Cross-room POI drop uses `buildPoiRoomMoveEdit` and moves the line | unit | same | no, Wave 0 (no tests exist) |
| EDIT-07 | Rect, circle and hole rooms give room membership in builders | unit | same | no, Wave 0 |
| EDIT-07 | Floor-tap add lands in the room list, not the deck list, for rect rooms | unit | same | no, Wave 0 |
| EDIT-07 | Verdict and builder agree on edge cells | unit | `pnpm vitest run src/components/domain/ship3d` | no, Wave 0 |
| EDIT-07 | Pick priority door > POI > label > none; floor tap is not a jump | unit (pure) | `pnpm vitest run src/components/domain/ship3d/ui` | no, Wave 0 (`editorPick.test.ts`) |
| EDIT-07 | Element drag starts at 5 px; a tap has no time limit; add tap under 10 px and 300 ms | unit (pure) | `pnpm vitest run src/components/domain/ship3d/tokens` | no, Wave 0 |
| EDIT-07 | Refused drop slides home in 200 ms; instant under reduced motion | unit (pure timing) | `pnpm vitest run src/components/domain/ship3d` | no, Wave 0 |
| EDIT-07 | Ghost held until re-parse; failed re-parse slides home | unit | `pnpm vitest run src/components/gm/views/deckplan` | no, Wave 0 |
| EDIT-07 | Editor takes one lease; refused lease shows 2D with callbacks wired | integration (mocked R3F) | `pnpm vitest run src/components/gm/views/deckplan` | no, Wave 0 |
| EDIT-07 | Keystroke does not remount the Canvas | integration | same | no, Wave 0 |
| EDIT-07 | Deck tab switch cancels a drag | unit | `pnpm vitest run src/components/domain/ship3d/tokens` | yes (`dragViewKey`) |
| EDIT-07 | Client `gridCentre` equals `compute_grid_center` on shared vectors | unit + Python | vitest + `manage.py test core.tests.test_ship_scene` | no, Wave 0 (new `core/tests/fixtures/grid_center_vectors.json`) |
| EDIT-07 | Top-down editor map has no left-drag yaw and no twist | unit | `pnpm vitest run src/components/domain/ship3d/camera` | no, Wave 0 |
| EDIT-07 | Parity rows 48 to 53 all reach `done` before close | manual + PARITY | browser checks below | no (PARITY update) |
| EDIT-08 | `buildDoorPositionEdit` writes only `x` and `y` scalars; keeps `angle`, `width`, `status`, `rooms`, `id`, comments, key order | unit | `pnpm vitest run src/components/gm/views/deckplan` | no, Wave 0 |
| EDIT-08 | Refuses `along`, missing `id`, unparseable buffer, non-finite values | unit | same | no, Wave 0 |
| EDIT-08 | No-op snap returns no edit | unit | same | no, Wave 0 |
| EDIT-08 | Door clamp keeps the door on its run and within the run ends; never changes wall | unit (pure) | `pnpm vitest run src/components/domain/encounter/doors` | no, Wave 0 (`doorWall` tests; extend `doorNormalizer`) |
| EDIT-08 | Quarter-value door drags to the step (or clamp rule decided, A1) | unit | same | no, Wave 0 |
| EDIT-08 | Diagonal door slides along its own axis (A6) | unit | same | no, Wave 0 |
| EDIT-08 | Door drag is not offered on the 2D fallback | integration | `pnpm vitest run src/components/gm/views/deckplan` | no, Wave 0 |
| EDIT-07, 08 | Fault gate: no pick, drag or add while the fault screen shows | integration | same | no, Wave 0 |
| EDIT-07, 08 | Write text is finite and rounded (Pitfall 10) | unit | same | no, Wave 0 |
| EDIT-07, 08 | `TypeScript` compiles with the new props | typecheck | `pnpm run typecheck` | yes |

### Sampling Rate
- **Per task commit:** `pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d` (quick)
- **Per wave merge:** `pnpm test`, plus the Python golden test if vectors changed
- **Phase gate:** `pnpm run typecheck`, `pnpm test`, the browser checks below, and PARITY rows 48 to 53 and the three glb lines updated before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts`: `buildDoorPositionEdit` goldens (flow and block style, `angle` kept, comments kept, `along` refused, no-op)
- [ ] `src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts` extensions: `buildPoiRoomMoveEdit` goldens; rect, circle and hole membership; edge-cell membership
- [ ] `core/tests/fixtures/grid_center_vectors.json` plus a Python test and a TS test reading it (pattern: `deck_rotation_vectors.json`)
- [ ] `src/components/domain/encounter/doors/__tests__/doorWall.test.ts`: the wall-run clamp, step, diagonal axis, quarter values
- [ ] `src/components/domain/ship3d/ui/__tests__/editorPick.test.ts`: pick priority, proxy radius, tap rules
- [ ] `src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts` and `EditorDragLayer.test.tsx` (mock R3F the way `TokenDragLayer.test.tsx` does)
- [ ] `src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx`: `scene3d` passed, lease refusal gives 2D with callbacks, keystroke does not remount, fault gate
- [ ] `src/components/domain/ship3d/camera/__tests__/`: pan-only top-down action map, `twist` off
- [ ] PARITY.md: rows 48 to 53 and the three glb lines (`.planning/PARITY.md`, glb section at line 69)

### Browser checks (human, required; UI-SPEC Verification Notes)
Run `pnpm run build` and hard-refresh (Ctrl+Shift+R) after frontend fixes, because the local server serves the unhashed Vite build (project memory note).
- GM touch screen and laptop pointer: drag a door along its wall; it stays on the wall, snaps, clamps at ends, and only its `position` line changes.
- POI drag within a room and across rooms; the room move lands in the right list.
- Tap a floor cell: POI added, Monaco jumps to it.
- Tap a door, a POI and a room label: Monaco jumps, element highlights.
- Pan versus pick: a one-finger pan starting on a door does not drag it unless it moves 5 px; a two-finger pinch zooms the map, not the page.
- Typing: the preview updates without a flash, and the camera pose is kept.
- Refusals: an `along` door or unparseable YAML slides the ghost home and changes no text.
- Undo: Ctrl+Z restores text and preview.
- Phone-size checks are not required (CLAUDE.md: `/gmconsole/` is not phone-tested).

### Prototype gate (first plan task)
A throwaway spike on the GM touch screen and with the laptop pointer: ground-plane picking of a 44 px door proxy and a 44 px POI proxy with the camera lock, plus the 5 px drag start against a 10 px pan. Pass: an element drag never pans the camera, a pan never picks, and a tap picks the intended element. Its result sets the proxy size and drag start before any drag code is planned.

## Security Domain

`security_enforcement` is absent from config, so this section is included.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | no | No auth change; GM console auth is existing |
| V3 Session Management | no | No session change |
| V4 Access Control | yes | Editor callbacks only on the GM path; players get no editor callbacks (`ShipMapSurface` passes `gm` pass-through only for GM; `ScenePicker` gets `allowDoorPick` false for players, `ShipMapSurface.tsx`/`EncounterHologram.tsx`) |
| V5 Input Validation | yes | Builders parse with `parseDocument`, refuse on errors, write only numbers that pass `Number.isFinite`; the door `id` is matched by parsed value and never interpolated into text |
| V6 Cryptography | no | None |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Text injection through an id or name written into YAML | Tampering | Write numbers only; the id is read from the parse, never concatenated from user text; the POI stub name is a constant `New POI` |
| Non-finite values written to YAML (`NaN`, `Infinity`) | Tampering | `Number.isFinite` check and a refusal (Pitfall 10) |
| Player receives editor controls | Elevation of privilege | Editor callbacks only in the GM branch; player `allowDoorPick` false |
| Server-side corruption of a saved deckplan | Tampering | Existing save validation (`core/door_contract.py` structure rules) remains the authority; no new server path |

## Sources

### Primary (HIGH confidence, read in this session)
- `.planning/phases/42-editor-preview-on-3d/42-CONTEXT.md`, `42-UI-SPEC.md`, `42-DISCUSSION-LOG.md`
- `.planning/REQUIREMENTS.md` (EDIT-07, EDIT-08), `.planning/ROADMAP.md` (Phase 42), `.planning/PARITY.md` (rows 1 to 47, glb section at line 69)
- `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx`, `deckplanYamlEdits.ts`, `useDeckplanModel.ts`, `__tests__/deckplanYamlEdits.test.ts`
- `src/components/gm/views/FileEditorView.tsx` (`onPoiMove`, `onEmptyCellClick`, `jumpToElement`)
- `src/components/gm/MapPreview.tsx`, `src/components/gm/MapPreview2D.tsx`
- `src/components/domain/encounter/EncounterMapRenderer.tsx` (`handleRoomContextMenu`, `onAddPoi`), `renderer/PoiLayer.tsx`
- `src/components/domain/encounter/doors/doorNormalizer.ts`
- `src/components/domain/ship3d/ShipMapSurface.tsx`, `surfaceChoice.ts`, `Ship3DView.tsx`, `EncounterHologram.tsx`, `ui/ScenePicker.tsx`, `ui/roomPick.ts`, `ui/ViewControls.tsx`, `ui/selectionStore.ts`
- `src/components/domain/ship3d/tokens/tokenDrag.ts`, `tokenDrop.ts`, `TokenDragLayer.tsx`
- `src/components/domain/ship3d/camera/cameraModes.ts`, `CameraRig.tsx`, `dragLock.ts`, `gestures.ts` (under `ship3d/camera/`)
- `src/components/domain/ship3d/scene/contract.ts`, `sceneInput.ts`, `generate/doors.ts`, `buildEncounterContent.ts`, `overlayContent.ts`
- `src/components/domain/ship3d/surface/webglLease.ts`, `useWebGLLease.ts`
- `core/ship_scene.py` (`compute_grid_center`), `core/tests/fixtures/` (shared golden pattern)
- `docs/schemas/schema-encounters.md` (door fields L204-233, room shape L182, POI fields L294-303)
- `data/ships/cronus/deckplan.yaml` (door example L108-110), and the six shipped deckplans (PyYAML scan this session)
- `package.json`, `vitest.config.ts`, `node_modules/three/package.json`

### Secondary (MEDIUM confidence)
- Test-file headers and existing test patterns (`TokenDragLayer.test.tsx`, `ScenePicker.test.tsx`, `DeckplanPreviewPane.*.test.tsx`), read via `grep`.

### Tertiary (LOW confidence)
- Touch picking at 44 px and the drag-start feel on the GM touch screen: unverified, prototype required.
- Zero-room 2D rendering and `roomLabels` default: not verified by reading the full call chain.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (no new packages; versions read from `package.json`).
- Architecture: HIGH for the code facts and the blockers B1 to B9; MEDIUM for the recommended module layout (planner's discretion).
- Pitfalls: HIGH for B1, B2, B4, B5, B6, B8 (read or parsed); MEDIUM for Pitfalls 5 and 9 (reasoned from code, not run).
- Device behaviour (touch picking, drag feel): LOW until the prototype runs.

**Research date:** 2026-12-17
**Valid until:** 2027-01-16 (30 days). Re-verify B1 and B3 if `core/ship_scene.py`, `doorNormalizer.ts` or `deckplanYamlEdits.ts` change before planning.

## Project Constraints (from CLAUDE.md)

- Stack: Python Django backend and TypeScript React frontend. Lint with Ruff for Python and the TypeScript compiler for TS.
- Use the `@/` import alias (`src/`).
- Reuse over duplication: "Create reusable functions, avoid duplication." This is why the door clamp reuses `doorNormalizer` and the drag reuses `tokenDrag`.
- Schema sync: no YAML shape change in this phase (only existing `position` values are written), so `docs/schemas/` needs no edit. If a field is added, update the matching schema in the same change.
- Players are read-only: no editor callbacks on the player surface.
- Phone-size checks are not required for `/gmconsole/` (memory and CLAUDE.md). The touch-screen check in UI-SPEC stays (the GM uses a secondary touch screen).
- Design system: teal `#4a6b6b` structure, amber `#8b7355` actions, 12 px angular chamfer, Cascadia Code. UI-SPEC follows these; amber is reserved as the UI-SPEC lists.
- Commands: `pnpm run typecheck`, `pnpm test` (vitest), `pnpm run build`. Django tests: `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test ...`.
- Hard refresh after frontend changes (local server serves the unhashed build).
- No emojis in any output.
