---
phase: 42-editor-preview-on-3d
plan: 15
subsystem: ui
tags: [deckplan-editor, yaml-edits, gap-closure, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: _positionScalarPatches (plan 13), _roomPoiInsertEdit and the offset helpers (plan 14)
provides:
  - "_buildCrossRoomMove: a cross-room POI drop moves the item's own source text with only x and y patched"
  - "_blockItemGeometry, _planSourceDelete, _movedItemText: item-span delete and re-indent for block lists"
  - "poiRoundTrip.ts test helper (assertParses, poiIndex, leftoverLines, expectEditsDoNotOverlap, expectOnlyPositionChanged)"
affects: [42-16]

requirements-completed: [EDIT-07]

actuals:
  tokens: 8000
  tasks: 2
  commits: 3
plan_head_before: 46bd67ec62a76d83f6732045716f2334b88e0e16
plan_head_after: cedd00ea9a1651bc1aab19f0dd4ac7d19a4f7f9d
commits: 3

key-files:
  created:
    - src/components/gm/views/deckplan/__tests__/poiRoundTrip.ts
    - src/components/gm/views/deckplan/__tests__/deckplanPoiMoveRoundTrip.test.ts
  modified:
    - src/components/gm/views/deckplan/deckplanYamlEdits.ts
    - src/components/gm/views/deckplan/__tests__/deckplanEditorActions.test.ts

key-decisions:
  - "A re-parent that cannot be done surgically returns the position-only edit, not an empty list (A-15-1)"
  - "The bare poi key line is removed only for a sole item directly under a comment-free key line (A-15-5); every other sole-item case leaves an empty key that plan 14 accepts"
  - "Flow source lists return null from _planSourceDelete, so they fall back to position-only until plan 42-16"

duration: 25min
completed: 2026-12-23
---

# Phase 42 Plan 15: Cross-room POI move on the item's own source text Summary

**A cross-room 3D drop now moves the POI's own YAML text (quoted labels, comma ids, description, shaft, name, extra position keys all intact) with only its x and y scalars patched, deleting just the item's own lines.**

## What was done

- **Task 1 (tracer)**: RED `7dd2070` added the `poiRoundTrip.ts` helper, the round-trip goldens and the updated cross-room case in `deckplanEditorActions.test.ts`. GREEN `cc23459`: `PoiOwner` now carries `poiSeq` and `poiPair`; added `_blockItemGeometry`, `_planSourceDelete`, `_movedItemText` and `_buildCrossRoomMove`; the cross-room branch of `buildPoiRoomMoveEdit` returns the move or the position-only edits. Removed `_findPlainPoi`, `_buildDeletePoiLineEdit`, `_buildDeletePoiItemWithCleanup`, the plain-parse POI lookup and the now-unused imports. The destination half is plan 14's `_roomPoiInsertEdit`.
- **Task 2**: the block-list shape cases (sole multi-line block item with block scalar and extra position key, first of two, deck-level source with trailing comment, three-space dash gap, multi-line last destination item, empty destination key with comment, absent key, four-space document, own-cell re-parent, flow target room and flow target list fallbacks) were written with the tracer RED; they went green with the same implementation. A final commit `cedd00e` added the conservative key-cleanup goldens (commented key line, comment line between key and item, last of two) and the flow-source fallback.
- No `docs/schemas` change (no YAML shape change). 284 tests under `src/components/gm/views/deckplan` pass; `pnpm run typecheck` is clean. The existing MEMBERSHIP_YAML cross-room goldens in `deckplanYamlEdits.test.ts` pass with that file untouched.

## TDD Gate Compliance

- RED: target `deckplanPoiMoveRoundTrip.test.ts > ... (CR-01) > moves the POI text with only its position patched and the trailing comment kept`; classifier verdict `RED_EVIDENCE_OK` (`target_test_failed`, run with `-t quoted-label` so the TAP report parsed). Semantic assessment: it failed on the planned assertion that the moved text keeps `id: "p,1"` quoted (HEAD re-emitted `id: p,1`, changing identity); other round-trip cases failed on parse errors for the unquoted label, as the verification probe showed.
- GREEN: `cc23459` makes the tracer and every shape case pass.
- Task 2 had no separate RED commit: its shape cases already existed in the task 1 RED commit and passed once the implementation was general (no further code defects surfaced), so the later test commit is a regression addition.

## Deviations from Plan

None to the code. Ordering note: task 2's RED cases were committed with the task 1 RED (one shared test file), see above.

## Known Stubs

None.

## Threat Flags

None. T-42-34 to T-42-38 are covered by the round-trip goldens (double-quote label, comma id, key survival, overlap check, parse of every result, try/catch returning null).

## Self-Check: PASSED

- `poiRoundTrip.ts`, `deckplanPoiMoveRoundTrip.test.ts`, `deckplanYamlEdits.ts` present; commits 7dd2070, cc23459, cedd00e are ancestors of HEAD.
