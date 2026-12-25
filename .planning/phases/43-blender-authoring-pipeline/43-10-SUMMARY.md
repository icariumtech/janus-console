---
phase: 43-blender-authoring-pipeline
plan: 10
subsystem: tools/blender
tags: [blender, real-ships, splice, ci, readme, gitignore, dropped-doors, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 05 starter hull and engines (cronus profile and pods)"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 08/12 import and re-import"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 09 two-pass export, allowlisted glb, root rotation"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 13 ship.sh import and check"
provides:
  - "tools/blender/tests/test_real_ships.py: pure real-deckplan splice tests (CI-safe) and gated import, check, export tests on temporary copies of cronus, somnus, demeter and patrol_gunboat"
  - "A door the app drops stays in the YAML, is skipped by the importer, recorded on the master root (janus_dropped_doors) and no longer reported missing by the export"
  - "tools/blender/README.md rewritten for import, check, export; .gitignore for ship.blend, ship.blend1 and *.tmp43; a CI step for tools/blender/tests; the runbook line"
affects: [43-14, 44, 46]

actuals:
  tokens: 12800
  tasks: 3
  commits: 7

plan_head_before: dc4feef29542653722edd0ace686fd625272b6f6
plan_head_after: bddfb5be8f42f1d88cc2a46edf36e9043098fa74

tech-stack:
  added: []
  patterns:
    - "A real-data pass found defects the fixtures missed; each was reproduced in the owning module's own tests (RED commit) before the fix"
    - "The importer takes doors the normalised ship lacks out of the owned snapshot and records their ids on the root; the export excuses exactly those ids from 'missing in the scene'"

key-files:
  created:
    - tools/blender/tests/test_real_ships.py
  modified:
    - tools/blender/deckplan_to_blend.py
    - tools/blender/export_ship.py
    - tools/blender/ship_writeback.py
    - tools/blender/janus_ids.py
    - tools/blender/README.md
    - tools/blender/holo_lib.py
    - tools/blender/tests/test_writeback.py
    - tools/blender/tests/test_blender_reimport.py
    - tools/blender/tests/test_blender_export.py
    - core/tests/test_door_contract.py
    - data/ships/cronus/deckplan.yaml
    - .gitignore
    - .github/workflows/docker-publish.yml
    - docs/runbooks/convert-doors.md

key-decisions:
  - "Write the two cronus YAML aliases out as literal rects (content and fingerprint unchanged) instead of teaching the splicer aliases"
  - "Do not delete the demeter self-joined door (Phase 37 UAT accepted it as a permanent dropped-door warning, and migratedMaps.test.ts pins it); make the pipeline tolerate a door the app drops"
  - "Skipped door ids live in the root custom property janus_dropped_doors (JSON list), travel in geometry.json as dropped_doors, and only excuse door ids"

patterns-established:
  - "Real-ship pipeline tests copy the YAML into a temporary ship directory, hash the committed ship files before and after, and never write under data/"

requirements-completed: [BLND-01, BLND-02, BLND-05, GEN-03]

duration: ~110min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "All four committed ships survive import, check and export on temporary copies: YAML byte-identical after the first and second export, glb passes the extras allowlist, root fingerprint equals the directory fingerprint, no committed file changes"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_real_ships.py#RealShipPipelineTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "Somnus (rotated 90) exports a glb whose root node carries the rotation once (quaternion within 1e-4, rotation extra 90) and no other node is rotated"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_real_ships.py#RealShipPipelineTests.test_somnus_a_rotated_ship_round_trips_with_its_rotation_carried_once_on_the_root"
        status: pass
    human_judgment: false
  - id: D3
    description: "The pure splicer round trip on the four real deckplans: unique ids covering every room and door, a no-edit splice identical, a whole-ship shift rereads exactly with only numbers changed, conversion of every rect room keeps every comment, demeter keeps all 106 comment lines"
    requirement: BLND-02
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_real_ships.py#RealDeckplanSpliceTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "A door the app drops no longer blocks import, check or export (demeter), and a door deleted by hand is still reported missing"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_writeback.py#MissingAndExtraTests, test_blender_reimport.py#SkippedDoorTest, test_blender_export.py#SkippedDoorExportTest"
        status: pass
    human_judgment: false
  - id: D5
    description: "ship.blend, ship.blend1 and *.tmp43 are git-ignored; CI runs the tools/blender tests; the README documents the workflow, ownership, reshape table, hull-plate policy, rotation and the Phase 44 hand-off, refusals, props, tests and limits; no mention of the retired build command remains in README or runbook"
    requirement: BLND-01
    verification:
      - kind: other
        ref: "git check-ignore -v data/ships/somnus/ship.blend; grep counts in the plan acceptance criteria"
        status: pass
    human_judgment: false
  - id: D6
    description: "The GUI hand-edit loop (shape the hull, reshape a room, add a prop in the Blender GUI on a rotated ship, re-import, export)"
    requirement: BLND-01
    verification:
      - kind: manual
        ref: "43-10-PLAN.md task 3 <human-check> block"
        status: pending
    human_judgment: true
---

# Phase 43 Plan 10: Real ships, ignore patterns, README and CI Summary

**All four committed ships (cronus, somnus, demeter, patrol_gunboat) now make the full import, check, export round trip on temporary copies with byte-identical YAML and a clean allowlisted glb; getting there needed two data and pipeline fixes found only on real files, and the authoring workflow is documented, the master is git-ignored and CI runs the pure tests.**

## Performance

- **Duration:** ~110 min (start time was not captured at launch; estimated)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto)
- **Files:** 1 created, 14 modified
- **Commits:** 7 (measured from the plan ledger)

