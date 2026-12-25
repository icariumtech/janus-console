---
phase: 41-map-surfaces-on-3d
plan: 08
subsystem: webgl-budget-verification
tags: [vitest, webgl, draw-call-budget, parity, device-check, tdd]
status: complete

requires:
  - phase: 41-map-surfaces-on-3d
    provides: "plans 02 to 04: the lease module, useWebGLLease and useCanvasOccupancy, ShipMapSurface, shipSceneInput and shipOverlayInput"
  - phase: 41-map-surfaces-on-3d
    provides: "plans 05 to 07: the three surfaces wired and counted toward the cap"
provides:
  - "surfaceBudget.test.tsx: the cross-surface WebGL context budget with the real lease module and the real ShipMapSurface"
  - "shipSurfaceDrawBudget.test.ts: the 150 draw-call phone budget held on the S1, S2 and S3 deck content, on the real demeter and cronus decks"
  - "PARITY.md rows 43 to 47 and three glb checklist lines for Phase 41, all pending"
  - "41-DEVICE-CHECK.md: the iPad and phone run sheet with seven checks (D-03)"
affects: [41 end-of-phase UAT and verification, Phase 44 glb parity gate]

actuals:
  tokens: 7400
  tasks: 3
  commits: 3
plan_head_before: 04b0721c86fe0668ad5c50a76031f804a81781fa
plan_head_after: 4954698054429552e30099e158fc0fa8967d721a

tech-stack:
  added: []
  patterns:
    - "Star maps and the tactical canvas are stood in by a component calling useCanvasOccupancy(true), so a budget test counts them without WebGL"
    - "Fake timers installed and never advanced prove a release is synchronous rather than waiting on R3F's 500 ms teardown"
    - "Draw-call budget measured through the surface adapters (shipSceneInput, shipOverlayInput, gmSceneInput, gmOverlayInput), never playerSceneInput directly"

key-files:
  created:
    - src/components/domain/ship3d/surface/__tests__/surfaceBudget.test.tsx
    - src/components/domain/ship3d/scene/__tests__/shipSurfaceDrawBudget.test.ts
    - .planning/phases/41-map-surfaces-on-3d/41-DEVICE-CHECK.md
  modified:
    - .planning/PARITY.md

key-decisions:
  - "No production code changed: the RED step found no defect in plans 02 to 07, so nothing is returned to an owning plan as a gap-closure fix"
  - "DRAW_CALL_BUDGET stays at 150: the measured counts leave a wide margin (15, 24 and a 48 crossfade peak)"
  - "Rows 43 to 47 stay pending: they move to done only when the end-of-phase UAT records a pass on the device checks"

patterns-established:
  - "A page-level budget test mounts surfaces in separate roots so several surfaces and stand-in canvases are live at once"

requirements-completed: [SURF-01, SURF-02, SURF-03, SURF-04]

coverage:
  - id: D1
    description: "Across mount, unmount, refusal and context loss the live canvas count stays within the cap of 3 and returns to its prior value after every unmount with the timers frozen; a fourth surface shows the 2D map with one warn and the retry happens on the next mount only"
    requirement: "SURF-04"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/surface/__tests__/surfaceBudget.test.tsx"
        status: pass
    human_judgment: false
  - id: D2
    description: "The ship deck content S1, S2 and S3 build, plus its overlay with vents shown, stays within 150 draw calls on the largest real demeter and cronus decks, and the two-deck S2 crossfade peak stays within 150"
    requirement: "SURF-04"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shipSurfaceDrawBudget.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "PARITY.md carries rows 43 to 47 (all pending, no thumbnail row) and the three Phase 41 glb lines"
    requirement: "SURF-04"
    verification:
      - kind: command
        ref: "grep -c '^| 4[3-7] |' .planning/PARITY.md prints 5; grep -c 'Phase 41' prints 8"
        status: pass
    human_judgment: false
  - id: D4
    description: "Real iPad and phone behaviour: no lost canvas across cycling, the synchronous release running before R3F's teardown (A2), panel legibility and tappability over the live STATUS map, star-map back-navigation focus and the set-location snap"
    requirement: "SURF-04"
    verification: []
    human_judgment: true
    rationale: "WebGL context exhaustion, touch gestures versus page scroll and legibility on real hardware cannot be reproduced in jsdom; the seven checks are in 41-DEVICE-CHECK.md and the Task 3 human-check blocks, harvested into the end-of-phase UAT (D-03)"
