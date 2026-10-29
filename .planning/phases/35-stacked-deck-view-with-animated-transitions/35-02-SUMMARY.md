---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 02
subsystem: data
tags: [deckplan, yaml, schema-sync, room-ids, fog-of-war, tdd]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "35-01 D-22 collision-id drop as the interim safeguard this plan makes inert for repo data"
provides:
  - "Repo-wide DeckplanDataIntegrityTests: unique room ids across decks, distinct levels, resolvable door/POI/detail references, campaign ship level order"
  - "Demeter deck_b room ids unique across decks (vac_suits_b, reactor_b, corridor_2_b, corridor_3_b, corridor_4_b)"
  - "Campaign ship stacked in the right order: lower_deck level 1, main_deck level 2 (default)"
  - "Schema reference rules: P4 (room ids unique across all decks), P5 (decks stack on the shared grid as drawn), level direction"
affects: [35-03, 35-04, 35-05, 35-06, 35-07, 35-08, 35-09]
status: complete
commits: 3
plan_head_before: 224669a5060219458dc7b7ef748e5ef4d0633d03
plan_head_after: dd45134e84d9fdc70a7029a79e135fc1dc9824d0
actuals:
  tokens: 6500
  tasks: 2
  commits: 3
tech-stack:
  added: []
  patterns:
    - "Data-integrity test that globs every repo deckplan.yaml and asserts on a collisions dict so failures print the data"
key-files:
  created:
    - core/tests/test_deckplan_data.py
  modified:
    - data/ships/demeter/deckplan.yaml
    - data/campaign/ship/deckplan.yaml
    - docs/schemas/schema-encounters.md
key-decisions:
  - "No schema field added (D-14): only two authoring rules and the level direction were documented"
  - "Renames were scoped by line range to the deck_b block and word-bounded, so deck_a ids and vac_suits_2 are untouched"
  - "Live data directory on icarium is a manual follow-up, covered in the interim by the 35-01 D-22 collision drop"
requirements-completed: [D-14, D-19, D-20]
coverage:
  - id: D1
    description: "No repo deckplan has a room id on more than one deck, a shared level, or an unresolved door/POI/detail reference"
    requirement: "D-19"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_data.py#DeckplanDataIntegrityTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "Campaign ship lower_deck is level 1, main_deck level 2 and still the only default; DataLoader returns lower_deck then main_deck"
    requirement: "D-20"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_data.py#test_campaign_ship_level_order"
        status: pass
    human_judgment: false
  - id: D3
    description: "Schema reference carries the unique-room-id rule, level direction and shared-grid rule"
    requirement: "D-14, D-19, D-20"
    verification:
      - kind: command
        ref: "grep -c 'P4 - room ids must be unique across ALL decks' docs/schemas/schema-encounters.md"
        status: pass
    human_judgment: false
duration: 6min
completed: 2026-10-29
---

# Phase 35 Plan 02: Unique Room Ids and Level Order Summary

**Five colliding Demeter deck_b room ids renamed with a `_b` suffix, the campaign ship's lower_deck/main_deck levels swapped so higher level means higher on screen, a repo-wide deckplan integrity test pinning both, and the two authoring rules recorded in the encounter schema reference.**

## Performance

- **Duration:** ~6 min
- **Completed:** 2026-10-29
- **Tasks:** 2
- **Files:** 4 (1 created, 3 modified)

## Accomplishments

- `DeckplanDataIntegrityTests` scans every `data/**/deckplan.yaml` (root resolved from the test file, not `settings.DATA_DIR`) and checks: room ids unique across decks, distinct levels per deckplan, door (`rooms`, `room_a`/`room_b`), POI and detail room references resolve on their own deck, campaign ship level order and default, and a guard that at least 4 deckplans are found.
- Demeter deck_b (lines 200-421): `vac_suits`, `reactor`, `corridor_2`, `corridor_3`, `corridor_4` renamed with `_b` in 5 `id:` lines and 9 door lines (14 lines changed, all inside the deck_b block, including the door whose two entries are both `corridor_2_b`). deck_a ids and `vac_suits_2` are unchanged.
- Campaign ship: `main_deck` level 1 to 2 and `lower_deck` level 2 to 1 (two single-line edits); `DataLoader.load_deckplan` now returns `['lower_deck', 'main_deck']`, `total_decks == 2`, `main_deck` still the only default.
- `docs/schemas/schema-encounters.md`: `level` row (unique, higher level drawn higher in the stacked iso view), GridRoom `id` row (unique across every deck of the location), and new pitfalls P4 and P5 above P3. No field shape changed.

