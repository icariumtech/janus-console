---
phase: 42-editor-preview-on-3d
plan: 12
subsystem: ui
tags: [deckplan-editor, ship3d, overlay, poi-decals, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 01 editor pane and scene3d; plan 04 editor surface behaviour"
  - phase: 39-3d-encounter-view
    provides: "gmOverlayInput, overlayContentKey, ShipMapSurface overlay prop"
provides:
  - "editorOverlayInput(mapData): the editor's one named overlay seam, a thin wrapper over gmOverlayInput"
  - "DeckplanPreviewPane passes scene3d.overlay (POI decals, detail linework, vents of the active deck), content-memoised"
affects: [42-06, 42-08, 42-09, 42-10]

actuals:
  tokens: 2600
  tasks: 1
  commits: 2
plan_head_before: 9ec7ce94192aefe8d20800e02893bfc33b0b91a3
plan_head_after: 9c7d918fd5f8a53a512fcd919e84df3eb8f26e65

tech-stack:
  added: []
  patterns:
    - "Overlay object kept stable by a content key held in a ref inside the useMemo keyed on mapData"

key-files:
  created:
    - src/components/gm/views/deckplan/editorOverlayInput.ts
    - src/components/gm/views/deckplan/__tests__/editorOverlayInput.test.ts
  modified:
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx

key-decisions:
  - "A16 confirmed: deckToMapData already flattens room-authored POIs through normalizeClientPoi, setting room from the owning room, the room centre when no position is authored, and the icon; no change to the flatten was needed"
  - "The overlay follows mapData (which changes only on a good parse or a deck switch), so the last-good rule comes for free; a content key keeps the previous object when a re-parse changes no overlay content"
  - "overlay.deckId is empty for the editor because deckToMapData carries no id; deckId is only read by the player-viewer fog retention, never for the GM path, so it was left alone (the wrapper adds no parsing)"

requirements-completed: [EDIT-07]

coverage:
  - id: D1
    description: "The editor 3D preview receives scene3d.overlay with the active deck's POIs, details and vents"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#passes the active deck POIs as scene3d.overlay"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/editorOverlayInput.test.ts#passes the details and vents of the deck through"
        status: pass
    human_judgment: false
  - id: D2
    description: "Deck switch changes the overlay at once, a failed parse keeps the last overlay, an equal-content re-parse keeps the same object"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#overlay (plan 12)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A malformed POI beside a good one is dropped without throwing (T-42-26)"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/editorOverlayInput.test.ts#drops a malformed POI"
        status: pass
    human_judgment: false
  - id: D4
    description: "POI decals are visible on patrol_gunboat (reactor core) and demeter in the real 3D editor preview"
    requirement: EDIT-07
    human_judgment: true
    rationale: "WebGL rendering is not asserted by any test; the plan 06 device re-run confirms it"

duration: 12 min
completed: 2026-12-20
---

# Phase 42 Plan 12: Editor overlay (POI decals) Summary

**The editor's 3D preview now passes the active deck's overlay (POIs, details, vents) built by `gmOverlayInput`, content-memoised, closing the plan 06 device-gate gap.**

## Accomplishments

- `editorOverlayInput` is the editor's single named seam to the overlay, a wrapper over `gmOverlayInput` with no new parsing.
- `DeckplanPreviewPane` computes the overlay from `mapData`, keeps the previous object when the overlay content key is unchanged, and adds it to `scene3d` (and its dependency list). `behaviour`, `editor`, the 2D fallback props and the faults are untouched.
- Tests pin A16 (a POI authored inside a room gets its owning room, the room centre as position when none is authored, and its icon), the malformed-POI drop (T-42-26), deck-switch, last-good and equal-content stability.

## TDD

- **RED:** `test(42-12)` cc4715e. Target `DeckplanPreviewPane.3d.test.tsx > overlay (plan 12) > passes the active deck POIs as scene3d.overlay` failed on the overlay truthiness assertion (pane passed no overlay); 7 tests failed in all, none on import or syntax (a null-returning stub of `editorOverlayInput` was committed with the tests so the unit file failed on assertions). `gsd-tools check tdd-red-evidence` returned `RED_EVIDENCE_OK` (`target_test_failed`). Semantic assessment: the target ran and failed for the planned reason.
- **GREEN:** `feat(42-12)` 9c7d918, the real wrapper and the pane change; 57 files and 906 tests pass.
- **REFACTOR:** none.

## Verification

- `pnpm run typecheck` clean.
- `pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d/scene`: 57 files, 906 tests pass.
- Acceptance: `grep -c overlay DeckplanPreviewPane.tsx` is 10 (at least 2); `export function editorOverlayInput` count is 1; only the four `files_modified` changed, `docs/schemas/*` unchanged.

## Deviations from Plan

None - plan executed exactly as written. The one RED-phase addition was a null-returning stub of `editorOverlayInput.ts` in the RED commit so the unit tests fail on assertions rather than on a missing import (the plan lists that file in `files_modified`).

## Known Stubs

None.

## Threat Flags

None. T-42-26 is mitigated by `readPoi` (drops entries lacking id, room, icon or finite position, never throws) and covered by a test.

## Next

Plan 06 device re-run confirms POI decals on patrol_gunboat and demeter (D4).

## Self-Check: PASSED

- Files exist: editorOverlayInput.ts, editorOverlayInput.test.ts, DeckplanPreviewPane.tsx, DeckplanPreviewPane.3d.test.tsx.
- Commits cc4715e and 9c7d918 are on the branch.
