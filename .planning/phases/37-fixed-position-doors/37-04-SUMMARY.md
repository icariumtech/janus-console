---
phase: 37-fixed-position-doors
plan: 04
subsystem: backend-conversion
tags: [python, door-conversion, surgical-text-patch, id-pinning, idempotent, verification]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "plan 37-01 core/door_contract.py (structural_errors) and plan 37-03 core/door_geometry.py (resolve_along, snap_to_wall, distance_to_wall)"
provides:
  - "core/door_convert.py: convert_text(text, stage) -> ConversionResult, verify_conversion, derive_legacy_key, fmt_number, STAGES, SAFE_ID_PART"
  - "id_map from each old derived key (a__b__index, index from the ORIGINAL list) to the new explicit id, for the live-state migration in plan 37-05"
  - "core/tests/test_door_convert.py: 68 tests, fixture-driven over all six frozen legacy deckplans"
affects: [37-05, 37-06]

actuals:
  tokens: 15560
  tasks: 3
  commits: 6
plan_head_before: 0a5f756fb23dc6977eb5c4c3447f2230dd0fc7f9
plan_head_after: 3132651a555b779278a401cb810d2d522a24cd8f
commits: 6

tech-stack:
  added: []
  patterns:
    - "Surgical line patch: scan door entries by line, re-parse each entry and require it to equal the parsed door, patch only matched tokens, never emit text from a parsed document (D-14)"
    - "Verification reads every written number back from the AFTER text and measures it against an independently resolved wall"
    - "Any error returns the input text and an error list; no partial result"

key-files:
  created:
    - core/door_convert.py
    - core/tests/test_door_convert.py
  modified: []

key-decisions:
  - "x and y are formatted with SnapResult.decimals, the angle with 3 decimals; verify_conversion enforces the 1e-4 wall limit on the written text, so a fixed 3-decimal write on a diagonal wall is rejected (checked by a mutation test)"
  - "The line-level guarantee is a layout comparison, not a diff: lines outside every door entry must be byte-identical (an entry collapses to a marker) and full-line comments inside an entry must be unchanged and in order"
  - "Stage convert refuses doors that have no id (structural missing-id), so ids must be pinned first, which is the D-15 order; pin then convert equals all"
  - "A door with both along and position is refused rather than guessed; a blank or null id key is replaced in place, never duplicated"
  - "A file whose door lists cannot be paired one to one with the parsed YAML (for example an inline doors: [ ... ] list) is refused with an error instead of patched"

requirements-completed: [DOOR-01]

coverage:
  - id: D1
    description: "convert_text pins ids, converts along to position and rewrites BROKEN to DAMAGED by editing only door lines or blocks, in flow and block style, keeping comments, key order, quote style and line endings"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_convert.py#ConvertTextFlowTests, CronusBlockTests, DemeterFlowTests, BlockLayoutTests, StatusRewriteTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "Pinned ids are <first room>_door_N, continuing from the highest existing number, never reused, unique across all decks; id_map keys equal the snapshot derived ids of all 152 id-less doors"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_convert.py#IdPinningTests, CronusBlockTests.test_id_map_matches_the_snapshot_derived_keys, DemeterFlowTests, SixFixturesTests.test_id_maps_match_the_snapshot"
        status: pass
    human_judgment: false
  - id: D3
    description: "Every converted position, as written to the text, is within 1e-4 of its wall (diagonal wall at 4 decimals) and within 0.126 per axis and 0.01 degrees of the TypeScript oracle, for all 117 along doors"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_convert.py#DiagonalWallPrecisionTests, SixFixturesTests.test_positions_match_the_oracle_and_other_doors_are_identical, SixFixturesTests.test_all_117_written_positions_are_within_1e_4_of_their_walls"
        status: pass
    human_judgment: false
  - id: D4
    description: "Idempotent, stage-composable, empty-doors safe, and refusing: every error returns the input text with all causes listed"
    requirement: "DOOR-01"
    verification:
      - kind: test
        ref: "core/tests/test_door_convert.py#SixFixturesTests.test_no_errors_and_idempotent_second_pass, StageTests, EmptyDoorsTests, RefusalTests, VerifyConversionTests"
        status: pass
    human_judgment: false
---

# Phase 37 Plan 04: Door conversion engine Summary

**A pure text-in, text-out engine that pins `<room>_door_N` ids, replaces each `along` door with a wall-verified fixed position and rewrites BROKEN to DAMAGED by patching only door lines, proven on all six shipped legacy deckplans (152 ids pinned, 117 doors converted, second pass a no-op).**

## Accomplishments

