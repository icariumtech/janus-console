---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 06
subsystem: ui
tags: [ship3d, camera, gestures, picking, labels, vitest, pure-functions]
requires: []
provides:
  - "camera/gestures.ts: isTap, pickNearest, createTwistTracker, updateTwist, TAP_MAX_MOVE_PX, TAP_MAX_MS, PICK_RADIUS_PX, TWIST_DEADBAND_RAD"
  - "camera/labelOverlap.ts: placeLabels, estimateLabelSize and the label size constants"
  - "camera/floatingPlacement.ts: placeFloating, anchorVisible, VIEWPORT_MARGIN_PX, ANCHOR_OFFSET_PX"
affects: [39-08, 39-11, 39-14]
tech-stack:
  added: []
  patterns: ["pure CSS-px functions with no DOM, React or three.js", "immutable reducer for the twist tracker"]
key-files:
  created:
    - src/components/domain/ship3d/camera/gestures.ts
    - src/components/domain/ship3d/camera/labelOverlap.ts
    - src/components/domain/ship3d/camera/floatingPlacement.ts
    - src/components/domain/ship3d/camera/__tests__/gestures.test.ts
    - src/components/domain/ship3d/camera/__tests__/labelOverlap.test.ts
    - src/components/domain/ship3d/camera/__tests__/floatingPlacement.test.ts
  modified: []
key-decisions:
  - "Twist tracker is an immutable reducer exposing prevAngleRad, accumulatedRad and active; any pointer count other than two, or a non-finite pointer, resets it"
  - "placeLabels returns order as the visible ids in placement order (y ascending, then id); hidden labels are absent from order"
  - "placeFloating pins to the 16 px margin for a non-finite anchor, size or viewport instead of throwing"
requirements-completed: [VIEW-05, VIEW-08]
duration: 12min
completed: 2026-12-07
status: complete
actuals:
  tokens: 14000
  tasks: 3
  commits: 6
plan_head_before: 923035f88ee5e496c48f40c75b384e3f384a0afc
plan_head_after: b99bbfe94799e0f5d41672340586fa23002d2479
---

# Phase 39 Plan 06: Interaction maths Summary

**Pure headless maths for the 3D view: 10 px / 300 ms tap rule, 22 px nearest-anchor picking, a dead-banded two-finger twist reducer, greedy y-ascending room-label overlap and clamp-and-flip floating card/menu placement.**

## Performance

- Duration: about 12 minutes
- Tasks: 3 of 3, each done RED then GREEN (6 commits)
- Tests: 49 passing (gestures 24, labelOverlap 10, floatingPlacement 15); `pnpm run typecheck` clean

## Accomplishments

- gestures.ts: `isTap` (move at most 10 px, duration strictly under 300 ms, non-finite rejected), `pickNearest` (22 px radius, squared-distance, ties by array order, non-finite skipped, generic over the caller's target type) and `updateTwist` (atan2 angle, wrapped to (-PI, PI], 6 degree dead band, crossing frame applies only the excess, positive is clockwise on screen). Pinch and slide leave the angle unchanged and never activate.
- labelOverlap.ts: `estimateLabelSize` (7.2 px advance + 1 px spacing per char + 8 px padding; 12 px x 1.2 + 4 px height) and `placeLabels` (sort a copy by y then id, keep a label only if it does not strictly overlap a kept box; touching edges allowed; non-finite labels hidden).
- floatingPlacement.ts: `placeFloating` for the card (above-right, 16 px offset) and menu (above, centred), flip below at the top margin, flip a card left at the right margin, clamp into the 16 px margin band, pin when it cannot fit; `anchorVisible` is inclusive of edges and false for non-finite.
- All three modules are free of DOM, React and three.js (`grep -c "document\|window"` on gestures.ts is 0).

## Task Commits

| Task | Commit | What |
|------|--------|------|
| 1 RED | 0523854 | test(39-06): failing gesture tests |
| 1 GREEN | a5f2794 | feat(39-06): tap, pick and twist tracker |
| 2 RED | 573694a | test(39-06): failing label overlap tests |
| 2 GREEN | 0c0bd29 | feat(39-06): greedy label overlap rule |
| 3 RED | 6e98a2e | test(39-06): failing floating placement tests |
| 3 GREEN | b99bbfe | feat(39-06): floating placement |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** startup
- **Issue:** The worktree HEAD (68289cc) was an ancestor of the expected base (923035f) with no commits of its own, so the phase plan files were absent; `node_modules` was also missing.
- **Fix:** `git reset --hard 923035f` as the dispatch instructions allow for a worktree with no commits, and `pnpm install --frozen-lockfile --offline` to restore dependencies from the lockfile (no new packages added).
- **Files modified:** none tracked.

**2. [Test arithmetic] Seam-crossing expectation**
- The plan's wrap test is satisfied as written (2 degrees across the seam, accumulated exposed as `accumulatedRad`); one extra three-frame sequence checks the applied delta (4 degrees: 10 accumulated minus the 6 degree dead band). No behaviour change.

Otherwise the plan was executed as written.

## Issues Encountered

None.

## Known Stubs

None. The modules are intentionally unwired; plan 08 (twist into the rig), plan 14 (picking and label layers) and plan 11 (card and menu placement) consume them.

## Threat Flags

None. T-39-13 is mitigated: every function ignores or rejects non-finite input and never throws (tests feed NaN and Infinity). T-39-14 is out of scope here: picking only returns a target, the action gating lives in plans 11, 14 and 15.

## Next Phase Readiness

Plans 08, 11 and 14 can import the three modules directly. Plan 13 should note in PARITY that room labels are placed in screen-space y-ascending order.

## Self-Check: PASSED

All six created files exist and all six task commits are ancestors of HEAD.
