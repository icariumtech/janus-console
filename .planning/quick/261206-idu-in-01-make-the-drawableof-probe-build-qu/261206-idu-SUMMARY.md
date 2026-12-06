---
phase: quick-261206-idu
plan: 01
subsystem: ship3d
tags: [logging, scene-model, review-IN-01, tdd]
requires: []
provides:
  - "buildSceneModel(input, viewer, { quiet? }) with a SceneLog sink on the whole model path"
  - "drawableOf builds its probe quietly"
affects: [ship3d, encounter-hull-normalizer]
tech-stack:
  added: []
  patterns: ["optional trailing log sink defaulting to the console"]
key-files:
  created:
    - src/components/domain/ship3d/scene/sceneLog.ts
  modified:
    - src/components/domain/ship3d/scene/buildSceneModel.ts
    - src/components/domain/ship3d/scene/sceneFault.ts
    - src/components/domain/ship3d/scene/contract.ts
    - src/components/domain/ship3d/scene/generate/shapes.ts
    - src/components/domain/ship3d/scene/generate/hull.ts
    - src/components/domain/encounter/hull/hullNormalizer.ts
    - src/components/domain/ship3d/surfaceChoice.ts
    - codemaps/frontend.md
    - .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
key-decisions:
  - "IN-01 fixed by an optional { quiet } option on buildSceneModel mapped to an internal SceneLog sink"
  - "WR-05 catch-and-log in drawableOf kept"
requirements: [GEN-01]
status: complete
metrics:
  completed: 2026-12-06
  tasks: 3
  files: 14
actuals:
  tokens: 9000
  tasks: 3
  commits: 3
plan_head_before: 6d5ca737a1f6766f70ac1e58eb6fb8439a2b1bb6
plan_head_after: 74e279c48ba82ed8e6a1004ab46bdfaca8614c8b
---

# Phase quick-261206-idu Plan 01: Quiet drawableOf probe Summary

The `drawableOf` probe now builds the scene model quietly, so a fault or warning on a map is logged once, by `Ship3DView`, instead of twice (Phase 38 review IN-01).

## Commits

- `d2ae861` test: RED tests (9 failing at first, then 12 after splitting the six drawableOf throw cases; all names contain `IN-01`)
- `3e008d1` fix: GREEN, the sink threaded through the model path
- `74e279c` docs: IN-01 recorded as fixed in 38-REVIEW-DISPOSITION.md (open 1 -> 0)

## Decisions Made

- (a) IN-01 fixed by an optional `{ quiet }` option on `buildSceneModel`, mapped to an internal `SceneLog` sink (`consoleLog` default, `quietLog`) threaded through `sceneFault`, `resolveDeckSpacing`, `roomOutlines`/`roomShapeParts`, `hullShellOutlines` and the door-drop site. `drawableOf` is the only caller that sets it, as a literal.
- (b) The shared 2D hull normalizer got an optional warn parameter on `normalizeHull` and a `mergeHullsWith(warn, ...hulls)` sibling; `mergeHulls` delegates with the console default. Additive only, so the `[hullNormalizer]` warnings obey the probe's quiet option and the 2D map is unchanged.
- (c) `drawableOf`'s own WR-05 catch-and-log was KEPT. It is a different event (the builder threw, not a fault the model survived); a throw means `Ship3DView` never mounts, so it is the only record; and the probe only runs with dev3d on, so no live-play noise. The WR-05 tests were not changed.
- (d) Accepted trade-off: when the quiet probe judges a map undrawable with no fault or throw (for example no usable centre), the model-path warnings for that map are no longer logged, because `Ship3DView` never mounts for it.
- (e) The renderer generators (`rooms.ts`, `doors.ts`, `floors.ts`) keep default logging: they run once for the mounted model and are not part of the probe.
- (f) `Ship3DView.tsx` was not edited.
- (g) The sixth hull site (`skipped a hull that could not be read`) is threaded but unreachable from data (the normalizer does not throw), so it has no test.
- (h) STATE.md was not edited, the orchestrator owns it.

## Deviations from Plan

None in behaviour. Notes:
- The six `drawableOf` throwing-validator cases are written as one `it.each` of six rows (three throw cases times two `isGM` values).
- The disposition frontmatter has no per-finding source field for any finding, so the `quick 261206-idu (3e008d1)` source is in the table row only; the frontmatter disposition changed to `fixed` and `open` to 0.
- Per the orchestrator constraints, this SUMMARY is not committed here.

## Verification

- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter src/components/gm/views`: 62 files, 1561 tests passed.
- `pnpm run typecheck`: clean.
- Gates: console warn/error code lines in the five ship3d model-path files 7 -> 0; in `hullNormalizer.ts` 2 -> 1; `quiet` in `Ship3DView.tsx` 0.

## Known Stubs

None.

## Self-Check: PASSED

Commits d2ae861, 3e008d1, 74e279c exist; `sceneLog.ts` exists.
