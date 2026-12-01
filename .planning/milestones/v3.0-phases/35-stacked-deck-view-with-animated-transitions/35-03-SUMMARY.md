---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 03
subsystem: ui
tags: [react, svg, encounter-map, iso, ghost-decks, fog-of-war, tdd, vitest]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "35-01 GhostDeckLayer tracer, deckStack model, renderer ghostLayers memo"
provides:
  - "GhostDeckLayer player visibility predicate (isRoomVisible), GM dimming at 0.25, room sanitising with a console.error report"
  - "Renderer passes isGM and isRoomVisible into every ghost layer"
  - "Pinned guards: ghost inertness, React.memo, unchanged framing, iso-only and all-four-offsets projection, paint order, shared-hull dedupe, ghost defaults"
affects: [35-04, 35-07, 35-08, 35-09]
status: complete
commits: 3
plan_head_before: b45182ecf544f3d6e4962c20d40e4ff334176019
plan_head_after: 83b5312ef71c3c2904319d5df2633321a6915d60
actuals:
  tokens: 5460
  tasks: 2
  commits: 3
tech-stack:
  added: []
  patterns:
    - "Per-room wrapper group owns the dim opacity and the React key; the shape renderer returns an unkeyed group"
    - "Sanitise-once useMemo plus one-shot useEffect console.error for malformed external data"
    - "Test assertions on DOM element arrays use .length numbers (vitest pretty-printing a DOM array threw an unrelated TypeError in this environment)"
key-files:
  created: []
  modified:
    - src/components/domain/encounter/renderer/GhostDeckLayer.tsx
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx
key-decisions:
  - "Ghost room dim lives on a wrapper group per room (opacity={isGM && !visible ? 0.25 : undefined}), so the same value as RoomsLayer roomOpacity sits inside the ghost group's own opacity (about 0.125 effective on a +/-1 ghost, accepted in D-07)"
  - "A room is drawable only with a string id and a non-empty rects list, a circle or a non-empty polygon; anything else is dropped and reported once per change"
  - "Renderer D-18 predicate stays untouched; the D-22 colliding-id drop remains a data-side filter"
requirements-completed: [D-05, D-06, D-07, D-13, D-15, D-16, D-18]
coverage:
  - id: D1
    description: "Players see a ghost room iff it is not explicitly hidden (missing key is visible); the GM sees hidden ghost rooms dimmed to 0.25"
    requirement: "D-06, D-07, D-18"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#ghost room visibility and dimming"
        status: pass
    human_judgment: false
  - id: D2
    description: "Malformed ghost data (rooms missing, null rooms, shapeless rooms) is skipped without throwing, reported with console.error only"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#malformed ghost data"
        status: pass
    human_judgment: false
  - id: D3
    description: "Ghosts are inert for GM and player, memo-wrapped, device-agnostic, and never change svg framing"
    requirement: "D-05, D-15, D-16"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#ghost inertness (D-15) and memo guard (D-16)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#ghosts never change framing (D-05)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Stack follows the displayed projection and rotation offset (0/90/180/270), paints descending |slot| with the active hull last, dedupes a shared hull by reference, and applies defaults (rotation 0, unit size 40)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#ghost projection follows the displayed offset (D-13)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx#ghost paint order"
        status: pass
    human_judgment: false
  - id: D5
    description: "Ghosts clipped at the container edge and the 4x svg margin covers a +/-1 stack at real ship sizes; pan over ghost-only areas feels like empty map on touch"
    verification: []
    human_judgment: true
    rationale: "Overflow adequacy at real ship sizes and touch pan feel are UAT items (D-05); no test can assert them"
duration: 5min
completed: 2026-10-29
---

# Phase 35 Plan 03: Ghost Layer Rules and Guards Summary

**GhostDeckLayer now owns the player visibility predicate (explicitly hidden rooms never drawn), GM dimming at 0.25 matching the active deck, and a sanitiser that skips malformed rooms with a console.error report, with 19 new tests pinning inertness, memo, unchanged framing, iso-only all-four-offset projection, paint order and shared-hull dedupe.**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-10-29T18:49:46Z
- **Completed:** 2026-10-29T18:54:29Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- `GhostDeckLayer` takes `isGM` and `isRoomVisible`; a non-GM viewer gets a ghost room only when `isRoomVisible(id)` is true, the GM gets hidden rooms in a wrapper group with `opacity="0.25"` (the same value as `RoomsLayer`).
- Rooms are sanitised once per `deck.rooms` change; non-list `rooms`, null/non-object entries, entries with no string id and entries with no rects, circle or polygon are dropped and reported once with `console.error('[GhostDeckLayer] dropped malformed ghost rooms', ...)`. The rest of the stack and the active deck render normally.
- `EncounterMapRenderer` passes `isGM` and its `isRoomVisible` callback into every ghost layer; no handler, hit shape, DOM id, explicit pointer-events or device branch was added anywhere in the ghost path.
- Test file grew from 5 to 24 tests (all pass); the whole `src/components/domain/encounter` suite is 365 passed; typecheck is clean.

