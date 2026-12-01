---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 03
subsystem: encounter-map
tags: [django, python, tdd, golden-vectors, shafts, fog, payload, schema-sync]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-01 ghost stop builder and hidden-room withholding; 36-02 validate_shafts, log helper, warn-once set"
provides:
  - "revealed_decks(decks, active_deck_id, visibility): the player-visible, copy-on-write view of a location"
  - "attach_ghost_shaft_pois gated by validate_shafts over the revealed view (a hidden stop never changes what a player receives)"
  - "location_data.map.shaft_continuations: sorted [{shaft, direction}] next to adjacent_decks, revealed stops only"
  - "all_deck_shaft_pois(decks) and api_encounter_all_decks decks[].poi: every drawable stop with its room (GM only)"
  - "core/tests/fixtures/shaft_continuation_vectors.json: 24 golden continuation cases shared with the TypeScript GM derivation (36-09)"
  - "_warn_once: shared bounded dedupe for log_shaft_issues and the malformed-neighbour warning"
affects: [36-04, 36-06, 36-09, 36-10]

actuals:
  tokens: 15020
  tasks: 3
  commits: 5

tech-stack:
  added: []
  patterns:
    - "validity verdicts computed over a revealed view, so fog is applied before validation, never after"
    - "golden JSON vectors with an audience field (both|server) so one file holds a shared rule and server-only rules"
    - "copy-on-write view function returning the same objects for anything it does not change"

key-files:
  created:
    - core/tests/fixtures/shaft_continuation_vectors.json
  modified:
    - core/encounter_shafts.py
    - core/payload_builder.py
    - core/views/encounter.py
    - core/tests/test_payload_builder.py
    - core/tests/test_encounter_shafts.py
    - core/tests/test_deckplan_passthrough.py
    - docs/schemas/schema-encounters.md

key-decisions:
  - "The ghost gate is validate_shafts over revealed_decks; the full-location validate_shafts keeps serving the loader warning, the repo test, the editor strip and the GM listing (recorded player/GM validity split)"
  - "revealed_decks exempts the ACTIVE deck from the colliding-room rule (D-22 is a ghost rule), but not from the hidden-room rule"
  - "shaft_continuations takes its window membership from select_adjacent_decks, so the continuation window cannot drift from the ghost window; the level sort is repeated only to give stops a direction"
  - "all_deck_shaft_pois drops colliding-room stops AFTER validation, so a shaft that loses a stop to a collision is still listed with its remaining stops (the GM sees what is drawable, not what is a perfect shaft)"
  - "The malformed-neighbour warning is once per process per deck id, through the same bounded set as log_shaft_issues"

patterns-established:
  - "Invariance pin: compare the WHOLE response against the response built with the hidden stop deleted, ship-deck fields included"
  - "Mutation check of a pin: swap the gate for the naive full-location call and confirm the invariance tests fail"

requirements-completed: [D-07, D-13, D-16]

coverage:
  - id: D1
    description: "A hidden stop of any authoring shape (misaligned, positionless deck-level, duplicate, other kind, lone partner, non-string shaft) changes no byte of the whole player response, ship-deck fields included (D-13, T-36-19, T-36-20)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShaftContinuationPayloadTests (W12, W13, W14, W8)"
        status: pass
    human_judgment: false
  - id: D2
    description: "shaft_continuations lists a shaft only when two revealed stops lie in the window and one beyond an edge, with exactly {shaft, direction}, sorted, absent when empty (D-07, T-36-06)"
    requirement: "D-07"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShaftContinuationPayloadTests (W1-W7, W9)"
        status: pass
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftContinuationVectorTests (24 golden cases)"
        status: pass
    human_judgment: false
  - id: D3
    description: "The GM all-decks listing carries every drawable stop with its room, ignores visibility, drops colliding rooms and invalid shafts, and the player ghost stop has no room (D-16, T-36-07)"
    requirement: "D-16"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_passthrough.py#ApiEncounterAllDecksShaftPoiTests (G1-G6)"
        status: pass
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#AllDeckShaftPoisTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "api_encounter_map_data stays an unfiltered GM read path so the GM map can dim hidden-room stops (T-36-21)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_passthrough.py#ApiEncounterMapDataShaftPinTests (G7)"
        status: pass
    human_judgment: false
  - id: D5
    description: "A malformed neighbouring deck loses only its own poi and its warning is written once (T-36-08)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "core/tests/test_payload_builder.py#ShaftContinuationPayloadTests (W11)"
        status: pass
    human_judgment: false

