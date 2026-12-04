---
phase: 38-scene-contract-and-3d-generation
plan: 15
subsystem: api
tags: [django, json, deck-rotation, gap-closure, schema-sync, tdd]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 02 deck_rotation.py rule and rotation_structure_fault flag, plan 05 TypeScript mirror and shared vectors
provides:
  - wire_rotation(value) and with_wire_rotation(deck) in core/deck_rotation.py (JSON-safe wire form of a deck rotation)
  - non-finite deck rotation sent as "NaN", "Infinity" or "-Infinity" at all five raw rotation sites
  - vector cases invalid-wire-nan, invalid-wire-infinity, invalid-wire-negative-infinity shared with the TypeScript mirror
  - Wire form paragraph in the schema-encounters.md Deck rotation rule, pinned by SchemaDocRotationTests
affects: [38-16, 38-VERIFICATION gap 2 re-check]

actuals:
  tokens: 7300
  tasks: 3
  commits: 5

plan_head_before: eae4dc9fc064e43f63ed6299ae824588a56679a5
plan_head_after: b539103776fc16d46919ca6ba3a6b2f78a113aea

tech-stack:
  added: []
  patterns:
    - "Wire form: a value JSON cannot carry travels as a string the validity rule rejects, so the fault survives the trip instead of dropping the SSE event"
    - "Copy-on-change helper: returns the same object when nothing is non-finite, a copy otherwise, so shared loader dicts are never mutated"

key-files:
  created: []
  modified:
    - core/deck_rotation.py
    - core/payload_builder.py
    - core/encounter_utils.py
    - core/views/encounter.py
    - core/tests/test_deck_rotation.py
    - core/tests/fixtures/deck_rotation_vectors.json
    - src/components/domain/ship3d/scene/__tests__/deckRotation.test.ts
    - docs/schemas/schema-encounters.md
    - codemaps/backend.md

key-decisions:
  - "A non-finite rotation is sent as the JavaScript spelling string, never null or 0 (both read as a valid rotation 0 and would hide the fault on the GM listing)"
  - "Only the wire sites change: data_loader.py, sse_broadcaster.py and serializers are untouched; build_deck_hulls keeps its finite-number coercion"

requirements-completed: [GEN-02]

duration: 3 min
completed: 2026-12-03
---

# Phase 38 Plan 15: Non-finite deck rotation on the wire Summary

**A deck rotation of `.nan`, `.inf` or `-.inf` now reaches every payload and listing as the string `"NaN"`, `"Infinity"` or `"-Infinity"` (via `wire_rotation` / `with_wire_rotation`), so a strict `JSON.parse` no longer drops the event and every display shows the invalid-rotation fault screen (Gap 2, WR-02).**

## Accomplishments

- `core/deck_rotation.py`: `wire_rotation` (same object when clean, copy with each non-finite float spelled as a string otherwise, depth-bounded so a self-referencing list never raises) and `with_wire_rotation` (same deck object unless its `rotation` holds a non-finite value; never mutates a shared dict).
- Applied at all five raw sites: `_add_encounter_location` `current_deck`, `build_adjacent_decks` ghost rotation, `_load_ship_deck` `current_deck` and every `ship_deck_all_decks` entry, the GM all-decks listing, and the GM map-data `current_deck`.
- The loader still stamps `rotation_structure_fault` on every deck and never repairs the authored value; `core/data_loader.py` is unchanged.
- Three `invalid-wire-*` vector cases shared with the TypeScript mirror; `deckRotation.test.ts` also reads the three wire strings as invalid and writes `a: rotation NaN` verbatim.
- `docs/schemas/schema-encounters.md` has a Wire form paragraph (Schema Sync), pinned by a phrase in `schema_doc_rotation_problems` and a mutation test; `codemaps/backend.md` lists the helpers.

## TDD

- **RED 1** (`8a0dc7f`): `WireRotationHelperTests` and the encounter-payload tracer test. First run failed on the missing import (not valid RED: load failure), so identity stubs for the two helpers were committed with the tests, and the rerun failed on the planned assertions (`nan != 'NaN'`, and `ValueError: bare NaN / Infinity / -Infinity token in JSON body` from the strict parse of the payload). 16 failures/errors, 0 setup faults. Semantic assessment: the target tests executed and failed on the planned behaviour. `gsd check tdd-red-evidence` was not run (unittest report kept under `.gsd/tdd-evidence/38-15/`, git-ignored).
- **GREEN 1** (`e8e20b6`): helpers plus `payload_builder` encounter `current_deck`; `core.tests.test_deck_rotation` (56 tests) and the vitest mirror pass.
- **RED 2** (`8a4e2cf`): ghost, ship-deck, all-decks listing and map-data strict-parse tests; 12 errors, all `ValueError: bare ... token`; the clean-deckplan test passed (unchanged-value guard).
- **GREEN 2** (`7871629`): the remaining four sites; the six neighbouring Django modules pass (281 tests).
- Task 3 (`b539103`) is a non-TDD `auto` task (doc, pin, codemap, TS case).

## Verification

- `manage.py test core`: 779 tests OK (2 skipped, pre-existing).
- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter`: 48 files, 1323 tests pass; `pnpm run typecheck` clean.
- Guard mutation: replacing `wire_rotation` in the schema doc made `SchemaDocRotationTests` fail (`test_real_doc_has_no_problems`); the doc was restored.
- Lint: `LINT NOT RUN: ruff is not installed` (no ruff on PATH or in `.venv`; nothing installed per T-38-SC). Lint is not run, not passed. `py_compile` over the five touched Python files exits 0.
- Human check from Task 3 (build, hard refresh, `rotation: .nan` on both displays) was not performed here.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Identity stubs committed with the RED tests**
- **Found during:** Task 1 RED
- **Issue:** the tests import `wire_rotation` / `with_wire_rotation`, so the first run failed at import (INVALID_RED), not on the planned assertions.
- **Fix:** added identity stubs in `core/deck_rotation.py` in the RED commit so the target tests fail on assertions; replaced by the real implementation in GREEN 1.
- **Files modified:** core/deck_rotation.py
- **Commit:** 8a0dc7f

Otherwise the plan was executed as written.

## Known Stubs

None (the identity stubs from RED 1 were replaced in `e8e20b6`).

## Threat Flags

None.

## Self-Check: PASSED

- Files: core/deck_rotation.py, core/tests/fixtures/deck_rotation_vectors.json, core/tests/test_deck_rotation.py, docs/schemas/schema-encounters.md present.
- Commits 8a0dc7f, e8e20b6, 8a4e2cf, 7871629, b539103 are ancestors of HEAD.
