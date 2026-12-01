---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 14
subsystem: encounter-shafts-server
tags: [django, shafts, shaft-size, loader, player-wire, gm-listing, gap-closure, tdd]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "shaft_view, validate_shafts, _coord, _warn_once, all_deck_shaft_pois (36-01 to 36-12)"
provides:
  - "SHAFT_SIZE_MAX_CELLS (20), DEFAULT_SHAFT_SIZE, normalize_shaft_size, normalize_shaft_sizes in core/encounter_shafts.py"
  - "player_shaft_sizes and all_deck_shaft_sizes"
  - "load_deckplan returns shafts (the authored mapping, else {})"
  - "location_data.map.shaft_sizes on the player payload and top-level shaft_sizes on the GM all-decks listing"
affects: [36-15, 36-16, 36-17, 36-19]
actuals:
  tokens: 5700
  tasks: 2
  commits: 4
plan_head_before: 94f0aad75ebe5eb468dc2f972aa2a09b68d427be
plan_head_after: 16388765a922f2a343f2d5dee9d54221a4370a43
tech-stack:
  added: []
  patterns:
    - "One shared helper (_sized_shafts) keeps the player and GM size builders identical in what they drop"
    - "Normalisers reuse _coord, so a bool, NaN, infinity or an int too large for a float is unusable"
key-files:
  created: []
  modified:
    - core/encounter_shafts.py
    - core/data_loader.py
    - core/payload_builder.py
    - core/views/encounter.py
    - core/tests/test_payload_builder.py
    - core/tests/test_deckplan_data.py
    - core/tests/test_deckplan_passthrough.py
    - docs/schemas/schema-encounters.md
key-decisions:
  - "A size is usable only when w and h are both finite non-boolean numbers with 0 < value <= 20 (inclusive); anything else draws the shaft 1 by 1 and never blocks loading"
  - "The loader passes the authored shafts block through unchanged when it is a mapping (else {}); each consumer normalises, so validation reporting stays in plan 36-19"
  - "player_shaft_sizes returns {} early when the block has no usable entry, so the common no-block case adds no validation work to a payload build"
  - "The player shaft_sizes is set only inside the if adjacent block, so a single-deck location and the ship_deck_* fields never carry it"
requirements-completed: [D-23, D-13]
coverage:
  - id: E1
    description: "An authored shafts entry flows from a real deckplan.yaml through DataLoader and PayloadBuilder to location_data.map.shaft_sizes"
    requirement: "D-23"
    verification:
      - kind: integration
        ref: "core/tests/test_payload_builder.py#ShaftSizesTracerTests (Z1)"
        status: pass
    human_judgment: false
  - id: E2
    description: "The player shaft_sizes names only drawable shafts with a stop in the sent window, only usable non-default sizes, exactly w and h, absent when empty, never in ship_deck_*"
    requirement: "D-13"
    verification:
      - kind: integration
        ref: "core/tests/test_payload_builder.py#ShaftSizesPayloadTests (Z2)"
        status: pass
    human_judgment: false
  - id: E3
    description: "load_deckplan returns shafts as the authored mapping, {} for absent, null or non-mapping, and on the missing-file return; other keys unchanged"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_data.py#LoaderShaftWarningTests (Z3)"
        status: pass
    human_judgment: false
  - id: E4
    description: "The GM all-decks listing carries a top-level shaft_sizes for every drawable shaft with a usable non-default size, always present, fog-free; nothing else in the listing moves"
    requirement: "D-23"
    verification:
      - kind: integration
        ref: "core/tests/test_deckplan_passthrough.py#ApiEncounterAllDecksShaftSizeTests (G8, G9)"
        status: pass
    human_judgment: false
  - id: E5
    description: "The schema doc describes the shafts field, the Shaft sizes subsection and both shaft_sizes rows, each in the commit of the code it documents"
    requirement: "D-23"
    verification: []
    human_judgment: true
    rationale: "Canonical schema prose; verified by grep gates and the co-location gates, no test asserts the text"
duration: 35min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 14: Shaft sizes on the server Summary

**An optional top-level `shafts:` block in `deckplan.yaml` is read by the loader and its sizes reach players (`location_data.map.shaft_sizes`, only for shafts shown in the sent window) and the GM all-decks listing (top-level `shaft_sizes`), with a 20-cell cap and every unusable size falling back to 1 by 1.**

## Accomplishments