## Accomplishments

- `test_real_ships.py`: `RealDeckplanSpliceTests` (7 tests, pure, never skipped) and `RealShipPipelineTests` (4 tests, gated on Blender and Node). The gated tests copy `deckplan.yaml` and `model.yaml` into a temporary ship directory and run the real `ship.sh import`, `check`, `export` and a second `export`, asserting exit 0, an untouched directory listing after `check`, YAML bytes equal to the committed file, an allowlist-clean glb, the root fingerprint equal to `fingerprint_ship_dir`, and the committed ship folder unchanged by hash. Somnus also asserts the root quaternion equals `root_rotation_quaternion(90)` and that no other node is rotated; cronus asserts the four `Engine_<pod>` nodes, a `Hull` node, no room, door, deck or hull_plate node, and `hull_profile.py check cronus` exit 0.
- Two real-data defects fixed (below), each with a RED commit in the owning module's own tests first.
- README rewritten (`import`/`check`/`export`, options, edit loop, ownership table and re-import outcomes, hull-plate policy, reshape table, rotation and the Phase 44 hand-off, first-import-only `hull_profile` and engines, props, `.blend` conventions, glb contents, a refusals table, tests, known limits and Phase 46 blockers). `.gitignore` gains `data/ships/*/ship.blend`, `data/ships/*/ship.blend1`, `*.tmp43`. The `backend-test` job runs `python -m unittest discover -s tools/blender/tests -p "test_*.py"`. The runbook and the `holo_lib.py` docstring no longer name the retired build command.

## Task Commits

1. Cronus aliases written out (needed by tasks 1-2): `4fc5aa26` data(43-10)
2. Stage RED: `8a0dbc61` test(43-10) failing stage tests for doors the import skipped
3. Import and export RED: `8cd7dc48` test(43-10)
4. GREEN: `48d9a438` fix(43-10) leave out the doors the app drops
5. Tasks 1 and 2: `6c421fb0` test(43-10) the real pipeline and the real splice on the four ships
6. Task 3: `6ecdbfa6` docs(43-10) README, ignore patterns, CI step, runbook
7. `bddfb5be` test(43-10) drop the stale door status literal check

The tracer feedback gate ran in auto mode: the somnus tracer (and then the whole class) was run end to end with real Blender 5.3 and passed before expansion.

## TDD Gate Compliance

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1, 2 (real-ship tests) | None: the new test file passed on arrival (after fixing one bug in the test itself: node identity compared across two glb reads) | The pipeline modules of plans 01-14 already did the work; the new tests pin it on real data. Two real-data defects were found before the tests could pass and were fixed test-first (next rows) |
| door skip, stage side | `8a0dbc61`: 4 failures and 1 error in `MissingAndExtraTests`, on the planned `missing in the scene` and malformed-list assertions | Fails on behaviour, not on a missing module |
| door skip, import and export | `8cd7dc48`: 2 failures and 3 errors in `SkippedDoorTest` (no `janus_dropped_doors` property, the importer refused with "not in the normalised ship") and 1 failure in `SkippedDoorExportTest` ("door:lab_door: missing in the scene") | Fails on behaviour |
| 3 (docs) | n/a | No behaviour |

