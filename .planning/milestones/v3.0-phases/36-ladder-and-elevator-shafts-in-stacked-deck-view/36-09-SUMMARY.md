---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 09
subsystem: encounter-map
tags: [typescript, react, tdd, shafts, gm-stack, golden-vectors, mounts]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-03 GM listing decks[].poi and the golden continuation vectors; 36-06 gated shaft model; 36-10 clip column and continuations input; 36-08 shaft motion on the stack timeline"
provides:
  - "DeckWithRooms.poi?: GhostPoi[] (the GM listing, with room)"
  - "buildGmDeckStack copies each ghost's listing poi and sets shaftContinuations only when non-empty"
  - "gmShaftContinuations(allDecks, activeDeckId): the server's continuation rule in TypeScript, held to the shared golden vectors"
  - "Mount-level tests of shafts on the GM tactical map, the player terminal, BRIDGE and single-deck maps"
affects: [phase-36-verification]

actuals:
  tokens: 5980
  tasks: 2
  commits: 3

tech-stack:
  added: []
  patterns:
    - "TypeScript derivation held to a shared golden JSON file (audience both|server) read with readFileSync from process.cwd()"
    - "Mount parity test compares a snapshot of every node of the shaft layer (tag, data keys, points, opacities) between the two stack builders"

key-files:
  created:
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx
  modified:
    - src/services/encounterApi.ts
    - src/components/gm/views/gmDeckStack.ts
    - src/components/gm/views/__tests__/gmDeckStack.test.ts

key-decisions:
  - "gmShaftContinuations indexes decks by level order after uniqueDecks (first id wins) and clips the window to the list, the same arithmetic as stackLayers and the server"
  - "Sorting uses plain string comparison (not localeCompare) so shaft ids order like Python"
  - "A GM ghost carries d.poi by reference (not copied): the listing is read-only data and the existing ghost literal shares rooms the same way"
  - "No schema file changed: decks[].poi was documented in 36-03, and this plan adds no wire key"

requirements-completed: [D-07, D-13, D-16]

coverage:
  - id: D1
    description: "The GM stack carries the listing's stops on every ghost deck, room included, with nothing filtered by visibility (D-13, D-16)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/gmDeckStack.test.ts#Test D1"
        status: pass
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx#Test X1, Test X4"
        status: pass
    human_judgment: false
  - id: D2
    description: "gmShaftContinuations applies the server's continuation rule (two in-window stops plus one beyond an edge, sorted, absent when empty) and matches all 16 shared golden `both` cases (D-07)"
    requirement: "D-07"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/gmDeckStack.test.ts#Test D2, D3, D4, D5, D6, D7"
        status: pass
    human_judgment: false
  - id: D3
    description: "Shafts mount on the GM tactical map and the player terminal with identical geometry when no stop is hidden; none on single-deck and BRIDGE maps; a player-side leaked room is dropped (D-16, T-36-17)"
    requirement: "D-16"
    verification:
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx#Test X2, X3, X5, X6"
        status: pass
    human_judgment: false
  - id: D4
    description: "The GM window clip draws a clip column to the outermost drawn deck when a stop lies past the window and none when the window reaches it"
    requirement: "D-07"
    verification:
      - kind: automated_ui
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx#Test X7"
        status: pass
    human_judgment: false
  - id: D5
    description: "Shafts read correctly on the real GM tactical map and player terminal (visual look and legibility)"
    requirement: "D-16"
    verification: []
    human_judgment: true
    rationale: "Visual judgement at map scale; deferred to phase verification (human_verify_mode end-of-phase). No browser was driven in this run."

duration: 9min
completed: 2026-11-23
status: complete
plan_head_before: 64d764b712c33cef7ea63c2b6d7fd306689fb9d8
plan_head_after: a25460ba94d368d7853a33dd3234a2a87efd121b
commits: 3
---

# Phase 36 Plan 09: GM Shaft Wiring and Mount Proof Summary

**The GM all-decks listing's per-deck stops now ride onto the GM ghost decks, `gmShaftContinuations` derives the beyond-window list with the server's rule (held to the 16 shared golden `both` cases), and mount tests show identical shaft geometry on the GM map and the player terminal, none on single-deck and BRIDGE maps, and a clipped GM window.**

## Performance

- **Duration:** about 9 min
- **Completed:** 2026-11-23
- **Tasks:** 2 (Task 1 RED then GREEN, Task 2 a pin-only commit)
- **Files modified:** 4 (1 created, 3 modified)
- **Verification:** `pnpm exec vitest run` 34 files, 844 tests pass; `pnpm exec vitest run src/components/domain/encounter src/components/gm/views` 31 files, 801 tests pass; `pnpm run typecheck` clean. No server file changed, so Django tests were not re-run.

## Accomplishments

