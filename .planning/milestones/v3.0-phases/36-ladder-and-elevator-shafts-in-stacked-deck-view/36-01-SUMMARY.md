---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 01
subsystem: encounter-map
tags: [django, react, svg, iso-projection, payload-fog, tdd, shafts]

requires:
  - phase: 35-stacked-deck-view
    provides: ghost decks, adjacent_decks allowlist, room fog (D-18), colliding room ids (D-22), stack wrappers and rest values
provides:
  - "authored `shaft` carried by normalize_deck_poi on room-level POIs only"
  - "location_data.map.adjacent_decks[].poi: allowlisted {shaft, icon, position} ghost stops"
  - "hidden-room shaft stops withheld from current_deck, ship_deck_data and ship_deck_all_decks"
  - "owner-aware ship-deck visibility (visibility_owner_slug, ship_deck_visibility) and cached ship slug"
  - "pure shaft model (buildShaftModel, shaftFrame, restFrameValues) and inert ShaftLayer mounted in iso"
affects: [36-02, 36-03, 36-04, 36-05, 36-06, 36-07, 36-08, 36-09, 36-10]

actuals:
  tokens: 15350
  tasks: 3
  commits: 6

tech-stack:
  added: []
  patterns:
    - "ghost stops built key by key from an allowlist, never by copying an authored POI"
    - "copy-on-write withholding functions over cached loader dicts"
    - "SVG geometry written imperatively with setAttribute from a pure frame function, React renders no geometry props"

key-files:
  created:
    - core/encounter_shafts.py
    - src/components/domain/encounter/geometry/shaftGeometry.ts
    - src/components/domain/encounter/renderer/ShaftLayer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx
  modified:
    - core/encounter_utils.py
    - core/payload_builder.py
    - core/tests/test_payload_builder.py
    - src/types/encounterMap.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - docs/schemas/schema-encounters.md

key-decisions:
  - "Ghost stop wire shape is exactly {shaft, icon, position}; `room` exists only behind include_room, which no player path sets"
  - "Withholding removes shaft-bearing POIs of explicitly hidden rooms whole, from the flattened and the room-level lists; POIs without shaft are untouched (Phase 35 D-17 stays deferred)"
  - "Ship-deck fields use an owner rule (user amendment under D-13, approved 2026-11-22): the flat visibility map applies when it belongs to the ship or its owner is unknown (fail closed); location_data.map keeps the literal rule"
  - "ShaftLayer renders nodes with no points or opacity props; a layout effect writes them from shaftFrame, so 36-08 can drive the same writer from the stack timeline"
  - "DOM vocabulary fixed: data-shaft-layer, data-shaft-column, data-shaft-cap-solid, data-shaft-cap-outline; keys shaft|loKey|hiKey and shaft|layerKey"

patterns-established:
  - "Server allowlist builders live in core/encounter_shafts.py and import from encounter_utils, never the reverse"
  - "Per-request filtering of the shared ship-deck cache; the cache keeps the unfiltered deck"

requirements-completed: [D-01, D-06, D-08, D-09, D-10, D-13]

coverage:
  - id: D1
    description: "Authored `shaft` survives the normaliser and reaches players on the active deck and as an allowlisted ghost stop on the neighbour (D-01, D-13)"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#GhostShaftPoiTests (S1, S2, S3, P1, P3)"
        status: pass
    human_judgment: false
  - id: D2
    description: "A shaft stop in a hidden room appears nowhere in the player payload: neighbouring deck, active deck, ship_deck_data and ship_deck_all_decks (D-13, T-36-18, T-36-20)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ActiveDeckShaftFogTests (A1-A4), ShipDeckShaftFogTests (H1-H6)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Iso draws one shaft column, a solid cap at the neighbour stop and an outline cap at the active stop; top-down draws no shaft layer (D-09, D-10, D-14)"
    requirement: "D-09"
    verification:
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test C1, Test C2, Test C3"
        status: pass
    human_judgment: true
    rationale: "Column width, opacity 0.30 and cap look are UAT-tunable starting values (UI-SPEC); the visual result needs a human eye on the real map"
  - id: D4
    description: "The ShaftLayer is an inert sibling painted above the active deck (D-06, D-08)"
    requirement: "D-08"
    verification:
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx#Test C8"
        status: pass
    human_judgment: false

duration: 42min
completed: 2026-11-23
status: complete
plan_head_before: 073243d2765bea3be82d7d9f734f870b883307a1
plan_head_after: e62e10aea95e6d5f68d4cd989136879dbb3b9598
commits: 6
---

# Phase 36 Plan 01: Shaft Tracer Summary

**One authored ladder shaft travels from deckplan YAML through an allowlisted, fog-filtered player payload to an inert iso column with solid and outline diamond caps, and a hidden-room shaft stop appears nowhere in the payload, ship-deck fields included.**