`gsd_run check tdd-red-evidence` was not run (RED output was classified by hand from the failing assertions).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] cronus uses YAML anchors and aliases**
- **Found during:** Task 1 (first real run; deferred since plan 43-04)
- **Issue:** `data/ships/cronus/deckplan.yaml` shared two elevator rects across four decks with `&id001`/`*id001`; the splicer refuses anchors, so `snapshot cronus` and `import cronus` exit non-zero.
- **Fix:** wrote the two rects out as literal rects (8 lines). `yaml.safe_load` before and after compare equal and the geometry fingerprint is unchanged (`6fdb9a8e...`). A test in `test_real_ships.py` now asserts no committed deckplan carries an anchor or alias (and the regex matches the old text).
- **Files modified:** `data/ships/cronus/deckplan.yaml` (outside the plan's `files_modified`; the authored content is unchanged)
- **Commit:** `4fc5aa26`

**2. [Rule 1 - Bug] A door the app drops blocked demeter's `check` and `export`**
- **Found during:** Task 2 (real demeter run)
- **Issue:** demeter deck_b has a door joining `corridor_2_b` to itself that the app's lenient door rule drops (Phase 37 UAT test 5 accepted it as a permanent GM-only warning and `migratedMaps.test.ts` pins it). The importer's first import built the master without it, but `check` and re-import refused ("the id door:corridor_2_b_door_0 is in the owned snapshot but not in the normalised ship") and `export` refused ("missing in the scene").
- **Fix:** I did not edit the demeter data. The importer now removes doors the normalised ship lacks from the owned snapshot (`skip_unplaced_doors`) and records their ids on the root as `janus_dropped_doors`; `export_ship.py extract` reads the list into `geometry.json` as `dropped_doors`; `ship_writeback.stage` excuses exactly those door ids from "missing in the scene" (a malformed list is refused, a non-door id is not excused, a door deleted by hand and not on the list is still missing). A door that becomes undrawable is removed from the master on re-import; one that becomes drawable is created and leaves the list.
- **Files modified:** `deckplan_to_blend.py`, `export_ship.py`, `ship_writeback.py`, `janus_ids.py` plus tests in `test_writeback.py`, `test_blender_reimport.py`, `test_blender_export.py`
- **Commits:** `8a0dbc61`, `8cd7dc48`, `48d9a438`

**3. [Rule 3 - Blocking] `manage.py test core` failed on a stale parity guard**
- **Found during:** verification
- **Issue:** `core/tests/test_door_contract.py::test_export_ship_literal_matches` read a `DOOR_STATUSES =` line from `tools/blender/export_ship.py`; plan 43-09 rewrote that file and the literal is gone (doors no longer reach the glb). The failure predates this plan.
- **Fix:** removed that one test with a comment saying why; the other status-list guards stay.
- **Commit:** `bddfb5be`

### Interpretation choices

**4. [Interpretation] The wholesale conversion test is meaningful only on cronus**
- The plan expects the conversion to keep demeter's 106 comment lines. demeter, somnus and patrol_gunboat hold only polygon rooms (cronus is the only ship with `rects` rooms; no real ship has a `circle` room), so the conversion set is empty for them. `test_converting_every_rect_and_circle_room_...` converts every rect room of cronus (a multi-rect room becomes the bounding box of its pieces, a stand-in polygon) and asserts an empty conversion is a no-op for the others; a separate test shifts every owned value of demeter and asserts all 106 comment lines survive (`len(comments) == 106`).

**5. [Interpretation] README "Tests" keeps both test commands, the Django one with the `SECRET_KEY` note**

**6. [Interpretation] The GUI hand-edit loop was not run**
- It is the plan's one human-check block. It is listed below as pending and no verdict is recorded.

## Pending human items

| Item | Status | Where |
|------|--------|-------|
| GUI hand-edit loop on a copy of the rotated somnus directory: shape the hull in Blender, add a prop, move a room by hand, stretch one rectangular room into a trapezoid, save, `ship.sh import`, `ship.sh export`, read the report and the YAML diff (BLND-01, D-01, D-05, D-08) | pending | `43-10-PLAN.md` task 3, the `<human-check>` block in `<verify>`; harvested into the phase UAT by the end-of-phase verifier. Roadmap success criterion 1 stays open until the UAT closes it |

## Issues Encountered

- A first version of the somnus rotation assertion compared node dicts by identity across two glb reads and failed on the root itself; fixed to compare by node name.

## Known Stubs

None.

## Threat Flags

None. T-43-27 is mitigated (ignore patterns plus `git check-ignore -v data/ships/somnus/ship.blend` naming the new pattern; the README states masters are personal files). T-43-28: the new CI step is stdlib test discovery only, no secrets, no network. The new `janus_dropped_doors` list comes from the GM's own master and only excuses door ids from one error; it is stripped from the glb by the allowlist and its entries are checked as strings and parsed ids.

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 695 tests, OK (Blender 5.3.0 and Node present), 1101 s; then `test_real_ships.py` alone, 11 tests, OK, none skipped.
- `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core -v 0`: 897 tests, OK (2 skipped).
- `npx vitest run` on `migratedMaps.test.ts` and `nodeCount.test.ts` (both read the cronus and demeter YAML): 20 tests, OK.
- `git check-ignore -v data/ships/somnus/ship.blend`: names `.gitignore:225`. `git status --short data` and `git diff --stat -- data` print nothing after the runs.
- Acceptance greps: `ship.sh build` is 0 in the README and the runbook, `ship.sh import` is in the README, `tools/blender/tests` is 1 in the workflow, `rotation` appears 11 times in the README.

## Self-Check: PASSED
