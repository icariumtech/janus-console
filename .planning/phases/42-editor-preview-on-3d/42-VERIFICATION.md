---
phase: 42-editor-preview-on-3d
verified: 2026-12-23T22:15:15Z
status: human_needed
score: 14/14 must-haves verified
covered_files: [".planning/phases/42-editor-preview-on-3d/42-01-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-01-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-02-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-02-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-03-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-03-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-04-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-04-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-05-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-05-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-06-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-06-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-07-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-07-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-08-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-08-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-09-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-09-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-10-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-10-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-11-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-11-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-12-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-12-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-13-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-13-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-14-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-14-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-15-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-15-SUMMARY.md",".planning/phases/42-editor-preview-on-3d/42-16-PLAN.md",".planning/phases/42-editor-preview-on-3d/42-16-SUMMARY.md","codemaps/frontend.md","core/tests/fixtures/grid_center_vectors.json","core/tests/test_ship_scene.py","src/components/domain/encounter/doors/__tests__/doorWall.test.ts","src/components/domain/encounter/doors/doorNormalizer.ts","src/components/domain/encounter/doors/doorWall.ts","src/components/domain/encounter/geometry/__tests__/roomMembership.test.ts","src/components/domain/encounter/geometry/roomMembership.ts","src/components/domain/ship3d/EncounterHologram.tsx","src/components/domain/ship3d/Ship3DView.tsx","src/components/domain/ship3d/ShipMapSurface.tsx","src/components/domain/ship3d/__tests__/Ship3DView.test.tsx","src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx","src/components/domain/ship3d/camera/CameraRig.tsx","src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts","src/components/domain/ship3d/camera/cameraModes.ts","src/components/domain/ship3d/editor/EditorInteractionLayer.tsx","src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx","src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts","src/components/domain/ship3d/editor/__tests__/editorSignals.test.ts","src/components/domain/ship3d/editor/editorDrag.ts","src/components/domain/ship3d/editor/editorOptions.ts","src/components/domain/ship3d/editor/editorSignals.ts","src/components/domain/ship3d/scene/__tests__/gridCentre.test.ts","src/components/domain/ship3d/scene/gridCentre.ts","src/components/domain/ship3d/scene/overlayContent.ts","src/components/domain/ship3d/ui/EncounterOverlayUi.tsx","src/components/domain/ship3d/ui/RoomLabelLayer.tsx","src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx","src/components/domain/ship3d/ui/__tests__/editorPick.test.ts","src/components/domain/ship3d/ui/editorPick.ts","src/components/domain/ship3d/ui/roomPick.ts","src/components/gm/views/FileEditorView.tsx","src/components/gm/views/deckplan/DeckplanPreviewPane.tsx","src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx","src/components/gm/views/deckplan/__tests__/applyTextEdits.ts","src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts","src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts","src/components/gm/views/deckplan/__tests__/deckplanPoiMoveRoundTrip.test.ts","src/components/gm/views/deckplan/__tests__/deckplanPositionEdit.test.ts","src/components/gm/views/deckplan/__tests__/deckplanRoomPoiAdd.test.ts","src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts","src/components/gm/views/deckplan/__tests__/editorOverlayInput.test.ts","src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts","src/components/gm/views/deckplan/__tests__/poiRoundTrip.ts","src/components/gm/views/deckplan/deckplanEditorActions.ts","src/components/gm/views/deckplan/deckplanYamlEdits.ts","src/components/gm/views/deckplan/editorOverlayInput.ts","src/components/gm/views/deckplan/editorSceneInput.ts"]
covered_digest: "v4:sha256:72f5a72a43ff2220b092fecc98676dbe9f1d1ef8003d8b0b6be2d671e5d64b16"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 11/14
  gaps_closed:
    - "Cross-room POI drop is not surgical (CR-01, CR-02, CR-03 delete half): closed by 42-15 (item's own source text moves, only x and y patched) and 42-16 (flow-list item deletes its own span plus one comma)"
    - "Floor-tap POI add in a room can break the buffer (CR-03 add half, CR-04): closed by 42-14 (empty poi key takes the item under the key; flow rooms refused, no mis-indent)"
    - "Same-room POI drag drops unknown position keys (WR-02): closed by 42-13 (only x and y scalars patched, finiteness guard)"
  gaps_remaining: []
  regressions: []
