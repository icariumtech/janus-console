---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 19
subsystem: encounter-shafts-validation
tags: [django, shafts, shaft-size, validation, golden-vectors, loader-log, gap-closure, tdd]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "normalize_shaft_size, normalize_shaft_sizes, SHAFT_SIZE_MAX_CELLS, DEFAULT_SHAFT_SIZE, load_deckplan shafts key (36-14)"
provides:
  - "validate_shafts(decks, shafts=None): a new {w, h} size on every drawable shaft, with or without a block"
  - "Issue codes invalid-shaft-size and shaft-entry-without-stops (decks: []), ISSUE_ORDER at nine codes, two log templates"
  - "load_deckplan validates with the authored shafts block and logs the new warnings once per file version"
  - "core/tests/fixtures/shaft_size_vectors.json: 36 golden cases for the Python rule and the TypeScript mirror (36-17)"
  - "Repo test passes each deckplan's root shafts block to validate_shafts"
affects: [36-17, 36-18]
actuals:
  tokens: 25200
  tasks: 2
  commits: 3
plan_head_before: 15bd6fafa064a0bad02c1066fa7bdff6ae8db7af
plan_head_after: 1cb12e98a31d1f866d329f213e28e28ddfca926d
tech-stack:
  added: []
  patterns:
    - "One normaliser fills both the report size and the wire sizes, so the report and the payloads cannot disagree"
    - "Golden JSON with hand-written expectations is the single source for Python and TypeScript"
key-files:
  created:
    - core/tests/fixtures/shaft_size_vectors.json
  modified:
    - core/encounter_shafts.py
    - core/data_loader.py
    - core/tests/test_encounter_shafts.py
    - core/tests/test_deckplan_data.py
    - docs/schemas/schema-encounters.md
key-decisions:
  - "A shafts block that is None means no block and adds no issue; any other non-mapping (list, number, string, boolean, empty list, empty string) is one invalid-shaft-size with shaft None; an empty mapping adds nothing"
  - "The size and entry checks on a valid id are independent, so one id can get both invalid-shaft-size and shaft-entry-without-stops (in that order)"
  - "SHAFT_SIZE_MAX_CELLS and DEFAULT_SHAFT_SIZE moved above ISSUE_ORDER so the invalid-size log template names the cap from the constant instead of a literal 20"
  - "shaft_vectors.json and its TypeScript name-list pin are untouched; the size vectors live in their own file"
requirements-completed: [D-23, D-15]
coverage:
  - id: F1
    description: "A real deckplan.yaml with an unusable size or an entry with no stops is logged once per file version by the real loader, with percent-r values and no log injection; the shaft still loads and draws 1 by 1"
    requirement: "D-23"
    verification:
      - kind: integration
        ref: "core/tests/test_deckplan_data.py#LoaderShaftSizeWarningTests (Y4)"
        status: pass
    human_judgment: false
  - id: F2
    description: "validate_shafts gives every drawable shaft a size under one rule with or without a block, and the two new codes sort canonically with decks []"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftSizeReportTests (Y7) and ShaftVectorTests.test_no_block_gives_the_same_issues_and_only_the_default_size (Y2)"
        status: pass
    human_judgment: false
  - id: F3
    description: "The golden size vectors pin the shared rule for both languages; hostile Python-only inputs and the normaliser tables never raise"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftSizeVectorTests (Y1), ShaftSizePythonEdgeTests (Y3), ShaftSizeUnitTests (Y6)"
        status: pass
    human_judgment: false
  - id: F4
    description: "The repo test fails on a bad size or an entry with no stops in any repo deckplan"
    requirement: "D-15"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_data.py#DeckplanDataIntegrityTests.test_shafts_valid_across_repo_deckplans (Y5)"
        status: pass
    human_judgment: false
  - id: F5
    description: "The schema doc names the nine issue codes, the reporting sentence and pitfall P7, in the same commit as the code"
    requirement: "D-23"
    verification: []
    human_judgment: true
    rationale: "Canonical schema prose; verified by grep gates and the co-location gate, no test asserts the text"
