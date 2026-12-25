---
phase: 42-editor-preview-on-3d
plan: 05
subsystem: ui
tags: [deckplan-editor, ship3d, drag-verdicts, yaml-edits, rotation-goldens, vitest, tdd]

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 02 roomMembership (roomAtGrid, membershipPoint), doorWall (clampAlongWall) and buildDoorPositionEdit"
  - phase: 40-3d-tokens
    provides: "tokenDrop cellFromGround and Cell, the tokenDrag string id slot, the dragLock listener-store pattern"
provides:
  - "editorDrag.ts: poiDropVerdict, doorDragVerdict, editorDragKey and parseEditorDragKey, slideHomeProgress, createGhostHold, SLIDE_HOME_MS, HOLD_SAFETY_MS (no three import)"
  - "deckplanEditorActions.ts: planPoiMove, planPoiAdd, planDoorMove, pure plans from a cell or position to TextEdits"
  - "editorSignals.ts: createEditorParseSignal, a stable imperative parse-revision signal"
  - "rotation goldens at 0, 90 and 270 degrees for the POI and door paths, with null-root negative controls"
affects: [42-08, 42-09, 42-10]

actuals:
  tokens: 10737
  tasks: 3
  commits: 7

tech-stack:
  added: []
  patterns:
    - "Verdict functions take the ground point already in deck space (groundPointAt with the rotated root) and never unrotate themselves"
    - "The door wall is an input of the verdict, never searched for, so a door cannot change wall structurally"
    - "Ghost hold is a pure machine with injected times; the release comes from the parse signal, the 1000 ms timer is only a backstop"
    - "Imperative listener store (publish, subscribe, stable snapshot) so a parse never re-renders the canvas"

key-files:
  created:
    - src/components/domain/ship3d/editor/editorDrag.ts
    - src/components/domain/ship3d/editor/editorSignals.ts
    - src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts
    - src/components/domain/ship3d/editor/__tests__/editorSignals.test.ts
    - src/components/gm/views/deckplan/deckplanEditorActions.ts
    - src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts
    - src/components/gm/views/deckplan/__tests__/applyTextEdits.ts
  modified: []

key-decisions:
  - "A7 confirmed from code and pinned by goldens: no explicit unrotation anywhere; groundPointAt(..., root) already returns deck space, and the 90 and 270 degree goldens fail if a caller passes a null root"
  - "D03-route: planPoiMove calls buildPoiRoomMoveEdit for every drop; the same-room and no-room result deep-equals [buildPositionEdit(...)], pinned by test"
  - "B8: a POI with no position key gives no plan, checked before the builder so a cross-room drop cannot rescue it"
  - "Every plan and verdict refuses a non-finite cell or position (Rule 2): buildPositionEdit and buildAddPoiEdit do not check finiteness themselves"
  - "Ghost hold onSignal ignores its time argument; only a signal newer than the drop decides, the timer is onTick alone"

requirements-completed: [EDIT-07, EDIT-08]

coverage:
  - id: D1
    description: "A pointer ground point becomes a POI drop verdict by the builders' own membership rule (cell centre on a room floor), refused with a reason otherwise, and a POI drop becomes the TextEdits of buildPoiRoomMoveEdit (position-only for same-room and no-room, delete-and-add across rooms) or null for an unknown POI, a POI with no position key and an unparseable buffer; a floor add becomes buildAddPoiEdit's edit"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts#poiDropVerdict"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts#planPoiMove"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts#planPoiAdd: D-02"
        status: pass
    human_judgment: false
  - id: D2
    description: "A door drag verdict knows only the wall the door started on: any pointer yields a snapped (0.5), clamped, on-wall position or a refusal, and planDoorMove turns it into buildDoorPositionEdit edits that keep the angle"
    requirement: EDIT-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts#doorDragVerdict"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts#planDoorMove: D-07"
        status: pass
    human_judgment: false
  - id: D3
    description: "On a deck rotated 90 or 270 degrees a drop driven through groundPointAt with the rotated ship root writes the cell under the pointer in deck coordinates, for both the POI and the door path, with a null-root negative control"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts#rotation goldens: a POI drop on a rotated deck writes the cell under the pointer in deck coordinates (A7, T-42-19)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts#rotation goldens: a door drag on a rotated deck writes deck-space numbers (A7, T-42-19, T-42-24)"
        status: pass
    human_judgment: false
  - id: D4
    description: "The ghost hold machine releases on a successful parse, slides home on a failed one and releases on a 1000 ms safety timeout; slide-home is a 200 ms ease-out, instant under reduced motion; the parse signal is a stable imperative store"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts#createGhostHold (D-12, D-13)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts#slideHomeProgress (UI-SPEC motion: 200 ms ease-out)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/editor/__tests__/editorSignals.test.ts"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-18
