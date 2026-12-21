---
phase: 42-editor-preview-on-3d
verified: 2026-12-21T20:01:28Z
status: gaps_found
score: 11/14 must-haves verified
covered_files: [".planning/phases/42-editor-preview-on-3d/42-01-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-01-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-02-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-02-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-03-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-03-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-04-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-04-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-05-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-05-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-06-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-06-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-07-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-07-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-08-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-08-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-09-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-09-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-10-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-10-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-11-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-11-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-12-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-12-SUMMARY.md","codemaps/frontend.md","core/tests/fixtures/grid_center_vectors.json","core/tests/test_ship_scene.py","src/components/domain/encounter/doors/__tests__/doorWall.test.ts","src/components/domain/encounter/doors/doorNormalizer.ts","src/components/domain/encounter/doors/doorWall.ts","src/components/domain/encounter/geometry/__tests__/roomMembership.test.ts","src/components/domain/encounter/geometry/roomMembership.ts","src/components/domain/ship3d/EncounterHologram.tsx","src/components/domain/ship3d/Ship3DView.tsx","src/components/domain/ship3d/ShipMapSurface.tsx","src/components/domain/ship3d/__tests__/Ship3DView.test.tsx","src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx","src/components/domain/ship3d/camera/CameraRig.tsx","src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts","src/components/domain/ship3d/camera/cameraModes.ts","src/components/domain/ship3d/editor/EditorInteractionLayer.tsx","src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx","src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts","src/components/domain/ship3d/editor/__tests__/editorSignals.test.ts","src/components/domain/ship3d/editor/editorDrag.ts","src/components/domain/ship3d/editor/editorOptions.ts","src/components/domain/ship3d/editor/editorSignals.ts","src/components/domain/ship3d/scene/__tests__/gridCentre.test.ts","src/components/domain/ship3d/scene/gridCentre.ts","src/components/domain/ship3d/scene/overlayContent.ts","src/components/domain/ship3d/ui/EncounterOverlayUi.tsx","src/components/domain/ship3d/ui/RoomLabelLayer.tsx","src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx","src/components/domain/ship3d/ui/__tests__/editorPick.test.ts","src/components/domain/ship3d/ui/editorPick.ts","src/components/domain/ship3d/ui/roomPick.ts","src/components/gm/views/FileEditorView.tsx","src/components/gm/views/deckplan/DeckplanPreviewPane.tsx","src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx","src/components/gm/views/deckplan/__tests__/applyTextEdits.ts","src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts","src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts","src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts","src/components/gm/views/deckplan/__tests__/editorOverlayInput.test.ts","src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts","src/components/gm/views/deckplan/deckplanEditorActions.ts","src/components/gm/views/deckplan/deckplanYamlEdits.ts","src/components/gm/views/deckplan/editorOverlayInput.ts","src/components/gm/views/deckplan/editorSceneInput.ts"]
covered_digest: "v4:sha256:f40e6bf7f0a1a75635bf4fdb0cd57c3c38730dd195660e0201a1ef58c004cbc9"
behavior_unverified: 0
overrides_applied: 0
gaps:
  - truth: "Dragging an existing POI into another room changes only that POI's text, leaves the rest of the buffer intact, and leaves a buffer that parses (ROADMAP SC2; plans 05 and 08; EDIT-07)"
    status: failed
    reason: "The cross-room drop is the delete-and-add pair from buildPoiRoomMoveEdit. The add re-emits only id, icon, label, type and position, unquoted; the delete removes whole lines. Reproduced against the real builders: a label containing double quotes yields a parse error and an unquoted id ('p,1' becomes 'p' plus a stray key); description and shaft are dropped; a block-style sole POI leaves orphan lines and a parse error; a flow-style room with its POI on the room line is deleted entirely. Review CR-01, CR-02, CR-03."
    artifacts:
      - path: "src/components/gm/views/deckplan/deckplanYamlEdits.ts"
        issue: "_buildAddPoiToRoomNodeEdit (about lines 481-540) rebuilds the POI from five fields; _buildDeletePoiLineEdit (about 434) and _buildDeletePoiItemWithCleanup (about 446-478) delete whole lines, not the item's own span"
      - path: "src/components/gm/views/deckplan/deckplanEditorActions.ts"
        issue: "planPoiMove routes every 3D drop into buildPoiRoomMoveEdit with no shape check, so the defect is live on the 3D path (FileEditorView.onPoiMove applies the edits to Monaco)"
    missing:
      - "Move the POI's source text (its CST range) into the new room, patching only the position value, instead of re-emitting a rebuilt item; or re-emit with stringify over the whole parsed object so every authored key and every scalar's quoting survives"
      - "Delete only the item's own character span (with one adjoining comma) when the item does not sit alone on its line; refuse the cross-room move otherwise"
      - "Round-trip tests that parse, move, re-parse and compare every key except position, covering: a label with double quotes, a quoted id containing a comma, description and shaft kept, a sole block-style item, a flow room with the POI on the room line, and two POIs on one line"
  - truth: "Adding a POI by floor tap inside a room leaves a buffer that parses and changes only the new POI's lines (ROADMAP SC2; plan 09, D-02; EDIT-07)"
    status: failed
    reason: "_buildAddPoiToRoomNodeEdit has no empty-key branch. A room whose poi key is present but null gets a second poi key, and the buffer fails with 'Map keys must be unique' (reproduced). Its indent for a room without a poi list is taken from the id key's column, so inside a flow-style room the inserted poi line is mis-indented and the buffer fails to parse (reproduced in the cross-room probe). Review CR-03 and CR-04."
    artifacts:
      - path: "src/components/gm/views/deckplan/deckplanYamlEdits.ts"
        issue: "_buildAddPoiToRoomNodeEdit poi-absent branch (about 511-529) inserts a new poi key without checking for an existing null-valued one; indent from the id key column (about 519)"
      - path: "src/components/gm/views/deckplan/deckplanEditorActions.ts"
        issue: "planPoiAdd routes every 3D floor tap into buildAddPoiEdit, which reaches the room-level builder for room floors"
    missing:
      - "Before the absent branch, look up the existing poi key (_findKeyPair) and insert the item after its line, mirroring the deck-level empty-key branch of buildAddPoiEdit"
      - "Take the inserted line's indent from the leading whitespace of the room's own line, or refuse flow-style rooms"
      - "Tests for a room with an empty poi key (null value) and for a flow-style room, asserting the result parses and has one poi key"
  - truth: "Dragging a POI within its own room changes only its position value and keeps the rest of the POI text (ROADMAP SC2, same-room path; plan 05)"
    status: partial
    reason: "buildPositionEdit replaces the whole position map with {x, y}, so any other key under position is dropped (reproduced: position {x: 3, y: 3, z: 3} becomes {x: 4, y: 4}). buildPositionEdit also has no finiteness guard. Review WR-02. The door builder already patches only the x and y scalars and does not have this defect."
    artifacts:
      - path: "src/components/gm/views/deckplan/deckplanYamlEdits.ts"
        issue: "buildPositionEdit (about lines 142-180) writes the replacement over the whole position value"
    missing:
      - "Patch only the x and y scalar ranges, sharing the helper that buildDoorPositionEdit uses"
      - "Refuse non-finite coordinates inside buildPositionEdit"
      - "Test that an unknown key under position survives a same-room move"
