---
phase: 38-scene-contract-and-3d-generation
plan: 11
subsystem: ui
tags: [react-three-fiber, three, hologram, generated-ship, fault-gate, error-boundary, vitest, tdd]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 06 shared HologramCanvas and dim rule, plans 07 and 08 room, door, plate and hull generators, plan 10 viewer-aware scene model with fault gate and adapters
provides:
  - generate/buildParts.ts (headless parts, in-place style application, dispose)
  - GeneratedShip drawing every node kind in the hologram look
  - HologramCanvas and HologramErrorBoundary isGM and gmHint props, GM_HOLOGRAM_HINT, hint style
  - Ship3DView, the one 3D surface (fault gate, glb versus generated routing, boundary)
affects: [38-12 surfaces and GM toggle removal, 38-13 phase gate and codemaps, 39 phone budget merge]

actuals:
  tokens: 13800
  tasks: 3
  commits: 6

plan_head_before: 6683fe30264cd97e06f65780d7b741bcbec39762
plan_head_after: 39b90507ee7ec4f01812844fda2f5c3a7bb7baf7

tech-stack:
  added: []
  patterns:
    - "Headless parts: three.js only, one part per scene node, geometry built once per model key, fog, dim and door status applied in place as uniform and visibility updates"
    - "One fault gate before any 3D branch: faulty deckplans refuse on the glb path and the generated path alike, details for the GM only"
    - "Error boundary keyed on the geometry key, GM hint passed as a prop and gated on isGM inside the boundary"

key-files:
  created:
    - src/components/domain/ship3d/scene/generate/buildParts.ts
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/domain/ship3d/scene/__tests__/buildParts.test.ts
    - src/components/domain/hologram/__tests__/HologramCanvas.boundary.test.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
  modified:
    - src/components/domain/ship3d/GeneratedShip.tsx
    - src/components/domain/hologram/HologramCanvas.tsx
    - src/components/domain/hologram/ShipHologramView.tsx
    - src/components/domain/hologram/ShipHologramView.css

key-decisions:
  - "buildParts returns a flat GeneratedPart[] and assembleRoot builds the root group and world box separately, so the test can check parts without a scene graph and GeneratedShip memoises both on model.key"
  - "A hull part is one mesh with a two-material array (cap styled hull_cap, wall styled hull) plus one outline set at the wall style; rooms and corridors get slab plus outline; doors and deck plates are slab only, as the plan lists"
  - "Ship3DView lets a live roomVisibility prop override the payload's own, the same rule the 2D map and plan 06's EncounterView branch use"
  - "GeneratedHologram (content-memoised wrapper that keeps the bloom pass stable under polling) is repeated inside Ship3DView; plan 12 swaps EncounterView onto Ship3DView and can delete its own copy"
  - "No console.error or hint logic was added beyond the existing componentDidCatch; the GM hint is the same constant on the glb and generated paths"

patterns-established:
  - "In-place style update: applyNodeStyles(parts, {roomVisibility, doorStatus, currentDeckId, isGM}) is the only thing that runs when those inputs change; geometry identity is asserted before and after"
  - "Player node set follows revealed rooms (plan 10), so a newly revealed room changes the model key and rebuilds once; the GM model never rebuilds for visibility or door status"

requirements-completed: []

coverage:
  - id: D1
    description: "Generated ship draws every node kind (rooms, corridors, door bars, deck plates, stepped hull shells with a two-material cap and wall) with its own material in the hologram look"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildParts.test.ts"
        status: pass
    human_judgment: true
    rationale: "Headless tests prove parts, styles and finite geometry; how the stack looks in a real WebGL browser is the plan's human-check, left for the phase verifier."
  - id: D2
    description: "Fog, GM dimming (0.22 hidden, 0.3 other deck) and door status change uniforms and visibility in place with no geometry rebuild; geometry disposed once"
    requirement: "GEN-04"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildParts.test.ts#applyNodeStyles, disposeParts"
        status: pass
    human_judgment: false
  - id: D3
    description: "GM-only error hint in the shared canvas and boundary: player sees HOLOGRAM SIGNAL LOST only, GM also the reload line, both log, boundary resets on a new key, glb path gets the hint too"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/HologramCanvas.boundary.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "Ship3DView refuses a one-deck player payload with a stamped rotation or door flag (no canvas, no deck id), gives the GM the 2D lines, refuses glb-backed maps, routes glb versus generated, renders nothing for an empty map"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx"
        status: pass
    human_judgment: false