## Performance

- **Duration:** 42 min
- **Tasks:** 3 (Task 1 tracer server half, Task 2 tracer client half, Task 3 ship-deck expansion)
- **Files modified:** 10 (4 created, 6 modified)
- **Verification:** `manage.py test core` 248 tests OK (3 skipped, pre-existing); `pnpm exec vitest run` 648 passed in 28 files (baseline 644 plus the 4 new renderer tests); `pnpm run typecheck` clean.

## Accomplishments

- Server: `core/encounter_shafts.py` holds the icon kinds, the `{shaft, icon, position}` allowlist, `attach_ghost_shaft_pois`, `withhold_hidden_shaft_pois` and the ship-deck owner rule; `normalize_deck_poi` carries `shaft` only when authored, so every existing POI keeps its exact key set.
- Payload: `location_data.map.adjacent_decks[].poi` appears only when a neighbour has stops; `current_deck` is built through the withholding filter; `ship_deck_data` and `ship_deck_all_decks` are a per-request, copy-on-write filtered view of the unfiltered cached deck, gated by `ship_deck_visibility(state, ship_slug, visibility)` with a 30 second cached, fail-closed ship slug.
- Client: `PoiData.shaft`, `GhostPoi`, `GhostDeck.poi`; the pure model `buildShaftModel`/`shaftFrame`/`restFrameValues`; the memoised `ShaftLayer` that writes `points`, `fill-opacity` and `stroke-opacity` imperatively; mounted last in the fixed rotation group, iso with a stack only.
- Schema Sync done in the same commit as the normaliser change: the `shaft` row of the POI Fields table and the read-only "Server-built stacked-view fields" note holding the `adjacent_decks[].poi` row.

## Task Commits

1. **Task 1 (tracer, server half)** - RED `ef808cc` (test), GREEN `e0228c5` (feat)
2. **Task 2 (tracer, client half)** - RED `1fc57ea` (test), GREEN `0cf8876` (feat)
3. **Task 3 (ship-deck fields)** - RED `3030239` (test), GREEN `e62e10a` (feat)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `ef808cc` test(36-01) | `e0228c5` feat(36-01) | `RED_EVIDENCE_OK` for S1: the target ran and failed on `0 != 1`, no POI carried `shaft`. Seven of the nine new tests failed on planned assertions (S2 and A3 are regression pins that already held at HEAD, by design). |
| 2 | `1fc57ea` test(36-01) | `0cf8876` feat(36-01) | `RED_EVIDENCE_OK` (vitest TAP) for C1: no `[data-shaft-column]` mounted. C1, C2 and C8 failed; C3 (top-down mounts nothing) is a regression pin that already held. |
| 3 | `3030239` test(36-01) | `e62e10a` feat(36-01) | `RED_EVIDENCE_OK` for H1: `secret_lift` present in the ship fields. H1, H2, H5 (withheld rows) and H6 failed; H3, H4 and the H5 kept rows already held at HEAD, by design. |

No REFACTOR commit was needed. The RED records live under `.gsd/tdd-evidence/36-01/` (self-ignoring, not committed). Tracer gate: auto mode is active, so after Task 1 the server verify was re-run end to end (75 tests OK) before the expansion; it passed and the client half was built on it.

## Files Created/Modified

- `core/encounter_shafts.py` - shaft kinds, ghost stop allowlist, `attach_ghost_shaft_pois`, `withhold_hidden_shaft_pois`, `visibility_owner_slug`, `ship_deck_visibility`, `withhold_ship_deck_shaft_pois`
- `core/encounter_utils.py` - `normalize_deck_poi` carries `shaft` when authored
- `core/payload_builder.py` - ghost stops, active-deck withholding, `_get_ship_slug`, per-request filtered ship-deck merge
- `core/tests/test_payload_builder.py` - `GhostShaftPoiTests`, `ActiveDeckShaftFogTests`, `ShipDeckShaftFogTests`, helpers `_ship_plan` and `_loader_with_ship_deck`, `FakeLoader.ship_status`
- `docs/schemas/schema-encounters.md` - `shaft` row and the server-built `adjacent_decks[].poi` note
- `src/types/encounterMap.ts` - `PoiData.shaft`, `GhostPoi`, `GhostDeck.poi`
- `src/components/domain/encounter/geometry/shaftGeometry.ts` - pure model, frame maths, rest values
- `src/components/domain/encounter/renderer/ShaftLayer.tsx` - inert layer, imperative writer
- `src/components/domain/encounter/EncounterMapRenderer.tsx` - shaft inputs, model, rest values and the `ShaftLayer` mount
- `src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` - tests C1, C2, C3, C8

## Decisions Made

