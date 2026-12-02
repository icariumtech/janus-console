---
phase: 37-fixed-position-doors
verified: 2026-12-02T17:23:23Z
status: human_needed
score: 4/5 roadmap success criteria verified (SC5 carries a warning); 5/5 requirement IDs accounted for
behavior_unverified: 0
overrides_applied: 0
covered_files: [".github/workflows/docker-publish.yml",".planning/phases/37-fixed-position-doors/37-01-PLAN.md",".planning/phases/37-fixed-position-doors/37-01-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-02-PLAN.md",".planning/phases/37-fixed-position-doors/37-02-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-03-PLAN.md",".planning/phases/37-fixed-position-doors/37-03-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-04-PLAN.md",".planning/phases/37-fixed-position-doors/37-04-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-05-PLAN.md",".planning/phases/37-fixed-position-doors/37-05-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-06-PLAN.md",".planning/phases/37-fixed-position-doors/37-06-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-07-PLAN.md",".planning/phases/37-fixed-position-doors/37-07-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-08-PLAN.md",".planning/phases/37-fixed-position-doors/37-08-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-09-PLAN.md",".planning/phases/37-fixed-position-doors/37-09-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-10-PLAN.md",".planning/phases/37-fixed-position-doors/37-10-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-11-PLAN.md",".planning/phases/37-fixed-position-doors/37-11-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-12-PLAN.md",".planning/phases/37-fixed-position-doors/37-12-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-13-PLAN.md",".planning/phases/37-fixed-position-doors/37-13-SUMMARY.md","core/data_loader.py","core/door_contract.py","core/door_convert.py","core/door_geometry.py","core/door_state_migrate.py","core/encounter_state.py","core/management/commands/convert_doors.py","core/tests/fixtures/door_structure_vectors.json","core/tests/fixtures/doors/before_snapshots.json","core/tests/fixtures/doors/exporter/overlap_pair.deckplan.yaml","core/tests/fixtures/doors/legacy/base_alpha.deckplan.yaml","core/tests/fixtures/doors/legacy/campaign_ship.deckplan.yaml","core/tests/fixtures/doors/legacy/cronus.deckplan.yaml","core/tests/fixtures/doors/legacy/demeter.deckplan.yaml","core/tests/fixtures/doors/legacy/patrol_gunboat.deckplan.yaml","core/tests/fixtures/doors/legacy/somnus.deckplan.yaml","core/tests/test_convert_doors_command.py","core/tests/test_deckplan_data.py","core/tests/test_door_contract.py","core/tests/test_door_convert.py","core/tests/test_door_geometry.py","core/tests/test_gm_api.py","core/tests/test_gm_data_files.py","core/tests/test_mcp_server_errors.py","core/views/gm_data_files.py","core/views/gm_data_mapedit.py","data/campaign/ship/deckplan.yaml","data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml","data/ships/cronus/deckplan.yaml","data/ships/cronus/location.yaml","data/ships/cronus/model.yaml","data/ships/demeter/deckplan.yaml","data/ships/patrol_gunboat/deckplan.yaml","data/ships/somnus/deckplan.yaml","docs/runbooks/convert-doors.md","docs/schemas/schema-encounters.md","mcp_server.py","src/components/domain/encounter/DeckplanFaultScreen.tsx","src/components/domain/encounter/EncounterMapRenderer.tsx","src/components/domain/encounter/__tests__/EncounterMapRenderer.doorRefusal.test.tsx","src/components/domain/encounter/doors/__tests__/doorNormalizer.test.ts","src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts","src/components/domain/encounter/doors/__tests__/doorValidator.test.ts","src/components/domain/encounter/doors/__tests__/migratedMaps.test.ts","src/components/domain/encounter/doors/doorNormalizer.ts","src/components/domain/encounter/doors/doorValidator.ts","src/components/domain/hologram/__tests__/hologramStyle.test.ts","src/components/domain/hologram/hologramStyle.ts","src/components/gm/views/deckplan/DeckplanPreviewPane.tsx","src/components/gm/views/deckplan/DoorWarningStrip.tsx","src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.doorWarnings.test.tsx","src/components/gm/views/deckplan/__tests__/doorWarnings.test.ts","src/components/gm/views/deckplan/doorWarnings.ts","src/types/encounterMap.ts","tools/blender/deckplan_to_json.mjs","tools/blender/export_ship.py","tools/door_snapshot.mjs","tools/svg_to_map.py","tools/test_svg_to_map.py"]
covered_digest: "v4:sha256:3bd3f63e9c942fa54d26f82612fe9e5f5730b99bfc6cd062b257f1d97737cc0c"
human_verification:
  - test: "GM map and player display, one converted ship at a time (cronus, somnus, campaign ship, base_alpha, patrol_gunboat, demeter): start ./start_server.sh, hard refresh (Ctrl+Shift+R), activate an encounter on the ship, and compare each door's position and state with core/tests/fixtures/doors/before_snapshots.json. Repeat in /terminal/ as a player."
    expected: "Every door sits where it did before the conversion and shows the same state. The only expected difference is demeter's corridor_2_b door, which was never drawn before this phase."
    why_human: "Pixel placement and visual state on the rendered map cannot be asserted from the codebase (roadmap SC1, visual half)."
  - test: "Hologram: open cronus and demeter ship hologram views after the glb rebuild."
    expected: "Door status colours (LOCKED, SEALED, DAMAGED) apply to the same doors as before."
    why_human: "Visual hologram output; the glb door ids and statuses were checked structurally only."
  - test: "Fault path on a live GM console: in the deckplan editor, type an along line into one door entry without saving; then save it."
    expected: "The editor preview shows the door warning strip, the save is refused with an HTTP 400 that names the door, and the file on disk is unchanged. With a door broken in the live buffer, the GM sees the detailed error and the player display shows only DECKPLAN DATA CORRUPT and SCHEMATIC UNAVAILABLE, with no ids, room names or deck names."
    why_human: "The fault screen and warning strip are visual; the test suite checks the DOM text, not the layout or how it reads at the table."
  - test: "GM-only dropped-door notice on the live GM encounter map for demeter."
    expected: "The notice lists the corridor_2_b door as NOT DRAWN with its reason, and no player display shows it."
    why_human: "Confirms how the notice reads in the live layout."
  - test: "Decide what to do with demeter door corridor_2_b_door_0 (a door whose two rooms are both corridor_2_b, at 14.5,66). It is a pre-existing data fault that was never drawn."
    expected: "Either fix the data in a follow-up or accept the GM warning as the permanent state."
    why_human: "A data-design decision, not a code defect."
  - test: "Decide whether to fix DATA_DIRECTORY_GUIDE.md (lines 388-412 still teach along doors and derived ids) and the root CONTEXT.md domain line (line 57) before this phase closes."
    expected: "Those author-facing docs describe only fixed-position doors with explicit ids."
    why_human: "Scope decision on a warning-level finding; see the Warnings section."
  - test: "icarium rollout, when a person with host access runs it: follow docs/runbooks/convert-doors.md. Back up first, deploy, run --dry-run, stop app and mcp, run the real conversion, check, restart."
    expected: "Live door state keys migrate, and the first run is the dry run. Nothing in this verification touched icarium."
    why_human: "Live data and host layout cannot be checked from this repo; the runbook says this is a one-way step."
  - test: "Publish the janus-skills commit 8550e29 (local only, on main, not pushed) and merge the console branch so the schema sync workflow refreshes janus-skills/resources."
    expected: "janus-skills/resources/schema-encounters.md (line 430 still shows along: 0.5) is replaced by the sync."
    why_human: "Push and merge are the user's decision."
