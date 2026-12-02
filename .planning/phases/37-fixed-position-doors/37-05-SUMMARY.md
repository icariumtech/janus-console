---
phase: 37-fixed-position-doors
plan: 05
subsystem: backend-management-command
tags: [django, management-command, door-conversion, door-state-migration, idempotent, dry-run]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "plan 37-04 core/door_convert.py (convert_text, ConversionResult.id_map) and plan 37-01 core/door_contract.py (DOOR_STATUSES, DoorStructureError)"
provides:
  - "manage.py convert_doors: --dry-run, --check, --stage pin|convert|all, --file; converts every deckplan.yaml under settings.DATA_DIR"
  - "core/door_state_migrate.py: MigrationResult, merge_id_maps, migrate_door_status (pure)"
  - "ActiveView encounter_door_status keys renamed from old derived ids to pinned ids, BROKEN to DAMAGED, in the same run"
affects: [37-06, 37-11]

actuals:
  tokens: 9000
  tasks: 3
  commits: 6
plan_head_before: cd521bf256802252609db0a59aca98953bf821e7
plan_head_after: 647ac0ac1f4a89a10c19f50f398af7b3d5639024
commits: 6

tech-stack:
  added: []
  patterns:
    - "Plan then write: every file converted and verified in memory, any error aborts before a write"
    - "State first, files second, atomic per-file replace: an interrupted run is finished by re-running"
    - "Pure migration module (no I/O) applied through active_view_store.update_state_fn as one critical section"

key-files:
  created:
    - core/management/commands/convert_doors.py
    - core/door_state_migrate.py
    - core/tests/test_convert_doors_command.py
  modified: []

key-decisions:
  - "State migration runs for stages pin and all (ids only exist after a pin); stage convert never touches state"
  - "--check counts a pending door state change as well as pending file changes, so it passes only when both are done"
  - "The command calls gm_data_files.safe_write_yaml through the module attribute so tests and plan 37-07's door refusal both take effect"
  - "A key that is itself a pinned id is never treated as an old key; when old and new keys both exist the new key's value wins"

requirements-completed: [DOOR-01]

coverage:
  - id: D1
    description: "convert_doors converts every deckplan.yaml under DATA_DIR with --dry-run (writes nothing), --check (non-zero when pending), --stage and --file, and is idempotent"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_convert_doors_command.py#DryRunAndRealRunTests, CheckModeTests, StageAndFileOptionTests, CheckExitAndSummaryTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "Door status keys migrate from old derived ids to pinned ids, BROKEN becomes DAMAGED, explicit keys untouched, ambiguous keys reported and left alone, dry-run leaves the state file byte-identical"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_convert_doors_command.py#MigrateDoorStatusTests, MergeIdMapsTests, StateMigrationCommandTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "Failure ordering: any error in any file aborts before a file or state key is written; state migrates before files; an interrupted run is finished by re-running; paths outside the data directory are skipped"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_convert_doors_command.py#FailureOrderingTests, PathSafetyTests, ErrorHandlingTests, StateMigrationCommandTests.test_state_is_migrated_before_files_are_written_and_a_rerun_finishes_the_job"
        status: pass
    human_judgment: false
  - id: D4
    description: "The command never reads or contacts the live icarium data: it touches only settings.DATA_DIR and the local state file, imports no network or process library, and nothing runs it on container start"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_convert_doors_command.py#NoLiveDataTests"
        status: pass
    human_judgment: false
---

# Phase 37 Plan 05: convert_doors management command Summary

**`manage.py convert_doors` wraps the conversion engine over every deckplan under DATA_DIR with dry-run, check, stage and file options, and migrates ActiveView door-status keys to the pinned ids in the same run, planning everything in memory first and writing state before files so a re-run finishes any interruption.**

## Accomplishments

- `core/management/commands/convert_doors.py`: gathers `**/deckplan.yaml` under the resolved data directory (or `--file` selections), skips any path that resolves outside it with a printed notice, converts each file in memory with `convert_text`, and aborts with one `CommandError` listing every error before anything is written. Per-file lines show pinned, converted and status-rewrite counts plus every `old_key -> new_id` pin; a `TOTAL:` line and a final `RESULT: changed|unchanged` line close the run. `--check` implies dry-run and exits non-zero while a file or the door state still has pending changes. Real writes go through `gm_data_files.safe_write_yaml` (atomic temp-file replace).
- `core/door_state_migrate.py` (pure): `merge_id_maps` combines per-file id maps into old key to set of new ids; `migrate_door_status` renames keys with exactly one candidate, drops the old key when the new one already exists (new value wins), leaves explicit ids alone, reports ambiguous keys and unknown values, and rewrites BROKEN to DAMAGED. Running it twice is a no-op.
- The command applies the migration through `active_view_store.update_state_fn` (one critical section) only when something changes, before any file is written; dry-run previews the same renames from `get_state()` and leaves the state file byte-identical. A restart reminder is printed after a real run.
- Writer failures (OSError, ValueError, YAML error, `DoorStructureError`) and unreadable or non-UTF-8 files become command errors that name the file and, for writes, tell the operator to run the command again.
- 39 command tests plus the unchanged door-convert and active-view-store suites pass; the whole `core` suite (616 tests) passes.

