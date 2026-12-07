---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 09
subsystem: ship3d-scene
tags: [three, r3f, vitest, tdd, reveal-animation, yaw-tween, demand-frameloop, fog-of-war]

requires:
  - phase: 39 plan 01
    provides: CameraRig owns the camera; this scene renders content only
  - phase: 39 plan 05
    provides: revealState (partitionRooms, hidingRoomIds, revealProgress) and rotationTween
  - phase: 39 plan 07
    provides: buildEncounterContent, createNodeGeometryCache
provides:
  - createSceneController, SceneController, SceneControllerInputs, TickResult (scene/sceneController.ts)
  - createYawDriver, YawDriver (camera/yawDriver.ts)
  - EncounterScene, SceneContext, EncounterSceneProps (EncounterScene.tsx)
affects: [39-10, 39-12, 39-13]

tech-stack:
  added: []
  patterns:
    - "Headless controller plus thin R3F glue: all motion and fog logic runs in Vitest with time as a parameter"
    - "useSyncExternalStore over a controller subscription, so React re-renders only when the drawn set or door anchors change"
    - "Scaffold-then-test RED: a signature-only module that throws, so every RED fails on a thrown scaffold error, never an import fault"

key-files:
  created:
    - src/components/domain/ship3d/scene/sceneController.ts
    - src/components/domain/ship3d/camera/yawDriver.ts
    - src/components/domain/ship3d/EncounterScene.tsx
    - src/components/domain/ship3d/scene/__tests__/sceneController.test.ts
    - src/components/domain/ship3d/camera/__tests__/yawDriver.test.ts
  modified: []

key-decisions:
  - "The controller rebuilds on a signature of (model.key, viewer, deck, wall height, every room/door revealed flag and effective door status, room visibility) plus an animation-membership key (which room is pending, transient or settled and in which direction). Between rebuilds tick only calls setProgress on the transient rooms"
  - "Retention is two-layered: the controller retains a hiding room only while revealState reports progress above 0, and buildEncounterContent separately skips a retained room that has no animating entry. Either layer alone keeps a hidden room out after its fade (T-39-19)"
  - "The last-known room node store survives a hook lag: a node that left the model is remembered while any hiding entry exists, and forgotten 1.5 s after it leaves with no hiding entry. It is memory only; a node is drawn solely while a hiding entry runs"
  - "doors() and drawnRoomIds() return a stable reference until their content changes, which is what makes useSyncExternalStore safe; subscribers are told when the drawn set or the door anchor signature (id, status, rounded position) changes, not on every rebuild"
  - "The component holds the controller and driver in one useState handle and replaces it if an effect re-run finds a disposed controller, so dispose-on-unmount is safe under StrictMode"
  - "The plate and hull parts are mounted with assembleRoot, in a third group beside content.root and the transient group, as the plan 07 summary required"

patterns-established:
  - "A rebuild count is asserted exactly (3 for one reveal: initial, start, finish)"

requirements-completed: [VIEW-02, VIEW-03, DET-04]

duration: 30min
completed: 2026-12-07
status: complete
commits: 5
plan_head_before: 54d42d65455b1e85e049fccfab5dcf96c0306a85
plan_head_after: 8393d45f3bf3f957c34e1174870e73b73553a2ab
actuals:
  tokens: 11500
  tasks: 3
  commits: 5

coverage:
  - id: D1
    description: "A revealed room waits while pending, rises over 400 ms on the 2D stagger, then settles into the merge; exactly three rebuilds for one reveal"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneController.test.ts#Test 2"
        status: pass
    human_judgment: false
  - id: D2
    description: "A hidden room falls from full height and holds no vertex anywhere once its entry is over; a pending hide stays at full height"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneController.test.ts#Test 3"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneController.test.ts#Test 4"
        status: pass
    human_judgment: false
  - id: D3
    description: "A GM display and a reduced-motion display change rooms instantly, with no transient meshes and no retention"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneController.test.ts#Test 5"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneController.test.ts#Test 6"
        status: pass
    human_judgment: false
  - id: D4
    description: "Content swaps imperatively in one stable group, is disposed exactly once, reuses cached node geometry across rebuilds and prunes the cache to the live nodes"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneController.test.ts#Test 1, Test 7, Test 8, Test 12, Test 13"
        status: pass
    human_judgment: false
  - id: D5
    description: "The drawn-room set and door anchors follow the drawn content and subscribers hear only real changes, so details, POIs and vents can follow their room"
    requirement: DET-04
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneController.test.ts#Test 10, Test 11"
        status: pass
    human_judgment: false
  - id: D6
    description: "The ship turns by the 0.5 s eased shortest-path tween, through the group rotation only, with no jump on retarget and a closed offset enum"
    requirement: VIEW-02
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/camera/__tests__/yawDriver.test.ts"
        status: pass
    human_judgment: false
  - id: D7
    description: "With frameloop demand the scene invalidates only on new inputs, a yaw offset change, or while a reveal or yaw tween runs"
    verification:
      - kind: other
        ref: "tsc plus code read of EncounterScene.tsx useFrame; browser confirmation is plan 12"
        status: pass
    human_judgment: true