---

# Phase 37: Fixed-Position Doors - Verification Report

**Phase Goal:** Every door in every map has a stable id and a fixed position, so the 3D generator, the Blender write-back and door dragging all work from one unambiguous door model.
**Verified:** 2026-12-02T17:23:23Z
**Status:** human_needed
**Re-verification:** No, initial verification

Phase 37 is delivered at the code and data level. Nothing is blocked, so it is not `gaps_found`. Status is `human_needed` because the visual checks listed above cannot be run from this environment, and one warning (SC5, author docs) needs a human decision.

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| SC1 | Every door in every shipped deckplan has an explicit id and a fixed position; no `along` remains; states are preserved | VERIFIED (data and normalizer level); visual half is a human item | Structural check over all six `deckplan.yaml` files (script run in this verification with `core.door_contract.structural_errors`): 0 `along`, 0 missing id, 0 missing position, 0 duplicate ids, 0 unknown status, 0 structural errors. Counts: campaign ship 20, base_alpha 5, cronus 83, demeter 70, patrol_gunboat 14, somnus 18 doors. `convert_doors --check` exits 0 with `RESULT: unchanged`. `node tools/door_snapshot.mjs compare --snapshots core/tests/fixtures/doors/before_snapshots.json --require-new-ids`: 210 doors checked, 0 mismatches, 1 known-bad (demeter corridor_2_b, pre-existing, expected). The compare checks rooms, width, type, status and position within tolerance, and explicit ids unchanged. cronus and demeter `model.glb` door extras match the deckplan ids and statuses (cronus 83/83; demeter 69/70, the missing one is the known-bad door). |
| SC2 | Saving a deckplan with an `along` door (editor save, data PUT, MCP edit) is refused naming the door; loading reports it by name | VERIFIED | `core/views/gm_data_files.py` `safe_write_yaml` runs `check_deckplan_data` for `deckplan.yaml` (D-12). Named tests pass: `test_gm_data_files.py` `test_put_along_door_refused_naming_the_door`, `test_refused_put_leaves_existing_file_byte_identical`, `test_patch_with_an_along_door_is_400_naming_the_door`, `test_map_edit_set_along_is_400_naming_the_door`. Loader (`core/data_loader.py` ~L792-799) logs each fault once per file version, names the door, and sets `door_structure_fault` on every deck. That marker is carried by `payload_builder.py` (`current_deck` is a copy of the loaded deck) to `EncounterMapDisplay.tsx` `mapData` and to the `EncounterMapRenderer` refusal wrapper. vitest `EncounterMapRenderer.doorRefusal.test.tsx` covers the refusal and the player leak checks. Visual fault screen: human item. |
| SC3 | `svg_to_map.py` on an Inkscape SVG produces doors that all have explicit ids and fixed positions | VERIFIED | `tools/svg_to_map.py` `_build_doors` emits `position {x, y, angle}` for every door and `_assign_door_ids` gives `<room>_door_N` (D-01, D-04) and `unplaced_door_N`. `python -m unittest tools.test_svg_to_map`: 31 tests, OK. `.github/workflows/docker-publish.yml` line 59 runs the same unittest in CI. |
| SC4 | BROKEN, and any status, is accepted or rejected the same way by the server, app, MCP and Blender export | VERIFIED | One Python list: `core/door_contract.py` `DOOR_STATUSES = frozenset({'OPEN','CLOSED','LOCKED','SEALED','DAMAGED'})`, imported by `core/encounter_state.py` (`VALID_DOOR_STATUSES`) and `core/views/gm_data_mapedit.py` (`_DOOR_STATUS_ENUM`). TypeScript: `src/types/encounterMap.ts` `DOOR_STATUSES` const array. `hologramStyle.ts` `DOOR_ALERT_STATUSES` is a subset (LOCKED, SEALED, DAMAGED). `DoorStatusPopup.tsx` has the five options. `tools/blender/export_ship.py` has the same set literal. `mcp_server.py` documents `OPEN|CLOSED|LOCKED|SEALED|DAMAGED`. `doorStatusParity.test.ts` checks set equality across these surfaces and passes. `deckplan_to_json.mjs` exits non-zero on structural errors. A grep for BROKEN outside the converter and its tests finds nothing in any live surface. |
| SC5 | Schema docs and janus-skills describe only fixed-position doors; nothing tells an author to use `along` | WARNING | Schema doc (`docs/schemas/schema-encounters.md`) has one fixed-position form, a required unique id, the five-status enum and structural and render rules. No `along` row or example. janus-skills commit 8550e29 (local, not pushed) edits `janus-import-deckplan`, `janus-add-ship` and `janus-player-ship` SKILL.md, and none of them tells an author to use `along`. **Not fully met:** `DATA_DIRECTORY_GUIDE.md` lines 388-412 (a human author tutorial, linked in CLAUDE.md) still show `along: 0.5` and `along: 0.25` as a supported door form and say the normalizer derives `${roomA}__${roomB}__index` ids. The root `CONTEXT.md` line 57 glossary still describes `along: 0..1`. No plan's file list included either file. |

