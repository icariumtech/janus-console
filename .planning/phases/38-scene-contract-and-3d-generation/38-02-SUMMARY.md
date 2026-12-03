---
phase: 38-scene-contract-and-3d-generation
plan: 02
subsystem: api
tags: [django, deckplan, rotation, structural-fault, loader, schema-doc, tdd, golden-vectors]

requires:
  - phase: 37-door-contract
    provides: door_structure_fault loader stamp, log-once-per-file-version pattern, committed Python-to-TypeScript vectors, schema-doc pin test pattern
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 01 server tracer (grid_center, dev_3d)
provides:
  - core/deck_rotation.py, the one pure Python definition of valid and mixed deck rotation (VALID_ROTATIONS, normalized_rotation, rotation_fault_kind, rotation_summary, log_rotation_issue, reset_rotation_warnings)
  - rotation_structure_fault, a bare boolean the loader stamps on every deck of a mixed or invalid deckplan (separate from door_structure_fault)
  - core/tests/fixtures/deck_rotation_vectors.json, 23 shared golden cases with the approved GM lines for the plan 05 TypeScript mirror
  - docs/schemas/schema-encounters.md Deck rotation rule subsection, pinned by a mutation-tested test
affects: [38-05 TypeScript rotation check and 2D refusal, 38-09 editor rotation warning row, 38-10 viewer-aware model fault gate, 38-11 generated-ship renderer, 43 Blender rotation, 47 default_view rotation_offset]

actuals:
  tokens: 10600
  tasks: 3
  commits: 6

plan_head_before: 815df3cc82dc5e1d4ad854a9ddc2baaa77896f94
plan_head_after: 5f6bc837d8bf2ffaa75425b67060ca922f7f8a13

tech-stack:
  added: []
  patterns:
    - "Pure stdlib rule module with a bounded once-per-(source, version, kind) warning set, mirroring door_contract"
    - "A second, independent guarded loader block that stamps a bare boolean on every deck dict, so current_deck carries it with no deck_hulls"
    - "Shared golden JSON vectors holding both the rule result and the approved GM copy, read by Python now and TypeScript in plan 05"
    - "Schema-doc pin function with mutation tests (real doc clean, each required sentence removable)"

key-files:
  created:
    - core/deck_rotation.py
    - core/tests/test_deck_rotation.py
    - core/tests/fixtures/deck_rotation_vectors.json
  modified:
    - core/data_loader.py
    - docs/schemas/schema-encounters.md

key-decisions:
  - "A bool is rejected explicitly by normalized_rotation, so False never passes as a rotation of 0 and True never as 1; NaN and infinity fail is_integer and are invalid"
  - "rotation_summary reads an absent or null rotation as 0 and an absent id as an empty string, so logs and the GM lines use the same convention"
  - "Invalid wins over mixed in rotation_fault_kind; one kind per deckplan keeps the wire flag and the GM heading unambiguous"
  - "The rotation flag is its own key and its own loader block; a door fault never sets it and a rotation fault never sets door_structure_fault"
  - "GM line values are written as strings verbatim and any other value as compact JSON, recorded in the vector file note so plan 05 formats identically"

patterns-established:
  - "Rotation rule: all decks share one rotation in {0, 90, 180, 270}; omitted reads 0; mixed or invalid is a structural error that logs once, still loads, and stamps every deck"

requirements-completed: [GEN-02]

coverage:
  - id: D1
    description: "Pure rotation rule: absent/null reads 0, only 0/90/180/270 (int or integral float) valid, bool/string/list/NaN/infinity invalid, mixed vs invalid with invalid winning"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_deck_rotation.py#RotationRuleTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "log_rotation_issue warns once per (source, file version, kind), bounded memory, injection safe, never raises"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_deck_rotation.py#RotationLogTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "Shared vector file with 23 cases and the approved GM lines for the TypeScript mirror"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_deck_rotation.py#RotationRuleTests.test_every_vector_matches_the_rule, test_faulty_vectors_carry_the_approved_gm_lines"
        status: pass
    human_judgment: false
  - id: D4
    description: "Loader stamps rotation_structure_fault on every deck of a mixed or invalid deckplan, independent of door_structure_fault, file still loads, rotation never repaired"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_deck_rotation.py#LoaderRotationFlagTests"
        status: pass
    human_judgment: false
  - id: D5
    description: "The flag reaches current_deck for one-deck and many-deck locations and the public map-data endpoint, and never reaches a ghost deck"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_deck_rotation.py#RotationFlagPayloadTests"
        status: pass
    human_judgment: false
  - id: D6
    description: "Schema doc states the single-rotation rule, flag, render refusal, no save refusal, rotation_offset ignored until Phase 47, Blender in Phase 43, with a mutation-tested pin"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "core/tests/test_deck_rotation.py#SchemaDocRotationTests"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 02: Server single-rotation rule and rotation_structure_fault Summary

