---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 13
subsystem: ui
tags: [react, svg, iso-projection, shafts, tdd, geometry, vitest]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "shaftGeometry model and frame (36-06, 36-10), ShaftLayer polygons fed by shaftFrame, deck-stack slot offsets"
provides:
  - "Shaft column drawn as a solid iso prism: six vertices (five for a clip column) from the lower footprint corners on each end's own plane"
  - "ShaftEnd top/right/bottom/left extreme corners and a footprint built from an optional per-shaft size"
  - "shaftSizes input to buildShaftModel; SHAFT_SIZE_MAX_CELLS, DEFAULT_SHAFT_SIZE, normalizeShaftSize; ShaftSize type"
  - "36-UI-SPEC.md Amendments (2026-11-24) section"
affects: [36-15, 36-16, 36-17, shaft wire fields, DeckStackInput.shaftSizes, shafts: block validation]

actuals:
  tokens: 11300
  tasks: 3
  commits: 5

plan_head_before: 455653622d0bf5cebb2f42fd98de7af18a059265
plan_head_after: 5da204302800adf4ac49d40844bc2199be59bdf3
commits: 5

tech-stack:
  added: []
  patterns:
    - "Prism polygon = lower footprint corner offsets placed on each end's own plane centre line, so a plane move shifts one face"
    - "Untrusted size map read through own keys into a Map, each entry through normalizeShaftSize (no prototype lookup)"

key-files:
  created: []
  modified:
    - src/components/domain/encounter/geometry/shaftGeometry.ts
    - src/components/domain/encounter/geometry/shaftRules.ts
    - src/types/encounterMap.ts
    - src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts
    - src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx
    - .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-UI-SPEC.md

key-decisions:
  - "Active and ghost ends share one prism shape; activeness drives emphasis only and moves no vertex (D-09 amendment)"
  - "A clip column going down reuses the lower (virtual) end's footprint offsets, which equal the real end's because a virtual end is a copy"
  - "Size cap is 20 cells per side (same as the server); anything unusable is 1 by 1 and never throws"
  - "Size never changes validation: stop centres still decide alignment (D-03)"

patterns-established:
  - "Footprint rectangle projected through the deck's own projection, so deck rotation turns it as it turns rooms"

requirements-completed: [D-09, D-14, D-23]

coverage:
  - id: D1
    description: "Shaft column is a solid iso prism (six vertices; five for a clip column) in the model, the frame and the mounted DOM, active and ghost ends alike"
    requirement: "D-09"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M1, M2, M3, M4, M7, M15"
        status: pass
      - kind: integration
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test C2, Test R7"
        status: pass
    human_judgment: false
  - id: D2
    description: "The prism stretches and moves with the deck planes: each plane offset moves only that end's three vertices"
    requirement: "D-14"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M17"
        status: pass
    human_judgment: false
  - id: D3
    description: "Shaft footprint of any usable size is drawn; unusable sizes fall back to 1 by 1 without throwing; size never changes validation"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts#Test S1"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M18, M19, M20, M21"
        status: pass
    human_judgment: false
  - id: D4
    description: "36-UI-SPEC.md carries the Amendments (2026-11-24) section naming the superseded and extended rules"
    verification:
      - kind: other
        ref: "grep -c 'Amendments (2026-11-24' 36-UI-SPEC.md prints 1; grep -c prism prints 3"
        status: pass
    human_judgment: false
  - id: D5
    description: "The prism reads as a solid translucent column filling the floor cell at both ends, the active outline cap is legible over it, and width, opacity and cap look are acceptable on phone and desktop"
    verification: []
    human_judgment: true
    rationale: "Visual proportion and legibility at map scale cannot be asserted by vitest; values SHAFT_COLUMN_OPACITY and SHAFT_FAINT_FACTOR are tuned by eye in UAT"

duration: 25min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 13: Shaft prism and footprints Summary