deferred: []
---

# Phase 42: Editor Preview on 3D Verification Report

**Phase Goal:** GM authoring in the deckplan editor runs against a 3D top-down preview, and doors can be dragged along walls, with every edit still a surgical YAML text patch.
**Verified:** 2026-12-21T20:01:28Z
**Status:** gaps_found
**Re-verification:** No, initial verification

## Verdict

The 3D top-down editor preview and the door drag are delivered and wired. Door moves are surgical scalar patches and EDIT-08 is satisfied. The phase goal is not achieved: the "every edit still a surgical YAML text patch" clause fails on two reachable 3D paths, cross-room POI drop and floor-tap POI add in rooms. I reproduced the review's critical findings against the real builders. Those paths can delete a whole room, duplicate a YAML key, or write a buffer that does not parse. They are reachable from the 3D editor because plans 05 and 08 route the 3D drop and the 3D floor tap through these builders. The phase's own success criterion 2 ("changes only that POI's text; comments and formatting elsewhere are untouched") is therefore not met for those paths. This is a BLOCKER. Phase 42 must not proceed to phase 43 until a gap plan closes CR-01 to CR-04 and WR-02.

## Goal Achievement

### Roadmap Success Criteria

| # | Success criterion | Status | Evidence |
| - | ----------------- | ------ | -------- |
| SC1 | Editing a deckplan updates a 3D top-down preview; deck tabs and click-to-jump still work | VERIFIED | `DeckplanPreviewPane.tsx` renders `MapPreview` with `scene3d` (`dev3d: EDITOR_SCENE_DEV3D`, which is the constant `true`, so no dev switch). `DeckSelector` is kept. `onRoomClick`, `onDoorClick` and `onPoiClick` reach `EditorSurfaceOptions.onPick` through `pickRef`. Device gates recorded in 42-06 and 42-11. |
| SC2 | Dragging an existing POI or adding one in the preview changes only that POI's text; comments and formatting elsewhere are untouched | FAILED (BLOCKER) | Same-room drag is text-local (probe: the `# keep` comment and other lines are byte-identical) but drops unknown position keys (WARNING, WR-02). Cross-room drag and floor-tap add in rooms are not surgical and can break the buffer (see gaps 1, 2). |
| SC3 | Dragging a door along its wall writes its fixed position as a surgical patch and the door stays on its wall | VERIFIED | `buildDoorPositionEdit` replaces only the `x` and `y` scalar ranges. A control probe kept `angle: 90`, the inline comment and the extra `z: 1` key, and changed only `y` (2.5 to 3). `clampAlongWall` returns `start + dir*t` with the wall-normal coordinate untouched. Device gates recorded. |

