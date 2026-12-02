---
phase: 37-fixed-position-doors
verified: 2026-12-02T22:10:00Z
status: human_needed
score: 5/5 must-haves verified (roadmap SC1-SC5); 5/5 requirement IDs accounted for (DOOR-01..DOOR-05); 3 human items open
behavior_unverified: 0
overrides_applied: 0
covered_files: [".github/workflows/docker-publish.yml",".planning/phases/37-fixed-position-doors/37-01-PLAN.md",".planning/phases/37-fixed-position-doors/37-01-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-02-PLAN.md",".planning/phases/37-fixed-position-doors/37-02-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-03-PLAN.md",".planning/phases/37-fixed-position-doors/37-03-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-04-PLAN.md",".planning/phases/37-fixed-position-doors/37-04-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-05-PLAN.md",".planning/phases/37-fixed-position-doors/37-05-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-06-PLAN.md",".planning/phases/37-fixed-position-doors/37-06-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-07-PLAN.md",".planning/phases/37-fixed-position-doors/37-07-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-08-PLAN.md",".planning/phases/37-fixed-position-doors/37-08-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-09-PLAN.md",".planning/phases/37-fixed-position-doors/37-09-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-10-PLAN.md",".planning/phases/37-fixed-position-doors/37-10-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-11-PLAN.md",".planning/phases/37-fixed-position-doors/37-11-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-12-PLAN.md",".planning/phases/37-fixed-position-doors/37-12-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-13-PLAN.md",".planning/phases/37-fixed-position-doors/37-13-SUMMARY.md",".planning/phases/37-fixed-position-doors/37-14-PLAN.md",".planning/phases/37-fixed-position-doors/37-14-SUMMARY.md","CONTEXT.md","DATA_DIRECTORY_GUIDE.md","core/data_loader.py","core/door_contract.py","core/door_convert.py","core/door_geometry.py","core/door_state_migrate.py","core/encounter_state.py","core/management/commands/convert_doors.py","core/tests/fixtures/door_structure_vectors.json","core/tests/fixtures/doors/before_snapshots.json","core/tests/fixtures/doors/exporter/overlap_pair.deckplan.yaml","core/tests/fixtures/doors/legacy/base_alpha.deckplan.yaml","core/tests/fixtures/doors/legacy/campaign_ship.deckplan.yaml","core/tests/fixtures/doors/legacy/cronus.deckplan.yaml","core/tests/fixtures/doors/legacy/demeter.deckplan.yaml","core/tests/fixtures/doors/legacy/patrol_gunboat.deckplan.yaml","core/tests/fixtures/doors/legacy/somnus.deckplan.yaml","core/tests/test_convert_doors_command.py","core/tests/test_deckplan_data.py","core/tests/test_door_contract.py","core/tests/test_door_convert.py","core/tests/test_door_geometry.py","core/tests/test_gm_api.py","core/tests/test_gm_data_files.py","core/tests/test_mcp_server_errors.py","core/views/gm_data_files.py","core/views/gm_data_mapedit.py","data/campaign/ship/deckplan.yaml","data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml","data/ships/cronus/deckplan.yaml","data/ships/cronus/location.yaml","data/ships/cronus/model.yaml","data/ships/demeter/deckplan.yaml","data/ships/patrol_gunboat/deckplan.yaml","data/ships/somnus/deckplan.yaml","docs/runbooks/convert-doors.md","docs/schemas/schema-encounters.md","mcp_server.py","src/components/domain/encounter/DeckplanFaultScreen.tsx","src/components/domain/encounter/EncounterMapRenderer.tsx","src/components/domain/encounter/__tests__/EncounterMapRenderer.doorRefusal.test.tsx","src/components/domain/encounter/doors/__tests__/doorNormalizer.test.ts","src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts","src/components/domain/encounter/doors/__tests__/doorValidator.test.ts","src/components/domain/encounter/doors/__tests__/migratedMaps.test.ts","src/components/domain/encounter/doors/doorNormalizer.ts","src/components/domain/encounter/doors/doorValidator.ts","src/components/domain/hologram/__tests__/hologramStyle.test.ts","src/components/domain/hologram/hologramStyle.ts","src/components/gm/views/deckplan/DeckplanPreviewPane.tsx","src/components/gm/views/deckplan/DoorWarningStrip.tsx","src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.doorWarnings.test.tsx","src/components/gm/views/deckplan/__tests__/doorWarnings.test.ts","src/components/gm/views/deckplan/doorWarnings.ts","src/types/encounterMap.ts","tools/blender/deckplan_to_json.mjs","tools/blender/export_ship.py","tools/door_snapshot.mjs","tools/svg_to_map.py","tools/test_svg_to_map.py"]
covered_digest: "v4:sha256:6b01872474a5105c5ebb87283336e97467b6a66a728ac383e40b035f2e42b857"
re_verification:
  previous_status: human_needed
  previous_score: "4/5 roadmap success criteria (SC5 warning)"
  gaps_closed:
    - "G-37-6: DATA_DIRECTORY_GUIDE.md 'Door definitions' and section 15 door checklist line, and root CONTEXT.md Door term and example dialogue, now teach only fixed-position doors with explicit ship-unique ids (commits 8a6e835, 990e7da, ba73bc8)"
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "icarium rollout by an operator following docs/runbooks/convert-doors.md: back up first, deploy, run --dry-run, stop app and mcp, run the real conversion, run --check, restart."
    expected: "Live door state keys migrate; the first run is the dry run. Nothing in this verification touched icarium."
    why_human: "Live data and host layout are not reachable from this repo, and the runbook calls the real run one-way. UAT test 7 is recorded as blocked (not performed)."
  - test: "Push janus-skills commit 8550e29 (local main is 7 commits ahead of origin/main, nothing pushed) and merge the console branch so the schema sync workflow refreshes janus-skills/resources."
    expected: "../janus-skills/resources/schema-encounters.md (line 430 still shows `along: 0.5`) is replaced by the synced copy."
    why_human: "Push and merge are the user's decision. UAT test 8 is recorded as blocked."
  - test: "Review the flagged prohibition: plan 37-11 says runbook and skill edits must not instruct or perform any change to live icarium data from this phase. Plans 37-06 and 37-12 say the same about live data and the host. These are tagged verification: test but enforced by process only, with no test wired."
    expected: "A human confirms that the runbook (text for a person to run later, backup-first) meets the prohibition as read, or records an accepted exception."
    why_human: "Unverified-prohibition flag (ADR-550). The verifier cannot confirm intent for a process-enforced constraint."
