---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 16
subsystem: encounter-gm-path
tags: [react, shafts, gm-wire, sanitising, gap-closure, tdd, vitest]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "all-decks listing top-level shaft_sizes (36-14), sanitizeShaftSizes and renderer passing deckStack.shaftSizes to the shaft model (36-15), ShaftSize (36-13)"
provides:
  - "AllDecksResponse.shaft_sizes typed on the GM listing"
  - "LocationMapBundle.shaftSizes committed with the decks and the map in the one commit block"
  - "buildGmDeckStack(allDecks, activeDeckId, shaftSizes?) sets DeckStackInput.shaftSizes through sanitizeShaftSizes"
  - "EncounterView passes bundle.shaftSizes, so the GM tactical map draws shaft footprints"
affects: [36-17]
actuals:
  tokens: 3800
  tasks: 2
  commits: 3
plan_head_before: 6afc4785a12c51e0df5f08d0104b23a8ccf67703
plan_head_after: 885d447aee2089740f9429d22077d2627c9d9ad1
tech-stack:
  added: []
  patterns:
    - "Sizes ride the committed bundle (never fetched separately), so a location change cannot mix one location's sizes with another's map"
    - "One shared sanitiser (sanitizeShaftSizes) for the player and GM stacks"
key-files:
  created: []
  modified:
    - src/services/encounterApi.ts
    - src/components/gm/views/useLocationMapBundle.ts
    - src/components/gm/views/gmDeckStack.ts
    - src/components/gm/views/EncounterView.tsx
    - src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx
    - src/components/gm/views/__tests__/gmDeckStack.test.ts
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx
key-decisions:
  - "shaftSizes is set in the load effect's single `next` bundle; the deck-only refetch already spreads prev, so it keeps the field with no change"
  - "buildGmDeckStack takes the sizes as `unknown` and sanitises them itself, so the EncounterView call site stays a plain pass-through of untrusted JSON"
requirements-completed: [D-23, D-16]
coverage:
  - id: G1
    description: "The all-decks listing's shaft_sizes reaches the GM map's deckStack through the committed bundle"
    requirement: "D-23"
    verification:
      - kind: integration
        ref: "src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx#Test J1"
        status: pass
    human_judgment: false
  - id: G2
    description: "Location change keeps the frozen old bundle's stack and sizes until the new bundle commits; a single-deck location has no sizes; a deck switch keeps the bundle's sizes"
    requirement: "D-23"
    verification:
      - kind: integration
        ref: "src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx#Test J2"
        status: pass
    human_judgment: false
  - id: G3
    description: "buildGmDeckStack sanitises hostile sizes, keeps __proto__ and constructor as ordinary ids, returns a copy, and leaves the two-argument call unchanged"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/gmDeckStack.test.ts#Test J3, J4"
        status: pass
    human_judgment: false
  - id: G4
    description: "The GM map draws the projected footprint, dimmed x0.3 for a stop in a hidden room"
    requirement: "D-16"
    verification:
      - kind: integration
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx#Test X8"
        status: pass
    human_judgment: false
duration: 6min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 16: GM tactical map reads the listing's shaft sizes Summary

**The GM tactical map now draws vehicle-sized shaft footprints: `shaft_sizes` from the all-decks listing is committed with the location bundle, sanitised by the shared `sanitizeShaftSizes` inside `buildGmDeckStack`, and handed to the renderer as `deckStack.shaftSizes`.**

## Accomplishments

- `encounterApi.ts`: `AllDecksResponse.shaft_sizes?: Record<string, ShaftSize>` with a doc comment (GM listing, fog-free, always sent).
- `useLocationMapBundle.ts`: `LocationMapBundle.shaftSizes` set from `allDecksData.shaft_sizes` in the one commit block; nothing new is fetched and the committed-unit rule is unchanged.
- `gmDeckStack.ts`: optional third parameter `shaftSizes?: unknown`; `stack.shaftSizes` is set only when `sanitizeShaftSizes` returns a value; header comment extended.
- `EncounterView.tsx`: passes `bundle.shaftSizes` in the existing `useMemo` (dependency stays `[bundle]`).
- Tests J1 and J2 (view-level, locationChange file; fixture `a` gained `shaft_sizes` through an optional `Fixture.shaftSizes`), J3 and J4 (`gmDeckStack.test.ts`), X8 (mounts test; `mountGm` gained an optional `shaftSizes` argument).

## Task Commits

1. Task 1 RED: `d3dba7a` test(36-16): GM deck stack carries the listing's shaft sizes with the committed bundle (J1, J2)
2. Task 1 GREEN: `60d270d` feat(36-16): carry the all-decks listing's shaft_sizes to the GM deck stack
3. Task 2 tests: `885d447` test(36-16): pin GM shaft size hardening and the GM footprint at mount level (J3, J4, X8)

## TDD Gate Compliance

- Task 1 (tracer): RED `d3dba7a`. J1 and J2 both failed on the planned assertion (`expected undefined to deeply equal { main_lift: { w: 3, h: 2 } }`); the other 18 tests of the file passed unmodified. Semantic assessment: the target tests executed and failed on the intended behavior (no `shaftSizes` on the deck stack), not on import, setup or fixture faults. GREEN `60d270d`: both pass, `gmDeckStack.test.ts` and typecheck green. Tracer gate: `HUMAN_VERIFY_MODE` default with an automated-only `<verify>`, re-run end to end (vitest 44 passed, typecheck exit 0), then expansion. The `gsd_run check tdd-red-evidence` classifier was not run (no evidence record files produced); the RED evidence is the vitest assertion output above.
- Task 2: tests J3, J4 and X8 were **green on arrival** (pins), because Task 1's GREEN already carried the behavior; `gmDeckStack.ts` exposed no defect, so there is no GREEN commit for Task 2 and the plan's documented exception applies. No REFACTOR commit.

## Deviations from Plan

None - plan executed exactly as written. Process notes: X8 mounts through `mountGm` with `mapData` overridden in `extra` (stops aligned at (4, 3)); the footprint comparison uses two decimals because the shaft layer writes `points` rounded to three decimals (same tolerance as 36-15's H6).

**Total deviations:** 0 auto-fixed.

## Known Stubs

None.

## Threat Flags

None. `shaft_sizes` on the listing is covered by T-36-38 (mitigated by `sanitizeShaftSizes`, J3, J4, X8); no new endpoint, auth path or file access.

## Verification

- `pnpm exec vitest run`: 34 files, 928 tests passed.
- `pnpm exec vitest run src/components/domain/encounter src/components/gm`: 31 files, 885 tests passed.
- `pnpm run typecheck`: exit 0. `pnpm run build`: succeeded.
- Acceptance greps: `shaft_sizes` in encounterApi 1; `shaftSizes` in useLocationMapBundle 2; `bundle.shaftSizes` in EncounterView 1; `sanitizeShaftSizes` in gmDeckStack 3; Test J1/J2 count 2; Test J3/J4 count 2; Test X8 count 1.

## Self-Check: PASSED

All seven modified files exist; commits `d3dba7a`, `60d270d`, `885d447` are ancestors of HEAD; `commits: 3` measured from the plan ledger.