**Score:** 4/5 success criteria VERIFIED (SC1 at data and normalizer level, with visual half routed to human); SC5 WARNING.

### Requirements Coverage (DOOR-01 to DOOR-05)

REQUIREMENTS.md maps only DOOR-01 to DOOR-05 to Phase 37 (no orphans). Every ID is declared in plan frontmatter.

| Requirement | Source Plans | Description (abridged) | Status | Evidence |
| ----------- | ------------ | ---------------------- | ------ | -------- |
| DOOR-01 | 02, 03, 04, 05, 06, 12 | Explicit id and fixed position on every door; `along` gone; states preserved | SATISFIED | SC1 evidence above: structural check, `convert_doors --check` unchanged, snapshot compare 0 mismatches, glb ids match. Converter D-16 snap and oracle tests in `core/tests/test_door_geometry.py` and `test_door_convert.py` pass. |
| DOOR-02 | 01, 07, 08, 09, 13 | `along` door rejected with a naming message wherever loaded or saved | SATISFIED | SC2 evidence above. Exporter fail-fast (`deckplan_to_json.mjs`, plan 37-13). Save, load and render refusal tests pass. |
| DOOR-03 | 10 | Inkscape converter emits fixed-position doors with explicit ids | SATISFIED | SC3 evidence above. |
| DOOR-04 | 01, 07, 08, 12, 13 | Server, app, MCP and Blender share one door-status list; BROKEN valid everywhere or nowhere | SATISFIED | SC4 evidence above. D-05 decision applied: BROKEN is nowhere. Converter rewrites BROKEN to DAMAGED on data and state. |
| DOOR-05 | 11 | Schema docs and janus-skills describe only fixed-position doors | SATISFIED WITH WARNING | Schema doc and the three janus-skills SKILL files are clean. `DATA_DIRECTORY_GUIDE.md` and root `CONTEXT.md` still teach `along` (SC5 warning). The requirement text names "schema docs and janus-skills", so the literal scope is met. |

