---
phase: 41-map-surfaces-on-3d
plan: 04
subsystem: ship3d-map-surface
tags: [react-three-fiber, facade, webgl-lease, local-camera, typescript, tdd]

requires:
  - phase: 41-map-surfaces-on-3d
    provides: "plan 01: ship_deck_data.model_settings and the widened ShipDeckData (a centre for the campaign ship)"
  - phase: 41-map-surfaces-on-3d
    provides: "plan 02: useWebGLLease, HologramCanvas contextGuard / transparent / onRenderError"
  - phase: 40-tokens-and-shafts
    provides: "EncounterHologram, Ship3DView encounter surface, CameraRig pose store"
provides:
  - "shipSceneInput / shipOverlayInput: player-payload-only adapters for ship_deck_data (no room filter, D-08)"
  - "ShipMapSurface, ShipSurfaceKind, shipPoseSlug: the one 2D/3D switch for S1, S2 and S3"
  - "EncounterSurface and EncounterHologramProps options passive, roomLabels, camera (twist, localMode, localDiverged, onReset, resetToken), canvas (transparent, onContextLost, onRenderError)"
  - "CameraRig twist prop, ViewControls local prop, EncounterOverlayUi localMode and localDiverged"
affects: [41-05 S1 surface, 41-06 S2 surface, 41-07 S3 surface, 41-08 parity and device check]

actuals:
  tokens: 15900
  tasks: 3
  commits: 6
plan_head_before: de1ecf5c4dae588b84a5f2f48de9e42039ea6b07
plan_head_after: 842bd23ee135438c7d17ff4cbba9238bf91b83c5

tech-stack:
  added: []
  patterns:
    - "Facade owns the dev switch, lease and fallback; callers pass their 2D map as a ReactNode and never read dev_3d"
    - "Local camera override keyed to the wire (projection, rotation, resetToken): derived clear plus a cleanup effect, so an A to B to A wire never revives it"
    - "One fail() with a ref guard: one console.warn, state flip releases the lease, no retry until the next mount"

key-files:
  created:
    - src/components/domain/ship3d/scene/shipSceneInput.ts
    - src/components/domain/ship3d/ShipMapSurface.tsx
    - src/components/domain/ship3d/scene/__tests__/shipSceneInput.test.ts
    - src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx
    - src/components/domain/ship3d/__tests__/ShipSurfaceOptions.test.tsx
    - src/components/domain/ship3d/ui/__tests__/ViewControls.local.test.tsx
  modified:
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/camera/CameraRig.tsx
    - src/components/domain/ship3d/ui/ViewControls.tsx
    - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx

key-decisions:
  - "The shared pose for S1 and S2 is the wire view orientation (server default top-down), as the 2D mirror uses today (planner decision, as flagged in the plan)"
  - "shipSceneInput forces roomVisibility to {} so D-08 (every ship room shown) holds even if a payload ever carried a room_visibility map"
  - "Option types HologramCameraOptions and HologramCanvasOptions live in EncounterHologram.tsx and Ship3DView imports them, so the two surfaces cannot drift"
  - "Lost context, canvas render error (fallback-2d only) and a 3D-tree throw all go through one fail(): the lease releases because the surface drops out of the enabled state, not by a separate release call"
  - "The throw boundary reports to fail() and the surface renders the fallback itself, so the lease is released (a boundary that only rendered the fallback would keep the lease held)"

patterns-established:
  - "Memoised callbacks and option objects at the facade (useCallback and useMemo), because EncounterHologram's comparator compares callbacks by identity"

requirements-completed: [SURF-01, SURF-02, SURF-03]

coverage:
  - id: D1
    description: "A ship deck payload becomes a scene input through the player adapters only; every ship room is kept, null in gives null out, the payload is not mutated"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shipSceneInput.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "ShipMapSurface renders the caller's 2D map unless dev3d is the boolean true, the deck has rooms and a centre and a lease is free; with the switch off nothing is built and no lease is taken"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx (dev switch, 3D branch)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Passive surfaces mount no ScenePicker, roomLabels false mounts no label layer, twist and the canvas options reach the rig and HologramCanvas, all opt in and honoured on re-render (memo comparators)"
    requirement: "SURF-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/ShipSurfaceOptions.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "Local camera mode: never writes the wire, cleared by RESET VIEW, a wire projection or rotation change and a resetToken change; resetToken snaps the camera (shared key) with no deck switch"
    requirement: "SURF-03"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx (local camera mode); ShipSurfaceOptions.test.tsx (camera options); ui/__tests__/ViewControls.local.test.tsx"
        status: pass
    human_judgment: false
  - id: D5
    description: "A lost context, a canvas render error (fallback-2d) and a 3D-tree throw show the 2D map with one warn, release the lease and are retried only on the next mount"
    requirement: "SURF-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx (failure falls back to the 2D map)"
        status: pass
    human_judgment: false
  - id: D6
    description: "The 44 px touch target, fixed labels, amber only on the active camera-mode state and the 16 px deck margin with the Phase 39 reveal on a real display"
    verification: []
    human_judgment: true
    rationale: "Style values are untouched and covered by the existing ViewControls tests, but how the surfaces look on a real device is the plan 08 check"

