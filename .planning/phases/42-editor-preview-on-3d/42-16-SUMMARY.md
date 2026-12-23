---
phase: 42-editor-preview-on-3d
plan: 16
subsystem: ui
tags: [deckplan-editor, yaml-edits, gap-closure, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: _buildCrossRoomMove, _blockItemGeometry, _movedItemText, _planSourceDelete (plan 15); _roomPoiInsertEdit (plan 14)
provides:
  - "_planFlowSourceDelete: a flow-list POI leaves its list by deleting its own span plus one adjoining comma on the same line"
  - "_flowItemGeometry: a single-line flow item as a move source, reusing _movedItemText"
  - "all-shapes by destination round-trip matrix, multi-line flow list, one-line sibling and CRLF goldens"
  - "42-REVIEW-DISPOSITION.md with CR-01 to CR-04 and WR-02 fixed"
affects: []

requirements-completed: [EDIT-07]

actuals:
  tokens: 14000
  tasks: 3
  commits: 4
plan_head_before: cf5854aa4c54acb4a8f497bb8cd0aada6ead25c7
plan_head_after: e8f7c6191c7c5b866610ffd78b78189e66eadc16
commits: 4

key-files:
  created: []
  modified:
    - src/components/gm/views/deckplan/deckplanYamlEdits.ts
    - src/components/gm/views/deckplan/deckplanEditorActions.ts
    - src/components/gm/views/deckplan/__tests__/deckplanPoiMoveRoundTrip.test.ts
    - .planning/phases/42-editor-preview-on-3d/42-REVIEW-DISPOSITION.md

key-decisions:
  - "A flow-list delete takes the comma after the item (with the spaces after it), else the comma before it, else nothing for a sole item, else is refused and falls back to the position-only edit (A-16-1)"
  - "A flow item that spans lines is not re-parented (A-16-2)"
  - "WR-01 and IN-01 to IN-04 stay open: outside the verification gaps (A-16-3)"
  - "No docs/schemas or codemaps change: no YAML shape or module layout changed (A-16-4)"

duration: 12min
completed: 2026-12-23
---

# Phase 42 Plan 16: Flow-list POI source delete and the review ledger Summary

**Moving a POI out of a flow-style list now deletes only that item's own characters plus one adjoining comma, so a flow room, its other keys, its trailing comment and sibling POIs on the same line survive a cross-room drop.**

## What was done

- **Task 1 (tracer)**: RED `44e58c8` added the flow-room case (room r1 with its sole POI on the room line, trailing `# room line` comment). GREEN `99e6534`: `_planSourceDelete` now routes flow lists to the new `_planFlowSourceDelete`; `_flowItemGeometry` makes a single-line flow item usable as the move source by reusing `_movedItemText` (dash column 0, gap `- `, no tail), so the block path is unchanged. The plan 15 test that refused a flow source "until plan 42-16" became a positive move test (sole flow item leaves `poi: []`).
- **Task 2**: `3fd03ad` added the goldens: first, last and middle of a one-line flow list, a sole item with a trailing comma, a flow room holding two POIs, a deck-level flow list, multi-line flow lists (first and middle move cleanly; the last item, whose comma is on the previous line, is refused with exactly one position edit), a multi-line flow item (refused), two CRLF cases, and an `it.each` matrix of eight source shapes by three block destinations (existing list, empty `poi:` key, no `poi` key). No further code change was needed: the task 1 implementation satisfied them all.
- **Task 3**: `e8f7c61` refreshed the JSDoc of `buildAddPoiEdit`, `buildPoiRoomMoveEdit` and `planPoiMove`/`planPoiAdd` (comments only in `deckplanEditorActions.ts`), and set CR-01, CR-02, CR-03, CR-04 and WR-02 to `fixed` in the ledger with a "Closed by" list and two behaviour notes. WR-01 and IN-01 to IN-04 stay `open`.

## Verification

- `pnpm run typecheck` clean.
- `pnpm vitest run src/components/gm src/components/domain/ship3d/editor src/components/domain/encounter/doors`: 34 files, 805 tests pass. `deckplanPoiMoveRoundTrip.test.ts`: 53 tests.
- Ledger greps: 5 fixed rows, 5 open rows. `git diff --name-only -- docs/schemas codemaps` is empty.

## Deviations from Plan

None - plan executed as written. The task 2 RED step produced no code failures beyond one fixture mistake in the new tests (a refused-item fixture whose position needed two patches instead of one), fixed in the test.

## Known Stubs

None.

## Threat Flags

None. T-42-39 (whole-line delete) is mitigated by the span-only flow delete and the sibling-text assertions; T-42-40 by the unchanged overlap refusal plus `expectEditsDoNotOverlap` on every moved case; T-42-41 accepted and covered by the CRLF tests.

## Self-Check: PASSED

- Commits 44e58c8, 99e6534, 3fd03ad, e8f7c61 are ancestors of HEAD.
- Modified files exist; test suite and typecheck green.