### Plan Must-Have Sweep

All 13 plans have SUMMARY files with `status: complete`. Each plan's must-haves were checked against the test evidence named below. Every named test passed in this verification run.

| Plan | Requirement | Key must-have evidence | Result |
| ---- | ----------- | ---------------------- | ------ |
| 37-01 | DOOR-02, DOOR-04 | `door_contract.py` structural rules, status frozenset, load marker, parity tests (`test_door_contract.py`) | VERIFIED |
| 37-02 | DOOR-01 | `tools/door_snapshot.mjs`, `before_snapshots.json` (210 doors), legacy fixtures present | VERIFIED |
| 37-03 | DOOR-01 | `core/door_geometry.py` port, `snap_to_wall` D-16 with `decimals`, `test_door_geometry.py` | VERIFIED |
| 37-04 | DOOR-01 | `core/door_convert.py` surgical patch, id pinning, `id_map`, verification, `test_door_convert.py` | VERIFIED |
| 37-05 | DOOR-01 | `convert_doors` command with dry-run, check, stage, file; atomic writes; state migrate; `test_convert_doors_command.py` (ordering and interruption tests at L407 and L551) | VERIFIED |
| 37-06 | DOOR-01 | Repo data converted: 0 `along`, pinned ids, commit trail (091165e, a55727e, 90f1182); migratedMaps six-file gate | VERIFIED |
| 37-07 | DOOR-02, DOOR-04 | `safe_write_yaml` gate; PUT, PATCH, list-append, map-edit refusals (400 naming door); mapedit derived-id helper removed (`_derive_door_id` absent) | VERIFIED |
| 37-08 | DOOR-02, DOOR-04 | `doorValidator.ts` golden vectors match Python; `doorNormalizer.ts` has no `deriveId`, `normalizeDoorsLenient`; `AuthoredDoorRel` absent | VERIFIED |
| 37-09 | DOOR-02 | `DeckplanFaultScreen.tsx` fixed text; `EncounterMapRenderer` refusal; GM-only `DoorDropNotice`; `DoorWarningStrip.tsx`; `doorRefusal` vitest suite | VERIFIED (visual items human) |
| 37-10 | DOOR-03 | `svg_to_map.py` fixed positions and ids; 31 converter tests; CI step in `docker-publish.yml` | VERIFIED |
| 37-11 | DOOR-05 | Schema doc pinned by `SchemaDocDoorTests`; janus-skills 8550e29 (3 files); `docs/runbooks/convert-doors.md` | VERIFIED for the scoped surfaces; SC5 WARNING for guide docs |
| 37-12 | DOOR-01, DOOR-04 | Full gate green (see Behavioral Spot-Checks); cronus and demeter `model.glb` rebuilt (commit bb10182) | VERIFIED (visual check queued as human) |
| 37-13 | DOOR-02, DOOR-04 | `deckplan_to_json.mjs` fail-fast, `--src`, lenient normalizer; `overlap_pair` fixture; `doorStatusParity.test.ts` | VERIFIED |

