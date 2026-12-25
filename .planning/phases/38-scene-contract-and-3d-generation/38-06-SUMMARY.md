---
phase: 38-scene-contract-and-3d-generation
plan: 06
subsystem: ui
tags: [react-three-fiber, three, hologram, vitest, tdd, dev-switch, scene-model]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 01 dev_3d on the active view and the base_alpha payload fixture; plan 03 scene model, player adapter and room slab and outline generators
provides:
  - hologramStyle.ts shared dim rule (HIDDEN_ROOM_DIM, OTHER_DECK_DIM, nodeDim) and the hull_cap style
  - HologramCanvas shared canvas shell (camera, orbit rig, bloom, error boundary, caption) extracted from ShipHologramView
  - GeneratedShip first per-node generated renderer (room slabs and outlines)
  - dev-gated generated-ship branch in the player EncounterView and the dev_3d pass-through in SharedConsole
affects: [38-07 shape, plate and hull generators, 38-08 door bars, 38-10 viewer-aware model, 38-11 generated-ship renderer, 38-12 surfaces]

actuals:
  tokens: 8050
  tasks: 3
  commits: 5

plan_head_before: b40905570f3d2546229de5f119d915fe00542dcd
plan_head_after: 4358385b7aec4041415bb6d58a84b601e7200e37

tech-stack:
  added: []
  patterns:
    - "One shared canvas shell (HologramCanvas) hosts both the glb and the generated renderer as R3F children"
    - "Generated geometry memoised on the model content key string, never on object identity; fog, dim and door status updated in place in an effect"
    - "Content-memoised wrapper (GeneratedHologram) so polling re-renders do not rebuild the bloom EffectComposer pass"

key-files:
  created:
    - src/components/domain/hologram/HologramCanvas.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
  modified:
    - src/components/domain/hologram/hologramStyle.ts
    - src/components/domain/hologram/ShipHologram.tsx
    - src/components/domain/hologram/ShipHologramView.tsx
    - src/components/domain/hologram/__tests__/hologramStyle.test.ts
    - src/components/domain/ship3d/GeneratedShip.tsx
    - src/components/domain/encounter/EncounterView.tsx
    - src/entries/SharedConsole.tsx

key-decisions:
  - "HologramCanvas gets one prop beyond the plan list, overlay, so ShipHologramView keeps its DOM loading line inside the same error boundary as before"
  - "The generated branch uses the same effective room visibility as the 2D map: the live GM roomVisibility prop, else the payload's map.room_visibility"
  - "A model build that throws is caught in the EncounterView memo, logged with console.error and treated as no model, so a bad payload falls back to the 2D map instead of crashing the display"
  - "GeneratedHologram is memoised with a content comparator (model key, rotation, label, deck, shallow visibility and door status) because the model object is rebuilt on every poll"

patterns-established:
  - "Dev-gated 3D branch: dev3d && map view && no model_url && model has nodes; every other case leaves the 2D branch as the only content"

requirements-completed: []

coverage:
  - id: D1
    description: "Shared dim rule (0.22, 0.3, combined) lives once in hologramStyle.ts and ShipHologram imports it; hull_cap style teal, fill 0.02, edge 0; existing style results unchanged"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/hologramStyle.test.ts#nodeDim, hull_cap style"
        status: pass
    human_judgment: false
  - id: D2
    description: "Shared HologramCanvas shell extracted; ShipHologramView is a thin memo wrapper with the same camera, bloom, error boundary and caption"
    requirement: "GEN-01"
    verification:
      - kind: other
        ref: "pnpm run typecheck; pnpm vitest run src/components/domain/hologram; pnpm run build"
        status: pass
    human_judgment: true
    rationale: "Camera, bloom and caption fidelity of the glb view needs a human look in a real WebGL browser on a glb map (plan Task 2 human-check)"
  - id: D3
    description: "Player display of base_alpha shows its room slabs as a hologram captioned '<name> · 3D PREVIEW (DEV)' with the dev switch on; with it off the 2D map shows and no canvas mounts; empty, no-centre, faulted and model_url cases never mount the canvas"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx"
        status: pass
    human_judgment: true
    rationale: "The mocked canvas proves the branch logic, not the WebGL render of the five room slabs; a human must view base_alpha on a player display with JANUS_DEV_3D=True (plan Task 3 human-check)"