---

# Phase 41 Plan 08: Cross-surface WebGL and draw-call budget Summary

**The page budget is pinned in automated tests (3 live contexts, synchronous release, one-warn fallback, 150 phone draw calls on S1, S2 and S3 deck content), the parity checklist names every migrated surface, and the iPad and phone run is queued as a seven-check sheet.**

## Performance

- **Duration:** about 12 min
- **Completed:** 2026-12-16
- **Tasks:** 3 (one tracer test task, two documentation tasks)
- **Files:** 2 test files and 1 run sheet created, PARITY.md extended

## Accomplishments

- `surfaceBudget.test.tsx` (6 tests) drives the real `ShipMapSurface`, the real lease module and the real `useCanvasOccupancy` hook, with a `Ship3DView` stub and small canvas stand-ins for the star maps and the tactical map:
  - 20 mount and unmount cycles of one bridge surface read 0 after every unmount and never above 1 inside a cycle, with fake timers installed and never advanced.
  - The GM ENCOUNTER combination (tactical stand-in plus the preview surface) reads 2, then 1, then 0 as each closes.
  - A 20 cycle tab switch between a status surface and a star-map stand-in, beside one resident canvas, never reads above 2.
  - A star-map transition (two canvases) plus one surface reads 3 and a fourth surface shows its 2D map.
  - With three leases held a surface shows its fallback with exactly one console.warn and takes no lease; a lease freed while it stays mounted does not flip it to 3D (no retry loop), and the next mount is granted.
  - A context-lost callback shows the 2D map, drops the count by one, and the next mount is granted.
- `shipSurfaceDrawBudget.test.ts` (5 tests) measures the encounter content plus the overlay (vents shown) through the real adapters:
  - S1 and S2 (player viewer) via `shipSceneInput` and `shipOverlayInput` on a payload-shaped `ship_deck_data` built from the real deck: demeter deck_a **15** draw calls (overlay 2), cronus largest deck (deck_b) **24** (overlay 3), against a budget of 150; every room of the deck is drawn (D-08).
  - S3 (GM viewer) via `gmSceneInput` and `gmOverlayInput`: demeter deck_a **15**, cronus deck_b **24**.
  - S2 deck-nav crossfade peak: the two largest cronus decks (deck_b and deck_c) sum to **48**.
  - Each assertion message carries the surface, ship, deck and measured count; a floor of 6 stops a builder that draws nothing from passing.
- `.planning/PARITY.md` gained rows 43 to 47 (GM BRIDGE ship tab, STATUS map, GM map preview, star-map canvases, context budget), all Owner Phase 41 and Status pending, no thumbnail row, plus the three Phase 41 lines at the end of the glb ship parity checklist. Wording is copied from the UI-SPEC Parity Checklist Seed; no existing row or line was edited.
- `41-DEVICE-CHECK.md` is the run sheet: the setup (commit, build result, `JANUS_DEV_3D=True`, data needs, hard refresh note) and Check 1 to Check 7 with empty results tables. The production build (`pnpm run build`) succeeded and `pnpm run typecheck` exits 0.

## Task Commits

1. **Task 1: Tracer, the page budget** - `4a5a177` (test)
2. **Task 2: PARITY.md rows 43 to 47 and glb lines** - `63c752b` (docs)
3. **Task 3: Device run sheet** - `4954698` (docs)

## Decisions Made

- No production code changed. The tests are verification of plans 02 to 07 and passed against them.
- The budget constant is untouched: the measured counts are 15, 24 and 48 against 150.
- The device acceptance stays open; rows 43 to 47 stay `pending` until the UAT records a pass.

