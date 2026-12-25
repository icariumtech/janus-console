---
phase: 43-blender-authoring-pipeline
plan: 01
subsystem: tools/blender
tags: [python, blender, janus_id, geometry, round-trip, unittest, tdd]

requires:
  - phase: 42-ship-deckplan-authoring
    provides: deckplan.yaml shapes (rect, chamfered rect, circle, polygon with holes, hull polygons, doors) and the prototype loop builders in tools/blender/deckplan_to_blend.py
provides:
  - "tools/blender/janus_ids.py: janus_id constructors and parse_id, custom-property name constants"
  - "tools/blender/shapes.py: pure forward (values to loops) and inverse (raw geometry to Shape) rules, quantisation, number formatting, loop alignment, field-level change list, multi-rect room rule"
  - "tools/blender/tests: stdlib unittest suite (110 tests) that runs under plain python3 with no Blender"
affects: [43-02, 43-08, 43-09, 43-12, 43-13, 43-14, 44, 45]

actuals:
  tokens: 14626
  tasks: 3
  commits: 6

plan_head_before: b5b684c4166011a821eed1fc8ccaa959248fd75c
plan_head_after: 82c743fe53d59c81893cdd842933595d6102642e

tech-stack:
  added: []
  patterns:
    - "Pure stdlib modules with no bpy import so Blender-side rules are unit-tested in git on any machine"
    - "Fit-or-polygon inverse: a reshape keeps its kind when it still fits, otherwise becomes a polygon aligned to the old outline (never refused)"
    - "An unchanged shape returns a deep copy of the baseline values, so write-back can be a no-op"

key-files:
  created:
    - tools/blender/janus_ids.py
    - tools/blender/shapes.py
    - tools/blender/tests/__init__.py
    - tools/blender/tests/test_janus_ids.py
    - tools/blender/tests/test_shapes.py
  modified: []

key-decisions:
  - "janus_id scheme: deck:<d>, room:<r>:rect:<i>, room:<r>:polygon, room:<r>:circle, door:<d>, hull:shared:<i>, hull:deck:<d>:<i>, hull:shared:hole:<j>, hull:deck:<d>:hole:<j>, prop:<name>; a colon in a name part raises IdError"
  - "parse_id returns a ParsedId(kind, parts) namedtuple; the hull deck part is None for the shared hull"
  - "polygon_shape takes an optional third argument reference_holes so holes can be matched to the old holes by nearest centroid; it returns Shape('polygon', {polygon, holes})"
  - "same_values is defined as not changed_fields, so polygon kinds compare by loops_equivalent (collinear-only differences are no change) and a door angle compares modulo 360"
  - "Loop equivalence and rect/circle fits use a 1e-3 tolerance (LOOP_TOL), matching the 3-decimal rounding the export applies"

patterns-established:
  - "Unmoved geometry returns baseline values unchanged (copy) rather than recomputed values"
  - "Refusal messages say what was found and what to do, and never name an object (the caller prefixes the janus_id)"

requirements-completed: [BLND-01, BLND-02, BLND-05]

