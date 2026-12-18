---
phase: 42-editor-preview-on-3d
plan: 02
subsystem: ui
tags: [deckplan-editor, yaml-edits, geometry, ship3d, vitest, tdd]

requires:
  - phase: 41-3d-gm-surfaces
    provides: roomPick roomAtGrid and the tokenDrop cell-centre convention
  - phase: 37-door-contract
    provides: fixed-position doors, door ids, the `along` refusal (D-03, D-08)
provides:
  - roomMembership.ts, the three-free footprint membership rule (roomAtGrid, footprintOf, holdsPoint, membershipPoint)
  - footprint-aware _findRoomForPoint, so POI add and move work on rect, circle and polygon rooms (minus holes)
  - buildDoorPositionEdit, a surgical, refusing writer for one door's position x and y
  - doorWall.ts, resolveDoorWall and clampAlongWall (wall run, 0.5 step, width clamp)
affects: [42-05, 42-08, 42-10]

actuals:
  tokens: 15979
  tasks: 3
  commits: 6

tech-stack:
  added: []
  patterns:
    - "One membership function serves the YAML builders and the 3D drop verdict; roomPick re-exports it so Phase 39 to 41 imports are unchanged"
    - "Surgical scalar-range patching (replace only the x and y value ranges), never re-serialising the position map"
    - "Wall resolved once at press time and kept for the whole drag, so a door cannot change wall structurally"

key-files:
  created:
    - src/components/domain/encounter/geometry/roomMembership.ts
    - src/components/domain/encounter/geometry/__tests__/roomMembership.test.ts
    - src/components/domain/encounter/doors/doorWall.ts
    - src/components/domain/encounter/doors/__tests__/doorWall.test.ts
    - src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts
  modified:
    - src/components/domain/ship3d/ui/roomPick.ts
    - src/components/gm/views/deckplan/deckplanYamlEdits.ts
    - src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts
    - src/components/domain/encounter/doors/doorNormalizer.ts

key-decisions:
  - "A2: the membership point of a cell is its centre (x + 0.5, y + 0.5) for both the builders and the 3D verdict; POI positions written to YAML stay the integer cell (A12)"
  - "UI-3: DOOR_STEP_CELLS is 0.5; the end clamp wins over the snap, so an odd width can end on a quarter value"
  - "Door slide axis is the wall run's own direction, never derived from `angle`; angle is never edited"
  - "buildDoorPositionEdit drops an edit when the parsed old number equals the new rounded number, so authored text such as `26.0` is left alone"

requirements-completed: [EDIT-07, EDIT-08]

coverage:
  - id: D1
    description: "A POI added or dropped on a cell whose centre is inside a rect, circle or polygon room (outside every hole) goes into that room's poi list, by one three-free membership rule shared with the 3D drop verdict"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/roomMembership.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts#buildAddPoiEdit: room membership by footprint (D-02)"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts#buildPoiRoomMoveEdit: room membership by footprint (D-03)"
        status: pass
    human_judgment: false
  - id: D2
    description: "buildDoorPositionEdit changes only the x and y scalars of one door's position and refuses (returns no edit) for an along door, unknown or duplicate id, bad position, unparseable buffer and non-finite or absurd numbers"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "The door wall helper keeps a dragged door on the wall run it started on, steps by 0.5 cell, keeps the whole door width on the run and never changes the wall-normal coordinate"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/doors/__tests__/doorWall.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/doors/__tests__/doorNormalizer.test.ts"
        status: pass
    human_judgment: false

duration: 7min
completed: 2026-12-18
status: complete
plan_head_before: 3bfd630337b61f214fd29824dc5d34c7822b2ed3
plan_head_after: b667f98b83c4b2cd7caa42ab5789a228ee2e7889
commits: 6
---

# Phase 42 Plan 02: Pure builders and door-wall geometry Summary

