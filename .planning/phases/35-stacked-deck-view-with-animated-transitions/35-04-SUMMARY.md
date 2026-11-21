---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 04
subsystem: ui
tags: [typescript, encounter-map, iso, ghost-decks, animation-plan, tdd, vitest]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "35-01 deckStack tracer model (stackLayers, ghostOpacity, stackStepY, slotOffsetY, deckStackFromPayload, slide constants)"
provides:
  - "Pin tests for the stack window, opacity table, offset sign, slide constants and payload mapping (D-01, D-02, D-22 wire list)"
  - "restValues(slot, stepY) and planStackTween({prev, next, current?, stepY}) pure functions plus LayerValues, StackTween, StackTweenPlan, PlanStackTweenInput types"
affects: [35-05, 35-08, 35-09]
status: complete
commits: 3
plan_head_before: 1f4af16fd1e4eceef46bc7b80962de6c66e99c7c
plan_head_after: acae005b21238db90d0002c7e9f5e8464a577a29
actuals:
  tokens: 4060
  tasks: 2
  commits: 3
tech-stack:
  added: []
  patterns:
    - "Pure plan-as-data module (planStackTween) executed later by a GSAP hook, mirroring planTransition in viewTransition.ts"
    - "Live-values-first tween starts (current ?? previous rest ?? entering) for interrupted slides"
key-files:
  created:
    - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
  modified:
    - src/components/domain/encounter/geometry/deckStack.ts
key-decisions:
  - "Shift is derived from the first deck id present in both prev and next; with no shared layer the shift falls back to 0 so layers fade in place"
  - "from/to value objects are copied (live values spread) so callers cannot mutate plan input through the plan"
requirements-completed: [D-01, D-02, D-09, D-10, D-11, D-13]
coverage:
  - id: D1
    description: "Stack window (+/-2 by level index, dedupe, unsorted input, unknown id), opacity table and offset sign are pinned by tests"
    requirement: "D-01, D-02"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts#stackLayers,ghostOpacity,slotOffsetY"
        status: pass
    human_judgment: false
  - id: D2
    description: "deckStackFromPayload mapping (undefined cases, activeLevel fallback, colliding_room_ids to Set) is pinned"
    requirement: "D-22"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts#deckStackFromPayload"
        status: pass
    human_judgment: false
  - id: D3
    description: "planStackTween plans every layer of a deck switch (entering, leaving, interrupted, re-entering) with 0.7 s power2.inOut, purely and deterministically"
    requirement: "D-09, D-10, D-11, D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts#planStackTween,restValues"
        status: pass
    human_judgment: false
duration: 6min
completed: 2026-10-29
---

# Phase 35 Plan 04: Stack Model Pins and planStackTween Summary

**Pinned the tracer's stack model with 24 guard tests and added a pure, viewer-independent `planStackTween` that plans the whole 0.7 s power2.inOut deck-switch slide, including entering, leaving and mid-slide layers, as plain data for 35-09 to hand to GSAP.**

## Performance

- **Duration:** ~6 min
- **Completed:** 2026-10-29T18:58Z
- **Tasks:** 2
- **Files modified:** 2 (1 created, 1 modified)

## Accomplishments

- Task 1: `deckStack.test.ts` pins `stackLayers` (1, 2, 3 and 6 decks at first/middle/last, level gaps, unsorted input, duplicate ids, unknown active id), `ghostOpacity` (1, 0.5, 0.25, 0, monotone), `stackStepY`, `slotOffsetY` (positive zero at slot 0), the slide constants and every `deckStackFromPayload` branch including the D-22 `collidingRoomIds` Set.
- Task 2: `restValues` and `planStackTween` added to `deckStack.ts`. Every layer moves on one plan; entering layers start transparent one stack shift behind their slot, leaving layers slide one shift beyond and fade to 0 flagged `leaving`; supplied live values (`current`) override rest values for rapid switching (D-13). No React, GSAP or DOM import.

## Task Commits

1. **Task 1: pin stack model** - `40bc58c` (test) - pin tests green on arrival
2. **Task 2 RED:** `4447256` (test) - 12 new tests failing (restValues x3, planStackTween x9)
3. **Task 2 GREEN:** `acae005` (feat) - `restValues` + `planStackTween`

**Plan metadata:** committed separately (docs: complete plan).

## TDD Gate Compliance

- **Task 1 (pins):** all 24 tests were green on arrival, as designed, because the 35-01 tracer implemented the model. No `deckStack.ts` change was needed (`slotOffsetY` already returns positive zero). No RED/GREEN pair applies; recorded as "pin tests green on arrival".
- **Task 2 RED:** vitest `tap-flat` run; target `planStackTween > moves both layers of a two-deck switch up (Test A) and carries the D-10 timing` failed with `TypeError: planStackTween is not a function`. `gsd-tools check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`). Semantic assessment: the target executed and failed because the exports did not exist yet (planned behavior unimplemented), not a load, syntax or fixture failure; the 24 pins still passed in the same run. The 12 failing tests were exactly the new `restValues` and `planStackTween` cases.
- **Task 2 GREEN:** 36/36 tests pass. No REFACTOR commit (none needed).

## Files Created/Modified

- `src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` - 36 tests: pins plus RED-first restValues/planStackTween cases (Tests A-I)
- `src/components/domain/encounter/geometry/deckStack.ts` - adds `LayerValues`, `StackTween`, `StackTweenPlan`, `PlanStackTweenInput`, `restValues`, `planStackTween`

## Decisions Made

- Shift is taken from the first next-layer id also present in prev (as the plan specified); no shared layer gives shift 0.
- Returned `from` objects from `current` are copied so the plan never aliases caller-owned live-value objects.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. The first RED evidence capture merged stderr (a Vite CJS deprecation banner) ahead of the TAP output and was classified `invalid_record`; recapturing stdout only fixed it. This was a capture mistake, not a test problem.

## Verification

- `pnpm exec vitest run .../deckStack.test.ts`: 36 passed.
- `pnpm run typecheck`: clean.
- `pnpm exec vitest run src/components/domain/encounter`: 15 files, 401 tests passed.
- Acceptance greps: `export function planStackTween|restValues` count 2; `STACK_SLIDE_SECONDS` 2 uses in `deckStack.ts` (definition, plan); no `react`/`gsap` import in `deckStack.ts`; tests assert `toBe(0.7)` and `'power2.inOut'`.

## Stubs

None.

## Threat Flags

None (pure client module, no new surface; T-35-SC: no packages installed).

## Next Phase Readiness

`planStackTween` is ready for 35-09 to execute with GSAP; 35-05's `planDeckSwitch` can build on `restValues`.

## Self-Check: PASSED

- `deckStack.test.ts` and `deckStack.ts` exist on disk.
- Commits 40bc58c, 4447256, acae005 are ancestors of HEAD.