duration: 35min
completed: 2026-12-16
status: complete
---

# Phase 41 Plan 04: ShipMapSurface facade and surface options Summary

**One `ShipMapSurface` decides 2D versus 3D for the BRIDGE, STATUS and GM preview ship maps (strict `dev3d === true`, narrowed-deck probe, WebGL lease, failure fallback), backed by opt-in `passive`, `roomLabels`, `camera` and `canvas` options threaded through `Ship3DView`, `EncounterHologram`, `CameraRig`, `ViewControls` and `EncounterOverlayUi`.**

## Performance

- **Duration:** about 35 min
- **Completed:** 2026-12-16
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 11 (6 created, 5 modified)

## Accomplishments

- `shipSceneInput` and `shipOverlayInput` read the player `ship_deck_data` through `playerSceneInput` and `playerOverlayInput` only; the GM adapters are not imported (T-41-12). The scene input carries `roomVisibility: {}` so every ship room is drawn (D-08).
- `ShipMapSurface`: `want3D` only when `dev3d === true` (a string or `1` never enables 3D, T-41-14), the input narrowed to the active deck and asked through `show3DEncounter` (`deckCountOf`, `hasCentreOf`, `buildableOf`, a builder throw gives the fallback, T-41-13). `useWebGLLease` always runs; refused gives the fallback with one warn, pending renders null, granted renders `Ship3DView` with `encounter.mapIdentity = shipPoseSlug(kind, mapId)`. With the switch off `buildSceneModel` is called zero times and no lease is taken.
- Local camera mode: with `behaviour.localMode` the surface passes `onProjectionChange` that stores a local projection laid over the wire orientation (storing nothing when it equals the wire). It never calls an API. The override is keyed to the wire projection, rotation offset and `resetToken`, so any change clears it, and RESET VIEW (`camera.onReset`) clears it. `resetToken` also reaches the rig as part of `sharedKey`, which snaps the camera and clears the stored pose with no deck switch (D-06, amended).
- Options through the view: `passive` mounts no `ScenePicker` (T-41-15), `roomLabels` false mounts no `RoomLabelLayer`, `camera.twist` reaches `CameraRig`, `canvas.transparent` / `onContextLost` (as a memoised `contextGuard`) / `onRenderError` reach `HologramCanvas`, and the glb branch forwards `contextGuard` and `onRenderError` to `ShipHologramView`. All are in the `sameHologram` and `sameCanvasContent` comparators; a test flips each after mount to prove it.
- `ViewControls` `local` drops the `(players follow)` note and nothing else (aria-label, 44 px style and colours unchanged); `EncounterOverlayUi` `localMode` and `localDiverged` drive RESET VIEW alongside the store's own divergence.
- Failures: a lost context, a canvas render error (only with `failure: 'fallback-2d'`) and a throw from the 3D tree all call one `fail()` (one `console.warn`, lease released, 2D map shown, retried on the next mount only).

## Task Commits

1. **Task 1 (tracer) RED:** `a4de779` test(41-04): failing tests for shipSceneInput and ShipMapSurface (with no-op skeletons)
2. **Task 1 (tracer) GREEN:** `fcb791f` feat(41-04): ShipMapSurface facade and ship payload scene adapter
3. **Task 2 RED:** `e19ed0b` test(41-04): failing tests for the local camera-mode flag and local RESET VIEW
4. **Task 2 GREEN:** `8e806e7` feat(41-04): local flag on the camera-mode button, local RESET VIEW and a twist switch
5. **Task 3 RED:** `904a58c` test(41-04): failing tests for surface options, local mode, reset and failure fallback
6. **Task 3 GREEN:** `842bd23` feat(41-04): thread surface options through Ship3DView and EncounterHologram, local mode and reset in ShipMapSurface

**Plan metadata:** the docs commit that carries this file.

## TDD Gate Compliance