status: complete
plan_head_before: 52c2b8b474ca1830c020611006753121d418dfb7
plan_head_after: 87c65976f26d0a7b089b7afe49a10adb400265a2
commits: 7
---

# Phase 42 Plan 05: Drag verdicts, edit plans, ghost hold and parse signal Summary

**Pure drop verdicts for POIs and doors, the plans that turn a cell into the exact TextEdits Monaco applies, a timer-free ghost hold machine and a stable imperative parse signal, all proven without WebGL or Monaco, including goldens at 90 and 270 degree deck rotation for both the POI and door paths.**

## Performance

- **Duration:** about 6 min (2026-12-18T18:17Z to 18:23Z)
- **Tasks:** 3 (1 tracer, 2 auto), 7 commits (a RED and a GREEN each, plus one test fix)
- **Files:** 7 created, none modified; no file under `docs/schemas/` changed (no YAML shape change)

## Accomplishments

- `poiDropVerdict`: cell is `cellFromGround` (floor), room test is `roomAtGrid` at `membershipPoint(cell)`, the rule the YAML builders use, so the room a drag shows is the room the edit writes (UI-4). A drop outside every room is refused `no-room` and carries its cell; null or non-finite ground is `no-ground`.
- `planPoiMove` / `planPoiAdd` / `planDoorMove` in `deckplanEditorActions.ts`: thin pure plans over the Plan 02 builders. `FileEditorView` has no tests, so the decisions now live here for plan 08 to apply. D-03 is pinned by test: a same-room or no-room `planPoiMove` deep-equals `[buildPositionEdit(...)]`; a cross-room one is the two-edit delete-and-add pair.
- `doorDragVerdict`: takes the wall as an input and projects, snaps (0.5) and clamps with `clampAlongWall`, so any pointer yields an on-wall position (a 70-point sweep asserts it never leaves the wall) or a refusal (T-42-24).
- Rotation goldens (A7, T-42-19): an orthographic top-down camera, a ship root with `rotation.y = shipRootRotationY(deg)`, an asymmetric room and a non-zero centre; the pointer is projected through the rotated root and resolved with `groundPointAt`. POI same-room at 0, 90 and 270, POI cross-room at 90 and 270, door off-wall and end stops at 90 and 270, each asserting the verdict and the written YAML. Null-root negative controls prove the tests fail if a caller drops the root.
- `createGhostHold`, `slideHomeProgress`, `SLIDE_HOME_MS` (200), `HOLD_SAFETY_MS` (1000): all times injected, no timers in tests. `createEditorParseSignal`: `get/publish/subscribe`, stable snapshot between publishes, a throwing listener does not stop the others, unsubscribe during a publish does not skip a neighbour.

## TDD record

- **Task 1 (tracer) RED `3992299`:** `editorDrag.test.ts` and `deckplanEditorActions.test.ts` plus signature-only stubs (`poiDropVerdict` returning `no-ground`, `planPoi*` returning null, `editorDragKey` returning an empty string). Full run: 20 failed, 7 passed by stub construction. Full-run TAP was `INVALID_RED / invalid_record` because vitest's TAP output for multi-line object diffs is rejected by the TAP adapter (the same reporter limitation as plans 01 and 02), so the machine verdict used a scalar target with `-t`. Classifier: `RED_EVIDENCE_OK` (`target_test_failed`) for `editorDragKey > joins kind and id with a colon and the parser returns the pair` (expected `poi:beacon`, actual empty string). semanticAssessment: the target executed, was not skipped, and failed on the planned assertion for the intended reason (stub returned an empty key); the other failures are the planned verdict, plan and rotation-golden assertions against stubs. **GREEN `875a1f8`.** Tracer gate (auto mode): re-ran the task verify (two vitest files plus the zero-`three`-import grep), passed, then expanded.
- **Task 2 RED `141d069`:** door verdict, door goldens and `planDoorMove` cases with signature-only stubs; 10 failed. Classifier: `RED_EVIDENCE_OK` for `planDoorMove: D-07 > writes only the changed scalar and keeps the angle, every other line byte-identical` (`expected null not to be null`). semanticAssessment: executed, failed on the planned assertion because the stub returns no plan. **GREEN `0aa413d`**, then `56e406f` (test-only typing fix, below).
- **Task 3 RED `530eca5`:** hold, easing and signal cases with signature-only stubs; 16 failed. Classifier: `RED_EVIDENCE_OK` for `slideHomeProgress > starts at 0, ends at exactly 1 at and after 200 ms` (`expected +0 to be 1`). semanticAssessment: executed, failed on the planned assertion because the stub returns 0. **GREEN `87c6597`.**
- **REFACTOR:** none needed.