**Shaft columns redrawn as a solid iso prism (six-vertex polygon through each stop's footprint, riding the deck planes) with an optional per-shaft footprint size sanitised to 1 by 1 on any unusable value**

## Performance

- **Duration:** about 25 min
- **Started:** 2026-11-29T22:38Z (approx)
- **Completed:** 2026-11-29T23:05Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments

- `shaftFrame` now emits a six-vertex prism (upper top, upper right, lower right, lower bottom, lower left, upper left) from the lower footprint's corner offsets placed on each end's own plane centre line; a clip column is five vertices with a flat virtual end. Active ends no longer shift a vertex. `ShaftLayer.tsx` was not touched (diff against the base marker is empty).
- `buildShaftModel` accepts `shaftSizes`; each stop's footprint is the `{w, h}` rectangle centred on its position, projected through the deck's own projection, so deck rotation applies as it does to rooms. `normalizeShaftSize` accepts only finite non-boolean sides above 0 and at most 20 and never throws; `__proto__` and `constructor` are ordinary ids.
- `36-UI-SPEC.md` has an Amendments (2026-11-24, post-execution UAT) section covering G1 to G3, G9, G10, the cell diamond definition, the per-viewer table for players and the D-13 versus D-17 bullet, with a pointer line at the top of the Shaft Geometry Contract.

## Task Commits

1. **Task 1 RED: prism tests** - `900f9d2` (test)
2. **Task 1 GREEN: prism in shaftFrame** - `1e5519e` (feat)
3. **Task 2 RED: footprint and sanitising tests** - `bf57287` (test)
4. **Task 2 GREEN: footprints and normalizeShaftSize** - `c4ac540` (feat)
5. **Task 3: UI-SPEC amendments** - `5da2043` (docs)

**Plan metadata:** recorded in the `docs(36-13): complete` commit that follows this file.

## Files Created/Modified

- `src/components/domain/encounter/geometry/shaftGeometry.ts` - prism frame, extreme corners on `ShaftEnd`, `shaftSizes` input, footprint-based `buildEnd`, rewritten header
- `src/components/domain/encounter/geometry/shaftRules.ts` - `SHAFT_SIZE_MAX_CELLS`, `DEFAULT_SHAFT_SIZE`, `normalizeShaftSize`
- `src/types/encounterMap.ts` - `ShaftSize` interface
- `src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts` - M1 to M4, M7, M15 rewritten; M17 to M21 new (101 tests now)
- `src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts` - Test S1 (pure additions; no existing line removed)
- `src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` - C2 and R7 rewritten for the prism
- `.planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-UI-SPEC.md` - amendments

## Decisions Made

- Active and ghost ends share one prism shape (consistency default from CONTEXT); `endActiveness` is used for emphasis only.
- A clip column going down uses the lower (virtual) end's footprint offsets; a virtual end is a spread copy of the real end, so they are the same shape as the real end's.
- M17 is two `it` blocks (upper layer moves, lower layer moves) under one `Test M17` describe, so the baseline of 63 grew to 65 for Task 1 (at least 64 required), and to 101 after Task 2.

## Deviations from Plan

None - plan executed exactly as written. (Test M17 was split into two `it` cases for clarity; the acceptance grep for `Test M17` still prints 1.)

## TDD Gate Compliance

**Task 1 (tracer, prism)**
- RED `900f9d2`: 11 tests failed on arrival (M1, M2, M3, M4, both M7 clip cases, M15 mid-slide, both M17 cases, C2, R7). Failures were the old four-point rectangle (`expected 4 to be 6`, `length of 5 but got 4`) and the old vertex shift (M15 points differed from the rest frame). The unchanged M7 sub-tests (no clip without the continuation, outermost layer, single stop, malformed continuations, fade) and the other M15 cases stayed green, as the plan said they would. Semantic assessment: each failing test failed on the planned geometry assertion, not on an import or fixture fault.
- GREEN `1e5519e`: all 81 tests in the two files pass, whole encounter folder 691 passed, typecheck clean.
- REFACTOR: none needed.
- Tracer gate: `<verify>` re-run end-to-end after GREEN (vitest on both files, the encounter folder, typecheck): passed, expansion continued.

**Task 2 (footprints)**
- RED `bf57287`: S1 failed throughout (the exports did not exist). In `shaftGeometry.test.ts`, M19 (all 4 cases), M20 and the `__proto__`/`constructor` case of M18 failed on the missing `shaftSizes` input. Green on arrival and expected to be: the M18 cases that feed an unusable entry (the model already ignores an unknown input, which pins the fallback), and all of M21 (validation invariants that held before and must keep holding). Semantic assessment: the M19 and M20 failures were the footprint-corner assertions (expected 3 by 2 corners, got the 1 by 1 diamond).
- GREEN `c4ac540`: encounter folder 756 passed, typecheck clean.
- REFACTOR: none needed.

**Task 3** is documentation only, so no TDD cycle.

Gate commands: `test(36-13)` commits `900f9d2`, `bf57287` precede `feat(36-13)` commits `1e5519e`, `c4ac540`.

## Issues Encountered

None.

## Verification Results

- `pnpm exec vitest run src/components/domain/encounter`: 25 files, 756 tests passed.
- `pnpm run typecheck`: clean. `pnpm run build`: succeeded (only the existing chunk-size warning).
- Baseline of `shaftGeometry.test.ts` measured at the plan start: 63 tests (matches the plan). After Task 1: 65. After Task 2: 101.
- `grep -c ACTIVENESS_FLOOR shaftGeometry.ts` prints 3 (>= 2); the pure-module import gate prints 0; `ShaftLayer.tsx` diff against the base marker prints 0; `shaftRules.test.ts` removed lines: 0.

## Constants left for UAT tuning

- `SHAFT_COLUMN_OPACITY` (0.3) and `SHAFT_FAINT_FACTOR` (0.5) in `shaftGeometry.ts`. `SHAFT_SIZE_MAX_CELLS` (20) mirrors the server cap and is not a UAT knob.

## Base marker

- Step 0 base marker value (HEAD when the plan started): `455653622d0bf5cebb2f42fd98de7af18a059265`. The marker file was deleted after this SUMMARY was written.

## Human-check result

- Task 3 `<human-check>` (rebuild, hard refresh, look at the iso prism on the Morrigan ladder and elevator, switch decks, open the player terminal): **deferred to UAT**. The build was produced (`pnpm run build` succeeded) but a human has to judge the look; this is 36-VERIFICATION human item 2.

## User Setup Required

None - no external service configuration required.

## Known Stubs

None.

## Threat Flags

None. The only new input is `shaftSizes`, covered by T-36-29 and T-36-30 (tests S1, M18).

## Next Phase Readiness

- The wire fields and `DeckStackInput.shaftSizes` that feed `buildShaftModel` (36-15, 36-16) and the `shafts:` block validation (36-17) can now plug into the model; no further changes to `ShaftLayer.tsx` are needed.
- Visual UAT of the prism is the one open item.

## Self-Check: PASSED

- Files checked on disk: shaftGeometry.ts, shaftRules.ts, encounterMap.ts, the three test files and 36-UI-SPEC.md all exist.
- Commits `900f9d2`, `1e5519e`, `bf57287`, `c4ac540`, `5da2043` are ancestors of HEAD.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-29*
