---
phase: 41-map-surfaces-on-3d
plan: 01
subsystem: payload
tags: [django, payload-builder, model-settings, fog, typescript, ship3d, tdd]

requires:
  - phase: 38-3d-ship-view
    provides: "core/ship_scene.py (read_model_settings, grid_center_for, filter_accents_for_player) and the client scene adapters"
  - phase: 36-shaft-fog
    provides: "ship_deck_visibility owner rule and withhold_ship_deck_fog"
provides:
  - "per-request ship_deck_data.model_settings (grid_center, accents, deck_spacing when set) on every payload that carries the ship deck"
  - "PayloadBuilder._get_ship_model_settings: raw settings cached 30 s apart from the ship deck cache"
  - "ShipDeckData.model_settings and the widened current_deck/manifest.hull TypeScript fields"
  - "schema-ships.md wire contract for ship_deck_data.model_settings and pitfall P9"
affects: [41-04 shipSceneInput, 41-05 S1 surface, 41-06 S2 surface, 41-08 draw-call measurement]

actuals:
  tokens: 3500
  tasks: 3
  commits: 5
plan_head_before: e64b9867e7fed4fda7a5c92c401169b015f9e2ea
plan_head_after: 8da256ca312f7959dbc7f489ee1101abde388385

tech-stack:
  added: []
  patterns:
    - "Per-request additive key merged after the TTL-cached, fog-filtered ship deck; the cache holds raw data in its own attribute and the response always gets a new dict"
    - "Fog filtering reuses the owner-ruled map from ship_deck_visibility, computed once per build"

key-files:
  created:
    - src/components/domain/ship3d/scene/__tests__/shipDeckPayload.test.ts
  modified:
    - core/payload_builder.py
    - core/tests/test_payload_builder.py
    - docs/schemas/schema-ships.md
    - src/types/gmConsole.ts

key-decisions:
  - "model_settings lives in a separate TTL cache attribute, not in _load_ship_deck, because withhold_ship_deck_fog copies every top-level key of the cached deck"
  - "No room filtering on ship maps (D-08 amendment): only accents of fog-hidden rooms are removed, by the same owner-ruled fog map as the ship-deck POIs"
  - "A model.yaml or deckplan read failure logs one warning and falls back to grid_center plus empty accents, mirroring the encounter path"

requirements-completed: [SURF-01, SURF-02]

coverage:
  - id: D1
    description: "BRIDGE and STATUS payloads carry ship_deck_data.model_settings with a finite two-number grid_center and an accents map"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "core.tests.test_payload_builder.ShipDeckModelSettingsTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "Accents of fog-hidden rooms never leave the server; back-to-back requests never share state and the cached ship deck never gains model_settings"
    requirement: "SURF-02"
    verification:
      - kind: unit
        ref: "core.tests.test_payload_builder.ShipDeckModelSettingsTests (fog, owner, back-to-back, cache tests)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A model.yaml read failure never fails the payload; schema-ships.md documents the block and the schema pin tests still pass"
    requirement: "SURF-01"
    verification:
      - kind: unit
        ref: "core.tests.test_payload_builder.ShipDeckModelSettingsTests.test_a_model_yaml_read_failure_never_fails_the_payload; core.tests.test_model_settings.SchemaDocModelSettingsTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "ShipDeckData carries model_settings and the current_deck fields playerSceneInput reads, and a payload-shaped deck yields a scene input with a usable centre"
    requirement: "SURF-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shipDeckPayload.test.ts; pnpm run typecheck"
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-12-16
status: complete
---

# Phase 41 Plan 01: Ship centre on the ship-deck payload Summary

**Per-request `ship_deck_data.model_settings` (ship centre plus fog-filtered accents) built outside the 30 second ship-deck cache, with the schema doc and the `ShipDeckData` type updated to match.**

## Performance

- **Duration:** about 15 min
- **Completed:** 2026-12-16
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files modified:** 5 (1 created)

## Accomplishments

- `PayloadBuilder.build` now adds `model_settings` to `ship_deck_data` per request: `grid_center` from the ship deckplan, `deck_spacing` when set, and `accents` filtered by the same owner-ruled fog map (`ship_deck_visibility`) that withholds ship-deck POIs. Without it `hasCentreOf` was false and the BRIDGE/STATUS surface could never leave 2D.
- The raw block is cached for 30 s in `_ship_model_cache` (separate from the ship-deck cache, cleared by `invalidate_stable_cache`), so the cached deck still holds exactly `ship_deck_data`, `ship_deck_total_decks` and `ship_deck_all_decks`, and `ship_deck_all_decks` gets no `model_settings` key.
- A missing `model.yaml` gives `grid_center` plus `{}`; any read failure logs one warning and falls back the same way (pattern copied from the encounter path).
- `docs/schemas/schema-ships.md` documents the wire block and pitfall P9 in the same change; the `SchemaDocModelSettingsTests` pins still pass.
- `ShipDeckData` gained optional `model_settings`, `manifest.hull` and the `current_deck` fields (`id`, `level`, `rotation`, fault flags, `doors`, `hull`, `poi`, `vents`) so plan 04's `playerSceneInput({ model_settings, map })` compiles without casts.

