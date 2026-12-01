---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 15
subsystem: encounter-player-path
tags: [react, svg, shafts, player-wire, sanitising, gap-closure, tdd, vitest]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "hidden_shaft_stops wire (36-12), shaft_sizes wire (36-14), ShaftSize, normalizeShaftSize and shaftSizes input to buildShaftModel (36-13)"
provides:
  - "deckStackFromPayload reads location_data.map.hidden_shaft_stops into DeckStackInput.hiddenActiveStops (rebuilt to shaft, icon, position; a room key drops the entry)"
  - "sanitizeShaftSizes(raw): prototype-free, normalised shaft sizes; deckStackFromPayload reads shaft_sizes into DeckStackInput.shaftSizes"
  - "EncounterMapRenderer appends hiddenActiveStops to the active layer shaft stops and passes shaftSizes to buildShaftModel"
affects: [36-16, 36-17]
actuals:
  tokens: 14000
  tasks: 2
  commits: 4
plan_head_before: 89779b35ac934b90dd83c8bf146957de5f86aaa3
plan_head_after: 6b1f2a3222656be554356717cbb14a52e1da6f60
tech-stack:
  added: []
  patterns:
    - "Untrusted wire entries are rebuilt key by key into new objects; a forbidden key (room) drops the entry"
    - "Untrusted id-keyed maps are collected on Object.create(null) so __proto__ and constructor stay ordinary ids"
key-files:
  created: []
  modified:
    - src/types/encounterMap.ts
    - src/components/domain/encounter/geometry/deckStack.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx
key-decisions:
  - "The hidden end feeds the shaft model only: it is appended to activeShaftStops and never reaches mapData.poi or the PoiLayer, so there is no icon, popup or click target"
  - "A hidden_shaft_stops entry with a room key is dropped, not stripped: the server never sends a room there, so a room means a fault (T-36-36)"
  - "sanitizeShaftSizes stores the new {w, h} normalizeShaftSize returns, so extra keys on an entry are not carried and no object is shared with the payload"
requirements-completed: [D-13, D-23]
coverage:
  - id: F1
    description: "The player terminal draws the hidden end of a revealed shaft as a column end with caps identical to a revealed stop, with no POI node"
    requirement: "D-13"
    verification:
      - kind: integration
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx#Test H1, H3, H4"
        status: pass
    human_judgment: false
  - id: F2
    description: "hidden_shaft_stops entries are rebuilt to three keys; room, junk and non-finite or boolean coordinates are dropped; the payload is never mutated or aliased"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts#Test H2"
        status: pass
    human_judgment: false
  - id: F3
    description: "shaft_sizes is sanitised (usable entries only, prototype-free) and shapes the footprint of the caps and prism on the player terminal"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts#Test H5"
        status: pass
      - kind: integration
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx#Test H6"
        status: pass
    human_judgment: false
duration: 25min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 15: Player path reads hidden shaft ends and shaft sizes Summary

**The player terminal now draws the whole shaft the server sends, hidden end included, and with the authored footprint: `deckStackFromPayload` rebuilds `hidden_shaft_stops` to three keys and reads `shaft_sizes` through the new `sanitizeShaftSizes`, and the renderer feeds both to the shaft model without touching the PoiLayer.**

## Accomplishments

- `src/types/encounterMap.ts`: `MultiDeckMapData.hidden_shaft_stops`, `MultiDeckMapData.shaft_sizes`, `DeckStackInput.hiddenActiveStops`, `DeckStackInput.shaftSizes`.
- `deckStack.ts`: a local sanitiser rebuilds each hidden stop into a new `{shaft, icon, position: {x, y}}` (non-empty string shaft, string icon, finite non-boolean coordinates) and drops the entry on any `room` key, non-object, or unusable field; `hiddenActiveStops` is set only when one survives. Exported `sanitizeShaftSizes` copies own entries through `normalizeShaftSize` onto a prototype-free object, undefined when nothing is usable; reusable by the GM stack in 36-16.
- `EncounterMapRenderer.tsx`: `activeShaftStops` is the displayed deck's shaft POIs followed by `deckStack.hiddenActiveStops` (memo dependency added); `buildShaftModel` gets `shaftSizes: deckStack?.shaftSizes` (memo dependency added). `mapData.poi`, the PoiLayer props and POI handlers are untouched (acceptance diff gate on `PoiLayer.tsx` prints 0).
- Wire names match the frozen contracts in the 36-12 and 36-14 SUMMARYs exactly (`hidden_shaft_stops: [{shaft, icon, position}]`, `shaft_sizes: {<id>: {w, h}}`); no difference to note.

