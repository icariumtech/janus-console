---
phase: 41-map-surfaces-on-3d
plan: 02
subsystem: ship3d-webgl-budget
tags: [react-three-fiber, webgl, context-budget, lease, hologram-canvas, typescript, tdd]

requires:
  - phase: 39-phone-budget
    provides: "HologramCanvas phoneBudget profile and the test harness pattern (mocked Canvas, hoisted capture)"
  - phase: 41-map-surfaces-on-3d
    provides: "plan 01: ship_deck_data.model_settings payload (independent of this plan, same wave)"
provides:
  - "webglLease: MAX_LIVE_CANVASES = 3, takeLease, occupyLease, liveCanvasCount, idempotent LeaseHandle"
  - "useWebGLLease (pending | granted | refused) and useCanvasOccupancy, acquire in a layout effect"
  - "ContextGuard: synchronous gl.forceContextLoss on unmount and webglcontextlost -> onLost"
  - "HologramCanvas options contextGuard, transparent, onRenderError (all opt in, defaults unchanged)"
  - "ShipHologramView forwards contextGuard and onRenderError; ship-hologram-view--transparent CSS rule"
affects: [41-03 star map occupancy, 41-04 ShipMapSurface, 41-05 S1 surface, 41-06 S2 surface, 41-08 device check]

actuals:
  tokens: 8300
  tasks: 3
  commits: 5
plan_head_before: aad847c8f53a1778f3caf6455a23ab6db2ea754e
plan_head_after: 70c0e7fad8b0ae89667002f004681a777ae5f671

tech-stack:
  added: []
  patterns:
    - "Module-scoped lease counter with idempotent handles; acquire in useLayoutEffect, release in its cleanup (StrictMode-safe)"
    - "R3F-only helper (ContextGuard) mounted conditionally so existing tests that mock fiber with Canvas alone are unaffected"

key-files:
  created:
    - src/components/domain/ship3d/surface/webglLease.ts
    - src/components/domain/ship3d/surface/useWebGLLease.ts
    - src/components/domain/ship3d/surface/ContextGuard.tsx
    - src/components/domain/ship3d/surface/__tests__/surfaceLease.tracer.test.tsx
    - src/components/domain/ship3d/surface/__tests__/webglLease.test.ts
    - src/components/domain/ship3d/surface/__tests__/useWebGLLease.test.tsx
    - src/components/domain/ship3d/surface/__tests__/ContextGuard.test.tsx
    - src/components/domain/hologram/__tests__/HologramCanvas.transparent.test.tsx
  modified:
    - src/components/domain/hologram/HologramCanvas.tsx
    - src/components/domain/hologram/ShipHologramView.tsx
    - src/components/domain/hologram/ShipHologramView.css

key-decisions:
  - "ContextGuard acquires its cleanup in useLayoutEffect (not useEffect) so the context release is synchronous with the commit that removes the Canvas, not deferred to a passive-effect flush"
  - "A refused lease stays refused until the surface re-enables: no automatic retry when another canvas releases, keeping the 2D fallback stable"
  - "The guard's onLost is read through a ref so a re-rendering parent never re-subscribes the listener or triggers forceContextLoss"

patterns-established:
  - "Lease pattern: takeLease/occupyLease handles with idempotent release; counts are asserted in tests and every test releases its handles in afterEach"

requirements-completed: [SURF-04]

coverage:
  - id: D1
    description: "A leased HologramCanvas holds one lease while mounted and releases the lease and the WebGL context synchronously on unmount"
    requirement: "SURF-04"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/surface/__tests__/surfaceLease.tracer.test.tsx"
        status: pass
    human_judgment: false
  - id: D2
    description: "The lease cap of 3, idempotent release, always-counting occupyLease and StrictMode single-lease behaviour"
    requirement: "SURF-04"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/surface/__tests__/webglLease.test.ts; useWebGLLease.test.tsx"
        status: pass
    human_judgment: false
  - id: D3
    description: "HologramCanvas transparent, contextGuard and onRenderError options with unchanged defaults"
    requirement: "SURF-04"
    verification:
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/HologramCanvas.transparent.test.tsx; existing boundary, phoneBudget and Ship3DView suites"
        status: pass
    human_judgment: false
  - id: D4
    description: "ContextGuard really releases the GPU context before R3F's own 500 ms release, on real hardware (assumption A2)"
    requirement: "SURF-04"
    verification: []
    human_judgment: true
    rationale: "Unit tests use a fake gl; whether the guard cleanup runs before R3F teardown and actually frees the context on iPad is the plan 08 device check"

duration: 10min
completed: 2026-12-16
status: complete
---

# Phase 41 Plan 02: WebGL context budget machinery Summary

**A module-scoped lease counter (cap 3) plus a synchronous `ContextGuard` that calls `gl.forceContextLoss()` on unmount, with opt-in `contextGuard`, `transparent` and `onRenderError` options on `HologramCanvas`.**

## Performance

- **Duration:** about 10 min
- **Completed:** 2026-12-16
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 11 (8 created, 3 modified)

## Accomplishments

