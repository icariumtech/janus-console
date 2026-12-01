---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 10
subsystem: encounter-map
tags: [typescript, react, svg, iso-projection, tdd, shafts, clip-column, emphasis]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-06 gated shaft model, DeckStackInput.shaftContinuations; 36-01 tracer ShaftLayer and shaftFrame"
provides:
  - "buildShaftModel `continuations` input and a flat clip column (virtual far end, no cap) for a shaft that runs on past the window (D-07, G10)"
  - "ShaftColumn.full and ShaftCap.full flags; columns and caps listed faint first (G8)"
  - "ShaftEnd.virtual; shaftFrame gives a virtual end activeness 0 and no vertex shift, its layer's fade still applies"
  - "Exported ACTIVENESS_FLOOR (0.5) replacing the tracer's literal"
  - "Renderer passes deckStack.shaftContinuations to the model"
affects: [36-08, 36-09]

actuals:
  tokens: 5850
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "Clip column: a virtual copy of the outermost in-window end on the outermost drawn layer; the frame treats it as inactive"
    - "Paint order is carried by the model (stable sort on the full flag), so ShaftLayer renders model order unchanged"

key-files:
  created: []
  modified:
    - src/components/domain/encounter/geometry/shaftGeometry.ts
    - src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx

key-decisions:
  - "The clip column's virtual end copies the real end's cx, cy, halfW, halfH and dim (plan wording); only layerKey and level change, so the column stays vertical at the real stop's x and takes the outer layer's y offset and fade"
  - "An exiting layer is never part of the drawn window for the clip rule and is never the active layer for the full flag: both use `exiting`, not slot (36-06 note)"
  - "A cap lists every column that touches its end by identity (clip columns included), replacing the index arithmetic of the tracer"

requirements-completed: [D-04, D-05, D-07, D-09, D-10, D-12]

coverage:
  - id: D1
    description: "Pass-through, emphasis and vertex rules G1 to G9 and G13 hold for the model and the frame, including the mid-slide frame as a pure function of live layer values"
    requirement: "D-05"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M1, M2, M3, M4, M5, M9, M15"
        status: pass
    human_judgment: false
  - id: D2
    description: "Faint columns and caps are listed before full ones, in the model and in DOM order"
    requirement: "D-05"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M6"
        status: pass
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test R8"
        status: pass
    human_judgment: false
  - id: D3
    description: "A shaft the server flags as running on past the window ends in a flat clip column on the outermost drawn deck with no cap; no clip for a single stop, an already outermost stop, an exiting layer or a malformed list"
    requirement: "D-07"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M7"
        status: pass
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test R7"
        status: pass
    human_judgment: false
  - id: D4
    description: "Column width, 30 percent fill, crisp diamond caps and the amber and teal colours read well on the real GM tactical map, drawn over the active deck without covering the stop icons"
    requirement: "D-09"
    verification: []
    human_judgment: true
    rationale: "Visual judgement of look, proportion and legibility at map scale; the UI-SPEC values are UAT-tunable starting points. Per human_verify_mode end-of-phase this is deferred to phase verification."

duration: 7min
completed: 2026-11-23
status: complete
plan_head_before: ffea8aef8e9301687b00c36fad97f58dffbc4080
plan_head_after: 6873d88f5f92286ae28edbd5d7e49a12481a804a
commits: 4
---

# Phase 36 Plan 10: Shaft Pass-Through, Emphasis, Clip Column and Paint Order Summary

**The shaft model now ends a shaft that runs on past the window in a flat clip column on the outermost drawn deck (virtual far end, no cap, no fade), lists faint columns and caps before full ones so the active shaft paints on top, names the emphasis floor `ACTIVENESS_FLOOR`, and the renderer feeds it the continuation list.**

## Performance

- **Duration:** 7 min
- **Completed:** 2026-11-23
- **Tasks:** 2 (each RED then GREEN)
- **Files modified:** 4 (0 created, 4 modified)
- **Verification:** `pnpm exec vitest run` 32 files, 814 tests pass; `pnpm exec vitest run src/components/domain/encounter` 23 files, 666 tests pass; `pnpm run typecheck` clean. `shaftGeometry.test.ts` 63 tests (42 from 36-06 plus 21 new).

## Accomplishments

