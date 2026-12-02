---
phase: 37-fixed-position-doors
plan: 06
subsystem: data-conversion
tags: [deckplan, doors, data-migration, schema-sync, convert_doors, snapshot-oracle]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "plan 37-05 convert_doors command, plan 37-02 tools/door_snapshot.mjs and before_snapshots.json oracle, plan 37-01 core/door_contract.structural_errors, plan 37-10 svg_to_map door output"
provides:
  - "All 210 doors in the six shipped deckplans carry an explicit id and a fixed position; no along door remains"
  - "data/ships/cronus committed to git (as-is commit first)"
  - "docs/schemas/schema-encounters.md door section: single fixed-position form, required unique conventional id, example door with id and position"
  - "core/tests/test_deckplan_data.py test_door_structure_valid_across_repo_deckplans"
  - "migratedMaps.test.ts six-file normalization gate with KNOWN_UNRENDERED demeter exception"
affects: [37-07, 37-08, 37-09, 37-11]

actuals:
  tokens: 40000
  tasks: 3
  commits: 4
plan_head_before: 5bffefb89e3d70f72a6f7e5344398695b5d1f709
plan_head_after: a0753717b81e9bb899ebab3c3895e7614be94484
commits: 4

tech-stack:
  added: []
  patterns:
    - "Three-step data migration: as-is commit, id pin commit, convert commit, each checked against the TypeScript snapshot oracle"
    - "Schema doc edit travels in the same commit as the data shape change (Schema Sync)"

key-files:
  created:
    - data/ships/cronus/deckplan.yaml
    - data/ships/cronus/location.yaml
    - data/ships/cronus/model.glb
    - data/ships/cronus/model.yaml
  modified:
    - data/ships/demeter/deckplan.yaml
    - data/campaign/ship/deckplan.yaml
    - data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml
    - data/ships/patrol_gunboat/deckplan.yaml
    - data/ships/somnus/deckplan.yaml
    - docs/schemas/schema-encounters.md
    - core/tests/test_deckplan_data.py
    - src/components/domain/encounter/doors/__tests__/migratedMaps.test.ts

key-decisions:
  - "Cronus committed unchanged first (D-17) so the pin and convert diffs show only door changes"
  - "Ran convert_doors only against the repo data directory; no live icarium data was read, written or contacted"
  - "The Structural rules subsection keeps its mentions of the along key (plan 37-01 text, left untouched as the plan directs); the along: colon form appears nowhere in the doc"

requirements-completed: [DOOR-01]

coverage:
  - id: D1
    description: "Every door in all six shipped deckplans has an explicit unique id and a fixed position; no along door remains"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_deckplan_data.py#DeckplanDataIntegrityTests.test_door_structure_valid_across_repo_deckplans"
        status: pass
      - kind: command
        ref: "manage.py convert_doors --check (exit 0, TOTAL pinned=0 converted=0)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Every door keeps its rooms, width, type, status and position (0.126 per axis, 0.01 degrees) against the oracle after the pin commit and after the convert commit"
    requirement: "DOOR-01"
    verification:
      - kind: command
        ref: "node tools/door_snapshot.mjs compare --snapshots core/tests/fixtures/doors/before_snapshots.json (210 doors checked, 0 mismatches, 1 known-bad)"
        status: pass
    human_judgment: false
  - id: D3
    description: "All six deckplans normalize with the app normalizer, every canonical id equals the authored id, and only demeter's known corridor_2_b/corridor_2_b door fails"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "src/components/domain/encounter/doors/__tests__/migratedMaps.test.ts"
        status: pass
    human_judgment: false
  - id: D4
    description: "schema-encounters.md describes explicit ids and one fixed-position door form, with the example deckplan door carrying id and position"
    requirement: "DOOR-01"
    verification:
      - kind: command
        ref: "grep checks: no 'along:', no B-rel/B-pos, no 'auto-derived'; 'engineering_door_0' and 'id: bridge_door_0' present; core.tests.test_door_contract passes"
        status: pass
    human_judgment: false
---

# Phase 37 Plan 06: Convert repo deckplans to fixed-position doors Summary

**All 210 doors in the six shipped deckplans now have explicit ids and fixed positions, converted by `convert_doors` in three reviewable commits (cronus as-is, id pin, along conversion) and proven against the TypeScript snapshot oracle with zero mismatches.**

## Accomplishments

