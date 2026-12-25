---
phase: 41-map-surfaces-on-3d
plan: 03
subsystem: star-map-webgl-budget
tags: [react-three-fiber, webgl, context-budget, star-maps, conditional-mount, typescript, tdd]

requires:
  - phase: 41-map-surfaces-on-3d
    provides: "plan 02: useCanvasOccupancy and the lease counter (src/components/domain/ship3d/surface/useWebGLLease.ts)"
provides:
  - "starMapMount.ts: shouldMountGalaxyMap, shouldMountSystemMap, shouldMountOrbitMap, applyWhenMounted (pure, no React)"
  - "GmBridgeMapPanel exported from BridgeView.tsx, mounting only the star map of the active mode"
  - "Player map tab (SharedConsole) mounts only the active mode's star map, plus the outgoing one during a transition"
  - "GalaxyMap, SystemMap and OrbitMap count toward the page WebGL budget through useCanvasOccupancy(true)"
  - "GalaxyMapHandle.positionCameraOnSystem and SystemMapHandle.positionCameraOnPlanet return boolean"
affects: [41-04 ShipMapSurface, 41-05 S1 surface, 41-06 S2 surface, 41-08 device check]

actuals:
  tokens: 7000
  tasks: 3
  commits: 5
plan_head_before: fb29aab516c519cee777cc78ed9bbf8f29aa1ee2
plan_head_after: 59b393a950f06143a23c1cb7dc609c3e10bb5487

tech-stack:
  added: []
  patterns:
    - "Unmount, never hide: an inactive star map is not rendered at all, so its WebGL context is released"
    - "Fire-and-forget bounded retry (applyWhenMounted, 1.5 s, per animation frame) for calls into a freshly mounted scene"

key-files:
  created:
    - src/components/domain/maps/starMapMount.ts
    - src/components/domain/maps/__tests__/starMapMount.test.ts
    - src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx
  modified:
    - src/components/gm/views/BridgeView.tsx
    - src/components/domain/maps/GalaxyMap.tsx
    - src/components/domain/maps/SystemMap.tsx
    - src/components/domain/maps/OrbitMap.tsx
    - src/entries/SharedConsole.tsx

key-decisions:
  - "The predicates take the transition state of their own map only; the outgoing map stays mounted while its transition is non-idle, so the fade finishes and at most two star maps exist at once"
  - "hidden={activeTab !== 'map'} and paused={activeTab !== 'map'} are kept on the player maps: they cover the 120 ms tab-exit window before the whole map tab unmounts, not an inactive-mode hide"
  - "applyWhenMounted is fire-and-forget (cancel function not awaited or stored) and no TRANSITION_TIMING constant changed"

requirements-completed: [SURF-04]

coverage:
  - id: D1
    description: "The GM MAP MIRROR mounts only the star map of the active mode, never hidden or paused, placeholder mounts none"
    requirement: "SURF-04"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx"
        status: pass
    human_judgment: false
  - id: D2
    description: "Mount predicates for the three star maps (at most two mounted across the forward and back flows) and the bounded per-frame retry"
    requirement: "SURF-04"
    verification:
      - kind: unit
        ref: "src/components/domain/maps/__tests__/starMapMount.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Star maps count toward the lease budget via useCanvasOccupancy and the handles return boolean (acceptance greps and typecheck)"
    requirement: "SURF-04"
    verification:
      - kind: command
        ref: "pnpm run typecheck; grep -c useCanvasOccupancy GalaxyMap.tsx SystemMap.tsx OrbitMap.tsx (2 each)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Player map tab mounts only the active mode and back navigation (system to galaxy, orbit to system) refocuses the previously selected system or planet after the remount, on real hardware"
    requirement: "SURF-04"
    verification: []
    human_judgment: true
    rationale: "SharedConsole has no unit harness for the transition flows and a fresh map's scene readiness is timing and GPU dependent; the plan routes this to the plan 08 iPad checklist (system to galaxy and orbit to system round trip, T-41-09)"

duration: 15min
completed: 2026-12-16
status: complete
---

# Phase 41 Plan 03: Star-map WebGL budget Summary

**Only the active star-map mode keeps a canvas on both consoles (GM mirror: one; player map tab: one, two during a transition), each map counts into the lease budget, and back navigation refocuses the camera through a bounded per-frame retry.**

## Performance

- **Duration:** about 15 min
- **Completed:** 2026-12-16
- **Tasks:** 3 (1 tracer, 1 TDD auto, 1 auto), 5 commits
- **Files:** 8 (3 created, 5 modified)

## Accomplishments