warnings:
  - "Flow-style target room: a cross-room drop falls back to the position-only edit, so the POI stays in its source room at the new coordinates (human decision)"
  - "Flow-style room emptied by a move keeps poi: [], so later floor taps and drops into that room are refused silently (human decision)"
  - "WR-01 (debounced parse captures a stale deck id) is still open in 42-REVIEW-DISPOSITION.md, outside the verification gaps (carried forward)"
human_verification:
  - test: "In the browser on a desktop, open a deckplan with a block-list POI and a flow-style POI, drag one into an adjacent room, then tap a floor cell inside a room that has an empty poi key. Check the YAML pane after each action, then press Ctrl+Z once per action."
    expected: "The dragged POI appears under the target room's poi list with its label, description and comments intact, and only its position changed. The floor-tap item lands under the poi key. Each Ctrl+Z restores the previous buffer exactly. The 3D preview and the parse agree after each step."
    why_human: "applyDeckplanEdit (FileEditorView) hands the edit array to Monaco executeEdits. No automated test exercises that path, and Monaco undo behaviour cannot be observed from grep or from vitest."
  - test: "Decide the flow-style target room case: accept the position-only fallback, refuse the drop (no edit, ghost slides home), or support flow-style target rooms."
    expected: "A recorded decision. The current behaviour leaves the POI in its old room at the new coordinates."
    why_human: "This is a product-semantics choice; the code is surgical and parseable either way."
  - test: "Decide whether a flow-style room left as poi: [] by a move should accept a later add or drop."
    expected: "A recorded decision: accept the silent refusal, or extend the flow-list insertion."
    why_human: "The refusal is consistent with the plan 14 decision (A-14-1); whether the GM experience is acceptable is a judgement call."
  - test: "Confirm the deck-tab crossfade pose observed in the 42-11 device run (PARITY row 53). This check was carried forward from the 2026-12-21 report and is still not recorded as observed."
    expected: "The crossfade pose is confirmed on the device before the user flips PARITY row 53."
    why_human: "Visual pose on a physical device; PARITY row 53 says only the device check can observe it."
---

# Phase 42: Editor Preview on 3D Verification Report

**Phase Goal:** GM authoring in the deckplan editor runs against a 3D top-down preview, and doors can be dragged along walls, with every edit still a surgical YAML text patch.
**Verified:** 2026-12-23T22:15:15Z
**Status:** human_needed
**Re-verification:** Yes, after gap closure (plans 42-13 to 42-16)

## Verdict

The three gaps recorded on 2026-12-21 are closed in the code. I re-checked each one by running the real builders on the failing shapes (not only the tests the summaries cite), and the outputs parse with every authored key intact. The requested vitest run (`src/components/gm src/components/domain/ship3d/editor`) passed: 28 files, 654 tests, exit 0. `pnpm run typecheck` is clean.

No truth is FAILED and no blocker remains, so the gaps_found route does not apply. Status is `human_needed` because four human items are open: two design decisions the code cannot settle (a flow-style target room, and a flow room left as `poi: []`), the in-browser Monaco and Ctrl+Z check on the 3D drop and floor tap, and the carried-forward device confirmation of the crossfade pose. None of these counts as a passing result for the 3D editor path.

## Goal Achievement

### Roadmap Success Criteria

