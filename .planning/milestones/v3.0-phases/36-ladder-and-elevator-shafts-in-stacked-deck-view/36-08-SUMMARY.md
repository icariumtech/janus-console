---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 08
subsystem: encounter-map
tags: [typescript, react, gsap, svg, iso-projection, tdd, shafts, motion]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-06 gated shaft model and frame, 36-10 clip column and emphasis (frame is a pure function of live layer values); 35-09 deck-stack-slide timeline"
provides:
  - "valuesAt(plan, t) and FrameLayerValues in deckStack.ts: every layer's y, opacity and enter/leave fade at eased progress t"
  - "useDeckStackMotion onFrame argument: first frame at slide start, a proxy tween on the one deck-stack-slide timeline, rest frame at every settle"
  - "ShaftLayerHandle.apply: the single writer of shaft node geometry; the layout effect keys on the model only and replays the last applied values"
  - "Renderer wiring: shaftControl ref and a stable onFrame callback"
affects: [36-09]

actuals:
  tokens: 6821
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "One proxy tween (plain object {t: 0} to 1, plan duration and ease) on the existing slide timeline gives the eased progress for any per-frame consumer, with no second timeline and no React state"
    - "Imperative handle with last-applied-values bookkeeping: a model-only layout effect never reverts a mid-slide frame"

key-files:
  created:
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMotion.test.tsx
  modified:
    - src/components/domain/encounter/geometry/deckStack.ts
    - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
    - src/components/domain/encounter/useDeckStackMotion.ts
    - src/components/domain/encounter/renderer/ShaftLayer.tsx
    - src/components/domain/encounter/EncounterMapRenderer.tsx

key-decisions:
  - "The hook's header comment no longer rules out a per-frame hook: GSAP stays the sole writer of wrapper y and opacity, and the one per-frame hook is the shaft overlay's onFrame driven by the timeline's own tween update (Phase 36 D-14); it sets no React state and runs only during a slide"
  - "valuesAt takes the EASED progress: the proxy tween carries the plan's ease, so proxy.t equals the layer tweens' eased value and the shafts can never drift off the planes"
  - "settle calls onFrame with rest values plus fade 1 only while the stack is on; the first frame (valuesAt(plan, 0)) is written in the same layout pass that creates the timeline, after the ShaftLayer child effect and before paint"
  - "ShaftLayer replays the last applied values for a model change only when they cover every layer the model draws, else the rest values prop (first mount, top-down to iso, an entering layer)"

requirements-completed: [D-05, D-08, D-14]

coverage:
  - id: D1
    description: "valuesAt gives every layer's y, opacity and enter/leave fade at any eased progress, purely and deterministically, clamped, with no fade reconstructed for a layer interrupted above opacity 0"
    requirement: "D-14"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts#Test F1, F2, F3, F4, F5, F6"
        status: pass
    human_judgment: false
  - id: D2
    description: "Shaft columns and caps ride the stack timeline at progress 0, 0.5 and 1, cross-fade emphasis with the live layer opacities, fade in with an entering layer and out with a leaving one, and unmount with it at settle"
    requirement: "D-14"
    verification:
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMotion.test.tsx#Test A1, A2, A3"
        status: pass
    human_judgment: false
  - id: D3
    description: "First frame without a flash, a single writer that survives a mid-slide re-render, reduced-motion and non-slide cuts, rapid-switch settle to a fresh mount, top-down unmount, and exactly one deck-stack-slide timeline"
    requirement: "D-14"
    verification:
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMotion.test.tsx#Test A4, A5, A6, A7, A8, A9"
        status: pass
    human_judgment: false
  - id: D4
    description: "The shaft columns stretch and slide together with the deck planes for the 0.7 s slide without lagging or jumping, the emphasis cross-fade feels right, and the slide stays smooth on a phone (D-16)"
    requirement: "D-14"
    verification: []
    human_judgment: true
    rationale: "Perceived smoothness, phone frame rate and the feel of the cross-fade cannot be asserted from jsdom timeline progress. Per human_verify_mode end-of-phase this is deferred to phase verification; if it stutters on a phone the fallback is to cut the slide as Phase 35 allows, with no reduced shaft mode added in advance (backstop truth)."

duration: 4min
completed: 2026-11-23
status: complete
plan_head_before: b87fa0a6f59a049dee7c3c89950d6ade8edea18c
plan_head_after: 728a5048fad574e3eb18fc1443aa571de4c0abb0
commits: 4
---

# Phase 36 Plan 08: Shafts Ride the Deck-Stack Timeline Summary

**Shaft columns and caps are now written every frame from the one `deck-stack-slide` timeline through a `valuesAt` proxy tween and a single imperative `ShaftLayerHandle.apply`, so they stay glued to the sliding planes, cross-fade emphasis, fade with entering and leaving layers, and cut to the rest frame at every settle.**

## Performance

- **Duration:** 4 min
- **Completed:** 2026-11-23
- **Tasks:** 2 (each RED then GREEN)
- **Files modified:** 6 (1 created, 5 modified)
- **Verification:** `pnpm exec vitest run` 33 files, 829 tests pass; `pnpm exec vitest run src/components/domain/encounter` 24 files, 681 tests pass (the stackMotion, ghostDecks and deckSwitch suites unchanged); `pnpm run typecheck` clean. `deckStack.test.ts` 80 tests (74 earlier plus 6 new), `shaftsMotion` 9 tests.

## Accomplishments

