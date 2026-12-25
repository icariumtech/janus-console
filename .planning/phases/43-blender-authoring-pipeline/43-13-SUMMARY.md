---
phase: 43-blender-authoring-pipeline
plan: 13
subsystem: tools/blender
tags: [blender, ship-sh, import, check, node, vite-ssr, door-normalizer, parity, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 04 deckplan_splice.py snapshot CLI"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 06 ship_writeback.py stage --dry-run"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 07 deckplan_to_blend.py first import, tests/scene_fixture.py"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 09 ship.sh export, the one Blender runner, native() and the option loop"
  - phase: 43-blender-authoring-pipeline
    provides: "plan 12 re-import path of deckplan_to_blend.py (opened master merged by janus_id)"
provides:
  - "tools/blender/ship.sh: import (first import and merge, --dry-run), check (import preview plus the export-side dry run), export unchanged, build retired (exit 2)"
  - "tools/blender/deckplan_to_json.mjs: --ship-dir DIR and --out FILE, slug pattern checked before any path, strict option parsing, the old <slug> call unchanged"
  - "tools/blender/tests/test_ship_sh.py: 44 tests for the command surface, slug and exit-code discipline, import and check, and Node parity"
  - "tools/blender/tests/scene_fixture.py: place_doors=True, a port of the real lenient door normalizer"
affects: [43-10, 43-14]

actuals:
  tokens: 13900
  tasks: 2
  commits: 5

plan_head_before: 2183dfbe109d0a5768d0522bde7d2b14b2c15142
plan_head_after: af04bd5b711bcf8bc3f626ef201603235f85ffec

tech-stack:
  added: []
  patterns:
    - "Every host step of import and check writes into one mktemp directory of its own under the work dir, removed by an EXIT trap; only the log stays"
    - "blender_run takes an empty master for a factory-startup first import, a master path for a re-import (opened as Blender's file argument); the last SHIP_RESULT line is kept in a file for the plain-text report"
    - "The Python scene fixture is proven equal to the Node converter by a parity test with a first-difference path reporter"

key-files:
  created:
    - tools/blender/tests/test_ship_sh.py
  modified:
    - tools/blender/ship.sh
    - tools/blender/deckplan_to_json.mjs
    - tools/blender/tests/scene_fixture.py
    - .planning/phases/43-blender-authoring-pipeline/deferred-items.md

key-decisions:
  - "ship.sh import runs Node (--ship-dir, --out), the snapshot, then one Blender call: a master that exists is opened as Blender's file argument (re-import), no master starts from --factory-startup (first import)"
  - "check is import --dry-run plus, when a master exists and the preview has nothing pending, Blender extract and ship_writeback.py stage --dry-run; when the preview would create, update or remove something the export side is skipped with a message, because stage refuses a YAML newer than the master"
  - "The import report is printed as plain lines (counts, every created, updated and removed id, every overwritten hand move with its fields, every hull conflict, warnings) from the SHIP_RESULT JSON the importer prints"
  - "scene_fixture keeps every authored door by default; place_doors=True applies the real converter's door rule, so the importer tests keep their fixtures and the parity test compares like with like"
  - "The wrapper tests use a small purpose-built ship, not the committed fixtures, because the real door normalizer drops every door of both committed fixtures"

patterns-established:
  - "Wrapper tests replace BLENDER with a recording fake script to prove flag order, exit status propagation and that a refused slug or option never starts Blender"

requirements-completed: [BLND-01, BLND-05]

duration: ~95min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "ship.sh import builds a master on the first run and merges into it on later runs (keeping ship.blend1); import --dry-run and check write nothing under the ship directory (hashed before and after)"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_ship_sh.py (ImportCheckTest)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The command surface is import, check and export; build is retired with a message naming import and export and exits 2; an unknown command, an unknown option, a missing option value and --dry-run or --render on the wrong command exit 2"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_ship_sh.py (UsageTest, SourceContractTest)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A slug of ../x, A b, empty or 65 characters exits 2 for import, check and export before Blender or Node starts; every Blender call carries --python-exit-code 1 before --python and --disable-autoexec, from one function; a Blender failure is the wrapper's exit status (5 for a fake exiting 5) for import and check; no PIPESTATUS is used"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_ship_sh.py (UsageTest.test_a_bad_slug_exits_2_for_import_check_and_export_before_anything_runs, ImportCheckTest.test_a_failing_blender_is_the_wrappers_non_zero_exit, SourceContractTest)"
        status: pass
    human_judgment: false
  - id: D4
    description: "A mixed-rotation deckplan makes import and check exit non-zero (importer refusal, exit 3) and create no ship.blend; the run leaves only <slug>.log in the work directory"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_ship_sh.py (ImportCheckTest)"
        status: pass
    human_judgment: false
  - id: D5
    description: "deckplan_to_json.mjs reads a ship from any directory (--ship-dir) and writes any file (--out), validates the slug before building a path (exit 2), rejects unknown, repeated and valueless options, and the plain <slug> call still behaves as before"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_ship_sh.py (NodeConverterOptionsTest, SourceContractTest)"
        status: pass
    human_judgment: false
  - id: D6
    description: "The Python scene fixture equals the Node converter for hull, decks, overrides and bounds on the two-deck fixture, the rotation-90 fixture, a case with overlapping, exterior and unplaceable doors, and a temp copy of cronus; the first differing key path is named on failure"
    requirement: BLND-01
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_ship_sh.py (FirstDifferenceTest, NodeParityTest)"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 13: ship.sh import and check, Node options, scene fixture parity Summary

**`ship.sh import <slug>` builds the Blender master on the first run and merges the YAML into it afterwards, `ship.sh check <slug>` previews import and the export side without writing under the ship directory, `build` is retired with an exit 2, the Node converter reads any directory and writes any file, and the Python scene fixture is proven equal to the Node output, including a port of the real door normalizer.**

## Performance

- **Duration:** ~95 min (start time was not captured at launch; estimated)
- **Completed:** 2026-12-24
- **Tasks:** 2 (1 tracer, 1 auto)
- **Files:** 1 created, 4 modified
- **Commits:** 5 (measured from the plan ledger)

## Accomplishments

- `ship.sh` is now one script with three commands. `import` runs the Node step (`--ship-dir`, `--out`), the splice snapshot, then the importer through the one Blender runner: with an existing master Blender opens it (re-import), without one it starts from `--factory-startup`. The importer's JSON report is printed as plain lines: counts, each created, updated and removed id, each hand move the YAML overwrote (with its fields) and each hull conflict (43-12 note).
- `check` is the same import with `--dry-run` and, when a master exists, Blender `extract` plus `ship_writeback.py stage --dry-run`; it prints `check ok <slug>` and a hash of every file under the ship directory is identical before and after (tested for a first-time check, a check after an import, and a check after a comment-only and a geometry edit).
- `build` and unknown commands exit 2; `build` says it was retired and to run import then export. A slug is validated before any path or command is built; options are parsed explicitly per command (`--dry-run` only for import, `--render` only for export). Host steps (Node, Python) and Blender log to `<work>/<slug>.log`; import and check keep their other files in one `mktemp -d` directory removed by an EXIT trap.
- `deckplan_to_json.mjs` takes `--ship-dir DIR` and `--out FILE`, checks the slug pattern first, rejects unknown, repeated or valueless options with exit 2, and keeps `<slug>`, `--src` and the positional output file working.
- A parity test runs the Node converter on the fixtures and on a copy of cronus and compares the Python mirror for `hull`, `decks`, `overrides` and `bounds`, naming the first differing path.

## Task Commits

1. Task 1 RED: `a47dcd7` test(43-13): add failing tests for the ship.sh command surface and node converter options
2. Task 1 GREEN (tracer): `95a20f8` feat(43-13): ship.sh import and check, build retired, node converter options
3. Task 2 RED: `d8f6a41` test(43-13): add failing Node parity tests for the Python scene fixture
4. Task 2 GREEN: `191ec17` feat(43-13): port the lenient door placement into the scene fixture
5. Task 1 follow-up: `af04bd5` fix(43-13): check previews a pending merge instead of failing the export side

The tracer feedback gate ran in auto mode: the tracer `<verify>` (31 tests then, real Blender 5.3.0 and Node 24, none skipped) was re-run end to end and passed before expansion.

## TDD Gate Compliance

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | 19 failures and 2 errors against the existing `ship.sh`: `import` and `check` exited 2 with "not available yet", the `build` message lacked `import`, the Node converter had no slug check or `--ship-dir` | `ship.sh` and the `.mjs` existed, so the failures are on the missing behaviour |
| 2 | 4 failures: `$.decks[0].doors: length 2 != 0` for both fixtures, `3 != 0`, and `$.decks[0].doors[1].id: 'twin_door' != 'outer_door'`; committed with a stub `place_doors` keyword that changed nothing | The failures are the planned parity assertion. The first run, before the stub, failed on the missing keyword only, so the stub was added to make the RED about the divergence |

`gsd_run check tdd-red-evidence` was not run (RED output was classified by hand from the failing assertions).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The committed fixtures cannot be imported by the real wrapper**
- **Found during:** Task 1 (first run of the gated import tests)
- **Issue:** The real door normalizer drops every door of `deckplan_two_deck.yaml` and `deckplan_rot90.yaml` ("rooms ... share no boundary": the doors sit off their walls). `scene_fixture` kept them, so the Blender tests exercised an input the wrapper never produces, and the importer refused the wrapper's own output ("the id door:... is in the owned snapshot but not in the normalised ship").
- **Fix:** The wrapper tests build a small ship in the test file whose doors lie on a shared wall (and a second deck with another rotation for the mixed-rotation case). Task 2 then ported the real rule into `scene_fixture` (see 2).
- **Files modified:** `tools/blender/tests/test_ship_sh.py`
- **Commit:** `95a20f8`

**2. [Rule 1 - Bug] The Python scene fixture diverged from the Node converter on doors**
- **Found during:** Task 2 (the parity test proved it: the only difference on all three ships was the door lists; cronus matched exactly by default)
- **Issue:** `scene_fixture.build_scene_json` kept every authored door; Node runs `normalizeDoorsLenient` (a door off its wall, with unknown rooms or too wide is dropped, and the later of two overlapping doors).
- **Fix:** Ported the geometry rule (wall-segment boundary of rects, polygons with holes and 64-gon circles, shared-run merge, exterior polyline, overlap pass) into `scene_fixture.lenient_doors`, applied only by `build_scene_json(ship_dir, place_doors=True)`. The default is unchanged because the plan 07 and plan 12 Blender tests rely on the fixture doors being built. The comparison was not weakened; the parity test also asserts the default mirror equals Node on cronus (where every door places).
- **Files modified:** `tools/blender/tests/scene_fixture.py`
- **Commit:** `191ec17`

**3. [Rule 1 - Bug] `check` failed after any geometry edit of the YAML**
- **Found during:** Task 1 verification (manual run after an edit)
- **Issue:** `check` ran the export-side dry run after the import preview; `ship_writeback.py stage` refuses a YAML whose geometry fingerprint differs from the master's, so `check` exited non-zero precisely when the GM wanted to preview a re-import.
- **Fix:** When the preview would create, update or remove something, the export side is skipped with the message "the export side was not checked: deckplan.yaml has changes the master lacks; run 'ship.sh import <slug>' first" and `check ok` is still printed; once the YAML and master agree the export side runs and can fail the check. Tested both states.
- **Files modified:** `tools/blender/ship.sh`, `tools/blender/tests/test_ship_sh.py`
- **Commit:** `af04bd5`

### Interpretation choices

**4. [Interpretation] `<slug>` as the only positional of the Node converter** stays valid; `--out` and the old positional output file are mutually exclusive (usage error if both are given), and `--ship-dir` also moves `model.yaml` (overrides) with it.

**5. [Interpretation] One-Blender-call test of the runner** counts `"$BLENDER"` in non-comment lines (exactly one) and `--disable-autoexec` and `--python-exit-code 1` (exactly one each), so a second Blender call site cannot be added without failing a test.

Otherwise the plan was executed as written. No file outside `files_modified` was changed except `scene_fixture.py` (explicitly allowed by task 2) and `deferred-items.md`. `ruff` is not installed here, so lint was not run.

## Issues Encountered

- A bare `sleep` in the shell was moved to the background by the harness while waiting for the 17-minute full test run; no effect on the delivered files.

## Known Stubs

None.

## Threat Flags

None. T-43-41 is mitigated and tested (slug regex before any path or command in `ship.sh` and in Node, every expansion quoted, options parsed explicitly; traversal, space, empty and 65-character slugs exit 2 for import, check and export and Blender is never started). T-43-42 (`--disable-autoexec` on the one Blender call site, a source test counts it and a fake-Blender test sees it on the command line). T-43-43 (output to a log file then filtered, Blender's own status returned; a fake Blender exiting 5 makes import and check exit 5; `PIPESTATUS` does not appear in the script).

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_ship_sh.py"`: 44 tests, OK, none skipped (Blender 5.3.0 and Node 24 present).
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 682 tests, OK, none skipped (run before the final `check` change; the later change was re-verified with the 24 `ImportCheckTest` and `UsageTest` cases, and `test_blender_export.py` (32 tests) passed against the new `ship.sh` before it).
- `git status --short data`: prints nothing.

## Next Phase Readiness

- Plan 43-10 (README) and the leftovers in `deferred-items.md` still name `ship.sh build` (README lines 19 and 51, `holo_lib.py` docstring, `docs/runbooks/convert-doors.md`); the README should document `import`, `check`, `export`, the exit codes (0 ok, non-zero failure, 2 usage, 3 importer refusal) and the `check` behaviour when the YAML is newer than the master.
- The committed `model.glb` files are not regenerated in this phase (A21). cronus still cannot be imported until its YAML anchors are de-aliased (deferred item of plan 43-04).

## Self-Check: PASSED

- FOUND: tools/blender/ship.sh, tools/blender/deckplan_to_json.mjs, tools/blender/tests/test_ship_sh.py, tools/blender/tests/scene_fixture.py
- FOUND commits: a47dcd7, 95a20f8, d8f6a41, 191ec17, af04bd5