### Required Artifacts

| Artifact | Expected | Exists | Substantive | Wired | Status |
| -------- | -------- | ------ | ----------- | ----- | ------ |
| `core/door_contract.py` | One status list, structural validator, log helper | yes | yes (165 lines, full rules) | used by `encounter_state`, `gm_data_mapedit`, `gm_data_files`, `data_loader`, `door_convert` | VERIFIED |
| `core/door_geometry.py` | Along-door port and D-16 snap | yes | yes (513 lines) | used by `door_convert`; oracle tests | VERIFIED |
| `core/door_convert.py` | Surgical text-patch conversion | yes | yes (668 lines) | used by `convert_doors` | VERIFIED |
| `core/door_state_migrate.py` | ActiveView key migration | yes | yes (85 lines) | used by `convert_doors` | VERIFIED |
| `core/management/commands/convert_doors.py` | Re-runnable command | yes | yes (227 lines) | run in this verification: `--check` exits 0 | VERIFIED |
| `core/data_loader.py` (door report, ~L792-799) | Log plus marker | yes | yes | `payload_builder` and renderer consume the marker | VERIFIED |
| `core/views/gm_data_files.py` (`safe_write_yaml`) | Save refusal | yes | yes | PUT, PATCH, list-append, map-edit paths | VERIFIED |
| `src/components/domain/encounter/doors/doorValidator.ts` | TS validator matching Python | yes | yes | `EncounterMapRenderer`, `DeckplanPreviewPane` | VERIFIED |
| `src/components/domain/encounter/doors/doorNormalizer.ts` | Fixed-position only, lenient variant | yes | yes | `EncounterMapRenderer` (`normalizeDoorsLenient`), exporter | VERIFIED |
| `src/components/domain/encounter/DeckplanFaultScreen.tsx` | Fixed in-character text | yes | yes (text only when `details` is omitted) | `EncounterMapRenderer` wrapper | VERIFIED |
| `src/components/gm/views/deckplan/DoorWarningStrip.tsx` and `doorWarnings.ts` | GM editor warnings | yes | yes | `DeckplanPreviewPane` L224 | VERIFIED |
| `tools/svg_to_map.py` | Fixed-position, id-bearing output | yes | yes | `tools/test_svg_to_map.py` (31 tests) and CI | VERIFIED |
| `tools/blender/deckplan_to_json.mjs` | Fail-fast exporter | yes | yes | `normalizeDoorsLenient`, `--src` | VERIFIED |
| `data/ships/cronus/model.glb`, `data/ships/demeter/model.glb` | Rebuilt door nodes | yes | yes (door extras carry explicit ids and statuses) | hologram keys by `door_id` | VERIFIED (visual human) |
| `docs/schemas/schema-encounters.md` | Fixed-position only, rules | yes | yes | `SchemaDocDoorTests` (9 tests) | VERIFIED |
| `docs/runbooks/convert-doors.md` | icarium runbook | yes | yes (backup, dry-run, stop app and mcp, one-off run, check, restart) | text only; not executed | VERIFIED as text (operator-run) |
| `DATA_DIRECTORY_GUIDE.md`, root `CONTEXT.md` | Author docs | yes | still teach `along` | n/a | WARNING (SC5) |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `data_loader.py` | `payload_builder.py` to `EncounterMapDisplay` to `EncounterMapRenderer` | `door_structure_fault` on deck dicts | WIRED | Marker is set in the loader and reaches `mapData` through `current_deck`. |
| `safe_write_yaml` | PUT, PATCH, list-append, map-edit, MCP | structural check on `deckplan.yaml` | WIRED | Named refusal tests pass. |
| `convert_doors` | `door_convert` to `safe_write_yaml(validate_doors=False)` and `door_state_migrate` | pin and convert stages | WIRED | Ordering and interruption tests pass. |
| `deckplan_to_json.mjs` | `doorNormalizer.normalizeDoorsLenient` | per-deck placement | WIRED | Exit codes checked by plan 37-13; overlap fixture passes. |
| `doorValidator.ts` | `core/door_contract.py` | shared vectors `door_structure_vectors.json` | WIRED | Golden vectors pass in vitest. |
| `DeckplanPreviewPane` | `DoorWarningStrip` | `doorRows` | WIRED | Line 224. |
| `svg_to_map.py` | CI | `docker-publish.yml` step | WIRED | Line 59. |