### Observable Truths (must-haves, plans 01 to 12 and roadmap)

| # | Truth | Source | Status | Evidence |
| - | ----- | ------ | ------ | -------- |
| T1 | Active deck drawn as a 3D top-down preview through `ShipMapSurface`; no dev switch; keystroke re-parse updates it | plans 01, 03, 07 | VERIFIED | `EDITOR_SCENE_DEV3D = true` (`editorSceneInput.ts:16`); the pane's `scene3d` is passed to `MapPreview`; `chooseEditorInput` keeps the last good scene. |
| T2 | Deck tabs and click-to-jump still work in 3D | plan 09 | VERIFIED | `editor.onPick` maps door, POI and room to the same handlers the 2D map uses; highlight is its own store (`createEditorHighlight`). Device gate 42-06 D1 passed with mouse, trackpad and touch. |
| T3 | Same-room POI drag writes only that POI's position text, rest of buffer byte-identical | plan 05, 08 | WARNING | `buildPositionEdit` is text-local (probe confirmed other lines unchanged). It replaces the whole `position` map and drops unknown keys (probe: `z: 3` lost). See gap 3. |
| T4 | Cross-room POI drag writes only that POI's text, loses no authored key, leaves a parseable buffer | plan 05 (`delete-and-add pair`), plan 08 | FAILED (BLOCKER) | Reproduced: quoted label gives a parse error and an unquoted id; description and shaft dropped; block-style sole POI gives a parse error; flow-style room with its POI on the room line is deleted. See gap 1. |
| T5 | Floor-tap POI add in a room writes a surgical edit and leaves a parseable buffer | plan 09, D-02 | FAILED (BLOCKER) | Reproduced: room with empty `poi:` key gives "Map keys must be unique"; flow-style room gets a mis-indented `poi:` line and a parse error. See gap 2. |
| T6 | Door drag writes only the door's `x` and `y` scalars; angle, width, status, comments and extra keys kept | plans 02, 10; EDIT-08 | VERIFIED | `buildDoorPositionEdit` (lines 619-669) patches scalar ranges only and refuses `along` doors, unknown or duplicate ids, unparseable buffers and non-finite values. Control probe passed. Device gate recorded. |
| T7 | Door stays on its wall: 0.5-cell snap, whole width kept on the run, wall-normal coordinate never changes, never another wall | plans 02, 05, 10 | VERIFIED | `clampAlongWall` (doorWall.ts:138-165) clamps `t` into `[width/2, length - width/2]` and returns `start + dir*t`. `doorDragVerdict` refuses with `no-wall` when no wall is resolved at press time. |
| T8 | 2D fallback gets no door drag; `onDoorMove` is not passed to `MapPreview` | plan 10, UI-5, PARITY 51 | VERIFIED | `DeckplanPreviewPane.tsx` lines 448-461 pass `onPoiMove` and `onEmptyCellClick` to `MapPreview`, and no `onDoorMove`. `onDoorMove` is used only for the 3D `onDoorDrop` wrapper (line 310). |
| T9 | A refused or failed drop slides the ghost home with no YAML change; an applied drop holds until the re-parse lands | plans 05, 08; D-12, D-13 | VERIFIED | Named tests: "a drop outside every room slides the ghost home over 200 ms", "an applied drop holds the ghost ... until the re-parse lands", "an applied drop followed by a FAILED parse slides the ghost home", "with no signal the hold is released at 1000 ms". Parse signal published from an effect (`DeckplanPreviewPane.tsx` lines 263-268). |
| T10 | Drag cancelled with no edit by Escape, pointer cancel, second pointer, deck change, camera or yaw change | plan 08 | VERIFIED | Named test "Escape ends the drag with no callback and no ghost" in `EditorInteractionLayer.test.tsx`, with further cancel-path tests in the same file. |
| T11 | Faulty deckplan shows DECKPLAN DATA CORRUPT and mounts no editor layer | plan 03, D-10, T-42-11 | VERIFIED | `Ship3DView.tsx` returns `DeckplanFaultScreen` (line 193) before `EncounterHologram` mounts; the editor layer is mounted inside the hologram only when the `editor` option is present (`EncounterHologram.tsx` line 526). |
| T12 | Last-good preview: a failed parse keeps the preview; a zero-room deck shows the 2D body; `3D PREVIEW` caption is 3D-only | plan 07, D-08, UI-7 | VERIFIED | `chooseEditorInput` (editorSceneInput.ts) keeps `lastGood` on an unbuildable deck and returns the next input for a zero-room deck. `EDITOR_CAPTION = '3D PREVIEW'` renders via `data-editor-caption` in `EncounterOverlayUi.tsx`. `fileKey` (FileEditorView.tsx:477) is the 3D `mapId`. |
| T13 | Gesture probe removed; no editor-probe flag; pan-only camera; GM-only `editor` option; stable identity | plans 03, 04, 08 | VERIFIED | `EditorGestureProbe.tsx` does not exist and no `editorProbe` reference remains outside a test asserting its removal. `panOnlyActionsFor` in `cameraModes.ts`; `ShipMapSurface` forwards `editor` only when `isGM` (line 216); both `EncounterHologram` memo comparators compare `editor` by identity (lines 657, 862). |
| T14 | PARITY rows 48 to 53 with glb lines; no row `done`; codemap note; plan 06 gate recorded as `gate: approved` | plans 06, 11 | VERIFIED | PARITY rows 48-52 are `pending-user-decision` and row 53 is `pending`; zero rows are `done`. Three glb lines (PARITY 99-101) end with Phase 42 IDs. `codemaps/frontend.md` documents the editor 3D preview. `42-06-SUMMARY.md` contains the line `gate: approved`. |