---

# Phase 39 Plan 09: Live Encounter Scene Summary

**A headless scene controller turns the 2D map's reveal entries into timed room rises and falls over merged content (retaining a hiding room only while it fades), a yaw driver turns the ship through the shortest 0.5 s eased path, and a thin R3F component mounts both and invalidates the demand frame loop only while something moves.**

## Performance

- **Duration:** about 30 min
- **Tasks:** 3, 5 commits (tasks 1 and 2 each RED then GREEN, task 3 one commit)
- **Files:** 5 created, 0 modified

## Accomplishments

- **Controller (task 1).** `createSceneController` owns the stable `group`, the shared geometry cache and the partition of rooms. Per tick it records when each entry was first seen, asks `revealState` which rooms are hiding, retains the previous node of a hiding room that left the model, partitions into settled and animating, and rebuilds only when the model signature or the animation-membership key changed. It then calls `setProgress` on each transient room. Children mounted: the merged `content.root`, a group of the transient rooms, and the assembled plate and hull parts (the last two are not children of `content.root`, per the plan 07 note). After each rebuild the old content is disposed once and the cache is pruned with `cache.keyOf(...)` for every live node (rooms, doors, retained rooms).
- **Drawn set and doors.** `drawnRoomIds()` is the settled rooms plus transient rooms plus a pending hide, excluding a pending reveal (GM: every room). `doors()` is the current content's door anchors. `subscribe` fires when the drawn set or the door anchor signature changes, not on every rebuild; both getters return a stable reference between changes.
- **Yaw driver (task 2).** `createYawDriver` wraps `rotationTween`: `setOffset` validates the closed enum {0, 90, 180, 270} and retargets, `setAuthored` changes the authored part with no tween, `apply` writes `target.rotation.y = shipRootRotationY(authoredDeg + sampled degrees)`.
- **EncounterScene (task 3).** Creates the controller and driver once, runs `useRoomRevealAnimations` (enabled for a player without reduced motion), feeds the controller in a layout effect, sets the authored rotation before the first frame, retargets the yaw on an offset change, and runs `controller.tick` plus `driver.apply` in `useFrame`. It calls `invalidate()` when either reports animating or content changed. The drawn set and doors come through `useSyncExternalStore`, so there is no per-frame React state; `useState` appears only for the handle.

## Task Commits

| Task | RED | GREEN |
|------|-----|-------|
| 1 scene controller | 44d56b5 test (13 failing against a throwing scaffold) | b3cfde8 feat |
| 2 yaw driver | 02cc33b test (8 failing against a throwing scaffold) | 9a27015 feat |
| 3 EncounterScene | n/a (glue, no behaviour test possible without WebGL) | 8393d45 feat |

Verification: `pnpm vitest run src/components/domain/ship3d` is 48 files and 775 tests, all passing; `pnpm run typecheck` prints no `error TS`. Acceptance greps: `setTimeout|setInterval|performance.now|Date.now` in sceneController.ts is 0; `from 'react'|@react-three` in sceneController.ts and yawDriver.ts is 0; in EncounterScene.tsx `useRoomRevealAnimations` is 3, `invalidate` is 8, `Bounds` is 0 and `useState` is 2 (the import and the handle).

## Mutation checks (recorded as the plan requires)