## Task Commits

1. Task 1 RED `3992299`, GREEN `875a1f8` (POI verdict, drag key, POI move and add plans)
2. Task 2 RED `141d069`, GREEN `0aa413d`, test fix `56e406f` (door verdict and door plan)
3. Task 3 RED `530eca5`, GREEN `87c6597` (ghost hold, easing, parse signal)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Non-finite cell or position refused in every plan**
- **Found during:** Task 1 GREEN
- **Issue:** `buildPositionEdit` and `buildAddPoiEdit` format `${newX}` without a finiteness check, so a NaN cell would be written into the buffer as `{x: NaN, ...}` (T-42-12 asks for a refusal).
- **Fix:** `planPoiMove`, `planPoiAdd` and `planDoorMove` return null for a non-finite cell before calling a builder; tests cover NaN and Infinity.
- **Files modified:** `src/components/gm/views/deckplan/deckplanEditorActions.ts`
- **Commit:** `875a1f8`, `0aa413d`

**2. [Rule 1 - Bug] Door fixture in the RED tests did not typecheck**
- **Found during:** Task 2 GREEN (`pnpm run typecheck`, run after the commit because of a pipe that hid the exit status)
- **Issue:** the `DOOR` fixture lacked `position.angle` and a tuple `rooms` type for `resolveDoorWall`'s `Pick<AuthoredDoor, ...>`.
- **Fix:** typed the fixture as `Pick<AuthoredDoor, 'rooms' | 'position' | 'width'>` with `angle: 90`.
- **Files modified:** `src/components/domain/ship3d/editor/__tests__/editorDrag.test.ts`
- **Commit:** `56e406f`

**3. [Rule 3 - Blocking] Shared test helper added outside the plan's file list**
- **Issue:** both new test files need to apply TextEdits to text (existing tests each inline a copy).
- **Fix:** added `src/components/gm/views/deckplan/__tests__/applyTextEdits.ts` (not a test file, not matched by vitest's include) so the two new files share one copy.
- **Commit:** `3992299`

**Total deviations:** 3 auto-fixed (1 missing critical, 1 bug, 1 blocking). **Impact:** none on scope.

Notes on interpretation (not deviations): `workflow.tdd_mode` requires a RED commit first, so each task is a `test` commit then a `feat` commit with a signature-only stub. `doorDragVerdict` also returns `no-ground` if `ground + centre` overflows to non-finite.

## Observations for later plans

- The existing cross-room builder (`_buildAddPoiToRoomNodeEdit`, Plan 02 era) re-emits a moved POI with its display text under `label` (not `name`) and the delete drops the POI's own line including a trailing comment. Both keys are valid in the schema; plan 08 should not assume the key survives a cross-room drop. Same-room drops keep the line byte-identical except the position.
- `planPoiMove` refuses a POI with no `position` key (B8). Plan 08's pick layer should let the ghost slide home for that case, as the assumption table says.
- `editorDrag.ts` has no `three` import itself; it reaches `three` transitively through `tokenDrop` (which imports `roomPick`), as the plan prescribed.

## Authentication Gates

None.

## Known Stubs

None. (The signature-only stubs of each RED commit are replaced in the matching GREEN commit.)

## Threat Flags

None. No new endpoints, auth paths, file access or schema changes; the three register entries (T-42-12, T-42-19, T-42-24) are mitigated and tested.

## Self-Check: PASSED

- Files: `editorDrag.ts`, `editorSignals.ts`, `deckplanEditorActions.ts` and the three test files plus `applyTextEdits.ts` exist.
- Commits `3992299`, `875a1f8`, `141d069`, `0aa413d`, `56e406f`, `530eca5`, `87c6597` are ancestors of HEAD.
- Verification: `pnpm vitest run src/components/domain/ship3d/editor src/components/gm/views/deckplan src/components/domain/encounter/doors` passes (20 files, 379 tests); `pnpm run typecheck` passes; `grep -c "from 'three'" editorDrag.ts` is 0; no file under `docs/schemas/` changed.
