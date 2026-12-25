---
phase: 42-editor-preview-on-3d
plan: 03
subsystem: ui
tags: [deckplan-editor, ship3d, camera-controls, r3f, vitest, tdd]

requires:
  - phase: 41-3d-gm-surfaces
    provides: ShipMapSurface, the behaviour and camera option plumbing, the EncounterHologram memo comparators
  - phase: 39-3d-encounter-view
    provides: CameraRig, controlActionsFor and the top-down camera
provides:
  - panOnlyActionsFor, the top-down action map with left = TRUCK (no orbit, yaw or twist)
  - the panOnly camera option from ShipMapSurfaceBehaviour through HologramCameraOptions to CameraRig
  - EditorSurfaceOptions (editor/editorOptions.ts), the one option object that carries editor behaviour into the 3D scene
  - the editor prop through ShipMapSurface (GM only), Ship3DView, EncounterHologram, EncounterCanvasContent and SceneLayers, with both memo comparators extended
affects: [42-04, 42-07, 42-08]

actuals:
  tokens: 5164
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "A second WeakMap-cached action map beside the stock one, so the stock top-down entry (asserted by an existing test) is untouched and the identity stays stable for drei"
    - "One option object (identity compared by the memo) instead of one prop per editor behaviour"
    - "The fault gate is structural: Ship3DView returns the corrupt screen before the hologram mounts, so no flag is needed to keep editor layers off a faulty deckplan"

key-files:
  created:
    - src/components/domain/ship3d/editor/editorOptions.ts
  modified:
    - src/components/domain/ship3d/camera/cameraModes.ts
    - src/components/domain/ship3d/camera/CameraRig.tsx
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/ShipMapSurface.tsx
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts
    - src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx

key-decisions:
  - "D-09: panOnly is its own behaviour flag, not localMode, because localMode adds the ORBIT VIEW button and an onProjectionChange"
  - "T-42-02: ShipMapSurface spreads editor into the encounter object only when isGM is true, so a player surface has no editor key at all"
  - "SceneLayers declares the editor prop but does not destructure it yet: tsc noUnusedLocals rejects an unread binding, so plan 04 destructures it when it mounts the probe"

requirements-completed: [EDIT-07]

coverage:
  - id: D1
    description: "A pan-only top-down camera exists: left drag, right drag and one finger pan, the wheel and a pinch zoom, nothing rotates; the stock top-down and orbit maps are unchanged; behaviour.panOnly reaches CameraRig without adding a local mode"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts#panOnlyActionsFor (Phase 42 D-09)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx#behaviour.panOnly reaches camera.panOnly and adds no local mode (Phase 42 D-09)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The editor option reaches SceneLayers through every layer and both hologram memo comparators, only for a GM surface; a faulty deckplan with an editor option shows DECKPLAN DATA CORRUPT and never mounts the hologram"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/ShipMapSurface.test.tsx#a player surface never receives the editor option (T-42-02)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#a faulty deckplan with an editor option shows DECKPLAN DATA CORRUPT and never mounts the hologram (D-10, T-42-11)"
        status: pass
      - kind: command
        ref: "grep -c 'prev.editor === next.editor' src/components/domain/ship3d/EncounterHologram.tsx (2)"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-18
status: complete
plan_head_before: 33d8c34940fd9a76797b182792049c693d26a7c4
plan_head_after: f7ca8d5b4a3dbabd20a2c772a5d0ce2d2421889d
commits: 4
---

# Phase 42 Plan 03: Pan-only camera and the GM-only editor option Summary

**A pan-only top-down camera (`panOnlyActionsFor`, left = TRUCK) and a GM-only `EditorSurfaceOptions` object now travel from `ShipMapSurface` to `SceneLayers` through both hologram memo comparators; a corrupt deckplan still shows the fault screen before any editor layer can mount. Nothing a user sees changes yet.**

## Performance

- **Duration:** about 4 min (start 2026-12-18T18:06Z)
- **Tasks:** 2 (1 tracer, 1 auto), 4 commits (a RED and a GREEN each)
- **Files:** 1 created, 8 modified

## Accomplishments

