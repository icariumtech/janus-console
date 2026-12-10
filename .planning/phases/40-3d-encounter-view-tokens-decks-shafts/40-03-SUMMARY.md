---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 03
subsystem: ui
tags: [tokens, drag, placement, vitest, tdd, encounter]
requires:
  - phase: 40-02
    provides: Viewer type from tokenVisibility (type import only)
provides:
  - "ship3d/tokens/tokenDrop.ts: cellFromGround, cellCentreWorld, resolveDrop, Cell, DropInput, DropVerdict, RefuseReason"
  - "ship3d/tokens/tokenDrag.ts: DRAG_THRESHOLD_PX, IDLE, DragState, pressToken, moveDrag, releaseDrag, cancelDrag, canDragToken, dragViewKey, shouldCancelOnViewChange"
  - "ship3d/tokens/tokenPlacement.ts: placementHint, nextArmed, EMPTY_DECK_LINE, showEmptyDeckLine"
  - "ship3d/tokens/tokenSurface.ts: TokenSurface, ArmedToken"
affects: [40-08, 40-10]
plan_head_before: c62c22738f0cd0d651f99866c496efbe48243c74
plan_head_after: 2ce7c58991c2b09f287b5df7fb8a980a68d8bb58
actuals:
  tokens: 8500
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "Pure interaction-rule modules with no React, no three import, no clock; the R3F layer is a thin adapter"
    - "Drop verdict as a discriminated union (commit | refuse with reason) so the adapter never re-derives the rule"
key-files:
  created:
    - src/components/domain/ship3d/tokens/tokenDrop.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenDrop.test.ts
    - src/components/domain/ship3d/tokens/tokenDrag.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenDrag.test.ts
    - src/components/domain/ship3d/tokens/tokenPlacement.ts
    - src/components/domain/ship3d/tokens/tokenSurface.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenPlacement.test.ts
  modified: []
key-decisions:
  - "A ground point on the exact edge between two cells floors to the higher cell index; a non-finite point (or non-finite centre) is no-ground (flagged TOKN-08 assumption, tested)"
  - "Drag threshold is distance >= 5 CSS px (Euclidean), so a 3-4-5 move starts the drag"
  - "Toggle with no template leaves the armed token unchanged"
requirements-completed: [TOKN-08]
coverage:
  - id: D1
    description: "Ground point to grid cell and the drop verdict (no-ground, occupied, no-room, hidden-room for a player), with the D-16 and D-20 rules"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenDrop.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Drag state machine: 5 px threshold, tap with no time limit, drop, cancel causes, view key, player drag permission"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenDrag.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Armed placement transitions, hint and empty-deck copy, and the TokenSurface callback types"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenPlacement.test.ts"
        status: pass
      - kind: command
        ref: "pnpm run typecheck"
        status: pass
    human_judgment: false
duration: 2min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 03: Token drag and placement rules Summary

**Four pure modules carry the 3D token interaction rules: ground-point cell snap with an ordered drop verdict (occupied, no room, hidden room for a player), a pending/dragging/cancel state machine with the 5 px threshold and the D-16 player permission, armed-placement transitions with the UI-SPEC copy, and the TokenSurface callback types.**

## Performance

- **Duration:** 2 min (2026-12-10T03:11Z to 03:13Z)
- **Tasks:** 3
- **Files:** 7 created, 0 modified

## Accomplishments

- `tokenDrop.ts`: `cellFromGround` (floor of point plus centre, inverse of `gridToWorld`), `cellCentreWorld`, and `resolveDrop` in the 2D `TokenLayer` order. The room is looked up with `roomAtGrid(rooms, x + 0.5, y + 0.5)`; the GM bypasses the hidden-room refusal.
- `tokenDrag.ts`: `pressToken`, `moveDrag` (reports `started` on the crossing move only), `releaseDrag` (tap while pending with no time limit, drop while dragging), `cancelDrag` for view-change, escape, pointer-cancel and unmount, `dragViewKey`, `shouldCancelOnViewChange`, `canDragToken`.
- `tokenPlacement.ts` and `tokenSurface.ts`: `placementHint`, `nextArmed`, `EMPTY_DECK_LINE`, `showEmptyDeckLine`, `ArmedToken`, and `TokenSurface` with every callback optional (a player surface passes only `tokens` and `onMove`).

## TDD Gate Compliance

RED evidence, all three tasks: `pnpm vitest run <test file>` reported `Error: Failed to resolve import "../<module>" ... Does the file exist?`, "Tests no tests", Test Files 1 failed. As in plan 40-02 and per this plan's own instruction ("confirm it fails on the missing module"), the missing-module failure is the planned RED. Semantic assessment: each test file was discovered and failed only because the module under test did not exist; no fixture fault.

- Task 1: RED 3032c4f (16 tests), GREEN e13a811
- Task 2: RED 39dcb13 (22 tests), GREEN b900814
- Task 3: RED 545eaf0 (14 tests), GREEN 2ce7c58
- No REFACTOR commits (none needed).

## Task Commits

1. 3032c4f `test(40-03): add failing token drop tests`
2. e13a811 `feat(40-03): add token cell snap and drop verdict`
3. 39dcb13 `test(40-03): add failing token drag state tests`
4. b900814 `feat(40-03): add token drag state machine`
5. 545eaf0 `test(40-03): add failing token placement tests`
6. 2ce7c58 `feat(40-03): add token placement arming and surface types`

## Deviations from Plan

None - plan executed exactly as written. Additions beyond the listed exports, both small: `IDLE` (the shared idle `DragState`, used by the tests and the adapter) and the `CancelReason`, `ReleaseOutcome`, `PlacementEvent` types.

## Verification

- `pnpm vitest run src/components/domain/ship3d/tokens`: 5 files, 87 tests pass (52 new: 16 + 22 + 14).
- `pnpm run typecheck`: exit 0, no output.
- Acceptance greps: `roomAtGrid` present in tokenDrop.ts (2); no `react`/`three` import in tokenDrop.ts; `DRAG_THRESHOLD_PX` present in tokenDrag.ts (4); no `performance.now`/`Date.now`/`setTimeout` in code lines of tokenDrag.ts; the empty-deck copy and `interface TokenSurface` each present once.

## Notes for downstream plans

- `tokenDrop.ts` imports `roomAtGrid` from `ui/roomPick.ts`, which itself imports `three` for `groundPointAt`. `tokenDrop.ts` has no direct three import (the acceptance grep), but loading it pulls three in transitively. If a plan needs a three-free bundle, `roomAtGrid` would have to move out of `roomPick.ts`; not needed now.
- The adapter in plan 08 owns the clock and the pointer events: it passes `PointerSample`s in, calls `groundPointAt` for the ground point, then `resolveDrop`, and on `refuse` snaps the token back.
- For placement (plan 10) call `resolveDrop` with `viewer: 'gm'` and no `movingId`, then `nextArmed(armed, 'placed' | 'refused')`.
- The edge-between-cells case (higher index) is the flagged TOKN-08 assumption; it is covered by a test so a change is deliberate.

## Known Stubs

None.

## Threat Flags

None.

## Issues Encountered

None.

## Self-Check: PASSED
