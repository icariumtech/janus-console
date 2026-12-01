---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 12
subsystem: ui
tags: [react, svg, iso-projection, stacked-decks, pan-zoom, tdd, gap-closure, vitest]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "deckStack.deckHulls (35-13); StackSpacing.bounds, computeStackSpacing and the stackSpacing memo (35-11)"
provides:
  - "stackMarginMultiplier(input) and STACK_MARGIN_MULTIPLIER_MAX (12): vertical svg margin multiplier from the union bounds, step, deck count, active band, padding and base"
  - "EncounterMapRenderer: marginY on the viewBox height and the svg box height and top; panOrigin object kept in sync with the svg top by a layout effect for usePanZoom"
  - "35-UI-SPEC.md and 35-VALIDATION.md state the no-overlap rule, the G-35-1 amendment, the deck_hulls D-17 amendment and the known limits"
affects: []
status: complete
commits: 3
plan_head_before: 0875f624fbe4672478ff190c963fd39ffeeedb4f
plan_head_after: 8fedd8392f51f8da71294c579933463eb28e1e21
actuals:
  tokens: 8200
  tasks: 2
  commits: 3
tech-stack:
  added: []
  patterns:
    - "Vertical-only svg margin: viewBox and CSS box grow by the same factor, symmetric about the active band, so the meet fit scale and the centre do not change"
    - "usePanZoom gets one stable origin object that a layout effect overwrites once the margin is known; the hook is not edited"
key-files:
  created: []
  modified:
    - src/components/domain/encounter/geometry/deckStack.ts
    - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx
    - .planning/phases/35-stacked-deck-view-with-animated-transitions/35-UI-SPEC.md
    - .planning/phases/35-stacked-deck-view-with-animated-transitions/35-VALIDATION.md
key-decisions:
  - "The margin is computed from the union hull bounds and the full-location deck count (deckHulls length, else decks held), never from the active deck, so the box is identical on every deck and a deck switch does not pan (D-05, D-09)."
  - "Growth applies only when ghosts are drawn in iso (mapRotation 0); top-down keeps the 4x margin on both axes. Width is never changed."
  - "Cap of 12 times the band (T-35-20); non-finite input, no bounds, fewer than two decks or an empty band return the 4x base."
requirements-completed: [G-35-1, D-05, D-09, D-14, D-16]
duration: 35min
completed: 2026-11-16
---

# Phase 35 Plan 12: svg box covers the stack (G-35-1) Summary

**The svg element's viewBox and CSS box now grow vertically, only as far as a plus or minus 2 stack needs and never past 12 times the active band, while the fit scale, the centre, RESET VIEW and the cursor-anchored zoom still frame the active deck exactly as before; Demeter, the campaign ship and the patrol gunboat keep their 4x box unchanged.**

## Accomplishments