- `GmBridgeMapPanel` is exported and renders `GalaxyMap` only in galaxy mode, `SystemMap` only in system mode with a system slug, `OrbitMap` only in orbit mode with both slugs. The `hidden` and `paused` props are gone from all three (HEAD had 3 `hidden={mapState.mode` expressions, now 0).
- `GalaxyMap`, `SystemMap` and `OrbitMap` call `useCanvasOccupancy(true)`, so each mounted star map counts toward the cap of 3 and is never refused (no 2D fallback exists for them).
- `starMapMount.ts`: three pure predicates (mode or non-idle own transition) and `applyWhenMounted` (next-frame first call, once per frame while false, stops on true, 1.5 s timeout, cancel function, throw caught and logged once). Injectable `now`, `requestFrame`, `cancelFrame` for tests.
- `SharedConsole` map tab uses the predicates for the three mount conditions; the mode terms are removed from the galaxy and system `hidden` expressions (`grep -c "hidden={[^}]*mapViewMode"` is 0, HEAD was 2). The tab-exit `hidden={activeTab !== 'map'}` and `paused` props stay.
- `handleBackToGalaxyInternal` and `handleBackToSystemInternal` refocus the camera through `applyWhenMounted`, because the target map was unmounted while the other mode was shown. `positionCameraOnSystem` and `positionCameraOnPlanet` return `true` after calling into the scene and `false` (no-op) when the scene ref is empty. Every ref call in the file is optional-chained.

## Task Commits

1. **Task 1 (tracer) RED:** `5ed6235` test(41-03): failing test for GM map mirror mounting only the active star map
2. **Task 1 (tracer) GREEN:** `3a4a394` feat(41-03): GM map mirror mounts only the active star map and counts it
3. **Task 2 RED:** `3ee2d6a` test(41-03): failing tests for star map mount predicates and applyWhenMounted
4. **Task 2 GREEN:** `e605c0f` feat(41-03): star map mount predicates and bounded applyWhenMounted retry
5. **Task 3:** `59b393a` feat(41-03): player map tab mounts only the active star map, safe camera refocus

## TDD Gate Compliance

- **RED (Task 1):** `BridgeView.starMaps.test.tsx`, run with `--reporter=tap-flat`, exit 1, 3 of 5 failing on assertions (`expected 'galaxy-map,system-map,orbit-map' to be 'orbit-map'`, `expected true to be false` for hidden). `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`). Semantic assessment: the target tests ran and failed because the HEAD panel mounts all three maps and hides two. A first record was `INVALID_RED` (`invalid_record`, multi-line `toEqual` diff in the TAP report); assertions were rewritten as one-line `toBe` comparisons of a comma-joined string. The RED commit also exports `GmBridgeMapPanel` with no behaviour change, so the failure is on behaviour, not a missing export.
- **GREEN (Task 1):** `3a4a394`, 5 of 5 pass, typecheck exit 0, 142 domain and gm files pass.
- **RED (Task 2):** `starMapMount.test.ts`, 21 of 26 failing on assertions against a no-op skeleton module (same reason as plan 02: a missing module is `INVALID_RED`). `RED_EVIDENCE_OK`. One test (custom timeout) passed vacuously against the skeleton, so it was strengthened with a lower bound before the RED commit.
- **GREEN (Task 2):** `e605c0f`, 26 of 26 pass.
- **Task 3:** `type="auto"` without `tdd`; verified by typecheck, the grep gates and the full suite (146 files, 2763 tests).
- No REFACTOR commit was needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] RED commits carry minimal scaffolding so RED is an assertion failure**
- **Found during:** Task 1 and Task 2 (RED)
- **Issue:** The plan's RED (missing export, missing module) is rejected by the RED evidence gate as `INVALID_RED`.
- **Fix:** Task 1's RED commit exports `GmBridgeMapPanel` unchanged; Task 2's carries a no-op `starMapMount.ts` skeleton with the final exports.
- **Files modified:** `BridgeView.tsx`, `starMapMount.ts`
- **Commits:** `5ed6235`, `3ee2d6a`

**Total deviations:** 1 auto-fixed (1 blocking). **Impact:** none on scope or final code.

## Authentication Gates

None.

## Known Stubs

None.

## Threat Flags

None. No network, auth, file or schema surface was added. T-41-09 (bounded retry, never throws), T-41-10 (occupancy released by plan 02's idempotent layout-effect pair) and T-41-11 (optional-chained refs, boolean handles) are mitigated as planned.

## Issues Encountered

- A fresh `GalaxyMap` or `SystemMap` remount on back navigation replays whatever the scene does on mount (intro camera, typewriter); only the focus call is retried. Whether that looks right and the focus lands on the previous selection is the hardware check in plan 08 (the plan's own acceptance criteria route it there).
- `SharedConsole` transition flows have no unit harness, so Task 3 is covered by typecheck, the three grep gates and the predicate tests, not a behavioural test.

## Verification Results

- `pnpm vitest run src/components/domain/maps/__tests__/starMapMount.test.ts src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx`: 31 passed
- `pnpm vitest run` (full): 146 files, 2763 tests passed
- `pnpm run typecheck`: exit 0
- Task 3 gates: `hidden={...mapViewMode` 0, `applyWhenMounted` 3, `shouldMountGalaxyMap` 2

## Next Phase Readiness

Ready for plan 04. The star maps are counted in the page budget, so the ship surfaces' `useWebGLLease` sees an accurate count. The player-tab mount-only-active-mode behaviour and the back-navigation refocus go on the plan 08 iPad checklist (system to galaxy and orbit to system round trips).

## Self-Check: PASSED

- FOUND: starMapMount.ts, starMapMount.test.ts, BridgeView.starMaps.test.tsx and the five modified files
- FOUND commits: 5ed6235, 3a4a394, 3ee2d6a, e605c0f, 59b393a