duration: ~30min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "Stable parseable janus_id for every owned kind (deck, room rect/polygon/circle, door, hull outline, hull hole, prop), colon-safe"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_janus_ids.py (19 tests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Shape write-back is the inverse of import: an unmoved rect, chamfered rect, circle, polygon with holes, hull polygon or door returns its baseline values"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_shapes.py#RoundTripPropertyTests.test_every_kind_round_trips_to_the_same_values"
        status: pass
    human_judgment: false
  - id: D3
    description: "Any reshape of a room, door or hull outline yields writable values as the same kind or a polygon; only impossible outlines (no floor, two outers, hull hole loop, non-finite, <3 or >10000 points) are refused with an instruction"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_shapes.py (ChamferedRectTests, CircleTests, PolygonRoomTests, HullPolygonTests, LoopGuardTests, DoorTests)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Field-level change list and multi-rect room rule (rects while every piece fits, one union polygon otherwise)"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_shapes.py (ChangedFieldsTests, RoomPiecesTests)"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 01: Pure identity and shape layer Summary

**Stable `janus_id` text identities plus a pure-Python forward/inverse geometry layer: any Blender reshape of a room, door or hull outline comes back as the same kind with new numbers or as a polygon, and an unmoved shape reproduces the YAML values exactly.**

## Performance

- **Duration:** ~30 min (start time was not captured at launch; estimated)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 5 created, 0 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `janus_ids.py`: constructors for every owned kind, `parse_id` inverse, `IdError` for empty, non-string or colon-bearing parts and bad indexes, and the four custom-property name constants. Literal `shared`, `deck` and `hole` segments sit in fixed positions so a deck or room with those names cannot collide.
- `shapes.py` forward direction: `rect_loop`, `circle_loop` (48 segments, unchanged), `clean_loop` ported from the prototype; `loops_for` for rect, circle, polygon and hull polygon; a door raises a clear "no outline loop" error.
- `shapes.py` inverse direction `values_from_raw`: rect fits a plain or symmetric-chamfer box and so stays a rect under move, resize, uniform scale or chamfer change; a circle stays a circle under translate and uniform scale; anything else becomes a polygon aligned to the old orientation and start vertex. Polygon rooms and hull outlines keep baseline loops where still equivalent; holes are matched by nearest centroid (added holes appended, removed dropped). Doors read position, width and an angle from the grid-space X axis modulo 360.
- `changed_fields`, `shape_fields` (returns `['shape']` for a change of kind), `same_shape`, and `room_shape_from_pieces` (rects while every piece fits, one polygon from the union outline otherwise).
- Loop guards (T-43-01): non-finite coordinates, fewer than 3 points and more than 10000 points raise `ShapeError`; two outer loops and a missing floor face raise with an instruction.

## Task Commits

1. Task 1 RED: `d689740` test(43-01): add failing tests for janus ids and plain rect round trip
2. Task 1 GREEN (tracer): `27b0bda` feat(43-01): janus ids and plain rect round trip tracer
3. Task 2 RED: `e18dce6` test(43-01): add failing tests for chamfered rect, circle, polygon, hull and loop helpers
4. Task 2 GREEN: `265c9be` feat(43-01): fit-or-polygon inverse for rect, circle, polygon and hull shapes
5. Task 3 RED: `01af3fe` test(43-01): add failing tests for doors, changed_fields and multi-rect rooms
6. Task 3 GREEN: `82c743f` feat(43-01): door values, changed_fields and multi-rect room rule

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end and passed before expansion.

## TDD Gate Compliance

RED then GREEN for every task, in commit order (no REFACTOR commit needed).

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK`, target `test_unchanged_loop_comes_back_equal`, 24 tests failing | The module did not exist; the tests import it lazily inside each test body so the failure is the target test erroring on the missing module, not a load failure |
| 2 | `RED_EVIDENCE_OK`, target `test_uniform_scale_stays_a_rect_with_the_scaled_chamfer`, 6 failures and 39 errors | Target raised the tracer's `ShapeError('not yet supported')` where the chamfer fit was expected; other new tests failed on missing `loops_equivalent` / `align_loop` and refusal messages |
| 3 | `RED_EVIDENCE_OK`, target `test_moved_door_changes_only_x`, 1 failure and 32 errors | Target raised `values_from_raw does not support kind 'door'`; the rest failed on missing `changed_fields`, `shape_fields`, `same_shape`, `room_shape_from_pieces` |

RED records live under the self-ignoring `.gsd/tdd-evidence/43-01/` and are not committed. In the GREEN commit for task 1 the lazy-import proxy in the tests was replaced by plain `import` statements.

## Deviations from Plan

None - plan executed exactly as written.

Two small interface choices the plan left open, recorded as decisions rather than deviations: `polygon_shape` takes an optional `reference_holes` argument (needed to match holes to the old ones, the plan's behavior section requires that matching), and `parse_id` returns a `ParsedId(kind, parts)` namedtuple.

## Known Stubs

None.

## Threat Flags

None. T-43-01 (loop guards) and T-43-02 (colon in id parts) are mitigated with tests; the plan adds no network, auth, file-access or schema surface. No `docs/schemas/` change was needed (no data shape changed).

## Issues Encountered

None. `ruff` is not installed in this environment, so Python lint was not run; the code uses stdlib only and was exercised by the 110-test suite.

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py" -v`: 110 tests, OK
- `python3 -c "import sys; sys.path.insert(0, 'tools/blender'); import janus_ids, shapes"`: exits 0 with no Blender
- No `bpy` import in either module (grep clean)

## Next Phase Readiness

Plans 02 onward can import `janus_ids` and `shapes` directly. Plan 14 owns writing a returned `Shape.kind` change and door key insertion into the YAML; plan 09 and plan 12 supply the Blender-side extraction that produces the raw geometry `values_from_raw` consumes.

## Self-Check: PASSED

- FOUND: tools/blender/janus_ids.py, tools/blender/shapes.py, tools/blender/tests/__init__.py, tools/blender/tests/test_janus_ids.py, tools/blender/tests/test_shapes.py
- FOUND commits: d689740, 27b0bda, e18dce6, 265c9be, 01af3fe, 82c743f