## Deviations from Plan

None - plan executed exactly as written.

The plan expected a possible defect in plans 02 to 04 from the RED step. None was found, as the plan anticipated for the passing case.

## TDD Gate Compliance

This is an `execute` plan whose Task 1 is a `tdd="true"` tracer that verifies already-built behaviour, so no GREEN implementation commit exists by design.

- **RED:** both new suites passed on their first run (6 and 5 tests). Per the tracer rule this is an expected "unexpected green": the behaviour exists from plans 02 to 07 and nothing was left to implement. To prove the surfaceBudget tests are not vacuous, `release()` in `webglLease.ts` was temporarily deferred by a 500 ms timer: all 6 tests failed, and the file was restored byte for byte (`git status` clean for it). The draw-call test was likewise forced to fail by temporarily lowering the bound to 1, which printed the measured counts above, then restored.
- **Commit shape:** one `test(41-08)` commit, no `feat` or `fix` commit, since no production change was needed.

## Issues Encountered

- Typecheck flagged `ship.listing.manifest` as possibly undefined in the new draw-budget test. Fixed in the same task by passing the slug explicitly and reading the shared hull from `ship.shared`; typecheck then exited 0.

## Authentication Gates

None.

## Known Stubs

None. The three new files contain no placeholder data wired to the UI.

## Threat Flags

None. No network, auth or schema surface was added; the plan changes tests and planning documents only.

## Verification

- `pnpm vitest run src/components/domain/ship3d/surface/__tests__/surfaceBudget.test.tsx src/components/domain/ship3d/scene/__tests__/shipSurfaceDrawBudget.test.ts`: 11 passed.
- `pnpm vitest run src/components/domain/ship3d src/components/gm src/components/domain/dashboard src/components/domain/maps src/components/domain/hologram`: 121 files, 1839 tests passed (includes `drawBudget.test.ts` and `drawBudgetPhase40.test.ts`).
- `pnpm run typecheck`: exit 0. `pnpm run build`: success.
- Acceptance greps: `DRAW_CALL_BUDGET` 7 lines, `shipSceneInput` 5, `gmSceneInput` 4, PARITY rows 43 to 47 count 5 all ending in `pending`, `Phase 41` 8 lines, `## Check` count 7.

## Open items for the end-of-phase UAT (device checklist)

The seven `<human-check>` blocks of Task 3 are open and are recorded in `41-DEVICE-CHECK.md`. Items carried from plans 02 to 07:

1. iPad cycling of SHIP VIEW and MAP MIRROR with reloads (Check 1).
2. iPad Map Preview open and close beside the tactical canvas (Check 2; plan 07, parity row 45).
3. iPad STATUS and MAP tab cycling, and the star-map back-navigation camera focus after remount (Check 3; plan 03).
4. iPad STATUS map gestures, no page scroll, panel legibility and tappability, deck nav crossfade, RESET VIEW (Check 4; plans 04 to 06, T-41-23).
5. Phone run on the GM console only (Check 5; `/terminal/` is never tested at phone size).
6. Set-location snap and routine refresh (Check 6; D-06).
7. No too-many-contexts warning, confirming the synchronous release runs before R3F's teardown (Check 7; plan 02, assumption A2).

## Next Phase Readiness

Phase 41 code and automated verification are complete. What remains is the human device run (the seven checks) and the verifier's end-of-phase UAT; rows 43 to 47 move to `done` only after it passes.

## Self-Check: PASSED

- FOUND: `src/components/domain/ship3d/surface/__tests__/surfaceBudget.test.tsx`
- FOUND: `src/components/domain/ship3d/scene/__tests__/shipSurfaceDrawBudget.test.ts`
- FOUND: `.planning/phases/41-map-surfaces-on-3d/41-DEVICE-CHECK.md`
- FOUND commits: 4a5a177, 63c752b, 4954698