| # | Success criterion | Status | Evidence |
| - | ----------------- | ------ | -------- |
| SC1 | Editing a deckplan updates a 3D top-down preview; deck tabs and click-to-jump still work | VERIFIED | Carried forward. No file behind SC1 changed in 42-13 to 42-16 (see the diff check under Regression check). Device gates recorded in 42-06 and 42-11. |
| SC2 | Dragging an existing POI or adding one in the preview changes only that POI's text; comments and formatting elsewhere are untouched | VERIFIED, with 2 WARNINGs | Same-room drag, cross-room drag and floor-tap add all produce parseable buffers that differ only where the POI is (probe results below). Two refusal or fallback behaviours need a human decision (warnings W1 and W2). |
| SC3 | Dragging a door along its wall writes its fixed position as a surgical patch and the door stays on its wall | VERIFIED | `buildDoorPositionEdit` now uses the shared `_positionScalarPatches` helper (42-13). `deckplanDoorEdit.test.ts` (17 tests) passes in the requested run. The prior control probe is not re-run here; the test suite covers the refactor. |

### Observable Truths (must-haves, plans 01 to 16 and roadmap)

| # | Truth | Source | Status | Evidence |
| - | ----- | ------ | ------ | -------- |
| T1 | Active deck drawn as a 3D top-down preview through `ShipMapSurface`; no dev switch; keystroke re-parse updates it | plans 01, 03, 07 | VERIFIED | Carried forward. `EDITOR_SCENE_DEV3D = true` (`editorSceneInput.ts`); `editorSceneInput` tests pass in the requested run. |
| T2 | Deck tabs and click-to-jump still work in 3D | plan 09 | VERIFIED | Carried forward. Device gate 42-06 D1 passed. |
| T3 | Same-room POI drag writes only that POI's position text, rest of buffer byte-identical | plan 05, 08, 13 | VERIFIED (was WARNING) | Probe: `position: {x: 3, y: 3, z: 3}` becomes `{x: 4, y: 4, z: 3}`, the `# keep` comment and every other line are unchanged. `buildPositionEdit` returns only the `x` and `y` scalar edits. Non-finite input returns []. |
| T4 | Cross-room POI drag writes only that POI's text, loses no authored key, leaves a parseable buffer | plan 05, 08, 15, 16 | VERIFIED (was FAILED) | Probe, every case parses with no errors and keeps every authored key (see the spot-check table). Quoted label with double quotes, `p,1` id, description, shaft and extra `z` key all survive. Block sole item, flow room with its POI on the room line, and two POIs on one line all move cleanly. Caveat: a flow-style target room falls back to a position-only edit (W1). |
| T5 | Floor-tap POI add in a room writes a surgical edit and leaves a parseable buffer | plan 09, 14, D-02 | VERIFIED (was FAILED) | Probe: room with an empty `poi:` key gets one `poi` key and the item (no "Map keys must be unique"); a comment on the key line is kept; a block room with no `poi` key gets `poi:` at the room's key column; the item is appended after a commented last item. Flow-style rooms return null (no edit, no mis-indent). Caveat: a flow room left as `poi: []` also refuses (W2). |
| T6 | Door drag writes only the door's `x` and `y` scalars; angle, width, status, comments and extra keys kept | plans 02, 10, 13; EDIT-08 | VERIFIED | `buildDoorPositionEdit` uses `_positionScalarPatches` (scalar ranges only). Door suite (17 tests) passes. |
| T7 | Door stays on its wall: 0.5-cell snap, whole width kept on the run, wall-normal coordinate never changes, never another wall | plans 02, 05, 10 | VERIFIED | Carried forward. `doorWall.ts` untouched in 42-13 to 42-16. |
| T8 | 2D fallback gets no door drag; `onDoorMove` is not passed to `MapPreview` | plan 10, UI-5, PARITY 51 | VERIFIED | Carried forward. `DeckplanPreviewPane.tsx` not changed by the gap plans. |
| T9 | A refused or failed drop slides the ghost home with no YAML change; an applied drop holds until the re-parse lands | plans 05, 08; D-12, D-13 | VERIFIED | Carried forward. Named tests in `editorDrag.test.ts` and `EditorInteractionLayer.test.tsx` pass in the requested run. |
| T10 | Drag cancelled with no edit by Escape, pointer cancel, second pointer, deck change, camera or yaw change | plan 08 | VERIFIED | Carried forward. |
| T11 | Faulty deckplan shows DECKPLAN DATA CORRUPT and mounts no editor layer | plan 03, D-10, T-42-11 | VERIFIED | Carried forward. |
| T12 | Last-good preview: a failed parse keeps the preview; a zero-room deck shows the 2D body; `3D PREVIEW` caption is 3D-only | plan 07, D-08, UI-7 | VERIFIED | Carried forward. `editorSceneInput.test.ts` passes. |
| T13 | Gesture probe removed; no editor-probe flag; pan-only camera; GM-only `editor` option; stable identity | plans 03, 04, 08 | VERIFIED | Carried forward. The gap plans did not touch these files. |
| T14 | PARITY rows 48 to 53 with glb lines; no row `done`; codemap note; plan 06 gate recorded as `gate: approved` | plans 06, 11 | VERIFIED | Carried forward. The gap plans changed no PARITY row. |