duration: 4min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 19: Shaft size validation Summary

**`validate_shafts(decks, shafts=None)` now gives every drawable shaft a `size` and reports `invalid-shaft-size` and `shaft-entry-without-stops` for the authored `shafts:` block (loader log and repo test), pinned by 36 golden vectors the TypeScript mirror must also satisfy.**

## Performance

- **Duration:** about 4 min (wall clock 2026-11-29T23:25:57Z to 23:29Z)
- **Tasks:** 2
- **Files modified:** 6 (1 created)

## Accomplishments

- `core/encounter_shafts.py`: `ISSUE_ORDER` is nine codes (the two new ones last), two `ISSUE_LOG_MESSAGES` templates (percent-r for every authored value; the size template names the 20-cell cap from the constant and says the shaft is drawn 1 by 1, the no-stops one says the entry is ignored), `_block_issues` and `validate_shafts(decks, shafts=None)`. Every drawable shaft carries `size`, a new dict: the usable entry, else a copy of `DEFAULT_SHAFT_SIZE`, whether or not a block was passed. With `shafts=None` no issue is added.
- `core/data_loader.py`: the wrapped validation call is `validate_shafts(decks_sorted, data.get('shafts'))`; nothing else changed, so a malformed block still never stops loading.
- `docs/schemas/schema-encounters.md` (same commit as the source): nine-code Reporting bullet, the sentence that an unusable size or an entry with no stops is reported in the Django log, the editor warning strip and the repo test, and pitfall P7.
- `core/tests/fixtures/shaft_size_vectors.json`: 36 cases (28 required names plus eight extras: `no-block-defaults-1x1`, `entry-is-null`, `block-is-a-number`, `block-is-a-string`, `block-is-a-boolean`, `block-is-an-empty-list`, `block-is-an-empty-string`, `empty-mapping-block-no-issues`), `max_cells` 20, `1e400` as the unusable huge literal. Expectations were written by hand in a generator script, not computed from the code.
- Repo test now passes each repo deckplan's root `shafts` block.

## Final vector case list

size-3x2-ok, no-block-defaults-1x1, no-entry-defaults-1x1, fractional-size-ok, max-cells-inclusive, over-cap-w, over-cap-h, huge-size-literal, zero-w, negative-h, boolean-w, string-h, null-w, missing-h, missing-size-key, size-not-a-mapping, entry-not-a-mapping, entry-is-null, block-not-a-mapping, block-is-a-number, block-is-a-string, block-is-a-boolean, block-is-an-empty-list, block-is-an-empty-string, empty-id-key, entry-without-stops, entry-matches-only-an-ignored-icon, invalid-size-and-no-stops, invalid-size-shaft-still-drawn-1x1, entry-for-single-stop-shaft, ids-are-case-sensitive, extra-keys-ignored, two-shafts-independent-sizes, null-and-empty-block-no-issues, empty-mapping-block-no-issues, prototype-like-ids-are-ordinary.

Notes for 36-17 (the TypeScript mirror): `sizes` lists every drawable shaft, 1 by 1 default included (a single-stop shaft is not drawable, so its `sizes` is `{}`); `huge-size-literal` holds the literal `1e400` (Python reads `inf`, `JSON.parse` reads `Infinity`, both unusable); `prototype-like-ids-are-ordinary` uses the ids `__proto__`, `constructor`, `toString` and expects issues sorted by plain code-point order (`constructor` before `toString`); `entry-matches-only-an-ignored-icon` carries the `icon: "airlock"` key on its `icon-not-ladder-or-elevator` issue, as `shaft_vectors.json` does.

## Task Commits

1. **Task 1 RED** - `2c99b52` test(36-19): Y2, Y7, Y4, nine-code order test
2. **Task 1 GREEN** - `9cff905` feat(36-19): `validate_shafts` size and new codes, loader block, schema doc (co-location gate printed 2)
3. **Task 2** - `1cb12e9` test(36-19): golden vectors, Y1, Y3, Y5, Y6