---

# Phase 37: Fixed-Position Doors - Verification Report (Re-verification)

**Phase Goal:** Every door in every map has a stable id and a fixed position, so the 3D generator, the Blender write-back and door dragging all work from one unambiguous door model.
**Verified:** 2026-12-02T22:10:00Z
**Status:** human_needed
**Re-verification:** Yes, after gap closure plan 37-14 (UAT gap G-37-6)

Gap G-37-6 is closed. No truth FAILED, no artifact MISSING or STUB, no key link NOT_WIRED, and no regression since the 17:23Z verification. Status stays `human_needed` because three human items are still open: UAT tests 7 and 8 (both recorded blocked) and one flagged, process-enforced prohibition.

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| SC1 | Every door in every shipped deckplan has an explicit id and a fixed position; no `along` remains; states are preserved | VERIFIED | Re-run this pass: `structural_errors` over all six `data/**/deckplan.yaml` gives 0 errors in every file. `manage.py convert_doors --check` gives `TOTAL: files=6 changed=0 pinned=0 converted=0 status_rewrites=0`, `RESULT: unchanged`. `node tools/door_snapshot.mjs compare --snapshots core/tests/fixtures/doors/before_snapshots.json --require-new-ids`: 210 checked, 0 mismatches, 1 known-bad (demeter corridor_2_b, pre-existing). Visual half confirmed by user: UAT tests 1 and 2 pass. |
| SC2 | Saving a deckplan with an `along` door is refused naming the door; loading reports it by name | VERIFIED | Carried from the 17:23Z run. Named refusal tests in `core/tests/test_gm_data_files.py` (PUT, PATCH, map-edit). Loader fault marker and `EncounterMapRenderer` refusal covered by `EncounterMapRenderer.doorRefusal.test.tsx`. No code path has changed since (see Regression check). Visual fault path confirmed by UAT test 3 (pass). Dropped-door GM notice confirmed by UAT test 4 (pass). |
| SC3 | `svg_to_map.py` on an Inkscape SVG produces doors that all have explicit ids and fixed positions | VERIFIED | Carried from the 17:23Z run (`tools/test_svg_to_map.py`, 31 tests, CI step in `.github/workflows/docker-publish.yml`). Not re-executed this pass; no code path changed. |
| SC4 | BROKEN, and any status, is accepted or rejected the same way by the server, app, MCP and Blender export | VERIFIED | Carried from the 17:23Z run: single list in `core/door_contract.py`, mirrored in `src/types/encounterMap.ts`, `doorStatusParity.test.ts` checks set equality. Full vitest suite reported green by the orchestrator (40 files, 1123 tests). |
| SC5 | Schema docs and janus-skills describe only fixed-position doors; nothing tells an author to use `along` | VERIFIED | Was WARNING at 17:23Z; now closed by 37-14. Author docs: `DATA_DIRECTORY_GUIDE.md` lines 377-455 (Door definitions) and line 864 (section 15 checklist) teach only the fixed-position form. `CONTEXT.md` lines 15-17 (Door term) and line 57 (dialogue) say explicit id plus fixed `position`. Schema doc `docs/schemas/schema-encounters.md` has a `## Door Fields` section (line 156), unchanged. janus-skills source commit 8550e29 (local) is clean. The published copy `janus-skills/resources/schema-encounters.md` still shows `along` until the sync runs; this is tracked as human item 2. |