### Data-Flow Trace (Level 4)

Door positions come from the deckplan YAML through the same normalizer the renderer uses. The snapshot compare runs against that normalizer, so the rendered positions match the oracle at the data level. Door statuses come from `ActiveView.encounter_door_status` keyed by pinned ids (migration tested). Visual confirmation is a human item.

### Behavioral Spot-Checks (run in this verification)

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Repo deckplans are structurally valid | `.venv/bin/python -I` script calling `core.door_contract.structural_errors` on all 6 files | 0 faults in every file | PASS |
| Conversion is idempotent on repo data | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py convert_doors --check` | `TOTAL: files=6 changed=0`, `RESULT: unchanged`, exit 0 | PASS |
| Door geometry and status unchanged | `node tools/door_snapshot.mjs compare --snapshots core/tests/fixtures/doors/before_snapshots.json --require-new-ids` | 210 checked, 0 mismatches, 1 known-bad | PASS |
| glb door nodes match deckplan | Python script reading the glb JSON chunk and the deckplan | cronus 83/83; demeter 69/70 (known-bad door absent, as the exporter drops it) | PASS with note |
| Full Django suite | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` | 657 tests, OK (2 skipped) | PASS |
| Door-focused Django modules | `manage.py test` on the six door-related test modules | 243 tests, OK | PASS |
| TypeScript | `pnpm run typecheck` | exit 0 | PASS |
| Full vitest suite | `pnpm vitest run` | 40 files, 1123 tests, all passed | PASS |
| SVG converter | `.venv/bin/python -m unittest tools.test_svg_to_map` | 31 tests, OK | PASS |

Probe execution (Step 7c): no `scripts/*/tests/probe-*.sh` exist and no PLAN declares one. Skipped.

## Warnings (non-blocking, human decision requested)

