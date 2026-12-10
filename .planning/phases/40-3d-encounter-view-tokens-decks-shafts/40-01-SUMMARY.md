---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 01
subsystem: api
tags: [django, token-guard, permissions, encounter, tdd]
requires:
  - phase: 37
    provides: room visibility map (encounter_room_visibility) and the no-geometry-in-Python rule
provides:
  - "core/token_guard.py: is_gm_request, player_move_refusal, cell_occupied"
  - "gm_only decorator on place, remove, update-status and clear token endpoints"
  - "move-token server guard: non-GM may move only player tokens into revealed named rooms; 409 on occupied cell for every caller"
  - "docs/schemas/schema-encounters.md Token Write Endpoints section, pitfalls P12 and P13"
affects: [40-02, 40-05, terminal player drag, GM console token tools]
plan_head_before: aff2185d3e3c4a9670bf4f2ede30f41004e1ac93
plan_head_after: dd7128dfe1a66291adcd5d535f7992f07b00dccb
actuals:
  tokens: 4200
  tasks: 2
  commits: 4
tech-stack:
  added: []
  patterns:
    - "Single GM-role definition (is_gm_request) shared by the gm_only decorator and the move guard"
    - "Server enforces D-16 by caller role (session + is_staff) because the server cannot read player intent"
key-files:
  created:
    - core/token_guard.py
    - core/tests/test_token_guard.py
  modified:
    - core/views/encounter.py
    - core/views/helpers.py
    - core/tests/gm_client.py
    - docs/schemas/schema-encounters.md
key-decisions:
  - "GM role is an authenticated user with is_staff, not bare authentication (T-40-45, AR-40-02)"
  - "A non-string token_id answers 404 in move-token instead of a 500"
  - "A missing token answers 404 before the occupancy and role checks"
requirements-completed: [TOKN-08]
coverage:
  - id: D1
    description: "move-token refuses non-GM moves of non-player tokens, and player drops into hidden or unnamed rooms, with 403; GM moves anything"
    requirement: TOKN-08
    verification:
      - kind: integration
        ref: "core/tests/test_token_guard.py#MoveTokenGuardTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "place, remove, update-status and clear answer any non-GM caller (anonymous or no staff flag) 403 and change nothing"
    requirement: TOKN-08
    verification:
      - kind: integration
        ref: "core/tests/test_token_guard.py#GmOnlyTokenWriteTests"
        status: pass
    human_judgment: false
  - id: D3
    description: "Occupied cell refused with 409 for every caller on move and place; moving onto own cell accepted"
    requirement: TOKN-08
    verification:
      - kind: integration
        ref: "core/tests/test_token_guard.py#OccupiedCellTests"
        status: pass
    human_judgment: false
  - id: D4
    description: "Schema doc states caller roles and the 403/409 answers"
    verification: []
    human_judgment: true
    rationale: "Prose accuracy of docs/schemas/schema-encounters.md is not asserted by a test"
duration: 5min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 01: Server-side token guard Summary

**Token endpoints now enforce D-16 on the server: a staff session (is_staff) is the GM, every other caller is a player display limited to moving player tokens into revealed named rooms, and an occupied cell answers 409 for everyone.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-10T03:02:57Z
- **Completed:** 2026-12-10T03:07Z
- **Tasks:** 2
- **Files:** 6 (2 created, 4 modified)

## Accomplishments

- `core/token_guard.py`: `is_gm_request` (single GM-role test), `player_move_refusal`, `cell_occupied`.
- `api_encounter_move_token`: 404 for unknown or non-string id, 403 for non-GM refusals (non-player token, no room, hidden room), 409 for an occupied cell; GM unrestricted apart from occupancy. Response shape `{success, token_id, tokens}` unchanged.
- `@gm_only` (in `core/views/helpers.py`, calls `is_gm_request`) on place, remove, update-status and clear-tokens; place-token also answers 409 on an occupied cell.
- `gm_client()` now logs in a staff `gm`, so its other consumers stay GM.
- Schema doc: "Token Write Endpoints" section plus P12 (refused move is the snap-back signal) and P13 (non-staff GM account is a player to token endpoints).

## TDD Gate Compliance