**Score:** 5/5 success criteria VERIFIED. Human items are visual and operational checks that the user has already confirmed through UAT (tests 1-4), plus the three open items below.

### Gap Closure: G-37-6 (UAT test 6)

| Plan 37-14 must-have | Result | Evidence |
| -------------------- | ------ | -------- |
| Door definitions section teaches one form: required explicit id (first-listed room, `_door_N`, unique across all decks), rooms, required `position {x, y, angle}`, optional width and type, status from the five values; no optional-id wording and no generated-id wording | VERIFIED | Read `DATA_DIRECTORY_GUIDE.md` lines 377-455. `id (required)` is stated, uniqueness is ship-wide, and no derived-id or `__index` wording remains (grep for `derive`, `__index` returns nothing in either doc). |
| The yaml example parses and passes `core.door_contract.check_deckplan_data` with zero issues | VERIFIED | Re-run this pass: the 3-door example was extracted from the guide, parsed with PyYAML, and gave `check_deckplan_data: []` and `structural_errors: []`. |
| Bad-door behaviour stated: refused on save (HTTP 400 naming the door, file unchanged); not drawn on load (fixed fault text, GM sees exact errors); off-wall or overlapping door dropped with a GM-only warning | VERIFIED | Text matches the server contract (D-08 to D-12). Refusal behaviour carried from the 17:23Z tests. Player fault text confirmed by UAT test 3. |
| Legacy files point at `convert_doors` and `docs/runbooks/convert-doors.md` (backup first), and at `docs/schemas/schema-encounters.md` for full rules; no host command reproduced | VERIFIED | Pointers at guide lines 446-451 and the Migration note. `grep` for `ssh`, `icarium`, `docker`, `manage.py`, `sudo`, `/opt/` in lines 377-455 returns nothing. |
| Section 15 checklist door line requires explicit id unique across decks, rooms that exist, fixed position on a shared edge, and no relational placement | VERIFIED | `DATA_DIRECTORY_GUIDE.md` line 864. |
| CONTEXT.md Door term says explicit ship-unique id and fixed position; dialogue says YAML stores id, rooms and `position {x, y, angle}` and that the relational key is refused; loader output shape includes `id` | VERIFIED | `CONTEXT.md` lines 15-17 and line 57 (`{id, x, y, angle, width, roomA, roomB}`). |
| Every remaining relational-key mention sits on a refusal line or points at convert_doors | VERIFIED | `grep -n along DATA_DIRECTORY_GUIDE.md CONTEXT.md` returns exactly two lines: guide line 429 (`A door with an along key is refused on save and on load.`) and CONTEXT.md line 57 (`along placement is refused on save and on load`). |

The UAT-specified grep passes. Commits 8a6e835, 990e7da and ba73bc8 touch only `DATA_DIRECTORY_GUIDE.md`, `CONTEXT.md`, and planning files (confirmed with `git show --stat`). Neither file is read by any test. The only hit in `core/tests` is a docstring in `test_gm_api.py` that names the endpoint. No TBD, FIXME, XXX, TODO or HACK marker is added in the 37-14 diff.