- Task 1 (tracer): `convert_doors --dry-run` over the real repo data printed `TOTAL: files=6 changed=6 pinned=152 converted=117 status_rewrites=0`, no errors, no file modified; `--check` exited 1 as expected while changes were pending. Totals matched the inventory exactly (cronus 82 pinned and 82 converted, demeter 70 pinned, campaign ship 12, base_alpha 3, patrol_gunboat 6, somnus 14 converted).
- Task 2: `data/ships/cronus` (deckplan.yaml, location.yaml, model.glb, model.yaml) committed as-is. `convert_doors --stage pin` pinned 152 ids (82 cronus, 70 demeter); the oracle compare reported `210 doors checked, 0 mismatches, 1 known-bad` and `--stage pin --check` exited 0. The pin commit carries the schema doc edit: `id` is required and unique across decks, the first-room convention is documented (`engineering_door_0`), and the position-form table gained the id row. The ActiveView state file (`var/active_view.json`, gitignored) held no keys to migrate (`state migrated=False`).
- Task 3: `convert_doors --stage convert` converted 117 along doors (D-16 snap). Oracle compare again `0 mismatches`, `--check` exits 0 (`changed=0`). The convert commit carries the schema doc rewrite: one door table (rooms, id, position, width, type, status), the angle row noting any value is allowed for a diagonal wall, relational row and two-form headings removed, and the example deckplan door now `id: bridge_door_0`, `position: { x: 6, y: 1.5, angle: 90 }`.
- Added `test_door_structure_valid_across_repo_deckplans` (structural_errors over every repo deckplan; verified it would have reported 12 faults on the pre-conversion campaign ship) and extended `migratedMaps.test.ts` to six files with `KNOWN_UNRENDERED` (demeter `[corridor_2_b, corridor_2_b]`), asserting the failing set per file equals the known list, the remaining doors pass `normalizeDoors`, and each canonical id equals the authored id.
- Verification: `core.tests.test_deckplan_data` + `core.tests.test_door_contract` (73 tests), the full Django suite (617 tests, 2 skipped), the full vitest suite (1013 tests), and `pnpm run typecheck` all pass.

## Task Commits

1. Task 1: no commit (read-only dry run, by design)
2. Task 2 step 1: `091165e` data(cronus): commit cronus ship data as-is before door conversion
3. Task 2 steps 2-4: `a55727e` data(doors): pin explicit ids on cronus and demeter doors (cronus, demeter, schema doc)
4. Task 3 data and doc: `90f1182` data(doors): convert along doors to fixed positions (five data files plus schema doc)
5. Task 3 tests: `a075371` test(37-06): repo-wide structural test and six-file normalization gate

## Old to new id mapping

The full `old_key -> new_id` mapping is the pin commit diff (`a55727e`): each door gains an inline or trailing `id:` (cronus 82, demeter 70), e.g. `medlab__medpod__24 -> medlab_door_0`, `cargo_bay__exterior__44 -> cargo_bay_door_1`, `engineering__corridor_11__53 -> engineering_door_0`. The local door state file had no old keys to rename. The live icarium data was not touched; its migration is the plan 37-11 runbook.

## Deviations from Plan

None - plan executed exactly as written, with two notes:

- The plan's instruction to "write the relational fraction key nowhere in the doc, in any form" conflicts with its instruction to leave the Structural rules subsection (plan 37-01) untouched, which names the `along` key in rules 1, 2 and the final sentence. The Structural rules text was left as directed; the doc contains no `along:` form and no relational field row, which is what the automated checks assert.
- The tests commit is separate from the data commit (the plan allows "alongside or after").

**Total deviations:** 0 auto-fixed.

## Issues Encountered

- `ruff` and `jq` are not installed in this shell, so Python lint was not run.
- The one known pre-existing demeter fault (door between corridor_2_b and corridor_2_b at position 14.5, 66) is unchanged; it appears as `known-bad` in the oracle and as the single `KNOWN_UNRENDERED` entry.

## Known Stubs

None.

## Threat Flags

None. The plan adds no network, auth or file-access surface. T-37-15 mitigated by three separate commits, oracle compare after pin and convert, and the structural and six-file tests; T-37-16 mitigated by staging explicit paths only (the jpeg, Zone.Identifier file, cronus render PNGs and `.planning/state.json` remain unstaged); T-37-SC no install.

## Next Phase Readiness

Strict rejection of along doors (plans 37-07, 37-08, 37-09) can now be switched on without producing a fault screen for shipped maps. The live icarium data still needs the runbook conversion (plan 37-11, D-18).

## Self-Check: PASSED

- Files: data/ships/cronus/{deckplan.yaml,location.yaml,model.glb,model.yaml} tracked; converted deckplans, doc, and both test files exist.
- Commits 091165e, a55727e, 90f1182, a075371 are ancestors of HEAD.
- `convert_doors --check` exit 0; compare 0 mismatches; unrelated untracked files remain untracked.
