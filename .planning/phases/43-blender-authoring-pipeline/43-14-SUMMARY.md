---
phase: 43-blender-authoring-pipeline
plan: 14
subsystem: tools/blender
tags: [python, yaml, splice, composer, conversion, key-insertion, holes, comments, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 01 shapes.py (Shape, polygon_shape, format_number, quantise, loops_equivalent, changed_fields)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 04 deckplan_splice.py (owned_items, apply_edits, comments, the verification pass)"
provides:
  - "tools/blender/deckplan_splice.py: apply_edits(text, edits, conversions=None), owned_rooms(text), key insertion for chamfer, width, angle and holes, whole hole loops added or removed"
  - "tools/blender/tests/fixtures/deckplan_reshape.yaml: nine rooms and three doors in every YAML style a reshape edits, with comments inside the geometry"
  - "tools/blender/tests/test_splice_reshape.py: 65 tests (conversion sources, insertion, hole lists, refusals, newline style, source guard, four real deckplans)"
affects: [43-06, 43-08, 43-09, 43-10, 43-12]

actuals:
  tokens: 19700
  tasks: 3
  commits: 6

plan_head_before: 5c80a0b89693918a67ab84f74473a80ffbf2d20a
plan_head_after: a0d680fcc0a0c5f497f7e750e08e017eff72203e

tech-stack:
  added: []
  patterns:
    - "A room that changes kind has its whole shape group (rects, circle, polygon, holes) replaced at the position of the first shape key; comments inside the replaced text are re-emitted as comment-only lines at the end of the line that held the old value, so its trailing comment stays on its own line"
    - "Value ends are computed from the last child (a block collection's own end mark runs past it), so every span is exact"
    - "Key insertion is one span: `, key: value` after the last value of a flow mapping, or one new line at the key column after the line holding the last value of a block mapping; only chamfer, width and angle may be inserted"
    - "Hole lists align by loop equivalence (LCS over shapes.loops_equivalent); loops between kept ones are paired by position and surplus loops are deleted whole-line or inserted in the style of their neighbour"
    - "Verification compares the id list (a converted room collapses to its polygon id), the values, the safe_load data outside the geometry in key ORDER, and the comment multiset"

key-files:
  created:
    - tools/blender/tests/fixtures/deckplan_reshape.yaml
    - tools/blender/tests/test_splice_reshape.py
  modified:
    - tools/blender/deckplan_splice.py
    - tools/blender/tests/test_splice.py

key-decisions:
  - "Key order is now verified: the unrelated-content comparison uses ordered pairs instead of dict equality, so an edit that moves a key fails the check"
  - "A conversion is refused when a rect or circle entry carries a key a polygon cannot carry (a label, say), because dropping it would lose data the verification mask would not catch"
  - "A room written as one flow mapping is refused for conversion and for a `holes` insertion with an actionable message (no real ship has one); doors and rects in flow style are fully supported"
  - "A flow holes list that holds a comment is refused when a loop is added or removed (the comment could not be kept); a block list never is"
  - "Removing every hole deletes the whole `holes` pair and leaves its comments as comment lines, rather than leaving a bare `holes:` key"
  - "MissingKeyError stays exported and is raised only when the owning mapping cannot take an insertion; `_insert_pair` raises SpliceError for any key outside chamfer, width, angle"

patterns-established:
  - "A deleted hole or vertex line keeps its comment at the indentation of the line it was on"
  - "A converted room is written in block style with items at the old first item's column (the key's column when the old value was flow)"

requirements-completed: [BLND-02]

duration: ~25min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "A room reshaped from rects or circle (one rect, several rects, a chamfered rect, a circle, a block-mapping rect) is written as a polygon in place, with holes when it has them; name, description and every other key stay byte-identical"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice_reshape.py (OneRectBecomesPolygonTests, ConversionSourceTests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "No comment is lost: comments inside replaced text follow the new text as comment-only lines, and the verification pass fails when one is missing"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice_reshape.py (OneRectBecomesPolygonTests.test_the_comment_inside_the_old_rects_list_survives_as_a_comment_only_line_after_the_polygon, HoleListTests, RealShipTests)"
        status: pass
    human_judgment: false
  - id: D3
    description: "chamfer, door width, door angle and holes are inserted as one new key in flow or block style when the file lacks them; an existing key is replaced, never duplicated; a default value writes nothing"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice_reshape.py (KeyInsertionTests, AllowlistTests); tools/blender/tests/test_splice.py (the three former MissingKeyError assertions)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Hole loops can be added or removed (block, flow and block-of-flow lists), including adding the first hole to a polygon room and removing the last"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice_reshape.py (HoleListTests, RealShipTests.test_every_polygon_room_gains_or_loses_a_hole_loop_with_every_comment_kept)"
        status: pass
    human_judgment: false
  - id: D5
    description: "After a conversion the room is found under room:<id>:polygon and applying the same values again writes nothing (the same string object)"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice_reshape.py (OneRectBecomesPolygonTests.test_a_second_export_after_the_conversion_writes_nothing, RealShipTests.test_reapplying_the_final_values_writes_nothing)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Refusals raise SpliceError with the input unchanged; the module stays pure Python with no YAML serialiser and no loader other than safe_load and compose"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice_reshape.py (ConversionRefusalTests, SourceGuardTests); tools/blender/tests/test_splice.py#NoSerialiserTests"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 14: Splicer reshapes Summary

**The deckplan splicer now writes every reshape the shapes layer reports: a rects or circle room becomes a polygon in place with its comments kept and a stable new id, chamfer, door width, door angle and holes keys are inserted when the file lacks them, and whole hole loops are added or removed, all as minimal diffs verified by re-parsing.**

## Performance

- **Duration:** ~25 min (start time was not captured at launch; estimated from the RED commit to the last commit)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 2 created, 2 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `apply_edits(text, edits, conversions=None)` takes `conversions={'room:<id>': Shape('polygon', ...)}` for a rects or circle room. The shape group (`rects`, `circle`, `polygon`, `holes`) is replaced at the position of its first key by `polygon:` (plus `holes:`) in block style; further shape keys are deleted line by line. The room is then found as `room:<id>:polygon` and the old ids are gone. Applying the same values again returns the same string object.
- `owned_rooms(text)` indexes each room (`deck_id`, `kind`, `shape_keys`) from the same composed tree as `owned_items`.
- Key insertion: `chamfer` into a rect, `width` into a door, `angle` into a position mapping, as `, key: value` in a flow mapping or one new line at the key column in a block mapping; `holes` goes directly after the `polygon` pair, or replaces an existing empty `holes: []`. A default value (chamfer 0, width 1) writes nothing, an existing key is replaced, and any other key is refused.
- Hole lists: the old and new loops are aligned by `shapes.loops_equivalent`, so an unchanged hole is never rewritten; a new hole copies the style of its neighbour (`- - [x, y]` block or `- [[x, y], ...]` flow), a removed hole deletes its lines and leaves its comments behind, and removing the last hole removes the `holes` key.
- The verification pass widened: expected ids collapse a converted room into its polygon id, edited values are compared against the quantised intended values, and the safe_load comparison outside the geometry is now order-sensitive.
- Real data: all 74 rects rooms of cronus (anchors written out in memory) convert to polygons of their own loops with all comments kept, and every polygon room of demeter, patrol_gunboat and somnus gains or loses a hole loop in one call; `git status --short data` stays empty.

## Task Commits

1. Task 1 RED: `b305dcf` test(43-14): add failing tests and fixture for a reshaped room becoming a polygon
2. Task 1 GREEN (tracer): `31e8ba7` feat(43-14): convert a rects or circle room to a polygon in place, comments kept
3. Task 2 RED: `172d89e` test(43-14): add failing tests for key insertion, conversion sources and hole-list changes
4. Task 2 GREEN: `d03d762` feat(43-14): insert chamfer, width, angle and holes keys and add or remove hole loops
5. Task 3 RED: `b86a7d0` test(43-14): add failing tests for refusals, the allowlist guard and the real-ship round trip
6. Task 3 GREEN: `a0d680f` feat(43-14): refuse insertion of a key outside the allowlist; newline-style tests

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (12 tests) and passed before expansion.

## TDD Gate Compliance

RED then GREEN for every task, in commit order (no REFACTOR commit needed).

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `RED_EVIDENCE_OK`, target `test_splice_reshape.OneRectBecomesPolygonTests.test_the_room_is_found_under_its_new_id_and_the_old_id_is_gone`, 4 failures and 2 errors | A stub accepted `conversions` and `owned_rooms` returned `{}`, so the target failed on the planned new-id assertion, not on a load error |
| 2 | `RED_EVIDENCE_OK`, target `test_splice_reshape.KeyInsertionTests.test_chamfer_is_inserted_as_the_last_pair_of_a_flow_rect`, 18 errors | The splicer ran and raised its own `MissingKeyError` where the planned insertion is expected; module and fixture loaded |
| 3 | `RED_EVIDENCE_OK`, target `test_splice_reshape.ConversionRefusalTests.test_a_key_outside_the_allowlist_cannot_be_inserted`, 4 subtest failures | The insertion helper had no allowlist, so `SpliceError` was not raised; the other refusal, real-ship and source-guard tests were already green because tasks 1 and 2 implement them |

RED records live under the self-ignoring `.gsd/tdd-evidence/43-14/` and are not committed.

## Deviations from Plan

### Auto-fixed / interpretation choices

**1. [Rule 2 - Missing critical functionality] Droppable-key guard on a conversion**
- **Found during:** Task 1 design
- **Issue:** A conversion drops the whole `rects` or `circle` value. A rect entry with an extra key (a label) would be lost silently, and the verification mask removes the shape keys wholesale so it would not notice.
- **Fix:** `_check_droppable` refuses a rect or circle entry that has a key other than x, y, w, h, chamfer (or cx, cy, r).
- **Files modified:** `tools/blender/deckplan_splice.py`
- **Commit:** `31e8ba7`

**2. [Rule 2 - Missing critical functionality] Key order is verified**
- **Found during:** Task 1 design
- **Issue:** The plan requires that no key moves, but plan 04's check compared `safe_load` dicts, which ignore order.
- **Fix:** The unrelated-content comparison uses an ordered form (`_ordered`).
- **Commit:** `31e8ba7`

**3. [Interpretation] Angle insertion**
- A29 lists `angle` as an insertable key, so the plan 04 test that expected `MissingKeyError` for a missing `angle` now asserts insertion too (the plan named only chamfer and width in its acceptance criteria).
- **Commit:** `172d89e`

**4. [Interpretation] Plan 04 refusal of a hole-loop count change replaced**
- `test_a_changed_number_of_hole_loops` in `test_splice.py` asserted the refusal that plan 04 logged for plan 14; it now asserts the new loop is written.
- **Commit:** `d03d762`

**5. [Interpretation] Stub in the Task 1 RED commit**
- To make RED fail on the planned assertions rather than a TypeError, the RED commit carries `conversions=None` (ignored) and an `owned_rooms` that returns `{}`. GREEN replaces both.

**6. [Test correction] Two draft assertions**
- A draft chamfer assertion matched the comment text `# chamfered corner`, and a draft holes assertion forgot that a trailing comment stays on the last emitted line. Both tests were corrected before the RED commit.

Otherwise the plan was executed as written. `ruff` is not installed here, so lint was not run.

## Issues Encountered

- **cronus still has YAML anchors** (`&id001`, `&id002` and six aliases). The splicer still refuses the file as plan 04 decided, so the cronus real-ship tests write the anchors out in memory (text substitution in the test) and never touch `data/`. De-aliasing cronus on disk is still the open decision logged in `deferred-items.md`.
- demeter, patrol_gunboat and somnus hold only polygon rooms, so the wholesale conversion test is non-trivial only for cronus; for the other three ships the hole-loop gain-or-lose test is the real-data check.

## Known Stubs

None.

## Threat Flags

None. T-43-35 is mitigated: every written character comes from `shapes.format_number`, the fixed key names `polygon`, `holes`, `chamfer`, `width`, `angle` and punctuation, comments are copied from the file itself, `_insert_pair` refuses any other key, and every result is re-parsed and compared before it is returned. T-43-36 holds: `safe_load` and `compose` only, aliases and anchors refused, source-guard tests pass. No `docs/schemas/` change was needed (no data shape changed).

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_splice_reshape.py" -v`: 65 tests, OK
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 423 tests, OK
- `python3 -c "import sys; sys.path.insert(0, 'tools/blender'); import deckplan_splice"`: exits 0 under plain python3 (no `bpy`)
- `git status --short data`: prints nothing

## Next Phase Readiness

The write-back plans can now pass `conversions` for every room the shapes layer reports as a polygon where the file has rects or circle, and pass the new hole list through `edits` for a polygon room. Plan 06 keys the conversion by `room:<id>` and finds the room under `room:<id>:polygon` afterwards. A room written as one flow mapping, a flow holes list that holds a comment, and a file with anchors are refused with an actionable message instead of being edited.

## Self-Check: PASSED

- FOUND: tools/blender/deckplan_splice.py, tools/blender/tests/test_splice_reshape.py, tools/blender/tests/fixtures/deckplan_reshape.yaml
- FOUND commits: b305dcf, 31e8ba7, 172d89e, d03d762, b86a7d0, a0d680f