- **RED (Task 1):** `shipSceneInput.test.ts` plus `ShipMapSurface.test.tsx`, `pnpm vitest run ... --reporter=tap-flat`, exit 1, 8 of 18 failing on assertions (Ship3DView not rendered, no lease, empty slug, null scene input). `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`). The plan suggested a missing-module failure as RED; that is `INVALID_RED`, so the RED commit carries no-op skeletons (right exports, no behaviour), the same approach as plan 02. Semantic assessment: the target test `renders Ship3DView with the wire orientation, deck, slug and viewer, holding one lease` ran and failed on the planned assertion (the fallback was rendered and no lease was held).
- **GREEN (Task 1):** `fcb791f`, 18 of 18 pass, typecheck exit 0. Tracer gate: verify re-run end-to-end, passed, expansion continued.
- **RED (Task 2):** `ViewControls.local.test.tsx`, exit 1, 3 of 8 failing (the local title still carried `(players follow)`, RESET VIEW not shown for `localDiverged`, `localMode` ignored). `RED_EVIDENCE_OK`. Semantic assessment: target `drops the note when local...` executed and failed on the planned title assertion.
- **GREEN (Task 2):** `8e806e7`, 368 ui and camera tests pass, typecheck exit 0.
- **RED (Task 3):** `ShipSurfaceOptions.test.tsx` plus the extended `ShipMapSurface.test.tsx`, exit 1, 25 of 40 failing. `RED_EVIDENCE_OK`. Semantic assessment: target `passive mounts no ScenePicker, and the labels stay` ran and failed because the picker was still mounted (option ignored). Two tests passed trivially at RED (the `contextGuard` stability test compares two `undefined` values before the option exists; the defaults test); both become meaningful after GREEN.
- **GREEN (Task 3):** `842bd23`, ship3d + hologram + gm views: 102 files, 1614 tests pass; full suite 150 files, 2817 tests pass; typecheck exit 0.
- No REFACTOR commit was needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] RED commits carry no-op skeletons for Task 1**
- **Found during:** Task 1 (RED)
- **Issue:** A failing import is `INVALID_RED` under the RED evidence gate.
- **Fix:** Committed API-shape skeletons of `shipSceneInput.ts` and `ShipMapSurface.tsx` with the tests so the failures are assertions.
- **Files modified:** `shipSceneInput.ts`, `ShipMapSurface.tsx`
- **Commit:** `a4de779`

**2. [Rule 2 - Missing critical] Throw boundary reports to the surface instead of only rendering the fallback**
- **Found during:** Task 3
- **Issue:** The plan says the boundary renders the fallback and logs once. A boundary that only swaps its own output would keep the WebGL lease held while the 2D map shows, so a tripped surface would still consume one of the three leases (D-02).
- **Fix:** The boundary calls `fail()`, which flips `failed`, drops the surface out of the enabled state (lease released) and renders the fallback from the surface itself. One warn, tested.
- **Files modified:** `ShipMapSurface.tsx`
- **Commit:** `842bd23`

**Total deviations:** 2 auto-fixed (1 blocking, 1 missing critical). **Impact:** none on scope; both keep the plan's stated behaviour.

## Authentication Gates

None.

## Known Stubs

None.

## Threat Flags

None. No network, auth, file or schema surface was added. T-41-12 (no GM adapter in `shipSceneInput.ts`, grep count 0), T-41-13 (builder throw and 3D throw give the fallback), T-41-14 (strict boolean, counter test), T-41-15 (no picker when passive, tested), T-41-16 (distinct `bridge.`, `status.`, `preview.` slugs) are mitigated as planned.

## Issues Encountered

- A first attempt to read the gsd resolver by `source`-ing the markdown file hung the shell for two minutes; it was killed and the tools were called directly. No project files were affected.

## Verification Results

- `pnpm vitest run src/components/domain/ship3d src/components/domain/hologram src/components/gm/views/__tests__`: 102 files, 1614 tests passed
- `pnpm vitest run` (full suite): 150 files, 2817 tests passed
- `pnpm run typecheck`: exit 0
- Acceptance greps: `dev3d === true` in `ShipMapSurface.tsx` 1; `playerSceneInput` in `shipSceneInput.ts` 3; `twist?: boolean` in `CameraRig.tsx` 1; `local?: boolean` in `ViewControls.tsx` 1; `roomLabels` in `EncounterHologram.tsx` 12; `canvas?:` in `Ship3DView.tsx` 1; `console.warn` in `ShipMapSurface.tsx` 1; `gmSceneInput|gmOverlayInput` in `shipSceneInput.ts` 0

## Next Phase Readiness

Ready for plans 05 to 07. Consumers must memoise the `input` they pass (a fresh object each render re-runs the probe) and may pass `gm` and `behaviour` objects freely, since the facade memoises what it forwards. Plan 05 (S1) passes `behaviour: { passive: true, localMode: true }` and plan 06 (S2) adds `roomLabels: false, transparent: true, failure: 'fallback-2d'`. Device behaviour of the lease and `ContextGuard` (assumption A2) stays with plan 08.

## Self-Check: PASSED

- FOUND: all 6 created and 5 modified files listed in key-files
- FOUND commits: a4de779, fcb791f, e19ed0b, 8e806e7, 904a58c, 842bd23
