---
phase: 43-blender-authoring-pipeline
plan: 11
subsystem: tools/blender
tags: [blender, exit-status, spike, test-harness, autoexec, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: tools/blender/holo_lib.py and the SHIP_RESULT / SHIP_ERROR marker convention
provides:
  - "tools/blender/tests/blender_harness.py: BLENDER, requires_blender, to_native, blender_cmd, run_blender, run_raw, ship_result, ship_errors"
  - "tools/blender/tests/SPIKE_EXIT_CODES.md: observed Blender 5.3.0 exit status for 8 scenarios"
  - "tools/blender/holo_lib.py: REFUSAL_EXIT = 3"
affects: [43-07, 43-09, 43-12, 43-13]

actuals:
  tokens: 4000
  tasks: 2
  commits: 4

plan_head_before: de0e12ca8795257d452b3eb78d6586fee11f6709
plan_head_after: 6a65a1811e117237fa7a597f8274c928f3e68697

tech-stack:
  added: []
  patterns:
    - "One command builder owns the Blender flag order: --python-exit-code 1 before every --python, --disable-autoexec always"
    - "A recorded spike document is parsed by a pure test and compared with a gated test, so the record and the behaviour cannot drift"

key-files:
  created:
    - tools/blender/tests/blender_harness.py
    - tools/blender/tests/test_blender_exit_codes.py
    - tools/blender/tests/SPIKE_EXIT_CODES.md
  modified:
    - tools/blender/holo_lib.py

key-decisions:
  - "REFUSAL_EXIT stays 3: the spike observed sys.exit(3) under --python-exit-code 1 exits 3, also after opening a master .blend"
  - "A flag placed after --python is ignored (exit 0 on a traceback); --python-expr honours the flag"
  - "A text datablock with use_module (register) is the auto-run mechanism: it runs under --enable-autoexec and not through the harness"
  - "Script arguments and the saved .blend path are passed after -- as native paths, not through the environment, because WSL does not forward arbitrary env vars to blender.exe"

requirements-completed: [BLND-05]

duration: ~15min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "Blender exit statuses on a Python error, a refusal, a missing flag and a misplaced flag are observed on Blender 5.3.0 and recorded in a committed document"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_exit_codes.py (SpikeScenarioTest, SpikeDocumentTest)"
        status: pass
    human_judgment: false
  - id: D2
    description: "One function builds every Blender command with --python-exit-code 1 before --python and --disable-autoexec"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_exit_codes.py#CommandLineTest"
        status: pass
    human_judgment: false
  - id: D3
    description: "REFUSAL_EXIT is a single constant equal to the spike's observed status"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_exit_codes.py#SpikeDocumentTest.test_refusal_exit_matches_the_spike"
        status: pass
    human_judgment: false
  - id: D4
    description: "An embedded auto-run script does not run under the harness, with a control run that does run it"
    requirement: BLND-05
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_blender_exit_codes.py#AutoRunProofTest"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 11: Blender exit-status spike and test harness Summary

**An observed-and-recorded Blender 5.3.0 exit-status table (error 1, refusal 3, no flag 0, flag after --python ignored) plus one command builder that always puts --python-exit-code 1 before --python and adds --disable-autoexec.**

## Performance

- **Duration:** ~15 min (start time not captured at launch; estimated)
- **Completed:** 2026-12-24
- **Tasks:** 2 (1 tracer, 1 auto, both TDD)
- **Files:** 3 created, 1 modified
- **Commits:** 4 (2 RED, 2 GREEN, measured from the plan ledger)

## Accomplishments

- Spike run on Blender 5.3.0 (Windows build from WSL). Observed statuses: `raise-flag` 1, `raise-noflag` 0, `exit3-flag` 3, `flag-after-python` 0, `expr-raise-flag` 1, `exit3-after-open` 3 with the master bytes unchanged. Recorded in `SPIKE_EXIT_CODES.md`; the gated test compares every row with the live behaviour.
- `blender_harness.py` (stdlib only): `blender_cmd` is the only place the flag order lives; `run_blender`, `run_raw`, `ship_result`, `ship_errors`, `to_native` (wslpath for a `.exe`), `requires_blender` skip decorator.
- `REFUSAL_EXIT = 3` added to `holo_lib.py`; a pure test asserts it equals the document row, so a differing spike result is a one-line change.
- Auto-run proof: a registered text datablock in a `.blend` writes its marker under `--enable-autoexec` (control) and does not under the harness's `--disable-autoexec` (T-43-18).
- The pure document test runs without Blender, so CI fails if the record is deleted or loses a scenario.

## Task Commits

1. Task 1 RED: `fb6f2da` test(43-11): add failing exit-status spike scenarios
2. Task 1 GREEN (tracer): `2dacbee` feat(43-11): Blender harness and recorded exit-status spike
3. Task 2 RED: `3307302` test(43-11): add command-line and auto-run proof cases
4. Task 2 GREEN: `6a65a18` feat(43-11): record the auto-run proof in the exit-status spike

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (11 tests, none skipped) and passed before expansion.

## TDD Gate Compliance

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `ModuleNotFoundError: blender_harness` | The harness and document did not exist; the failure is the planned missing-module state |
| 2 | `KeyError: 'autoexec-enabled-control'` and a document-row failure | The harness already existed, so the command-line cases passed on arrival (they test the task 1 builder); the two failing cases are the auto-run proof and the new document rows, which fail on the planned assertions |

## Deviations from Plan

**1. [Interpretation] Task 2 command-line cases passed at RED**
- `blender_cmd` was built in task 1, so the pure command-line tests could not fail at task 2 RED. The auto-run test and the two new document rows did fail, and are the behavior-adding part of task 2.

**2. [Interpretation] Master path goes through `to_native`**
- The plan's interface lists `<master>` unconverted; for a Windows `blender.exe` a WSL path would not open, so `blender_cmd` converts it the same way as the script path.

Otherwise the plan was executed as written. `ruff` is not installed here, so lint was not run.

## Known Stubs

None.

## Threat Flags

None. Tests write only to `tempfile` directories; `subprocess.run` always receives an argument list with no shell.

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_blender_exit_codes.py" -v`: 17 tests, OK, none skipped.
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"`: 175 tests, OK.
- `git status --short tools/blender` lists no stray `.blend`, marker or output file.

## Self-Check: PASSED
