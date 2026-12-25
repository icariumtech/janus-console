---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 16
subsystem: api
tags: [django, sse, fog-of-war, schema-sync, gap-closure, tdd]
status: complete

requires:
  - phase: 39-3d-encounter-view-camera-fog-doors-pois
    provides: withhold_hidden_room_pois and withhold_hidden_vents (plan 39-02), owner rule ship_deck_visibility (Phase 36)
provides:
  - withhold_player_deck_fog, the one fog composition (shaft stops, every POI of a hidden room, vents unless revealed) called by both the active deck and the ship-deck fields
  - withhold_ship_deck_fog, replacing the shaft-only ship-deck filter
  - ship_deck_data.current_deck and every ship_deck_all_decks deck without hidden-room POIs (owner rule) and without vents while encounter_vents_visible is not exactly true
  - accepted-risk record AR-39-01 in the schema doc and a pin test
affects: [39-verification, phase-47-gate]

actuals:
  tokens: 11750
  tasks: 3
  commits: 5
plan_head_before: 8222ee60488c4d13b7509db929711f5fb98f4e28
plan_head_after: 5bef01bcf853ffd093c9b68acb25b3f03806c661

tech-stack:
  added: []
  patterns:
    - "one shared server fog composition for every player deck path, copy-on-write, never raising"
    - "YAML-backed tracer: real deckplan.yaml through the real DataLoader and PayloadBuilder, asserting on the serialised payload"

key-files:
  created: []
  modified:
    - core/encounter_shafts.py
    - core/payload_builder.py
    - core/tests/test_payload_builder.py
    - core/tests/test_deckplan_passthrough.py
    - docs/schemas/schema-encounters.md
    - .planning/PARITY.md

key-decisions:
  - "G-1 fixed, not accepted: hidden-room POIs and hidden vents are withheld from the ship-deck fields by reusing withhold_hidden_room_pois and withhold_hidden_vents through one shared composition"
  - "POI invariant, with its owner condition: no hidden-room POI id, name, status or description appears anywhere in a player payload while the visibility map belongs to the campaign ship or its owner is unknown (fail closed). While the map provably belongs to another location the ship-deck fields keep the ship's POIs (accepted risk T-39-38, extends AR-36-03)"
  - "Vents follow encounter_vents_visible alone, exactly true, with no owner dependency (user decision 2026-12-07), so the ship-deck fields and location_data.map.current_deck agree for the same GM state, including after a room-visibility POST cleared the owner"
  - "AR-39-01 (T-39-37): the public api_encounter_map_data keeps returning vents while hidden; no code change, recorded in the schema doc and pinned by ApiEncounterMapDataVentPinTests"
  - "T-39-38 and T-39-39 accepted (user-approved 2026-12-07): the owner rule applies to every ship POI; the GM console BRIDGE tab mirrors the player view because GmBridgeShipPanel passes isGM false"

requirements-completed: [VIEW-03, VIEW-05]

coverage:
  - id: D1
    description: "A hidden ship room's POIs never reach ship_deck_data or ship_deck_all_decks under the owner rule, proven from a real deckplan.yaml to the serialised payload"
    requirement: "VIEW-03"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShipDeckRoomPoiFogTracerTests"
        status: pass
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShipDeckHiddenRoomFogTests.test_no_hidden_room_poi_text_or_id_appears_anywhere_in_a_bridge_payload"
        status: pass
    human_judgment: false
  - id: D2
    description: "Ship-deck vents ride only while encounter_vents_visible is exactly true, agreeing with the active deck for every owner state"
    requirement: "VIEW-05"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShipDeckHiddenRoomFogTests.test_ship_vents_follow_the_vents_flag_alone"
        status: pass
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShipDeckHiddenRoomFogTests.test_current_deck_and_ship_deck_fields_agree_on_the_fog"
        status: pass
    human_judgment: false
  - id: D3
    description: "Both deck paths share one fog composition; revealed rooms and every other ship-deck key are unchanged; the cached deck is never mutated"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShipDeckHiddenRoomFogTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "AR-39-01 recorded by name in the schema doc and pinned; PARITY rows 24 and 26 cite the closure"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_passthrough.py#ApiEncounterMapDataVentPinTests"
        status: pass
    human_judgment: false

duration: 25min
completed: 2026-12-08
---

# Phase 39 Plan 16: Ship-deck fog (gap G-1) Summary

**Hidden-room POIs and hidden vents no longer reach the player payload through ship_deck_data and ship_deck_all_decks: one shared withhold_player_deck_fog composition now serves both the active deck and the ship-deck fields.**

## Performance

- **Duration:** about 25 min
- **Completed:** 2026-12-08
- **Tasks:** 3 (all committed individually; Tasks 1 and 2 landed back to back with no stop between them)
- **Files modified:** 6 (core code 2, tests 2, schema doc 1, PARITY 1)