duration: ~15min
completed: 2026-11-23
status: complete
plan_head_before: 1488e42b44b0bea0da4508714f7ea0908333b13c
plan_head_after: ec152ca89193abe5b1971f172caaa2871b94a0cc
commits: 5
---

# Phase 36 Plan 03: Server Wire Hardening Summary

**Ghost stops are now gated by `validate_shafts` over the revealed view only, so a hidden stop of any authoring shape cannot change a byte of the player response; a revealed-only `shaft_continuations` list signals shafts that run past the window, one golden file pins that rule for Python and the TypeScript GM derivation, and the all-decks listing gives the GM every drawable stop with its room.**

## Performance

- **Duration:** about 15 min (start time was not captured; estimated from the commit times)
- **Tasks:** 3 (each RED then GREEN, Task 2 a pin-only commit)
- **Files modified:** 8 (1 created, 7 modified)
- **Verification:** `manage.py test core` 315 tests OK (3 skipped, pre-existing); `data/test_stub.md` removed afterwards. No frontend file changed, so vitest and typecheck were not re-run. `ruff` is not installed in this checkout (same as 36-02).

## Accomplishments

- `revealed_decks` drops shaft-bearing POIs of hidden rooms (everywhere) and of colliding rooms (ghost decks only) from the deck-level and room-level lists, as a new list that shares every untouched object with the input.
- `attach_ghost_shaft_pois(ghosts, decks, visibility, active_deck_id)` sends only shafts in `validate_shafts(revealed_decks(...))['shafts']`; `ghost_shaft_pois` gained `allowed`.
- `shaft_continuations` computes `[{shaft, direction}]` from the same revealed report; window membership comes from `select_adjacent_decks`; the payload adds the key only when non-empty and only inside the `adjacent_decks` branch.
- `all_deck_shaft_pois` and `decks[].poi` on `api_encounter_all_decks`; comments at both public endpoints record the accepted exposure.
- Schema Sync done in the same commits as the keys: `shaft_continuations` row in the GREEN of Task 1, `decks[].poi` row in the GREEN of Task 3.

## Final wire contract

Player payload, `location_data.map` (no `room` anywhere under `adjacent_decks`):

```json
{
  "adjacent_decks": [{"id": "d4", "...": "...", "poi": [{"shaft": "S", "icon": "ladder", "position": {"x": 2, "y": 2}}]}],
  "shaft_continuations": [{"shaft": "S", "direction": "up"}]
}
```

GM listing `GET /api/encounter-map/<slug>/all-decks/`, per deck:

```json
{"id": "lo", "...": "...", "poi": [{"shaft": "L", "icon": "ladder", "position": {"x": 2, "y": 2}, "room": "lo_room"}]}
```

`poi` is always present on the listing (`[]` for a stopless deck); `room` appears only when the stop has one.

## Continuation vector case names (36-09 reads `core/tests/fixtures/shaft_continuation_vectors.json`)

File shape: `{"version": 1, "radius": 2, "cases": [{"name", "audience", "active", "visibility", "decks": [{"id", "level", "rooms": [ids], "stops": [{"shaft", "room", "x"?, "y"?}]}], "expect": [{"shaft", "direction"}]}]}`. All 24 cases were **green on arrival** (the rule was built and tested in the Task 1 feat commit; expectations were derived by hand from the D-07 rule, never generated).

- `both` (16, empty visibility, no collisions; the TypeScript `gmShaftContinuations` must match): `up-one-beyond-top`, `far-stop-inside-window`, `down-one-beyond-bottom`, `no-in-window-stop`, `one-in-window-stop-only`, `both-directions-sorted`, `two-shafts-sorted-by-id`, `active-at-bottom-edge`, `active-at-top-edge`, `unknown-active-deck`, `single-deck-location`, `list-order-shuffled`, `levels-not-consecutive`, `shaft-on-every-deck`, `window-fully-covered`, `pass-through-gap-in-window`.
- `server` (8, Python only): `hidden-beyond-stop`, `hidden-in-window-stop`, `colliding-beyond-stop`, `misaligned-revealed-beyond-stop`, `hidden-misaligned-stop-does-not-suppress`, `hidden-active-stop`, `colliding-active-stop-still-counts`, `explicit-true-visibility-is-visible`.

