---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 12
subsystem: encounter-fog
tags: [django, fog-of-war, shafts, player-wire, gap-closure, tdd]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "validate_shafts, revealed_decks, ghost stops (36-01 to 36-03), explicit ship-deck owner key (36-11)"
provides:
  - "shaft_view / revealed_shaft_ids: the player view of a location (a shaft with one revealed stop is sent whole)"
  - "hidden_active_shaft_stops and location_data.map.hidden_shaft_stops: [{shaft, icon, position: {x, y}}]"
  - "_allowlisted_stop, the single assembly point for every stop sent to a player, iterating GHOST_POI_KEYS"
  - "shaft_continuations over the same player view"
affects: [36-14, 36-15, 36-16]
actuals:
  tokens: 20400
  tasks: 3
  commits: 7
plan_head_before: b8b0895735699f54c669f3ea7989cf2e1a412ee3
plan_head_after: 46ff26f0036cec3cc663104364a24635f0d1b9a4
tech-stack:
  added: []
  patterns:
    - "One filtered traversal (_filtered_decks) with a kept-shafts parameter serves both the strict revealed view and the player view"
    - "Every stop that reaches a player is built by one helper that iterates the documented allowlist constant"
key-files:
  created: []
  modified:
    - core/encounter_shafts.py
    - core/payload_builder.py
    - core/views/gm_data_mapedit.py
    - core/tests/test_encounter_shafts.py
    - core/tests/test_payload_builder.py
    - core/tests/test_gm_api.py
    - core/tests/fixtures/shaft_continuation_vectors.json
    - docs/schemas/schema-encounters.md
    - .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-SECURITY.md
    - .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-REVIEW-DISPOSITION.md
    - .planning/ROADMAP.md
key-decisions:
  - "A shaft with at least one revealed stop is sent whole to players, hidden ends as {shaft, icon, position} only; a shaft with no revealed stop sends nothing and its hidden stops change no byte (D-13 amendment 2026-11-24)"
  - "current_deck withholding is not relaxed; the hidden active-deck ends travel in location_data.map.hidden_shaft_stops (wire for the active deck, 2026-11-28)"
  - "revealed_decks stays as the strict view, now a thin call into the shared _filtered_decks with no kept shafts; shaft_view passes the revealed shaft ids"
  - "ghost_shaft_pois signature is (deck, visibility, collisions, allowed=None, hidden_kept=None); the never-true include_room flag is gone"
requirements-completed: [D-13, D-07, D-22]
coverage:
  - id: D1
    description: "A hidden ghost stop of a revealed shaft reaches the wire as exactly {shaft, icon, position}; a shaft with no revealed stop sends nothing and changes no byte"
    requirement: "D-13"
    verification:
      - kind: integration
        ref: "core/tests/test_payload_builder.py#GhostShaftPoiTests (P1, P1b, P1c)"
        status: pass
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftViewTests (V1 to V7)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Validity is judged over all stops of a revealed shaft (a bad hidden stop invalidates it for players as for the GM); a hidden stop of an unrevealed shaft changes no byte of the whole response, ship-deck fields included"
    requirement: "D-13"
    verification:
      - kind: integration
        ref: "core/tests/test_payload_builder.py#ShaftContinuationPayloadTests (W12, W13)"
        status: pass
    human_judgment: false
  - id: D3
    description: "shaft_continuations follows the player view; server vectors flipped and extended; the shared both-audience vectors still hold for the TypeScript derivation"
    requirement: "D-07"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftContinuationVectorTests"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/__tests__/gmDeckStack.test.ts"
        status: pass
    human_judgment: false
  - id: D4
    description: "hidden_shaft_stops carries the active deck's hidden ends as geometry only; current_deck and the ship-deck fields stay strict"
    requirement: "D-13"
    verification:
      - kind: integration
        ref: "core/tests/test_payload_builder.py#ActiveDeckShaftFogTests (A1 to A7)"
        status: pass
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#HiddenActiveShaftStopsTests"
        status: pass
    human_judgment: false
  - id: D5
    description: "Records agree with the approved amendments: 36-SECURITY rows and AR-36-04, 36-REVIEW-DISPOSITION IN-01 to IN-03, ROADMAP goal wording, schema doc"
    requirement: "D-13"
    verification: []
    human_judgment: true
    rationale: "Planning records and the canonical schema doc; verified by grep gates and manual read, no test asserts the prose"
duration: 70min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 12: Player view matches the GM view for shafts Summary