**One pure `core/deck_rotation.py` rule (all decks share one rotation in 0/90/180/270), a loader-stamped bare `rotation_structure_fault` on every deck that reaches players through `current_deck`, 23 shared golden vectors with the approved GM copy, and a mutation-pinned schema doc section.**

## Performance

- **Duration:** about 4 min (17:30 to 17:34 UTC)
- **Completed:** 2026-12-03
- **Tasks:** 3 (all TDD)
- **Files:** 5 (3 created, 2 modified)
- **Commits:** 6 measured from the plan ledger

## Accomplishments

- `core/deck_rotation.py` (stdlib only, no Django): `normalized_rotation` returns an int from `VALID_ROTATIONS` or `None`; `rotation_fault_kind` returns `None`, `'mixed'` or `'invalid'` (invalid wins); `rotation_summary` lists `(deck_id, raw)` for diagnostics; `log_rotation_issue` writes one WARNING per (source, file version, kind) through a bounded `_WARNED` set cleared at 2000, with CR/LF stripped and values passed as logging arguments.
- `load_deckplan` has a second guarded block after the door block. On a fault it sets `rotation_structure_fault = True` on every dict deck and logs once. It never repairs the rotation and the door block and `door_structure_fault` are untouched.
- The flag rides `current_deck` for a one-deck location (no `adjacent_decks`, no `deck_hulls`), a three-deck location, and the public `api_encounter_map_data` endpoint. Ghost decks keep the existing allowlist and carry no flag.
- `core/tests/fixtures/deck_rotation_vectors.json`: 23 cases (clean, mixed, invalid, invalid-wins, non-mapping deck, deck without id) with the approved copy lines: the mixed and invalid headings, one `<deck_id>: rotation <N>` line per deck, and the mixed and invalid closing lines.
- `docs/schemas/schema-encounters.md`: the `rotation` row says every deck carries the same value; P3 says the ship rotates as one; a new `### Deck rotation rule` subsection states the rule, the bare flag, the 2D/3D/glb refusal, no save refusal, the `grid_center` rotation centre, `default_view.rotation_offset` ignored in 3D until Phase 47, and the Blender scripts adopting the rule in Phase 43.

## Task Commits

1. **Task 1 RED:** `53dfd3a` test(38-02): failing tests and vectors for the deck rotation rule (stub module)
2. **Task 1 GREEN:** `00c8428` feat(38-02): implement the deck rotation rule and once-per-version logging
3. **Task 2 RED:** `45583ee` test(38-02): failing loader and payload tests for rotation_structure_fault
4. **Task 2 GREEN:** `2335d77` feat(38-02): stamp rotation_structure_fault on every deck in load_deckplan
5. **Task 3 RED:** `0ab17ba` test(38-02): failing schema doc pin for the single-rotation rule
6. **Task 3 GREEN:** `5f6bc83` docs(38-02): state the single-rotation rule in the encounters schema

No REFACTOR commits were needed.

## TDD Gate Compliance

