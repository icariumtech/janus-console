---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 11
subsystem: encounter-fog
tags: [django, active-view-state, fog-of-war, ship-deck, gap-closure, tdd]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "owner rule and withhold_ship_deck_shaft_pois (36-01), SwitchViewDefaultViewTests harness (Phase 34)"
provides:
  - "Explicit internal state key encounter_visibility_owner_slug naming the location whose rooms the flat visibility map holds"
  - "WR-01 / T-36-20 closed: a ship encounter followed by a deckless switch no longer unfilters the ship-deck fields"
  - "ShipOwnerNavigationTests (O1 to O8, O12, O13) plus O9, O10, O11 key-hygiene tests"
affects: [36-12, 36-14, 36-19]
actuals:
  tokens: 5200
  tasks: 3
  commits: 5
plan_head_before: 9120728c78887d47f09b279c58fa763033df133e
plan_head_after: 45f6d8f73ffa930963d166be348c625f99cc5bbb
tech-stack:
  added: []
  patterns:
    - "A fail-closed owner key kept in step with every write that replaces the map: the view switch names the owner, the room-visibility POST clears it, the single-room toggle leaves it alone"
key-files:
  created: []
  modified:
    - core/active_view_store.py
    - core/views/navigation.py
    - core/encounter_shafts.py
    - core/encounter_state.py
    - core/tests/test_encounter_view_state.py
    - core/tests/test_payload_builder.py
    - core/tests/test_active_view_store.py
    - .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-SECURITY.md
    - .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-REVIEW-DISPOSITION.md
    - .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-CONTEXT.md
key-decisions:
  - "The owner of the flat room visibility map moves to its own key, encounter_visibility_owner_slug; encounter_view_location_slug keeps its single default-view meaning (D-16 of Phase 34 untouched)"
  - "set_room_visibility (room-visibility POST) clears the owner in the same atomic state write, so after a POST the ship-deck fields follow the posted map (stricter than AR-36-03 consequence 1, never looser)"
  - "36-SECURITY threats_open is 11, not 0: 30 threats declared by plans 36-11 to 36-19 have no register row yet and 11 are blocking-severity; deferral keys record the count and ids until the next /gsd-secure-phase audit"
requirements-completed: [D-13]
coverage:
  - id: D1
    description: "Ship encounter then a switch to a deckless ENCOUNTER location sends zero hidden-room shaft stops in the ship-deck fields"
    requirement: "D-13"
    verification:
      - kind: integration
        ref: "core/tests/test_encounter_view_state.py#ShipOwnerNavigationTests.test_ship_then_deckless_switch_still_withholds_hidden_ship_stops"
        status: pass
    human_judgment: false
  - id: D2
    description: "Every writer that replaces the visibility map keeps the owner key describing it or clears it (view switch, room-visibility POST); toggle leaves it; missing and hostile owner values fail closed"
    requirement: "D-13"
    verification:
      - kind: integration
        ref: "core/tests/test_encounter_view_state.py#ShipOwnerNavigationTests (O3 to O8, O12, O13)"
        status: pass
      - kind: unit
        ref: "core/tests/test_payload_builder.py#test_hostile_owner_values_fail_closed, core/tests/test_active_view_store.py (O11)"
        status: pass
    human_judgment: false
  - id: D3
    description: "T-36-20 closed in 36-SECURITY, WR-01 fixed in 36-REVIEW-DISPOSITION, clarification recorded in 36-CONTEXT"
    requirement: "D-13"
    verification: []
    human_judgment: true
    rationale: "Planning records; verified by grep gates and manual read, no test asserts them"
duration: 15min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 11: Ship-deck owner survives a deckless switch Summary

**An explicit `encounter_visibility_owner_slug` state key, written by the view switch and cleared by the room-visibility POST, replaces the where-the-GM-is-looking guess as the owner of the flat room visibility map, closing WR-01 (T-36-20).**

## Performance

- **Duration:** about 15 min
- **Tasks:** 3 (1 tracer, 2 auto), all TDD where flagged
- **Files modified:** 10

## Accomplishments

