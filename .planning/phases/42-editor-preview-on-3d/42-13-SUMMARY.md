---
phase: 42-editor-preview-on-3d
plan: 13
subsystem: ui
tags: [deckplan-editor, yaml-edits, gap-closure, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: buildDoorPositionEdit scalar-patch model (plan 02), planPoiMove (plan 05)
provides:
  - "_positionScalarPatches and _patchToTextEdit, one scalar-patch helper shared by the POI and door position builders"
  - "buildPositionEdit returning TextEdit[] that patches only x and y"
affects: [42-14, 42-15, 42-16]

requirements-completed: [EDIT-07, EDIT-08]

actuals:
  tokens: 14000
  tasks: 2
  commits: 3
plan_head_before: 71d43825d6adc8f38a504523dca2edf88e631f7c
plan_head_after: 0e8bce3b3381888b21a5b2ba6cbcc0d4884c3ea7
commits: 3

key-files:
  created:
    - src/components/gm/views/deckplan/__tests__/deckplanPositionEdit.test.ts
  modified:
    - src/components/gm/views/deckplan/deckplanYamlEdits.ts
    - src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts
    - src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts

key-decisions:
  - "buildPositionEdit returns TextEdit[] (one edit per changed scalar, last-in-file first, [] for refuse or no-op) because a single edit cannot patch two scalars without overwriting the keys between them (A-13-1)"
  - "A same-room drop at the POI's own cell writes no edit, so planPoiMove returns null and the 3D ghost slides home (A-13-2, D-12)"
  - "A position that is not a map, or has a missing or non-numeric x or y, is refused instead of completed; block positions stay block (A-13-3)"

duration: 20min
completed: 2026-12-23
---

# Phase 42 Plan 13: Same-room POI drag patches only x and y Summary

**A same-room POI drag now replaces only the `x` and `y` number ranges of `position`, so an extra `z` key, flow or block layout and every comment survive, through one scalar-patch helper the door builder shares.**

## What was done

- **Task 1 (tracer, TDD)**: RED test commit `d31dfdb` (flow and block `z`-key preservation with exactly one or two changed lines, own-cell drop is null, `buildPositionEdit` array contract). GREEN `3e8f03d`: added `_positionScalarPatches`, `_patchToTextEdit` (plus a small `_patchesToEdits` sorter), moved `MAX_COORD` and `_formatCoord` up to the shared helpers, rewrote `buildPositionEdit` to return `TextEdit[]`, and made `buildPoiRoomMoveEdit` return that array from its same-room, no-room and fallback branches. The cross-room delete-and-add code is untouched.
- **Task 2**: `buildDoorPositionEdit` now calls `_positionScalarPatches` (done in the same commit as Task 1 since the helper was extracted from its loop). Commit `0e8bce3` adds `deckplanPositionEdit.test.ts` (14 tests): refusals for NaN, both infinities, magnitude above 1000000, quoted-string x, missing y, scalar and sequence positions, a POI with no position, unknown deck and POI, unparseable buffer, own-cell drop; layout goldens for key order, block with an extra key and comments, room list versus deck list, rounding and negative zero, edit ordering without overlap, and an id in another deck.
- `deckplanDoorEdit.test.ts` (17 tests) is unchanged and passes. No `docs/schemas` change (no YAML shape change).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Three `buildPoiRoomMoveEdit` tests encoded the old whole-map single edit**
- **Found during:** Task 1 GREEN
- **Issue:** `deckplanYamlEdits.test.ts` cases in the `buildPoiRoomMoveEdit` describe asserted `toHaveLength(1)` for same-room, no-room and hole drops, the whole-map replacement the plan removes.
- **Fix:** Asserted equality with `buildPositionEdit(...)` and the scalar-edit count (two edits for a change in both coordinates); the byte-identity and `# existing poi` assertions are kept.
- **Files modified:** `src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts`
- **Commit:** 3e8f03d

**2. [Process] Task 2 RED could not fail**
- The door refactor and the refusal behaviour were produced by Task 1's helper extraction, so the Task 2 tests passed on first run. They were still written test-first against the stated refusal set and serve as the regression guard.

Otherwise the plan was executed as written.

## Verification

- `pnpm vitest run src/components/gm/views/deckplan`: 14 files, 247 tests pass.
- `pnpm run typecheck`: clean.
- `grep -c "_positionScalarPatches("` in `deckplanYamlEdits.ts` is 3 (definition, `buildPositionEdit`, `buildDoorPositionEdit`); no `stringify` import.

## Known Stubs

None.

## Threat Flags

None. T-42-27, T-42-28 and T-42-29 are mitigated as planned (`_formatCoord` refusals, scalar-only patches, ids never emitted).

## Self-Check: PASSED

- FOUND: src/components/gm/views/deckplan/__tests__/deckplanPositionEdit.test.ts
- FOUND commits d31dfdb, 3e8f03d, 0e8bce3 (ancestors of HEAD)