**A shaft with at least one stop in a revealed room is now sent to players whole, hidden-room ends as `{shaft, icon, position}` geometry only (ghost decks in `adjacent_decks[].poi`, the active deck in the new `location_data.map.hidden_shaft_stops`), with continuations computed over the same view and every sent stop assembled from `GHOST_POI_KEYS` by one helper.**

## Performance

- **Duration:** about 70 min
- **Tasks:** 3 (1 tracer, 2 auto), TDD for 1 and 2 plus the IN-03 fix
- **Files modified:** 11

## Accomplishments

- `shaft_view` and `revealed_shaft_ids` in `core/encounter_shafts.py`: one copy-on-write traversal (`_filtered_decks`) takes a set of shaft ids whose hidden-room stops are kept. `revealed_decks` is the strict call (empty set) and `shaft_view` passes the revealed ids. Colliding ghost stops and hidden colliding active stops are always dropped (D-22).
- `attach_ghost_shaft_pois` validates over `shaft_view`, so a bad hidden stop invalidates a revealed shaft exactly as for the GM, and an unrevealed shaft sends nothing and changes no byte (W12, W13 compare the whole response, ship-deck fields included).
- `shaft_continuations` validates over the same view; the server vectors were flipped (`hidden-beyond-stop`, `hidden-in-window-stop`, `hidden-active-stop` now `up`; the misaligned case renamed `hidden-misaligned-stop-invalidates-revealed-shaft`, `[]`) and two cases added. The `both` vectors are untouched and the TypeScript GM test still passes (24 tests).
- `hidden_active_shaft_stops` and `location_data.map.hidden_shaft_stops`, set only inside the `if adjacent:` block and only when non-empty. `current_deck` withholding is not relaxed (A1, A4 hold) and the ship-deck fields stay strict (A7, H1 to H6 unchanged).
- Review items: IN-01 (unused `copy` import) and IN-02 (never-true `include_room` flag removed; `GHOST_POI_KEYS` is now read by `_allowlisted_stop`, which both `ghost_shaft_pois` and `hidden_active_shaft_stops` use) fixed on both halves; IN-03 (`add_poi` stores the stripped shaft id, request body not mutated) fixed test first.
- Schema Sync: the doc edits shipped in the GREEN commit of the task whose server change they document (co-location gates returned 2 for both commits). The Players bullet states the 36-11 owner rule with the exact phrases `room-visibility POST` and `clears the owner`.

## Final wire shape of `hidden_shaft_stops`

`location_data.map.hidden_shaft_stops: [{shaft: str, icon: 'ladder'|'elevator'|..., position: {x: number, y: number}}]`, sorted by shaft id, present only when non-empty, only for shafts that are drawn in the player view, only the active deck's stops in explicitly hidden, non-colliding rooms. Every entry has exactly the keys of `GHOST_POI_KEYS` (`shaft`, `icon`, `position`); never `room`, `label`, `id` or any authored key. Never present inside `current_deck.poi` or a room-level `poi` list.

## Task Commits

1. **Task 1 RED** - `3b094aa` test(36-12): P1, P1b, P1c, V1 to V7
2. **Task 1 GREEN** - `cc69c39` feat(36-12): shaft_view, `_allowlisted_stop`, schema doc (co-location gate: 2)
3. **Task 2 RED** - `8b8b5b6` test(36-12): W5, W6, W12, W13 rewritten, A5 to A7, unit tests, vectors
4. **Task 2 GREEN** - `405dadd` feat(36-12): continuations over the view, `hidden_shaft_stops`, schema doc (co-location gate: 2)
5. **Task 3 IN-03 RED** - `82301e5` test(36-12): stripped shaft id
6. **Task 3 IN-03 GREEN** - `7d36440` fix(36-12): `add_poi` stores the stripped id
7. **Task 3 docs** - `46ff26f` docs(36-12): SECURITY, REVIEW-DISPOSITION, ROADMAP goal line (ROADMAP numstat `1 1`, no schema file, no 36-VERIFICATION)

Base marker (`gsd-plan-head-before-36-12`): `b8b0895735699f54c669f3ea7989cf2e1a412ee3`.

## TDD Gate Compliance

