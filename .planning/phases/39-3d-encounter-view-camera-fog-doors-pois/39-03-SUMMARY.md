---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 03
subsystem: ship3d
tags: [three, geometry, walls, details, vents, vitest, tdd]
requires:
  - phase: 38 (ship3d scene model)
    provides: roomOutlineSegments, shapes.ts guards, contract.ts constants, sceneLog
provides:
  - roomWallGeometry, wallBaseY, wallHeightFor, WALL_HEIGHT_DEFAULT (generate/walls.ts)
  - detailLinePositions, detailFillPositions, DETAIL_LIFT, usableCoordinate (generate/details.ts)
  - ventLinePositions, VENT_LIFT (generate/vents.ts)
  - deckplanFixture test helper (readDeckplan, loadShip, deckById, largestDeckByRooms, RealDeck)
affects: [39-07, 39-10]
tech-stack:
  added: []
  patterns: [pure position-array builders, warn-once-and-skip for untrusted authored numbers]
key-files:
  created:
    - src/components/domain/ship3d/scene/generate/walls.ts
    - src/components/domain/ship3d/scene/generate/details.ts
    - src/components/domain/ship3d/scene/generate/vents.ts
    - src/components/domain/ship3d/scene/__tests__/walls.test.ts
    - src/components/domain/ship3d/scene/__tests__/details.test.ts
    - src/components/domain/ship3d/scene/__tests__/vents.test.ts
    - src/components/domain/ship3d/scene/__tests__/helpers/deckplanFixture.ts
  modified: []
key-decisions:
  - "Wall normals are made outward by probing a point just off each outline segment against the room footprint (rect segments from mergeCollinear carry no direction), then the quad winding is flipped to match."
  - "detailFillPositions validates silently; detailLinePositions owns the one warning per skipped entry, so a caller that builds both from one list does not double-warn."
  - "usableCoordinate (finite and within 10 000) lives in details.ts and vents.ts imports it, because shapes.ts must not be edited and its guard is private."
status: complete
commits: 6
plan_head_before: 923035f88ee5e496c48f40c75b384e3f384a0afc
plan_head_after: 0d6d2f517c0b98672832347aa642f9a5b8604885
actuals:
  tokens: 9500
  tasks: 3
  commits: 6
completed: 2026-12-07
---

# Phase 39 Plan 03: Wall, Detail and Vent Geometry Builders Summary

Three pure geometry builders for the encounter view (room walls, flat blueprint detail linework and fills, flat vent polylines) plus a shared real-deckplan test helper, all headless and unit tested.

## What was built

- **walls.ts**: `roomWallGeometry(node, centre, { height, local })` extrudes `roomOutlineSegments` into side-only quads (non-indexed, `position` and `normal` only). Because it reuses the outline segments, the shared edge of two touching rects gets no wall, and polygon holes, circles (48 quads) and chamfers (one quad per ring edge) follow the outline. `local: true` gives Y in [0, height] so a mesh at `wallBaseY` can scale about the floor. `wallHeightFor` caps the height at half the deck spacing.
- **details.ts**: `detailLinePositions` (open or closed polylines, circles at 48 segments) and `detailFillPositions` (filled closed shapes and circles, `ShapeUtils` triangulation, up-facing winding). Both apply `gridToWorld` and lift by `DETAIL_LIFT` 0.01.
- **vents.ts**: `ventLinePositions` with `VENT_LIFT` 0.015 (above `DETAIL_LIFT`).
- **deckplanFixture.ts**: the single YAML loader for later real-data tests. `loadShip` reproduces nodeCount.test.ts's file-local `load(slug)`; nodeCount.test.ts is untouched.

## Verification

- `pnpm vitest run src/components/domain/ship3d/scene`: 19 files, 368 tests pass (Phase 38 goldens unchanged). New: walls 16, details 11, vents 5.
- `pnpm run typecheck`: clean.
- Acceptance greps: `roomOutlineSegments` in walls.ts (5), `extrudeOutlines` 0, `detailNormalizer` 0 in details.ts, `DETAIL_LIFT` 4, `readFileSync` 0 in vents.test.ts, `export function loadShip` 1 in the helper.
- Real data: demeter `deck_a` has 48 vents; all build with no warning and the segment count equals the independent tally.

## TDD gate compliance

RED then GREEN per task: `a91fca4` test then `e2cf998` feat (walls), `812a1c6` then `3a8baa5` (details), `d3edeb5` then `0d6d2f5` (vents). Each RED run failed on the missing module before the GREEN commit.

## Deviations from Plan

- **[Rule 3 - Blocking] Stale worktree base.** HEAD started at 68289cc, not the expected 923035f, and the phase 39 plans were absent. Reset to 923035f as the orchestrator authorised (clean status, no own commits).
- **[Rule 3 - Blocking] No node_modules in the worktree.** Added a symlink to the main checkout's `node_modules` (gitignored, not an install) so Vitest and tsc run. Nothing was installed.
- **Shared guard placement.** The plan lists no shared module, so `usableCoordinate` is exported from details.ts and imported by vents.ts instead of adding a file.
- **Fill builder is silent on bad entries** (line builder warns once); see key-decisions. Calling only `detailFillPositions` therefore gives no warning for a bad entry.

## Known Stubs

None.

## Threat Flags

None. T-39-08 is mitigated: finite and 10 000 extent guards, minimum point counts, warn-once-and-skip, tested with NaN, oversized and too-short input.

## Notes for downstream plans

- `knip.json` exists in the repo; the new exports are unused until plans 07 and 10 land, so a knip run may flag them in the interim.
- Walls are continuous (doorways are marked by the door bar and icon, not cut), as the plan assumed; plan 13 records this in PARITY.md.

## Self-Check: PASSED

All seven created files exist; commits a91fca4, e2cf998, 812a1c6, 3a8baa5, d3edeb5, 0d6d2f5 are ancestors of HEAD.
