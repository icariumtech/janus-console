---
phase: 43-blender-authoring-pipeline
plan: 16
subsystem: tooling
tags: [bash, ship-sh, error-reporting, review-disposition, gap-closure]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: plan 43-13 ship.sh host_run and test_ship_sh.py, plan 43-15 CI gap closure
provides:
  - host_run in ship.sh that never hides a failing host step's lines and points to the log
  - HostStepOutputTest (four tests, stand-in node, no Blender or Node needed)
  - 43-REVIEW-DISPOSITION.md in the four-column ledger form, all eight findings dispositioned
affects: [43-verification, ship-sh]

actuals:
  tokens: 3000
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "A stand-in executable first on PATH (fake_node, path_prefix) tests a shell script's host steps without the real tool"
    - "Literal substitution of a path in output lines with bash pattern substitution and a quoted pattern, no sed or eval"

key-files:
  created: []
  modified:
    - tools/blender/ship.sh
    - tools/blender/tests/test_ship_sh.py
    - .planning/phases/43-blender-authoring-pipeline/43-REVIEW-DISPOSITION.md

key-decisions:
  - "A failing host step prints every line with the run directory as <run> plus one pointer line; a succeeding step keeps the old rule of hiding lines that only announce a temporary file"
  - "Run directory replaced with bash pattern substitution on a quoted variable inside a read loop (T-43-49): literal for & # and spaces"
  - "WR-03, WR-04, IN-01, IN-02, IN-03 deferred, each with its reason and pick-up point in the ledger"

patterns-established:
  - "fake_node(case, body) plus run_sh(path_prefix=...) for tests of host steps"

requirements-completed: [BLND-05]

status: complete
commits: 2
plan_head_before: c620bdb5dcdd84d49027f949a48f5ad8e3eb1689
plan_head_after: d2ddb4986bd1af29241993dfdc68731caec57c64
duration: 12min
completed: 2026-12-25
---

# Phase 43 Plan 16: ship.sh host step errors and review disposition Summary

**A failing `ship.sh` host step now shows every line it printed (run directory written as `<run>`) followed by a pointer to the full log, and the review ledger records CR-01, WR-01 and WR-02 as fixed and the other five findings as deferred with reasons.**

## Accomplishments

- Task 1 (tracer, TDD): `host_run` used to drop each output line that contained the run directory, so a write failure on `<run>/<slug>.json` vanished and `set -e` ended the script with no message (WR-02). On a non-zero status it now prints every line with the run directory replaced by `<run>` and then `ship.sh: a step failed (exit N); its full output is in <log>`. On success it still hides lines that only announce a temporary file. The full output still goes to `<work>/<slug>.log` with the real path, and the command's own exit status is still returned.
- The replacement is a `while IFS= read -r` loop with bash pattern substitution on the quoted variable: no sed, no eval, so `&`, `#` and spaces in `--work-dir` match literally (T-43-49). The pipeline to `tail` keeps `|| true`.
- Tests: `fake_node` helper, a `path_prefix` argument on `run_sh` and `ShipDir.sh`, and `HostStepOutputTest` with four tests (error shown with the marker and Blender never started; log pointer line plus real path in the log; succeeding step still hides the temporary-file line; `w & x #1` work directory).
- Task 2: `43-REVIEW-DISPOSITION.md` rewritten in the four-column form (ID, Severity, Disposition, Note). The plan's parse command yields exactly CR-01, WR-01, WR-02 fixed and WR-03, WR-04, IN-01, IN-02, IN-03 deferred, each deferral with a reason and a pick-up point. Front matter kept; `## Closed by` and `## Not a code finding` sections added.

## TDD record

- RED: with the new tests and the old `host_run`, three of the four tests failed (the terminal text was empty: the `ENOSPC` error line names the run directory, so the filter dropped it, and the log pointer line did not exist). The special-character test passed vacuously on the empty output until the marker assertion applied, and it failed on the missing `<run>/fx.json`.
- GREEN: all four pass after the `host_run` change.

## Verification

- `bash -n tools/blender/ship.sh`: exit 0.
- `HostStepOutputTest`, `SourceContractTest`, `UsageTest`: 18 tests OK.
- Whole `test_ship_sh.py` (real Node and splice steps, `host_run` on success paths): 48 tests OK in 161s.
- Ledger parse command of task 2: exit 0, eight ids printed; `grep -c deferred` is 5.
- Not run: the CI-like clone copy of plan 43-15 and the full `test_*.py` run with Blender 5.3 (about 20 minutes). The new tests need neither node_modules nor Blender, so the CI-like run is not changed by them.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

None. T-43-48 (failing step attributable from the terminal) and T-43-49 (literal run-directory matching) are mitigated and pinned by `HostStepOutputTest`; no package was added (T-43-SC accepted).

## Requirements

- BLND-05 (a failure carries a clear message, D-09) is advanced by this plan.
- BLND-01 stays pending until the GUI hand-edit human check is confirmed in the phase UAT.

## Self-Check: PASSED

- FOUND: tools/blender/ship.sh, tools/blender/tests/test_ship_sh.py, 43-REVIEW-DISPOSITION.md
- FOUND commits: 5c667739 (task 1), d2ddb498 (task 2)
