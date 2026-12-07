---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 15
subsystem: ui
tags: [ship3d, selection-store, dom-overlay, surface-rule, vitest]
requires: ["39-11", "39-14"]
provides:
  - "ui/selectionStore.ts: createSelectionStore, SelectionStore, Selection, StoreSnapshot, AnchorScreen"
  - "ui/AnchorTracker.tsx: AnchorTracker, TrackedAnchor"
  - "ui/EncounterOverlayUi.tsx: EncounterOverlayUi, PoiLookup, DoorLookup, EMPTY_HEADING, EMPTY_BODY"
  - "surfaceChoice.ts: show3DEncounter, buildableOf, Show3DEncounterArgs"
affects: [39-12, 39-13]
tech-stack:
  added: []
  patterns: ["external store read with useSyncExternalStore so selection never re-renders Canvas children", "controls mounted only for supplied callbacks"]
key-files:
  created:
    - src/components/domain/ship3d/ui/selectionStore.ts
    - src/components/domain/ship3d/ui/AnchorTracker.tsx
    - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
    - src/components/domain/ship3d/ui/__tests__/selectionStore.test.ts
    - src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx
  modified:
    - src/components/domain/ship3d/surfaceChoice.ts
    - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
key-decisions:
  - "A new selection clears the stored anchor, so a card never shows at the previous target's position for a frame"
  - "AnchorTracker reports an off-screen or behind-camera projection as { visible: false }, not null, so the overlay closes the selection (D-11) instead of hiding the card and bringing it back later"
  - "EncounterOverlayUi falls back to the window size when the container has no layout (jsdom), so the anchor-visible check does not close every card in tests"
  - "onDoorStatusChange is (doorId, status) and onVentsToggle is (next: boolean); plan 13 adapts the GM console to those signatures"
requirements-completed: [VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05]
duration: 25min
completed: 2026-12-07
status: complete
actuals:
  tokens: 11000
  tasks: 2
  commits: 6
plan_head_before: 54d42d65455b1e85e049fccfab5dcf96c0306a85
plan_head_after: a67330986f1584574f52519be07e51c4dc62d66f
---

# Phase 39 Plan 15: Selection store, overlay UI and surface rule Summary

**An external selection store, an R3F anchor tracker and a DOM overlay UI (controls, POI card, door menu, empty state) that mount only what the supplied callbacks allow, plus the additive show3DEncounter surface rule.**

## Accomplishments

- `createSelectionStore({ doorsAllowed })`: immutable snapshots replaced only on a real change; one selection at a time; door selections ignored when doors are not allowed (T-39-32); a rounded-pixel anchor so a sub-pixel move is not a change; a throwing subscriber is logged and does not block the others.
- `AnchorTracker` (renders null): projects the selected anchor through `root.localToWorld` and `projectToScreen` each frame into the store, using `anchorVisible` for the viewport test; invalidates on a new selection so the demand frameloop projects it.
- `EncounterOverlayUi`: `useSyncExternalStore` over the store; `ViewControls` with the supplied callbacks (RESET VIEW from `diverged`), `PoiCard` for a selected POI, `DoorMenu` only when `onDoorStatusChange` is given, and the NO SCHEMATIC REVEALED empty state (role status, 16 px bold heading, 14 px body, Cascadia Code, nothing under 12 px). The container is `pointer-events: none`. The card closes through the store on Escape, and the selection is cleared when the anchor leaves the viewport (tap on empty space is the composition's job via the picker's null).
- `show3DEncounter` and `buildableOf` added to `surfaceChoice.ts`; `show3D`, `drawableOf`, `deckCountOf` and `hasCentreOf` are untouched (the diff is pure additions).

## Task Commits

| Task | Commit | What |
|------|--------|------|
| 1 RED | c64ab98 | failing selectionStore tests |
| 1 GREEN | d449ebf | selectionStore |
| 1 RED | 5792386 | failing EncounterOverlayUi tests |
| 1 GREEN | ddc0702 | AnchorTracker and EncounterOverlayUi |
| 2 RED | 3ee332c | failing show3DEncounter and buildableOf tests |
| 2 GREEN | a673309 | show3DEncounter and buildableOf |

## TDD Gate Compliance

All RED runs failed before the implementation existed: selectionStore and EncounterOverlayUi at import resolution ("Failed to resolve import"), surfaceChoice with "show3DEncounter is not a function" and "buildableOf is not a function". None of these is a TAP assertion diff, so this is a manual semantic RED record. GREEN: selectionStore 6 tests, EncounterOverlayUi 13, surfaceChoice 50 (existing assertions unchanged plus 12 new); the whole ship3d tree is green (48 files, 788 tests) and `pnpm run typecheck` is clean.

## Acceptance greps

- `NO SCHEMATIC REVEALED` in EncounterOverlayUi.tsx: 1
- `dangerouslySetInnerHTML` in EncounterOverlayUi.tsx: 0
- `doorsAllowed` in selectionStore.ts: 3
- `buildEncounterContent|overlayContent` in EncounterOverlayUi.tsx: 0
- `export function show3DEncounter`: 1, `function drawableOf`: 1

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base**
- **Found during:** startup
- **Issue:** HEAD (68289cc) was an ancestor of the expected base with a clean tree and no own commits, so the phase files were absent.
- **Fix:** `git merge --ff-only 54d42d6` in this worktree; symlinked `node_modules` (gitignored) from the samus checkout.

**2. [Rule 1 - Bug] Empty-state container had no font size**
- **Found during:** Task 1 GREEN
- **Issue:** the status container inherited a font size, so its computed size was not a number and the "never under 12 px" check could not hold.
- **Fix:** set `fontSize: '14px'` on the container.
- **Commit:** ddc0702

No mutation checks were run beyond the RED-then-GREEN cycle.

## Known Stubs

None. `EncounterOverlayUi` and `AnchorTracker` are not yet mounted by any caller; plan 12 (player) and plan 13 (GM) wire them and the surface rule.

## Threat Flags

None. T-39-32 is covered by tests (player store ignores a door selection, callback-free overlay renders only RESET VIEW). T-39-33 accepted per the plan.

## Self-Check: PASSED

All seven files exist and the six commits are ancestors of HEAD.
