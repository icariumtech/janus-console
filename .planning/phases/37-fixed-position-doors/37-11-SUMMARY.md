---
phase: 37-fixed-position-doors
plan: 11
subsystem: docs
tags: [doors, schema-doc, janus-skills, runbook, doc-test]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "single door form and render refusal text in the schema doc (37-01, 37-06, 37-07, 37-09), convert_doors command (37-05)"
provides:
  - "schema-encounters.md door pitfalls P8 to P10 and a doc test (SchemaDocDoorTests) pinning the whole door section and the example deckplan"
  - "janus-skills commit telling three skills that doors are fixed position with explicit ids"
  - "docs/runbooks/convert-doors.md icarium rollout runbook (documentation only)"
affects: [37-12]

requirements-completed: [DOOR-05]

actuals:
  tokens: 9000
  tasks: 3
  commits: 2
plan_head_before: 382c35bdc9c3c47c86d8db10a9d99dc49f2ac6d6
plan_head_after: 24dd66f4c556b22226fb32cfc5256a7cdc546365
commits: 2

tech-stack:
  added: []
  patterns:
    - "Doc text pinned by a helper that returns a list of problems, with mutation tests that feed it altered copies so an always-passing helper cannot pass"

key-files:
  created:
    - docs/runbooks/convert-doors.md
  modified:
    - docs/schemas/schema-encounters.md
    - core/tests/test_door_contract.py

key-decisions:
  - "Door pitfalls continue the file numbering as P8 (ids unique across all decks, not per deck), P9 (id is the key of live door status), P10 (exterior door lists one room), placed at the end of the Door Fields section"
  - "The janus-skills commit is local only on main in /home/gjohnson/src/janus-skills (8550e29); nothing pushed, resources/ untouched"

duration: 15 min
completed: 2026-12-02
---

# Phase 37 Plan 11: Door documentation Summary

The schema doc, three janus-skills skills and an icarium runbook now all say doors are fixed position with explicit ids, and a doc test pins the door section against drift.

## Accomplishments

- Task 1 (tracer): added pitfalls P8, P9 and P10 to the Door Fields section of `docs/schemas/schema-encounters.md`. Added `SchemaDocDoorTests` to `core/tests/test_door_contract.py`: the helper `schema_doc_door_problems(text)` checks the door table rows, required unique id, position x/y/angle, five-status enum line, id convention example, explicit-id address sentence, render refusal and lenient geometry text, the three pitfalls, and that the last fenced yaml example parses, passes `check_deckplan_data` and has its door on the wall its two rooms share. Nine tests, with mutation tests for an added `along` line, an `along` table row, auto-derived id wording, removal of the fault-screen sentence, removal of the pitfalls, a door moved off its wall and a door with no id. The test failed on exactly the three missing pitfalls before the doc edit (RED), then passed. Whole `core.tests.test_door_contract` module: 60 tests OK, including the 37-01 status parity tests.
- Task 2: `janus-import-deckplan` Step 7 gets a paragraph on fixed position doors (explicit `room_door_N` id, `{x, y, angle}`, copy verbatim, never relational, ids unique across decks, status keyed by id), Step 8 append mode copies door ids and positions verbatim; `janus-add-ship` and `janus-player-ship` gain a bullet on doors being fixed position only. One commit in janus-skills (8550e29) touching exactly the three SKILL.md files; the tree is clean and `resources/` is unchanged.
- Task 3: `docs/runbooks/convert-doors.md` with the ordered steps: back up (marked one-way), deploy, `--dry-run` through `exec`, stop both `app` and `mcp`, real run through `docker compose run --rm --no-deps app`, `--check`, restart both, visual check, rollback. It says to run one conversion at a time (no lock), that the command never runs at container start, and that the cronus and demeter `model.glb` rebuild keeps hologram door status stale until done. No ssh and no connection to icarium were made.

## Task Commits

| Task | Commit | Scope |
| ---- | ------ | ----- |
| 1 | dd1856e | schema doc pitfalls and SchemaDocDoorTests |
| 2 | janus-skills 8550e29 | three SKILL.md files, local commit in the sibling repo |
| 3 | 24dd66f | convert-doors runbook |

## Verification

- `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_door_contract`: 60 tests OK.
- `grep -c 'not per deck' docs/schemas/schema-encounters.md`: 1.
- `grep "fixed position"` in each of the three SKILL.md files: 3, 1, 1.
- Runbook ordering awk (stop app mcp, then one-off run, then `up -d`): exit 0. `grep -c -- --dry-run`: 2. The rollback step avoids the literal `docker compose stop app mcp` so the ordering check sees the main-path stop.

## Deviations from Plan

None - plan executed exactly as written.

One note: the doc test helper takes the last fenced yaml block as the example deckplan, so a new fenced yaml block added after the Example section would need the helper updated.

## Known Stubs

None.

## Threat Flags

None.

## Authentication Gates

None.

## Self-Check: PASSED

- docs/runbooks/convert-doors.md, docs/schemas/schema-encounters.md, core/tests/test_door_contract.py exist.
- dd1856e and 24dd66f are ancestors of HEAD; janus-skills 8550e29 is on its main branch.
