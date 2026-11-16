---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 11
subsystem: ui
tags: [react, svg, iso-projection, stacked-decks, tdd, gap-closure, vitest]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "DeckStackInput.deckHulls, DeckHullEntry and toDeckHullEntry (35-13); useDeckStackMotion stepY dependency (35-08, 35-09)"
provides:
  - "verticalClearance(polygons): exact tallest vertical slice (vertex columns, no sampling)"
  - "computeStackSpacing(input): hull union (full-location hullDecks when given), then projected room outlines, then the fixed 3-cell step; returns stepY, source, bounds"
  - "EncounterMapRenderer stackSpacing memo feeding useDeckStackMotion stepY from the DISPLAYED projection and offset"
affects: [35-12]
status: complete
commits: 4
plan_head_before: b5886e677889de91cf69d5ed519c563bfd82ab10
plan_head_after: dd5186fea1cb296de178ddb1cc9b0f50f5ecce1c
actuals:
  tokens: 14200
  tasks: 2
  commits: 4
tech-stack:
  added: []
  patterns:
    - "Layout arithmetic as one pure function memoised on displayed view values; the motion hook only receives a number"
    - "Room-outline fallback takes an isRoomIncluded predicate so the caller owns fog and collision rules"
key-files:
  created:
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx
  modified:
    - src/components/domain/encounter/geometry/deckStack.ts
    - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx
key-decisions:
  - "Step = verticalClearance(union of every deck's projected merged hull) + the largest usable unit_size (one cell); identical for every active deck and any deck count because the hull stage reads deckStack.deckHulls."
  - "A hull that exists but has zero height returns the fixed step and never falls through to rooms (rooms are read only when no hull polygon exists)."
  - "Test rounding helper near() rounds to 1e-3, not the plan's 1e-6, because gsap.getProperty reports y rounded to 4 decimals."
requirements-completed: [G-35-1, D-02, D-04, D-06, D-08, D-09, D-13, D-14, D-22]
duration: 40min
completed: 2026-11-15
---

# Phase 35 Plan 11: Non-overlapping stack step (G-35-1) Summary

**The stack step is now the exact tallest vertical slice of the union of every deck's projected hull plus one grid cell, identical for every active deck on the GM map and the player terminal at any deck count, with a room-outline safety net and the old fixed 3-cell step as last resort.**

## Accomplishments

- `verticalClearance` measures at every vertex column (crossing extent, vertical edges and vertex-ending edges handled exactly), so a narrow spike, an L, U or C shape, a multi-part hull and a vertical edge are all counted. No sample count exists.
- `computeStackSpacing` stages: hull union (reads `deckHulls` when non-empty, else the held decks; each deck projected with its own unit_size and rotation under the displayed projection and offset) then room outlines (rects as full rectangles, polygon outer boundary, 32-point circle) then fixed `stackStepY`. Bad unit_size reads as 40, bad rotation as 0; nothing throws.
- Renderer: `stackSpacing` memo (top-down and single-deck mounts do no geometry) gives `stepY` to `useDeckStackMotion`. `isRoomVisible` and `collidingRoomIds` hoisted above it. The room predicate drops colliding ids from every deck (D-22) and, for a player, counts visible rooms only (D-06, D-08).
- The step uses `displayed.projection` and `displayed.rotationOffset`, so it changes only where the Phase 34 orientation snap lands at opacity 0, and the settle there finalizes any running slide at the new step. GhostDeckLayer, useDeckStackMotion, viewTransition, useOrientationTransition, gmDeckStack, EncounterMapDisplay and usePanZoom are untouched (diff empty). Backend, data, schemas, services untouched.

G-35-1's step part is closed. The svg box part (growing the box so a +/-2 stack is not clipped) and the UI-SPEC/document updates are plan 35-12.

## TDD Gate Compliance

| Gate | Task 1 | Task 2 |
|------|--------|--------|
| RED | c04ea8a | 5d9d08e |
| GREEN | e848a4c | dd5186f |

### RED evidence

**Task 1** (`pnpm exec vitest run` on deckStack, stackSpacing, ghostDecks; exit 1, `24 failed | 68 passed (92)`): `TypeError: verticalClearance is not a function` (7 unit cases), `TypeError: computeStackSpacing is not a function` (8 unit cases); renderer cases failed on the unchanged fixed step, e.g. `b with a active: expected -90 to be close to -326.98484809834997`, `d2 with d1 active: expected -90 to be close to -369.4112549695428`, `expected -90 to be close to -242.13203435596427` (S3b and S1c control), and the two edited ghostDecks pins (`expected 180 to be close to 187.279...`). S0 (fixture sanity) passed. Semantic assessment: each failure is the planned assertion on a missing function or the old 90 step.

**Task 2** (exit 1, `16 failed | 88 passed (104)`): five room-stage unit cases (`rects`, `polygon`, `circle`, `predicate`, `hullDecks margin`) failed because no room stage existed; R1, R2, R3 failed with `expected -90 to be close to -114.85...`, `-72.43...` (the fixed step used instead of the room outline); the edited stackLayers test and seven stackMotion tests (Tests 1, 3, 4, 7, 8, 10, 12) failed on the old 90 against the new room-outline value.

