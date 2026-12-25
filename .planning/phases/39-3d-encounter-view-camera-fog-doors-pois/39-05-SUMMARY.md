---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 05
subsystem: ship3d-motion
tags: [vitest, tdd, reveal-animation, yaw-tween, degrade-ladder, r3f-prep]

requires:
  - phase: 38
    provides: "scene contract (shipRootRotationY), rotationGolden helpers, SceneRoomNode"
provides:
  - "scene/revealState.ts: pure reveal progress, present-room set, hiding-room retention, settled/animating partition"
  - "camera/rotationTween.ts: unwrapped shortest-path eased yaw tween with retarget and reduced motion"
  - "camera/degradeLadder.ts: one-way DPR-then-bloom quality ladder for the phone budget"
  - "composed-yaw golden: authored deck rotation plus wire offset against the 2D projection at 90 and 270"
affects: [39-07, 39-08, 39-09, 39-10, 39-12]

actuals:
  tokens: 8300
  tasks: 3
  commits: 6

plan_head_before: 923035f88ee5e496c48f40c75b384e3f384a0afc
plan_head_after: f3699ea0b1a677593c2f6e2b8583f2d0f8af5a19

tech-stack:
  added: []
  patterns:
    - "Pure state machines: every timestamp is a parameter, no React or three.js runtime imports, run headless in Vitest"
    - "Unwrapped yaw accumulator: target = previous target + shortestDeltaDeg, so 270 to 0 ends at 360 and presses accumulate"

key-files:
  created:
    - src/components/domain/ship3d/scene/revealState.ts
    - src/components/domain/ship3d/camera/rotationTween.ts
    - src/components/domain/ship3d/camera/degradeLadder.ts
    - src/components/domain/ship3d/scene/__tests__/revealState.test.ts
    - src/components/domain/ship3d/camera/__tests__/rotationTween.test.ts
    - src/components/domain/ship3d/camera/__tests__/degradeLadder.test.ts
  modified:
    - src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts

key-decisions:
  - "REVEAL_DURATION_MS is re-exported from scheduleReveal's DEFAULT_ANIMATION_DURATION_MS; the 3D cascade has no timing constant of its own"
  - "A hiding room with no start time is never retained, so a missing timestamp cannot extend retention (T-39-12)"
  - "Retargeting to the offset the tween already targets (an SSE echo) returns the running tween unchanged instead of restarting the 0.5 s turn"
  - "Ladder ignores zero, negative, non-finite and over-250 ms deltas; the mean is windowMs / frames, so the plan's separate sumMs field is dropped as it always equalled windowMs"
  - "Camera mode switch stays an instant cut; only ship yaw is tweened (UI-SPEC Open Item 2 default, unchanged)"

patterns-established:
  - "Mutation check recorded for the unwrapped accumulator (below)"

requirements-completed: [VIEW-02, VIEW-03, VIEW-08]

duration: 12min
completed: 2026-12-07
status: complete
---

# Phase 39 Plan 05: Motion State Machines Summary

**Three headless, unit-tested state machines for the 3D view: cascade reveal/hide with hiding-room retention, a 0.5 s shortest-path yaw tween, and a one-way DPR-then-bloom degrade ladder, plus a composed-yaw golden against the 2D projection.**

## Accomplishments

- **revealState.ts** (24 tests): `revealProgress` eases out cubic over the shared 400 ms, honouring each entry's `delayMs`; a hiding room mirrors it (1 falling to 0); a pending reveal is exactly 0 and a pending hide exactly 1. `presentRoomIds` returns the revealed set plus hiding rooms still above 0, `retainHidingRooms` re-adds only the previous nodes of hiding rooms absent from the current model, and `partitionRooms` splits every room id into exactly one of settled or animating. GM (empty entries map) and reduced motion give all settled. A `hidingRoomIds` helper is exported in addition to the plan list because retention and the present set both need it.
- **rotationTween.ts** (24 tests): `shortestDeltaDeg` wraps into (-180, 180] so an exact half turn goes positive. The tween target is an unwrapped accumulator: 270 to 0 ends at 360, 0 to 270 ends at -90, repeated presses accumulate by 90. Retarget samples the current angle first, so there is no jump; reduced motion returns a tween at rest on the target. `normalizeDeg` maps back to the wire offset.
- **degradeLadder.ts** (stage mapping plus stepping, tested for idle gaps, spikes, purity, floor and no recovery): full to dpr1 to bloomOff, at most one stage per 3 s window, decided on mean frame time against 33 ms. `dprForStage` caps at 1.0 and never raises a base below 1.
- **rotationGolden.test.ts**: added a "composed yaw" block. For authored 0, 15, 90 and offsets 90, 270 the three corners rotated by `shipRootRotationY(authored + offset)` land on `topDownProjection` at the summed rotation within 9 decimals; an additivity test and a reversed-sign negative control are included. Existing tests untouched.

## Mutation check (acceptance criterion)

Replacing the unwrapped accumulator in `retargetYawTween` with a plain target (`toDeg = offsetDeg`) turned three tests red: "turns 270 to 0 by +90 ... never spinning back", "turns 0 to 270 by -90", and "accumulates repeated presses by 90". The original file was restored and all 24 tests are green.

## Task Commits

| Task | RED | GREEN |
|------|-----|-------|
| 1 reveal state | 0867ad8 test | b5912e2 feat |
| 2 yaw tween + golden | 148d245 test | 4853120 feat |
| 3 degrade ladder | 4234baa test | f3699ea feat |

Verification: `pnpm vitest run src/components/domain/ship3d` is 21 files, 466 tests, all passing; `pnpm run typecheck` prints no `error TS`. Acceptance greps: `performance.now` in revealState.ts is 0, `DEFAULT_ANIMATION_DURATION_MS` is 2, `useFrame` in degradeLadder.ts is 0, `composed` in rotationGolden.test.ts is at least 1.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base was 275 commits behind EXPECTED_BASE**
- **Found during:** startup branch check
- **Issue:** HEAD was 68289cc, an ancestor of the expected base 923035f with none of my own commits, so the plan files did not exist.
- **Fix:** `git merge --ff-only 923035f`. The dispatch note offered `git reset --hard`, but the executor rules prohibit it, and a fast-forward reaches the same state without discarding anything.
- **Files modified:** none (history only).

**2. [Rule 3 - Blocking] No node_modules in the worktree**
- **Fix:** symlinked the main checkout's gitignored `node_modules` into the worktree for test runs (no install performed) and removed the link before finishing.

**3. [Plan interface] LadderState has no `sumMs`**
- The plan listed `{ stage, windowMs, sumMs, frames }`, but because idle gaps add to neither, `sumMs` always equals `windowMs`. Kept `{ stage, windowMs, frames }`; no other plan references `sumMs`.

**4. [Plan test wording] Ladder "never goes back up" test feeds 6000 ms of slow frames, not 3000**
- A long run of fast frames leaves a part-filled window, so the first following slow window is diluted. The behaviour is correct; the test was widened to land one full slow window.

**5. [Additive] Extra exports** `hidingRoomIds` (revealState) and `AnimatingRoom` type; `presentRoomIds` and `partitionRooms` take an optional trailing `reducedMotion`, matching `revealProgress`.

## Known Stubs

None.

## Threat Flags

None. T-39-12 is mitigated and tested: a hiding room is retained only while its entry is live and has a start time; a finished, unknown or untimed hiding id yields no node.

## Self-Check: PASSED

All seven source/test files exist and all six commits (0867ad8, b5912e2, 148d245, 4853120, 4234baa, f3699ea) are ancestors of HEAD. STATE.md and ROADMAP.md were not modified.
