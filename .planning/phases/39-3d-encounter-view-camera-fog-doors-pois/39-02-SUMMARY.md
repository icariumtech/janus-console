---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 02
subsystem: api
tags: [django, sse, fog-of-war, schema-sync, parity]
status: complete

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: withhold_hidden_shaft_pois pattern and the T-36-18 current_deck fog contract
provides:
  - withhold_hidden_room_pois and withhold_hidden_vents (core/encounter_utils.py)
  - player current_deck without hidden-room POIs and without vents while the GM has them hidden
  - schema-encounters.md rules for the vent toggle, hidden-room POI withholding and the 3D default_view rule
  - .planning/PARITY.md seed (24 rows, five statuses, Phase 47 gate)
affects: [39-11, 39-13, 39-15, phase 40, phase 41, phase 42, phase 47]

actuals:
  tokens: 6600
  tasks: 3
  commits: 5

plan_head_before: 923035f88ee5e496c48f40c75b384e3f384a0afc
plan_head_after: cd55b4ff4078866802791629dfa1f30bfa2629f3
commits: 5

tech-stack:
  added: []
  patterns:
    - "Copy-on-write fog helpers in encounter_utils chained inside wire_non_finite in payload_builder"

key-files:
  created: [.planning/PARITY.md]
  modified:
    - core/encounter_utils.py
    - core/payload_builder.py
    - core/tests/test_payload_builder.py
    - core/tests/test_deck_rotation.py
    - docs/schemas/schema-encounters.md

key-decisions:
  - "No new wire field: vent reveal state stays on encounter_vents_visible (D-R1)"
  - "Vents pass only for encounter_vents_visible is True exactly; any other value withholds them (fail closed)"
  - "The old Phase 35 D-17 deferral test (A3) was rewritten to assert the Phase 39 D-R4 behaviour"

requirements-completed: [VIEW-03, VIEW-05]
---

# Phase 39 Plan 02: Server fog contract, schema sync and parity seed Summary

Players no longer receive the name, status or description of a POI in a hidden room, or any vent geometry while the GM has vents hidden; the schema doc matches, and `.planning/PARITY.md` now exists as the Phase 47 deletion gate.

## What was built

- `withhold_hidden_room_pois(deck, visibility)` drops every dict entry of the flat `poi` list whose string `room` is hidden and empties the raw `poi` list of each hidden room (which `normalize_deck_poi` leaves in place). Returns the input untouched for a non-dict deck or an empty or non-dict visibility; otherwise a new shallow copy. Non-dict entries and non-string `room` or `id` values are kept and never raise.
- `withhold_hidden_vents(deck, vents_visible)` returns a copy without `vents` unless `vents_visible is True`.
- `core/payload_builder.py` chains them after `normalize_deck_poi` and the existing shaft withholding, inside the existing `wire_non_finite` call. The `ship_deck_*` path, `adjacent_decks`, `hidden_shaft_stops` and `shaft_continuations` are untouched.
- `docs/schemas/schema-encounters.md`: Vent Fields now describes the GM-toggled layer (`encounter_vents_visible`, `set-vents-visible`, 2D right-click, 3D VENTS button) with the AR-35-01 pitfall; POI Fields states the hidden-room withholding; the Deck rotation rule paragraph states that the 3D view follows the wire projection and rotation offset; a wire-table row records that nothing new was added.
- `.planning/PARITY.md`: 12 UI-SPEC seed rows plus 12 Phase 39 rows. Pending-user-decision: no Shift-drag yaw (row 17), exterior-door spatial fallback (row 20), legend and level indicator (row 21). Deviation-accepted: active deck only (D-R3), VENTS toggle layer (D-R1), bespoke card and menu chrome (approved 2026-12-07).

## TDD record (Task 1)

- RED (`a656bae`): 8 tests in `HiddenRoomPoiAndVentFogTests`, with identity skeleton helpers so the tests compile. Run output: 6 test methods fail on their planned assertions (hidden `vault` POI present in `current_deck.poi`, `Secret Safe` text in the payload, `vents` key present for absent, false and non-bool state, unfiltered malformed-entry cases). The loader-mutation and shaft-guard tests were green in RED by design (they guard against regressions). Semantic assessment: every failure was an AssertionError on the intended behaviour, no import, syntax or fixture fault. `gsd_run check tdd-red-evidence` was not run because the plan is `type: execute`, not `type: tdd`.
- GREEN (`69fc1fe`): helpers and wiring; `core.tests.test_payload_builder` and `core.tests.test_encounter_shafts` pass (198 tests).
- No REFACTOR commit.
- Mutation check (acceptance criterion): removing the `withhold_hidden_room_pois` call turns red `test_a_hidden_room_poi_is_absent_from_the_flat_list_and_a_revealed_one_is_kept` (Test 1), `test_the_hidden_room_poi_text_appears_nowhere_in_the_payload` (Test 2) and `test_an_empty_or_missing_visibility_map_keeps_every_poi`; forcing the vents state to `True` turns red `test_vents_are_absent_while_hidden_and_equal_the_authored_list_while_revealed` (Test 4). The file was restored after each mutation.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test A3 asserted the superseded Phase 35 D-17 deferral**
- **Found during:** Task 1 (GREEN run)
- **Issue:** `ActiveDeckShaftFogTests.test_other_hidden_room_pois_still_reach_players_d17_stays_deferred` required non-shaft hidden-room POIs to reach players, which D-R4 reverses.
- **Fix:** Rewritten as `test_other_hidden_room_pois_are_withheld_too_phase_39_d_r4` asserting the terminal POI is absent from the flat list and the room-level list is empty.
- **Files modified:** core/tests/test_payload_builder.py
- **Commit:** 69fc1fe

**2. [Rule 1 - Bug] Schema-doc pin test asserted the removed Phase 47 sentence**
- **Found during:** full backend suite
- **Issue:** `core.tests.test_deck_rotation.SchemaDocRotationTests` pinned the sentence "The 3D view ignores `default_view.rotation_offset` until Phase 47...", which Task 2 replaces as the plan requires.
- **Fix:** `OFFSET_SENTENCE` and its label now pin the amended D-R2 sentence. The test file was not in the plan's `files_modified`.
- **Files modified:** core/tests/test_deck_rotation.py
- **Commit:** cd55b4f

**3. [Environment] No `.venv` in the worktree**
- Tests ran with the main checkout's interpreter (`/home/gjohnson/src/janus-console/.venv/bin/python`) from the worktree directory, so they exercised the worktree code. `ruff` is not installed there, so no lint run was possible.

## Verification

- `core.tests.test_payload_builder` and `core.tests.test_encounter_shafts`: OK
- Full backend suite `manage.py test core`: 830 tests, OK (2 skipped, pre-existing)
- Schema greps: `encounter_vents_visible` 3 lines; old vent and Phase 47 sentences 0; `hidden room` 5 lines
- PARITY.md greps: 26 table lines, 3 pending-user-decision, 3 deviation-accepted, `Phase 47` and `LOCKED` present

## Threat Flags

None. `api_encounter_map_data` and the GM listing still return hidden-room POIs and vents (accepted AR-35-01 / T-36-21, T-39-05, T-39-06); the guarded surface is the player SSE payload.

## Known Stubs

None.

## Self-Check: PASSED

- core/encounter_utils.py, core/payload_builder.py, core/tests/test_payload_builder.py, core/tests/test_deck_rotation.py, docs/schemas/schema-encounters.md, .planning/PARITY.md: present
- Commits a656bae, 69fc1fe, b625277, 8396b9e, cd55b4f: ancestors of HEAD