- **Test 3 retention (acceptance criterion).** Replacing `hidingRoomIds(...)` in the controller with "every last-known node absent from the model" and also synthesising a settled animating entry for each, so a hidden room is kept after its entry ends, turned three tests red: Test 3 (`expected 68 to be +0`, the vault vertices remain), Test 10 (drawn set holds `h` after its fade) and Test 12 (the pruned live set still holds the vault key). Reverted; 13 of 13 green.
- **The weaker mutation does not fail.** Retaining every hiding-entry room without the progress check (leaving the animating map as is) passes all 13 tests, because `buildEncounterContent` independently skips a retained room with no animating entry (plan 07's finished-hide rule). That is the second protection layer working as designed, not a gap in Test 3; the strong mutation above defeats both layers and is caught.

## TDD Gate Compliance

Tasks 1 and 2 each have a RED commit (tests against a scaffold that throws `not implemented`, so every failure is the thrown scaffold error rather than a missing import) followed by a GREEN commit. No REFACTOR commits. `gsd-tools check tdd-red-evidence` was not run: the plan type is `execute`, and earlier plans of this phase found the checker rejects Vitest reporter diffs; the RED evidence is the semantic check above (13 and 8 failing tests before each GREEN). Task 3 has no `tdd` flag and no RED.

## Decisions Made

See `key-decisions`. Worth highlighting for plans 10 and 12:

- Mount order and overlay anchoring: `children(ctx)` renders inside the yaw group, so overlays inherit the ship yaw and use ship-root coordinates, the same space as `DoorAnchor.position`.
- `rooms` must keep a stable identity between polls: it is a dependency of the 2D hook's effect, which would otherwise re-run `scheduleReveal` each render.
- `SceneContext.root` is the yaw group (set through `rootRef` too), the object picking and label projection should use.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** startup
- **Issue:** HEAD (68289cc) was an ancestor of the expected base 54d42d6, with a clean tree and no commits of my own, and `node_modules` was missing.
- **Fix:** `git merge --ff-only 54d42d6` (no reset) and a symlink to the main checkout's gitignored `node_modules`. Nothing installed. The symlink is untracked and ignored, never committed.

**2. [Plan test wording] Test 2 timings**
- **Found during:** test design
- **Issue:** the plan says `tick(1600)` is "at or above 0.99" for a reveal with delay 125 first seen at 1000, but the entry finishes at 1525 (delay plus 400 ms) and is settled by 1600, so no transient exists then.
- **Fix:** the test reads the progress at 1500 (0.9998) and checks the room is settled at 1600. The rebuild count is still exactly 3, which requires the first tick to see the room already in the model (initial, start, finish). A model change and an entry arriving in separate `setInputs` calls would be a fourth rebuild, which is correct behaviour (a model change is a rebuild).

**3. [Additive] Extra controller surface**
- `createSceneController({ cache })` takes an optional cache (so a test can watch reuse and pruning), and the controller exposes `content()` and `isDisposed()`. `content()` returns the current merged content for picking and tests; `isDisposed()` lets the component replace a disposed handle. `buildEncounterContent.ts` was not edited.

---

**Total deviations:** 1 blocking fix, 1 test-timing correction, 1 additive surface; no scope change.

## Issues Encountered

None blocking. Notes for the browser check (plan 12):

- **One-render lag on hide.** The 2D hook delivers its entries in a state update after the visibility change, so the model that drops a room can render one pass before the hiding entry arrives. In that pass the controller builds without the room (it must not draw a hidden room without a running entry). If the browser check shows a one-frame flicker of the vanishing room, the fix belongs in plan 12's composition (hold the previous visibility until the entries land), not in the fog logic.
- **No jsdom render test for `EncounterScene`.** R3F intrinsic elements need a WebGL canvas; the component is covered by the controller and yaw driver tests, `tsc`, and the plan 12 browser check. The demand-loop invalidation rule is verified by code read only.
- `knip.json` exists: `EncounterScene`, `createSceneController` and `createYawDriver` are unused until plans 10 and 12 land, so a knip run may flag them in the interim.

## Known Stubs

None.

## Threat Flags

None. T-39-19 is mitigated and tested with a recorded mutation (above); T-39-20 is mitigated (rebuild count asserted exactly, geometry reused through the cache, content disposed once per swap, `dispose` idempotent and later inputs ignored); T-39-SC: no dependency added.

## Self-Check: PASSED

All five created files exist (sceneController.ts, yawDriver.ts, EncounterScene.tsx and the two test files); commits 44d56b5, b3cfde8, 02cc33b, 9a27015 and 8393d45 are ancestors of HEAD; STATE.md and ROADMAP.md were not modified.