**One three-free footprint membership rule now decides room ownership for POI add and move (rect, circle, polygon, holes), `buildDoorPositionEdit` patches only a door's x and y scalars and refuses everything doubtful, and `doorWall.ts` resolves a door's wall run and clamps a drag along it in 0.5 cell steps, all pinned by goldens.**

## Performance

- **Duration:** about 7 min (start 2026-12-18T18:00Z)
- **Tasks:** 3 (1 tracer, 2 auto), 6 commits (a RED and a GREEN each)
- **Files:** 5 created, 4 modified

## Accomplishments

- B1 closed: `_findRoomForPoint` no longer tests only polygons. It calls `roomAtGrid` at the cell centre, so 79 of 196 shipped rooms (rects) and circle rooms now receive POIs on add and move. A drop in a hole falls to the deck list, as in the 3D verdict.
- B6 closed: `roomMembership.ts` is the single rule (and the single `+0.5`, assumption A2). `roomPick.ts` re-exports `roomAtGrid`, so `ScenePicker`, `tokenDrop` and `roomPick.test.ts` are unchanged and green.
- B2 closed: `buildDoorPositionEdit(yamlText, deckId, doorId, x, y)` replaces exactly the x and y scalar source ranges (flow or block style, either key order), keeps angle, width, status, rooms and every comment byte-identical, and returns `[]` on every refusal in the behavior list.
- `doorWall.ts`: `resolveDoorWall` (shared run, merged exterior side, polygon edges, diagonal edges) and `clampAlongWall` (project, snap to `DOOR_STEP_CELLS`, clamp to `[width/2, length - width/2]`, 4 decimals). `doorNormalizer.ts` only gained `export` keywords.
- No file under `docs/schemas/` changed (no YAML shape change).

## TDD record

- **Task 1 (tracer) RED `24e4103`:** `roomMembership.test.ts` plus add and move describe blocks in `deckplanYamlEdits.test.ts`, with a signature-only `roomMembership.ts` stub so targets fail on assertions rather than import. 19 of 45 tests failed. Classifier: `RED_EVIDENCE_OK` (`target_test_failed`) for `membershipPoint (assumption A2) > is the cell centre: x + 0.5, y + 0.5` (expected 0.5, actual 0), run with `--reporter=tap-flat`. semanticAssessment: the target executed, was not skipped, and failed on the planned assertion (stub offset 0 versus planned 0.5); the other failures are the planned membership assertions (null from the stub, rect and circle rooms falling to the deck list under the old polygon-only test). **GREEN `df4c31b`:** the module, the `roomPick` re-export and the footprint-aware `_findRoomForPoint`. Tracer gate (auto mode): re-ran the task verify (three vitest files plus the zero-`three`-import grep), passed, then expanded.
- **Task 2 RED `94976e0`:** `deckplanDoorEdit.test.ts` (17 tests) plus a signature-only `buildDoorPositionEdit` stub returning `[]`; 9 failed, the 8 refusal tests passed already by construction of the stub. Classifier: `RED_EVIDENCE_OK` for `number formatting > rounds to 4 decimals before writing and drops an edit equal to the old value` (expected length 1, actual 0). A first target with a multi-line array diff (`writes negative zero as 0`) gave `INVALID_RED / invalid_record` because vitest's TAP output for a multi-line diff is rejected by the TAP adapter (same reporter limitation as plan 01); a scalar-valued target was used for the machine verdict. semanticAssessment: executed, not skipped, failed on the planned assertion for the intended reason (stub returned no edits). **GREEN `7bb1fa1`.**
- **Task 3 RED `afae7a4`:** `doorWall.test.ts` (21 tests) plus a signature-only `doorWall.ts` stub; 15 failed, 6 passed by construction (constant, null-returning cases). Classifier: `RED_EVIDENCE_OK` for `resolveDoorWall: null cases > is null when the door is wider than its run` (second assertion, `expected null not to be null`). semanticAssessment: executed and failed on the planned positive assertion (a door that fits must get a wall) because the stub returns null. **GREEN `b667f98`:** the real helper plus the `doorNormalizer.ts` exports.
- **REFACTOR:** none needed.