### UAT Carry-Forward (37-UAT.md)

| UAT | Recorded result | Carried status in this verification |
| --- | --------------- | ---------------------------------- |
| 1. GM and player map placement, six ships | pass | Closed. Not an open human item. |
| 2. Hologram door status after glb rebuild | pass | Closed. |
| 3. Fault path in deckplan editor and player fault screen | pass | Closed. |
| 4. GM-only dropped-door notice for demeter | pass | Closed. |
| 5. Demeter `corridor_2_b_door_0` decision | pass, accepted GM warning as permanent state | Closed as a decision. The known-bad door stays a pre-existing data fact, shown to the GM. |
| 6. Stale `along` teaching in author docs | issue (G-37-6) | Closed by plan 37-14. See the Gap Closure section. |
| 7. icarium rollout by an operator | blocked | OPEN. Human item 1. |
| 8. Push janus-skills 8550e29, merge console branch | blocked | OPEN. Human item 2. |

**Bookkeeping note:** `37-UAT.md` is not edited by this verification. Its frontmatter still reads `status: diagnosed`, and gap G-37-6 still reads `status: failed`. Whoever owns UAT should mark G-37-6 closed by commits 8a6e835, 990e7da and ba73bc8.

### Requirements Coverage (DOOR-01 to DOOR-05)

REQUIREMENTS.md maps only DOOR-01 to DOOR-05 to Phase 37 (no orphans). Every ID is declared in plan frontmatter. Each checkbox is already `[x]`.

| Requirement | Source Plans | Status | Evidence |
| ----------- | ------------ | ------ | -------- |
| DOOR-01 | 02, 03, 04, 05, 06, 12 | SATISFIED | SC1 evidence above (re-run this pass). |
| DOOR-02 | 01, 07, 08, 09, 13 | SATISFIED | SC2 evidence (carried). Exporter fail-fast in `deckplan_to_json.mjs` (plan 37-13). |
| DOOR-03 | 10 | SATISFIED | SC3 evidence (carried). |
| DOOR-04 | 01, 07, 08, 12, 13 | SATISFIED | SC4 evidence (carried). |
| DOOR-05 | 11, 14 | SATISFIED | Was SATISFIED WITH WARNING at 17:23Z. Plan 37-14 added the author docs (`DATA_DIRECTORY_GUIDE.md`, root `CONTEXT.md`) that were the warning. Schema doc and the three janus-skills SKILL.md files are clean at source. The published janus-skills resources copy is a sync item (human item 2). |

No orphaned requirements. DOOR-05 is now declared by two plans (11 and 14).

### Plan Must-Have Sweep

| Plan | Requirement | Result | Note |
| ---- | ----------- | ------ | ---- |
| 37-01 to 37-13 | DOOR-01 to DOOR-04 | VERIFIED (carried) | No code path changed since 17:23Z. See Regression check. |
| 37-14 | DOOR-05 | VERIFIED | All eight must-haves checked (Gap Closure section). |

### Artifacts (plan 37-14)

| Artifact | Expected | Exists | Substantive | Wired | Status |
| -------- | -------- | ------ | ----------- | ----- | ------ |
| `DATA_DIRECTORY_GUIDE.md` | Fixed-position-only door teaching; section 15 checklist line | yes | yes (Door definitions 377-455; line 864) | served raw by `core/views/gm_data_files.py` (`/api/gm/data-schema`) | VERIFIED |
| `CONTEXT.md` | Door term and dialogue aligned | yes | yes (lines 15-17, 57) | glossary, no code consumer | VERIFIED |

### Key Link Verification (plan 37-14)

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `DATA_DIRECTORY_GUIDE.md` Door definitions | `core/door_contract.py` | yaml example through `check_deckplan_data` | WIRED | Re-run: 3 doors, 0 issues. |
| `DATA_DIRECTORY_GUIDE.md` | `docs/runbooks/convert-doors.md` | legacy pointer and Migration note | WIRED | Pointer present in the section. |
| `DATA_DIRECTORY_GUIDE.md` | `docs/schemas/schema-encounters.md` | full-rules pointer to Door Fields | WIRED | Heading `## Door Fields` at schema line 156. |

