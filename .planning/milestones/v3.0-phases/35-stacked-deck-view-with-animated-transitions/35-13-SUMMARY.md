---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 13
subsystem: api
tags: [django, payload-builder, encounter-map, stacked-decks, tdd, gap-closure, allowlist]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "build_adjacent_decks, ghost_hull allowlist and the adjacent_decks payload (35-01, 35-02), deckStackFromPayload (35-03), buildGmDeckStack (35-06)"
provides:
  - "core.encounter_utils.build_deck_hulls and DECK_HULL_ENTRY_KEYS: hull-only entry (id, level, unit_size, rotation, optional allowlisted hull) for EVERY deck of the location, never raising"
  - "location_data.map.deck_hulls on every multi-deck encounter payload that has adjacent_decks, identical for every active deck and visibility state"
  - "DeckHullEntry type, MultiDeckMapData.deck_hulls and DeckStackInput.deckHulls"
  - "deckStackFromPayload copies and sanitises deck_hulls into deckHulls; buildGmDeckStack supplies deckHulls for every unique deck of the GM listing (toDeckHullEntry helper shared by both)"
affects: [35-11, 35-12]
status: complete
commits: 4
plan_head_before: 38892088a6ddf2485fd167c7dea984e9f7a39bed
plan_head_after: 786fb2727ad7fa08fa909f7553a34ec530df577e
actuals:
  tokens: 7900
  tasks: 2
  commits: 4
tech-stack:
  added: []
  patterns:
    - "Player-facing data is built key by key from a constant allowlist (DECK_HULL_ENTRY_KEYS) and reuses ghost_hull, never a dict copy"
    - "Builder wraps its loop in the same (KeyError, TypeError, AttributeError, ValueError) guard as build_adjacent_decks: one WARNING, [] result, payload still built"
key-files:
  created: []
  modified:
    - core/encounter_utils.py
    - core/payload_builder.py
    - core/tests/test_payload_builder.py
    - codemaps/backend.md
    - src/types/encounterMap.ts
    - src/components/domain/encounter/geometry/deckStack.ts
    - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
    - src/components/gm/views/gmDeckStack.ts
    - src/components/gm/views/__tests__/gmDeckStack.test.ts
key-decisions:
  - "D-17 is amended for the additive deck_hulls field ONLY, by the user's 2026-11-15 decision (35-UAT.md G-35-1, last missing item). No room data is added anywhere; the pre-existing exposure (current_deck, ship_deck_all_decks, the public encounter-map endpoints) is unchanged and still deferred."
  - "deck_hulls is emitted only inside the existing `if adjacent:` block, so it exists exactly when a stack exists and a single-deck map keeps its four original keys."
  - "A deck gets an entry even without rooms or an own hull: its unit_size and rotation place the shared manifest hull, so it still matters to the step."
  - "toDeckHullEntry lives in deckStack.ts and is reused by gmDeckStack.ts so both mounts copy exactly the same five keys (no duplicated allowlist)."
requirements-completed: [G-35-1, D-06, D-08, D-17]
duration: 4min
completed: 2026-11-15
---

# Phase 35 Plan 13: Data leg of gap G-35-1 (deck_hulls) Summary

**Every multi-deck encounter payload now carries `location_data.map.deck_hulls`, the hull outline, unit_size and rotation of every deck of the location (allowlisted, never rooms), and both the player parser and the GM listing builder hand the renderer the same list as `deckStack.deckHulls`, so plan 35-11 can compute one stack step that is identical for every active deck.**

## Accomplishments

- **Backend tracer.** `build_deck_hulls(decks)` builds a NEW dict per valid deck from the five-key allowlist, reusing `ghost_hull` for the outline, with the same defaults as `build_adjacent_decks` (unit_size 40, rotation 0, level 1). It never reads `rooms`. `PayloadBuilder._add_encounter_location` sets `map_dict['deck_hulls']` beside `adjacent_decks`, inside the same `if adjacent:` block.
- **Client boundary.** `DeckHullEntry`, `MultiDeckMapData.deck_hulls` and `DeckStackInput.deckHulls` typed. `deckStackFromPayload` drops non-object or id-less entries, copies the rest (five keys only), leaves `deckHulls` off when nothing survives, and keeps its gate (no `adjacent_decks`, no stack). `buildGmDeckStack` supplies `deckHulls` for every unique deck of the listing, the active deck included, in listing order.
- **No rendering change.** The renderer, both mounts, hooks, `core/views`, `core/data_loader.py`, `core/models.py`, `docs/schemas` and `data` are untouched (verified by `git diff --name-only 3889208 HEAD` on those paths: empty).