**Score:** 11/14 truths verified (T3 is WARNING; T4 and T5 are FAILED)

### Deferred Items

None. Gaps 1 and 2 were checked against Phases 43 to 47 in ROADMAP.md. No later phase names the cross-room move, the room-level add or the YAML builder defects. Phase 47 ("Retire the 2D Renderer") does not cover them, so they are not deferred.

### Advisory (New Scope, Unevidenced)

Not applicable. This is an initial verification, not a re-verification.

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `src/components/domain/ship3d/scene/gridCentre.ts` | Client grid centre mirror | VERIFIED | `computeGridCentre` exported; golden vectors read by `gridCentre.test.ts` and `core/tests/test_ship_scene.py` |
| `src/components/gm/views/deckplan/editorSceneInput.ts` | `editorSceneInput`, `chooseEditorInput`, `EDITOR_SCENE_DEV3D` | VERIFIED | Exports present and wired from `DeckplanPreviewPane.tsx` |
| `core/tests/fixtures/grid_center_vectors.json` | Shared golden vectors | VERIFIED | Read by both the Python and TypeScript tests |
| `src/components/domain/encounter/geometry/roomMembership.ts` | Footprint-aware membership | VERIFIED | `roomAtGrid`, `footprintOf`, `holdsPoint`, `membershipPoint` exported; used by `_findRoomForPoint`, `roomPick.ts` re-export and `editorDrag.ts` |
| `src/components/domain/encounter/doors/doorWall.ts` | Wall resolve and clamp | VERIFIED | `resolveDoorWall`, `clampAlongWall`, `DOOR_STEP_CELLS = 0.5` exported; imports `doorNormalizer` |
| `src/components/domain/ship3d/ui/editorPick.ts` | Pick rules | VERIFIED | `pickEditorTarget`, `labelProxyTargets`, `editorGesture`, `EDITOR_PROXY_HALF_PX` exported |
| `src/components/domain/ship3d/editor/EditorGestureProbe.tsx` | Throwaway probe (plan 04) | VERIFIED (removed as planned) | Plan 08 deletes it. The artifact check reports "File not found", which is the expected outcome and not a gap |
| `src/components/domain/ship3d/editor/editorDrag.ts` | Verdicts and ghost hold | VERIFIED | `poiDropVerdict`, `doorDragVerdict`, `createGhostHold`, `slideHomeProgress`, `SLIDE_HOME_MS = 200`, `HOLD_SAFETY_MS = 1000` |
| `src/components/domain/ship3d/editor/editorSignals.ts` | Parse signal and highlight store | VERIFIED | `createEditorParseSignal`, `createEditorHighlight` exported |
| `src/components/domain/ship3d/editor/editorOptions.ts` | `EditorSurfaceOptions`, `EDITOR_CAPTION` | VERIFIED | Exported; consumed by the pane and the hologram |
| `src/components/domain/ship3d/editor/EditorInteractionLayer.tsx` | 3D press, drag, ghost and drop layer | VERIFIED (wired) | 1031 lines; mounted in `EncounterHologram` (line 526) |
| `src/components/gm/views/deckplan/editorOverlayInput.ts` | Overlay seam (plan 12) | VERIFIED | Wrapper over `gmOverlayInput`; passed as `scene3d.overlay` |
| `src/components/gm/views/deckplan/deckplanEditorActions.ts` | `planPoiMove`, `planPoiAdd`, `planDoorMove` | VERIFIED (wired) but the output it routes is defective for POI moves and adds | Exists, is wired from `FileEditorView`, and returns null correctly for refusals. Its POI paths inherit gaps 1 and 2 |
| `src/components/gm/views/deckplan/deckplanYamlEdits.ts` | Builders | PARTIAL | `buildDoorPositionEdit` VERIFIED. `buildPositionEdit` WARNING (gap 3). `buildPoiRoomMoveEdit`, `_buildAddPoiToRoomNodeEdit`, `_buildDeletePoi*` FAILED (gaps 1 and 2) |
| `.planning/PARITY.md` rows 48 to 53 | Parity checklist | VERIFIED | Present; statuses correct; no `done` |

