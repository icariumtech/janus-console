---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 01
subsystem: ui
tags: [react-three-fiber, drei, camera-controls, three, vitest, encounter-view]

requires:
  - phase: 38-generated-ship-3d
    provides: "buildSceneModel, playerSceneInput, GeneratedShip, HologramCanvas, the fault gate in Ship3DView"
provides:
  - "narrowToActiveDeck, sceneFloorY, sceneExtent (scene/activeDeck.ts)"
  - "cameraModeFor, restPoseFor, controlLimitsFor, controlActionsFor, rotatedExtent (camera/cameraModes.ts)"
  - "CameraRig: mode-keyed drei CameraControls over an orthographic and a perspective camera"
  - "cameraRig slot on HologramCanvas, fit and yawDeg props on GeneratedShip"
  - "encounter prop and EncounterSurface type on Ship3DView"
affects: [39-02, 39-08, 39-12, 39-13, phase-40]

actuals:
  tokens: 14900
  tasks: 2
  commits: 4

plan_head_before: 923035f88ee5e496c48f40c75b384e3f384a0afc
plan_head_after: 00511c4797f4092bd99490128efa33ea79fbb9ea

tech-stack:
  added: []
  patterns:
    - "Pure camera maths in camera/cameraModes.ts; the R3F rig only applies it"
    - "Camera snap keyed on one string (mode|rotation offset|deck), so polling re-renders never undo local pan and zoom"
    - "Narrow the SceneInput to the active deck after the fault gate, before buildSceneModel"

key-files:
  created:
    - src/components/domain/ship3d/scene/activeDeck.ts
    - src/components/domain/ship3d/camera/cameraModes.ts
    - src/components/domain/ship3d/camera/CameraRig.tsx
    - src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts
    - src/components/domain/ship3d/camera/__tests__/cameraModes.test.ts
    - src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts
  modified:
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/domain/ship3d/GeneratedShip.tsx
    - src/components/domain/hologram/HologramCanvas.tsx
    - src/components/domain/encounter/EncounterView.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx

key-decisions:
  - "sceneExtent measures a symmetric box about the ship centre (the world origin and camera anchor), so the rest pose at target (0, floorY, 0) always frames the whole footprint even when the deck is off-centre"
  - "The footprint is turned by rotationDeg + offset (rotatedExtent) before framing, so a 90 degree step re-fits the viewport instead of cropping"
  - "When the fit zoom exceeds the 96 px cell cap, the fit zoom wins and is both floor and cap (min never exceeds max)"
  - "Orbit minDistance is the cap distance clamped to the rest distance, so a tiny deck is never forced to start inside its own minimum"
  - "Mouse left-drag in top-down is the rotate action (yaw, polar locked) and there is no Shift-drag yaw, per D-04 literal text (UI-SPEC Open Items 5 and 15): intentional difference, to be tracked as pending-user-decision in PARITY"
  - "The narrowed draw model is built with quiet: true, because the full-input build already logged every warning"

patterns-established:
  - "Mode-keyed CameraControls: key={mode} remounts controls for the new camera; both camera objects persist in useMemo"
  - "Per-mode action objects cached per ACTION object, so drei's every-render prop re-apply sees identical references"

requirements-completed: [VIEW-01, VIEW-02]

coverage:
  - id: D1
    description: "The wire encounter_projection selects the camera mode (top-down to orthographic, iso to perspective orbit) with no new wire field"
    requirement: VIEW-01
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts#maps iso to the orbit camera with a 90 degree yaw, top-down to top-down, garbage to top-down and 0"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#takes the orbit camera and the yaw from the wire orientation, with no auto-fit (D-01, D-R2)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The wire encounter_rotation_offset turns the ship on top of the authored deck rotation"
    requirement: VIEW-02
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts#maps iso to the orbit camera with a 90 degree yaw, top-down to top-down, garbage to top-down and 0"
        status: pass
    human_judgment: false
  - id: D3
    description: "Only the active deck is drawn, and a hidden room never reaches the player model (T-39-01)"
    requirement: VIEW-01
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts#draws 4 rooms and no door of the hidden room for the narrowed player input"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#draws the active deck only, building the model from the narrowed input (D-R3)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Top-down orientation matches the 2D map at offset 0 (grid +x right, grid +y down) and both modes frame the footprint inside the viewport minus the margin"
    requirement: VIEW-01
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/cameraModes.test.ts#orientation golden: top-down matches the 2D map at rotation offset 0"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/cameraModes.test.ts#framing: the footprint fits the viewport minus the margin (D-02)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Per-mode mouse and touch actions and the zoom, polar and pan limits are applied to a real camera-controls instance"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts#a real camera-controls instance accepts the actions"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/cameraModes.test.ts#controlLimitsFor (D-04)"
        status: pass
    human_judgment: false
  - id: D6
    description: "In a real browser, the terminal switches between the straight-down orthographic view and the perspective orbit view without a blank canvas, the rotate button yaws the ship and snaps the camera to rest, and dragging works in both modes (including the keyed orthographic-to-perspective CameraControls swap)"
    requirement: VIEW-01
    verification: []
    human_judgment: true
    rationale: "WebGL, the live SSE wire, pointer and touch input and the CameraControls remount cannot run in jsdom. The sandbox had no browser and no running Django with JANUS_DEV_3D, so the plan's human-check was not performed."