## TDD Gate Compliance

Both tasks followed RED then GREEN with a separate `test(35-13)` commit before each `feat(35-13)` commit.

| Gate | Task 1 | Task 2 |
|------|--------|--------|
| RED | 23c8038 | 3ed913a |
| GREEN | c378913 | 786fb27 |

### RED evidence

**Task 1** (`.venv/bin/python manage.py test core.tests.test_payload_builder`, exit 1): `Ran 56 tests`, `FAILED (failures=4, errors=13)`. The 13 errors are `KeyError: 'deck_hulls'` on the planned field (coverage, identical-for-every-deck, planted keys, no-rooms tests) and `ImportError: cannot import name 'build_deck_hulls' from 'core.encounter_utils'` for the direct builder tests (malformed input, error path); the 4 failures are assertions on the unchanged-fields key sets (`deck_hulls` missing from the expected map keys) and the broken-payload test. All 39 pre-existing tests passed. Evidence record, target `DeckHullsPayloadTests.test_present_whenever_adjacent_decks_is_present`, was classified `RED_EVIDENCE_OK` (`target_test_failed`, 17 failing tests) by `gsd-tools check tdd-red-evidence`. Semantic assessment: the target asserts `deck_hulls` is present whenever `adjacent_decks` is, and fails only because the field and builder do not exist yet. Note: the negative-assertion tests (no hidden-room data) pass vacuously before the field exists; they are guarded by the mutation checks below instead.

**Task 2** (`pnpm exec vitest run` on the two test files, exit 1): `Tests  6 failed | 52 passed (58)`. Failing: `deckStackFromPayload > deck_hulls (G-35-1)` (copies every entry: `expected undefined to deeply equal [ { id: 'a', level: 3, ... } ]`; drops invalid entries: `expected undefined to deeply equal [ 'a', 'b', 'far' ]`; strips planted keys: `expected [] to deeply equal [ 'id', 'level' ]`) and `buildGmDeckStack > deckHulls (G-35-1)` (one entry per unique deck: `expected undefined to deeply equal [ { id: 'a', level: 1, ... } ]`; same list whichever deck is active; colliding / duplicate / id-less). Semantic assessment: each fails on the planned `deckHulls` assertion, the other 52 cases pass.

## Proof of tests (a), (b), (c)

Final run: `.venv/bin/python manage.py test core.tests.test_payload_builder` gives `Ran 56 tests ... OK` and `.venv/bin/python manage.py test core` gives `Ran 232 tests ... OK (skipped=3)` (the 3 skips are pre-existing).

- **(a) coverage:** `test_coverage_every_deck_including_active_and_out_of_window` (active d3, d6 outside the window, both listed), `test_coverage_entries_are_five_key_allowlisted_in_authored_order`, `test_coverage_authored_hulls_defaults_and_rotation` (unit_size 40, rotation 0 defaults, authored 90 and hulls, no `hull` key when none), `test_coverage_three_deck_plan_active_middle_in_authored_order` (upper, lower, middle), `test_identical_for_every_active_deck`, `test_identical_for_every_visibility_state`, `test_absent_for_single_deck_location`, `test_present_whenever_adjacent_decks_is_present`, `test_repeatable_and_never_mutates_the_deckplan`.
- **(b) no hidden-room data:** `test_no_hidden_room_data_for_out_of_window_deck` (d6_secret hidden, visible and default; its id, name, description, door id and POI icon never appear in the payload minus `current_deck`), `test_no_hidden_room_data_for_hidden_room_on_a_neighbour`, `test_entries_never_carry_rooms_and_keys_stay_within_the_five`, `test_planted_unknown_keys_are_stripped_key_by_key`.
- **(c) existing fields unchanged:** `test_existing_map_keys_and_values_are_unchanged` (exact key set; manifest, current_deck, current_deck_id and adjacent_decks equal what the existing helpers give), `test_collision_plan_keeps_colliding_room_ids_beside_deck_hulls`, `test_single_deck_map_keys_are_exactly_the_four_it_had`, `test_no_new_top_level_payload_key`. All 17 pre-existing `AdjacentDecksPayloadTests` pass unmodified (the test file diff is additions only).
- **Malformed input / error path (T-35-22):** `test_non_list_input_gives_empty_list`, `test_unusable_entries_are_skipped_and_usable_ones_kept`, `test_decks_without_rooms_still_count_toward_the_union`, `test_unexpected_error_logs_one_warning_and_returns_empty`, `test_builder_error_never_breaks_the_payload` (marked hull on the active deck raises inside `build_deck_hulls` only; payload keeps `adjacent_decks`, no `deck_hulls`).
- **Frontend:** `pnpm exec vitest run` full suite `Test Files 26 passed, Tests 585 passed`; `pnpm run typecheck` clean.