duration: 8min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 11: Generated-ship renderer and Ship3DView Summary

**Per-node generated ship (rooms, door bars, deck plates, two-material stepped hull shells) with fog, dim and door status applied in place, a GM-only error hint in the shared canvas boundary, and `Ship3DView`, which refuses faulty deckplans on glb and generated paths before choosing between them.**

## Performance

- **Duration:** about 8 min
- **Started:** 2026-12-03T20:02:00Z
- **Completed:** 2026-12-03T20:10:00Z
- **Tasks:** 3 (all TDD)
- **Files modified:** 9 (5 created, 4 modified)

## Accomplishments

- `generate/buildParts.ts` (three only) turns each scene node into a part with its own `createHoloMaterial` and `createEdgeMaterial`: slab plus outline for rooms and corridors, a box bar placed by `doorBarPlacement` for doors, an extruded plate for decks, and a hull mesh with a cap material (`hull_cap`, fill 0.02, no edge) and a wall material (`hull`, fill 0.05, edge 1.4) plus an outline. `applyNodeStyles` uses `styleFor`, `isRevealed` and `nodeDim` exactly as the glb hologram does (hidden room 0.22, other deck 0.3, product when both), locked, sealed or damaged doors take the hazard colour, and a second call with a changed door status changes colours without replacing any geometry or material object. `disposeParts` releases each geometry and material once.
- `GeneratedShip` memoises parts and the root on `model.key` only, applies styles in an effect keyed on visibility, door status, deck and GM inputs, disposes on key change and unmount, and keeps the root rotation, grid helper and `Bounds fit clip observe margin 0.9`. No node has a pointer or click handler.
- `HologramCanvas` and the exported `HologramErrorBoundary` take `isGM` and `gmHint`; the hint shows under HOLOGRAM SIGNAL LOST only for the GM, `console.error` stays in `componentDidCatch`, and the boundary resets on a new `resetKey`. `ShipHologramView` forwards `isGM` and `GM_HOLOGRAM_HINT`, so the glb path gets it too; `.ship-hologram-view__hint` is centred under the error line in `#4a6b6b`, 12px.
- `Ship3DView` builds the model for the viewer kind from `isGM`, shows `DeckplanFaultScreen` first whenever `model.fault` is set (details from `sceneFaultDetails` for the GM only, nothing for a player), then routes: a `modelUrl` keeps `ShipHologramView`, zero nodes renders null, otherwise a content-memoised canvas around `GeneratedShip` keyed on `model.key`. The one-deck player cases for each stamped flag are pinned.

## Task Commits

1. **Task 1 RED:** `172645a` test(38-11): add failing tests for the headless generated-ship parts
2. **Task 1 GREEN:** `1bf391a` feat(38-11): draw every scene node with in-place style updates
3. **Task 2 RED:** `7746ebb` test(38-11): add failing tests for the GM-only hologram error hint
4. **Task 2 GREEN:** `2b7a75d` feat(38-11): show the reload hint to the GM only in the hologram error boundary
5. **Task 3 RED:** `59dd1ee` test(38-11): add failing tests for the Ship3DView fault gate and routing
6. **Task 3 GREEN:** `39b9050` feat(38-11): add Ship3DView with the fault gate, glb routing and the generated ship

No REFACTOR commits were needed.

## Files Created/Modified

- `src/components/domain/ship3d/scene/generate/buildParts.ts` - headless parts, `assembleRoot`, `applyNodeStyles`, `disposeParts`
- `src/components/domain/ship3d/GeneratedShip.tsx` - complete renderer over the parts
- `src/components/domain/hologram/HologramCanvas.tsx` - `isGM`, `gmHint`, `GM_HOLOGRAM_HINT`, boundary hint line
- `src/components/domain/hologram/ShipHologramView.tsx`, `ShipHologramView.css` - forwarding and the hint class
- `src/components/domain/ship3d/Ship3DView.tsx` - the 3D surface
- Tests: `buildParts.test.ts` (17), `HologramCanvas.boundary.test.tsx` (5), `Ship3DView.test.tsx` (14)

## Decisions Made

See `key-decisions` above. Seams for plan 12: surfaces pass `input` (from `playerSceneInput` or `gmSceneInput`), `modelUrl`, live `roomVisibility`, `doorStatus`, `currentDeckId`, `isGM` and `label` to `Ship3DView`; the dev-gated branch in `EncounterView` and its copy of `GeneratedHologram` can be replaced by it.

