---
phase: 42-editor-preview-on-3d
plan: 07
subsystem: ui
tags: [deckplan-editor, ship3d, lifecycle, last-good, caption, vitest, tdd]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 04 editor surface and memoised editor option; plan 06 picking gate (gate: approved); plan 12 editor overlay"
provides:
  - "chooseEditorInput(next, lastGood, activeDeckId): the last-good rule for the editor's scene input"
  - "DeckplanPreviewPane fileKey prop: scene3d.mapId (Canvas and camera pose identity) per open file, not per keystroke"
  - "EDITOR_CAPTION ('3D PREVIEW') on the memoised editor option, drawn by EncounterOverlayUi top-left"
affects: [42-08, 42-09, 42-10, 42-11]

actuals:
  tokens: 7100
  tasks: 2
  commits: 4
plan_head_before: 89d1157ea1da8ec5207b4ef159a02b404e12f01f
plan_head_after: 43e146b3ece79050b2b0f2e9c5938109a7a79740

tech-stack:
  added: []
  patterns:
    - "Hold rule uses the same predicates as ShipMapSurface.want3D (narrowToActiveDeck, deckCountOf, hasCentreOf, buildableOf with isGM true), so the rule and the surface never disagree"
    - "Pane test wraps MapPreview with a recorder that delegates to the real MapPreview/ShipMapSurface when h.real is set, with Ship3DView and MapPreview2D stubbed to count mounts"

key-files:
  created: []
  modified:
    - src/components/gm/views/deckplan/editorSceneInput.ts
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - src/components/gm/views/FileEditorView.tsx
    - src/components/domain/ship3d/editor/editorOptions.ts
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
    - src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx
    - src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx

key-decisions:
  - "The last-good ref holds the last CHOSEN input (plan wording), so a clean zero-room deck is shown as the 2D fallback and is not resurrected as stale 3D by a later half-typed edit"
  - "fileKey is the open file's selectedPath; FileEditorView passes it as a one-line prop and nothing else there changed (plan 08 owns the callback edits)"
  - "The caption is a data-editor-caption div in EncounterOverlayUi, colour #7ab8b8 at opacity 0.7 (dimmer than the controls), text as a React child (T-42-01); EDITOR_CAPTION has no (DEV) suffix (UI-7)"
  - "The deck-switch effect re-chooses the input for the new deck, so the zero-room rule is per deck"

requirements-completed: []

coverage:
  - id: D1
    description: "Typing never remounts the Canvas: three edited re-parses, a failed parse, an unbuildable edit and a deck switch each keep exactly one Ship3DView mount"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#lifecycle (plan 07, T-42-09)"
        status: pass
    human_judgment: false
  - id: D2
    description: "chooseEditorInput holds the last good input for an unbuildable or centre-less deck with rooms and does not hold a clean zero-room deck"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/editorSceneInput.test.ts#chooseEditorInput (last-good rule, plan 07)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Zero rooms and a refused lease show the 2D body, which keeps the five pane callbacks unchanged"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#a refused lease shows the 2D body with the five pane callbacks unchanged"
        status: pass
    human_judgment: false
  - id: D4
    description: "mapId is the fileKey prop (constant deckplan-editor without one) and does not change across keystrokes"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#mapId is the fileKey prop and does not change across keystrokes"
        status: pass
    human_judgment: false
  - id: D5
    description: "The 3D PREVIEW caption renders 12 px, uppercase, pointer-events none, inset 16 px top-left, only when set; the pane's editor option carries it with a stable identity"
    requirement: EDIT-07
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx#EncounterOverlayUi caption (Phase 42 plan 07, UI-7)"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.3d.test.tsx#the editor option carries the 3D PREVIEW caption and keeps its identity across re-parses (plan 07)"
        status: pass
    human_judgment: false
  - id: D6
    description: "In the real browser, typing does not flash or reset the camera and the caption shows top-left (WebGL is not asserted by any test)"
    requirement: EDIT-07
    human_judgment: true
    rationale: "jsdom has no WebGL; the camera pose and the visual caption placement are confirmed by the plan 11 device pass"

duration: 8 min
completed: 2026-12-20
---

# Phase 42 Plan 07: Editor preview lifecycle and caption Summary

**The editor's 3D preview now keeps one Canvas per open file through typing, failed parses and unbuildable edits (last-good rule via `chooseEditorInput`), falls back to the unchanged 2D map for zero rooms or a lost lease, and carries a `3D PREVIEW` caption drawn only by the 3D view.**

## Accomplishments