- `buildShaftModel` takes `continuations`. For a drawable shaft flagged `up` whose topmost end is below the greatest-level non-exiting layer, a clip column (key `shaft|lo|hi|clip`) runs from that end to a virtual copy on that layer; `down` mirrors it with the bottommost end and the least-level layer. Caps are never made for a virtual end. Malformed entries and a non-array list are ignored.
- `ShaftColumn.full` and `ShaftCap.full` are set from the real ends (a non-exiting slot 0 layer) and the adjacent columns; both arrays get a stable sort so faint comes first (G8). Cap `columnKeys` now come from the columns touching the end by identity.
- `shaftFrame` gives a virtual end activeness 0 (no emphasis, no vertex shift) while the outer layer's `fade` and offset still apply, so the clip column cross-fades and slides with its plane. The frame's active-end and emphasis maths are unchanged otherwise.
- The tracer's `0.5` activeness literal is the exported `ACTIVENESS_FLOOR`, value unchanged.
- `EncounterMapRenderer` passes `continuations: deckStack?.shaftContinuations` to the model and lists it in the memo dependencies; the mount condition is untouched.

## Task Commits

1. **Task 1: pass-through, emphasis, clip column, order** - RED `ad1907a` (test), GREEN `852560b` (feat)
2. **Task 2: renderer passes the continuation list** - RED `8833dd0` (test), GREEN `6873d88` (feat)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `ad1907a` test(36-10) | `852560b` feat(36-10) | `RED_EVIDENCE_OK` (vitest tap-flat) for Test M6 (faint columns first). Semantic assessment: 6 of 63 tests failed on planned assertions: M6 (two tests: order and `full` flags), M7 (clip up, clip down, clip fade) and the missing `ACTIVENESS_FLOOR` export. Pins green on arrival: M1, M2, M3, M4, M5 (emphasis levels, pass-through faint), M9, M15 (all three), and the M7 negative cases (no continuation, wrong direction, topmost stop already outermost, single in-window stop, exiting top layer, malformed list). |
| 2 | `8833dd0` test(36-10) | `6873d88` feat(36-10) | `RED_EVIDENCE_OK` for Test R7. Semantic assessment: R7 failed because the renderer passed no continuation list (one column instead of two). R8 passed on arrival: Task 1 had already made the model order faint before full, so R8 is a mount-level pin. The 14 earlier renderer shaft tests pass. |

No REFACTOR commit was needed. RED records live under `.gsd/tdd-evidence/36-10/` (self-ignoring, not committed); the tap-flat diagnostic blocks and the leading Vite warning line were removed from each record's `output` as in 36-05 and 36-06, the raw output is kept beside it.

## Deviations from Plan

### Plan-adjacent choices (no rule triggered)

- **Test precision.** Frame points are rounded to 3 decimals, so the first RED run of the pin tests (M1 to M4, M15) failed on a 1e-6 tolerance in my own helper, not on behaviour. The tolerance was changed to 2 decimals before the RED was recorded; the RED evidence is from the corrected run.
- **Extra tests** beyond the plan list: the `down` mirror with its own geometry assertions, the exiting-layer window rule, the malformed continuation list, the clip column's fade and missing-layer behaviour, and `ACTIVENESS_FLOOR` itself.
- **Human check deferred.** The Task 2 human-check (rebuild, GM tactical map, iso) is not run in this agent environment. With `human_verify_mode: end-of-phase` it is carried to phase verification (coverage entry D4 is `human_judgment: true`). No constants were tuned; D-09 values stay at the UI-SPEC starting points (`SHAFT_COLUMN_OPACITY` 0.3, `SHAFT_FAINT_FACTOR` 0.5, `SHAFT_DIM_FACTOR` 0.3, `ACTIVENESS_FLOOR` 0.5).

**Total deviations:** 0 auto-fixed. **Impact:** none on shipped behaviour.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None. T-36-SC-10: no packages were installed. `continuations` is sanitised again in the model (non-array, non-object, empty or non-string shaft, direction other than `up` or `down` are ignored; pinned by the malformed-list test).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 36-08 (timeline writer; `valuesAt`) and 36-09 (GM `shaftContinuations` supply and GM mount tests). The frame stays a pure function of the live layer values, and a virtual end keys its y and fade on the outermost layer, so 36-08 only has to supply those values for every drawn layer.

## Self-Check: PASSED

- Modified files exist and are exercised by the passing suites; no files were created or deleted.
- Commits `ad1907a`, `852560b`, `8833dd0`, `6873d88` are ancestors of HEAD; `git rev-list --count` from the plan base prints 4; gate log shows 2 `test(36-10)` and 2 `feat(36-10)` commits.
- Acceptance checks: `ACTIVENESS_FLOOR` 3 occurrences, `continuations` 2 in `shaftGeometry.ts`, no React, GSAP or mapColors import in the model, `continuations: deckStack?.shaftContinuations` 1 in the renderer, `Test R[7-8]` 2 lines.
- `pnpm exec vitest run` 814 tests pass; `pnpm run typecheck` exits 0.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