### Key Link Verification

The `verify.key-links` query reported 0 of N for most plans. I checked each declared link by hand. The tool is not counting alias (`@/`) imports and indirect prop chains, so its negatives are false.

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `DeckplanPreviewPane.tsx` | `MapPreview.tsx` | `scene3d` prop | WIRED | Import at line 19 |
| `editorSceneInput.ts` | `gridCentre.ts` | `computeGridCentre` | WIRED | Import present |
| `deckplanYamlEdits.ts` | `roomMembership.ts` | `_findRoomForPoint` | WIRED | Import at line 15 (`@/` alias) |
| `roomPick.ts` | `roomMembership.ts` | `roomAtGrid` re-export | WIRED | Line 66 |
| `doorWall.ts` | `doorNormalizer.ts` | shared helpers | WIRED | Import present |
| `ShipMapSurface.tsx` | `CameraRig.tsx` | `behaviour.panOnly` | WIRED (indirect) | Chain is `ShipMapSurface` to `Ship3DView` to `EncounterHologram` (line 1086 passes `panOnly`) to `CameraRig` |
| `ShipMapSurface.tsx` | `EncounterHologram.tsx` | `editor` option | WIRED (indirect) | Via `Ship3DView`; `editor` forwarded only when `isGM` (line 216) |
| `editorDrag.ts` | `roomMembership.ts`, `doorWall.ts` | verdict rules | WIRED | Imports present |
| `deckplanEditorActions.ts` | `deckplanYamlEdits.ts` | plans | WIRED | Import at line 14 |
| `FileEditorView.tsx` | `DeckplanPreviewPane.tsx` | `fileKey` and handlers | WIRED | Line 477 |
| `EditorInteractionLayer.tsx` | `editorDrag.ts`, `editorPick.ts` | verdicts and picks | WIRED | Imports present |
| `DeckplanPreviewPane.tsx` | `editorSignals.ts` | parse signal | WIRED | Import present; published from an effect |
| `DeckplanPreviewPane.tsx` | `doorWall.ts` | `doorWallOf` | WIRED | Import present |
| `DeckplanPreviewPane.tsx` | `overlayInput.ts` | overlay | WIRED | Via `editorOverlayInput.ts` |