- `webglLease.ts`: `takeLease` returns null at `MAX_LIVE_CANVASES` (3); `occupyLease` always succeeds and still counts (star maps are counted, never refused); every handle's `release` is idempotent, so the count returns to its prior value after each mount and unmount.
- `useWebGLLease` / `useCanvasOccupancy`: acquire in a layout effect, release in its cleanup; one `console.warn` on refusal; exactly one lease under `StrictMode`.
- `ContextGuard`: removes its listener and calls `gl.forceContextLoss()` (try/catch) synchronously on unmount, ahead of R3F's 500 ms release; `webglcontextlost` while mounted calls `onLost`.
- `HologramCanvas`: `contextGuard` (guard mounted only when given, so tests that mock fiber with `Canvas` alone are untouched), `transparent` (alpha canvas, no background element, bloom forced off, `ship-hologram-view--transparent` wrapper class) and `onRenderError` (called from the error boundary after the existing `console.error`; `resetKey` reset unchanged).
- `ShipHologramView` destructures and forwards `contextGuard` and `onRenderError` ahead of the `ShipHologram` rest spread; CSS rule makes the transparent wrapper background transparent.

## Task Commits

1. **Task 1 (tracer) RED:** `847ac62` test(41-02): failing tracer test (plus a no-op module skeleton)
2. **Task 1 (tracer) GREEN:** `a399279` feat(41-02): lease counter and synchronous context guard
3. **Task 2:** `d50ce2c` test(41-02): pin lease cap, StrictMode safety and guard edge cases
4. **Task 3 RED:** `205fdd9` test(41-02): failing tests for transparent and onRenderError
5. **Task 3 GREEN:** `70c0e7f` feat(41-02): HologramCanvas transparent and onRenderError options

## TDD Gate Compliance

- **RED (Task 1):** `surfaceLease.tracer.test.tsx`, run with `pnpm vitest run ... --reporter=tap-flat`, exit 1, 3 of 3 failing on assertions (`expected +0 to be 1`, `forceContextLoss` called 0 times, `onLost` called 0 times). `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`). Semantic assessment: the target tests executed and failed on the planned assertions. The plan suggested a missing-module failure as RED, but that is `INVALID_RED` (`fixture_or_load_failure`), so the RED commit carries a no-op skeleton of the three modules (right exports, no behaviour) so the failure is on the behaviour, not the import.
- **GREEN (Task 1):** `a399279`, tracer 3/3 and all existing hologram tests pass.
- **Task 2:** pinning tests over behaviour Task 1 implemented, so they passed on first run (test-only commit, no RED). Mutation checks to prove they bite: removing the idempotent-release guard failed 3 webglLease tests (then reverted). Removing the `disposed` flag in `ContextGuard` did not fail a test, because `removeEventListener` in the same cleanup already stops delivery; the flag is belt and braces and was left in.
- **RED (Task 3):** `HologramCanvas.transparent.test.tsx`, 4 of 6 failing (transparent, bloom, two onRenderError tests); the default and `contextGuard` tests pass already (the latter landed in Task 1). `RED_EVIDENCE_OK`. A first record was `INVALID_RED` (`invalid_record`, malformed TAP) because the `toEqual` object diff was multi-line in the report; assertions were rewritten as single-field `toBe` checks and re-run.
- **GREEN (Task 3):** `70c0e7f`, 92 tests across hologram, Ship3DView and surface suites pass.
- No REFACTOR commit was needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] RED commit carries a no-op module skeleton**
- **Found during:** Task 1 (RED)
- **Issue:** The plan's RED (a failing import) is rejected by the RED evidence gate as `INVALID_RED`.
- **Fix:** Committed the three modules as API-shape skeletons with the tracer test so the failures are assertion failures.
- **Files modified:** `webglLease.ts`, `useWebGLLease.ts`, `ContextGuard.tsx`
- **Commit:** `847ac62`

**Total deviations:** 1 auto-fixed (1 blocking). **Impact:** none on scope or final code.

## Authentication Gates

None.

## Known Stubs

None. (The RED skeletons were replaced in `a399279`.)

## Threat Flags

None. No network, auth, file or schema surface was added; T-41-05 to T-41-08 are mitigated as planned (cap, synchronous release, idempotent leases, lost-context signal).

## Issues Encountered

- A caller that passes a fresh `contextGuard={{ onLost }}` object each render re-renders the Canvas children; callers (plans 04 to 06) should memoize the object, as the `HologramCanvas` doc already advises for the Canvas element. The guard itself tolerates it (onLost read through a ref, no re-subscribe).

## Verification Results

- `pnpm vitest run src/components/domain/ship3d/surface/__tests__ src/components/domain/hologram/__tests__`: pass (full suite: 144 files, 2732 tests passed)
- `pnpm run typecheck`: exit 0
- `grep -c "ship-hologram-view--transparent" ShipHologramView.css`: 1

## Next Phase Readiness

Ready for plan 03 (`useCanvasOccupancy`) and plan 04 (`ShipMapSurface` using `useWebGLLease`, `contextGuard`, `onRenderError`). Assumption A2 (guard cleanup precedes R3F teardown on real hardware) remains for the plan 08 device check.

## Self-Check: PASSED

- FOUND: all 8 created and 3 modified files listed in key-files
- FOUND commits: 847ac62, a399279, d50ce2c, 205fdd9, 70c0e7f