## Mutation results (each restored; restoration diffed clean)

| Mutation | Failing tests |
|----------|---------------|
| Backend (a): build from `select_adjacent_decks` neighbours only | 7 (coverage x4, identical-for-every-active-deck, error-path, mutates-check) |
| Backend (b): copy `deck.get('rooms')` into the entry as `rooms` | 7 (both no-hidden-room tests, planted keys, rooms-never-carried, five-key and unusable-entries tests, no-rooms-deck test) |
| Backend (c): emit `deck_hulls` outside the `if adjacent:` block | 3 (single-deck absent, single-deck four keys, error path) |
| Frontend (a): drop the entries filter in `deckStackFromPayload` | 2 (invalid-entries drop, deckHulls-off cases) |
| Frontend (b): build `deckHulls` from `ghosts` only | 3 (every-deck, same-list-whichever-active, duplicate/id-less) |

## Schema Sync check

`grep -rniE "adjacent_decks|deck_hulls|location_data" docs/schemas` printed nothing before and after the change (0 matches both times), so no file under `docs/schemas` describes the player payload; the Schema Sync table has no payload-builder row, so no schema file changed (a payload-builder change, not a model, loader or YAML-shape change). `codemaps/backend.md` was updated in the same commit as the builder: the `payload_builder.py` entry now states that encounter maps carry `adjacent_decks` (fog-filtered, allowlisted ghost decks) and `deck_hulls` (hull outline, unit_size and rotation of every deck, never rooms), and the `encounter_utils.py` entry lists `build_adjacent_decks`, `build_deck_hulls`.

## Deviations from Plan

None - plan executed as written. Two small implementation choices inside the plan's freedom: the shared `toDeckHullEntry` helper (exported from `deckStack.ts`, reused by `gmDeckStack.ts`) instead of two inline copies, and optional keys (`unit_size`, `rotation`, `hull`) are omitted rather than set to `undefined` on the client entry.

## D-17 amendment statement

D-17 (Phase 35 does not change how the encounter payload is built) is amended for the additive `deck_hulls` field only, by the user's 2026-11-15 decision recorded in 35-UAT.md (G-35-1, last missing item). The `adjacent_decks` allowlist and fog filtering (D-06, D-18), the colliding-id drop (D-22), `colliding_room_ids`, `manifest`, `current_deck`, `current_deck_id` and the public encounter-map endpoints are unchanged. The pre-existing exposure of full hidden-room geometry (active deck `current_deck`, `ship_deck_all_decks`, the public `/api/encounter-map/<slug>/` and `/all-decks/` endpoints) is unchanged and remains deferred (UAT items 9 and 10).

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-35-21 (information disclosure through `deck_hulls`) and T-35-22 (builder failure in the broadcast path) are mitigated and proven by the tests above; T-35-SC: no packages installed.

## Commits

- 23c8038: test(35-13): failing tests for the player deck_hulls list (G-35-1)
- c378913: feat(35-13): send every deck's hull outline to players as deck_hulls (G-35-1)
- 3ed913a: test(35-13): failing tests for deckHulls on the player and GM paths (G-35-1)
- 786fb27: feat(35-13): deckHulls on the renderer input for the player and GM paths (G-35-1)

## Self-Check: PASSED