### Data-Flow Trace (Level 4)

| Artifact | Data variable | Source | Produces real data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| 3D scene input | `sceneInput` | `editorSceneInput(parsed)` from the debounced parse of the live Monaco buffer | Yes | FLOWING |
| Overlay (POI decals) | `overlay` | `editorOverlayInput(mapData)` from the parsed active deck | Yes | FLOWING |
| POI drop edits | `TextEdit[]` | `planPoiMove(liveText)`, read from the Monaco model at drop time | Yes, but the cross-room content is wrong | FLOWING, DEFECTIVE (gap 1) |
| POI add edits | `TextEdit` | `planPoiAdd(liveText)`, read at tap time | Yes, but the room-level content is wrong | FLOWING, DEFECTIVE (gap 2) |
| Door drop edits | `TextEdit[]` | `planDoorMove(liveText)` | Yes, correct scalar patch | FLOWING |

### Behavioral Spot-Checks

I ran a temporary vitest probe against the real builders (`deckplanYamlEdits.ts`) and applied the returned edits with the repo's `applyTextEdits` helper (the same 1-based, last-first semantics as Monaco's `executeEdits`). Each result was parsed with the repo's `yaml` package. The probe file was deleted after the run, and `git status` shows no residue from it.

| Behaviour | Input | Result | Status |
| --------- | ----- | ------ | ------ |
| CR-03: cross-room move of the sole POI in a flow room | `- {id: r1, ..., poi: [{id: p1, ...}]}` | Room r1 deleted; the `poi:` line in r2 is mis-indented; "Sequence item without - indicator" | FAIL |
| CR-01: cross-room move of a quoted POI | `{id: "p,1", label: 'Bob "the" thing', description: "Keep me", shaft: s1, ...}` | "Unexpected scalar at node end"; id became `p,1` unquoted; description and shaft gone; the rewritten POI keeps `label` but no other authored key | FAIL |
| CR-02: cross-room move of a block-style sole POI | `- id: p1` on several lines | Orphan `icon:`, `type:`, `position:` lines left in r1; "Sequence item without - indicator" | FAIL |
| CR-04: floor add in a room whose `poi:` key is null | `poi:` with no value in r2 | Second `poi:` key; "Map keys must be unique" | FAIL |
| WR-02: same-room move with an extra position key | `position: {x: 3, y: 3, z: 3}` | `position: {x: 4, y: 4}`; the `z` key is lost; `# keep` comment kept | WARNING |
| Control: door move | `position: {x: 6, y: 2.5, z: 1}`, `angle: 90`, inline comment, move to (6, 3) | Only `y` changed to 3; `z`, `angle` and comment kept; parses | PASS |

