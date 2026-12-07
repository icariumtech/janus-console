---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 08
subsystem: ui
tags: [react-three-fiber, drei, camera-controls, touch, dpr, vitest, encounter-view]

requires:
  - phase: 39-3d-encounter-view-camera-fog-doors-pois
    provides: "CameraRig and cameraModes (plan 01), degradeLadder (plan 05), gestures updateTwist and createTwistTracker (plan 06)"
provides:
  - "HologramCanvas phoneBudget opt-in prop: demand frame loop, coarse-pointer DPR cap, canvas-only touch-action, degrade ladder wiring"
  - "hologram/useCoarsePointer.ts and ship3d/camera/DegradeMonitor.tsx"
  - "ship3d/camera/useTwistGesture.ts with the measured TWIST_SIGN"
  - "poseDiffers and poseFromControls in cameraModes"
  - "CameraRig as a forwardRef: CameraRigHandle { resetView() } and the onPoseDiverged prop (the contract plans 11, 12 and 15 consume)"
affects: [39-11, 39-12, 39-15]

actuals:
  tokens: 13400
  tasks: 3
  commits: 6

plan_head_before: ec44fae4b7d9c45cef43c5d6bb22c5df1bf69381
plan_head_after: ed20228bf3a8d03b541f2027a24661e52e27ad41

tech-stack:
  added: []
  patterns:
    - "Opt-in profile prop with today's behaviour as the default: spread conditional Canvas props so a non-opted caller gets exactly the old JSX"
    - "Degrade stage held in one useState of the shell, fed by an R3F child that only calls back on a stage change (no per-frame React state)"
    - "Passive pointer observers beside camera-controls (never cancel or stop an event)"
    - "Divergence compared against the pose read back from the controls after applying the shared pose"

key-files:
  created:
    - src/components/domain/hologram/useCoarsePointer.ts
    - src/components/domain/ship3d/camera/DegradeMonitor.tsx
    - src/components/domain/ship3d/camera/useTwistGesture.ts
    - src/components/domain/hologram/__tests__/HologramCanvas.phoneBudget.test.tsx
    - src/components/domain/ship3d/camera/__tests__/DegradeMonitor.test.tsx
    - src/components/domain/ship3d/camera/__tests__/useTwistGesture.test.tsx
    - src/components/domain/ship3d/camera/__tests__/cameraPose.test.ts
  modified:
    - src/components/domain/hologram/HologramCanvas.tsx
    - src/components/domain/ship3d/camera/CameraRig.tsx
    - src/components/domain/ship3d/camera/cameraModes.ts

key-decisions:
  - "TWIST_SIGN is +1: increasing the camera-controls azimuth carries the scene clockwise on screen, so the clockwise-positive delta of updateTwist is passed through unchanged. Pinned by a golden on a real top-down CameraControlsImpl; negating the constant turns it red (verified)"
  - "Under phoneBudget the dpr is [1, 1.5] (coarse) or [1, 2] (fine) until the ladder leaves full, then the number 1; the dpr array is memoised so R3F is not handed a new array every render"
  - "Divergence is measured against the pose read back from the controls (getPosition/getTarget end values) right after applying the shared pose, not against restPoseFor, so any clamping by the controls cannot cause a false divergence. A probe on a real instance showed the drift is about 1e-4 world units, far below the tolerance, so this is a robustness choice"
  - "The rest event and controlend both evaluate divergence; the rest event covers twist (which never fires controlend) and the RESET VIEW return"
  - "RESET VIEW uses camera-controls smoothTime 0.5 (omega 2/smoothTime, critically damped) set for the reset only and restored at the next rest or controlstart; under reduced motion it applies the pose with enableTransition false and reports not diverged at once"

patterns-established:
  - "Pose helpers live in cameraModes (pure); the rig reads vectors from the controls and hands plain numbers to them"
  - "Rig imperative API: forwardRef handle plus a change-only callback, both read through refs so a render never re-binds them"

requirements-completed: [VIEW-01, VIEW-02, VIEW-08]

