---
phase: 43-blender-authoring-pipeline
plan: 06
subsystem: tools/blender
tags: [python, write-back, stage, commit, fingerprint-guard, validation, atomic-replace, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 01 shapes.py (values_from_raw, room_shape_from_pieces, same_shape, shape_fields, loops_for) and janus_ids.py"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 03 core/ship_fingerprint.py and tools/blender/ship_validate.py (slug_ok, identity_errors, rotation_errors, door_structure_errors, door_wall_regressions)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 04 deckplan_splice.py (owned_items, parse_text, apply_edits, write_atomic) and the two-deck fixture"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 14 splicer reshapes (conversions, key insertion, hole loops) and the reshape fixture"
provides:
  - "tools/blender/ship_writeback.py: stage, commit, StageRefused, main (CLI stage and commit)"
  - "file formats: geometry.json (read) and <work-dir>/<slug>.stage/stage.json + deckplan.yaml.new (written)"
  - "tools/blender/tests/test_writeback.py: 90 tests on temporary copies of the committed fixtures"
affects: [43-08, 43-09, 43-10, 43-12, 43-13]

actuals:
  tokens: 20500
  tasks: 3
  commits: 6

plan_head_before: fd545b09c8507ae0ccd4ed93bd6a1e1f91bdd8b6
plan_head_after: f8b16f10fb356b68189b90d30f9711811d99dd40

tech-stack:
  added: []
  patterns:
    - "Two host steps around Blender: stage validates everything and computes the new text in memory (writing only stage files, and only when no error), commit replaces the real files"
    - "All checks run and all errors are collected into one StageRefused in a fixed order: conflict guard, Blender-side errors, rotation and door structure, identity, unrecognised, missing, extra, shape errors, splice errors, door-off-wall"
    - "Commit prepares every temp sibling first, then os.replace in the order YAML, backup, master, glb; the failure message lists what was and was not replaced"

key-files:
  created:
    - tools/blender/ship_writeback.py
    - tools/blender/tests/test_writeback.py
  modified:
    - tools/blender/ship_validate.py
    - tools/blender/tests/test_validate.py

key-decisions:
  - "A room that changes kind is reported in stage.json `changed` under its NEW id (room:<id>:polygon) with fields ['shape']; `renamed` carries the old ids for the master to follow"
  - "commit takes an optional `slug` keyword (default: the name of ship_dir) so it finds <work-dir>/<slug>.stage; the CLI always passes it. stage takes an optional `expected_slug` that the CLI uses to refuse a geometry file written for another ship"
  - "stage.json is written for an unchanged export too (deckplan.yaml.new only when the text changed), because commit must still replace the master and the glb when the YAML is unchanged (A15)"
  - "The old master is copied to ship.blend1 inside the master step (right before ship.blend is replaced), as the plan orders it, so the recorded os.replace order is deckplan.yaml, ship.blend1, ship.blend, model.glb"
  - "The identity of a deck or prop item in geometry.json is ignored (neither missing nor extra); an unparseable id is an error; a geometry item with an owned prefix and no YAML item is an error"
  - "Every line that reaches stderr is sanitised (non-printable characters replaced, length capped), because object names and ids come from the .blend"
  - "A refusal leaves any earlier stage directory in place (the work dir is not touched); the orchestrating script must run commit only after a stage that exited 0"

patterns-established:
  - "Door-off-wall messages name the door and its rooms: `door ab (deck d, rooms a and b): lay on its wall before the change, now off it`"

requirements-completed: [BLND-02, BLND-05]

duration: ~10min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "A scene nobody edited stages as unchanged: the YAML text is identical, no deckplan.yaml.new is written and the ship directory bytes are untouched, so a second export makes no diff; verified on real somnus, demeter and patrol_gunboat copies"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_writeback.py (UneditedSceneTests, CommitYamlTests.test_a_noop_stage_commit_leaves_the_yaml_bytes_alone)"
        status: pass
    human_judgment: false
  - id: D2
    description: "A reshape is written back, never refused: unmoved writes nothing, a fitting shape writes new numbers, any other outline becomes a polygon room recorded as a renamed id, with every comment kept"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_writeback.py (OneRectMoveTests, ReshapeWriteBackTests)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Any validation error makes stage refuse with every error listed and write nothing (no stage files, ship directory bytes unchanged)"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_writeback.py (CollectAndWriteNothingTests, RefusalCliTests, MissingAndExtraTests, RotationAndStructureTests, ShapeRefusalTests)"
        status: pass
    human_judgment: false
  - id: D4
    description: "A hand edit of deckplan.yaml geometry since the master was written is never overwritten: a fingerprint mismatch (or a null recorded fingerprint) refuses first; a description-only or name-only edit does not"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_writeback.py#FingerprintConflictTests"
        status: pass
    human_judgment: false
  - id: D5
    description: "A door that lay on its wall before the edit and does not after is refused naming the door and its rooms; rotation mix and door structure use the server's own rules"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_writeback.py (DoorWallTests, RotationAndStructureTests); tools/blender/tests/test_validate.py (DoorWallTests)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Commit replaces YAML, master and glb in that order after rechecking the base sha256 and every source; a failure after the first replace states what was replaced, the glb is never newer than its master, and the stale-master state is refused by the next stage"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_writeback.py (CommitOrderTests, CommitFailureTests, CommitPreconditionTests, CommitCliTests)"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 06: Host write-back Summary

**`ship_writeback.py` validates Blender's extracted geometry against the YAML rules, splices `deckplan.yaml` in memory, and replaces the real files in the order YAML, master, glb, with every error collected and nothing written on a refusal.**

## Performance

- **Duration:** ~10 min of agent time (measured from the first command to the last commit of this plan)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 2 created, 2 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `stage(ship_dir, geometry, work_dir, dry_run=False, expected_slug=None)`: reads `deckplan.yaml` as bytes (so CRLF survives), parses it through the splicer, resolves each geometry item to its YAML kind, calls `shapes.values_from_raw`, groups rect pieces per room (`room_shape_from_pieces`, with the union outline for a reshaped multi-rect room), builds `edits` and `conversions`, applies them with `deckplan_splice.apply_edits` and reports `changed`, `renamed`, `new_baselines` (from `owned_items` of the new text) and `new_fingerprint`. Real copies of somnus, demeter and patrol_gunboat stage as unchanged.
- The conflict guard (D-05, T-43-15) is the first line of any refusal: a recorded fingerprint that differs from `fingerprint_ship_dir`, or is null, tells the user to run `ship.sh import <slug>`. A description-only or name-only edit and the fingerprinted fields behave as the fingerprint defines.
- Every other rule of BLND-05 is enforced before a byte is written: Blender-side `errors`, deck rotation mix, door structure, identity (missing id, duplicate id naming both objects, prefix/type mismatch), unrecognised ids, rooms and doors missing from the scene or absent from the YAML, plan 01's only shape refusals (two outer loops, no floor face, hull hole loop), a reshaped multi-rect piece with no union, a splice that cannot be expressed, and a door pushed off its wall.
- `commit(ship_dir, work_dir, blend_new=None, glb_new=None, slug=None)`: rechecks the base sha256, the staged text hash and every source before the first replace, prepares all `.tmp43` siblings, then `os.replace` in the order `deckplan.yaml`, `ship.blend1` (the old master) , `ship.blend`, `model.glb`; removes the stage directory on success; a failure after the first replace raises `StageRefused` with `replaced:` and `not replaced:` lines and the next-step instruction.
- CLI `stage` and `commit` with exit 0 (ok), 1 (refused, one `error:` line per error on stderr, `warning:` lines for warnings), 2 (usage, IO, JSON or YAML problems); `stage --dry-run` writes nothing.

## Task Commits

1. Task 1 RED: `e6dd729` test(43-06): add failing tests for staging and committing a deckplan write-back
2. Task 1 GREEN (tracer): `69ea90c` feat(43-06): stage and commit a Blender export into deckplan.yaml (tracer)
3. Task 2 RED: `c42a01a` test(43-06): add failing tests for reshapes, refusals and the conflict guard
4. Task 2 GREEN: `bc9336f` feat(43-06): refuse every invalid export before a byte is written
5. Task 3 RED: `2f929cd` test(43-06): add failing tests for commit ordering and failure states
6. Task 3 GREEN: `f8b16f1` feat(43-06): commit replaces YAML, master and glb in a safe order

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (20 tests) and passed before expansion.

## TDD Gate Compliance

RED then GREEN for every task, in commit order (no REFACTOR commit needed).

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `RED_EVIDENCE_OK`, target `test_writeback.UneditedSceneTests.test_staging_an_unedited_scene_is_a_noop`, 17 of 20 failing | A stub module with every public name returning a wrong value, so the target failed on the planned `unchanged` assertion, not on an import error |
| 2 | `RED_EVIDENCE_OK`, target `test_writeback.MissingAndExtraTests.test_an_item_with_no_geometry_is_missing_in_the_scene`, 20 failures | The module existed and staged successfully, so the target failed on the missing StageRefused; the reshape tests already passed because task 1 implements conversions as the plan's action lists them |
| 3 | `RED_EVIDENCE_OK`, target `test_writeback.CommitOrderTests.test_the_files_are_replaced_in_the_order_yaml_master_glb`, 16 failures and 1 error | `commit` replaced only the YAML, so the target failed on the planned destination-order assertion; the one error is an `OSError` escaping where `StageRefused` is expected |

RED records live under the self-ignoring `.gsd/tdd-evidence/43-06/` and are not committed.

## Deviations from Plan

### Auto-fixed / interpretation choices

**1. [Rule 2 - Missing critical functionality] Door-off-wall message did not name the rooms**
- **Found during:** Task 2
- **Issue:** The plan requires the refusal to name the door id and its two rooms, but `ship_validate.door_wall_regressions` (plan 03) named only the door and deck.
- **Fix:** The message is now `door <id> (deck <d>, rooms a and b): lay on its wall before the change, now off it` (`room a` for an exterior door); two tests added to `test_validate.py`.
- **Files modified:** `tools/blender/ship_validate.py`, `tools/blender/tests/test_validate.py`
- **Commit:** `c42a01a` (tests), `bc9336f` (fix)

**2. [Rule 2 - Missing critical functionality] stderr sanitising**
- **Issue:** Object names, ids and Blender error lines come from the `.blend`; an embedded newline or escape sequence could forge extra stderr lines.
- **Fix:** every error, warning and geometry-supplied string passes through `_clean` (non-printable replaced, length capped) before it is raised or printed (T-43-17).
- **Commit:** `bc9336f`

**3. [Interpretation] Signatures gained optional keywords**
- `commit` takes `slug=None` (default: the ship directory name) because the plan's signature gives no way to find `<work-dir>/<slug>.stage`; `stage` takes `expected_slug=None` for the CLI's check that the geometry belongs to the named ship.

**4. [Interpretation] stage.json for an unchanged export; `changed` keyed by the new id**
- See key-decisions. Both follow from A15 and from the plan's stage.json description.

**5. [Interpretation] Stub module in the Task 1 RED commit**
- To make RED fail on the planned assertions rather than an import error, the RED commit carries a stub of the module. The GREEN commit replaces it.

Otherwise the plan was executed as written. `ruff` is not installed in this environment, so lint was not run.

## Issues Encountered

- **cronus is still not stageable.** `data/ships/cronus/deckplan.yaml` uses YAML anchors and aliases, which the splicer refuses (logged in `deferred-items.md` by plan 04). `stage` on cronus therefore exits 2 with the splicer's message. Unchanged by this plan; the de-alias decision remains open.
- **Commit is not resumable.** After a failure past the YAML step, the YAML hash no longer equals `base_sha256`, so a retried `commit` refuses; the documented recovery is `ship.sh import <slug>` and a new export (the master is older than the YAML by design, A14).
- **A refusal does not clear an older stage directory.** The plan requires the work dir to be untouched on a refusal; the orchestration (plan 09 and the `ship.sh` wrapper) must run `commit` only after a `stage` that exited 0.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. T-43-15 (fingerprint guard at stage plus base-sha256 recheck at commit, both tested), T-43-16 (all sources verified before the first replace, fixed order, temp sibling plus `os.replace`, failure states tested) and T-43-17 (`slug_ok` before any path, ids through `janus_ids.parse_id`, no geometry value used as a path or written as text, finite numbers only reach the splicer, stderr lines sanitised) are mitigated with tests. The only write targets are the four fixed names in the ship directory and the work directory. No `docs/schemas/` change was needed (no data shape changed).

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_writeback.py" -v`: 90 tests, OK
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 517 tests, OK
- `git status --short data tools/blender/tests/fixtures` prints nothing
- `ship_writeback.py` has no `bpy` import and loads under plain `python3`
- Unedited geometry of real copies of somnus, demeter and patrol_gunboat stages as `unchanged` (copies in a temporary directory; `data/` untouched)

## Next Phase Readiness

Plans 09 and 10 can produce `geometry.json` as specified and call `ship_writeback.py stage` and `commit`. `stage.json` `renamed` tells plan 09 which master objects to rename after a room becomes a polygon; `new_baselines` and `new_fingerprint` are what the master must store. The orchestrating script must treat exit 1 as a refusal (errors on stderr) and exit 2 as a tooling fault.

## Self-Check: PASSED

- FOUND: tools/blender/ship_writeback.py, tools/blender/tests/test_writeback.py, tools/blender/ship_validate.py, tools/blender/tests/test_validate.py
- FOUND commits: e6dd729, 69ea90c, c42a01a, bc9336f, 2f929cd, f8b16f1