Named invariant tests exist for the drag state machine (hold, slide home, Escape, 1000 ms safety, reduced motion; see T9 and T10). I did not re-run the full suite. The orchestrator's full run (171 files, 3303 tests) passed. That run does not cover the shapes in the table above, which is why it passes while the probe fails. The existing cross-room goldens use block-list POIs in the MEMBERSHIP fixture only. No test in the deckplan `__tests__` folder uses a quoted label, a flow room with a POI on its line, or a sole block-style POI in a cross-room move.

### Probe Execution

Not applicable. No `scripts/*/tests/probe-*.sh` exists in the repository, and the phase declares none. The gesture probe of plan 04 was a dev-only UI layer and was removed by plan 08.

### Requirements Coverage

| Requirement | Source plans | Description | Status | Evidence |
| ----------- | ------------ | ----------- | ------ | -------- |
| EDIT-07 | 01, 02, 03, 04, 05, 06, 07, 08, 09, 11, 12 | The deckplan editor's live preview is 3D top-down; POI drag and add still make surgical YAML edits | BLOCKED (partial) | The live 3D preview is delivered (T1, T2). The "POI drag and add still make surgical YAML edits" clause is not met for cross-room drag and room-level add (T4, T5), and same-room drag drops unknown position keys (T3). |
| EDIT-08 | 02, 04, 05, 10, 11 | GM can drag a door along a wall in the editor preview, writing its fixed position | SATISFIED | T6 and T7 are verified by code, control probe and recorded device gate |

Orphaned requirements: none. `REQUIREMENTS.md` maps only EDIT-07 and EDIT-08 to Phase 42 (lines 136-137), and every plan that declares a requirement declares one of those two. Both checkboxes remain unchecked (lines 53-54), as the orchestrator instructed. This report does not change them.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `deckplanYamlEdits.ts` | about 489-494 | Rebuilds the POI from five unquoted fields (CR-01) | BLOCKER | Parse error, lost keys, mangled id |
| `deckplanYamlEdits.ts` | about 434-437, 474, 577 | Whole-line delete for a multi-line POI (CR-02) | BLOCKER | Orphan lines, parse error |
| `deckplanYamlEdits.ts` | about 469-474, 519 | Whole-line delete on a flow-style room line; mis-indent from the id column (CR-03) | BLOCKER | Whole room deleted (reproduced); parse error |
| `deckplanYamlEdits.ts` | about 496-498, 511-529 | No empty-poi-key branch in the room-level add (CR-04) | BLOCKER | Duplicate key, parse error (reproduced) |
| `deckplanYamlEdits.ts` | about 169-175 | Whole `position` map rewritten (WR-02) | WARNING | Unknown position keys dropped (reproduced) |
| `DeckplanPreviewPane.tsx` | 193, 242-250 | Debounced parse captures a stale deck id (WR-01) | WARNING | A deck switch within 200 ms reverts the preview until the next edit. Traced from code, not reproduced |
| `EditorInteractionLayer.tsx` | 490, 785; `dragLock.ts` 36-44 | Unowned drag-lock boolean (IN-01) | INFO | Latent; no current conflict because the editor surface has no token layer |
| `deckplanYamlEdits.ts` | 97-122, 387-419 | Duplicate POI ids resolve in different orders (IN-02) | INFO | Possible mismatch between the position edit and the delete target |
| `DeckplanPreviewPane.tsx` | 299-308 | Door drop validated against last good parse, written to the live buffer (IN-03) | INFO | Narrow window; off-wall drop possible |
| `editorDrag.ts` | 33-41, 137, 167 | Unused exports (IN-04) | INFO | Dead code |

Debt-marker gate: `TBD`, `FIXME`, `XXX`, `TODO`, `HACK` and `PLACEHOLDER` were searched across the 25 changed production files (excluding tests and fixtures). None were found, so the gate passes.

### Review Findings Reconciliation

The `42-REVIEW.md` findings were checked against the code, not taken on trust.