## Task Commits

1. Task 1 RED: `e6afd15` test(35-02) failing repo-wide deckplan integrity tests
2. Task 1 GREEN: `70b85f3` feat(35-02) unique room ids across decks and swap campaign ship levels
3. Task 2: `dd45134` docs(35-02) room-id uniqueness, level direction and shared-grid rules in encounter schema

## TDD Gate Compliance

- **RED:** `.venv/bin/python manage.py test core.tests.test_deckplan_data` exited 1 with exactly the two intended failures: `test_room_ids_unique_across_decks` (five Demeter ids colliding across deck_a/deck_b) and `test_campaign_ship_level_order` (`lower_deck` level 2 != 1). `gsd-tools check tdd-red-evidence` returned `RED_EVIDENCE_OK` (format unittest, 5 tests, 3 pass, 2 fail). Semantic assessment: the target ran and failed on the planned assertion; the other three tests (distinct levels, resolvable references, glob guard) are guards and were green on arrival as designed.
- **GREEN:** same module plus `test_data_loader` and `test_deckplan_passthrough`: 32 tests OK.
- No REFACTOR commit (nothing to clean up).
- Task 2 is a docs-only task (`type="auto"`, not TDD).

## Deviations from Plan

None - plan executed exactly as written. (The plan's acceptance line that one task commit lists all three Task 1 files is satisfied across the RED and GREEN commits: the test file in `e6afd15`, the two YAML files in `70b85f3`, as TDD requires separate commits.)

## Manual follow-ups

**Human steps outside this repo. NOT yet performed.**

On icarium (`ssh gjohnson@icarium`, live data at `/opt/stacks/janus/data`):

1. In `ships/demeter/deckplan.yaml`, inside the `deck_b` block only, rename `vac_suits` to `vac_suits_b`, `reactor` to `reactor_b`, `corridor_2` to `corridor_2_b`, `corridor_3` to `corridor_3_b`, `corridor_4` to `corridor_4_b`, including every matching door reference on deck_b (the repo diff `git show 70b85f3 -- data/ships/demeter/deckplan.yaml` is the exact reference; `vac_suits_2` stays as is). Saved reveal state for these five rooms resets.
2. In `campaign/ship/deckplan.yaml` (if that file exists there) set `main_deck` to `level: 2` and `lower_deck` to `level: 1`.

Until this is done the live directory still has the colliding ids; the D-22 collision drop from 35-01 (server path, plus the GM path in 35-06 and the exiting-ghost filter in 35-09) is the interim protection (threat T-35-07, accepted).

## Known Stubs

None.

## Threat Flags

None beyond the plan's register (T-35-06 mitigated for repo data; T-35-07 accepted, see Manual follow-ups).

## Issues Encountered

None. Pre-existing uncommitted changes (`data/ships/somnus/deckplan.yaml`, `data/test_stub.md`, `.planning/config.json`, `.planning/state.json`, `.planning/milestone.lock`) were left untouched and unstaged.

## Verification

- `manage.py test core.tests.test_deckplan_data core.tests.test_data_loader core.tests.test_deckplan_passthrough`: 32 OK.
- `manage.py test core`: 207 tests OK (3 skipped, pre-existing).
- Acceptance greps: five `_b` ids present; `id: reactor$` count 1; `id: vac_suits_2` single match; campaign `level: 2` after main_deck and `level: 1` after lower_deck; P4 and P5 count 1 each; schema diff is 11 added / 2 deleted lines.
- `git diff --name-only main...HEAD -- data docs` lists only the three planned files.

## Self-Check: PASSED

- Created/modified files present on disk: core/tests/test_deckplan_data.py, data/ships/demeter/deckplan.yaml, data/campaign/ship/deckplan.yaml, docs/schemas/schema-encounters.md.
- Commits e6afd15, 70b85f3, dd45134 are ancestors of HEAD.