## Task Commits

1. Task 1 RED: `8b7ac58` test(36-15): RED for the hidden shaft end on the player terminal
2. Task 1 GREEN: `031ae72` feat(36-15): draw the hidden end of a revealed shaft on the player terminal
3. Task 2 RED: `6eeccac` test(36-15): RED for shaft sizes from the player payload
4. Task 2 GREEN: `6b1f2a3` feat(36-15): shaft sizes from the player payload reach the shaft model

## TDD Gate Compliance

Base marker (Step 0, `gsd-36-15-base`): `89779b35ac934b90dd83c8bf146957de5f86aaa3`. The base marker was in place and matched the ledger; HEAD at start was green for all pre-existing tests (encounter folder 25 files green on arrival after the GREEN, none red on arrival).

- Task 1 (tracer): RED `8b7ac58` failed on the planned assertions (H1: `expected [] to deeply equal ['main_ladder|a|b']`, no column because the active deck had no stop; H2 allowlist/room/junk cases: `hiddenActiveStops` undefined). Semantic assessment: the target tests executed and failed on the planned behavior, not on import or setup faults. H2's "gives no hiddenActiveStops" and H3/H4 are negative or guard cases that pass at RED by construction. GREEN `031ae72` passes. Tracer gate: automated-only verify re-run end to end (vitest encounter folder 763 passed, typecheck exit 0), then expansion.
- Task 2: RED `6eeccac` failed on the planned assertions (H5: `sanitizeShaftSizes is not a function`, `shaftSizes` undefined; H6: cap x values did not match the projected 3 by 2 rectangle). Semantic assessment: H6 failed on the footprint assertion for the intended reason. GREEN `6b1f2a3` passes. No REFACTOR commit (none needed).
- The `gsd_run check tdd-red-evidence` classifier was not run (workflow.tdd_mode record files not produced); RED evidence is the vitest assertion output described above.

## Deviations from Plan

None in behavior. Process notes:

- The H6 mount test compares geometry to two decimals, not six: the shaft layer writes `points` rounded to three decimals, so a six-digit comparison could never pass. This is a test tolerance choice, not a source change.
- To keep the Task 1 and Task 2 RED/GREEN commits separate, the H5 and H6 tests and the `shaft_sizes`/`shaftSizes` types were held back from Task 1's commits and added in Task 2's.

**Total deviations:** 0 auto-fixed.

## Known Stubs

None.

## Threat Flags

None. No new endpoint, auth path or file access; the two wire fields are covered by T-36-36 and T-36-37 in the plan.

## Verification

- `pnpm exec vitest run` : 34 files, 923 tests passed.
- `pnpm run typecheck`: exit 0.
- `pnpm run build`: succeeded.
- Acceptance greps: `hidden_shaft_stops` in types 2 and deckStack 4; `hiddenActiveStops` in the renderer 3; `shaftSizes` in the renderer 2; `shaft_sizes` in deckStack 3; `normalizeShaftSize` in deckStack 3; Test H1 to H4 count 7 (at least 4); Test H5 and H6 count 5 (at least 2); PoiLayer diff 0.

## Next Phase Readiness

Ready for 36-16: the GM stack can call `sanitizeShaftSizes` from `deckStack.ts` to supply `shaftSizes`, and Test H4 pins that `buildGmDeckStack` carries no `hiddenActiveStops`.

## Self-Check: PASSED

All five modified files exist; commits 8b7ac58, 031ae72, 6eeccac and 6b1f2a3 are ancestors of HEAD.