## Task Commits

1. Task 1 RED `24e4103`, GREEN `df4c31b` (membership rule, re-export, footprint-aware room lookup, comment-safe inserts)
2. Task 2 RED `94976e0`, GREEN `7bb1fa1` (`buildDoorPositionEdit`)
3. Task 3 RED `afae7a4`, GREEN `b667f98` (`doorWall.ts`, `doorNormalizer.ts` exports)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Poi inserts pulled a trailing comment onto the inserted line**
- **Found during:** Task 1 GREEN (the new byte-identity goldens failed)
- **Issue:** `buildAddPoiEdit` (deck-level poi-exists and poi-absent branches) and `_buildAddPoiToRoomNodeEdit` (poi-exists and poi-absent) inserted at the end of the last value, before any trailing `# comment`. The comment then ended up after the new item, so a surgical add or cross-room move altered a line it should not touch (T-42-07).
- **Fix:** a private `_endOfLinePos` helper puts the insertion at the end of the line (CRLF aware), after the comment. The poi-empty branch already inserted at the line break and is unchanged.
- **Files modified:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts`
- **Verification:** the new add and cross-room move goldens assert every other line byte-identical; the 28 pre-existing builder tests pass unchanged.
- **Commit:** `df4c31b`

**2. [Rule 1 - Bug] Diagonal merged run carried float noise**
- **Found during:** Task 3 GREEN
- **Issue:** `mergeCollinearAdjacent` returns endpoints like `8.9e-16` for a diagonal edge, so the resolved wall start was not exactly (0, 0).
- **Fix:** `doorWall.ts` cleans the run endpoints to 1e-9 (negative zero normalised) before computing direction and length. `doorNormalizer.ts` logic is untouched.
- **Commit:** `b667f98`

**Total deviations:** 2 auto-fixed (2 bugs). **Impact:** none on scope; the first makes the "other lines byte-identical" contract true for commented files.

Notes on interpretation (not deviations): `workflow.tdd_mode` requires a RED commit first, so each task is a `test` commit then a `feat` commit; each RED commit carries a signature-only stub that GREEN replaces. Room lookup now ranks overlapping rooms by smallest floor area (the shared 3D rule) where the old polygon-only lookup took the first match; this is the intended single rule.

## Authentication Gates

None.

## Known Stubs

None. The RED-phase stubs were replaced in the GREEN commits.

## Threat Flags

None. No new network, auth, file-access or schema surface. T-42-05 (ids matched against the parse, a test uses an id with YAML control characters and asserts only digits are emitted), T-42-06 (finite and magnitude guard, exponent refusal), T-42-07 (scalar-range patching plus byte-identity goldens), T-42-08 (malformed rooms skipped, never throws) and T-42-16 (wall-normal coordinate fixed, tested with a pointer 3 cells off the wall, past both ends and nearer another wall) are covered by tests.

## Issues Encountered

- `.venv/bin/ruff` and `jq` are not present; no Python was changed here, and the `jq` guard after `roadmap update-plan-progress` was verified by reading ROADMAP.md directly.
- vitest's TAP output for a multi-line array diff is rejected by the RED classifier; scalar-valued targets were used for the machine verdicts.

## Next Phase Readiness

Plans 05, 08 and 10 can wire verified functions: the drop verdict and builders share `roomAtGrid` at `membershipPoint`, door drags resolve their wall once with `resolveDoorWall` and write through `buildDoorPositionEdit`. Plan 02 has no dependency on the touch-picking gate (plan 06).

## Self-Check: PASSED

Files verified present, commits `24e4103`, `df4c31b`, `94976e0`, `7bb1fa1`, `afae7a4`, `b667f98` verified ancestors of HEAD; the plan verification (vitest over geometry, deckplan, ship3d/ui and doors: 38 files, 1006 tests) and `pnpm run typecheck` pass.