- Ship-deck owner rule recorded as the **user-approved amendment under D-13 (2026-11-22)**: `encounter_room_visibility` is one flat map keyed by room id with no location key, `api_switch_view` replaces it with every room id of the newly selected ENCOUNTER location set to False, the campaign ship is itself selectable as an encounter location, and 14 room ids are shared between repo deckplans (`bridge`, `corridor_3`, others). The map therefore applies to the ship-deck fields when it belongs to the ship (active ENCOUNTER location, else the last recorded `encounter_view_location_slug`, equals the ship slug) or when its owner cannot be established (fail closed). `location_data.map` keeps the literal rule with no owner exception. Two accepted consequences, both user-approved:
  1. Morrigan shaft stops on room ids shared with another location are sent to players in the ship-deck fields during encounters at that other location.
  2. While the GM keeps a ship room hidden during an encounter on the ship, a shaft-bearing POI in that room is absent from the BRIDGE ship map data until the room is revealed; POIs without `shaft` are unchanged.
- The ghost stop and the `shaft` field are the costly-to-reverse shapes (D-01, D-13); the DOM vocabulary and the `shaft|loKey|hiKey` / `shaft|layerKey` keys are now fixed for plans 02 to 10.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Test H3 row "map without hid" hid a different shaft room**
- **Found during:** Task 3 (GREEN run)
- **Issue:** The row used `{'open': False}`, which correctly withholds the `open_lift` stop in the `open` room, so the "equals the unfiltered build" assertion could not hold. The test, not the implementation, was wrong.
- **Fix:** The row now uses `{'nowhere': False}`, a non-empty map that names no room with a stop, which is what "a map that does not name hid" was meant to pin.
- **Files modified:** `core/tests/test_payload_builder.py`
- **Committed in:** `e62e10a`

### Plan-adjacent choices (no rule triggered)

- `build()` reads the ship slug only when the visibility map is non-empty (`ship_deck_visibility` returns an empty map for an empty one anyway), so a request with no fog does no extra `ship.yaml` read. Behaviour is identical; the slug cache test H6 therefore drives it with a hidden-room map.
- `shaftLayerInputs` is declared as `const shaftLayerInputs: ShaftLayerInput[] = useMemo(...)` rather than `useMemo<ShaftLayerInput[]>`, so the plan's `grep -c "<ShaftLayer"` acceptance check counts only the JSX mount.
- Environment, not committed: `.venv` and `node_modules` were symlinked from the main checkout into the worktree (both git-ignored) and `SECRET_KEY` was set for the test commands.

**Total deviations:** 1 auto-fixed (Rule 1, test authoring). **Impact:** none on shipped behaviour.

## Known Deferred Items

- **Phase 35 D-17 stays deferred:** hidden-room POIs that are NOT shaft stops still reach players, in `current_deck`, in `location_data.map` and in the ship-deck fields, exactly as before. This plan neither widens nor narrows that exposure (pinned by tests A3 and H3).
- Tracer scope boundary (delivered later, not dropped): the layer writes its rest frame only, so a deck-switch slide does not yet move shafts (36-08); exiting layers carry no stops (the displayed active deck converted to a ghost has no `poi`), so a shaft touching a sliding-out layer is hidden until 36-08 and 36-10; alignment, mixed-kind and malformed-position rules and the revealed-stops gate arrive with 36-02, 36-03 and 36-06; the GM mounts with 36-09. The public map and all-decks endpoints keep every stop (accepted exposure T-36-21, owned by 36-03).

## Issues Encountered

None. The agent sandbox refused compound git commands, so commits and checks were issued as plain separate commands.

## Threat Flags

None. The only new surface is the server-built `adjacent_decks[].poi` stop, which is the planned subject of T-36-01 and T-36-02 and is covered by the threat register.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 36-02 (the full rule set and the ghost collision, kind and empty-key pins): `shaft_kind`, `ghost_shaft_pois(..., include_room)`, `attach_ghost_shaft_pois` and the client `buildShaftModel` input types are in place and the `local kind helper` in `shaftGeometry.ts` is marked for replacement by the shaftRules export. STATE.md and ROADMAP.md were not touched (the orchestrator owns them).

## Self-Check: PASSED

- Created files exist: `core/encounter_shafts.py`, `shaftGeometry.ts`, `ShaftLayer.tsx`, `EncounterMapRenderer.shafts.test.tsx` (verified present and exercised by the passing suites above).
- Commits `ef808cc`, `e0228c5`, `1fc57ea`, `0cf8876`, `3030239`, `e62e10a` are ancestors of HEAD (`git log` range from the plan base lists all six).
- Plan acceptance greps pass: one `shaft` POI row and `adjacent_decks[].poi` in the schema doc, `GHOST_DECK_KEYS` allows `poi`, `def test_` count 72 (at least 71), `<ShaftLayer` count 1, no unfiltered `response.update(ship_deck)`.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