- `core/door_convert.py` (stdlib, PyYAML, `door_geometry`, `door_contract`): `convert_text(text, stage)` with stages `pin`, `convert`, `all`; `pin` then `convert` composes to exactly the text `all` produces (test on cronus).
- Surgical patching in both layouts. Flow entries get `id: ..., ` right after the opening brace and `along: N` replaced inside the braces. Block entries get the `along` line replaced in place (trailing comment kept), the `id:` line appended at the key indent, CRLF and a missing final newline preserved.
- Every entry is re-parsed on its own and must equal the parsed door before anything is patched, and entry and door counts must match per deck, otherwise the file is refused (T-37-08).
- D-16 precision: x and y are written at `SnapResult.decimals`. The diagonal-wall case (shared edge (0,0)-(7,3) at one third) is written with 4 decimals; the test first asserts that 3 decimals would be more than 1e-4 off the wall, and a mutation test cutting the written x to 3 decimals makes `verify_conversion` fail naming the door.
- `verify_conversion(before, after, stage)` re-parses both texts: non-door document unchanged, door set and order unchanged, only `id`, `along`, `position` and `status` BROKEN to DAMAGED may differ (limited per stage), existing ids never change, new ids unique, written positions on the wall (1e-4), within 0.126 per axis and 0.01 degrees of the resolved point, lines outside door entries and comments inside them byte-identical.
- All six fixtures: 152 pinned (cronus 82, demeter 70), 117 converted, `id_map` equals the snapshot derived ids, `structural_errors` empty on every output, and a second `convert_text` returns identical text, `changed` False and empty lists.
- Plan-level verification `core.tests.test_door_convert core.tests.test_door_geometry core.tests.test_door_contract`: 150 tests OK.

## Task Commits

1. Task 1 (tracer) RED `f6957b6`, GREEN `8d9ba38`: flow-style base_alpha end to end against the oracle, diagonal-wall precision, no YAML re-write
2. Task 2 RED `7239974`, GREEN `23aa11a`: block style (cronus), id pinning and `id_map` (cronus plus demeter), BROKEN rewrite, exterior doors
3. Task 3 RED `dced05c`, GREEN `3132651`: line-level verification, stages, idempotence, empty and refusal cases, all six fixtures

Tracer verified end-to-end before expansion (auto mode path): base_alpha matched the oracle (3 converted lines, 2 position doors byte-identical), then the same engine passed the full six-fixture gate.

## TDD Gate Compliance

All three tasks followed RED then GREEN with `test(37-04)` before `feat(37-04)`. RED was a real assertion failure each time (the `door_convert.py` skeleton committed with the first RED lets the target tests import and fail on their assertions: unchanged text, zero converted, missing ids, and for task 3 the three comment and layout rejections). Task 2 and task 3 REDs also contained tests that already passed because earlier code covered them (flow ids, mutation of a swapped pair, the diagonal 3-decimal cut); they are regression guards, the failing ones drove the new code.

## Deviations from Plan

**1. [Rule 3 - Blocking/design] Line-level check implemented as a layout comparison instead of `difflib.SequenceMatcher` opcodes**
- **Found during:** Task 3 design
- **Issue:** the plan describes a SequenceMatcher diff whose non-equal opcodes must fall in door blocks. With 70 identical `type: standard` style lines (demeter) a diff can align inserted lines to the wrong neighbour and is slow without disabling junk heuristics.
- **Fix:** `_layout_of` locates entries in both texts with the same scanner and compares the lines outside every entry exactly (entry collapsed to a marker) plus the full-line comments inside each entry. It is stricter (any outside change fails) and deterministic.
- **Files modified:** core/door_convert.py
- **Commit:** `3132651`

**2. [Rule 2 - Missing critical] Extra refusals not listed in the plan**
- A door with both `along` and `position` is an error (it would otherwise gain a duplicate `position` key); a blank or null `id` key is replaced in place rather than getting a second `id` line (the plan says it "counts as having none" but not how to patch it); a bare `\r` line break or a flow entry spread over several lines is refused.
- **Commit:** `8d9ba38`, `23aa11a`

**Total deviations:** 2 (1 design substitution with a stricter result, 1 set of extra safety refusals). **Impact:** none on the plan's behavior or acceptance criteria.

Schema Sync: judged and recorded in the plan; no `docs/schemas` change (pure text-in, text-out engine and tests, nothing read by the loader, save paths or renderer, nothing written to the data directory).

## Issues Encountered

- demeter's door `corridor_2_b_door_4` (rooms `[corridor_2_b, corridor_2_b]`, position (14.5, 66)) is already dropped by the TypeScript renderer ("does not lie on shared edge", `resolved: null` in the snapshot). The engine pins it (`corridor_2_b_door_N`, old key `corridor_2_b__corridor_2_b__4`) and leaves its position as authored; the oracle test accepts the absent snapshot position for that one door. This is a pre-existing data fault, not fixed here.
- `ruff` is not installed in the shared `.venv`, so lint was not run; an AST check found no unused imports or names.

## Known Stubs

None.

## Threat Flags

None. No new network, auth or file surface; the engine reads and returns strings. T-37-07 (unsafe room id) is mitigated by a full-match `SAFE_ID_PART` that rejects rather than escapes, T-37-08 by entry re-parse, count checks and `verify_conversion` with revert, T-37-09 by the 117-door oracle test plus the written-number on-wall check and its 3-decimal mutation test, T-37-10 by `pinned` and `id_map`, T-37-SC by no install.

## Next Phase Readiness

Plan 37-05 wraps `convert_text` in `manage.py convert_doors`: run stage `pin` then `convert` (or `all`), use `ConversionResult.id_map` to migrate `ActiveView.encounter_door_status` keys in the same run, print `pinned`, `converted` and `status_rewrites` for `--dry-run`, and write only when `errors` is empty. `convert_text` on already converted text returns no change and no error, so the command is idempotent.

## Self-Check: PASSED

- FOUND: core/door_convert.py, core/tests/test_door_convert.py
- FOUND commits: f6957b6, 8d9ba38, 7239974, 23aa11a, dced05c, 3132651
- Plan verification: 150 tests OK