## Deviations from Plan

None - plan executed exactly as written.

The orchestrator note on plan 10 (D-09's 290 and 320 are draw calls, real node counts 143 and 167) did not apply: this plan asserts no node counts. Behaviours pinned here are per-node, not per-ship counts.

Two clarifications, not deviations:

- The plan's "geometry is never rebuilt for a visibility change" holds for the GM model, which keeps every node and flags `revealed`. A player model omits hidden rooms (plan 10, T-38-17), so revealing a room adds a node, changes `model.key` and rebuilds once; that is a data change, not a style update, and is by plan 10's design.
- `buildSceneModel`'s `Viewer` type carries `kind` only, so the plan's `{kind, roomVisibility}` call is `buildSceneModel({...input, roomVisibility}, {kind})` when a live `roomVisibility` prop is given.

## TDD Gate Compliance

- **Task 1 RED:** stub `buildParts.ts` (empty results). Target `builds one part per node of every kind` failed on `expected [] to have a length of 9 but got +0`; `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK`. Semantic assessment: the target ran and failed on the planned assertion because the stub builds no parts. 14 of 17 tests failed, 3 passed as guards.
- **Task 2 RED:** props added to the boundary type, the hint constant exported, no hint rendering. Target `shows the hint under the heading to the GM and logs the error` failed on `expected undefined to be the hint text`; `RED_EVIDENCE_OK`. Semantic assessment: the boundary rendered no hint element yet.
- **Task 3 RED:** stub `Ship3DView` rendering nothing. Target `keeps the glb view for a map with a model.glb and a clean input` failed on `expected undefined to be '/models/base_alpha.glb'`; `RED_EVIDENCE_OK`. Semantic assessment: nothing mounted, so the glb view never received its url. 12 of 14 failed; the two render-nothing cases pass as guards.
- **GREEN:** all three GREEN commits pass their tests. After the last one the full suite is 62 files and 1500 tests green, `pnpm run typecheck` exits 0 and `pnpm run build` succeeds. Evidence records are under the ignored `.gsd/tdd-evidence/38-11/`.
- **Tracer gate:** not applicable (no `type="tracer"` task in this plan).

## Issues Encountered

- `.venv/bin/ruff` is not installed and this plan changes TypeScript only, so ruff was skipped. `jq` is not installed; the `requirements.ready-ids` JSON was read directly.
- The Task 1 `<human-check>` (real WebGL browser with `JANUS_DEV_3D=True`: plates, rooms, door bars and hull shells show, hiding a room dims or removes it, locking a door turns its bar hazard, the stack frames in the view) was not run. Under `human_verify_mode: end-of-phase` it is left for the phase verifier. The mocked canvas tests prove the routing and props, not the WebGL render.

## Known Stubs

None. The only stubs were the temporary RED stubs, all replaced in the GREEN commits. Door bars and deck plates have no outline line set by design (plan Task 1 behaviour list), so a door's edge strength is unused until a later look pass.

## Threat Flags

None. T-38-20 (undisposed geometry) is mitigated: parts are memoised on `model.key`, `disposeParts` runs on key change and unmount, and a spy test counts one dispose per geometry and material. T-38-21 (GM-only content on a player display) is mitigated: the viewer kind comes from `isGM`, the player model omits hidden nodes, fault details and the hint are gated on `isGM`, and tests cover both viewers including the one-deck flag cases. T-38-SC: no package was installed.

## User Setup Required

None - no external service configuration required. To see the generated ship, run the server with `JANUS_DEV_3D=True`, `pnpm run build`, and hard refresh (Ctrl+Shift+R).

## Requirements

GEN-01, GEN-02 and GEN-04 are shared with plans 12 and 13 that have no SUMMARY yet, so `requirements.ready-ids` returned none of them as ready and none is marked complete here.

## Next Phase Readiness

- Ready for plan 12 (surfaces and removal of the GM toggle): `Ship3DView` is the component every surface mounts; `EncounterView`'s dev branch and its duplicate `GeneratedHologram` can go.
- Plan 13 and the verifier: on-device fit of the whole stack and the WebGL look are the remaining human checks.

## Self-Check: PASSED

All 5 created files exist; commits 172645a, 1bf391a, 7746ebb, 2b7a75d, 59dd1ee and 39b9050 are ancestors of HEAD.

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