Parity notes for 36-09: the window is counted in DECKS in level order (`levels-not-consecutive`), list order is irrelevant (`list-order-shuffled`), a shaft with a deck gap is still one shaft (`pass-through-gap-in-window`), `single-deck-location` has one stop so the shaft is invalid (single-stop) and yields `[]` either way.

## Task Commits

1. **Task 1: revealed-stops gate and shaft_continuations** - RED `2d423e1` (test), GREEN `48603ef` (feat)
2. **Task 2: golden continuation vectors** - pin `693642b` (test)
3. **Task 3: GM feed** - RED `165317a` (test), GREEN `ec152ca` (feat)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `2d423e1` test(36-03) | `48603ef` feat(36-03) | `RED_EVIDENCE_OK` for `ShaftContinuationPayloadTests.test_a_revealed_stop_beyond_the_top_of_the_window_signals_up` (the key was absent: `KeyError: 'shaft_continuations'`) and `ShaftContinuationTests.test_continuation_up_down_and_sorting` (`[]` from the stub). Semantic assessment: the targets ran and failed on the planned key and list, not on import, syntax or fixture faults. |
| 2 | `693642b` test(36-03), pin only | - | No GREEN commit by design: the plan says the rule was built in Task 1 and the vectors pin it. 24 of 24 cases passed on arrival; no case was weakened, skipped or edited after authoring. |
| 3 | `165317a` test(36-03) | `ec152ca` feat(36-03) | `RED_EVIDENCE_OK` for `ApiEncounterAllDecksShaftPoiTests.test_each_deck_lists_its_stop_with_the_authored_room` (`None != [stop]`, the `poi` key was absent) and `AllDeckShaftPoisTests.test_each_deck_lists_its_stops_with_the_room` (`{}` from the stub). |

Tests green on arrival, by design: in Task 1, W2, W4, W6, W7 (negative expectations that the stub also satisfied) and W12, W13, W14 (invariance pins: before the gate existed nothing was validated, so hidden stops trivially changed nothing); in Task 3, G7 (it pins the existing unfiltered endpoint). The W12 and W13 pins were then **mutation-checked**: replacing the gate's `revealed_decks(...)` input with the full deck list made 11 tests fail (W12, ten of the twelve W13 subtests, W14), so they genuinely guard T-36-19. No REFACTOR commit was needed: the plan's refactor concern (window arithmetic duplicated from `select_adjacent_decks`) was handled in the GREEN by reusing `select_adjacent_decks` for window membership, with a nine-deck parity test pinning the two together. RED records live under `.gsd/tdd-evidence/36-03/` (self-ignoring, not committed).

## Files Created/Modified

- `core/encounter_shafts.py` - `revealed_decks`, `shaft_continuations`, `all_deck_shaft_pois`, `_warn_once`, `_without_shaft_pois`; `attach_ghost_shaft_pois` and `ghost_shaft_pois` take the gate
- `core/payload_builder.py` - gate call with `current_deck_id`, `shaft_continuations` key
- `core/views/encounter.py` - `decks[].poi`, accepted-exposure comments (T-36-07, T-36-21)
- `core/tests/test_payload_builder.py` - `ShaftContinuationPayloadTests` (W1-W14), helpers `_stop`, `_stack_plan`, `_ship_encounter_response`
- `core/tests/test_encounter_shafts.py` - `RevealedDecksTests`, `ShaftContinuationTests`, `ShaftContinuationVectorTests`, `AllDeckShaftPoisTests`
- `core/tests/test_deckplan_passthrough.py` - `ApiEncounterAllDecksShaftPoiTests` (G1-G6), `ApiEncounterMapDataShaftPinTests` (G7)
- `core/tests/fixtures/shaft_continuation_vectors.json` - 24 golden cases
- `docs/schemas/schema-encounters.md` - rows `shaft_continuations` and `decks[].poi`

## Decisions Made

See `key-decisions` above. Two worth carrying forward: the player/GM validity split (a hidden misaligned stop makes the GM listing draw nothing for that shaft while players still see the aligned revealed pair; the loader warning, editor strip and repo test report the authoring error) and the GM listing keeping a shaft whose other stops were dropped for collisions.