**Score:** 14/14 truths verified. T3, T4 and T5 moved from WARNING or FAILED to VERIFIED. W1, W2 and the four human items are reported separately below.

### Deferred Items

None. The three gaps are closed, so none was carried to a later phase.

### Advisory (New Scope, Unevidenced)

None. Every new-scope finding from this pass has deterministic evidence (the probe outputs below), so each is reported as a WARNING rather than advisory.

## Gap Closure Re-check (the three gaps from 42-VERIFICATION.md, 2026-12-21)

| Gap | Prior finding | Closure plan | Now | Evidence |
| --- | ------------- | ------------ | --- | -------- |
| 1: cross-room POI drop not surgical (CR-01, CR-02, CR-03 delete half) | Rebuilt the item from five fields, deleted whole lines, deleted a flow-style room | 42-15 (move the item's own source text; delete only its lines), 42-16 (flow-list item span plus one comma) | CLOSED | `_buildCrossRoomMove` and `_planSourceDelete` in `deckplanYamlEdits.ts`. Probe: CR-01 `p,1` id stays quoted, label with `"` and `# : ,` survives, description and shaft kept, room r1 kept (CR-03). Round-trip tests in `deckplanPoiMoveRoundTrip.test.ts` (53 tests) cover each shape the gap listed. |
| 2: empty-poi-key add and flow-room indent (CR-03 add half, CR-04) | No empty-key branch; indent from the id column | 42-14 (`_roomPoiInsertEdit` with empty-key, block-list and absent-key branches; flow rooms refused) | CLOSED | Probe: null-valued `poi:` gets one key and the item; key-line comment kept; flow room returns null. `deckplanRoomPoiAdd.test.ts` (8 tests) covers the shapes. |
| 3: same-room drag drops unknown position keys (WR-02) | Whole `position` map rewritten | 42-13 (`_positionScalarPatches` patches only `x` and `y`, finiteness guard) | CLOSED | Probe: `z: 3` survives both through `planPoiMove` and `buildPositionEdit`. NaN returns []. `deckplanPositionEdit.test.ts` (14 tests) covers it. |

Review ledger (`42-REVIEW-DISPOSITION.md`): CR-01 to CR-04 and WR-02 are `fixed`. WR-01 and IN-01 to IN-04 remain `open` by decision in 42-16 (A-16-3); none is a verification gap.

## Probe Results (real builders, run by the verifier)

I ran a temporary vitest probe against `buildPoiRoomMoveEdit`, `buildPositionEdit`, `planPoiMove` and `planPoiAdd`, applied the edits with the repo's `applyTextEdits` helper, and parsed each result with `yaml`. The probe file was deleted, and `git status` matches the pre-run state.

| Behaviour | Input | Result | Status |
| --------- | ----- | ------ | ------ |
| CR-01 cross-room, quoted label and id | `{id: "p,1", label: 'Bob "the" thing', description, shaft, position {x:3,y:3,z:3}}` into r2 | Parses. Id `p,1` (quoted), label, description, shaft kept; position `{x:11,y:3,z:3}`; trailing comment kept | PASS |
| CR-02 cross-room, sole block item with block scalar | Multi-line item with `description: \|`, moved to r2 | Parses. r1 loses its `poi` key; description kept | PASS |
| CR-02b cross-room, 4-space indent | Sole block item | Parses; item re-indented correctly | PASS |
| CR-03 cross-room, flow room with POI on the room line | `- {id: r1, ..., poi: [{id: p1, ...}]}  # room line` | Room r1 kept with `poi: []`; r2 gets p1; room comment kept | PASS (see W2) |
| CR-03b/c two POIs on one flow line | Move first, then second | Each leaves its neighbour byte-identical; parses | PASS |
| Block list, move last of two | `- {id: p2, ...}   # second` | Parses; p1 untouched; p2 at r2 | PASS |
| Cross-room into a flow-style target room | Target `- {id: r2, ..., rects: [...]}` | Position-only edit applied: parses, but p1 stays in r1 at (11,3) | PASS as a surgical edit; see W1 |
| Deck-level POI into a room | Sole deck-list item | Parses; deck `poi` key removed | PASS |
| CRLF cross-room | Block item moved between CRLF lists | Parses; both POIs present | PASS |
| Multi-line position map, dash column 8 to 2 and 4 to 8 | `position:` block with x, y, z | Parses both ways; continuation lines re-indented; z kept | PASS |
| Sole item under `poi:   # keys` | Commented key line | Parses; key line kept with its comment, emptied | PASS |
| Label with `, # : ` characters | `label: "a, b # c: d"` | Parses; label intact | PASS |
| WR-02 same-room with extra `z` key | `position: {x: 3, y: 3, z: 3}` to (4,4) | `{x: 4, y: 4, z: 3}`; `# keep` comment kept; parses | PASS |
| WR-02 NaN coordinate | `buildPositionEdit(..., NaN, 4)` | [] (refused) | PASS |
| CR-04 floor add, room `poi:` key null | `poi:` with no value in r2 | One `poi` key with the item; parses ("Map keys must be unique" gone) | PASS |
| CR-04b floor add, null key with comment | `poi:   # empty list` | Comment kept; item under key; parses | PASS |
| Floor add into a flow-style room | Flow room r2 | `planPoiAdd` returns null (no edit) | PASS (refusal by design, A-14-1) |
| Floor add, block room with no `poi` key | Room with `type: cargo   # trailing` | `poi:` added at the room's key column; parses | PASS |
| Floor add, append after commented last item | Last item has `# second` | Item appended after the comment; parses | PASS |
| Floor add, after a multi-line block-scalar last item | Item with `description: \|` | Appended after the block scalar; parses | PASS |
| Add after move out of a flow room (W2 check) | Sole POI moved out of flow room r1 | r1 left as `poi: []`; later `planPoiAdd` into r1 returns null | Refused silently; see W2 |

Probe status summary: 23 PASS (one as a surgical fallback, one as a by-design refusal), 1 silent refusal recorded as WARNING W2. No probe produced a parse error, a duplicate key, a lost authored key, or a deleted room.

## Test Run and Typecheck

- `pnpm vitest run src/components/gm src/components/domain/ship3d/editor`: 28 files, 654 tests, all passing, exit 0.
- `pnpm run typecheck` (`tsc --noEmit`): exit 0, no errors.
- The Monaco apply path (`FileEditorView.applyDeckplanEdit`) makes one `editor.executeEdits` call per drop with the whole edit array, so the order of the two cross-room edits does not matter. No test covers that call (see human item 1).

## Regression Check

- The gap plans changed only: `deckplanYamlEdits.ts`, `deckplanEditorActions.ts` (JSDoc only), the deckplan `__tests__` files and the review ledger (`git diff 71d43825..HEAD`, 9 files).
- No file behind SC1, T1, T2, T6 to T14 (the 3D scene, camera, drag state machine, door wall, PARITY) changed. Their carried-forward status therefore rests on the 2026-12-21 evidence plus a green requested test run.
- The 2026-12-21 review's WR-02 and CR items are now the only edits in `deckplanYamlEdits.ts` that affect truths already marked VERIFIED (T6 via the shared helper).

## Requirements Coverage

| Requirement | Source plans | Description | Status | Evidence |
| ----------- | ------------ | ----------- | ------ | -------- |
| EDIT-07 | 01, 02, 03, 04, 05, 06, 07, 08, 09, 11, 12, 13, 14, 15, 16 | The deckplan editor's live preview is 3D top-down; POI drag and add still make surgical YAML edits | SATISFIED, pending human items 1 to 3 | T1, T2, T3, T4, T5 verified; the 3D Monaco path needs the browser check (human item 1) |
| EDIT-08 | 02, 04, 05, 10, 11, 13 | GM can drag a door along a wall in the editor preview, writing its fixed position | SATISFIED | T6 and T7 verified; door suite passes |

Orphaned requirements: none. `REQUIREMENTS.md` maps only EDIT-07 and EDIT-08 to Phase 42. Both checkboxes (`- [x]`) and their table rows (`Complete`) are already marked. This verification does not change them. Because human items remain open, the orchestrator should decide whether to keep them checked.

## Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `deckplanEditorActions.ts` | `deckplanYamlEdits.ts` | `buildPoiRoomMoveEdit`, `buildAddPoiEdit`, `buildDoorPositionEdit` imports | WIRED | Import at lines 14-18 |
| `deckplanYamlEdits.ts` (`_buildCrossRoomMove`) | `_roomPoiInsertEdit`, `_planSourceDelete`, `_movedItemText` | same-file helpers | WIRED | Called from `buildPoiRoomMoveEdit` |
| `deckplanYamlEdits.ts` (`buildPositionEdit`, `buildDoorPositionEdit`) | `_positionScalarPatches` | shared scalar-patch helper | WIRED | Called from both builders |
| `FileEditorView.tsx` (`onPoiMove`) | `deckplanEditorActions.planPoiMove` | live model text | WIRED | Line 283 to 290; `applyDeckplanEdit` (line 265) passes the array to `executeEdits` |
| `FileEditorView.tsx` (floor tap) | `deckplanEditorActions.planPoiAdd` | live model text | WIRED | `onEmptyCellClick` (line 328) calls `planPoiAdd` (line 336); the probe confirmed the builder output |
| `DeckplanPreviewPane.tsx` | `editorSignals.ts` | parse signal | WIRED | Carried forward |
| `EditorInteractionLayer.tsx` | `editorDrag.ts`, `editorPick.ts` | verdicts and picks | WIRED | Carried forward |

I checked each link by reading the imports and call sites. I did not rely on the `verify.key-links` tool output.

## Data-Flow Trace (Level 4)

| Artifact | Data variable | Source | Produces real data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| POI drop edits | `TextEdit[]` | `planPoiMove(liveText)` | Yes, probe output above | FLOWING |
| POI add edits | `TextEdit` | `planPoiAdd(liveText)` | Yes, probe output above | FLOWING |
| Door drop edits | `TextEdit[]` | `planDoorMove(liveText)` | Yes, unchanged scalar patch | FLOWING |

## Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `deckplanYamlEdits.ts` | `_findRoomForPoint` / `_findPoiOwner` vs `_findPoiNode` | Duplicate POI ids can resolve to different items in the position and move paths (IN-02, open) | INFO | Possible mismatch with duplicate ids; not in the gap list |
| `DeckplanPreviewPane.tsx` | 193, 242-250 | Debounced parse captures a stale deck id (WR-01, open) | WARNING | A deck switch within 200 ms reverts the preview until the next edit. Traced from code, not reproduced. Carried forward |
| `EditorInteractionLayer.tsx` | 490, 785; `dragLock.ts` 36-44 | Unowned drag-lock boolean (IN-01, open) | INFO | Latent |
| `DeckplanPreviewPane.tsx` | 299-308 | Door drop validated against the last good parse (IN-03, open) | INFO | Narrow window |
| `editorDrag.ts` | 33-41, 137, 167 | Unused exports (IN-04, open) | INFO | Dead code |
| `deckplanYamlEdits.ts` | flow-room add path | A flow room left as `poi: []` refuses later adds and drops with no feedback (W2) | WARNING | Silent refusal; see human item 3 |

Debt-marker gate: `TBD`, `FIXME`, `XXX`, `TODO`, `HACK` and `PLACEHOLDER` were searched across the production files changed by 42-13 to 42-16. None were found, so the gate passes.

## Warnings (non-blocking, human decision requested)

- **W1, flow-style target room (WARNING, human decision).** `buildPoiRoomMoveEdit` returns the position-only edit when the target room is flow-style (A-15-1). The edit is surgical and parseable, but the POI stays in its source room at the new coordinates. Probe: p1 remains under r1 at (11,3), and r2 is unchanged. The gap plan allowed a refusal for this case; the code chose a partial move. Human item 2.
- **W2, flow room emptied by a move (WARNING, human decision).** Moving the sole POI out of a flow-style room leaves `poi: []`. Probe: a later `planPoiAdd` into that room returns null, so the floor tap does nothing and gives no feedback. The buffer stays valid. Human item 3.

## Human Verification Required

### 1. Cross-room drop and floor tap in the browser (Monaco and Ctrl+Z)

**Test:** On a desktop browser, open a deckplan with a block-list POI and a flow-style POI. Drag one POI into an adjacent room. Tap a floor cell inside a room with an empty `poi:` key. After each action, check the YAML pane. Press Ctrl+Z once per action.
**Expected:** The dragged POI appears under the target room's `poi` list with its label, description and comments intact, and only its position changed. The floor-tap item lands under the `poi` key. Each Ctrl+Z restores the previous buffer exactly. The 3D preview and the re-parse agree after each step.
**Why human:** `applyDeckplanEdit` passes the edit array to Monaco `executeEdits`. No automated test runs that path, and Monaco undo cannot be observed from grep or vitest.

### 2. Flow-style target room: accept, refuse, or support

**Test:** Decide the behaviour for a drop into a flow-style room (W1).
**Expected:** A recorded decision. The current code leaves the POI in its old room at the new coordinates.
**Why human:** Product semantics. The output is surgical and parseable either way.

### 3. Flow room left as `poi: []`

**Test:** Decide whether a flow-style room emptied by a move should accept a later add or drop (W2).
**Expected:** A recorded decision: accept the silent refusal (consistent with A-14-1), or extend flow-list insertion.
**Why human:** A judgement call on GM experience.

### 4. Deck-tab crossfade pose (carried forward)

**Test:** Confirm the deck-tab crossfade pose observed in the 42-11 device run (PARITY row 53). The 42-11 summary still does not name it.
**Expected:** Confirmed on the device before the user flips PARITY row 53.
**Why human:** Visual pose on a physical device.

## Gaps Summary

No blocking gaps remain. The three gaps from 2026-12-21 (cross-room drop, floor-tap add in rooms, same-room position keys) are closed in `deckplanYamlEdits.ts`, with the callers in `deckplanEditorActions.ts` unchanged apart from JSDoc. The two WARNINGs (W1, W2) and the four human items are the open items. The status is `human_needed`, so the phase must not be marked passed until those are recorded.

Recommended next step: complete human items 1 to 4 (or record decisions for 2 and 3). Then re-run verification only if the code changes. Leave the requirement checkboxes to the orchestrator.

---

_Verified: 2026-12-23T22:15:15Z_
_Verifier: Claude (gsd-verifier)_