- WR-01 reproduced then fixed with the real `api_switch_view` and the real `PayloadBuilder` on the repo-shaped ship fixture. Hidden-room shaft stops in the ship-deck fields after ship then deckless: **10 before the fix, 0 after** (O1; the control assertion straight after the ship switch was already 0).
- Root cause refined as the plan stated: the old `visibility_owner_slug` let the active ENCOUNTER location win over the marker, and after the switch the deckless location IS the active location, so fixing the marker alone would still have returned `{}`. The owner now lives in one dedicated key read alone.
- `encounter_view_location_slug` is untouched: all ten `SwitchViewDefaultViewTests` pass unmodified (diff vs base on `test_encounter_view_state.py` removes exactly one line, the extended `core.tests.test_payload_builder` import).
- `set_room_visibility` clears the owner in the same `_sync` call that replaces the map (O12 case b: a stale owner `other` previously sent the ship's hidden stops). `toggle_room` is unchanged (O13).
- Records: T-36-20 closed (O1 to O13), WR-01 fixed (plan 36-11), IN-01 to IN-03 point at 36-12, D-13 clarification line added to 36-CONTEXT.

## Task Commits

1. **Task 1 RED** - `5ec40b4` test(36-11): O1 and O2
2. **Task 1 GREEN** - `038a917` feat(36-11): owner key in store, navigation and `visibility_owner_slug`; H5 and `_bridge` onto the new key
3. **Task 2 tests** - `8a5df27` test(36-11): O3 to O13 (O12 failing)
4. **Task 2 GREEN** - `d28ab16` feat(36-11): `set_room_visibility` clears the owner
5. **Task 3** - `45f6d8f` docs(36-11): SECURITY, REVIEW-DISPOSITION, CONTEXT

Base marker (Step 0, `gsd-36-11-base`): `9120728c78887d47f09b279c58fa763033df133e`. Marker removed after the SUMMARY.

## TDD Gate Compliance

- **Task 1 (tracer):** RED `5ec40b4` test(36-11) failed for the planned reasons (O1: 10 shaft stops present in the ship-deck fields after the deckless switch; O2: `KeyError: 'encounter_visibility_owner_slug'`). GREEN `038a917` feat(36-11); full module run 118 tests OK. Tracer gate: automated-only verify re-run passes (`⚡ Tracer verified end-to-end — expanding`). RED evidence was the Django unittest console output (assertion failures on the target tests), semantic assessment: target tests executed and failed on the planned assertions.
- **Task 2:** tests committed `8a5df27` test(36-11); only O12 failed (the known RED: `AssertionError: 'uscss_test' != ''`). GREEN `d28ab16` feat(36-11). 180 tests across the four modules OK.
- **Task 3:** docs only, no TDD.
- No REFACTOR commit needed. Gate order RED then GREEN holds for both tasks.

## Green on arrival (Task 2)

Green on arrival, no source fix needed: O3, O4, O5, O6, O7, O8, O9, O10, O11, O13. Needed a fix: **O12** (`set_room_visibility` left the owner stale).

## Verification

- `.venv/bin/python manage.py test core.tests.test_encounter_view_state core.tests.test_payload_builder core.tests.test_active_view_store core.tests.test_encounter_state` : 180 tests OK.
- `.venv/bin/python manage.py test core` : 337 tests OK (3 skipped).
- Acceptance greps: owner key present in `active_view_store.py`, `navigation.py`, `encounter_shafts.py`, `encounter_state.py`; `grep -c "Test O[0-9]"` in `test_encounter_view_state.py` is 10; O9/O10/O11 counted 2 each in the payload and store test files; unwritten-writer gate (`grep -L` over modules that write `encounter_room_visibility`) prints 0; route greps both at least 1; SECURITY, DISPOSITION and CONTEXT gates all at their expected counts.

## Deviations from Plan

None - plan executed exactly as written. (Test-only detail: the O12/O13 tests call `reverse('encounter_room_visibility')` and `reverse('encounter_toggle_room')` with the literal route names so the plan's grep gates hold; this rode in the Task 2 GREEN commit.)

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None. The owner key is internal state only and is never in the SSE payload (O9).

## Self-Check: PASSED

- All ten modified files exist; commits `5ec40b4`, `038a917`, `8a5df27`, `d28ab16`, `45f6d8f` are ancestors of HEAD.