RED (task 1): `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_token_guard.MoveTokenGuardTests`, exit 1, 3 failures of 6 (`test_anonymous_cannot_move_non_player_token`, `test_anonymous_cannot_drop_player_token_in_hidden_or_unnamed_room`, `test_logged_in_user_without_staff_flag_is_a_player`), each `AssertionError: 200 != 403`. Classifier verdict `RED_EVIDENCE_OK` (target_test_failed). Semantic assessment: the tests ran and failed on the planned HTTP 403 assertion because the endpoint accepted every anonymous move; no import or fixture fault. Commit 9f8ebca.

RED (task 2): `... test core.tests.test_token_guard.OccupiedCellTests core.tests.test_token_guard.GmOnlyTokenWriteTests`, exit 1, 4 failures of 7 (`200 != 409` on move and place, `200 != 403` on anonymous and non-staff writes). Classifier verdict `RED_EVIDENCE_OK`. Semantic assessment: failures on the planned status assertions, tests discovered and executed, no fixture fault. Commit 91b3f98.

GREEN: 1df4377 (task 1), dd7128d (task 2). No REFACTOR commit (none needed).

## Task Commits

1. Task 1 RED: 9f8ebca `test(40-01): add failing token move guard tests`
2. Task 1 GREEN: 1df4377 `feat(40-01): refuse player token moves the server can judge`
3. Task 2 RED: 91b3f98 `test(40-01): add failing occupancy and GM-only token write tests`
4. Task 2 GREEN: dd7128d `feat(40-01): GM-only token writes, occupied-cell refusal and schema doc`

Tracer gate: auto mode active; Task 1 verify re-run (40 tests OK), logged "Tracer verified end-to-end - expanding".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Unhashable token_id caused a 500 in move-token**
- **Found during:** Task 1 (probing the plan's flagged assumption that a non-string `token_id` answers 404, never 500)
- **Issue:** A list or dict `token_id` raised `TypeError: unhashable type` inside `enc.move_token`, a pre-existing 500 that contradicted the plan's "never a 500" assumption.
- **Fix:** The view treats a non-string `token_id` as naming no token and answers 404 `{error: 'Token not found'}`. Added `test_non_string_token_id_answers_404_never_500` (so MoveTokenGuardTests has 7 tests).
- **Files modified:** core/views/encounter.py, core/tests/test_token_guard.py
- **Commit:** 1df4377

**2. [Rule 1 - Ordering] Missing token answers 404 before the occupancy check**
- **Found during:** Task 2
- **Issue:** Placing the 409 check ahead of the existence check would answer 409 for an unknown token aimed at an occupied cell.
- **Fix:** The view resolves the token first (404), then the non-GM refusal (403), then occupancy (409).
- **Files modified:** core/views/encounter.py
- **Commit:** dd7128d

**Total deviations:** 2 auto-fixed (both Rule 1). **Impact:** none on scope; both tighten the specified behavior.

## Verification

- Plan command (token_guard, encounter_state, payload_builder, encounter_view_state, model_settings, deckplan_passthrough, deck_rotation): 347 tests OK.
- Full `core` suite: 854 tests, OK (skipped=2).
- All acceptance criteria greps and `py_compile` checks passed (guard has 3 functions; `@gm_only` count 4; schema grep count 3; `is_gm_request` in helpers).

## Deploy check for the user (not run by the executor)

On the live instance run:

```
python manage.py shell -c "from django.contrib.auth import get_user_model as g; print([(u.username, u.is_staff) for u in g().objects.all()])"
```

The GM account must print `True`, or the 3D GM token writes (non-player moves, place, remove, status, clear) answer 403 there (AR-40-02). Fix: tick Staff status in `/admin/`.

## Accepted Risks (for SECURITY)

- AR-40-01: no deck geometry in Python, so a forged anonymous request can name a revealed room with out-of-room coordinates (covered by AR-35-01).
- AR-40-02: (a) a GM account without the staff flag is judged a player by the token endpoints (fails closed, fix via Staff status); (b) other GM write endpoints stay on bare `@login_required`, unchanged; (c) a player account the GM marks staff becomes a GM, by design.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model.

## Issues Encountered

None.

## Self-Check: PASSED