- **Task 1 (tracer):** RED `3b094aa` failed for the planned reasons (ImportError on `revealed_shaft_ids`; P1 and P1c: a hidden middle stop was not sent). GREEN `cc69c39`. The four-class verify exits 0 (23 tests). Tracer gate: automated-only verify re-run passes, `Tracer verified end-to-end - expanding`. Expected red after GREEN until Task 2: W6, W12, W13 (they pinned the old strict rule), as the plan noted.
- **Task 2:** RED `8b8b5b6` failed as planned (ImportError on `hidden_active_shaft_stops`, `KeyError: 'hidden_shaft_stops'` in A5/A7 and the W13 sent variant, W5 `KeyError: 'shaft_continuations'`, W6 `None != [{S, up}]`). GREEN `405dadd`; `core.tests.test_encounter_shafts core.tests.test_payload_builder core.tests.test_deckplan_passthrough` 168 tests OK, vitest `gmDeckStack.test.ts` 24 passed. Two defects of my own new tests (a `"r6"` substring echoed by the payload's `encounter_room_visibility`, and a unit-test fixture with too few revealed stops) were fixed in the GREEN commit; no security assertion was weakened.
- **Task 3:** IN-03 RED `82301e5` (the stored id kept its spaces), GREEN `7d36440`. The record edits are docs only, no TDD. No REFACTOR commit was needed.

## Old tests rewritten and why

- **P1** (`test_a_stop_in_a_hidden_room_is_not_sent_but_visible_ones_are`): pinned "a hidden middle stop is not sent"; now asserts it IS sent as exactly three keys and `mid_room` never appears.
- **W5, W6** (continuations with a hidden beyond or in-window stop): pinned that hidden stops count as absent; now the shaft is revealed by its other stops, so they count (`up`), and W6 asserts the hidden d4 end is sent as geometry.
- **W12** (`..._changes_no_byte_...`): split into the revealed-shaft case (a hidden misaligned stop invalidates the shaft, nothing sent) and the unrevealed-shaft case (whole response byte-equal to the deleted-stop response).
- **W13** (six hidden-stop variants, ghost and active placement): the four invalidating variants now assert nothing is sent; `only partner of one revealed stop` asserts the three-key stop (and `hidden_shaft_stops` on the active placement); `numeric shaft value` stays byte-equal to the deleted response. Every variant compares the `ship_deck_*` fields to the deleted-stop response.
- **`test_a_hidden_misaligned_stop_never_suppresses`** (unit): replaced by the revealed-shaft-invalidated and unrevealed-shaft-changes-nothing tests.
- **Vectors and `REQUIRED_CONTINUATION_CASES`:** flipped and renamed as listed above; completeness thresholds raised to 26 cases and 10 server cases.

## Superseded verification truths

36-VERIFICATION truth 3 ("No hidden-room shaft stop on the ghost (adjacent) wire") is superseded by the D-13 amendments of 2026-11-24 and 2026-11-28: hidden-room shaft ends are now sent as `{shaft, icon, position}` on `adjacent_decks[].poi` and in `location_data.map.hidden_shaft_stops` when their shaft has at least one revealed stop, and a shaft with no revealed stop still sends nothing. Truths 4 (`current_deck`) and 5 (ship-deck fields) are unchanged by this plan. The next verification run must read truth 3 under that wording. `36-VERIFICATION.md` itself was not edited (verifier record).

## Verification

- `.venv/bin/python manage.py test core`: 355 tests OK (3 skipped).
- `.venv/bin/python manage.py test core.tests.test_encounter_shafts core.tests.test_payload_builder core.tests.test_deckplan_passthrough core.tests.test_gm_api`: OK.
- `pnpm exec vitest run src/components/gm/views/__tests__/gmDeckStack.test.ts`: 24 passed.
- Acceptance greps: `def shaft_view` 1, `def revealed_shaft_ids` 1, `include_room` 0, `import copy` 0, `for k in GHOST_POI_KEYS` 1, `_allowlisted_stop(` call sites 2, `hidden_shaft_stops` in the schema table row 1, `decided from the revealed stops only` 0, `AR-36-04` 2, `fixed (plan 36-12)` 3, `shaft-geometry ends` 1, `hidden-room POI leak on the player path` 0.

## Deviations from Plan

None - plan executed exactly as written. (Detail: the IN-03 test and fix were committed as a RED commit and a GREEN commit rather than one commit, which keeps the TDD order; the docs commit is still last, so its gates read it as HEAD. `ruff` is not installed in `.venv`, so only the test suites and the TypeScript test were run as checks.)

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None beyond the plan's own register: the new `hidden_shaft_stops` key is the threat T-36-24 surface and is covered by V6, A5 and A6 (exact key set, no room id or label in the serialized entries). Declared threats T-36-24 to T-36-28 await the next /gsd-secure-phase audit (audit-trail row added).

## Self-Check: PASSED

- All eleven modified files exist; commits `3b094aa`, `cc69c39`, `8b8b5b6`, `405dadd`, `82301e5`, `7d36440`, `46ff26f` are ancestors of HEAD.
