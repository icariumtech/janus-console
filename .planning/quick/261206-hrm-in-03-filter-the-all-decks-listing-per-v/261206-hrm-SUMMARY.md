---
phase: quick-261206-hrm
plan: 01
subsystem: encounter-api
tags: [security, login_required, review-IN-03, phase-38]
requires: []
provides:
  - "GM-only GET /api/encounter-map/<slug>/all-decks/ (302 to login for anonymous callers)"
  - "core/tests/gm_client.py shared logged-in GM test client"
affects: [core/views/encounter.py, codemaps/backend.md, docs/schemas/schema-encounters.md]
key-files:
  created: [core/tests/gm_client.py]
  modified:
    - core/views/encounter.py
    - core/encounter_shafts.py
    - core/ship_scene.py
    - core/tests/test_deckplan_passthrough.py
    - core/tests/test_model_settings.py
    - core/tests/test_deck_rotation.py
    - codemaps/backend.md
    - docs/schemas/schema-encounters.md
    - .planning/phases/38-scene-contract-and-3d-generation/38-REVIEW-DISPOSITION.md
decisions:
  - "IN-03 fixed by gating the all-decks listing with @login_required (302 to the login page), chosen over a JSON 401/403 because every GM view and existing test uses that pattern"
  - "This NARROWS accepted risk AR-35-01: the listing (room geometry, hidden-room accents, doors, shaft stops with rooms, shaft sizes; T-36-07, T-36-35, T-38-11) is now GM-only; api_encounter_map_data (T-36-21) is unchanged and still covered by AR-35-01"
  - "STATE.md not edited (orchestrator owns it); orchestrator should record the AR-35-01 narrowing there"
metrics:
  duration: ~10m
  completed: 2026-12-06
status: complete
commits: 3
plan_head_before: bbe1d624feab6c4c7f885002ac46efa01bd94ce6
plan_head_after: cd56c263ba386a4770dec2a54da9288e2b6f33a6
actuals:
  tokens: 9000
  tasks: 3
  commits: 3
---

# Quick 261206-hrm: GM-gate the all-decks listing (review IN-03)

`api_encounter_all_decks` now requires a GM login (`@login_required`): an anonymous caller gets a 302 to `/accounts/login/?next=...` with an empty body, so no room, door, accent, shaft or deck data leaks. A logged-in GM still gets the unchanged 200 listing.

## Commits
- 8260ab7 test: RED tests (exactly one failure, the anonymous refusal, `200 != 302`)
- de9cd0c fix: GREEN, decorator plus GM-only wording in comments, docstrings, codemap, schema doc
- cd56c26 docs: IN-03 recorded as fixed in 38-REVIEW-DISPOSITION.md, open count 2 to 1

## Decisions Made
- (a) IN-03 fixed by `@login_required` (302 to login page), not a JSON 401/403: every GM view in `core/views/` and the existing anonymous-302 tests use that pattern.
- (b) This narrows accepted risk AR-35-01. The listing (room geometry, hidden-room accents, doors, shaft stops with rooms, shaft sizes; T-36-07, T-36-35, T-38-11) is now GM-only. `api_encounter_map_data` (T-36-21) is unchanged and still covered by AR-35-01.
- (c) STATE.md was not edited because the orchestrator owns it; the orchestrator should record the narrowing there.
- (d) The brief called the Phase 36 G7 pin an all-decks test, but it targets `encounter_map_data`, so it stays anonymous by design (`GM_SESSION = False`).
- (e) No frontend change: the only callers of `getAllDecks` are GM console code (`useLocationMapBundle.ts`, `EncounterPanel.tsx`, plus `encounterApi.ts` itself and GM view tests), same-origin with the session cookie. `src/entries/` and `src/components/domain/` have no call.
- (f) `pnpm vitest run` not needed since no frontend file changed; `pnpm run typecheck` passes.

## Deviations from Plan
None - plan executed as written.

## Verification
- `SECRET_KEY=test-only .venv/bin/python manage.py test core`: 822 tests OK (2 skipped).
- Gates: decorator above the view present; `accepted AR-35-01` in view region 0; `public` in view region 0; `login` in view region 1; `model_settings_for_gm` AR-35-01 count 0; `GM login` in codemap 1 and schema doc 1.
- LINT NOT RUN (ruff not installed).

## Known Stubs
None.

## Threat Flags
None. T-hrm-01 mitigated and pinned by `test_anonymous_get_is_redirected_to_login_with_no_deck_data`.

## Self-Check: PASSED
Commits 8260ab7, de9cd0c, cd56c26 exist; `core/tests/gm_client.py` exists.