duration: 25min
completed: 2026-12-07
status: complete
---

# Phase 39 Plan 01: Encounter tracer, camera rig and active-deck narrowing Summary

**A player display on the dev switch now draws the active deck only, with the camera mode (orthographic top-down or perspective orbit) and the ship yaw read straight off the wire `encounter_projection` and `encounter_rotation_offset`, through a mode-keyed drei CameraControls rig behind a new `cameraRig` slot on HologramCanvas.**

## Performance

- **Duration:** about 25 min
- **Completed:** 2026-12-07
- **Tasks:** 2 (a tracer and a hardening task, each as RED then GREEN)
- **Files modified:** 11 (6 created, 5 modified), 4 commits

## Accomplishments

- One thin path through every layer the phase will touch: `EncounterView` to `Ship3DView` (fault gate first, then `narrowToActiveDeck`, then the viewer-aware `buildSceneModel`) to `HologramCanvas` `cameraRig` to `CameraRig` and `GeneratedShip` (`fit={false}`, `yawDeg`). No later plan has to change this architecture.
- Camera maths is pure and tested headless: rest pose, fit-zoom floor, 96 px cell cap, orbit polar 10 to 80 degrees, 25 percent pan box, and per-mode mouse and touch actions. The goldens run through a real camera-controls instance constructed in jsdom.
- The Phase 38 glb path, the `HologramCanvas` defaults (OrbitControls when no rig is given) and `geometryKey` are unchanged. `buildSceneModel.ts` and `geometryKey.ts` were not edited.
- Full suite green: 70 files, 1665 tests. `pnpm run typecheck` clean.

## Task Commits

1. **Task 1 RED** - `ed571c7` (test): tracer test plus signatures-only scaffolds, 6 of 6 failing on their assertions
2. **Task 1 GREEN** - `d94066e` (feat): activeDeck, cameraModes, CameraRig, HologramCanvas slot, GeneratedShip fit and yaw, Ship3DView encounter prop, EncounterView wiring, Ship3DView encounter tests
3. **Task 2 RED** - `f84f194` (test): camera mode, limits and action tests, 10 failing
4. **Task 2 GREEN** - `00511c4` (feat): `controlLimitsFor`, `controlActionsFor`, rig applies limits, actions and pan boundary

## Files Created/Modified

- `src/components/domain/ship3d/scene/activeDeck.ts` - `narrowToActiveDeck` (one deck, one hull entry, everything else untouched), `sceneFloorY`, `sceneExtent`
- `src/components/domain/ship3d/camera/cameraModes.ts` - pure mode mapping, rest pose, `rotatedExtent`, limits, actions
- `src/components/domain/ship3d/camera/CameraRig.tsx` - two cameras, default-camera swap, keyed CameraControls, snap on `sharedKey`
- `src/components/domain/ship3d/Ship3DView.tsx` - `EncounterSurface`, `encounter` prop, memoised `EncounterHologram`
- `src/components/domain/ship3d/GeneratedShip.tsx` - `fit` and `yawDeg` props
- `src/components/domain/hologram/HologramCanvas.tsx` - `cameraRig` slot replacing the default OrbitControls when given
- `src/components/domain/encounter/EncounterView.tsx` - passes the wire orientation and `currentDeckId`
- Tests: `encounterTracer.test.ts` (6), `cameraModes.test.ts` (24), `cameraControls.actions.test.ts` (6), 6 new cases in `Ship3DView.test.tsx`

## Decisions Made

See `key-decisions` above. The two most consequential: the extent is a symmetric box about the ship centre and is rotated by the total yaw before framing; and top-down mouse left-drag is the rotate action (yaw) with no Shift-drag yaw, an intentional difference from the UI-SPEC gesture table (Open Items 5 and 15) to be recorded as `pending-user-decision` in PARITY.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** startup
- **Issue:** the worktree HEAD was an ancestor of the expected base (no commits of its own) and had no `node_modules`.
- **Fix:** fast-forwarded to the expected base with `git merge --ff-only` (no reset, since `reset --hard` is prohibited for this role) and symlinked the main checkout's gitignored `node_modules`.
- **Committed in:** none (no tracked change)