- `chooseEditorInput` returns `next` for a deck that builds with a centre, returns `next` for a clean zero-room deck (the 2D fallback is wanted), and holds `lastGood` for a deck that still has rooms but is unbuildable or has no centre. It judges only the active deck.
- `DeckplanPreviewPane` runs every good parse and every deck switch through the rule; `fileKey` (the open file path from `FileEditorView`) is the `scene3d.mapId`, so Canvas and camera-pose identity are per file and nothing is keyed on the YAML text.
- `EDITOR_CAPTION` is on the memoised `editor` option (identity stable across re-parses); the hologram forwards `editor.caption` to `EncounterOverlayUi`, which draws one non-interactive line only when it is set. Phase 39 to 41 surfaces pass no caption and draw none; the 2D fallback is the unchanged `MapPreview2D`.

## TDD

Task 1 (tracer) and Task 2 each ran RED then GREEN; no refactor commits.

- **RED 1:** `test(42-07)` d471a3d. Targets: six `chooseEditorInput` cases failed with `chooseEditorInput is not a function` (the symbol did not exist), and in the pane file `an unbuildable edit keeps the previous input and the view; correcting it flows in with no remount` failed on `expected null not to be null` (the pane dropped to 2D on a half-typed polygon) and `mapId is the fileKey prop...` failed on `expected 'deckplan-editor' to be 'data/ships/cronus/deckplan.yaml'`. The other pane lifecycle cases (one mount across keystrokes, failed parse, deck switch, zero rooms, refused lease, constant mapId) already passed: the tracer was already stable for those, and they stay as regression pins. Semantic assessment: the target tests ran and failed on the planned behaviour (hold rule, fileKey); the unit-file failures are on the missing function, not syntax or fixture faults. The plan type is `execute` (not `tdd`), so `check tdd-red-evidence` was not required and was not run.
- **GREEN 1:** `feat(42-07)` 60c034a. 13 deckplan files, 202 tests pass; typecheck clean. Tracer gate: the `<verify>` was re-run end-to-end and passed (`HUMAN_VERIFY_MODE` end-of-phase, automated-only verify), so expansion proceeded.
- **RED 2:** `test(42-07)` d5d6cb7. Three failures: the overlay caption render and the text-as-text case (no `[data-editor-caption]` element) and the pane `editor.caption` case (`expected undefined to be '3D PREVIEW'`).
- **GREEN 2:** `feat(42-07)` 43e146b. Overlay and pane tests pass (46); `pnpm vitest run src/components/gm src/components/domain/ship3d`: 122 files, 1939 tests pass; typecheck clean.

## Verification

- Acceptance greps: `export function chooseEditorInput` 1 (EXPECT ==1); `fileKey` in FileEditorView 1 (>=1); `caption` in EncounterOverlayUi 7 (>=1); `EDITOR_CAPTION` in the pane 2 (>=1).
- The pane test asserts a mount count of 1 across keystrokes, a failed parse, an unbuildable edit and a deck switch, and that the refused-lease fallback receives `onPoiMove`, `onEmptyCellClick`, `onDoorClick`, `onPoiClick` and `onRoomClick` unchanged.
- The overlay test asserts font size 12 px, uppercase, pointer-events none, 16 px top and left, and no element without the prop.
- Browser check from the plan's `<verification>` (build, hard refresh, camera not reset while typing, caption top-left) was not run here; it is covered by plan 11's device pass (D6).

## Deviations from Plan

None - plan executed exactly as written. Notes:

- The plan lists no hologram test file, so the `editor.caption` to `caption` forwarding in `EncounterHologram.tsx` (one prop) is covered through the pane and overlay tests, not a dedicated hologram test.
- The hold test uses a one-point polygon (`polygon: [1, 2]`) for the unbuildable case and sets `settings.gridCenter` to null by hand for the no-centre case, since a real document with rooms always yields a centre.

## Known Stubs

None.

## Threat Flags

None. T-42-09 is mitigated: Canvas identity is `fileKey`, nothing is keyed on text, `chooseEditorInput` keeps the last good input, and the lifecycle test asserts one mount across keystrokes, failures and a deck switch. T-42-01: the caption is a React child, asserted not to parse markup.

## Next

Ready for 42-08 (picking layer and callback wiring; it removes the `probe` field kept here).

## Self-Check: PASSED

- Files exist: all nine key-files above.
- Commits d471a3d, 60c034a, d5d6cb7 and 43e146b are on the branch (`plan_head_before` 89d1157 to `plan_head_after` 43e146b, 4 commits).