- `valuesAt(plan, t)` and `FrameLayerValues` in `deckStack.ts`: linear y and opacity at the eased progress, clamped (non-finite counts as 0), with `fade` as the opacity ratio for a leaving layer (1 falling to 0) and an entering layer (0 rising to 1) and 1 otherwise.
- `useDeckStackMotion` gains an optional `onFrame`, read through the existing `latest` ref. It is called with `valuesAt(plan, 0)` in the same layout pass that creates the timeline, then by a `{t: 0}` proxy tween (plan duration and ease, `lazy: false`) added to the SAME timeline at time 0, and at every `settle` with rest values and fade 1 (only while the stack is drawn). No second timeline; `killTimeline` and the unmount cleanup are untouched.
- `ShaftLayer` exports `ShaftLayerHandle { apply }` and takes `controlRef`. `apply` stores the values and writes the frame for the current model. The layout effect depends on `[model, controlRef]` only and replays the last applied values when they cover every layer the model draws, otherwise the rest values; a second effect clears the handle on unmount. React still renders no geometry attributes.
- `EncounterMapRenderer` creates `shaftControl` before the hook call, passes a stable `useCallback` as `onFrame` and `controlRef={shaftControl}` to the layer.
- The `useDeckStackMotion.ts` header comment is revised to state the exception (research Q10 resolved): GSAP is the sole writer of wrapper y and opacity; the one per-frame hook is the shaft overlay's `onFrame`, which sets no React state and runs only during a slide.

## Task Commits

1. **Task 1: valuesAt** - RED `14a202c` (test), GREEN `3ec0fb9` (feat)
2. **Task 2: onFrame, ShaftLayerHandle, renderer wiring** - RED `d078498` (test), GREEN `728a504` (feat)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `14a202c` test(36-08) | `3ec0fb9` feat(36-08) | `RED_EVIDENCE_OK` (vitest tap-flat) for Test F2. Semantic assessment: an empty-record `valuesAt` stub (plus the `FrameLayerValues` type) was committed with the tests so the 6 of 80 failures (F1 to F6) are assertion failures on the planned values, not import faults; the 74 earlier tests pass. |
| 2 | `d078498` test(36-08) | `728a504` feat(36-08) | `RED_EVIDENCE_OK` for Test A1. Semantic assessment: A1, A2, A3, A4, A7 and A9 failed on planned assertions (the shaft geometry stays at the final rest frame for the whole slide, for example "expected 210.312 to be less than 0.01" for a leaving shaft that should be fading out, and "expected 0.3 to be less than 0.3" for an emphasis that should be mid cross-fade). A5 (reduced motion), A6 (rapid switch) and A8 (top-down, iso and location cuts) pass on arrival: they pin cut and race behaviour that the rest-frame code already satisfied and that the new writer must not regress. A7's first draft passed on arrival because it compared against the old rest geometry; it was tightened before the RED commit to also require the mid-slide frame to differ from the final rest frame. |

No REFACTOR commit was needed. RED records live under `.gsd/tdd-evidence/36-08/` (self-ignoring, not committed); the tap-flat diagnostic blocks were removed from each record's `output` as in 36-05, 36-06 and 36-10, the raw output is kept beside it.

## Deviations from Plan

### Plan-adjacent choices (no rule triggered)

- **Test A1 corrected in the GREEN commit.** The RED draft looped `at(0)`, `at(0.5)`, `at(1)` and then called `at(0)` again after `progress(1)`, which completes and kills the slide timeline (a test bug, not behaviour). The GREEN commit checks progress 0 and 0.5, then finishes the slide and checks the settled frame, which still covers progress 0, 0.5 and 1. Its assertions are unchanged in meaning.
- **Frame expectation helper.** The tests derive the expected shaft frame from `buildShaftModel` and `shaftFrame` over the LIVE wrapper values (`gsap.getProperty`), not from the plan or `valuesAt`, so the check is independent of the writer under test.
- **Extra pins.** A mid-flight comparison that progress 0.5 is neither the starting nor the final geometry (A1, A7), and A9 asserts a progress step changes the written frame as well as the single-timeline count.
- **Human check deferred.** The Task 2 human-check (rebuild, GM tactical map in iso, rapid clicks, phone, reduced motion) is not run in this agent environment. With `human_verify_mode: end-of-phase` it is carried to phase verification (coverage entry D4 is `human_judgment: true`). No phone frame-rate observation exists yet; the backstop truth stands (fallback: cut the slide as Phase 35 allows).

**Total deviations:** 0 auto-fixed. **Impact:** none on shipped behaviour.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None. T-36-16: the proxy tween is a child of the single `deck-stack-slide` timeline, which is killed on settle and on unmount (untouched); the callback sets no React state and writes only the shaft nodes of the drawn window; Test A9 pins one timeline and the Phase 35 suites pin the cleanup. T-36-SC-08: no packages were installed.

## Documented Limitation

An entering layer interrupted by a rapid second switch at a live opacity above 0 restarts with shaft `fade` 1 (`valuesAt` reconstructs no partial fade), so a shaft end on it can step up to its emphasis level at the start of the second slide (UI-SPEC race case, covered by the plan's Test F5).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 36-09 (GM `shaftContinuations` supply and GM mount tests). The GM mount reuses the same renderer, so it inherits the motion without further wiring.

## Self-Check: PASSED

- Created and modified files exist (`shaftsMotion.test.tsx` and the five modified sources); commits `14a202c`, `3ec0fb9`, `d078498`, `728a504` are ancestors of HEAD and `git rev-list --count` from the plan base prints 4; the gate log shows 2 `test(36-08)` and 2 `feat(36-08)` commits in RED then GREEN order.
- Acceptance checks: `export function valuesAt` 1, `FrameLayerValues` 3 in `deckStack.ts`; `onFrame` 8 and `valuesAt` 3 in `useDeckStackMotion.ts`; `no per-frame callback` 0; `gsap.timeline` still 1.
- `pnpm exec vitest run` 829 tests pass; `pnpm run typecheck` exits 0.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