- `stackMarginMultiplier` (pure, in `deckStack.ts`): radius `min(STACK_RADIUS, deckCount - 1)`, `need = (bandHeight + 2 * (max(above, below) + pad)) / bandHeight`, floored at `base`, capped at `max(base, 12)`. Guards return `base` for no bounds, fewer than two decks, any non-finite number and an empty or inverted band.
- Renderer: `marginY` (only when `ghostLayers.length > 0` and `mapRotation === 0`) multiplies `gridViewBoxH`, the svg `height` and the svg `top`; width, left and `gridViewBoxW` keep the 4x. A single `panOrigin` object is passed to `usePanZoom` and written in a `useLayoutEffect` (no dependency list) with the box's untransformed top-left. `usePanZoom.ts` is not edited.
- Measured box sizes for the three-deck fixture (800 by 600 container, unit 30, manifest square 14): the baseline (no stack) viewBox height is 1527.35 (4 times the 381.84 band) and its box is 3200 by 2400 at top -900. With the stack, active b: need = 4.517, viewBox height 1724.8 from y -713.97 to 1010.8 (exactly `0 - 2*step - pad` to `28U + 2*step + pad`, step 326.985, pad 60), centre 148.5 (the band centre 14U), box 3200 by 2710.3 at top -1055.1, box centre (400, 300), fit scale identical to the baseline to 6 decimals. Two-deck synthetic need: 2.80 of the band, below 4x, so nothing changes. Far-ghost fixture: viewBox height 3 times the baseline (12 times the band).
- Real ships (W8): the stack extent needs 1.57 (Demeter), 1.94 (campaign ship) and 1.83 to 2.30 (patrol gunboat, by deck and offset) times the band, all inside the 4x. On every active deck at all four offsets the viewBox string, the box, the fit scale and the centre equal the no-stack render, and the test-local stack extent lies inside the baseline viewBox.
- UI-SPEC and VALIDATION updated: Locked-Decision amendment bullet (G-35-1) with known limits, D-17 knowing amendment, Spacing exceptions, Vertical placement, Framing, `deck_hulls` sentence, overflow row rewritten, three new UI Considerations rows (count line now 25 covered, 1 backstop, 0 unresolved), Discretion 3 and 7; VALIDATION D-05 and D-08 rows reworded, four G-35-1 rows, Wave 0 entries and a manual UAT re-run row. `status`, `nyquist_compliant` and `wave_0_complete` unchanged.

## TDD Gate Compliance

| Gate | Task 1 |
|------|--------|
| RED | 2b18750 `test(35-12): failing tests for the svg box covering the stack (G-35-1)` |
| GREEN | ff03054 `feat(35-12): grow the svg box to cover the stack, keep fit on the active deck (G-35-1)` |

Task 2 is a documentation task (`type="auto"`, no `tdd`); commit 8fedd83.

### RED evidence

`pnpm exec vitest run` on deckStack, stackSpacing and ghostDecks: exit 1, `11 failed | 115 passed (126)`.

