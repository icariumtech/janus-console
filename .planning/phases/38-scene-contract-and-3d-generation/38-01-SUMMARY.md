---
phase: 38-scene-contract-and-3d-generation
plan: 01
subsystem: api
tags: [django, payload, scene-contract, grid-center, dev-switch, tdd, fixture]

requires:
  - phase: 37-door-contract
    provides: loader/payload pattern for structural flags and committed Python-to-TypeScript vectors
provides:
  - core/ship_scene.py compute_grid_center and grid_center_for (one whole-location ship centre, D-10)
  - location_data.model_settings.grid_center in the encounter payload (base_alpha gives [9.5, 6])
  - core/tests/fixtures/ship_scene_base_alpha.json, a committed projection of the real base_alpha payload
  - JANUS_DEV_3D setting (off unless the env value is exactly 'True') and the dev_3d payload boolean on every view type
affects: [38-03 client scene contract, 38-04 model_settings payload and schema doc, 38-12 surfaces, 47 encounter_hologram removal]

actuals:
  tokens: 4800
  tasks: 2
  commits: 4

plan_head_before: 777e4f0b44b5fca1c6c6ae544e9181f0b0945370
plan_head_after: 3decc8c9e2bb87d22e6ae54978b25dc84af6f218

tech-stack:
  added: []
  patterns:
    - "Pure stdlib scene helpers in core/ship_scene.py, never raising on malformed authored data"
    - "Committed fixture compared with the live payload on every test run (drift test) so the TypeScript tests read what the server sends"
    - "Settings flag parsed with exact-string equality and tested by runpy over config/settings.py under a patched environment"

key-files:
  created:
    - core/ship_scene.py
    - core/tests/test_ship_scene.py
    - core/tests/fixtures/ship_scene_base_alpha.json
  modified:
    - core/payload_builder.py
    - config/settings.py
    - core/tests/test_encounter_hologram.py

key-decisions:
  - "grid_center is two floats only; hull holes, booleans, strings and non-finite values never contribute, and an empty or malformed deckplan gives None (T-38-04)"
  - "dev_3d is read from django.conf.settings at call time so tests use override_settings; encounter_hologram is left untouched until Phase 47 (D-07)"
  - "The committed fixture omits deck rotation because base_alpha authors none, so it shows the real wire shape"

patterns-established:
  - "Tracer slice first: loader to payload to committed fixture, so the client half of the tracer meets the server in a file"

requirements-completed: [GEN-01, GEN-02]

coverage:
  - id: D1
    description: "Server computes grid_center over every room outline and hull vertex and sends it as location_data.model_settings.grid_center; [9.5, 6] for base_alpha"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "core/tests/test_ship_scene.py#ComputeGridCenterTests, GridCenterForTests, BaseAlphaTracerTests.test_base_alpha_payload_carries_grid_center"
        status: pass
    human_judgment: false
  - id: D2
    description: "Committed fixture ship_scene_base_alpha.json equals the real base_alpha payload projection on every run"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "core/tests/test_ship_scene.py#BaseAlphaTracerTests.test_base_alpha_payload_matches_committed_fixture"
        status: pass
    human_judgment: false
  - id: D3
    description: "JANUS_DEV_3D enables the dev switch only for the exact value 'True'; dev_3d rides in every payload beside the unchanged encounter_hologram"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_hologram.py#DevSwitchPayloadTests, DevSwitchParsingTests"
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 01: Server tracer, grid_center and dev switch Summary

**Server-computed whole-location `model_settings.grid_center` ([9.5, 6] for base_alpha) with a committed drift-checked payload fixture, plus an exact-match `JANUS_DEV_3D` switch exposed as `dev_3d` on every payload.**

## Performance

- **Duration:** about 15 min
- **Completed:** 2026-12-03
- **Tasks:** 2 (1 tracer, 1 auto, both TDD)
- **Files modified:** 6 (3 created, 3 modified)

## Accomplishments

