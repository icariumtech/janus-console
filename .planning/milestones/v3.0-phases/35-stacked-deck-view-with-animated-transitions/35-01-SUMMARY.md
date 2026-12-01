---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 01
subsystem: ui
tags: [django, react, svg, encounter-map, iso, ghost-decks, fog-of-war, tdd, tracer]
requires:
  - phase: 34-gm-controlled-projection-and-iso-rotation
    provides: "iso projection, displayed orientation, MapView seam and buildProjection used by the ghost layer"
provides:
  - "build_adjacent_decks: level-ordered +/-2 neighbour selection, explicit-False fog drop, nested key allowlist, D-22 colliding-id drop"
  - "location_data.map.adjacent_decks (encounter locations only) and location_data.map.colliding_room_ids (sorted ids authored on sent decks, hidden ids omitted)"
  - "GhostDeck / GhostRoom / DeckStackInput types and the pure deckStack model (stackLayers, ghostOpacity, stackStepY, slotOffsetY, deckStackFromPayload)"
  - "GhostDeckLayer: inert iso-only ghost layer (hull, floors, walls) mounted by EncounterMapRenderer from EncounterMapDisplay's deckStack prop"
affects: [35-02, 35-03, 35-04, 35-05, 35-06, 35-07, 35-08, 35-09]
status: complete
commits: 4
plan_head_before: 90b926a2a6f2fcaf51673e260a2089c983b3f225
plan_head_after: 3406a319d813fcfd39829736e15ab862aae9a118
actuals:
  tokens: 11400
  tasks: 2
  commits: 4
tech-stack:
  added: []
  patterns:
    - "Server-side allowlist by explicit key copying at every nesting depth for any new player-facing data"
    - "Pure stack model (no React/GSAP) with a single flip point STACK_Y_DIRECTION"
    - "Payload-shaped DOM tracer test: EncounterMapDisplay mounted with an SSE-shaped locationData"
key-files:
  created:
    - src/components/domain/encounter/geometry/deckStack.ts
    - src/components/domain/encounter/renderer/GhostDeckLayer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx
  modified:
    - core/encounter_utils.py
    - core/payload_builder.py
    - core/tests/test_payload_builder.py
    - src/types/encounterMap.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/EncounterMapDisplay.tsx
key-decisions:
  - "A ghost room is dropped exactly when its visibility is explicitly False (D-18), matching the client predicate roomVisibility[id] !== false"
  - "D-22 colliding-id drop is location-wide on the server, but the player wire list is window-scoped to ids authored on the decks the payload sends"
  - "adjacent_decks is emitted only inside _add_encounter_location; ship_deck_* maps stay single-deck (D-21)"
  - "Ghost transform and opacity are React props on the ghost root until 35-08 moves them to GSAP"
requirements-completed: [D-01, D-03, D-04, D-06, D-08, D-15, D-17, D-18, D-21, D-22]
coverage:
  - id: D1
    description: "Server builds fog-filtered, level-ordered, allowlisted adjacent_decks inside location_data.map for encounter locations"
    requirement: "D-01, D-06, D-08, D-18"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#AdjacentDecksPayloadTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "D-22 colliding room ids dropped from every ghost deck; colliding_room_ids wire list scoped to sent decks with hidden ids omitted"
    requirement: "D-22, D-08, D-17"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#test_wire_list_excludes_ids_that_live_only_on_out_of_window_decks"
        status: pass
    human_judgment: false
  - id: D3
    description: "In iso the player terminal draws the neighbouring deck as one inert, faded ghost layer (hull, floors, walls); top-down and map-without-adjacent_decks draw none"
    requirement: "D-03, D-04, D-15, D-21"
    verification:
      - kind: integration
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "Visual fidelity of the ghost stack (offset, 0.5 opacity ramp, paint order) on real hardware"
    verification: []
    human_judgment: true
    rationale: "Opacity ramp and step are tuned in UAT (D-02); no test asserts aesthetic adequacy"