1. **SC5 / DOOR-05 scope (WARNING).** `DATA_DIRECTORY_GUIDE.md` lines 388-412 teach `along: 0.5` and `along: 0.25` as valid door forms and say the normalizer derives ids (`${roomA}__${roomB}__index`), which contradicts D-03. The root `CONTEXT.md` line 57 describes `along: 0..1`. Recommended fix: a short doc-only commit that rewrites those examples to the fixed `position` form with explicit ids. Decision needed: fix before closing the phase, or defer.
2. **Known pre-existing demeter fault (WARNING).** `corridor_2_b_door_0` has both rooms equal to `corridor_2_b` and sits at (14.5, 66). It is not on a valid shared edge, so it is dropped with a GM-visible notice and never drawn, as before this phase. It is absent from the demeter glb. Decision needed: fix the data or accept the notice.
3. **janus-skills resources copy (INFO).** `../janus-skills/resources/schema-encounters.md` line 430 still shows `along: 0.5`. Plan 37-11 deliberately did not edit `resources/`, so the sync workflow must run on a push to `main`. Nothing here pushed.
4. **Branch base (INFO).** `gsd/phase-37-fixed-position-doors` is based on the phase 36 branch (merge-base 68289cc), not on `main`. A PR against `main` will include earlier unmerged phase 36 and Blender commits. Consider this when shipping.
5. **Lint not run (INFO).** `ruff` is not installed in this environment. Summaries record that the new Python files were checked by AST and style only.
6. **Schema-edge check (INFO).** `structural_errors` skips a `doors` value that is not a list (for example a mapping) without reporting it. No plan requires that case, and no shipped file has one, but it is a gap in the "structural faults are never silent" rule. Consider a follow-up.
7. **ROADMAP checkbox (INFO).** The top-level `- [ ] Phase 37` line in ROADMAP.md is still unchecked, though the phase section reads 13/13 plans complete. The orchestrator should tick it when it closes the phase.

## Prohibitions (must_haves.prohibitions)

All prohibitions in the plans are tagged `verification: test`. Each has a named enforcement test or a direct check:

- Server never repairs an invalid door (37-01, 37-07): `test_gm_data_files` refusal tests; `test_door_contract` BROKEN and along cases. PASS.
- convert_doors never touches live icarium (37-05): `test_the_command_module_imports_no_network_or_process_library` (test_convert_doors_command.py L257); no ssh or icarium references in the command. PASS.
- Player refusal shows no names or ids (37-09): `EncounterMapRenderer.doorRefusal.test.tsx` L85-100. PASS.
- Runbook and skill edits do not change live data in this phase (37-11), and 37-06 and 37-12 do not touch live data: enforced by process only. Commits touch repo paths only. **Flagged: unverified-prohibition, human review recommended.** The runbook (D-18) does instruct a future live run; the prohibition is read as "not performed in this phase", and the human should confirm that reading.

## Human Verification Required

The following items need a person at a browser or with host access. They are listed in the frontmatter as `human_verification`:

1. GM map and player display for each converted ship, compared with `before_snapshots.json`.
2. Hologram door status colours on cronus and demeter after the glb rebuild.
3. Fault path: the editor strip, the 400 refusal on save, and the player fault screen (no names).
4. GM-only dropped-door notice for demeter.
5. Decision on demeter `corridor_2_b_door_0`.
6. Decision on `DATA_DIRECTORY_GUIDE.md` and root `CONTEXT.md`.
7. icarium rollout by an operator (dry-run first, backup first). Not executed here.
8. Push of janus-skills 8550e29 and merge of the console branch.

## Gaps Summary

None. No truth FAILED, no artifact MISSING or STUB, no key link NOT_WIRED, and no debt markers (TBD, FIXME, XXX, TODO, HACK) in any phase-modified implementation file. Empty-input guard returns in the new modules are legitimate.

## Overall Status Rationale

- No FAILED truths and no blockers, so not `gaps_found`.
- Human items are present (visual checks, icarium operation, push), so `human_needed`.
- SC5 is a WARNING, which does not change the status but needs a decision.

---

_Verified: 2026-12-02T17:23:23Z_
_Verifier: Claude (gsd-verifier)_
