---
phase: 37-fixed-position-doors
plan: 10
subsystem: tooling-converter
tags: [python, svg-converter, doors, ci, door-geometry]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "plan 37-03 core/door_geometry.py (snap_to_wall, normal_angle_deg, Seg)"
provides:
  - "tools/svg_to_map.py emits only fixed-position doors with explicit ids (<first room>_door_N, unplaced_door_N)"
  - "_assign_door_ids: one counter per first-listed room across all decks of a converted location"
  - "DoorEmissionTests (12 tests) in tools/test_svg_to_map.py"
  - "CI step 'SVG converter tests' in the backend-test job"
affects: [37-06]

actuals:
  tokens: 9000
  tasks: 3
  commits: 4
plan_head_before: 6613bf5b7cc8291ef1a7a1bac156140f59cb1dd7
plan_head_after: 713ca612a8a4497c1f111e82ab0ba01dc9c0ce96
commits: 4

tech-stack:
  added: []
  patterns:
    - "Converter imports core.door_geometry via a repo-root sys.path insert (stdlib only, no Django)"
    - "Shared sub-segment rebuilt from the overlap midpoint and length so snap_to_wall checks the wall actually shared"

key-files:
  created: []
  modified:
    - tools/svg_to_map.py
    - tools/test_svg_to_map.py
    - .github/workflows/docker-publish.yml
    - docs/schemas/schema-encounters.md

key-decisions:
  - "Single-edge doors take normal_angle_deg of the full edge (0 horizontal, 90 vertical, edge angle + 90 for diagonals); multi-edge doors keep edge_slot_angle (0 or 90)"
  - "Door sort key is (room pair, y, x) now that every door has a position"
  - "_assign_door_ids is called once in convert() after all decks are built, so the counter dict is per call"

requirements-completed: [DOOR-03]

coverage:
  - id: D1
    description: "A two-room SVG converts to a deckplan whose single door has id, rooms, position, type, status and no along key"
    requirement: "DOOR-03"
    verification:
      - kind: test
        ref: "tools/test_svg_to_map.py#DoorEmissionTests.test_single_shared_edge_emits_id_and_fixed_position"
        status: pass
    human_judgment: false
  - id: D2
    description: "Ids are unique across decks, assigned to detected and Doors-layer doors, unplaced_door_N for doors probing no room, and output is byte-identical across runs"
    requirement: "DOOR-03"
    verification:
      - kind: test
        ref: "tools/test_svg_to_map.py#DoorEmissionTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "Diagonal shared edge: the written position re-parsed from the deckplan text is within 1e-4 of the written wall (T-37-27)"
    requirement: "DOOR-03"
    verification:
      - kind: test
        ref: "tools/test_svg_to_map.py#DoorEmissionTests.test_diagonal_shared_edge_position_is_on_the_written_wall"
        status: pass
    human_judgment: false
  - id: D4
    description: "CI runs python -m unittest tools.test_svg_to_map"
    requirement: "DOOR-03"
    verification:
      - kind: command
        ref: "grep -c 'unittest tools.test_svg_to_map' .github/workflows/docker-publish.yml"
        status: pass
    human_judgment: false
---

# Phase 37 Plan 10: SVG converter fixed-position doors Summary

**`tools/svg_to_map.py` now writes every door as a fixed `{x, y, angle}` position with an explicit `<room>_door_N` id (unique location-wide and deterministic), snapping with the shared `core.door_geometry.snap_to_wall`, and CI runs the converter tests.**

## Accomplishments

- The single-shared-edge case no longer writes `along: 0.5`. The door sits at the midpoint of the shared sub-segment, rounded by `snap_to_wall`, with `normal_angle_deg` of the edge as its angle. The writer has no along branch left.
- `_assign_door_ids` gives each door `<first room>_door_<N>` using one counter per first-listed room across all decks; a door with no room gets `unplaced_door_<N>`. Detected and Doors-layer doors both get ids.
- Test count went from 19 to 31 (12 in `DoorEmissionTests`): single edge, no `along` text, horizontal edge, Django-free import check, multi-edge pair, cross-deck uniqueness, Doors-layer door with width, unplaced doors, determinism, `--no-detect-doors` writes no doors key, diagonal edge on the written wall, and a punctuation-heavy label producing a safe id.
- CI: the backend-test job gained an "SVG converter tests" step after the Django tests.
- Schema Sync: the Tooling Note clause for `--detect-doors` in `docs/schemas/schema-encounters.md` now describes fixed-position door entries with explicit ids, in the same commit as the emitted-shape change. Door tables are left for plan 37-06 as planned.

## Task Commits

1. Task 1 (tracer) RED `e3ee392`, GREEN `bdc8f04`: position-only emission, ids, writer, Tooling Note clause
2. Task 2 `ab78bb2`: extra emission-path tests; they passed on first run because the final `_assign_door_ids` was implemented in task 1 as the plan directed, so no separate RED commit exists for this task
3. Task 3 `713ca61`: CI step and module docstring

Tracer verified end-to-end before expansion: the two-room fixture produced one id-bearing, position-only door through `convert()` and the original 19 tests still passed.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- Pre-existing and out of scope: the converter writes a room's display name unquoted into YAML, so a room label containing YAML flow punctuation (for example `{x: 1}`) yields an unparseable deckplan. The T-37-26 test therefore reads the door line from the text instead of parsing the whole file. The door id itself is always a safe slug (`to_snake` plus `_door_N`). Logged here rather than fixed; worth a follow-up to quote `name:`.
- Written angles for diagonal edges print at full float precision (for example 109.29004621918874), consistent with `normal_angle_deg`.
- `ruff` is not installed here, so lint was not run.

## Known Stubs

None.

## Threat Flags

None. T-37-26 (unsafe id) mitigated and tested, T-37-27 (door off its wall) mitigated by `snap_to_wall` and the diagonal test, T-37-SC: stdlib only, no manifest change.

## Next Phase Readiness

Plan 37-06 can rewrite the schema door tables knowing the converter now emits only the position form with ids. The new tests import PyYAML, which the CI job already installs from `requirements.txt` before the new step.

## Self-Check: PASSED

- FOUND: tools/svg_to_map.py, tools/test_svg_to_map.py, .github/workflows/docker-publish.yml, docs/schemas/schema-encounters.md
- FOUND commits: e3ee392, bdc8f04, ab78bb2, 713ca61
- `python3 -m unittest tools.test_svg_to_map`: Ran 31 tests, OK