## What changed

**POI invariant (with its owner condition).** While the visibility map belongs to the campaign ship or its owner is unknown (fail closed), no hidden-room POI id, name, status or description appears anywhere in a player payload: not in `ship_deck_data.current_deck`, not in any `ship_deck_all_decks` deck, not in `location_data.map.current_deck`. While the map provably belongs to another location, the ship-deck fields keep the ship's POIs. That is user-approved accepted risk T-39-38 (extends AR-36-03).

**Vents follow `encounter_vents_visible` alone.** Ship-deck vents ride only while the flag is exactly `True`, the same single flag the active deck uses, with no owner dependency. The owner rule never gates vents. For the same GM state, including the state right after a room-visibility POST cleared the owner, the ship-deck fields and `location_data.map.current_deck` agree.

- `core/encounter_shafts.py`: `withhold_player_deck_fog(deck, visibility, vents_visible)` chains the shaft filter, `withhold_hidden_room_pois` and `withhold_hidden_vents`; `withhold_ship_deck_fog(ship_deck, visibility, vents_visible)` maps it over the ship-deck fields via a private `_map_ship_deck` helper. The shaft-only `withhold_ship_deck_shaft_pois` is gone. Module header updated.
- `core/payload_builder.py`: the active-deck `current_deck` expression is one `withhold_player_deck_fog` call; the ship-deck merge passes the owner-ruled visibility plus `state.get('encounter_vents_visible')`. Unused imports dropped (AST check prints 0 for both modules).
- `docs/schemas/schema-encounters.md`, each change with its commit: POI fog paragraph, ship-deck table row, Players (D-13) bullet and pitfall P11 (before P10) with Task 1; the vents flag gate in the table row, Vent Fields intro and a P11 sentence with Task 2; AR-39-01 in the Vent Fields pitfall with Task 3.
- `.planning/PARITY.md`: evidence notes on rows 24 and 26 only; the five pending-user-decision rows are untouched (count still 5).

## Commits

| Commit | Message |
|---|---|
| 263cb28 | test(39-16): add failing ship-deck hidden-room POI tests (RED, Task 1) |
| 1a7acb6 | fix(39-16): withhold hidden-room POIs from the ship-deck fields (GREEN, Task 1, with schema doc) |
| 4b192bc | test(39-16): add ship-deck vents and leak matrix tests (RED, Task 2) |
| 0d2157a | fix(39-16): share one fog composition and gate ship-deck vents on the vents flag (GREEN, Task 2, with schema doc) |
| 5bef01b | test(39-16): record accepted risk AR-39-01 and pin the public vents exposure (Task 3, with schema doc and PARITY) |

## TDD gate record

