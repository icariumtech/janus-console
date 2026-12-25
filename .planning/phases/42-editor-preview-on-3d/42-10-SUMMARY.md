---
phase: 42-editor-preview-on-3d
plan: 10
subsystem: ui
tags: [deckplan-editor, ship3d, r3f, door-drag, monaco, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 02 doorWall (resolveDoorWall, clampAlongWall), plan 05 doorDragVerdict and planDoorMove, plan 08 EditorInteractionLayer drag machine and ghost hold, plan 09 tap sessions and the highlight store"
provides:
  - "EditorSurfaceOptions.doorWallOf and onDoorDrop"
  - "EditorInteractionLayer door drag: lock at press, wall read once, drop through doorDragVerdict, ghost bar and wall-run marker"
  - "DeckplanPreviewPane doorWallOf (last-good parse of the active deck) and onDoorDrop wrappers, onDoorMove prop (3D only)"
  - "FileEditorView.onDoorMove: planDoorMove over the live Monaco text through applyDeckplanEdit"
affects: [42-11]

requirements-completed: []

actuals:
  tokens: 17300
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "One drag session type for POI and door: the session carries a kind, an id and an optional DoorDrag (wall, width, bar height, current snapped position); the release, cancel, view-key and lock paths are shared"
    - "The ghost is one slot with two faces: the POI ring, or the door bar while a DoorDrag is held; the slide home and the hold work on the slot, so they were not duplicated"
    - "Wall read once at press through the option, held in the session, never searched for again"

key-files:
  created: []
  modified:
    - src/components/domain/ship3d/editor/editorOptions.ts
    - src/components/domain/ship3d/editor/EditorInteractionLayer.tsx
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - src/components/gm/views/FileEditorView.tsx
    - src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx

key-decisions:
  - "A door is draggable only when the press can read a wall (doorWallOf non-null) AND the option has an onDoorDrop; otherwise the press is a lock-free tap target as in plan 09"
  - "The door ghost slides home to the door's own projected position, not to the press point (the press can be up to 22 px off the bar inside the 44 px proxy)"
  - "The no-op test compares the drop verdict with the door's own position snapped the way a drop snaps it (a verdict at the door's anchor), with a 1e-6 tolerance, so an unsnapped authored 3.25 is not mistaken for a move"
  - "The wall-run marker is dashed red only for a refusal verdict (no ground under the pointer, no wall); a drop that snaps back onto the door's own position stays solid teal, so a drag does not open with a red outline"
  - "The marker and bar are drawn at the door bar's height (the anchor y), so the run passes through the bar the GM is dragging"
  - "doorWallOf resolves the deck with the pane's own resolveSelectedDeckId over the last-good parse and reads rooms and doors from deckToMapData, the same data the 2D map gets"
  - "onDoorDrop returns true only for an explicit true from onDoorMove; no handler or a void result is a refusal (a door write has no 2D-style void handler to stay compatible with)"

patterns-established:
  - "Door drag is 3D only: onDoorMove is never passed to MapPreview, asserted both on the stub and on the refused-lease 2D fallback"

coverage:
  - id: D1
    description: "A door with a wall takes the camera lock synchronously at press, reads doorWallOf exactly once and holds the wall for the drag; a door with no wall or no drop handler is a plain tap target; a move under 5 px starts nothing; a door beats a POI under it and a POI press away from a door still drags the POI"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#EditorInteractionLayer: door drag (plan 10, EDIT-08, D-05, D-06, D-07, A7, T-42-25) > the press and the lock (D-04, T-42-13)"
        status: pass
    human_judgment: false
  - id: D2
    description: "A drop calls onDoorDrop exactly once with finite numbers on the wall line at the 0.5 snap (vertical and horizontal walls, ends clamped to the door width); a drop at the current snapped position calls nothing"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#the drop (D-05, D-06, D-07)"
        status: pass
    human_judgment: false
  - id: D3
    description: "On decks rotated 90 and 270 degrees a drop two cells off the wall and 0.3 along it writes the wall's own wall-normal coordinate and the snapped along coordinate, deck coordinates, for a vertical and a horizontal wall (A7, T-42-25); a mutation check (root passed as null) fails these cases"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#the drop (D-05, D-06, D-07)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Escape, pointercancel, a second pointer, a change of camera mode, yaw, deck id or ship centre, unmount and a door that left the scene all end the drag with no callback and release the lock"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#every exit path releases the lock and calls nothing (T-42-13, A10)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The ghost sits at the snapped position (not at the pointer), is held at the written position until the re-parse lands then removed after two frames, slides home over 200 ms on a refusal, a no-op, a throwing handler or a failed parse"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#the ghost (D-12, D-13)"
        status: pass
    human_judgment: false
  - id: D6
    description: "The ghost bar wears doorIconSpec(status).colour at 0.6 opacity, lies along the projected wall axis (also on 90 and 270 degree decks) with length equal to the door width in projected pixels; the wall-run marker follows the wall end points, is solid #7ab8b8 at 0.8 opacity on a commit and dashed #8b5555 on a refusal, follows camera frames, and nothing is left showing after a drop, an Escape or a later POI drag"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx#the ghost bar and the wall-run marker (EDIT-08, D-05, D-06, UI-SPEC door ghost)"
        status: pass
    human_judgment: false
  - id: D7
    description: "The pane's doorWallOf returns the shared wall run and width (default 1) for the active deck from the last good parse, and null for an along door, an unknown door, a door off every wall or one naming a missing room; onDoorDrop forwards to onDoorMove and is true only for an explicit true; both keep one identity across re-parses; the 2D MapPreview and the 2D fallback get no onDoorMove"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#doorWallOf wrapper (plan 10, D-05, D-06, T-42-25)"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#onDoorDrop wrapper (plan 10, D-07)"
        status: pass
    human_judgment: false
  - id: D8
    description: "End to end in a real browser: drag a door along its wall and see the bar snap in half-cell steps with the wall run marked, drop and see only that door's position scalars change in Monaco, Ctrl+Z restores it. FileEditorView.onDoorMove (planDoorMove, the live Monaco text, applyDeckplanEdit) has no test file by design; WebGL, Monaco and a real pointer are absent from jsdom"
    requirement: EDIT-08
    verification: []
    human_judgment: true
    rationale: "The plan's browser check (build, hard refresh, drag a door, drop, Ctrl+Z) was not run by the executor; it is left for plan 11's end-of-phase device check, which should include a door drag with the mouse or trackpad and one on the secondary touch screen, and a look at how visible the 10 px bar and 3 px run are at the default zoom"

plan_head_before: 12092a7ae7d8974774baedaa7c2990daf4dd120a
plan_head_after: 03946be2d261870acdcb30f82e3a7791b426f840
commits: 4
duration: 7min
completed: 2026-12-21
---

# Phase 42 Plan 10: Door drag along its wall Summary

**A door in the editor's 3D preview can be pressed and dragged along its own wall with a status-coloured ghost bar and a marked wall run, and a drop rewrites only that door's `position` x and y in Monaco through `planDoorMove`; it works on rotated decks and the 2D map still has no door drag.**

## Performance

- **Duration:** 7 min (2026-12-21T04:48:54Z to 04:55:57Z)
- **Tasks:** 2 (1 tracer, 1 auto, both `tdd`), 4 commits (a RED and a GREEN each)
- **Files:** 6 modified, none created or deleted; no file under `docs/schemas/` changed (no YAML shape change; `buildDoorPositionEdit` already existed)

## Accomplishments

- `EditorSurfaceOptions` gains `doorWallOf(doorId)` and `onDoorDrop(doorId, position)`; the option object keeps its single identity.
- `EditorInteractionLayer`: a press on a door that has a wall takes the drag lock synchronously in the capture-phase handler (the camera never gets the press), reads `doorWallOf` exactly once, and holds `{wall, width, bar height, current snapped position}` in the session. Moves cast the pointer onto the slab plane with the ship root passed (A7) and show the ghost at the position `doorDragVerdict` snaps to on the held wall. Release calls `onDoorDrop` once with a position on the wall line, unless the drop snaps to the door's own current position (no callback, ghost slides home). The POI session, the cancel set (Escape, pointer cancel, second pointer, view key, unmount), the 5 px start and the ghost hold and slide home are the same code for both kinds. A door with no wall or no drop handler stays a lock-free tap target and a plain tap still picks it.
- Ghost bar and wall-run marker: a 10 px thick bar in `doorIconSpec(status).colour` at 0.6 opacity, as long as the door width in projected pixels and rotated along the projected wall axis; a 3 px polyline between the wall's two end points, solid `#7ab8b8` at 0.8 opacity for a commit verdict and dashed `#8b5555` for a refusal. Both are written imperatively on every pointer move and on every camera frame while the drag is active; the held bar is re-projected on every frame of the hold. The stock door rendering is untouched and no new hex literal was added.
- `DeckplanPreviewPane`: stable `doorWallOf` (last good parse of the active deck, `resolveDoorWall(door, deck.rooms)`, width `door.width ?? 1`, null for `along`, unknown or unresolvable doors) and `onDoorDrop` (forwards to the new `onDoorMove` prop). `onDoorMove` is never passed to the 2D `MapPreview`.
- `FileEditorView.onDoorMove`: `planDoorMove` over the live Monaco text, applied through `applyDeckplanEdit`, true when edits were applied and false otherwise.

## TDD record

- **Task 1 (tracer) RED `610e658`:** layer press/lock, drop (vertical and horizontal walls, clamped wide door, no-op, 0, 90 and 270 degree decks), ghost hold and slide home, every exit path; pane `doorWallOf` and `onDoorDrop` wrappers and the 2D exclusion; signature-only `doorWallOf` and `onDoorDrop` option types and the `onDoorMove` pane prop; 26 layer failures plus 11 pane failures. Classifier `RED_EVIDENCE_OK` (`target_test_failed`) for `drops onto the wall line at the 0.5 snap, calling onDoorDrop exactly once with finite numbers, and unlocks` (`expected "spy" to be called 1 times, but got 0 times`). semanticAssessment: the target executed, was not skipped, and failed on the planned assertion because the layer treated a door press as a lock-free tap and never started a drag. The refusal, no-op, throwing-handler and 2D-exclusion cases pass before and after (a missing feature cannot call a callback or pass a prop). **GREEN `a5e79ab`.** Tracer gate (auto mode): re-ran the task verify (`pnpm run typecheck` and the `editor`, `deckplan` and `encounter/doors` suites, 571 tests) and then expanded.
- **Task 2 RED `38e429c`:** bar colour and opacity, length and angle (0, 90, 270), marker end points, solid and dashed (the refusal is produced by pulling the camera far plane in front of the slab plane mid-drag), camera frame following, removal after a drop and Escape, no POI ring and bar overlap; the Task 1 ghost cases were retargeted at the new bar element; 16 failures. Classifier `RED_EVIDENCE_OK` for `the wall-run marker follows the wall end points, solid teal at 0.8 opacity on a commit verdict` (no `[data-editor-wall-marker]` element, so the marker was never visible). semanticAssessment: executed, failed on the planned assertion. **GREEN `03946be`.**
- **REFACTOR:** none needed.
- Mutation checks on GREEN: passing the 2D `MapPreview` an `onDoorMove` fails 2 pane tests (the stub and the refused-lease fallback); passing a null ship root to the ground cast fails the 90 and 270 degree door cases (and the existing POI and floor-tap ones); removing the per-frame bar re-projection from the hold tick fails the added hold-follows-camera test (that test was added in the GREEN commit after a first mutation showed the gap).

## Task Commits

1. Task 1 RED `610e658`, GREEN `a5e79ab` (door drag, option wrappers, `onDoorMove`)
2. Task 2 RED `38e429c`, GREEN `03946be` (ghost bar, wall-run marker)

## Decisions Made

See `key-decisions` above. Two worth a second look in review: the marker stays solid when a drag passes over the door's own place (the plan calls a no-op a refused drop but a drag that opens with a red dashed outline reads as an error), and the ghost slides home to the door rather than to the press point.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] A door with a wall but no drop handler is not draggable**
- **Found during:** Task 1 GREEN
- **Issue:** the plan locks the camera for any door whose `doorWallOf` is non-null; with no `onDoorDrop` the lock would hide the camera pan for a drag that can never write.
- **Fix:** the press requires both `doorWallOf` and `onDoorDrop`; otherwise it is the plan 09 tap target. A test covers it.
- **Files modified:** `src/components/domain/ship3d/editor/EditorInteractionLayer.tsx`, its test
- **Commit:** `a5e79ab`

**2. [Rule 1 - Test adjustment] Three plan 09 tests named a door press as never locking**
- **Found during:** Task 1 RED
- **Issue:** a door press with a wall now locks by plan, so the names `a press on a door takes no lock`, `a tap on a door ... takes no lock and starts no drag` and `a door press that moves 5 px or more ... is ignored in this plan` were no longer true in general. Their assertions still hold for a door with no draggable wall (the harness default has no `doorWallOf`).
- **Fix:** renamed to say "with no draggable wall"; no assertion changed.
- **Files modified:** `src/components/domain/ship3d/editor/__tests__/EditorInteractionLayer.test.tsx`
- **Commit:** `610e658`

**Total deviations:** 2 auto-fixed (1 missing critical, 1 test rename). **Impact:** none on scope or contracts. No file outside the plan's `files_modified` was touched.

Notes on interpretation (not deviations):
- `workflow.tdd_mode` requires a RED commit first, so each task is a `test` commit then a `feat` commit with signature-only types in the first RED (the two option members and the pane prop).
- The Task 1 ghost cases ran against the POI ring first and were retargeted at the door bar in Task 2's RED (the plan splits the bar into task 2); the bar also reuses the hold and slide code, as the plan asks, with one added bit of state (which face the ghost wears).
- The Task 2 GREEN commit also carries one extra test (the held bar follows the camera), added after a mutation check found the hold's per-frame bar refresh unasserted.

## Issues Encountered

- The browser check in the plan's `<verification>` (build, hard refresh, drag a door, drop, Ctrl+Z) was not run: WebGL, Monaco and a real pointer are not available to the executor. Coverage item D8 is `human_judgment: true`; it belongs to plan 11's end-of-phase device check. That check should include a touch drag on the secondary touch screen (the layer uses pointer events, so touch takes the same route), and should judge whether the 10 px bar and the 3 px wall run are clear enough at the default zoom, since door icons were reported as hard to see there.
- The door press now takes the camera lock inside the 44 px proxy around every draggable door, so a camera pan that starts exactly on a door will not pan. That is the plan's design (the lock is taken at press time); worth a look in the device check.

## Authentication Gates

None.

## Known Stubs

None. The signature-only option types and pane prop of Task 1's RED commit are filled in its GREEN commit.

## Threat Flags

None. No new endpoint, auth path, file access or schema change. Both register entries are mitigated and tested: T-42-25 (the wall is resolved once at press and the verdict projects onto that run only; rotated-deck cases drop two cells off the wall and assert the wall-normal coordinate is unchanged; `buildDoorPositionEdit` refuses `along` doors, and `doorWallOf` returns null for them) and T-42-17 (`planDoorMove` over the live buffer returns null for an unknown or duplicate id, an `along` door or an unchanged position; the id is only compared, never emitted).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plan 11 (end-of-phase check) has the door drag and the POI drag, pick, highlight and floor add to try in a real browser; coverage items D7 of plan 09 and D8 here are waiting for it.
- EDIT-07 and EDIT-08 are not marked complete: plan 11 still declares them.

## Self-Check: PASSED

- Files: all 6 modified files exist; no file was created or deleted. `grep -c onDoorMove FileEditorView.tsx` is 2 and `grep -c onDoorDrop EditorInteractionLayer.tsx` is 4.
- Commits `610e658`, `a5e79ab`, `38e429c`, `03946be` are ancestors of HEAD; `git rev-list --count` from the recorded base gives 4.
- Verification: `pnpm run typecheck` passes; `pnpm vitest run src/components/domain/ship3d src/components/gm src/components/domain/encounter/doors` passes (129 files, 2273 tests); the editor layer file adds no new hex literal; no file under `editor/` imports `ui/selectionStore`.

---
*Phase: 42-editor-preview-on-3d*
*Completed: 2026-12-21*