- Eight unit cases failed: `TypeError: stackMarginMultiplier is not a function` (seven) and `expected undefined to be 12` (the cap constant).
- W1: `expected -615.1828996322963 to be less than or equal to -713.9696951967` (the viewBox top is the old 4x top, not the stack's).
- W3: `expected 1527.3506473629425 to be close to 4582.051942088828` (no growth to the cap).
- ghostDecks (ii): `expected 678.8225099390855 to be close to 2036.4675298172565`.

Semantic assessment: each failure is the planned assertion on the missing function or the unchanged 4x box.

### Per-test first-run outcome

| Test | First run | Why |
|------|-----------|-----|
| unit cases (8) | red | function and constant missing |
| W1 | red | viewBox not grown |
| W2 | green | no growth is the current behaviour, characterization |
| W3 | red | no growth to the cap |
| W4 | green | the current 4x origin is correct while the box is 4x; red under mutation (a) below |
| W5 | green | same reason, characterization |
| W6 | green | the box does not change on a deck switch today either |
| W7 | green | top-down unchanged |
| W8 (3 ships) | green | the plan expected this: characterization that keeps the claim true after the change |
| ghostDecks (i) | green | near ghost leaves the 4x string |
| ghostDecks (ii) | red | height not grown to the cap |

The plan expected W4 to be red; it is green on the first run for the stated reason and is proven to bite by mutation (a).

## Mutation results (each restored, files byte-identical to the GREEN commit)

| Mutation | Result |
|----------|--------|
| (a) pan origin y left at the 4x formula | W4 fails |
| (b) cap removed in `stackMarginMultiplier` | the cap unit case, the "never exceeds" unit case, W3 and ghostDecks (ii) fail |
| (c) `STACK_RADIUS` instead of `min(STACK_RADIUS, deckCount - 1)` | the radius unit case and W2 fail |
| (d) band taken from the ghost bounds instead of the active deck | first attempt: ghostDecks (i) and (ii) and W3 failed, W1 did not (its coverage, centre and fit assertions all still hold when the box over-grows). W1 was then tightened to assert the viewBox top and bottom equal the closed-form need exactly (both sides need the same reach in this fixture); rerun fails W1, W3, ghostDecks (i) and (ii) |

## Deviations from Plan

**1. [Rule 1 - Bug] Plan literal 11.4286 for the asymmetric unit case is an arithmetic slip**
- **Found during:** Task 1 GREEN.
- **Issue:** the plan gives `(140 + 2 * (740 + 10)) / 140 = 11.4286`; that expression is 1640 / 140 = 11.7143. The code follows the plan's formula.
- **Fix:** the test asserts the formula and the literal 11.7143.
- **Files modified:** `geometry/__tests__/deckStack.test.ts`. **Commit:** ff03054.

**2. [Minor] W1 tightened (mutation (d))** as described above: it now asserts the exact closed-form viewBox top and bottom in addition to coverage. Commit: ff03054.

Otherwise the plan was executed as written. No file outside `files_modified` changed in production code: `git diff --name-only 0875f62 -- src/hooks/usePanZoom.ts GhostDeckLayer.tsx useDeckStackMotion.ts viewTransition.ts useOrientationTransition.ts gmDeckStack.ts EncounterMapDisplay.tsx core docs/schemas src/services` prints nothing. The pre-existing working-tree change `data/ships/somnus/deckplan.yaml` (not mine) is untouched and unstaged.

## Schema Sync

The CLAUDE.md Schema Sync table does not apply: this plan changes only the renderer, tests and two phase documents. The one payload field of gap G-35-1 (`deck_hulls`) was added by plan 35-13 and is a payload-builder field, not a Django model, data_loader, YAML-shape or encounter-map file-format change; no file under `docs/schemas` describes the player payload (`grep` for `adjacent_decks|deck_hulls|location_data` over `docs/schemas` found nothing in 35-13). `codemaps/backend.md` was updated by 35-13.

## Known Stubs

None.

## Threat Flags

None. T-35-20 (unbounded box) is mitigated by the 12x cap and the finite guards, with unit cases and W3; T-35-SC: no packages installed.

## Status of G-35-1

G-35-1 (UAT test 2, and the test 4 clipping risk it creates) is closed in code and tests across plans 35-13 (hull list), 35-11 (step) and 35-12 (svg box, this plan). Final run: `pnpm exec vitest run` 27 files, 642 tests passed; `pnpm run typecheck` clean.

## UAT must re-run

- Test 2: spacing on Demeter and the campaign ship (no slab overlaps another).
- Test 3: phone smoothness and memory with the taller svg box. Only the morrigan test deck gives a 3-deck stack (the svg box is about 4.5 times the container height for the 3-deck fixture, up to 12 times at the cap). Real two-deck ships keep the 4x box.
- Test 4: no clipping at real ship sizes (the container edge may clip; the svg element must not).

## Notes for the verifier

- **Room-stage boundary.** The room-outline stage of `computeStackSpacing` is only the safety net for a location with no hull anywhere (none exists in the repo). It measures the rooms the viewer holds, so a player's step there comes from the active deck and the window with hidden rooms excluded, and only a GM reveal that enlarges the union changes the step, by a cut. With any hull present the step does not depend on rooms and is identical for every active deck at any deck count.
- **Minimum zoom.** At the 0.5 minimum zoom (`MIN_ZOOM`, untouched) a neighbouring deck is only partly visible without panning; UAT to judge.
- **Phone performance** (UI-SPEC performance row, D-16) is a backstop verified in UAT test 3.

## Commits

- 2b18750: test(35-12): failing tests for the svg box covering the stack (G-35-1)
- ff03054: feat(35-12): grow the svg box to cover the stack, keep fit on the active deck (G-35-1)
- 8fedd83: docs(35-12): UI-SPEC and VALIDATION state the no-overlap stack step (G-35-1)

## Self-Check: PASSED