### Behavioral Spot-Checks (run in this verification)

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Repo deckplans structurally valid | `.venv/bin/python -I` script calling `core.door_contract.structural_errors` on all six `data/**/deckplan.yaml` | 0 errors in every file | PASS |
| Guide yaml example passes the server contract | same method, on the example extracted from `DATA_DIRECTORY_GUIDE.md` | 3 doors, `check_deckplan_data: []`, `structural_errors: []` | PASS |
| Conversion idempotent on repo data | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py convert_doors --check` | `TOTAL: files=6 changed=0`, `RESULT: unchanged` | PASS |
| Door geometry and status unchanged | `node tools/door_snapshot.mjs compare --snapshots core/tests/fixtures/doors/before_snapshots.json --require-new-ids` | 210 checked, 0 mismatches, 1 known-bad | PASS |

Carried from the 17:23Z run and not re-executed this pass: full Django `core` suite (657 tests, OK), door module subset (243 tests), `pnpm run typecheck` (exit 0), `tools.test_svg_to_map` (31 tests, OK). The orchestrator reports the full vitest suite green after 37-14 (40 files, 1123 tests). This pass changed only Markdown, and no test reads the two changed files.

Probe execution (Step 7c): no `scripts/*/tests/probe-*.sh` exist and no PLAN declares one. Skipped.

### Regression Check

Commit `7122650` is the last commit before the 17:23Z verification. `git diff --stat 7122650 HEAD` over `core`, `src`, `tools`, `data`, `docs`, `mcp_server.py` and `.github` is empty. Every change since then is documentation or planning. The prior test evidence therefore still applies to the code. Regressions: none.

### Anti-Patterns

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `DATA_DIRECTORY_GUIDE.md` | n/a | No debt markers added in 37-14 | none | none |
| `CONTEXT.md` | 65 | "Legacy door model ... synthetic ids `${room.id}_door_${index}`" | INFO | Historical glossary note on the retired Phase-21 room-nested model. It does not teach `along` and is labelled legacy. No action required. |

### Human Verification Required

These are the only open items. They are also in the `human_verification` frontmatter.

1. **icarium rollout (UAT 7, blocked).** Follow `docs/runbooks/convert-doors.md`: back up first, deploy, `--dry-run`, stop app and mcp, real conversion, `--check`, restart. Live door state keys migrate. Not performed in this phase, and the repo cannot reach the host.
2. **janus-skills publish and merge (UAT 8, blocked).** Push janus-skills `8550e29` (local main is 7 commits ahead of origin), then merge the console branch so the sync refreshes `janus-skills/resources/schema-encounters.md`. Line 430 still shows `along: 0.5` until then.
3. **Flagged prohibition (ADR-550 unverified-prohibition).** Plans 37-06, 37-11 and 37-12 say no live icarium data is changed in this phase. These are tagged `verification: test` but are enforced by process only. The runbook is text for a person to run later, and it says to back up first. A human should confirm that reading or record an accepted exception.

Resolved since 17:23Z (no longer open): UAT 1-5 (user pass) and UAT 6 (G-37-6, closed by 37-14).

### Carried Info Items (non-blocking)

- Demeter `corridor_2_b_door_0` (both rooms `corridor_2_b`, off the shared edge) is dropped with a GM-only notice. UAT 5 accepted this as the permanent state.
- `structural_errors` skips a `doors` value that is not a list without reporting it (from 17:23Z; no shipped file has one). Consider a follow-up.
- `ruff` was not run. Python checks were AST and style only (from 17:23Z).
- ROADMAP.md top-level `- [ ] **Phase 37` checkbox (line 81) is still unchecked. The orchestrator should tick it at phase close.
- Branch base is resolved. `git merge-base main HEAD` is `68289cc`, and `main` is an ancestor of HEAD (112 commits ahead of main). The 17:23Z INFO about a phase-36 base no longer applies.

## Gaps Summary

None. G-37-6 is closed. No truth is FAILED. No artifact is MISSING or STUB. No key link is NOT_WIRED. No regressions were found against the 17:23Z verification.

## Overall Status Rationale

- No FAILED truths, no blockers, so not `gaps_found`.
- Three open human items (UAT 7, UAT 8, flagged prohibition), so `human_needed`.
- Not `passed`, because `passed` requires an empty human section.

---

_Verified: 2026-12-02T22:10:00Z_
_Verifier: Claude (gsd-verifier)_