- `core/ship_scene.py` (stdlib only): `compute_grid_center(decks, shared_hull)` mirrors the bounds set of `tools/blender/deckplan_to_json.mjs` (rect corners, circle extents, room polygon vertices, shared and per-deck hull `polygon`/`polygons`, never `holes`) and returns the min/max midpoint; `grid_center_for(deckplan)` returns None for missing, empty or malformed input and never raises.
- `PayloadBuilder._add_encounter_location` assigns `location_data['model_settings'] = {'grid_center': ...}` right after `encounter_total_decks`.
- `core/tests/fixtures/ship_scene_base_alpha.json` is the committed projection (`model_settings`, `map.current_deck_id`, `manifest.decks/hull`, `current_deck` id/level/rooms/doors) of the real base_alpha payload; `rotation` is absent because the deck authors none. A drift test fails with regeneration instructions if data or payload shape changes.
- `JANUS_DEV_3D` in `config/settings.py` (true only when the env value is exactly `'True'`) and `dev_3d: bool(settings.JANUS_DEV_3D)` in `build()`; `encounter_hologram` is unchanged.

## Task Commits

1. **Task 1 (tracer) RED:** `f186a3d` test(38-01): failing tests for ship grid_center and base_alpha fixture
2. **Task 1 (tracer) GREEN:** `43f4843` feat(38-01): compute server grid_center and commit base_alpha scene fixture
3. **Task 2 RED:** `f2ba059` test(38-01): failing tests for JANUS_DEV_3D switch and dev_3d payload field
4. **Task 2 GREEN:** `3decc8c` feat(38-01): add JANUS_DEV_3D setting and dev_3d payload field

No REFACTOR commits were needed.

## TDD Gate Compliance

- **Task 1 RED:** 13 tests, 11 failing on assertions (`None != [9.0, 6.0]` and the missing `model_settings` key). `core/ship_scene.py` was committed as a stub returning None so the test module loads; RED was not an import error. `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` for `ComputeGridCenterTests.test_rects_give_midpoint_of_min_and_max_corners`. Semantic assessment: the target ran and failed on the planned assertion (expected [9.0, 6.0], got None), for the intended reason (no implementation).
- **Task 1 GREEN:** all 13 pass; 118 tests across ship_scene and payload_builder pass.
- **Task 2 RED:** 21 tests in the module, 25 subtest failures (`JANUS_DEV_3D` undefined, `dev_3d` absent). `RED_EVIDENCE_OK` for `DevSwitchParsingTests.test_exact_true_enables`. Semantic assessment: failed on the planned assertion (expected True, got None because the setting does not exist). The `encounter_hologram` unchanged test passes in RED by design (invariant guard).
- **Task 2 GREEN:** 139 tests across the three target modules pass; the full suite is 677 tests, OK (2 skipped, pre-existing).
- **Tracer gate:** auto mode active; the tracer `<verify>` was re-run end to end after the GREEN commit and passed. Tracer verified, expansion not blocked.

## Deviations from Plan

None - plan executed exactly as written. Two small implementation choices inside the plan's latitude: the RED stub for `core/ship_scene.py` (needed so tests fail on assertions, not on import), and a `mock.patch('dotenv.load_dotenv')` in the parsing test so a developer's local `.env` cannot leak `JANUS_DEV_3D` into the "unset" case.

## Issues Encountered

- `.venv/bin/ruff` is not installed, so the Ruff lint step was skipped (as the orchestrator instructed). The new Python was kept to the style of neighbouring modules.

## Schema Sync Note

CLAUDE.md asks for schema docs to change in the same commit as payload changes. This plan adds `model_settings.grid_center` and `dev_3d` to the SSE payload only; plan 04 owns the `model_settings` payload and the `docs/schemas/` update for this phase, so no schema file was touched here.

## Known Stubs

None. `core/ship_scene.py` began as a RED stub and was replaced by the real implementation in `43f4843`.

## Threat Flags

None. `grid_center` leaks only two bounding numbers (T-38-01, accepted); T-38-03 and T-38-04 mitigations are implemented and tested; no package was installed (T-38-SC).

## Next Phase Readiness

Plan 03 can read `core/tests/fixtures/ship_scene_base_alpha.json` from TypeScript (`model_settings.grid_center` is `[9.5, 6.0]`). Plans 04 and 12 extend `model_settings` and consume `dev_3d` without rewriting these seams.

## Self-Check: PASSED

- FOUND: core/ship_scene.py, core/tests/test_ship_scene.py, core/tests/fixtures/ship_scene_base_alpha.json
- FOUND commits: f186a3d, 43f4843, f2ba059, 3decc8c