### Per-test first-run outcome of the characterization tests

| Test | First run (Task 2 RED) | Why |
|------|------------------------|-----|
| R4 fixed fallback | green | the old fixed step is exactly the Task 1 result for rooms-empty fixtures |
| R5 rotation snap | green | Task 1 wiring already used displayed values and the hull path |
| R6 slide killed at snap | green | same |
| R7 projection round trip | green | same |
| R8 four offsets and paint order | green | same |
| R1, R2, R3 | red | need the room stage |

R4 to R8 are kept as characterization of the Task 1 wiring.

## Mutation results (each restored, `git diff` against the GREEN commit empty)

| Mutation | Result |
|----------|--------|
| T1 (a) hull stage ignores `hullDecks` | S1c and S3 fail, S1 passes |
| T1 (b) active entry filtered out of `deckHulls` | S1, S2, S1b, S1c fail |
| T2 (a) predicate ignores `isRoomVisible` | R2 fails |
| T2 (b) predicate ignores `collidingRoomIds` | R3 fails |
| T2 (c) `requested.rotationOffset` instead of displayed | R5 fails at the immediately-after-render assertion (`expected -454.26 to be close to -136.07`) |
| T2 (d) hull stage disabled (rooms read although a hull exists) | 19 failures, including the precedence case and every S case |

## Closed-form oracles used

n cells at unit 30, iso, offset 0: `n * 30 * SQRT1_2`, plus 30. Manifest square 10: 242.132; square 14: 326.985; square 16: 369.411; 4 by 4 room: 114.853; 2 by 2 room: 72.426; 20 by 20 room: 454.264; 4 by 3 rectangle hull (short side 3): 93.640; circle r 3: 120; L hull (legs 20 long, 5 wide): 136.066 at offsets 0 and 180, 454.264 at 90 and 270; fixed fallback 90.

## Six-deck player step is active-independent

S1c: six decks d1 to d6, only d6 has its own hull (square 16), `deckHulls` lists all six, the ghosts of each mount are the decks within two levels. For each active deck d1 to d6 the wrappers sit at `-(slot) * EXPECTED16` (369.411), identical although d6 is outside the window of d1, d2 and d3. Control (older payload, no `deckHulls`): d3 active gives the manifest-only step 242.132, d6 active gives EXPECTED16, which shows it is the full list that removes the window dependence. S3/S3b prove the same through `EncounterMapDisplay` and the payload's `deck_hulls`.

## Room-stage boundary

The room outline stage is the safety net for a location with no hull anywhere (none exists in the repo: Demeter, the campaign ship and the patrol gunboat all have a manifest hull). It measures only the rooms the viewer holds: the GM holds every deck's rooms, a player holds the active deck and the +/-2 window only (room geometry is never sent beyond it, D-06, D-08, D-17). In that case alone a player's step is computed from the rooms held, and a GM reveal that enlarges the visible union changes the step by a cut (the step moves with the next render, with no tween). With any hull present the step does not depend on rooms at all.

## Deviations from Plan

**1. [Rule 1 - Bug] near() rounding in stackMotion uses 1e-3, not 1e-6**
- **Found during:** Task 2 GREEN
- **Issue:** `gsap.getProperty` returns y rounded to 4 decimals (`-72.4264`), so rounding the actual value to 1e-6 and the closed form to 1e-6 never match (`-72.4264` vs `-72.426407`).
- **Fix:** both sides rounded to 1e-3 with the same helper (still adds 0 to avoid negative zero). The renderer tests in the new file use `toBeCloseTo(value, 3)`.
- **Files modified:** `EncounterMapRenderer.stackMotion.test.tsx`
- **Commit:** dd5186f

**2. [Minor] A degenerate hull (zero height) returns the fixed step**
- A hull that exists but has no vertical extent returns the fixed step instead of falling through to rooms, matching "rooms are read only when no hull polygon exists".

Otherwise the plan was executed as written. No `it(` line was removed from stackMotion (14 before and after); paint-order tests are unedited.

## Known Stubs

None.

## Threat Flags

None. T-35-18 (non-finite input) is mitigated by finite filters, sanitised unit/rotation and unit tests; T-35-19 (hidden-room disclosure) by the predicate (R2, R3) and by the hull path reading no room; T-35-SC: no packages installed.

## Commits

- c04ea8a: test(35-11): failing tests for the no-overlap stack step (G-35-1)
- e848a4c: feat(35-11): non-overlapping stack step from the union hull (G-35-1)
- 5d9d08e: test(35-11): room-outline fallback, fog and collision rules, rotation snap (red)
- dd5186f: feat(35-11): room-outline step fallback and view-dependent step proofs (G-35-1)

Verification: `pnpm exec vitest run` 27 files, 623 tests passed; `pnpm run typecheck` clean. Phone frame rate (UI-SPEC performance row, D-16) is a backstop verified in UAT test 3; the spacing is memoised and recomputed only when decks, hulls, displayed projection or offset change.

## Self-Check: PASSED
