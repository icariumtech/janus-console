---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 06
subsystem: encounter-map
tags: [typescript, react, svg, iso-projection, tdd, shafts, fog, validation]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-01 tracer model and ShaftLayer, 36-03 shaft_continuations wire key, 36-05 shaftRules mirror (validateShafts, shaftKind)"
provides:
  - "MultiDeckMapData.shaft_continuations and DeckStackInput.shaftContinuations (ShaftDirection, ShaftContinuation), mapped by deckStackFromPayload with malformed entries dropped"
  - "Gated buildShaftModel: sanitising, validateShafts over in-window stops, player fog, GM dim (SHAFT_DIM_FACTOR 0.3), colliding-room rule, top-down none"
  - "ShaftLayerInput.slot, ShaftEnd/ShaftColumn/ShaftCap.dim, BuildShaftModelInput isGM, isRoomVisible, collidingRoomIds"
  - "Renderer passes the viewer inputs; the converted active deck in layerDecks carries its shaft stops"
affects: [36-07, 36-08, 36-09, 36-10]

actuals:
  tokens: 8782
  tasks: 3
  commits: 6

tech-stack:
  added: []
  patterns:
    - "Client gate mirrors PoiLayer: a player drops a hidden-room stop, the GM keeps it at x0.3"
    - "Model sits on the render path and is total: sanitise, gate, validate, and return the empty model on any failure"

key-files:
  created:
    - src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts
  modified:
    - src/types/encounterMap.ts
    - src/components/domain/encounter/geometry/deckStack.ts
    - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
    - src/components/domain/encounter/geometry/shaftGeometry.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx

key-decisions:
  - "A stop whose room is present but not a string is dropped (fail closed), since the fog cannot be applied to it; null and undefined rooms read as no room"
  - "Stops with unusable coordinates are dropped during sanitising, before validateShafts, as the plan specifies; a three-stop shaft with one bad stop therefore draws from the two good ones, whereas the server rule set would flag it. Accepted: server-built payloads never carry such a stop"
  - "ShaftLayerInput carries slot; the active layer is slot 0 and not exiting, the only layer that keeps a stop in a colliding room (D-22)"
  - "A dim column is one with either end dim; a dim cap is one whose own end is dim; the frame multiplies both solid and outline cap opacities and the column fill by 0.3"
  - "buildShaftModel wraps its work in try/catch and returns EMPTY_SHAFT_MODEL on failure so a hostile payload cannot blank the map (T-36-14)"

patterns-established:
  - "Duplicate layer keys are ignored after the first (a duplicate React key would already be a bug)"

requirements-completed: [D-02, D-03, D-04, D-08, D-11, D-13, D-14]

coverage:
  - id: D1
    description: "The continuation list travels from the payload into the stack input with malformed entries dropped and the key omitted when empty"
    requirement: "D-04"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts#Test K1, Test K2, Test K3"
        status: pass
    human_judgment: false
  - id: D2
    description: "The model draws a shaft only when the shared rule set accepts its in-window stops: single, misaligned, mixed-kind, duplicate-per-deck and non-ladder-icon shafts draw nothing; top-down draws nothing"
    requirement: "D-02"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M8, Test M10"
        status: pass
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test R3"
        status: pass
    human_judgment: false
  - id: D3
    description: "A player never receives a stop in a hidden room (the shaft reads as a faint pass-through); the GM sees it at x0.3, column and cap; colliding-room stops survive only on the current active layer (D-13, D-22)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M11, Test M12, Test M13"
        status: pass
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test R1, Test R2, Test R4"
        status: pass
    human_judgment: false
  - id: D4
    description: "Malformed layers, stops and unit sizes never throw and produce no non-finite geometry; the model is pure and deterministic (T-36-14)"
    requirement: "D-11"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts#Test M14, Test M16"
        status: pass
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test R5, Test R6"
        status: pass
    human_judgment: false
  - id: D5
    description: "The 0.3 dim and the faint pass-through look right on the real map in the GM and player views"
    requirement: "D-13"
    verification: []
    human_judgment: true
    rationale: "Opacity values are UAT-tunable starting values (UI-SPEC); only a human eye on the rendered map can judge them. Deferred to end-of-phase verification."