duration: 4min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 06: Shared canvas and dev-gated tracer mount Summary

**Shared dim rule and hull cap style, a reusable `HologramCanvas` shell extracted from `ShipHologramView`, and the first `GeneratedShip` (room slabs and outlines) mounted on the player encounter display behind `dev_3d`, completing the end-to-end tracer.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-03T19:29:22Z
- **Completed:** 2026-12-03T19:33:55Z
- **Tasks:** 3 (2 TDD, 1 refactor extraction)
- **Files modified:** 9 (2 created, 7 modified; 520 insertions, 65 deletions)

## Accomplishments

- `hologramStyle.ts` now exports `HIDDEN_ROOM_DIM` (0.22), `OTHER_DECK_DIM` (0.3) and `nodeDim({revealed, otherDeck})`; `ShipHologram.tsx` imports them and calls `nodeDim` where the dim product was computed, so glb and generated renderers dim identically. `styleFor` has a `hull_cap` case (teal, fill 0.02, edge 0) and every existing result is unchanged.
- `HologramCanvas` hosts the Canvas, camera, `OrbitControls`, bloom (stable module-level `BLOOM`), the exported `HologramErrorBoundary` and the caption; `ShipHologramView` is a memo wrapper adding its `LoadingLine` and `Suspense`. The glb url stays the `resetKey`.
- `GeneratedShip` builds one slab mesh and one outline per room node once per `model.key`, applies `styleFor`, `isRevealed` and `nodeDim` in an effect, disposes on key change and unmount, rotates the ship root by `shipRootRotationY(model.rotationDeg)`, and has no event handlers.
- Player `EncounterView` takes `dev3d`; with it on, a map with no `model_url` and at least one model node renders `HologramCanvas` around `GeneratedShip` captioned `<name> · 3D PREVIEW (DEV)`, and the 2D map is hidden only then. `SharedConsole` passes `dev3d={!!activeView?.dev_3d}`.

## Task Commits

1. **Task 1 RED:** `1b9496b` test(38-06): failing tests for the shared dim rule and the hull cap style
2. **Task 1 GREEN:** `73f7456` feat(38-06): share the hologram dim rule and add the hull cap style
3. **Task 2:** `64e6340` refactor(38-06): extract the shared HologramCanvas shell from ShipHologramView
4. **Task 3 RED:** `26cdd5c` test(38-06): failing tests for the dev-gated generated ship on the player display
5. **Task 3 GREEN:** `4358385` feat(38-06): render the generated ship on the player display behind the dev switch

**Plan metadata:** the docs commit that adds this SUMMARY with STATE.md and ROADMAP.md.

## Files Created/Modified

- `src/components/domain/hologram/hologramStyle.ts` - dim constants, `nodeDim`, `hull_cap` style
- `src/components/domain/hologram/ShipHologram.tsx` - imports the shared dim rule
- `src/components/domain/hologram/HologramCanvas.tsx` - shared canvas shell and error boundary
- `src/components/domain/hologram/ShipHologramView.tsx` - thin memo wrapper over HologramCanvas
- `src/components/domain/hologram/__tests__/hologramStyle.test.ts` - 7 new cases (14 total)
- `src/components/domain/ship3d/GeneratedShip.tsx` - per-node generated room renderer
- `src/components/domain/encounter/EncounterView.tsx` - `dev3d` prop, `model_settings` field, generated branch, memoised wrapper
- `src/entries/SharedConsole.tsx` - `dev_3d` on `ActiveView`, `dev3d` pass-through
- `src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx` - 7 tests over the committed base_alpha fixture with mocked WebGL pieces

## Decisions Made

See `key-decisions` above. Seams the later plans extend: the `GeneratedShip` node loop (doors, plates, hull shells), the `hull_cap` style (plan 07), and `GeneratedHologram` in `EncounterView` (plan 12 gates the legacy glb branch on the same switch).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Catch a throwing model build in EncounterView**
- **Found during:** Task 3
- **Issue:** `buildSceneModel` runs in `useMemo` during render, outside the canvas error boundary, so a throw on a malformed payload would take down the whole player display.
- **Fix:** wrapped the build in try/catch, `console.error`, and return no model so the 2D map shows (the empty and faulted cases already do the same).
- **Files modified:** `src/components/domain/encounter/EncounterView.tsx`
- **Committed in:** `4358385`

