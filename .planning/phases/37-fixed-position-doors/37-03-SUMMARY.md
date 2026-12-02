---
phase: 37-fixed-position-doors
plan: 03
subsystem: backend-geometry
tags: [python, door-geometry, doorNormalizer-port, snap, oracle]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "plan 37-02 oracle snapshot (before_snapshots.json) and frozen legacy deckplans"
provides:
  - "core/door_geometry.py: stdlib-only port of the doorNormalizer relational geometry (resolve_along, find_shared_edge, exterior_polyline, polyline_point_at, normal_angle_deg and primitives)"
  - "snap_to_wall / SnapResult / distance_to_wall: the D-16 rule (quarter-cell snap only when within 1e-4 of the wall, else 3 to 6 decimals, guard return at 6)"
  - "core/tests/test_door_geometry.py: oracle comparison over all 117 along doors plus snap, boundary and error cases"
affects: [37-04, 37-05, 37-06, 37-10]

actuals:
  tokens: 8400
  tasks: 3
  commits: 6
plan_head_before: a7e3bd56439b330c3b7801f82062fae083f47ab2
plan_head_after: 96f54ff04b678e511a43c150496a8d15e380b44a
commits: 6

tech-stack:
  added: []
  patterns:
    - "Faithful snake_case port with the TypeScript function cited in each docstring, checked against an oracle recorded by the TypeScript itself"
    - "dict insertion order stands in for the JavaScript Map order the greedy exterior walk and stable longest-run sort depend on"
    - "Negative zero normalised with value + 0.0 before formatting the merge-group key"

key-files:
  created:
    - core/door_geometry.py
    - core/tests/test_door_geometry.py
  modified: []

key-decisions:
  - "SnapResult carries decimals so the converter formats written x and y at the precision whose on-wall guarantee was proven"
  - "Rect unit-edge keys are tuples (orient, x, y) and truncated with int() on output, matching the TypeScript string round trip through parseInt"
  - "Exterior ResolvedAlong.wall is every polyline segment, so snap_to_wall accepts a point on any of them"

requirements-completed: [DOOR-01]

coverage:
  - id: D1
    description: "resolve_along reproduces x, y and angle for all 117 along doors of the six legacy fixtures (5 slugs, demeter has none), position within 1e-6, angle exact"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_geometry.py#AllLegacyAlongDoorsOracleTests.test_all_117_along_doors_match_snapshot"
        status: pass
    human_judgment: false
  - id: D2
    description: "Port keeps the result-deciding TypeScript behavior: longest run with stable ties, unit-edge counting, greedy exterior walk, 64-gon circles, negative zero merge key"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_geometry.py#ShapeBoundaryTests, RectSharedEdgeTests, MergeNegativeZeroTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "snap_to_wall follows D-16 as amended 2026-12-02 and SnapResult.decimals is a precision at which the on-wall guarantee holds (200-point property loop on two diagonal walls)"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_geometry.py#SnapToWallTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "Unresolvable along doors raise DoorGeometryError naming the door (unknown room, no shared boundary, width too long, off the edge, no exterior boundary)"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_geometry.py#ResolveAlongErrorTests, ShapeBoundaryTests.test_exterior_door_without_boundary_raises_with_label"
        status: pass
    human_judgment: false
---

# Phase 37 Plan 03: Door geometry port Summary

**Python port of the doorNormalizer relational door geometry (shared edges, exterior polyline, polygon, hole and circle rooms) plus the D-16 `snap_to_wall` rule, matching the TypeScript oracle on all 117 shipped along doors.**

## Accomplishments

- `core/door_geometry.py` is stdlib-only (no Django import) so plan 37-10's `svg_to_map` can import it. Every function cites its TypeScript origin in its docstring.
- All 117 along doors across campaign_ship, base_alpha, cronus, patrol_gunboat and somnus resolve to the oracle's x, y (within 1e-6) and exact angle. The test asserts the count of 117 and the five slugs, so a silent skip cannot pass.
- The three cronus exterior doors (deck_b vestibule_1 and vestibule_2, deck_c ventral_airlock) resolve through the exterior polyline walk.
- The negative-zero normalisation is proven necessary: removing `+ 0.0` makes the merge test fail (checked), then restored.
- `snap_to_wall` implements D-16: quarter-cell candidate accepted (decimals 2) only within 1e-4 of the wall, else the fewest of 3 to 6 decimals within 1e-4, else the unrounded guard (decimals 6). The property loop (200 points on each of two diagonal walls) confirms that rounding to `decimals` never changes the result and the rounded point stays within 1e-4.
- Verification command from the plan: `core.tests.test_door_geometry core.tests.test_door_contract` ran 82 tests, OK.

## Task Commits

1. Task 1 (tracer) RED `0d8ec89`, GREEN `17f67ad`: rect-room shared-edge resolution matched to base_alpha
2. Task 2 RED `69a54aa`, GREEN `5cb0eeb`: polygon, hole, circle and exterior resolution, all 117 doors
3. Task 3 RED `bc67b50`, GREEN `96f54ff`: `snap_to_wall` per D-16

Tracer verified end-to-end before expansion (auto mode path): base_alpha 3 along doors matched, then the full 117 matched in task 2.

## Deviations from Plan

None - plan executed exactly as written.

Schema Sync: judged and recorded in the plan; no `docs/schemas` change (library and tests only, nothing read by loader, save paths or renderer).

## Issues Encountered

None. `ruff` is not installed in the shared `.venv`, so lint was not run; the new files follow the repo's existing style.

## Known Stubs

None.

## Threat Flags

None. Pure arithmetic over authored numbers; no file, network or shell access, no new dependency (T-37-06 mitigated by the 117-door oracle test, T-37-SC by stdlib-only).

## Next Phase Readiness

Plan 37-04 (converter) can call `resolve_along` per along door and `snap_to_wall` on the result, formatting x and y at `SnapResult.decimals`. `ResolvedAlong.wall` is the wall tuple to pass to `snap_to_wall`.

## Self-Check: PASSED