coverage:
  - id: D1
    description: "phoneBudget gives a demand frame loop with DPR [1, 1.5] on a coarse pointer and [1, 2] on a fine one; callers that do not opt in keep the always-on loop, DPR [1, 2], no onCreated and the default OrbitControls"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/HologramCanvas.phoneBudget.test.tsx#keeps the Phase 38 canvas"
        status: pass
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/HologramCanvas.phoneBudget.test.tsx#coarse pointer: dpr [1, 1.5] and a demand frame loop"
        status: pass
    human_judgment: false
  - id: D2
    description: "touch-action none is set on the canvas element only, from onCreated, and never in a stylesheet"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/HologramCanvas.phoneBudget.test.tsx#sets touch-action none on the canvas element only, from onCreated"
        status: pass
    human_judgment: false
  - id: D3
    description: "Sustained slow frames degrade DPR to 1.0 then turn bloom off, never back up, with the bloom config identity unchanged"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/DegradeMonitor.test.tsx#reports dpr1 after a slow window, then bloomOff after another, and never an earlier stage"
        status: pass
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/HologramCanvas.phoneBudget.test.tsx#degrades dpr to 1 at the dpr1 stage and turns bloom off at the bloomOff stage, with the bloom config identity kept"
        status: pass
    human_judgment: false
  - id: D4
    description: "A two-finger twist yaws the view about its vertical axis, and a clockwise twist on screen turns the view clockwise on screen"
    requirement: VIEW-02
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/useTwistGesture.test.tsx#yaws a real top-down camera clockwise on screen for a clockwise twist (sign golden)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Local look-around persists until a shared-view change or RESET VIEW; the rig reports divergence, RESET VIEW returns over 0.5 s (instant under reduced motion), a sharedKey change snaps with no transition"
    requirement: VIEW-02
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/cameraPose.test.ts#reports a diverged pose after a control end, and not diverged again once RESET VIEW settles"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/cameraPose.test.ts#snaps to the rest pose with no transition when the shared key changes, and reports not diverged"
        status: pass
    human_judgment: false
  - id: D6
    description: "On a real touch device the twist yaws in the finger direction, pinch and slide still work, the page does not scroll or rubber-band, and the phone profile (demand loop, degrade) behaves in a real browser"
    requirement: VIEW-08
    verification: []
    human_judgment: true
    rationale: "WebGL, real multi-touch input, camera-controls pointer handling and the page scroll behaviour cannot run in jsdom. The sandbox had no touch device or browser, so the manual check in the plan was not performed."

duration: 40min
completed: 2026-12-07
status: complete
---

# Phase 39 Plan 08: Camera interaction and phone profile Summary

**HologramCanvas gains an opt-in phoneBudget profile (demand loop, coarse-pointer DPR cap, canvas-only touch-action, one-way DPR-then-bloom degrade ladder), and CameraRig gains a measured-sign two-finger twist, divergence reporting and a RESET VIEW handle with a 0.5 s return.**

## Performance

- **Duration:** about 40 min
- **Tasks:** 3 (each RED then GREEN), 6 commits
- **Files:** 7 created, 3 modified; full suite 86 files, 1881 tests green; `pnpm run typecheck` clean

## Accomplishments

- `phoneBudget` is a pure opt-in. Without it the Canvas props are the Phase 38 ones (dpr `[1, 2]`, no `frameloop`, no `onCreated`, same camera, default OrbitControls); the glb path and generated-ship callers are untouched. The `BLOOM` constant is unchanged, so the EffectComposer pass is never rebuilt; only `enabled` flips at the last ladder stage.
- `DegradeMonitor` steps the ladder inside `useFrame` (seconds converted to ms) and calls back only on a stage change, so React state is set at most twice in the life of a canvas.
- `useTwistGesture` is a set of passive pointer observers on the canvas: touch only, at most two pointers, tracker reset whenever either finger lifts, no event ever cancelled or stopped.
- `CameraRig` is now a `forwardRef` exposing `CameraRigHandle.resetView()` and takes `onPoseDiverged`. These are the contract plan 11 (RESET VIEW button), plan 12 (composition) and plan 15 (overlay UI) consume; the button itself is not built here.

## Task Commits

1. Task 1 RED `fa1507c`, GREEN `7ef1230`: phoneBudget profile, useCoarsePointer, DegradeMonitor
2. Task 2 RED `ecc4440`, GREEN `b9c718d`: useTwistGesture, mounted in CameraRig
3. Task 3 RED `9112cd9`, GREEN `ed20228`: poseDiffers, poseFromControls, resetView, onPoseDiverged

## Decisions Made

See `key-decisions` above. The sign of the twist was derived by hand (increasing azimuth carries the scene clockwise on screen) and then confirmed by the golden against real camera-controls code, as the plan required.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** startup
- **Issue:** the worktree HEAD was an ancestor of the expected base with no commits of its own, and had no `node_modules`.
- **Fix:** `git merge --ff-only` to the expected base and a symlink to the main checkout's gitignored `node_modules`.
- **Committed in:** none (no tracked change)

