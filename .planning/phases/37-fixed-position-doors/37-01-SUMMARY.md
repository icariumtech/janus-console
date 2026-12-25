---
phase: 37-fixed-position-doors
plan: 01
subsystem: api
tags: [django, python, deckplan, doors, validation, schema-sync]
status: complete

requires:
  - phase: 36-ladder-elevator-shafts
    provides: "log_shaft_issues once-per-file-version log pattern and shared golden-vector pattern"
provides:
  - "core/door_contract.py: DOOR_STATUSES, ISSUE_CODES, DoorIssue, door_label, structural_errors, check_deckplan_data, DoorStructureError, log_door_issues, reset_door_warnings"
  - "core/tests/fixtures/door_structure_vectors.json: 33 golden structural-error vectors for the Python and TypeScript validators"
  - "load_deckplan logs each structural door fault once per file version and sets door_structure_fault true on every deck dict of a faulty deckplan"
  - "One five-word status list bound in encounter_state and mapedit, pinned to the MCP docs, schema doc and Blender exporter by parity tests"
affects: [37-02, 37-06, 37-07, 37-08, 37-09, 37-11]

actuals:
  tokens: 11000
  tasks: 2
  commits: 4
plan_head_before: 1a6ee2cd746d2f60773b912770c5551f32fd1fbe
plan_head_after: 6993e61fdf267cbc4de3241d637d984acd94d81d
commits: 4

tech-stack:
  added: []
  patterns:
    - "Single frozenset source line parsed by parity tests (anchored-span status-word extraction, set comparison)"
    - "Marker-on-every-deck: one structural fault anywhere sets a bare boolean on all deck dicts of the deckplan"

key-files:
  created:
    - core/door_contract.py
    - core/tests/test_door_contract.py
    - core/tests/fixtures/door_structure_vectors.json
  modified:
    - core/data_loader.py
    - core/encounter_state.py
    - core/views/gm_data_mapedit.py
    - mcp_server.py
    - docs/schemas/schema-encounters.md

key-decisions:
  - "door_structure_fault is set before the log call in load_deckplan, so a failure to stat or log can never leave a faulty deckplan unmarked"
  - "Position validity is numeric non-bool x, y, angle only; finiteness (NaN, inf) is not checked, to stay identical to the plan and the TypeScript mirror contract"
  - "log_door_issues sanitises CR and LF in the whole message (which carries the label) as well as the source, and passes both as logging arguments"

patterns-established:
  - "Door faults are reported by label: id, else rooms in brackets, else '#<index> on deck <deck id>'"
  - "The server refuses or reports faulty doors by name and never repairs or aliases them (no along-to-position, no retired status mapping)"

requirements-completed: [DOOR-02, DOOR-04]

coverage:
  - id: D1
    description: "structural_errors reports along, missing-position, missing-id, duplicate-id (across all decks) and unknown-status, naming each door"
    requirement: "DOOR-02"
    verification:
      - kind: unit
        ref: "core/tests/test_door_contract.py#DoorContractTests and DoorStructureVectorTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "Loading a deckplan with structural door faults logs each once per file version, still loads, and marks every deck dict with door_structure_fault true"
    requirement: "DOOR-02"
    verification:
      - kind: unit
        ref: "core/tests/test_door_contract.py#LoaderDoorReportTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "One five-value status list bound in encounter_state and mapedit, pinned to export_ship, the MCP docstring and the schema doc; the sixth status is gone from Python-side code and docs"
    requirement: "DOOR-04"
    verification:
      - kind: unit
        ref: "core/tests/test_door_contract.py#DoorStatusParityTests"
        status: pass
    human_judgment: false
---

# Phase 37 Plan 01: Door Contract Summary

**core/door_contract.py as the single Python source for the five-word door-status frozenset and the five structural door rules, with 33 shared golden vectors, a once-per-file-version load report that marks every deck of a faulty deckplan, and BROKEN removed from mapedit, MCP docs and the schema doc.**

## Performance

- **Duration:** about 25 min
- **Completed:** 2026-12-02
- **Tasks:** 2 (1 tracer, 1 auto, both tdd)
- **Files:** 3 created, 5 modified

## Accomplishments