## Task Commits

1. **Task 1 (tracer) RED:** `3aba0b2` test(41-01): failing tests for ship_deck_data.model_settings
2. **Task 1 (tracer) GREEN:** `d688341` feat(41-01): per-request ship_deck_data.model_settings in the payload
3. **Task 2:** `b6e979c` test(41-01): fog, cache isolation and failure pins plus schema doc sync
4. **Task 3 RED:** `3559b19` test(41-01): failing typecheck test for payload-shaped ShipDeckData
5. **Task 3 GREEN:** `8da256c` feat(41-01): widen ShipDeckData

## TDD Gate Compliance

- **RED (Task 1):** `ShipDeckModelSettingsTests` (3 tests). Run: `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder.ShipDeckModelSettingsTests`, exit 1, 2 errors with `KeyError: 'model_settings'` (tests 1 and 2), test 3 (the all-decks guard) already green. `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`). Semantic assessment: the target tests executed and failed on the planned assertion path (the payload had no `model_settings` key), not on an import or fixture fault.
- **GREEN (Task 1):** `d688341`, 163 tests OK. The one existing test that compared the cached deck with the response (`test_the_cached_ship_deck_is_never_mutated_by_the_fog`) was updated in the same commit (see Deviations).
- **Task 2:** this task adds pinning tests over behavior that Task 1 already implemented, so the new tests passed on first run (expected, no separate RED commit; a test-only commit). To prove they bite, two mutations were applied to production code and reverted: dropping `filter_accents_for_player` failed the fog and back-to-back tests; writing `model_settings` into the cached deck failed the back-to-back test.
- **RED (Task 3):** `tsc --noEmit` failed with TS2353/TS2339 on `hull`, `id` and `model_settings` (5 errors); vitest alone passes at runtime because it does not typecheck, so the typecheck is the RED signal as the plan specifies.
- **GREEN (Task 3):** `8da256c`, `pnpm run typecheck` exits 0 and the 3 vitest tests pass.
- No REFACTOR commit was needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Updated the cached-deck snapshot test in the Task 1 GREEN commit instead of Task 2**
- **Found during:** Task 1 (GREEN)
- **Issue:** `test_the_cached_ship_deck_is_never_mutated_by_the_fog` compares the response ship fields with the cached snapshot and failed once `model_settings` was added per request. Task 1's verify command must exit 0, so the fix could not wait for Task 2.
- **Fix:** The comparison now asserts the response has `model_settings`, the snapshot does not, and compares the rest. This is Test F from Task 2, done one commit earlier.
- **Files modified:** `core/tests/test_payload_builder.py`
- **Commit:** `d688341`

**Total deviations:** 1 auto-fixed (1 blocking). **Impact:** none on scope; Test F landed in the Task 1 commit rather than the Task 2 commit.

## Authentication Gates

None.

## Known Stubs

None.

## Threat Flags

None. `ship_deck_data.model_settings` is the surface the plan's threat model (T-41-01 to T-41-04) already covers; `grid_center` exposes only two numbers and no hidden-room id.

## Issues Encountered

- `ruff` is not installed in the project venv or on the PATH, so no Ruff lint run was possible; the Python changes follow the surrounding style and the full Django suite passes (862 tests OK, 2 skipped).

## Verification Results

- `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_model_settings`: 168 tests OK
- `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test` (full suite): 862 tests OK, 2 skipped
- `pnpm run typecheck`: exit 0
- `pnpm vitest run src/components/domain/ship3d/scene/__tests__/shipDeckPayload.test.ts`: 3 passed
- Acceptance greps: `class ShipDeckModelSettingsTests` 1; `_get_ship_model_settings` 2 or more in `core/payload_builder.py`; `ship_deck_data.model_settings` 4 and `P9` 1 in `schema-ships.md`; `model_settings` 24 in the payload tests; `model_settings` 1 in `gmConsole.ts`

## Next Phase Readiness

Ready for plan 02. Plans 04 to 06 can read `ship_deck_data.model_settings` and `ShipDeckData.current_deck` directly. The campaign ship carries no `.glb` on the wire in this phase, so the glb parity lines stay in plan 08.

## Self-Check: PASSED

- FOUND: core/payload_builder.py, core/tests/test_payload_builder.py, docs/schemas/schema-ships.md, src/types/gmConsole.ts, src/components/domain/ship3d/scene/__tests__/shipDeckPayload.test.ts
- FOUND commits: 3aba0b2, d688341, b6e979c, 3559b19, 8da256c