**2. [Rule 3 - Blocking] `CameraRig` mock added in Task 1, not Task 2**
- **Found during:** Task 1 verification
- **Issue:** `Ship3DView.tsx` now imports `CameraRig`, which reads `CameraControlsImpl` from drei at module load; the existing drei mock in `Ship3DView.test.tsx` lacks it, so the whole file would have gone red in the Task 1 commit.
- **Fix:** added the `CameraRig` mock (and `cameraRig`, `fit`, `yawDeg` echoes) to `Ship3DView.test.tsx` in the Task 1 GREEN commit, with 6 encounter-surface tests. Task 2 needed no further change to that file.
- **Committed in:** `d94066e`

**3. [Rule 1 - Plan claim] The up-vector mutation does not flip screen-right**
- **Found during:** Task 2 mutation check
- **Issue:** the plan says setting `camera.up` to (0, 0, -1) turns the screen-right assertion red. Geometrically it does not: looking straight down with up = -Z still gives right = +X and down = +Z.
- **Fix:** the golden keeps both the orientation assertions and an explicit `camera.up` equals (0, 1, 0) assertion; the mutation turns exactly that assertion red (verified), so the invariant is still guarded.
- **Committed in:** `f84f194` (Task 2 RED commit)

**4. [Rule 2 - Missing] Empty narrowed model draws nothing**
- **Found during:** Task 1
- **Issue:** with `encounter` set, the active deck can hold no revealed room while other decks do, so the full model has nodes but the narrowed one has none.
- **Fix:** `Ship3DView` returns null for an empty narrowed model (no empty canvas), matching the existing zero-node rule. Note for plan 02 and the UI-SPEC Open Item 17: `EncounterView` still decides 2D versus 3D from the full model, so this case shows nothing rather than the 2D empty caption. Not fixed here (out of this plan's files).

---

**Total deviations:** 4 (2 blocking, 1 plan-claim correction, 1 missing-case). **Impact:** none on scope.

## TDD Gate Compliance

- **Task 1 RED:** `ed571c7`. Six tests ran and failed on their planned assertions against a signatures-only scaffold (wrong on purpose); no import, syntax or fixture fault. `gsd-tools check tdd-red-evidence` returned `INVALID_RED (invalid_record)` for every Vitest report format tried (`tap-flat`, `tap`): Vitest prints multi-line `message`, `actual` and `expected` values that the TAP adapter reports as "Non-TAP data" and "Malformed TAP". The classifier could not machine-validate the RED, so the RED evidence is the semantic inspection only: the run output showed `expected { rotation: false, door: true } to be null`, `expected 'top-down' to be 'orbit'`, `expected 0 to be greater than 1` and `expected [] to have a length of 4`, each on the planned assertion. Flagging this for the TDD review: it is a reporter limitation, not an unexpected green.
- **Task 1 GREEN:** `d94066e`. **Task 2 RED:** 10 failing tests (`controlLimitsFor is not a function`, `controlActionsFor is not a function`), 20 pre-existing-behaviour tests passing; **Task 2 GREEN:** `00511c4`. The 20 passing tests in Task 2 RED are hardening tests of Task 1 behaviour (golden and framing) and were green on purpose.
- No REFACTOR commit.

## Issues Encountered

- Browser check not performed (see below).
- `THREE.WARNING: Multiple instances of Three.js being imported` appears in the camera tests (drei and the test import different three copies' module graphs under pnpm). It is a warning only and also appears in the existing `Ship3DView.test.tsx`.

## Pending human check (not performed)

The plan's `<human-check>` needs a real browser with Django running and `JANUS_DEV_3D=True`; neither was available in this sandbox. To do: `pnpm run build`, hard refresh (Ctrl+Shift+R, per project memory), open `/terminal/` on a deck-map location, as GM switch ISO and TOP DOWN and press rotate. Expect: no blank canvas, straight-down orthographic versus perspective orbit, ship yaw changes and the camera returns to rest after a rotate, dragging works in both modes. **The result of the orthographic-to-perspective `CameraControls` swap is therefore unrecorded.** If the keyed swap misbehaves, the plan's fallback is to remount the whole rig with `key={mode}` including both camera objects, without changing the `CameraRig` props. Also confirm the bloom composer survives the default-camera swap (it rebuilds once on the camera change by design).

## Known Stubs

None.

## Threat Flags

None. T-39-01 is mitigated and tested (narrowing only drops decks and hull entries; the viewer-aware filter still runs on the narrowed input; the tracer test asserts no hidden room or door-of-hidden-room in the player model). T-39-02 is covered by `toViewOrientation`'s closed enums (garbage input pinned to top-down and 0). T-39-SC: no dependency added.

## Next Phase Readiness

- Plans 02, 08, 12 and 13 can build on `CameraRig`, the `cameraRig` slot and `EncounterSurface`. Plan 08 still owes the twist-to-yaw handler (camera-controls 3.1.2 has none).
- Open: the browser check above, and PARITY tracking for the two departed gesture rows.

## Self-Check: PASSED

---
*Phase: 39-3d-encounter-view-camera-fog-doors-pois*
*Completed: 2026-12-07*