duration: 6min
completed: 2026-11-23
status: complete
plan_head_before: aafe41997d1f097450d63ae71aa02a3fe9cc2df9
plan_head_after: b87187fa359f87e3fd873f28b48080a8f8872b4c
commits: 6
---

# Phase 36 Plan 06: Gated Shaft Model Summary

**The pure shaft model now sanitises its layers and stops, validates the in-window stops with the shared `validateShafts` rules, hides a hidden-room stop from players (GM sees it at x0.3), drops colliding-room stops off the active layer, and draws nothing in top-down; the continuation list rides the payload into `DeckStackInput.shaftContinuations`.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-11-23T21:53:45Z
- **Completed:** 2026-11-23T22:00:01Z
- **Tasks:** 3 (each RED then GREEN)
- **Files modified:** 7 (1 created, 6 modified)
- **Verification:** `pnpm exec vitest run` 32 files, 791 tests pass (baseline 736 plus 55 new: 3 K, 42 M, 8 R and control cases, plus the earlier count); `pnpm run typecheck` clean.

## Accomplishments

- `ShaftContinuation`, `ShaftDirection`, `MultiDeckMapData.shaft_continuations` and `DeckStackInput.shaftContinuations` added; `deckStackFromPayload` keeps only objects with a non-empty string `shaft` and a direction of exactly `up` or `down`, copies each into a new object, and omits the key when nothing survives. Ready for the clip column in 36-10 and the GM supply in 36-09.
- `buildShaftModel` is total and gated: sanitise (unit size to 40, rotation and level to 0, array and object guards, finite non-boolean coordinates, string ids), apply the fog and collision gates, then `validateShafts` over `{id: layer.key, level, poi}`; the kind comes from its report. The tracer's local kind helper is gone.
- `shaftFrame` multiplies a dim column and a dim cap by `SHAFT_DIM_FACTOR` (0.3), exported.
- The renderer passes `isGM`, `isRoomVisible` and `collidingRoomIds`, passes each layer's `slot`, and shares one `activeShaftStops` list between the active shaft layer and the converted active deck in `layerDecks` (so an exiting previous-active layer keeps its stops for 36-08 and 36-10).

## Task Commits

1. **Task 1: continuation wire type and mapping** - RED `9579637` (test), GREEN `65bf9eb` (feat)
2. **Task 2: gated shaft model** - RED `78ce8f0` (test), GREEN `fbdefe1` (feat)
3. **Task 3: renderer viewer inputs** - RED `3f5f8f4` (test), GREEN `b87187f` (feat)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `9579637` test(36-06) | `65bf9eb` feat(36-06) | `RED_EVIDENCE_OK` (vitest tap-flat) for Test K1. Semantic assessment: K1 and K3 failed on assertions about the missing `shaftContinuations` mapping (value undefined); K2 (key absent for empty or non-array lists) passed on arrival as a pin, since no mapping existed. |
| 2 | `78ce8f0` test(36-06) | `fbdefe1` feat(36-06) | `RED_EVIDENCE_OK` for Test M11 (hidden-room active stop). Semantic assessment: the tracer has no gate, so 23 of 42 tests failed on planned assertions (validation of misaligned, mixed-kind and duplicate shafts, player fog, GM dim and the missing `SHAFT_DIM_FACTOR`, colliding rooms, non-array layers, unit-size and rotation fallbacks). The 19 passing tests are positive controls and pins green on arrival: the aligned draw, level order, elevator kind, single stop, non-ladder and prefix icons, M10 top-down, the no-predicate and visible-room cases, the active-layer collision keep, string, null and undefined stops, and M16 purity. |
| 3 | `3f5f8f4` test(36-06) | `b87187f` feat(36-06) | `RED_EVIDENCE_OK` for Test R1. Semantic assessment: R1, R2 and R4 failed on planned assertions because the renderer passed no viewer inputs. R3, R5, R6 and the visible-room control passed on arrival, because the Task 2 model already validates and sanitises (R3 and R5 are renderer-level pins of those rules; R6 pins the existing mount order). |

