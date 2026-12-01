---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 04
subsystem: encounter-map
tags: [django, python, tdd, shafts, loader, schema-sync, mcp]
status: complete

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-02 validate_shafts and log_shaft_issues; 36-03 revealed-stops gate, continuations and GM feed"
provides:
  - "DataLoader.load_deckplan runs validate_shafts and logs each issue once per file version via log_shaft_issues; the returned dict is unchanged and validation can never stop a load"
  - "Repo-wide test that every data/**/deckplan.yaml has zero shaft issues, plus a guard that the campaign ship carries a drawable ladder and elevator"
  - "Morrigan deckplan UAT data: ladder main_ladder and elevator main_elevator, one stop per deck"
  - "docs/schemas/schema-encounters.md Shafts section and pitfall P6"
  - "add_poi rejects a non-string or empty shaft with HTTP 400; edit_map_element docstring lists shaft"
affects: [36-05, 36-06, 36-07, 36-09, 36-10]

requirements-completed: [D-01, D-02, D-03, D-04, D-13, D-15]

actuals:
  tokens: 9000
  tasks: 2
  commits: 3
plan_head_before: 32917087d0ce8aef0f254a976ecbead9d0025a05
plan_head_after: 3fcf54793229894e318e491a24603c1a313885e8

tech-stack:
  added: []
  patterns:
    - "diagnostics wrapped so a validation failure never blocks a data load"
    - "collect-then-assertEqual repo scans with a non-vacuous guard"

key-files:
  created: []
  modified:
    - core/data_loader.py
    - core/tests/test_deckplan_data.py
    - data/campaign/ship/deckplan.yaml
    - docs/schemas/schema-encounters.md
    - mcp_server.py
    - core/views/gm_data_mapedit.py
    - core/tests/test_gm_api.py

key-decisions:
  - "Loader validation runs over the whole location (no fog) because it feeds the server log; the player wire keeps its own revealed-stops validation from 36-03"
  - "add_poi treats a present shaft key as invalid unless it is a non-empty (non-blank) string, so shaft: null is also rejected"

completed: 2026-11-23
---

# Phase 36 Plan 04: Loader warning, repo shaft scan, Morrigan shafts, schema doc Summary

**`load_deckplan` now reports every bad shaft once per file version through the shared rule set, a repo-wide test fails the build on one, the Morrigan has a ladder pair and an elevator pair for UAT, and `add_poi` guards the new field.**

## Accomplishments

- **Loader warning (D-15 item 2).** `load_deckplan` calls `validate_shafts(decks_sorted)` and, when issues exist, `log_shaft_issues(str(path), path.stat().st_mtime_ns, issues)`. The call sits in a try/except over `(OSError, KeyError, TypeError, AttributeError, ValueError)` so it cannot stop a deckplan loading. The returned dict is untouched.
- **Repo regression test (D-15 item 1).** `test_shafts_valid_across_repo_deckplans` collects `{path: issues}` across every repo deckplan and asserts `{}`. `test_campaign_ship_has_authored_shafts` asserts the ship has drawable `main_ladder` (ladder) and `main_elevator` (elevator), each with a stop on `lower_deck` and `main_deck`, so the scan cannot pass vacuously.
- **Morrigan UAT data.** Four POIs in existing inline style, no `id`/`type`/`status`: elevator at (25, 8) in `bridge` and `lower_corridor_3`; ladder at (25.5, 17) in `corridor_3` and `lower_corridor_2`. Pairs share exact positions inside the room polygons. Deck count, levels and default deck are unchanged.
- **Schema Sync.** `docs/schemas/schema-encounters.md` gains `## Shafts` (before `## Vent Fields`) covering D-01 to D-04, D-13 (including the user-approved 2026-11-22 ship-field owner amendment), reporting channels with the seven issue codes, where shafts draw and a worked example, plus pitfall P6. The `shaft` POI row (36-01) stays exactly once. `janus-skills` was not touched.
- **MCP / validation.** `add_poi` returns 400 for a present but non-string or empty `shaft`; the `edit_map_element` docstring lists `shaft` with the sharing and 1 cell rule.

## TDD

- **RED** (`14ca2f1`): five new tests in `core/tests/test_deckplan_data.py`. The target tests `test_campaign_ship_has_authored_shafts` (assertIn `main_ladder` in `{}`) and `test_misaligned_shaft_warns_once_per_file_version` (no WARNING logged) failed on their planned assertions; the other new tests passed against unchanged behaviour as intended (the repo scan is vacuous until data exists, which the guard covers). Run via Django `unittest`, 11 tests, 2 failures, no errors or load failures. The `gsd_run check tdd-red-evidence` classifier was not run; semantic assessment: both failures are the intended assertions, not import, syntax or fixture faults.
- **GREEN** (`990ce36`): loader wiring, Morrigan data, schema doc. 57 tests pass in `test_deckplan_data` and `test_encounter_shafts`.
- **Task 2** (`3fcf547`): not a `tdd="true"` task; tests were written first and shown failing (4 subtests), then the validator added.
- No REFACTOR commit needed.

## Verification

- `manage.py test core`: 323 tests, OK (skipped=3). `data/test_stub.md` removed afterwards.
- `pnpm exec vitest run ...EncounterMapRenderer.stackSpacing.test.tsx`: 26 passed (real-ship viewBox maths unaffected).
- Acceptance greps: `log_shaft_issues` in loader (import and call), 4 `shaft: main_` lines, one `shaft` POI table row, one `## Shafts`, one `P6`, issue codes named.
- `ruff` is not installed in `.venv`, so no lint run.

## Deviations from Plan

None - plan executed exactly as written. The plan said loader and schema doc land in the same commit; they did (`990ce36`).

## Notes for later plans and deploy

- Live data on icarium receives the authored shafts only through a deploy or a manual edit (Phase 35 backlog 999.1 is separate).
- The Morrigan ladder and elevator icons also show on the BRIDGE ship map as ordinary POI icons. Accepted: BRIDGE stays single-deck (Phase 35 D-21, D-16 here) and draws no shaft.
- The loader warning logs under `core.encounter_shafts`, naming the shaft and the deckplan path.

## Known Stubs

None.

## Threat Flags

None. The only new surface is the `shaft` input on `add_poi`, covered by T-36-09, and the loader log, covered by T-36-10.

## Self-Check: PASSED

- Files modified exist: core/data_loader.py, core/tests/test_deckplan_data.py, data/campaign/ship/deckplan.yaml, docs/schemas/schema-encounters.md, mcp_server.py, core/views/gm_data_mapedit.py, core/tests/test_gm_api.py.
- Commits `14ca2f1`, `990ce36`, `3fcf547` are ancestors of HEAD.