Base marker (`gsd-36-19-base`, Step 0): `15bd6fafa064a0bad02c1066fa7bdff6ae8db7af` (deleted after this SUMMARY was written). `shaft_vectors.json` diff against it: 0 files.

## TDD Gate Compliance

- **Task 1 (tracer):** RED `2c99b52` failed on the planned assertions: 54 `TypeError: validate_shafts() takes 1 positional argument but 2 were given` (Y2 over every vector case, Y7), the nine-code order assertion, and 8 `no logs of level WARNING or higher` failures (Y4: the loader did not pass the block and the codes and templates did not exist). Total 9 failures, 54 errors, none of them import, syntax or fixture faults. Semantic assessment: the target tests executed and failed because the parameter, codes and templates are missing, which is the planned behaviour. `test_a_usable_size_does_not_warn` was green on arrival by design (a negative guard). GREEN `9cff905`: the four-module verify (219 tests) exits 0. Tracer gate: automated-only verify re-run passes, "Tracer verified end-to-end - expanding".
- **Task 2:** pin tests, as the plan anticipated. **Green on arrival: Y1, Y3, Y5 and Y6, all of them.** The fixture was written by hand, so no fixture fix and no code fix was needed. Verified with `manage.py test core.tests.test_encounter_shafts core.tests.test_deckplan_data` (106 tests OK) and the full `manage.py test core` (408 tests OK, 3 skipped, as before).
- No REFACTOR commit was needed. The tdd-red-evidence classifier was not run (same as 36-14): the unittest text was inspected by hand against the planned assertions.

## Verification

- `manage.py test core.tests.test_encounter_shafts core.tests.test_deckplan_data core.tests.test_payload_builder core.tests.test_deckplan_passthrough`: 219 tests OK. Full `manage.py test core`: 408 OK (skipped=3).
- `grep -c invalid-shaft-size core/encounter_shafts.py` 4, `shaft-entry-without-stops` 4, `validate_shafts(decks_sorted, ` in data_loader 1; schema doc 1, 1 and 1 (`P7 - a size is read only when it is usable`).
- Co-location gate after the GREEN commit: 2. `shaft_vectors.json` unchanged against the base: 0. Python vector check: `ok 36`. `grep -c "Test Y[1356]"`: 17 in test_encounter_shafts.py, 1 in test_deckplan_data.py.
- Schema example spot check: the `cargo_lift` example extracted with `yaml.safe_load` and run through `validate_shafts(decks, shafts)` gave issues `[]` and `{'cargo_lift': {'w': 3, 'h': 2}}`.

## Decisions Made

See `key-decisions`. The block rule (None is no block; any other non-mapping is one issue with shaft None; an empty mapping is silent) follows the plan's second truth exactly.

## Deviations from Plan

None - plan executed exactly as written.

Small additions inside the plan's scope: the module docstring says nine issue codes and mentions the `size` and block reporting; the cap constants moved up in the module (see decisions); eight extra vector cases beyond the 28 required names; extra tests for the block-less report parity and for every drawable shaft being listed in `sizes`.

**Total deviations:** 0. **Impact:** none.

## Issues Encountered

None. `data/test_stub.md` is an untracked file that is not part of this plan and was never staged.

## Known Stubs

None.

## Threat Flags

None. No new endpoint, auth path or file access; T-36-33 (log injection) is covered by the percent-r templates and test Y4, T-36-42 (hostile block) by Y3, Y4, Y6 and the vectors.

## Next Phase Readiness

36-17 can mirror the rule in TypeScript against `core/tests/fixtures/shaft_size_vectors.json` and extend its own harness; 36-18 owns the janus-skills text. `shaft_vectors.json` and its TypeScript name-list pin are untouched.

## Self-Check: PASSED

- Files: `core/tests/fixtures/shaft_size_vectors.json`, `core/encounter_shafts.py`, `core/data_loader.py`, the two test modules and `docs/schemas/schema-encounters.md` exist and are committed.
- Commits `2c99b52`, `9cff905`, `1cb12e9` are ancestors of HEAD; `commits: 3` measured from the ledger.
