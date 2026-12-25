---
phase: 38-scene-contract-and-3d-generation
plan: 04
subsystem: api
tags: [django, yaml, payload, model-settings, fog-of-war, schema-doc, tdd]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: "plan 01: core/ship_scene.py grid_center_for and the model_settings.grid_center tracer"
provides:
  - "core/ship_scene.py read_model_settings, filter_accents_for_player, model_settings_for_player, model_settings_for_gm"
  - "location_data.model_settings with deck_spacing, grid_center and viewer-filtered accents in the player payload"
  - "GM all-decks listing with doors per deck and an unfiltered model_settings block"
  - "docs/schemas/schema-ships.md documenting what the app reads from model.yaml, the model_settings payload, JANUS_DEV_3D"
affects: [38-05, 38-10 viewer-aware scene model, 38-11 generated-ship renderer, 38-12 surfaces, 43 Blender authoring]

actuals:
  tokens: 9400
  tasks: 3
  commits: 6

plan_head_before: a6f425d4041472737402548872c14ca5be1e3d42
plan_head_after: b21ee5a1b1da0e464693367c5657886e6c8ebc1e

tech-stack:
  added: []
  patterns:
    - "Contained safe_load reader: resolve(), is_relative_to(data root), regular file, size cap before and during read, one WARNING and defaults on any failure"
    - "Per-viewer payload block built by one server function pair (player filtered, GM unfiltered)"
    - "Mutation-tested schema doc pin (schema_doc_model_settings_problems) beside the code it documents"

key-files:
  created:
    - core/tests/test_model_settings.py
  modified:
    - core/ship_scene.py
    - core/payload_builder.py
    - core/views/encounter.py
    - core/tests/test_deckplan_passthrough.py
    - core/tests/test_ship_scene.py
    - core/tests/fixtures/ship_scene_base_alpha.json
    - docs/schemas/schema-ships.md

key-decisions:
  - "An empty or comment-only model.yaml (safe_load gives None) returns defaults silently; only non-mapping content warns"
  - "The 256 KB cap is enforced twice: stat before opening and a bounded read, so a file that grows between the two calls cannot slip past"
  - "deck_spacing passes raw (finite number, bool, string up to 64 characters) and the browser validates; the doc pitfall is P8 because P1, P5, P6 and P7 are the ones already in schema-ships.md"
  - "The doc pin takes the first table row per field so the later model_settings payload table cannot mask the model.yaml field table"

patterns-established:
  - "A player never receives a hidden room id in model_settings: accents go through is_room_hidden, tested on the serialized block"

requirements-completed: [GEN-02]

coverage:
  - id: D1
    description: "model.yaml is read only through a contained safe_load (inside data dir, regular file, 256 KB, 2000 accents) and returns JSON-safe validated deck_spacing and accents; Blender-only fields never returned"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_model_settings.py#ReadModelSettingsTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "A player payload carries model_settings with the whole-location grid_center and accents filtered by room visibility; the serialized block holds no hidden room id; non-finite values never reach the JSON wire"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_model_settings.py#FilterAccentsTests, PlayerModelSettingsPayloadTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "GM all-decks listing carries doors per deck and an unfiltered model_settings block, with the per-deck key set pinned"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_passthrough.py#ApiEncounterAllDecksPassthroughTests, core/tests/test_model_settings.py#GmAllDecksListingTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "schema-ships.md states what the app reads from model.yaml, marks hull_profile, nacelles, engines, hull_rings, room_height Blender only, documents model_settings and JANUS_DEV_3D, and a mutation-tested pin guards it"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_model_settings.py#SchemaDocModelSettingsTests"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 04: model_settings payload and schema doc Summary

**Contained `model.yaml` reader (safe_load, inside the data directory, 256 KB cap) feeding a `model_settings` block with deck spacing, a shared `grid_center` and viewer-filtered accents for players and an unfiltered copy plus per-deck doors for the GM listing, with `schema-ships.md` rewritten and pinned by mutation tests.**

## Performance

- **Duration:** about 4 min of clock time after the session restart (the work before the restart left no commits)
- **Started:** 2026-12-03T19:18:55Z
- **Completed:** 2026-12-03T19:23Z
- **Tasks:** 3 (all TDD)
- **Files modified:** 8 (1 created, 7 modified)

## Accomplishments

- `read_model_settings(data_dir, location_dir)` resolves `model.yaml`, requires `is_relative_to` the data root and a regular file, checks the 256 KB cap before and during the read, calls `yaml.safe_load` only, and returns just `deck_spacing` (raw JSON-safe scalar) and `accents` (string ids, values `room|corridor|amber|hazard`, first 2000). Every failure (symlink escape, outside location dir, directory, invalid YAML, non-UTF-8, list, oversize, `!!python/object` tag) logs one WARNING from `core.ship_scene` and yields `{'accents': {}}`; a missing or empty file is silent.
- `filter_accents_for_player` removes every id `is_room_hidden` reports hidden; `model_settings_for_player` and `model_settings_for_gm` assemble the block with `grid_center_for(deckplan)`.
- `PayloadBuilder._add_encounter_location` now sends `model_settings_for_player(...)` with the room visibility map, falling back to `{'grid_center', 'accents': {}}` with a WARNING on any unexpected exception. The cronus-style test shows `deck_spacing` 3.5 and the hidden vault absent from the serialized block.
- `api_encounter_all_decks` adds `doors` per deck (so the per-deck key set is `{id, name, level, rooms, rotation, unit_size, hull, poi, doors}`) and a top-level unfiltered `model_settings`. No fault flag (D-17).
- `docs/schemas/schema-ships.md`: model.yaml is now read by the app (`deck_spacing`, `accents`), the five Blender-only fields are marked, a `model_settings` payload table and pitfall P8 were added, and the GM 3D HOLO toggle wording was replaced by the `JANUS_DEV_3D` rule and the browser-built ship fallback (D-04, D-07).

