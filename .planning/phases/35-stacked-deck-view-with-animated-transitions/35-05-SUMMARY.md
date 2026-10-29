---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 05
subsystem: ui
tags: [typescript, vitest, gsd-tdd, encounter-map, view-transition, deck-stack]

requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "STACK_SLIDE_SECONDS and STACK_SLIDE_EASE in geometry/deckStack.ts (35-01)"
provides:
  - "ViewSnapshot.deckId, DisplayedDeckView, DeckSwitchStep, DeckSwitchChange, DeckSwitchPlan"
  - "planDeckSwitch(prev, next, displayed, reducedMotion): pure none/cut/stack/fade/restore planner"
  - "Deck-aware buildViewKey (projection:offset:location:deck) so a deck switch cancels a drag"
affects: [35-07, 35-09]

actuals:
  tokens: 3300
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "Deck-switch steps live in a separate DeckSwitchStep union that extends (not widens) the Phase 34 TransitionStep"
    - "Pure planner shared by GM map and player terminal (no viewer argument)"

key-files:
  created: []
  modified:
    - src/components/domain/encounter/viewTransition.ts
    - src/components/domain/encounter/__tests__/viewTransition.test.ts

key-decisions:
  - "planDeckSwitch checks iso before restore: restore only applies to top-down, since an iso slide may run alongside a rotation fade"
  - "Unknown deck id on either side is a cut, never a stack or fade"

requirements-completed: [D-09, D-10, D-11, D-12, D-13]

coverage:
  - id: D1
    description: "planDeckSwitch classifies deck changes into none, cut, stack (0.7 s power2.inOut), fade (0.2 s out/in) and restore, with reduced-motion cut in both projections"
    requirement: "D-09, D-10, D-12, D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/viewTransition.test.ts#planDeckSwitch"
        status: pass
    human_judgment: false
  - id: D2
    description: "buildViewKey includes the deck id so shouldCancelDrag cancels a token/POI drag on a deck switch (T-35-09)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/viewTransition.test.ts#buildViewKey"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/viewTransition.test.ts#shouldCancelDrag (D-18)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Phase 34 classifyChange, planTransition and orientationOf are unchanged and ignore deckId; D-11 viewer-agnostic signature"
    requirement: "D-11"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/viewTransition.test.ts#deck id is ignored by the Phase 34 helpers"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-10-29
status: complete
plan_head_before: a13553f5fba6e2ebcc416a4a59ffdf55cea46401
plan_head_after: 530782ae6bdaf2a211450855b097350b0e64197b
commits: 4
---

# Phase 35 Plan 05: Deck-switch transition planner Summary

**Pure `planDeckSwitch` planner (none/cut/stack/fade/restore with the 0.7 s iso slide, 0.2 s top-down fade and reduced-motion cut) plus a deck-aware `buildViewKey` that cancels in-progress drags on a deck switch.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-10-29T18:55:00Z (approx)
- **Completed:** 2026-10-29T19:01:10Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- `planDeckSwitch(prev, next, displayed, reducedMotion = false)` classifies every deck change; iso gives a single `stack` step using `STACK_SLIDE_SECONDS`/`STACK_SLIDE_EASE`, top-down gives fadeOut, swapDeck, fadeIn from the Phase 34 constants, reduced motion and unknown-deck/location/projection changes cut with a single `swapDeck`, and the A to B to A case restores with only a fadeIn.
- `ViewSnapshot` gains optional `deckId`; new `DisplayedDeckView`, `DeckSwitchStep`, `DeckSwitchChange`, `DeckSwitchPlan` types. The Phase 34 `TransitionStep` union, `classifyChange`, `planTransition` and `orientationOf` are untouched (no removed lines in the diff).
- `buildViewKey` appends the deck id so `shouldCancelDrag` fires on a deck switch (mitigates T-35-09; wired in 35-07).

## Task Commits

1. **Task 1: planDeckSwitch**
   - RED: `9d189c2` (test)
   - GREEN: `e0ad51a` (feat)
2. **Task 2: deck-aware view key**
   - RED: `e255ebd` (test)
   - GREEN: `530782a` (feat)

**Plan metadata:** committed separately (docs: complete plan)

## TDD Gate Compliance

- **Task 1 RED:** 14 new `planDeckSwitch` cases failed with `TypeError: planDeckSwitch is not a function` (the planned missing export, assertion-level failure of the target tests); the 47 pre-existing cases stayed green. Semantic assessment: the target tests executed and failed for the intended reason (feature absent), not an import/syntax fault.
- **Task 1 GREEN:** all 61 tests pass.
- **Task 2 RED tests:** `buildViewKey > differs when only the deck id differs, and is equal for the same deck id` and `shouldCancelDrag (D-18) > is true when only the requested deck changed during a drag, false when nothing is dragging` failed on their assertions (2 failed, 64 passed).
- **Task 2 guard tests (expected GREEN at RED time):** absent-vs-empty deck id key equality, `classifyChange` returns `none` for deckId-only difference, `orientationOf` returns exactly `{ projection, rotationOffset }`. These passed before implementation, as the plan specified.
- **Task 2 GREEN:** encounter suite 420/420 pass, `pnpm run typecheck` exits 0.
- RED (`test(35-05)`) precedes GREEN (`feat(35-05)`) for both tasks. No REFACTOR commit was needed.
- RED evidence was verified by inspecting the vitest output directly; `gsd_run check tdd-red-evidence` was not run (no persisted TAP record was produced).

## Files Created/Modified
- `src/components/domain/encounter/viewTransition.ts` - deck types, `planDeckSwitch`, deck-aware `buildViewKey`
- `src/components/domain/encounter/__tests__/viewTransition.test.ts` - planDeckSwitch, deck-aware key, drag-cancel and Phase 34 guard cases

## Decisions Made
- Iso is checked before the restore case so restore is top-down only, matching the plan's behavior spec (an iso slide and a rotation fade may run together).
- The `swapDeck` contract (apply the latest requested orientation and deck at execution time, reset pan/zoom only if orientation changes) is documented on `planDeckSwitch` for 35-07/35-09.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None

## Known Stubs

None.

## Threat Flags

None. T-35-09 is mitigated at the key level (wiring into TokenLayer/PoiLayer is 35-07's job).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- 35-07 can execute `fade`, `cut` and `restore` plans and 35-09 the `stack` plan with no decision logic of their own.

## Self-Check: PASSED

- FOUND: src/components/domain/encounter/viewTransition.ts, src/components/domain/encounter/__tests__/viewTransition.test.ts
- FOUND commits: 9d189c2, e0ad51a, e255ebd, 530782a (ancestors of HEAD)
- `pnpm exec vitest run src/components/domain/encounter` 420/420 pass; `pnpm run typecheck` exits 0

---
*Phase: 35-stacked-deck-view-with-animated-transitions*
*Completed: 2026-10-29*