- CR-01, CR-02, CR-03 (cross-room and room-add shapes): reproduced. The sibling-deletion sub-case of CR-03 (two POIs on one line) was not reproduced; it follows from the same code path.
- CR-04: reproduced.
- WR-02: reproduced.
- WR-01: traced from the code (the timer closes over the `selectedDeckId` of the render that changed `yamlText`). Not reproduced in a browser.
- IN-01 to IN-04: traced from the code. None blocks the phase goal.

The disposition ledger (`42-REVIEW-DISPOSITION.md`) lists every finding as open. No fix plan exists yet.

### Corrections to the Context Given to the Verifier

1. The context said same-room POI moves were reported clean. WR-02 applies to same-room moves: the position map is rewritten and unknown keys are dropped. Door moves are clean.
2. The cross-room and room-add defects are not regressions from this phase. At baseline (9d17e25), `FileEditorView` already sent 2D `onPoiMove` to `buildPoiRoomMoveEdit` and 2D `onEmptyCellClick` to `buildAddPoiEdit`. This phase makes the same builders reachable from the 3D drop and the 3D floor tap, and its own success criterion 2 covers those paths, so the gap is attributed to this phase.
3. The summaries of plans 05 and 08 recorded the cross-room label rename and dropped trailing comment as known and acceptable ("Both keys are valid in the schema"). They did not record parse failures, lost keys or room deletion.
4. The 42-11 summary lists the device-checked items. It does not explicitly name the deck-tab crossfade pose, which plan 11 task 3 lists as a blocking human check and PARITY row 53 says only the device check can observe. The summary records "approved, no failures reported", so this is not a failure. It is recorded as a non-blocking human confirmation item below.
5. The device records (42-06, 42-11) do not state that a cross-room POI drop or a floor tap inside a room was exercised. The device evidence therefore does not cover the failing paths.
6. The `verify.key-links` tool reports false negatives for alias imports and for indirect prop chains. Each declared link was checked by hand (see the Key Link table).

### Real-data exposure

I checked the shipped `data/campaign/ship/deckplan.yaml` by grep. It has no flow-style room with a POI on its room line, no empty `poi:` key and no quoted label containing double quotes. Its four `shaft:` POIs have no `id`, so `planPoiMove` refuses them. The shipped data is therefore not currently exposed to the CR-01 to CR-04 shapes. The defects need hand-authored layouts that the builders' own comments describe as supported (block-style POIs, flow rooms). The phase goal applies to any deckplan, so this does not clear the gap.

### Human Verification (non-blocking; the status is already gaps_found)

1. **Confirm the deck-tab crossfade pose in the 42-11 device run.** Plan 11 task 3 lists the crossfade pose as a blocking check, and PARITY row 53 says only the device check can observe it. The 42-11 summary does not name it. Confirm it was observed before the user flips row 53.
2. **Optional after the gap fix:** repeat a cross-room drop and a floor tap inside a room on the device to confirm the buffer and the Ctrl+Z round trip. The probe in this report already shows the text outcome, so this is confirmation only.

### Gaps Summary

Three gaps, all in `src/components/gm/views/deckplan/deckplanYamlEdits.ts` (with the callers in `deckplanEditorActions.ts` unchanged):

1. **Cross-room POI drop is not surgical** (BLOCKER, CR-01, CR-02, CR-03). It rebuilds the POI from five fields, deletes whole lines, and can delete a whole flow-style room.
2. **Floor-tap add in a room can break the buffer** (BLOCKER, CR-03 and CR-04). It has no empty-key branch and takes the indent from the wrong column.
3. **Same-room drag drops unknown position keys** (WARNING, WR-02). It rewrites the whole `position` map. This is the same class of defect and the same file, so it belongs in the same gap plan.

Gaps 1 and 2 are the phase-goal blockers. Gap 3 should be fixed alongside them. The fixes share one helper: patch scalar or item ranges instead of re-emitting text. `buildDoorPositionEdit` already does this and can serve as the model. The required tests are the round-trip cases listed under each gap.

Recommended next step: `/gsd-plan-phase 42 --gaps`, then re-run verification. The disposition ledger should be updated when the findings close.

---

_Verified: 2026-12-21T20:01:28Z_
_Verifier: Claude (gsd-verifier)_
