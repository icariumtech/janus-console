---
phase: 37-fixed-position-doors
plan: 14
subsystem: author-docs
tags: [doors, docs, gap-closure, G-37-6]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "core/door_contract.py, docs/schemas/schema-encounters.md (canonical door rules), docs/runbooks/convert-doors.md"
provides:
  - "DATA_DIRECTORY_GUIDE.md 'Door definitions' teaching only the fixed-position form with explicit unique ids"
  - "Section 15 checklist door line requiring explicit id and fixed position"
  - "CONTEXT.md Door term and example dialogue aligned to explicit ids and fixed positions"
affects: []

requirements-completed: [DOOR-05]

actuals:
  tokens: 4500
  tasks: 2
  commits: 2
plan_head_before: 44c8218c82244eea338104af37a84c70f867e608
plan_head_after: 990e7dacea8eb7e0915c402130eeda90f1fe2d12
commits: 2

tech-stack:
  added: []
  patterns:
    - "Author-doc yaml example is loaded and run through core.door_contract.check_deckplan_data so the guide cannot teach a door the server refuses"

key-files:
  created: []
  modified:
    - DATA_DIRECTORY_GUIDE.md
    - CONTEXT.md

key-decisions:
  - "Door docs teach one form only; the relational key is mentioned solely on a refusal line"
  - "No host commands copied into the guide; legacy files pointed at docs/runbooks/convert-doors.md (backup-first)"

duration: 8min
completed: 2026-12-02
---

# Phase 37 Plan 14: Author-doc door teaching (G-37-6) Summary

DATA_DIRECTORY_GUIDE.md and CONTEXT.md now teach only fixed-position doors with required explicit ship-unique ids, and state that the relational key is refused on save and on load.

## Tasks

| Task | Name | Commit |
|------|------|--------|
| 1 | Fixed-position-only door teaching in DATA_DIRECTORY_GUIDE.md (tracer) | 8a6e835 |
| 2 | CONTEXT.md Door term and example dialogue | 990e7da |

## What changed

- Door definitions section rewritten: three-door yaml example (passes `check_deckplan_data` with 0 issues), field list (id format and ship-wide uniqueness, rooms, position, optional width/type/status), refusal behaviour (HTTP 400 on save, fault text on load, lenient drop-with-warning for off-wall or overlapping doors), pointers to the convert_doors runbook and the schema doc, and a Phase 37 migration note.
- Section 15 door checklist line replaced.
- CONTEXT.md Door term and the Domain answer in the example dialogue updated.

## Verification

All plan verify greps moved from HEAD baseline to expected: stale wording count 0, relational-key mentions only on refusal lines (both files), refusal sentence present, runbook and schema pointers present (2), checklist line count 1, no host commands in the door section. `git diff` shows no changes under docs, core, src, data.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: DATA_DIRECTORY_GUIDE.md, CONTEXT.md
- FOUND commits: 8a6e835, 990e7da