- `structural_errors` reports along, missing-position, missing-id, duplicate-id (id compared by exact code point across all decks) and unknown-status (exact, case-sensitive, null rejected, absent accepted). It never raises on malformed or empty input and never mutates it.
- `load_deckplan` computes the issues once, logs each as a WARNING naming the door once per file version (CR and LF stripped, values as logging arguments, T-37-01), still loads the file, and sets `door_structure_fault = True` on every deck dict of a faulty deckplan (a bare boolean naming nothing, T-37-32). A valid deckplan keeps its deck dicts untouched.
- `encounter_state.VALID_DOOR_STATUSES` and `gm_data_mapedit._DOOR_STATUS_ENUM` are the contract frozenset itself. BROKEN is gone from mapedit, the `edit_map_element` MCP docstring and the schema doc, and the legacy alias note is deleted.
- Parity tests compare the complete five-word set (OPEN included) on the export_ship literal, the MCP status group, the schema status row and the enum line, with helper mutation tests proving a sixth word or a dropped OPEN is seen.
- `docs/schemas/schema-encounters.md` gains the Structural rules subsection in the loader commit (Schema Sync).

## Task Commits

1. Task 1 RED: `2313b18` test(37-01): failing door contract, vector and loader report tests
2. Task 1 GREEN (tracer): `d18958a` feat(37-01): door contract module and load-time door report
3. Task 2 RED: `98052cb` test(37-01): failing door status parity tests
4. Task 2 GREEN: `6993e61` feat(37-01): one door status list across encounter_state, mapedit and docs

Tracer verified end-to-end (full `core` suite, 466 tests OK) before expanding to task 2. Final `core` suite: 478 tests OK (2 skipped, pre-existing).

## TDD Gate Compliance

Plan type is `execute` with `tdd="true"` tasks; both tasks have a `test(37-01)` commit followed by a `feat(37-01)` commit.

- Task 1 RED: `core/door_contract.py` was committed as a skeleton with correct constants and no-op rules, so the tests fail on their assertions (63 failures, 2 errors that are IndexError on the empty result) rather than on an import error. Semantic assessment: every target test failed because the planned behaviour was absent.
- Task 2 RED: 9 parity tests failed on set-equality, identity and absence assertions (mapedit enum and MCP and schema texts held the sixth word; encounter_state held its own literal). The `gsd_run check tdd-red-evidence` classifier was not run (plan is not `type: tdd`).

## Files Created/Modified

- `core/door_contract.py` - the contract module (stdlib only).
- `core/tests/test_door_contract.py` - DoorContractTests, DoorLogTests, DoorStructureVectorTests, LoaderDoorReportTests, DoorStatusParityTests.
- `core/tests/fixtures/door_structure_vectors.json` - 33 vectors (consumed again by plan 37-08).
- `core/data_loader.py` - guarded door report and deck marker in `load_deckplan`.
- `core/encounter_state.py`, `core/views/gm_data_mapedit.py` - bound to `DOOR_STATUSES`.
- `mcp_server.py` - doors status docstring lists five words.
- `docs/schemas/schema-encounters.md` - Structural rules subsection; sixth status and alias note removed.

## Decisions Made

- The marker is set before logging in `load_deckplan` so a stat or log failure cannot leave a faulty deckplan unmarked.
- Position validity checks numeric non-bool values only (no finiteness check), matching the plan text and the TypeScript mirror contract.
- Sanitisation covers the full log message because it embeds the authored label, not just the label field.

## Deviations from Plan

None - plan executed exactly as written. Two small additions inside the plan's scope: a `.venv` symlink to the sibling checkout (plan Step 1, gitignored, not committed) and extra vectors beyond the required 22 (33 total).

## Issues Encountered

- `ruff` is not installed in the sibling virtualenv, so lint was not run on the changed files.
- The existing `DeckplanPreviewPane` TypeScript test and `src/components/domain/hologram/hologramStyle.ts` still mention the retired status word (`DOOR_ALERT_STATUSES`); that is TypeScript-side and belongs to later plans (37-08, 37-12, 37-13 reference hologramStyle).

## Known Stubs

None.

## Threat Flags

None. The new `door_structure_fault` marker is the planned T-37-32 surface (bare boolean, no names).

## Next Phase Readiness

Ready for 37-02. `core/door_contract.py` and the vectors file are in place for the save-path refusal (37-07) and the TypeScript mirror (37-08). Shipped data still holds `along` doors, so loading real deckplans logs warnings until 37-06 converts them.

## Self-Check: PASSED

- Files found: core/door_contract.py, core/tests/test_door_contract.py, core/tests/fixtures/door_structure_vectors.json
- Commits found: 2313b18, d18958a, 98052cb, 6993e61
