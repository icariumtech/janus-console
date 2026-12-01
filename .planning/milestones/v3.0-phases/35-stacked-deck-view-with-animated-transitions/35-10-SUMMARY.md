---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 10
subsystem: ui
tags: [react, encounter-map, stacked-decks, tdd, gap-closure, drag-cancel]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "buildGmDeckStack (35-06), deck-aware buildViewKey and shouldCancelDrag wiring (35-05, 35-07), exiting-layer path with dropCollidingRooms (35-09)"
provides:
  - "dropCollidingRooms returns a deck whose rooms is not an array unchanged (closes review WR-04, verification truth 18)"
  - "Test 4c: exiting GM ghost with null rooms and a non-empty colliding set survives an iso slide, GM and player mount, plus a control"
  - "EncounterMapRenderer.dragCancel.test.tsx: renderer-level token and POI drag cancel on a deck-only change, iso and top-down, and the touch pan lock release (verification row 20)"
  - "TokenLayer unmount cleanup that releases tokenTouchActive when a drag is in progress"
affects: []
status: complete
commits: 4
plan_head_before: 2272de537f33c734b90e06a6b341af8c120f5adf
plan_head_after: 82ba5338f03a391af12e3f7c0142007ea6462c2c
actuals:
  tokens: 3900
  tasks: 2
  commits: 4
tech-stack:
  added: []
  patterns:
    - "Test fixture built through the real GM data path (buildGmDeckStack) so the regression reaches the renderer exactly as production data does"
    - "jsdom gaps (setPointerCapture, createSVGPoint, getScreenCTM) installed and removed per test file; pointer events are MouseEvents named with the pointer type"
key-files:
  created:
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx
  modified:
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/TokenLayer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx
key-decisions:
  - "The guard lives in dropCollidingRooms (return the deck unchanged when rooms is not a list); gmDeckStack's deliberate pass-through and GhostDeckLayer.sanitiseRooms (zero rooms plus one console.error report) are untouched."
  - "TokenLayer releases tokenTouchActive in the window-listener effect cleanup, conditioned on a pending or active drag, so an idle layer never clears another layer's lock."
requirements-completed: [D-22, D-13, G-35-18, G-35-20]
duration: 14min
completed: 2026-10-30
---

# Phase 35 Plan 10: Gap closure (WR-04 and drag cancel) Summary

**A GM ghost deck with null rooms no longer crashes the renderer when it leaves the +/-2 window during an iso deck slide with a colliding set (`Array.isArray` guard in `dropCollidingRooms`), and a deck-only change is now proven at renderer level to cancel token and POI drags in iso and top-down, with TokenLayer releasing the touch pan lock on unmount.**

## Accomplishments

- Truth 18 (VERIFICATION, BLOCKER): review finding **WR-04 is closed** by this plan. A GM listing with `rooms: null` on one deck and a shared room id on two others made `buildGmDeckStack` return a null-rooms ghost plus a colliding set; on an iso switch that moved the ghost out of the window, `dropCollidingRooms` called `filter` on null. Now it returns the deck unchanged; GhostDeckLayer draws it with zero rooms.
- Row 20 (PRESENT_BEHAVIOR_UNVERIFIED) is now **VERIFIED by named tests** in `EncounterMapRenderer.dragCancel.test.tsx`: `deck-only change cancels an in-progress token drag (D-13, row 20)` (iso, top-down, and iso with an empty target deck) and `deck-only change cancels an in-progress POI drag (D-13, row 20)` (iso, top-down).
- One real defect found by the new tests and fixed: in iso the unmount path never released `tokenTouchActive`.

## Task Commits

1. **Task 1 RED:** `a17c751` test(35-10): failing regression for non-array rooms on an exiting ghost
2. **Task 1 GREEN:** `244614d` fix(35-10): guard dropCollidingRooms against non-array rooms
3. **Task 2 RED:** `8fa28a3` test(35-10): renderer-level drag cancel on deck switch (lock release red)
4. **Task 2 GREEN:** `82ba533` fix(35-10): release the touch pan lock when TokenLayer unmounts mid-drag

## RED evidence (Task 1, before the guard)

Command: `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx -t "Test 4c"`, exit non-zero, `2 failed | 1 passed | 15 skipped`:

- `Test 4c ... (GM mount)` failed: `Cannot read properties of null (reading 'filter')`
- `Test 4c ... (player mount)` failed: same message
- control (no shared id) passed

Stack: `dropCollidingRooms EncounterMapRenderer.tsx:219` called from the `exitingLayers` useMemo. Semantic assessment: both target tests executed and failed on the planned path (the exiting-layer filter call on null rooms), not on setup or fixture faults; the passing control shows the failure is specific to the collision path. The machine classifier `gsd_run check tdd-red-evidence` was not run (the vitest default reporter output was used directly and inspected by hand).

Mutation: removing the `Array.isArray(deck.rooms)` clause again failed both colliding Test 4c tests; restored and confirmed present.

## Task 2 outcomes

First run (before the TokenLayer change), 5 tests: 3 passed at once (top-down token, top-down POI, iso POI: they characterise existing wiring) and 2 failed on the `tokenTouchActive` assertion exactly as predicted:

| Test | First run |
|------|-----------|
| token, iso | red (`expected true to be false` on `tokenTouchActive` after the deck switch) |
| token, top-down | green |
| token, iso, new deck has no tokens (lock release) | red (same assertion) |
| POI, iso | green |
| POI, top-down | green |

Fix: in the TokenLayer window-listener effect cleanup, `if (pendingDrag.current || isDraggingRef.current) tokenTouchActive = false;`. All 5 pass after. The TokenLayer unmount cleanup was needed.

Mutations (each restored, `git diff` of the file empty afterwards):

- `viewTransition.ts` `buildViewKey` with the deck id removed: the two top-down tests (token and POI) failed, the iso tests passed (as expected: the remount cancels there).
- TokenLayer cleanup removed: the two iso token tests failed again.

## Verification

- `pnpm run test`: 26 files, 575 tests passed (was 25 files, 567 tests).
- `pnpm exec vitest run src/components/domain/encounter src/components/gm/views/__tests__/gmDeckStack.test.ts`: all passed (Test 4b unchanged and green).
- `pnpm run typecheck`: clean.
- Production files changed: `EncounterMapRenderer.tsx`, `TokenLayer.tsx` only (both in `files_modified`). `PoiLayer.tsx` needed no change. No backend, schema or data change by this plan (the pre-existing uncommitted `data/ships/somnus/deckplan.yaml` is the user's and was not touched).

## TDD Gate Compliance

Task 1: RED `a17c751` precedes GREEN `244614d`. Task 2: RED `8fa28a3` precedes GREEN `82ba533`. The plan commit types are `fix` for the GREEN commits (plan-specified), so a `feat(35-10)` grep finds none; the order is test then fix in both slices. No REFACTOR commit.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

None. T-35-15 and T-35-16 are mitigated and tested; T-35-17 accepted as planned.

## Self-Check: PASSED

All four commits resolve (`a17c751`, `244614d`, `8fa28a3`, `82ba533`), the new test file exists, and the guard and the unmount cleanup are present in the source.