**2. [Rule 3 - Blocking] Added an `overlay` prop to HologramCanvas**
- **Found during:** Task 2
- **Issue:** `LoadingLine` is DOM, must sit next to the Canvas inside the error boundary, and the plan's prop list (`resetKey`, `children`, `bloom`, `autoRotate`, `label`) has no slot for it; `children` mount inside the R3F Canvas.
- **Fix:** optional `overlay?: ReactNode` rendered after the Canvas inside the boundary; visible behaviour of the glb view is unchanged.
- **Files modified:** `src/components/domain/hologram/HologramCanvas.tsx`, `ShipHologramView.tsx`
- **Committed in:** `64e6340`

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 blocking)
**Impact on plan:** both are small and keep the planned behaviour; no scope creep.

## TDD Gate Compliance

- **Task 1 RED:** temporary stubs (constants 0, `nodeDim` returning 1) so the tests fail on assertions. Target `hull_cap style (D-06) > draws the cap faint: fill 0.02` failed on `expected undefined to be 0.02`; `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` using a `tap-flat` single-target run. The first record (a `toEqual` object diff) was rejected as non-TAP because of the multi-line `expected`, so the target assertion was made scalar. Semantic assessment: the target ran and failed on the planned assertion because `styleFor` returned null for `hull_cap`.
- **Task 1 GREEN:** 14 hologram tests pass (7 before), typecheck exits 0.
- **Task 2:** a pure extraction with no behaviour change, committed as `refactor`; covered by the existing hologram tests, typecheck and a clean production build, with no new test (per plan, no `tdd="true"`).
- **Task 3 RED:** stub `GeneratedShip` so the module mock resolves. Target `EncounterView dev3d branch > mounts the shared canvas once, captioned, and hides the 2D map with the switch on` failed on `expected  to have a length of 1 but got +0`; `RED_EVIDENCE_OK`. The six negative-path tests pass before and after, as guards. Semantic assessment: `EncounterView` had no dev3d branch.
- **Task 3 GREEN:** 7 dev3d tests pass; `pnpm vitest run src/components/domain src/components/gm` 1213 pass; full suite 1256 pass; typecheck and `pnpm run build` succeed.
- No REFACTOR commits beyond Task 2.

## Issues Encountered

- `.venv/bin/ruff` is not installed, so ruff was skipped; this plan changes TypeScript only.
- The Task 2 and Task 3 `<human-check>` items (real WebGL render of the glb view and of the five base_alpha room slabs, with `JANUS_DEV_3D=True`, and the switch-off check) need a browser; under `human_verify_mode: end-of-phase` they are left for the phase verifier. The build was run (`pnpm run build` succeeds), but no browser was driven.
- `requirements.ready-ids` reports GEN-01 as blocked (sibling plans 07, 08, 10, 11 and 12 also declare it), so it was not marked complete here.

## Known Stubs

None. The RED stubs in `hologramStyle.ts` and `GeneratedShip.tsx` were replaced in the GREEN commits. `GeneratedShip` draws rooms only by design; doors, deck plates and hull shells are plans 07, 08 and 11.

## Threat Flags

None. T-38-26 (canvas extraction regressing the glb view) is mitigated: the memo wrapper and the stable `BLOOM` object are kept, typecheck, hologram tests and the production build pass, and the dev3d test covers the switch-off case. The glb human check remains. T-38-SC: no package was installed.

## User Setup Required

None - no external service configuration required. To see the generated ship, run the server with `JANUS_DEV_3D=True`, `pnpm run build`, and hard refresh.

## Next Phase Readiness

- Ready for plan 07 (shape, plate and hull generators) and plan 08 (door bars): both widen the `GeneratedShip` node loop and the style table without changing these seams.
- Plan 12 must gate the legacy glb hologram branch on the same dev switch (D-15); until then a map with `model_url` and the old GM toggle behaves as before.

## Self-Check: PASSED

Created files exist (`HologramCanvas.tsx`, `EncounterView.dev3d.test.tsx`); commits 1b9496b, 73f7456, 64e6340, 26cdd5c and 4358385 are ancestors of HEAD.

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