- `DeckWithRooms.poi?: GhostPoi[]` documents the GM listing (every drawable stop with `room`).
- `buildGmDeckStack` puts `poi: d.poi` on each ghost and sets `shaftContinuations` only when the list is non-empty; nothing is filtered by visibility.
- `gmShaftContinuations(allDecks, activeDeckId)`: unique decks in level order, window of `STACK_RADIUS` indices around the active deck clipped to the list, `up`/`down` only for a shaft with two stops inside the window and one beyond an edge, sorted by shaft then direction by plain string comparison, total on malformed `poi`.
- Test D7 reads `core/tests/fixtures/shaft_continuation_vectors.json` (never edited here), asserts `STACK_RADIUS === radius`, and ran **16 `both` cases** (all matched the server's expectations); **8 `server` cases** were counted but not run (hidden, colliding or misaligned stops; the GM listing is already server-filtered and ignores visibility).
- `EncounterMapRenderer.shaftsMounts.test.tsx`: X1 to X7 as planned (X7 as two `it` blocks, eight tests in the file).

## Task Commits

1. **Task 1: listing poi, GM ghost copy and continuation list** - RED `84b604e` (test), GREEN `4baf36f` (feat)
2. **Task 2: mount and parity tests** - pin `a25460b` (test)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `84b604e` test(36-09) | `4baf36f` feat(36-09) | `RED_EVIDENCE_OK` (vitest tap-flat) for `Test D2`. Semantic assessment: 5 of 24 tests failed on the planned assertions: D1 (no `poi` on ghosts), D2, D4, D5 (stub returned `[]`, no `shaftContinuations` key) and D7 (first golden case `up-one-beyond-top` got `[]`). D3 and D6 are negative pins green on arrival. The 19 earlier tests passed. |
| 2 | `a25460b` test(36-09), pin only | - | No GREEN commit by design: the server and model were built earlier, so the plan says most mount tests pass on arrival. |

**Mount tests green on arrival:** X1, X2, X3, X4, X5, X6 and X7 (active d4) passed on the first run. X7 (active d3) failed once, on my fixture: the faint clip column paints before the full column (36-10 G8), so the expected key order was wrong; I compared as a sorted set. No file owned by another plan was edited and no test was weakened.

The RED commit also carries a one-line stub of `gmShaftContinuations` returning `[]` in `gmDeckStack.ts`, so the planned tests fail on assertions rather than a missing symbol (same practice as 36-03). RED records live under `.gsd/tdd-evidence/36-09/` (self-ignoring, not committed). No REFACTOR commit was needed.

## Files Created/Modified

- `src/services/encounterApi.ts` - `GhostPoi` import and `DeckWithRooms.poi`
- `src/components/gm/views/gmDeckStack.ts` - ghost `poi`, `gmShaftContinuations`, `shaftContinuations` on the stack, header doc
- `src/components/gm/views/__tests__/gmDeckStack.test.ts` - Tests D1 to D7
- `src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx` - Tests X1 to X7

## Decisions Made

See `key-decisions` above. The two recorded divergences stay by design and are named in the test file header: the hidden-stop dim (GM x0.3, absent for a player) and the 36-03 validity split.

## Deviations from Plan

None - plan executed exactly as written.

Plan-adjacent choices (no rule triggered): the RED stub above; D1 additionally pins that the active deck's own room id appears nowhere in the ghosts; X3 also compares an all-revealed visibility map with the empty one; X4 checks the active deck's own cap is not dimmed.

**Total deviations:** 0.

## Defects Reported Against Other Plans

None. No mount test exposed a defect in 36-03, 36-06, 36-08 or 36-10 files, and the golden file needed no change.

## Issues Encountered

None.

## Known Stubs

None. The RED stub was replaced in the GREEN commit.

## Threat Flags

None. T-36-17 is mitigated and pinned by Test X5 (a player-shaped payload carrying a hidden room drops that stop); `buildGmDeckStack` is imported only by GM views and this plan's tests. T-36-SC-09: no packages were installed.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

This is the last plan of phase 36. Ready for the phase gate: full suites, security check and UAT. The human checks deferred by 36-10 and this plan (look and legibility of columns and caps on the real GM map and player terminal, rebuild and hard refresh first) belong to phase verification.

## Self-Check: PASSED

- Created file exists: `src/components/domain/encounter/__tests__/EncounterMapRenderer.shaftsMounts.test.tsx`; modified files exist and are exercised by the passing suites.
- Commits `84b604e`, `4baf36f`, `a25460b` are ancestors of HEAD; `git rev-list --count 64d764b..HEAD` printed 3 at the last code commit.
- Acceptance greps pass: `poi` 5 in `gmDeckStack.ts`, one `export function gmShaftContinuations`, one `poi?: GhostPoi[]`, `poi` 14 in `gmDeckStack.test.ts`, one `Test D7`, `shaft_continuation_vectors.json` present in the test, `Test X[1-7]` 7 lines in the mounts test.
- `pnpm exec vitest run` 844 tests pass; `pnpm run typecheck` exits 0.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
