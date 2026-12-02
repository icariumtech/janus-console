---
phase: 37-fixed-position-doors
plan: 09
subsystem: frontend-door-render-refusal
tags: [doors, fault-screen, renderer, editor-warnings, lenient-geometry, schema-sync]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "door_structure_fault marker set by load_deckplan (37-01); doorValidator, normalizeDoorsLenient, DroppedDoor, typed marker (37-08)"
provides:
  - "EncounterMapRenderer wrapper: refuses the whole deckplan on a local structural fault or door_structure_fault, shows DeckplanFaultScreen"
  - "DeckplanFaultScreen: fixed in-character text for players, optional GM-only details list"
  - "DoorDropNotice (local to EncounterMapRenderer.tsx): GM-only door-drop-warning line for dropped doors"
  - "doorWarningRows + DoorWarningStrip: location-wide door warnings in the deckplan editor preview"
  - "DeckplanPreviewPane marks every deck's map data with door_structure_fault when any structural issue exists"
  - "docs/schemas/schema-encounters.md: render refusal and lenient geometry text"
affects: [37-11, 37-13]

requirements-completed: [DOOR-02]

actuals:
  tokens: 21000
  tasks: 2
  commits: 4
plan_head_before: ca206166c24478f7cfbbafc04ad5f9c128b5cf5f
plan_head_after: 606ec850d7ffd7b61a17a59b44a01bcfbae53ca6
commits: 4

tech-stack:
  added: []
  patterns:
    - "Exported wrapper component holds one hook and a refuse-or-delegate branch; the old body became an internal Inner component"
    - "Marker-only refusal: the payload carries a boolean, never door names, so players cannot learn structure (D-09)"
    - "Editor strip mirrors ShaftWarningStrip: in-flow sibling before the map, text children only"

key-files:
  created:
    - src/components/domain/encounter/DeckplanFaultScreen.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.doorRefusal.test.tsx
    - src/components/gm/views/deckplan/doorWarnings.ts
    - src/components/gm/views/deckplan/DoorWarningStrip.tsx
    - src/components/gm/views/deckplan/__tests__/doorWarnings.test.ts
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.doorWarnings.test.tsx
  modified:
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
    - docs/schemas/schema-encounters.md

key-decisions:
  - "The wrapper validates the displayed deck's own doors with validateDeckDoors and also honours mapData.door_structure_fault, so a fault on any deck refuses every deck of that deckplan"
  - "A GM on a marker-only map gets one fixed pointer line to the deckplan editor and no door names, because other decks' door ids must not enter the player-visible payload"
  - "Overlap row copy reuses the normalizer's own message (it already names the dropped and the earlier door) instead of re-deriving the earlier door"
  - "The preview marker is applied by one local helper (withDoorFault) used on both the good-parse path and the deck-switch effect"

metrics:
  duration: "about 12 min"
  completed: 2026-12-02
---

# Phase 37 Plan 09: Door Render Refusal and Editor Door Warnings Summary

**A deckplan with a structural door fault on any deck is refused on every deck by a fixed in-character fault screen that names nothing to players, geometry-bad and later overlapping doors are dropped with a GM-only line on the live map, and the deckplan editor lists every deck's door problems in a warning strip and refuses the whole deckplan the same way.**

## Accomplishments

- **Task 1 (tracer):** `EncounterMapRenderer` is now a thin exported wrapper over `EncounterMapRendererInner` (the previous body). One `useMemo` runs `validateDeckDoors` on the displayed deck's doors; the map is refused when that returns issues or `door_structure_fault === true`. Players get `DeckplanFaultScreen` with no details (`DECKPLAN DATA CORRUPT`, `// SCHEMATIC UNAVAILABLE`); the GM gets one line per local issue, or one fixed line pointing to the deckplan editor for a marker-only fault. `canonicalDoors` now comes from `normalizeDoorsLenient`; its `dropped` list feeds `DoorDropNotice`, rendered only when `isGM` is true (`data-testid="door-drop-warning"`, `DOOR WARNING // N DOOR(S) NOT DRAWN` then label and reason per door). Schema Sync: the render refusal and lenient geometry rule are in `docs/schemas/schema-encounters.md` in the same commit.
- **Task 2:** `doorWarningRows` builds one row per structural issue across all decks (`validateDoorStructure`, so a duplicate id across decks is caught) and, for decks without a structural issue, one row per dropped door from `normalizeDoorsLenient`. `DoorWarningStrip` copies the shaft strip's structure and sits right after it in `DeckplanPreviewPane`. `withDoorFault` stamps `door_structure_fault: true` on every deck's map data when any structural issue exists, on parse and on deck switch; with no issue the key is absent.

## Task Commits

| Task | Commit | Type | Description |
|------|--------|------|-------------|
| 1 RED | ee27ba6 | test | failing door refusal and lenient geometry renderer tests |
| 1 GREEN | 3f15a47 | feat | refusal wrapper, fault screen, GM drop line, schema doc |
| 2 RED | 27e8abd | test | failing door warning rows and preview strip tests |
| 2 GREEN | 606ec85 | feat | door warning strip and preview fault marker |

Tracer gate (auto mode): after Task 1 the `<verify>` command was re-run and passed (16 tests, plus the 912 tests of `src/components/domain/encounter`) before Task 2 started.

## Verification

- `pnpm vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.doorRefusal.test.tsx`: 16 passed.
- `pnpm vitest run src/components/gm/views/deckplan src/components/domain/encounter && pnpm run typecheck`: pass.
- `pnpm run typecheck && pnpm vitest run` (plan-level): typecheck clean, 39 files and 1111 tests passed.
- `grep -c 'fault screen' docs/schemas/schema-encounters.md` prints 1.
- Acceptance criteria all met: player text holds no door id, room id, deck name or error word (local issue and marker-only); hostile img-tag ids create no img element in the fault list, the drop line and the editor strip; overlap draws one symbol (the earlier in list order, swap keeps the other); `isGM` false has no `door-drop-warning`; the editor hands the map stub `door_structure_fault` true for both decks on a duplicate id and no such key on a clean deckplan; shaft warning tests pass unchanged.

## Deviations from Plan

None - plan executed exactly as written.

No fixtures needed correcting in the full-suite run.

## Known Stubs

None.

## Threat Flags

None. No new endpoints or trust boundaries; T-37-23 and T-37-24 mitigations are covered by tests.

## Observations (out of scope, not changed)

- `data/ships/demeter/deckplan.yaml` door `corridor_2_b_door_0` joins `corridor_2_b` to itself and is dropped by the lenient normalizer (renderer test stderr). This is the pre-existing geometry fault documented in `migratedMaps.test.ts` by plan 37-06; with this plan a GM now sees it in the door-drop line on the demeter map.

## Self-Check: PASSED

- Created files exist: DeckplanFaultScreen.tsx, doorWarnings.ts, DoorWarningStrip.tsx and the three test files (verified on disk).
- Commits ee27ba6, 3f15a47, 27e8abd, 606ec85 are ancestors of HEAD.