- `core/encounter_shafts.py`: `SHAFT_SIZE_MAX_CELLS = 20`, `DEFAULT_SHAFT_SIZE`, `normalize_shaft_size` (w and h through `_coord`, 0 < value <= 20), `normalize_shaft_sizes` (non-empty string ids, mapping entries, usable `size` only), a shared `_sized_shafts`, `player_shaft_sizes` (drawable in `shaft_view`, a stop on the active deck or a `select_adjacent_decks` neighbour) and `all_deck_shaft_sizes` (drawable over every deck, no fog). Both builders catch the shared exception tuple, log once through `_warn_once` and return `{}`. `validate_shafts` is untouched.
- `core/data_loader.py`: `load_deckplan` returns `shafts` (the block when it is a mapping, else `{}`), including on the missing-file early return; the validation call and log are unchanged.
- `core/payload_builder.py`: `map_dict['shaft_sizes']` inside the `if adjacent:` block, only when non-empty. `core/views/encounter.py`: top-level `shaft_sizes` on `api_encounter_all_decks`, comment extended for T-36-35.
- Schema Sync: the top-level `shafts` row, the `### Shaft sizes (the shafts: block)` subsection (fields, rules, example) and the player `shaft_sizes` row shipped in the Task 1 GREEN commit; the GM row in the Task 2 GREEN commit. Co-location gates printed 2 for both commits. The nine-code Reporting bullet and pitfall P7 are left to plan 36-19.

## Final wire shape of `shaft_sizes`

- Player: `location_data.map.shaft_sizes = {<shaft id>: {w, h}}`. Only drawable shafts of the player view (36-12) with a stop on the active deck or a sent ghost deck, only usable and not 1 by 1, exactly the keys `w` and `h`, absent when empty, only inside the `if adjacent:` block, never in `ship_deck_*`.
- GM: `GET /api/encounter-map/<slug>/all-decks/` top-level `shaft_sizes = {<shaft id>: {w, h}}` for every drawable shaft with a usable non-default size, always present (`{}` when none), fog-free.
- Values keep the authored number type (`3` stays `3`, `2.5` stays `2.5`); the client treats them as cells.

## Task Commits

1. **Task 1 RED** - `7d37622` test(36-14): Z1, Z2, Z3 (loader key list updated to five keys)
2. **Task 1 GREEN** - `2f708d7` feat(36-14): loader `shafts`, `player_shaft_sizes`, wire key, schema doc (co-location gate: 2)
3. **Task 2 RED** - `92162b0` test(36-14): G8, G9
4. **Task 2 GREEN** - `1638876` feat(36-14): `all_deck_shaft_sizes`, listing key, GM schema row (co-location gate: 2)

Base marker (`gsd-plan-head-before-36-14`): `94f0aad75ebe5eb468dc2f972aa2a09b68d427be`.

## TDD Gate Compliance

- **Task 1 (tracer):** RED `7d37622` failed for the planned reasons: `KeyError: 'shafts'` (Z1 and Z3 through the real loader), `KeyError: 'shaft_sizes'`-style missing-key assertion failures across Z2, and the loader key-list and missing-file assertions (10 failures, 4 errors, all on the planned assertions; no import, syntax or fixture fault). Semantic assessment: the target tests executed and failed because the key is absent, which is the planned behaviour. GREEN `2f708d7`; the three-module verify (179 tests) exits 0. Tracer gate: automated-only verify re-run passes, `Tracer verified end-to-end - expanding`.
- **Task 2:** RED `92162b0` failed because the `shaft_sizes` key was absent (11 failures and 1 `KeyError`, all in `ApiEncounterAllDecksShaftSizeTests`). GREEN `1638876`; `core.tests.test_deckplan_passthrough` 22 tests OK and the full `manage.py test core` run 376 tests OK (3 skipped, as before).
- No REFACTOR commit was needed. RED evidence was captured under `.gsd/tdd-evidence/36-14/` (self-ignoring); the classifier was not run because the supported-format check applies to the unittest text, which was inspected by hand against the planned assertions.

## Deviations from Plan

None - plan executed exactly as written.

**Total deviations:** 0. **Impact:** none.

## Known Stubs

None.

## Threat Flags

None. The two new wire fields are the ones the plan's threat model covers (T-36-32, T-36-34, T-36-35); no new endpoint, auth path or file access was added.

## Next Phase Readiness

Ready for 36-15 and 36-16 (client wire reading of `shaft_sizes`) and 36-19 (validation, the two new warnings, the `size` key of `validate_shafts`, golden vectors, pitfall P7), which build on `normalize_shaft_size(s)`.

## Self-Check: PASSED

- Files: `core/encounter_shafts.py`, `core/data_loader.py`, `core/payload_builder.py`, `core/views/encounter.py`, the three test modules and `docs/schemas/schema-encounters.md` all modified and committed.
- Commits `7d37622`, `2f708d7`, `92162b0`, `1638876` are ancestors of HEAD; `commits: 4` measured from the ledger.
- Acceptance greps: `SHAFT_SIZE_MAX_CELLS` 4, `shaft_sizes` in payload_builder 4 and in encounter view 3, one `def player_shaft_sizes`, one `def normalize_shaft_sizes`, one `def all_deck_shaft_sizes`, `'shafts':` in data_loader 2, schema rows 1/1/1/1, `shaft_sizes` in schema 2.