**2. [Rule 1 - Bug in own test] CSS guard test was vacuous**
- **Found during:** Task 1 mutation check
- **Issue:** my first version imported `ShipHologramView.css?raw`; Vitest does not load CSS through imports, so the text was empty and appending `touch-action` to the stylesheet left the test green.
- **Fix:** the test reads the stylesheet from disk with `readFileSync` and asserts it is non-trivial before asserting it has no `touch-action`. Mutation re-run: appending `touch-action: none` turns it red.
- **Committed in:** `7ef1230`

**3. [Plan note] Plan 02 summary not consulted**
- The plan depends on 39-01, 39-05 and 39-06 only; I read 39-01 and the degradeLadder and gestures sources directly. No conflict found.

---

**Total deviations:** 3 (1 blocking, 1 self-corrected test bug, 1 note). **Impact:** none on scope.

## Mutation checks (acceptance criteria)

- Appending `touch-action: none` to `ShipHologramView.css`: the touch-action test goes red (verified, 1 failed).
- Negating `TWIST_SIGN` (+1 to -1): the sign golden goes red (verified, 1 failed). Restored to +1.
- The default-props test asserts the OrbitControls element is present without `cameraRig`; the plan's mutation (deleting the default OrbitControls) was not run separately, the assertion is `container.querySelector('[data-testid="orbit"]')` not null.

## TDD Gate Compliance

- **Task 1 RED `fa1507c`:** signatures-only scaffolds (`useCoarsePointer` returning false, `DegradeMonitor` returning null, an unused `phoneBudget` prop). 6 of 33 tests failed on their planned assertions (`expected [1, 2] to deeply equal [1, 1.5]`, `expected undefined to be 'demand'`, `expected [] to deeply equal [['dpr1']]`, `expected 'false' to be 'true'`); the rest were pre-existing boundary tests and the default-props and no-hint tests, green on purpose. The touch-action RED initially failed with a TypeError (calling an undefined `onCreated`), so I added `expect(typeof onCreated).toBe('function')` first so it fails on an assertion.
- **Task 2 RED `ecc4440`:** scaffold `useTwistGesture` (no listeners), `TWIST_SIGN = -1`. 4 of 7 failed on assertions; the 3 "no rotate" tests (single pointer, mouse and pen, pure pinch, no-cancel) pass vacuously against a no-op, as expected for negative tests.
- **Task 3 RED `9112cd9`:** scaffold `poseDiffers` (false), `poseFromControls` (zeros), `resetView` no-op. 9 of 9 failed on assertions.
- `gsd-tools check tdd-red-evidence` was not run: it rejects Vitest reporter output with multi-line `expected:` diffs (known limitation noted in the dispatch). The RED evidence for all three tasks is the manual semantic check above (assertion failures against behaviourless scaffolds, no import or syntax faults).

## Human check (VIEW-08), not performed

The plan's manual device check (real touch device on the GM console 3D encounter view: twist yaws in the finger direction, pinch and slide still work, no page scroll or rubber-band) was not performed: the sandbox has no touch device or browser. Recorded as coverage item D6 with `human_judgment: true`. To run it: build, hard refresh, open the GM console 3D encounter view on the GM's touch device. Not applicable to `/terminal/` on a phone (project memory).

## Known Stubs

None.

## Threat Flags

None. No new endpoint, auth path or file access; the local camera pose never leaves the browser (T-39-18). T-39-17 mitigations are in place: pointer map capped at two, listeners removed on unmount and when disabled (tested), non-finite deltas ignored by the pure reducers, no per-frame React state.

## Notes for downstream plans

- Nothing yet passes `phoneBudget` or consumes `resetView` and `onPoseDiverged`: plan 12 should set `phoneBudget` on the encounter canvas and hold the rig ref; plan 15 builds the RESET VIEW button over `resetView` and shows it while diverged.
- The rig's twist hook is bound to `gl.domElement`, while drei's CameraControls binds `events.connected || gl.domElement` (usually the canvas parent). Touch pointer events target the canvas, so both receive them; camera-controls itself listens for moves on the document, not via pointer capture.

## Self-Check: PASSED

All created files exist, and all six task commits (`fa1507c`, `7ef1230`, `ecc4440`, `b9c718d`, `9112cd9`, `ed20228`) are ancestors of HEAD.