- `panOnlyActionsFor(ACTION)` returns the top-down map with the left button on TRUCK (right TRUCK, wheel ZOOM, middle NONE, touches TRUCK / ZOOM_TRUCK / TRUCK), cached per `ACTION` in a second WeakMap. The `'top-down'` entry in `controlActionsFor` is untouched and its existing assertions pass.
- `CameraRig` takes `panOnly` and uses the pan-only map only when `panOnly === true && mode === 'top-down'`; the orbit camera is unaffected. `HologramCameraOptions.panOnly` and `ShipMapSurfaceBehaviour.panOnly` carry it, the `camera` memo includes it, and the `sameHologram` comparator compares `camera.panOnly` so a flip actually reaches the rig. `localMode` is not set, so no ORBIT VIEW button and no `onProjectionChange`.
- `EditorSurfaceOptions { caption?, probe? }` is the one editor option object. `ShipMapSurface` spreads it into the encounter object only when `isGM && editor`; `Ship3DView` passes it to `EncounterHologram`, which passes it to `EncounterCanvasContent` and `SceneLayers`. Both `sameHologram` and `sameCanvasContent` compare it by identity.
- Fault gate proven, not re-implemented: a rotation or door structure fault with `encounter.editor` present renders DECKPLAN DATA CORRUPT and mounts neither the hologram nor anything else (D-10, T-42-11).

## TDD record

- **Task 1 (tracer) RED `8f4999d`:** three `panOnlyActionsFor` cases and two `behaviour.panOnly` cases. Run result: `panOnlyActionsFor is not a function` (TypeError) for the three action-map tests and the `camera.panOnly` assertion failing on `undefined`; 4 failed, 33 passed. **GREEN `a7617fd`.** Tracer gate (auto mode): re-ran the task verify (typecheck plus both vitest files), passed, logged "Tracer verified end-to-end - expanding".
- **Task 2 RED `5888d1f`:** editor forwarded with identity for a GM surface, dropped for a player surface, absent stays absent; Ship3DView forwards `editor` to the hologram and keeps the fault gate first with an editor option. Run result: 2 failed (the GM identity case and the Ship3DView forwarding case), the player-drop, fault and absent cases passed by construction (they assert absence, which the unchanged code already satisfies). **GREEN `f7ca8d5`.**
- RED evidence is the vitest failure output named above; the `gsd_run check tdd-red-evidence` classifier was not run for this plan.
- **REFACTOR:** none needed.

## Task Commits

1. Task 1 RED `8f4999d`, GREEN `a7617fd` (pan-only camera from the behaviour flag to the action map)
2. Task 2 RED `5888d1f`, GREEN `f7ca8d5` (editor option through every layer and both comparators)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `editor` not destructured in SceneLayers**
- **Found during:** Task 2 GREEN (`pnpm run typecheck`)
- **Issue:** The plan says SceneLayers should "declare and receive" the prop. Destructuring it while nothing reads it fails `tsc` with TS6133 (`noUnusedLocals`).
- **Fix:** the prop is declared on `SceneLayersProps` and passed from `EncounterCanvasContent`, but the destructure is left for plan 04, which mounts the probe from it. A comment on the prop says so.
- **Files modified:** `src/components/domain/ship3d/EncounterHologram.tsx`
- **Commit:** `f7ca8d5`

**2. [Rule 2 - Missing critical] `camera.panOnly` added to the `sameHologram` comparator**
- **Found during:** Task 1 GREEN
- **Issue:** The plan lists the comparator extension only for `editor`, but a `panOnly` flip with every other prop equal would never re-render the hologram, so the rig would keep the old action map.
- **Fix:** `prev.camera?.panOnly === next.camera?.panOnly` beside the other `camera.*` comparisons.
- **Files modified:** `src/components/domain/ship3d/EncounterHologram.tsx`
- **Commit:** `a7617fd`

**Total deviations:** 2 auto-fixed (1 blocking, 1 missing-critical). **Impact:** none on scope.

## Authentication Gates

None.

## Known Stubs

None. `EditorSurfaceOptions.caption` and `.probe` are declared but read by nothing yet; plans 07 and 04 read them, as documented in the type.

## Threat Flags

None. T-42-02 (editor forwarded only when `isGM`, asserted by a player-surface test) and T-42-11 (fault screen returns before the hologram, asserted with an editor option present) are covered by tests.

## Issues Encountered

None. `jq` and ruff are not installed here; no Python was changed.

## Next Phase Readiness

Plan 04 can set `behaviour.panOnly` and a memoised `editor` object on the preview pane's `ShipMapSurface` and destructure `editor` in `SceneLayers` to mount the probe.

## Self-Check: PASSED

`editorOptions.ts` present; commits `8f4999d`, `a7617fd`, `5888d1f`, `f7ca8d5` are ancestors of HEAD; `pnpm run typecheck` clean and `pnpm vitest run src/components/domain/ship3d` passes (97 files, 1537 tests); `grep -c "prev.editor === next.editor"` is 2.
