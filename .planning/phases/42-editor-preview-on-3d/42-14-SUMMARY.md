---
phase: 42-editor-preview-on-3d
plan: 14
subsystem: ui
tags: [deckplan-editor, yaml-edits, gap-closure, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: buildAddPoiEdit and planPoiAdd (plans 02, 05), scalar-patch helpers (plan 13)
provides:
  - "_roomPoiInsertEdit: room-level POI insertion with block-list, empty-key and absent-key branches and explicit refusals"
  - "offset helpers _lineStartOffset, _lineEndOffset, _contentEnd, _dashColumnOf, _offsetEdit (reused by the cross-room move plans)"
  - "buildAddPoiEdit refusing a non-finite x or y"
affects: [42-15, 42-16]

requirements-completed: [EDIT-07]

actuals:
  tokens: 16000
  tasks: 2
  commits: 4
plan_head_before: 9d8b2d62b7623184123bdd43cac62525c7e45ea4
plan_head_after: 89e36323b40ee2669f3c54797b492210511018e6
commits: 4

key-files:
  created:
    - src/components/gm/views/deckplan/__tests__/deckplanRoomPoiAdd.test.ts
  modified:
    - src/components/gm/views/deckplan/deckplanYamlEdits.ts

key-decisions:
  - "A room that cannot take a block line (flow-style room, flow poi list, poi null/~/[]/non-list) gets no add; there is no fallback to the deck-level list, so the room stays the owner of the POI (A-14-1, D-02)"
  - "The item dash is written at the column of the room's poi key (new-key and empty-key branches), taken from the room's first key, never the id column or a constant (A-14-2)"
  - "Inserted line breaks stay LF (A-14-3)"

duration: 15min
completed: 2026-12-23
---

# Phase 42 Plan 14: Room-level POI add under an empty poi key Summary

**A floor tap in a room whose `poi:` key is empty now inserts one item under that key (no second key, comment kept, buffer parses); rooms that cannot take a block line, and non-finite cells, produce no edit.**

## What was done

- **Task 1 (tracer, TDD)**: RED `365b7f0` (empty key as last key, mid-room and with a key-line comment, driven through `planPoiAdd`, each asserting parse success, one `poi` key and exactly one new line; plus guards for the unchanged block-list and absent-key branches). GREEN `a13433b`: added the offset helpers, re-expressed `_endOfLinePos` on `_lineEndOffset`, added `_roomPoiInsertEdit` and made `_buildAddPoiToRoomNodeEdit` delegate to it with the same stub text, so existing outputs are byte-identical.
- **Task 2**: RED `d367986` (seven refusal shapes through both `buildAddPoiEdit` and `planPoiAdd`, a four-space-indent document, NaN and both infinities for x and y). GREEN `89e3632`: `Number.isFinite` guard at the top of `buildAddPoiEdit`. A null from the room-level path is returned as is.
- No `docs/schemas` change (no YAML shape change). All 268 tests under `src/components/gm/views/deckplan` pass; `pnpm run typecheck` is clean.

## Deviations from Plan

### Auto-fixed Issues

None - plan executed as written, with one ordering note: the refusal set and the room-key-column indent were implemented inside `_roomPoiInsertEdit` in Task 1 (cheaper than writing the empty-key branch and then revisiting it), so the Task 2 refusal and indent tests were already green at their RED commit. Only the non-finite cases were genuinely RED there (6 failures) before the `Number.isFinite` guard.

## Known Stubs

None.

## Threat Flags

None. Mitigations T-42-30 to T-42-33 are covered by the new tests (single `poi` key, refused flow shapes, non-finite guard, try/catch returning null).

## Self-Check: PASSED

- `deckplanRoomPoiAdd.test.ts` and `deckplanYamlEdits.ts` present; commits 365b7f0, a13433b, d367986, 89e3632 are ancestors of HEAD.