## Deviations from Plan

None - plan executed exactly as written.

Plan-adjacent choices (no rule triggered):

- **Whole-response helper reuses one data directory.** `_ship_encounter_response` builds both responses against the same temp data dir (fresh `PayloadBuilder` and a swapped deckplan each call) instead of two separate loaders, because `location_data.directory` embeds the temp path and two loaders could never compare equal. Caches are fresh per builder, so the comparison is the same one the plan describes.
- **Extra cases and tests beyond the minimum:** 24 vectors (plan minimum 22) including `colliding-active-stop-still-counts` and `explicit-true-visibility-is-visible`; `RevealedDecksTests`, a nine-deck window parity test against `select_adjacent_decks`, and `AllDeckShaftPoisTests`.
- **`_valid_decks` is imported from `encounter_utils`** (a module-private helper) as the plan's read_first directs; it keeps the "valid deck" definition in one place.

**Total deviations:** 0.

## Accepted Exposure Note (T-36-07, T-36-21)

Recorded, user-approved 2026-11-23 as part of the Phase 35 D-17 deferral, and not a new class of disclosure:

- **T-36-07 / AR-35-01 extended to stop data.** The public, unauthenticated all-decks endpoint already returns every room (hidden ones included) and the visibility map. `decks[].poi` adds stop positions and room ids to that accepted exposure. `room` is on this listing only; test G6 pins that the player wire has none.
- **T-36-21 extended to `shaft` keys.** The public `api_encounter_map_data` returns every POI of every room of the active deck, hidden rooms included, and since 36-01 those POIs carry `shaft`. The GM tactical map needs them to dim hidden stops (D-13, UI-SPEC Open Decision 3). Test G7 pins that the endpoint stays unfiltered. The guarded surface is the player SSE payload (T-36-18, T-36-20), which tests W12 and W13 pin.
- A future access-control fix for both public endpoints is the Phase 35 D-17 backlog item.

## Known Deferred Items

- Phase 35 D-17 stays deferred: hidden-room POIs that are not shaft stops still reach players, unchanged by this plan.
- Client consumers of `shaft_continuations` and `decks[].poi` (types, model, GM derivation, clipped-end drawing) belong to 36-06, 36-09 and 36-10; the Shafts schema section with P6 belongs to 36-04.

## Issues Encountered

None.

## Known Stubs

None. The RED-phase stubs (`revealed_decks`, `shaft_continuations`, `all_deck_shaft_pois`) were replaced in the GREEN commits.

## Threat Flags

None. The only new surfaces are the planned subjects of T-36-06, T-36-07, T-36-19 and T-36-21 in the plan's threat model.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 36-04 (loader call to `log_shaft_issues`, repo test over authored data, Shafts schema section and P6; it edits `schema-encounters.md` after this plan, as ordered). 36-06 and 36-10 can read `adjacent_decks[].poi` and `shaft_continuations`; 36-09 reads `shaft_continuation_vectors.json` (the `both` cases) and `decks[].poi`.

## Self-Check: PASSED

- Created file exists: `core/tests/fixtures/shaft_continuation_vectors.json`; modified files exist and are exercised by the passing suite.
- Commits `2d423e1`, `48603ef`, `693642b`, `165317a`, `ec152ca` are ancestors of HEAD (`git rev-list --count 1488e42..HEAD` prints 5).
- Plan acceptance greps pass: one `def shaft_continuations`, 3 `shaft_continuations` in `payload_builder.py`, one `class ShaftContinuationPayloadTests`, one `def _warn_once`, one `def revealed_decks`, one `attach_ghost_shaft_pois(adjacent, decks, visibility, current_deck_id)`, `T-36-19` 3 and `T-36-20` 4 occurrences in `test_payload_builder.py`, `whole response` 2, one `class ShaftContinuationVectorTests`, one `hidden-misaligned-stop-does-not-suppress` in the fixture, 24 uniquely named vectors (16 both, 8 server), `all_deck_shaft_pois` twice in `views/encounter.py`, one `def all_deck_shaft_pois`, one `class ApiEncounterMapDataShaftPinTests`, `T-36-21` once in `views/encounter.py`, `decks[].poi` once in the schema doc; the Task 1 and Task 3 GREEN commits each list the schema doc with the code file.
- `manage.py test core` exits 0 (315 tests).

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
