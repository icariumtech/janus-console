---
phase: quick-261204-cq4
plan: 01
subsystem: wire-json
tags: [json, sse, non-finite, deckplan, tdd]
requires: [38-15]
provides:
  - core/wire_json.py (wire_non_finite, has_non_finite, dumps_wire)
  - WireJsonResponse (core/views/helpers.py)
  - wireNonFiniteLines gate on the 2D map
affects: [core/deck_rotation.py, core/sse_broadcaster.py, core/payload_builder.py, core/encounter_utils.py, core/views/*]
tech-stack:
  added: []
  patterns: [iterative cycle-safe copy-on-change traversal, strict-first dump with sanitising retry]
key-files:
  created:
    - core/wire_json.py
    - core/tests/test_wire_json.py
    - src/components/domain/encounter/wireNonFinite.ts
    - src/components/domain/encounter/__tests__/wireNonFinite.test.ts
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.wireNonFinite.test.tsx
  modified:
    - core/deck_rotation.py
    - core/sse_broadcaster.py
    - core/payload_builder.py
    - core/encounter_utils.py
    - core/views/encounter.py
    - core/views/active_view.py
    - core/views/gm_data_files.py
    - core/views/helpers.py
    - core/tests/test_deck_rotation.py
    - docs/schemas/schema-encounters.md
    - codemaps/backend.md
    - src/components/domain/encounter/deckplanFault.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
decisions:
  - "Every non-finite number in a deck payload or GM listing travels as 'NaN', 'Infinity' or '-Infinity' (same spelling as 38-15), never null or 0"
  - "Backstops at the SSE boundary (dumps_wire) and GM JSON responses (WireJsonResponse) so a future field cannot drop an event"
  - "2D map refuses (fault screen) a held deck with a wire-spelled non-finite in unit_size, level or room geometry"
status: complete
commits: 7
plan_head_before: 1b26940080a913dba1e53245678a63010f4b96d3
plan_head_after: b7e08138724de6f94cf4ea8826f58756052f272a
actuals:
  tokens: 60000
  tasks: 3
  commits: 7
completed: 2026-12-04
---

# Quick 261204-cq4: Widen the non-finite wire form

One-liner: every non-finite deck number (not only `rotation`) now reaches a browser as the string 'NaN', 'Infinity' or '-Infinity' through a no-depth-cap, cycle-safe helper with SSE and JSON-response backstops, and the 2D map refuses such a deck instead of throwing.

## Commits

| Commit | Type | What |
|--------|------|------|
| 10c7eba | test | RED: helper, dumps_wire, SSE boundary, unit_size tracer (identity stubs) |
| c1b778f | fix | GREEN task 1: `core/wire_json.py`, rotation delegates, announcer `dumps_wire`, encounter `current_deck` (IN-02 fix commit) |
| b313fa5 | test | RED: every deck site, GM listings, WireJsonResponse, active-view GET and stream, `?field=` read |
| 970d5ea | fix | GREEN task 2: all sites wired, `WireJsonResponse`, schema doc and codemap |
| f8e64a8 | test | RED: `wireNonFiniteLines` and the 2D wrapper refusal |
| f501593 | fix | GREEN task 3: client gate, fault composition, schema doc sentence |
| b7e0813 | docs | 38-REVIEW-DISPOSITION.md: IN-02 fixed, open 2 |

## What was built

- `core/wire_json.py` (stdlib only): `has_non_finite`, `wire_non_finite` (iterative, visited set and memo, so cycles terminate; copy on change, same object when clean; never mutates), `dumps_wire` (strict-first, sanitising retry, byte-identical for clean payloads, a true cycle still raises ValueError).
- `core/deck_rotation.py`: `wire_rotation` and `with_wire_rotation` are thin delegates; the depth-8 helpers are deleted (review IN-02).
- Sites wired whole: `PayloadBuilder` (encounter `current_deck`, manifest, ship `current_deck`, `ship_deck_all_decks`, ship manifest), `build_adjacent_decks` (whole ghost entry), map-data `current_deck`.
- Boundaries: `MessageAnnouncer` (three announce methods) and the stream's initial event use `dumps_wire`; `WireJsonResponse` for all-decks, map-data, the active-view GET and the generic GM `?field=` read.
- Client: `wireNonFinite.ts` (`wireNonFiniteLines`) feeds the refusal condition and `deckplanFaultDetails` (after door and rotation lines). Players get the fixed text only.

## Verification

- `SECRET_KEY=test-only .venv/bin/python manage.py test core`: 819 tests OK (2 skipped).
- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter`: 51 files, 1362 tests passed.
- `pnpm run typecheck`: clean.
- `py_compile` over every touched Python file: clean.
- Guard mutation: replacing `wire_non_finite` with `wire_helper` in the schema doc fails `SchemaDocRotationTests` (2 failures); doc restored, no residue.
- Every 38-15 test (`WireRotationHelperTests`, `NonFiniteRotationWireTests`, vector file) passes unchanged; the loader is untouched.
- RED evidence: task 1 failed on `nan != 'NaN'` and bare-token strict-parse ValueErrors; task 2 74 errors, all strict-parse ValueErrors; task 3 19 of 24 failing on assertions, with the active `unit_size` 'NaN' case throwing `topDownProjection: unitSize must be a positive finite number` as before.
- LINT NOT RUN: ruff is not installed.

## Client probe result

Mounting `EncounterMapRenderer` with wire strings: only an active `unit_size` of 'NaN' threw during render (blank display); rect x, polygon point, circle r, `level` and a ghost `unit_size` degraded without throwing. All of those are now refused with the fault screen (the wrapper test covers each, including the previously throwing case).

## Deviations from Plan

None of Rules 1-4 applied. Notes:
- Real-loader fixtures worked for every field including a non-finite `level`; the FakeLoader fallback was needed only for the no-mutation check on a shared loader dict (deliberately, to hold the dict by reference).
- `WireJsonResponse` only re-dumps when `has_non_finite(data)` is true, so an unrelated ValueError (a true cycle) still propagates rather than being retried.
- The tracer gate: auto-mode verify (tracer test plus all 38-15 tests) passed end to end before expansion.

## Not performed

- The Human check (build, hard refresh, a deckplan with `unit_size: .nan` on both the 2D and 3D displays) was NOT performed.
- The 38-VERIFICATION.md advisory (non-rotation non-finite numbers) is now covered by this task; 38-VERIFICATION.md and 38-REVIEW.md were not edited.

## Known Stubs

None.

## Threat Flags

None. The new boundary wrappers add no endpoints or auth paths.

## Self-Check: PASSED

All created files exist and every commit hash above is an ancestor of HEAD.