## Task Commits

1. Task 1 (tracer) RED `1a8df17`, GREEN `886eb0f`: command on a temp data directory, dry-run, real run, idempotent second run, check, stage, file, symlink and path escape, source scan
2. Task 2 RED `eb0b989`, GREEN `630ab1e`: door status key migration module and its command integration, ambiguity, BROKEN rewrite, state-before-files ordering and recovery
3. Task 3 RED `45925e6`, GREEN `647ac0a`: read-error and writer-refusal handling, RESULT line, check exit codes, interrupted-run rerun

Tracer verified end-to-end before expansion (auto mode path): the 16 task-1 tests passed against the real command on a temp data dir, then the full set stayed green through tasks 2 and 3.

## TDD Gate Compliance

Each task has a `test(37-05)` commit before its `feat(37-05)` commit. RED evidence is the unittest text output (`FAIL:`/`ERROR:` headers for the new target tests: `Unknown command: 'convert_doors'`, missing `core.door_state_migrate`, unwrapped OSError and UnicodeDecodeError), all on assertions or unknown-command errors for the planned behavior, not load failures; the new tests import lazily so a missing module fails only its own tests. A few tests in each RED commit already passed because earlier code covered them (for example the two-file engine-error abort); they are regression guards. `gsd_run check tdd-red-evidence` was not run (no resolver in this shell); the semantic assessment was done by reading the failing output.

## Deviations from Plan

**1. [Rule 3 - Blocking/design] `--file` naming a missing path is a hard error, an out-of-tree path is a skip**
- **Found during:** Task 1
- **Issue:** the plan says out-of-tree paths are skipped with a message but is silent on a typo in `--file`.
- **Fix:** a `--file` that does not exist raises `CommandError` (an operator typo must be loud); one that resolves outside the data directory is skipped with the same notice as a symlink escape.
- **Files modified:** core/management/commands/convert_doors.py
- **Commit:** `886eb0f`

**2. [Rule 2 - Missing critical] `--check` also counts a pending door state change**
- **Found during:** Task 2
- **Issue:** "anything would change" includes the state migration; a file-only check could pass while state keys still await migration.
- **Fix:** check fails while either a file or the state is pending (BROKEN values or old keys).
- **Commit:** `630ab1e`, `647ac0a`

**3. Test wiring note.** The writer is patched at `core.views.gm_data_files.safe_write_yaml` as the plan asks, so the command references it as `gm_data_files.safe_write_yaml` (module attribute) instead of importing the name.

**Total deviations:** 2 auto-fixed (1 design gap, 1 completeness), 1 wiring note. **Impact:** none on the plan's behavior or acceptance criteria.

Schema Sync: judged and recorded in the plan; no `docs/schemas` change (a management command and a state-key migration; the door shape changes only when the command is run in plan 37-06, whose data commits update the docs).

## Issues Encountered

- demeter's legacy fixture has no `along` doors (positions already authored), so a run over it only pins ids; the interrupted-run test asserts on ids rather than `along` for it.
- `ruff` is not installed in the shared `.venv`, so lint was not run.

## Known Stubs

None.

## Threat Flags

None. The command adds no network or auth surface. T-37-11 (path escape) is mitigated by `resolve()` plus `is_relative_to` on every path and tested with an outside symlink and an escaping `--file`; T-37-12 by plan-then-write, state-first ordering, atomic replace, idempotent re-run, `--dry-run` and `--check`; T-37-13 by the printed restart reminder (runbook in plan 37-11); T-37-14 by printing every old key to new id pair; T-37-SC by no install. Residual backstop: two simultaneous runs on one data directory are not locked; the plan 37-11 runbook says to run one at a time.

## Next Phase Readiness

Plan 37-06 can run `manage.py convert_doors` on the repo data (use `--dry-run` first) and commit the result. Plan 37-11's runbook must cover: stop the app, `docker compose run --rm --no-deps app python manage.py convert_doors`, keep the printed mapping, restart, and run one conversion at a time.

## Self-Check: PASSED

- FOUND: core/management/commands/convert_doors.py, core/door_state_migrate.py, core/tests/test_convert_doors_command.py
- FOUND commits: 1a8df17, 886eb0f, eb0b989, 630ab1e, 45925e6, 647ac0a
- Plan verification `core.tests.test_convert_doors_command core.tests.test_door_convert core.tests.test_active_view_store`: 126 tests OK; full `core` suite 616 tests OK (2 skipped)