duration: 8min
completed: 2026-10-29
---

# Phase 35 Plan 01: Ghost Deck Tracer Summary

**A multi-deck location in iso now shows its neighbouring deck as one faded, inert ghost layer on the player terminal, fed by a fog-filtered, allowlisted `adjacent_decks` payload key with a D-22 colliding-id drop and a window-scoped `colliding_room_ids` wire list.**

## Performance

- **Duration:** ~8 min
- **Completed:** 2026-10-29
- **Tasks:** 2 (Task 1 tracer, Task 2 server hardening)
- **Files modified:** 9 (6 modified, 3 created)

## Accomplishments

- Server: `select_adjacent_decks` / `build_adjacent_decks` pick up to 2 decks below and 2 above the active deck by level order (gaps in level numbers still yield neighbours), drop rooms whose visibility is explicitly False, and build ghosts by explicit key copying (deck, room, rect, circle and hull level).
- Server D-22: `colliding_room_ids(decks)` drops any room id that appears on more than one deck from every ghost; `wire_colliding_room_ids` emits the sorted list of such ids that are authored on a sent deck (active deck plus emitted neighbours), minus explicitly hidden ids.
- Client: `GhostDeckLayer` draws merged hull, floors and walls only, with `pointer-events` none, `aria-hidden`, no handlers and no `id` attributes. `EncounterMapRenderer` mounts ghosts only under iso, painted farthest first, offset one stack step per slot (higher level drawn higher) and faded 0.5 / 0.25.
- `deckStackFromPayload` turns `location_data.map` into the renderer's `deckStack` prop and maps `colliding_room_ids` to `DeckStackInput.collidingRoomIds` (a Set; 35-04 pins it, 35-09 consumes it).
- Malformed adjacent data degrades to the active deck alone: bad decks and rooms are skipped; an unexpected error logs a WARNING on `core.encounter_utils` and omits the key.

## Task Commits

1. Task 1 RED: `fed1cf7` test(35-01) failing Django + vitest tracer tests
2. Task 1 GREEN: `f7702fa` feat(35-01) tracer, payload to inert iso ghost layer
3. Task 2 RED: `624d01c` test(35-01) failing hardening tests
4. Task 2 GREEN: `3406a31` feat(35-01) nested allowlist, D-22 drop, wire list

## TDD Gate Compliance

RED evidence was validated with `gsd-tools check tdd-red-evidence` (`RED_EVIDENCE_OK`) before each GREEN.

- Task 1 RED: vitest (tap-flat) target "draws exactly one ghost layer ... in iso" failed 1 expected / 0 received; Django target `test_neighbours_follow_level_order_not_input_order` errored on the absent `adjacent_decks` key. Semantic assessment: both targets ran and failed on the planned assertion because nothing was implemented; `test_unknown_active_id_yields_no_neighbours` failed at its in-test import of `build_adjacent_decks` (imported inside the test, not at module top, so the module still loaded and the other tests produced valid RED).
- Task 1 guards (green on arrival, as designed): top-down renders zero ghosts; map without `adjacent_decks` renders zero ghosts (D-21); single-deck location has no `adjacent_decks` key.
- Task 2 RED: target `test_wire_list_names_collisions_authored_on_sent_decks` errored on the absent `colliding_room_ids` key; siblings failed for the intended reasons (probe key forwarded, helpers undefined, TypeError escaping `build()`).
- Task 2 Test D (`test_gaps_in_level_numbers_still_give_two_below_and_two_above`) was a **guard**, green on arrival, as the plan stated.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Guard non-dict room entries before the visibility check**
- **Found during:** Task 2 GREEN design
- **Issue:** The Task 1 `build_adjacent_decks` called `room.get('id')` before `ghost_room`, which raises AttributeError on a None or string room entry.
- **Fix:** Task 2 builds the ghost room first (returns None for non-dict or id-less rooms) and only then applies the collision and hidden checks.
- **Files modified:** core/encounter_utils.py
- **Commit:** 3406a31