## Task Commits

1. **Task 1 RED:** `4b33c4e` test(38-04): failing model.yaml reader and accents filter tests (23 tests, 17 failures, 6 errors, all on assertions; `RED_EVIDENCE_OK`)
2. **Task 1 GREEN:** `75e26c3` feat(38-04): contained model.yaml reader and per-viewer accents filter
3. **Task 2 RED:** `8e113b1` test(38-04): failing player model_settings payload tests (`RED_EVIDENCE_OK`)
4. **Task 2 GREEN:** `0d92426` feat(38-04): model_settings with viewer-filtered accents in the player payload
5. **Task 3 RED:** `986dc1d` test(38-04): failing GM listing and schema doc pin tests (`RED_EVIDENCE_OK`)
6. **Task 3 GREEN:** `b21ee5a` feat(38-04): GM listing doors and model_settings; schema-ships documents the contract

**Plan metadata:** the docs commit that carries this file, STATE.md and ROADMAP.md.

## Files Created/Modified

- `core/ship_scene.py` - reader, accents filter, per-viewer block builders
- `core/payload_builder.py` - player `model_settings` with fallback
- `core/views/encounter.py` - GM listing `doors` and `model_settings`
- `core/tests/test_model_settings.py` - reader, filter, payload, GM listing and schema pin tests (created)
- `core/tests/test_deckplan_passthrough.py` - two key-set assertions, doors and model_settings tests
- `core/tests/test_ship_scene.py`, `core/tests/fixtures/ship_scene_base_alpha.json` - carry the `accents` key
- `docs/schemas/schema-ships.md` - amended model.yaml contract

## Decisions Made

See `key-decisions` above. The reader treats an empty `model.yaml` as "no settings" rather than a malformed file.

## TDD Gate Compliance

All three tasks have a `test(38-04)` RED commit before the `feat(38-04)` GREEN commit. RED evidence for each was classified by `gsd check tdd-red-evidence` (`RED_EVIDENCE_OK`; unittest text adapter). Semantic assessment: Task 1 targeted `test_symlink_out_of_data_dir_is_refused_with_one_warning` (no WARNING from the stub); Task 2 targeted `test_serialized_block_holds_no_hidden_room_id` (the payload block held only `grid_center`); Task 3 targeted `test_real_doc_has_no_problems` (the doc still said model.yaml is never read by the app). In Task 1 RED, `core/ship_scene.py` carried stub functions so tests failed on assertions, not on import. No REFACTOR commits were needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Plan 01 assertion in test_ship_scene.py tightened to the new payload shape**
- **Found during:** Task 2 (payload wiring)
- **Issue:** `BaseAlphaTracerTests.test_base_alpha_payload_carries_grid_center` asserted `model_settings == {'grid_center': [9.5, 6]}`, which cannot hold once the block carries `accents`. The plan only named the fixture refresh.
- **Fix:** the assertion now expects `{'grid_center': [9.5, 6], 'accents': {}}`.
- **Files modified:** core/tests/test_ship_scene.py
- **Verification:** `core.tests.test_ship_scene` passes, the drift test still equals the refreshed fixture.
- **Committed in:** 0d92426

**Schema doc pitfall number:** the plan said "P8", but the plan 37 door pitfalls P8 to P10 live in `schema-encounters.md`, not `schema-ships.md`, so P8 is free there and was used as written.

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** none beyond a one-line test update.

## Issues Encountered

- `.venv/bin/ruff` is not installed, so the Ruff lint step was skipped as instructed; code follows the style of neighbouring modules.
- `jq` is not installed; the ROADMAP/requirements guards were run without it.
- The first doc pin run failed because the later `model_settings` payload table also has a `deck_spacing` row and overwrote the field-table row in the pin's dictionary; fixed by keeping the first row per field.

## Known Stubs

None. The RED stubs in `core/ship_scene.py` were replaced by the real implementation in `75e26c3`.

## Threat Flags

None beyond the register. T-38-07 (symlink and location-dir escape), T-38-08 (hidden ids), T-38-09 (non-finite numbers), T-38-10 (oversize or hostile YAML) are mitigated and tested; T-38-11 is accepted (doors and unfiltered accents on the public listing extend AR-35-01, noted in a code comment); no package was installed (T-38-SC).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

The browser can read `location_data.model_settings` (`deck_spacing`, `grid_center`, `accents`) and the GM listing's per-deck `doors` and unfiltered block with no file access. Plans 10 to 12 consume them. The full suite (761 tests, 2 skipped, pre-existing) passes.

## Self-Check: PASSED

- FOUND: core/ship_scene.py, core/tests/test_model_settings.py, docs/schemas/schema-ships.md, core/tests/fixtures/ship_scene_base_alpha.json
- FOUND commits: 4b33c4e, 75e26c3, 8e113b1, 0d92426, 986dc1d, b21ee5a
- Plan verification: `manage.py test core.tests.test_model_settings core.tests.test_ship_scene core.tests.test_payload_builder core.tests.test_deckplan_passthrough core.tests.test_door_contract` OK (240 tests)
- Acceptance greps: `safe_load` 2, `yaml.load(` 0, `is_relative_to` 1, `model_settings_for_player` in payload_builder 2, `"accents"` in fixture 1, "never by the app" 0, "3D HOLO" 0, `JANUS_DEV_3D` 1

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
