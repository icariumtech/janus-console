---
phase: 43-blender-authoring-pipeline
plan: 04
subsystem: tools/blender
tags: [python, yaml, splice, composer, round-trip, comments, atomic-write, snapshot, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 01 shapes.py (format_number, quantise, changed_fields, same_values, loops_equivalent, Shape) and janus_ids.py"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 03 core/ship_fingerprint.py and tools/blender/ship_validate.py (slug_ok, rotation_errors)"
provides:
  - "tools/blender/deckplan_splice.py: owned_items, apply_edits, write_atomic, snapshot, comments, parse_text, SpliceError, MissingKeyError, main"
  - "tools/blender/tests/fixtures/deckplan_two_deck.yaml and model_two_deck.yaml: two-deck fixture reused by plans 06 to 10"
  - "tools/blender/tests/test_splice.py: 89 tests (splice, idempotence, refusal, allowlist, no-serialiser guard, atomic write, snapshot, CLI)"
  - "CLI: python3 tools/blender/deckplan_splice.py snapshot <slug> [--ship-dir DIR] [--work-dir DIR] writes <work-dir>/<slug>.owned.json"
affects: [43-06, 43-07, 43-08, 43-09, 43-10, 43-12, 43-14]

actuals:
  tokens: 20300
  tasks: 3
  commits: 6

plan_head_before: 9ebd4cd9fdb4ac9dd407ed109152e26398e0b369
plan_head_after: c257c5906d6e01a64294cad0629bdaf8f180902b

tech-stack:
  added: []
  patterns:
    - "Text splicing by composed character spans: yaml.compose gives each scalar's start and end offset, replacements are applied to the original string, no YAML serialiser exists in the module (source-guard test)"
    - "Values are read from the composed nodes with SafeLoader.construct_object, so every value is tied to the node that is later replaced"
    - "A write is proven before it is returned: re-collect, compare edited ids by shapes.same_values and the rest exactly, compare safe_load data with the owned paths removed, and require every old comment to still be present"
    - "A vertex-count change is spliced item by item (difflib alignment): insert is a new line after the previous vertex (or before the first), delete removes the line and keeps its comment as a comment-only line"

key-files:
  created:
    - tools/blender/deckplan_splice.py
    - tools/blender/tests/test_splice.py
    - tools/blender/tests/fixtures/deckplan_two_deck.yaml
    - tools/blender/tests/fixtures/model_two_deck.yaml
  modified: []

key-decisions:
  - "Changing the number of hole loops of a polygon room is refused with SpliceError (the plan covers vertex counts inside a loop, not adding or removing a whole loop); a whole-loop insert or delete needs the same key-insertion machinery as plan 14"
  - "A rect, circle or door value that is missing is read with the app default (rect chamfer 0, door width 1, door angle 0); a key is only needed, and MissingKeyError only raised, when a changed field has no key to replace"
  - "Duplicate keys inside an owned mapping, merge keys (<<), duplicate deck ids, an owned room or door without a text id and a door without a position mapping all raise SpliceError (Rule 2: they would make a span ambiguous)"
  - "A scalar written with an explicit tag and quotes (!!int \"16\") is replaced whole including its tag; a vertex-count change refuses quoted numbers and multi-line (block-style) vertices"
  - "A flow loop that holds a comment and changes count is rewritten whole as flow text; its comments are re-emitted as comment-only lines directly after the line that holds the loop's end, at the indentation of the line the loop starts on"
  - "snapshot takes an optional slug argument (default: the ship directory name) so the CLI can stamp the validated slug"

patterns-established:
  - "Deck hull outline ids number polygon first, then polygons; hull holes number separately (hull:shared:hole:<j>)"
  - "An unchanged edit (equal values, a collinear-only change, a loop that only starts at a different vertex, an angle equal modulo 360, a sub-0.001 move) writes nothing and returns the original string object"

requirements-completed: [BLND-02]

duration: ~30min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "A write-back changes only allowlisted geometry spans; every comment, key order, blank line, flow or block style and unrelated field stays byte-identical"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice.py (MoveOneRectTests, CircleTests, SameCountPolygonTests, VertexCountBlockTests, VertexCountFlowTests, HullTests, DoorTests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Run twice with no Blender edit in between the splice returns the identical text (same string object when nothing differs), so a second export produces no diff"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice.py (NoEditTests, SameCountPolygonTests.test_collinear_only_change_writes_nothing)"
        status: pass
    human_judgment: false
  - id: D3
    description: "No comment is ever lost: a removed vertex line leaves its comment as a comment-only line, a flow loop with a comment is rewritten with its comments re-emitted, and the verification pass fails when any comment of the original is missing"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice.py (VertexCountBlockTests.test_removing_a_vertex_with_a_comment_leaves_the_comment_behind, VertexCountFlowTests, RoundTripPropertyTests)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Refusals: unknown id, deck, non-finite or non-numeric value, change of kind, quoted or block-style vertex on a count change, hole-loop count change, aliases, anchors, merge keys, oversize and multi-document files; a missing key raises MissingKeyError naming it"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice.py (RefusalTests, DoorTests)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The splicer is pure Python, never serialises YAML and never uses an unsafe loader"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice.py#NoSerialiserTests"
        status: pass
    human_judgment: false
  - id: D6
    description: "write_atomic leaves the target untouched on failure; snapshot and the CLI report the owned items, fingerprint, grid centre, rotation and deck spacing, and parse real ships"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_splice.py (WriteAtomicTests, SnapshotTests, SnapshotCliTests)"
        status: pass
      - kind: command
        ref: "python3 tools/blender/deckplan_splice.py snapshot somnus --work-dir \"$(mktemp -d)\" (exit 0)"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 04: Deckplan text splicer Summary

**A pure Python splicer that writes Blender geometry back into `deckplan.yaml` by replacing exact character spans found with the YAML composer, so comments, key order and unrelated fields never move, a no-change write returns the same text, and a vertex-count change is spliced item by item without losing a comment.**

## Performance

- **Duration:** ~30 min (start time was not captured at launch; estimated from the first and last commit times)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 4 created, 0 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `owned_items(text)` reads every owned kind in file order with the plan 01 ids (`deck`, `room:<id>:rect:<i>`, `room:<id>:polygon`, `room:<id>:circle`, `door:<id>`, `hull:shared:<i>`, `hull:deck:<d>:<i>`, hull holes). It refuses a duplicate id, a colon in an id, aliases, anchors, merge keys, oversize text and multi-document files.
- `apply_edits(text, edits)` splices rect, circle and door scalars in place, and polygon, hole and hull loops vertex by vertex. A moved vertex replaces one scalar; an added vertex is one new line at the neighbour's indentation (or one `[x, y]` item with its separator in a flow loop); a removed vertex deletes its line and leaves its comment behind as a comment-only line; a vertex added or removed at the head of a nested `- - [x, y]` loop keeps the parent's dash. A flow loop that holds a comment is rewritten whole with its comments re-emitted after it.
- Every result is re-collected and compared before it is returned: edited ids read back as the intended values, every other id is exactly unchanged, `safe_load` data with the owned geometry paths removed is identical, and every comment of the original is still present.
- `write_atomic` (temp file in the same directory, fsync, `os.replace`, mode kept) and the `snapshot` CLI that writes `<slug>.owned.json` for the Blender import (plans 07 and 12).
- Beyond the unit tests, 321 random edits (moves, inserts, deletes, front inserts, multi-edits, hole loop changes) over every owned item of demeter, patrol_gunboat, somnus and cronus (aliases expanded in memory) all passed the built-in verification pass.

## Task Commits

1. Task 1 RED: `63927c0` test(43-04): add failing tests and fixtures for the deckplan splicer tracer
2. Task 1 GREEN (tracer): `30d4961` feat(43-04): splice owned geometry into deckplan text by composed spans
3. Task 2 RED: `a81de6d` test(43-04): add failing tests for every owned kind, refusals and the no-serialiser guard
4. Task 2 GREEN: `cc3443e` feat(43-04): splice circles, polygons, holes, hull loops and doors; refuse what cannot be expressed
5. Task 3 RED: `0e9f845` test(43-04): add failing tests for the atomic write and the snapshot command
6. Task 3 GREEN: `c257c59` feat(43-04): atomic write helper and snapshot command for the Blender import

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (20 tests) and passed before expansion.

## TDD Gate Compliance

RED then GREEN for every task, in commit order (no REFACTOR commit needed).

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `RED_EVIDENCE_OK`, target `test_splice.MoveOneRectTests.test_moving_a_flow_rect_changes_exactly_one_span`, 17 of 20 failing | A stub module returned empty results, so the target failed on the planned one-span assertion, not on a load error |
| 2 | `RED_EVIDENCE_OK`, target `test_splice.VertexCountBlockTests.test_adding_a_vertex_to_a_nested_hole_loop_inserts_one_line`, 6 failures and 42 errors | The module existed; the target raised the splicer's own `SpliceError("... not supported yet")` where a one-line insert was expected, and the refusal tests failed on missing messages |
| 3 | `RED_EVIDENCE_OK`, target `test_splice.WriteAtomicTests.test_a_failure_after_the_temp_write_leaves_the_target_unchanged` | `write_atomic`, `snapshot` and `main` did not exist; the tests reference them inside the test bodies, so the failure is the target test erroring on the missing attribute, not a module load failure |

RED records live under the self-ignoring `.gsd/tdd-evidence/43-04/` and are not committed.

## Deviations from Plan

### Auto-fixed / interpretation choices

**1. [Rule 2 - Missing critical functionality] Ambiguity guards**
- **Found during:** Task 1
- **Issue:** The plan lists the refusals for aliases and anchors but a duplicate key inside an owned mapping, a YAML merge key (`<<`), a duplicate deck id, a room or door without a text id, and a door without a `position` mapping would each make a span ambiguous or an id meaningless.
- **Fix:** All raise `SpliceError` naming the problem.
- **Files modified:** `tools/blender/deckplan_splice.py`
- **Commit:** `30d4961`

**2. [Interpretation] Changing the number of hole loops is refused**
- The plan covers a vertex-count change inside a loop. Adding or removing a whole hole loop (which `shapes.polygon_shape` can produce) needs a new nested block, or a new `holes` key, so it raises `SpliceError` for now. Plan 14 (key insertion) is the natural owner.
- **Commit:** `cc3443e`

**3. [Interpretation] Stub module in the Task 1 RED commit**
- To make RED fail on the planned assertions rather than an import error, the RED commit carries a stub of the module. The GREEN commit replaces it.

**4. [Test correction] Collinear vertex in two draft tests**
- Two draft tests added a vertex that was collinear with its neighbours; `shapes.changed_fields` correctly reports that as no change. The tests now add a vertex off the line, and a separate test pins the no-change behavior.

Otherwise the plan was executed as written. `ruff` is not installed in this environment, so lint was not run; imports were checked by AST for unused names.

## Issues Encountered

**A4d does not hold for the cronus ship.** The plan assumed "no real ship uses" YAML anchors and refuses them. `data/ships/cronus/deckplan.yaml` has two anchors (`&id001` at line 101, `&id002` at line 106) and six aliases (`*id001`, `*id002` on the three lower decks). The splicer refuses it as planned, so `python3 tools/blender/deckplan_splice.py snapshot cronus` exits 2 with "the file uses a YAML anchor or alias". The refusal is right in principle (an alias is one node shared by several rooms, so one edit would change several ids), but cronus cannot be round-tripped until the aliases are written out as literal rects. That is a change to authored data outside this plan's `files_modified`; logged in `deferred-items.md` for the orchestrator to decide (a one-off de-alias of cronus, or a later plan).

## Known Stubs

None.

## Threat Flags

None. T-43-10 (replacement text is only `shapes.format_number` output plus punctuation and comments copied from the original; result re-parsed and compared), T-43-11 (SafeLoader compose and `safe_load` only, 2,000,000 byte cap, aliases and anchors refused, source-guard test) and T-43-12 (`write_atomic`, failure test) are mitigated with tests. The CLI writes only `<work-dir>/<slug>.owned.json` after `slug_ok`, and never writes into the ship directory. No `docs/schemas/` change was needed (no data shape changed).

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_splice.py" -v`: 89 tests, OK
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 337 tests, OK
- `python3 tools/blender/deckplan_splice.py snapshot somnus --work-dir "$(mktemp -d)"`: exit 0; `git status --short tools/blender/out` prints nothing
- `python3 -c "import sys; sys.path.insert(0, 'tools/blender'); import deckplan_splice"`: exits 0 under plain python3 (no `bpy`)
- A single `apply_edits` on a 30 KB deckplan takes about 0.4 s with the pure Python YAML loader (collect, edit, verify)

## Next Phase Readiness

Plan 14 adds key insertion on top of `MissingKeyError`, kind conversion and (if wanted) hole-loop count changes. Plan 06 builds the staged write-back on `apply_edits` and `write_atomic`; plans 07 and 12 read `<slug>.owned.json`. The cronus de-alias decision above blocks round-tripping cronus only.

## Self-Check: PASSED

- FOUND: tools/blender/deckplan_splice.py, tools/blender/tests/test_splice.py, tools/blender/tests/fixtures/deckplan_two_deck.yaml, tools/blender/tests/fixtures/model_two_deck.yaml
- FOUND commits: 63927c0, 30d4961, a81de6d, cc3443e, 0e9f845, c257c59