**2. [Test shape] In-test import of `build_adjacent_decks`**
- The plan said to import it at module top; importing inside the test keeps the rest of the module loadable during RED so the unittest report is valid RED evidence rather than a load failure. No behavior difference.

**Total deviations:** 1 auto-fixed (Rule 1), 1 test-shape note. **Impact:** none on scope.

## Known deferred risks (D-17)

The no-leak rule was applied to the NEW adjacent-deck data only. Four pre-existing channels still send hidden-room geometry to players and are intentionally unchanged (T-35-03, accepted): (1) full `current_deck` on the active-view SSE stream, (2) the get-active-view endpoint, (3) `ship_deck_all_decks`, (4) the unauthenticated `/api/encounter-map/<slug>/` and `/all-decks/` endpoints. This is a known deferred risk and a backlog item. `normalize_deck_poi(current_deck)` in `payload_builder.py` is byte-identical.

## Stubs

- `src/components/domain/encounter/renderer/GhostDeckLayer.tsx`: the ghost root's `transform` (offset) and `opacity` are React-owned props. This is the tracer's deliberate stub; plan 35-08 moves ownership of both to GSAP without changing the layer structure. Recorded in `.planning/WINDOWS.md`.

## D-22 collision drop and the colliding-id wire list

- The server-path collision drop is a **user-approved interim safeguard** and a deliberate exception to D-18's exact-match rule: reveal state is one flat room-id map, so a shared id could let a reveal on one deck show a different room on another. It is **inert once ids are unique** (D-19 renames the repo data; the live data directory is renamed by hand) and is mirrored on the GM path by 35-06.
- `location_data.map.colliding_room_ids` is the supply for the exiting-ghost filter in 35-09: sorted strings, ids only, scoped to ids authored on the decks the payload sends, explicitly hidden ids omitted, and absent when empty or when there is no `adjacent_decks`.
- **Scope facts:** the server-side ghost DROP stays location-wide (a window room that collides with an out-of-window deck is still dropped from its ghost, and its id is listed because it is authored on a sent deck); only the wire list is window-scoped. The GM path (35-06) stays location-wide by recorded choice, because the GM is not a no-leak audience.
- **Accepted consequence (user):** an exiting previous-active deck whose collision partners are all outside the new window is not filtered by this list. That ghost is a previously-sent deck drawn from the displayed map, showing what the active deck showed a moment before under the same flat visibility predicate, so it exposes nothing new.

## Threat Flags

None beyond the plan's threat register (T-35-01, -02, -04, -05, -14 mitigated and tested; T-35-03 accepted).

## Verification

- `manage.py test core`: 202 tests OK (3 skipped, pre-existing); `core.tests.test_payload_builder` + `test_deckplan_passthrough`: 40 OK.
- `pnpm exec vitest run`: 444 tests passed (20 files), including the 5 ghostDecks tests.
- `pnpm run typecheck`: exit 0.
- Acceptance greps: `normalize_deck_poi(current_deck)` count 1; `def build_adjacent_decks` 1; `is False` in `is_room_hidden`; `STACK_Y_DIRECTION` 2 matches; `logging.getLogger` exactly one; `map_dict['colliding_room_ids']` exactly one.
- Tracer gate (auto mode): `<verify>` re-run end to end after Task 1, green, expanded to Task 2.

## Issues Encountered

Ruff is not installed in the project venv, so Python lint was not run; the Django suite and TypeScript compiler are green.

## Self-Check: PASSED

- Created files present: deckStack.ts, GhostDeckLayer.tsx, EncounterMapRenderer.ghostDecks.test.tsx (verified on disk).
- Commits fed1cf7, f7702fa, 624d01c, 3406a31 are ancestors of HEAD.