## Task Commits

1. **Task 1 RED:** `ec1ddf1` test(35-03) failing visibility, dimming and malformed-room tests
2. **Task 1 GREEN:** `093a6a1` feat(35-03) visibility predicate, GM dimming and defensive rooms
3. **Task 2 (guards only):** `83b5312` test(35-03) framing, projection offsets, paint order, shared hull

**Plan metadata:** recorded in the following docs commit.

## RED versus guard

Task 1 (RED validated with `gsd-tools check tdd-red-evidence`, verdict `RED_EVIDENCE_OK`, tap-flat reporter, 12 tests / 9 pass / 3 fail):

- **RED, failed for the intended reason:** GM dimming test (hidden room group had no opacity attribute, expected 0.25); player predicate test (both rooms rendered, expected 1); malformed-data test (TypeError reading `circle` of a null room, an exception rather than a missing console.error, which the plan allowed).
- **Guards, green on arrival:** missing-key-counts-as-visible (undefined and `{}`) for players; ghost inertness for GM and for player (pointerdown, pointerup, contextmenu, click on ghost floor and wall reach neither `onRoomClick` nor `onRoomToggle`; `[data-ghost-deck] [pointer-events]` empty); `GhostDeckLayer` is a `react.memo` component.

Task 2: all six behaviors were guards, green on arrival, so no renderer change was needed (`view.bbox`, `effectiveHull`, the viewBox computation, `usePanZoom` and the `ghostLayers` sort/memo/`manifestHull` reference were already correct). To prove the guards bite, three temporary mutations were applied and reverted: flipping the sort comparator failed the paint-order test; passing a cloned hull failed the shared-hull test; dropping the iso check failed the top-down and projection-toggle tests.

## Files Created/Modified

- `src/components/domain/encounter/renderer/GhostDeckLayer.tsx` - new props, `sanitiseRooms`, console report effect, per-room wrapper group with GM dim
- `src/components/domain/encounter/EncounterMapRenderer.tsx` - passes `isGM` and `isRoomVisible` to each ghost layer (2 added lines)
- `src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` - 19 new tests plus helpers

## Decisions Made

- Dim opacity sits on a per-room wrapper group that also carries the React key; the shape renderer's inner groups no longer set a key (removes a stray React key warning seen during RED).
- Drawable-room rule: string id plus non-empty rects, circle, or non-empty polygon. A room with an empty `rects: []` and nothing else is treated as malformed and reported.
- The renderer-side predicate remains exactly D-18; no colliding-id logic was added to the layer (D-22 stays data-side).

## Deviations from Plan

None - plan executed exactly as written. One test-authoring note: assertions on arrays of DOM elements use `.length` numbers, because vitest's failure pretty-printing of a DOM element array raised an unrelated TypeError in this environment and masked the real assertion message.

## Issues Encountered

None.

## Threat Flags

None. T-35-08 (hidden rooms of a previously active deck shown to players once it becomes a ghost) is mitigated in `GhostDeckLayer` and pinned by the player predicate test; 35-09 still has to route the old active deck through this component and apply the D-22 drop before the layer.

## Known Stubs

None added by this plan. The 35-01 tracer stub (React-owned ghost `transform` and `opacity`) remains until 35-08.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for the remaining wave-2/3 plans. UAT items to carry: hidden-room ghost reads about 0.125 effective on a +/-1 ghost (accepted, D-07); 4x svg margin covering a +/-1 stack at real ship sizes, with `overflow="visible"` on the svg as the documented fallback.

## Self-Check: PASSED

- Modified files present: GhostDeckLayer.tsx, EncounterMapRenderer.tsx, EncounterMapRenderer.ghostDecks.test.tsx.
- Commits ec1ddf1, 093a6a1, 83b5312 are ancestors of HEAD.
- Acceptance greps: `isRoomVisible` 4 matches in GhostDeckLayer; `opacity={isGM` 1; `memo(` 1; no device-branch tokens; no `view.bbox(`, `GRID_MARGIN_MULTIPLIER` or `usePanZoom(` lines in this plan's renderer diff.
- `pnpm exec vitest run src/components/domain/encounter`: 365 passed; `pnpm run typecheck`: exit 0.

---
*Phase: 35-stacked-deck-view-with-animated-transitions*
*Completed: 2026-10-29*