- **Task 1 RED:** 23 tests against a stub module, 14 failing on assertions, 0 errors. `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` for `RotationRuleTests.test_normalized_rotation_reads_absent_and_null_as_zero`. Semantic assessment: the target ran and failed on the planned assertion (expected 0, got None from the stub), not on an import or fixture fault.
- **Task 1 GREEN:** all 23 pass.
- **Task 2 RED:** 12 tests, 9 failing (`no logs of level WARNING ... core.deck_rotation`), 0 errors; `RED_EVIDENCE_OK` for `LoaderRotationFlagTests.test_mixed_rotations_mark_every_deck_and_warn_once_naming_the_decks`. Semantic assessment: failed on the planned assertion because `load_deckplan` had no rotation block. The "door fault alone never sets the rotation flag" test passes in RED by design (invariant guard).
- **Task 2 GREEN:** 222 tests across rotation, door, payload builder and passthrough pass.
- **Task 3 RED:** 9 tests, 7 failing on the planned assertions; `RED_EVIDENCE_OK` for `SchemaDocRotationTests.test_real_doc_has_no_problems`. The "decks may differ" mutation and empty-text tests pass in RED by design (they assert a pin rejects bad text).
- **Task 3 GREEN:** the GREEN commit is a documentation change, so its type is `docs(38-02)`, not `feat`/`fix`. The plan has `feat(38-02)` GREEN commits after RED commits for Tasks 1 and 2, so the gate sequence holds for the plan; the Task 3 GREEN is doc-only by nature.
- Full suite after the last commit: 721 tests OK (2 skipped, pre-existing).

## Deviations from Plan

### Auto-fixed Issues

None needed fixing. Three small choices inside the plan's latitude:

**1. [Placement] The `### Deck rotation rule` subsection sits after the Deck entry fields table, not after the door Render refusal paragraphs**
- **Found during:** Task 3
- **Issue:** The door Render refusal paragraphs are followed by Lenient geometry and pitfalls P10, P9 and P8, which the door schema pin requires inside the `## Door Fields` section. A `###` heading after Render refusal would have swallowed those door paragraphs under a rotation heading.
- **Fix:** The subsection follows the deck table where the `rotation` row lives and has its own Render refusal paragraph. All required content and the pinned `### Deck rotation rule` heading are present.
- **Files modified:** docs/schemas/schema-encounters.md
- **Commit:** `5f6bc83`

**2. [Vectors] NaN and infinity are not in the shared vector file**
- **Found during:** Task 1
- **Issue:** JSON cannot carry NaN or infinity portably, so a shared Python/TypeScript file cannot hold them.
- **Fix:** They are covered by explicit Python tests (`test_nan_and_infinity_are_invalid`); the vector note says so. The file has 23 cases, at least 12 as required.
- **Commit:** `53dfd3a`

**3. [Commit message] The Task 1 RED commit message says "26 cases"; the file has 23**
- Cosmetic only; the count in this summary and in the test (`>= 12`) is authoritative.

**Total deviations:** 0 auto-fixed bugs, 3 documentation or wording choices. **Impact:** none on behaviour.

## Issues Encountered

- `.venv/bin/ruff` is not installed, so the Ruff lint step was skipped (as the orchestrator instructed). The new Python follows the style of `core/door_contract.py`.
- Schema Sync: the loader change and the schema doc landed in the same plan, and the doc section is pinned by `SchemaDocRotationTests` (the doc itself was committed in `5f6bc83`, one commit after the loader change in `2335d77`, because the RED/GREEN split per task put them in separate commits).

## Known Stubs

None. The `core/deck_rotation.py` RED stub from `53dfd3a` was replaced by the real implementation in `00c8428`.

## Threat Flags

None. T-38-12 (values of unexpected type) is mitigated and tested for string, list, bool, NaN and infinity; T-38-13 (flag disclosure) is mitigated by a bare boolean, with the ghost allowlist unchanged and tested; T-38-14 (log flooding) is mitigated by the once-per-version bounded set. No package was installed (T-38-SC).

## Next Phase Readiness

Plan 05 can read `core/tests/fixtures/deck_rotation_vectors.json` (`cases[].decks`, `fault`, `kind`, `lines`) for the TypeScript rotation check and the 2D refusal; the line formatting rule is in the file's `note`. Plans 09, 10 and 11 can read `rotation_structure_fault` on `current_deck` (player) and the GM map payload. The editor and 2D wrapper still need the client-side refusal, which this plan deliberately does not provide.

## Self-Check: PASSED

- FOUND: core/deck_rotation.py, core/tests/test_deck_rotation.py, core/tests/fixtures/deck_rotation_vectors.json, docs/schemas/schema-encounters.md, core/data_loader.py
- FOUND commits: 53dfd3a, 00c8428, 45583ee, 2335d77, 0ab17ba, 5f6bc83
- Verification: `core.tests.test_deck_rotation core.tests.test_door_contract core.tests.test_payload_builder core.tests.test_deckplan_passthrough` 231 tests OK; full suite 721 OK (2 skipped)