**Task 1 RED.** Command: `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder.ShipDeckRoomPoiFogTracerTests core.tests.test_payload_builder.ShipDeckShaftFogTests`, exit code 1, 8 tests, 2 failed. Target tests: `ShipDeckRoomPoiFogTracerTests.test_a_hidden_room_poi_is_absent_from_the_serialised_payload_built_from_a_real_deckplan_yaml` and the renamed Test H3. `gsd_run check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`). Semantic assessment: both failed on the planned assertions (`poi_secret_safe` unexpectedly found in the serialised payload; the hid room's terminal POI still present), not on an import, fixture or YAML fault.

**Task 2 RED.** Command: `... manage.py test core.tests.test_payload_builder.ShipDeckHiddenRoomFogTests core.tests.test_encounter_view_state`, exit code 1, `RED_EVIDENCE_OK`, target `test_ship_vents_follow_the_vents_flag_alone`. Red tests: 5 (vents key present in a ship-deck field with the flag not true, planned assertion), 8 (the same for the agreement test with flag False, planned assertion) and 7 (error: `withhold_player_deck_fog` missing and the old two-argument `withhold_ship_deck_fog`; a missing-symbol failure, not the target). Green characterization on top of the tracer: tests 1, 2, 3, 4 and 6 (they extend its coverage to BRIDGE and ENCOUNTER shapes, the owner matrix and the cache), and the flag-true halves of tests 5 and 8.

**Task 3.** The pin test is a characterization of existing behaviour (green before and after), so it has no RED phase by design.

**Mutation checks (all restored afterwards).**
- Task 1: removing the room-level call from `withhold_ship_deck_fog` turned the tracer and Test H3 red.
- Task 2, drop the vents argument (always pass True): tests 5 (60 subTests) and 8 (2) red.
- Task 2, drop the room-level call: tests 1, 2, 4, 8, the tracer, H3 and the 39-02 `HiddenRoomPoiAndVentFogTests` red.
- Task 2, gate vents on the owner being the ship (the rejected design): the owner-state cases of test 5, the owner-absent cases of test 8, plus tests 3 and 6 went red.

## Verification

- Task 1 and Task 2 verify commands: OK (327 tests across test_payload_builder, test_encounter_state, test_encounter_view_state, test_door_contract, test_deck_rotation).
- Task 3 verify command: OK, AR-39-01 present in the Vent Fields section, `plan 39-16` appears in PARITY twice, pending-user-decision rows still 5.
- Full backend suite `manage.py test core`: 840 tests OK (2 pre-existing skips).
- Frontend regression: 4 vitest files, 86 tests pass. No TypeScript changed, so typecheck was not run (as the plan states).
- Real-data probe (engineering hidden, owner the ship): `'poi_1782688504836' in json.dumps(payload)` prints `False` (was `True` at planning).
- Acceptance greps: all baseline-gated criteria met, including P11 before P10, `every POI since Phase 39`, the ship-deck vents section reference, the schema doc and code in the same commit for Tasks 1 and 2, and the consumer-count guard at 8.

## Consumer audit (read-only)

The non-test frontend consumers of the ship-deck fields are exactly 8 files: `src/entries/GMConsole.tsx`, `src/entries/SharedConsole.tsx`, `src/components/gm/views/BridgeView.tsx`, `src/components/domain/dashboard/BridgeView.tsx`, `src/components/domain/dashboard/sections/StatusSection.tsx`, `src/components/domain/encounter/geometry/deckStack.ts`, `src/types/encounterMap.ts`, `src/types/gmConsole.ts`. No GM encounter file (`EncounterView.tsx`; there is no `EncounterPanel.tsx` in `src/components/gm/views`) is among them, so the GM tactical map is unaffected and `api_encounter_map_data` is unchanged. `GmBridgeShipPanel` passes `isGM={false}` (BridgeView.tsx line 767), so the GM console BRIDGE tab draws the same fogged ship map as players (accepted risk T-39-39). `StatusSection` and the dashboard BridgeView read only deck geometry, manifest and the flat POI list, so a withheld POI or a missing `vents` key cannot break them.

## Accepted risks (user-approved 2026-12-07)

- **AR-39-01 (T-39-37):** the public `api_encounter_map_data` still returns `vents` while hidden. No code change; pinned by `ApiEncounterMapDataVentPinTests`; documented in the Vent Fields pitfall. Fix path when wanted: login gating or a viewer-aware variant.
- **T-39-38:** the owner rule applies to every ship POI (extends AR-36-03 from shaft stops). While the map provably belongs to another location the ship-deck fields keep the ship's POIs; after an encounter on the ship hidden rooms keep their POIs off the BRIDGE ship map until revealed. Documented as P11.
- **T-39-39:** the GM console BRIDGE tab loses hidden-room ship POIs because `GmBridgeShipPanel` passes `isGM` false. A GM-only ship-deck read is a later change. Documented as P11.

Consequence of the vents decision, identical on the active deck: the flag is one flat value that a location switch does not reset, so ship vents ride whenever the GM's flag is on.

## Deviations from Plan

**1. [Rule 1 - Bug] `_map_ship_deck` no longer injects `current_deck: None`**
- **Found during:** Task 2 GREEN (my malformed-input test failed on `{'ship_deck_data': {}}`)
- **Issue:** the helper copied the old shaft-only filter's behaviour of writing `current_deck: None` when the key was missing, changing the input shape.
- **Fix:** transform `current_deck` only when the key exists.
- **Files modified:** core/encounter_shafts.py
- **Commit:** 0d2157a

**2. [Process] Task 2's tests ride in the RED commit, not the GREEN commit**
- The plan says the fix commit holds "the code, the tests and the schema doc". TDD requires the tests to land in the earlier RED commit (4b192bc); the GREEN commit (0d2157a) carries the code and the schema doc, which satisfies the Schema Sync acceptance criteria.

**Total deviations:** 1 auto-fixed (Rule 1), 1 process note. **Impact:** none on scope or behaviour.

## Authentication Gates

None.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or trust-boundary schema change; the plan only narrows what the existing payload carries.

## Next Phase Readiness

G-1 of 39-VERIFICATION.md is closed (Tasks 1 and 2 both committed). PARITY rows 17 to 21 (pending-user-decision) and the browser and device human items remain out of scope and unchanged.

## Self-Check: PASSED

- Files: core/encounter_shafts.py, core/payload_builder.py, core/tests/test_payload_builder.py, core/tests/test_deckplan_passthrough.py, docs/schemas/schema-encounters.md, .planning/PARITY.md all exist and carry the described changes.
- Commits 263cb28, 1a7acb6, 4b192bc, 0d2157a, 5bef01b are ancestors of HEAD.
- TDD gate: `test(39-16)` RED commits precede the `fix(39-16)` GREEN commits for both tasks.