No REFACTOR commit was needed. RED records live under `.gsd/tdd-evidence/36-06/` (self-ignoring, not committed). The vitest `tap-flat` diagnostic blocks were removed from the record's `output`, as in 36-05; the full raw output is kept beside it.

## Files Created/Modified

- `src/types/encounterMap.ts` - `ShaftDirection`, `ShaftContinuation`, the two optional continuation fields
- `src/components/domain/encounter/geometry/deckStack.ts` - `deckStackFromPayload` continuation mapping
- `src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` - Tests K1-K3
- `src/components/domain/encounter/geometry/shaftGeometry.ts` - gated model, `slot`, `dim` flags, `SHAFT_DIM_FACTOR`, dim in `shaftFrame`
- `src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts` - new: M8, M10-M14, M16 and controls (42 tests)
- `src/components/domain/encounter/EncounterMapRenderer.tsx` - viewer inputs, `slot`, `activeShaftStops`, converted active deck `poi`
- `src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` - R1-R6 and a visible-room control

## Decisions Made

See `key-decisions`. Two worth repeating for 36-08, 36-09 and 36-10: `ShaftLayerInput.slot` is now required, and an exiting layer is told apart from the active one by `exiting`, never by slot alone (an exiting previous-active layer still carries slot 0).

## Deviations from Plan

### Plan-adjacent choices (no rule triggered)

- **`slot` on `ShaftLayerInput`.** The plan's fixtures describe layers as `{key, slot, level, ...}` and the collision rule needs "slot 0 and not exiting", but the 36-01 interface had no `slot`. It was added as a required field, and the renderer passes `layer.slot` in the Task 2 GREEN commit so typecheck stays green there.
- **Non-string `room` fails closed.** The plan says "optional string room"; a stop with a present non-string room is dropped (a stop with null or undefined room reads as roomless), because the fog cannot be applied to it.
- **Try/catch around the model.** Not in the plan; it makes "never throws" hold even if a caller-supplied predicate throws.
- **Extra tests** beyond the plan list: positive controls, level-order and pass-over, one-cell tolerance equality, flagged shaft not hiding a drawable one, GM colliding ghost, duplicate-layer key handling is by construction only, visible-room renderer control.
- **Test R5 and R6 and the model's Task 2 gate** passed on arrival in Task 3 because the model was already gated; they remain as pins.
- **Environment:** the plan-level `pnpm exec vitest run src/components/domain/encounter` and the full suite both pass; the Django suite was not touched (no backend change in this plan).

**Total deviations:** 0 auto-fixed. **Impact:** none on shipped behaviour.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None. T-36-13 (hidden-room stop drawn for a player) is mitigated and pinned by M11, M12, R1 and R2; T-36-14 (malformed ghost or active POI data) by M14 and R5; T-36-SC-06: no packages were installed.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 36-07 and 36-10 (wave 5). `shaftContinuations` is on the stack input for the clip column; `validateShafts` runs on the in-window stops only (the shaft is validated by its revealed in-window stops, consistent with the server). Pass-through geometry, emphasis order and the window clip are still 36-10's, and the timeline writer is 36-08's.

## Self-Check: PASSED

- Created file exists: `shaftGeometry.test.ts`; modified files present and exercised by the passing suites.
- Commits `9579637`, `65bf9eb`, `78ce8f0`, `fbdefe1`, `3f5f8f4`, `b87187f` are ancestors of HEAD; `git rev-list --count` from the plan base prints 6; gate log shows 3 `test(36-06)` and 3 `feat(36-06)` commits.
- Acceptance checks: `ShaftContinuation` 3 occurrences, `shaftContinuations` 3 in deckStack.ts, `validateShafts` 2, `SHAFT_DIM_FACTOR` 5, one `export function buildShaftModel`, no React, GSAP or mapColors import in the model, `isRoomVisible` 11 in the renderer, `Test R[1-6]` 6 lines.
- `pnpm exec vitest run` 791 tests pass; `pnpm run typecheck` exits 0.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
