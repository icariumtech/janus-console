---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
reviewed: 2026-11-30T00:00:00Z
depth: quick
files_reviewed: 5
files_reviewed_list:
  - src/components/domain/encounter/EncounterMapRenderer.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx
  - src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts
  - src/components/domain/encounter/geometry/shaftGeometry.ts
  - src/components/domain/encounter/renderer/ShaftLayer.tsx
findings:
  critical: 0
  warning: 1
  info: 4
  total: 5
status: issues_found
---

# Phase 36: Code Review Report (incremental)

**Reviewed:** 2026-11-30
**Depth:** quick (with standard-depth reads of the changed hunks)
**Files Reviewed:** 5
**Status:** issues_found

## Summary

Incremental re-review of commit `87f32a4` ("draw shafts behind the active deck and shade them as glass boxes") against `diff_base` `5967dc3`. This replaces the earlier full review; the prior findings (WR-01, WR-02, IN-01 to IN-04) are in git history and are not re-assessed here.

The change splits `ShaftLayer` into a `below` part and an `above` part. The `below` part is inserted into the keyed stack-wrapper list just before the active wrapper. Each column gains lit, shade and top faces, plus front and back edge paths.

Results:
- `pnpm run typecheck` passed.
- `vitest run src/components/domain/encounter` passed (25 files, 832 tests).
- I traced the face and edge geometry for the three column shapes: both ends real, clip going up, and clip going down. Corner ordering, flat (virtual) ends and the null top face for a virtual `hi` are consistent with the existing silhouette polygon.
- I traced the below/above classification: `columnBelow` uses `hi.level <= activeLevel`, and the cap rule uses `end.level < activeLevel`. A column ending on the active deck is hidden under its floor, and the active-deck cap is drawn above. This asymmetry is intentional. A column crossing the active deck stays above. A model with no active layer puts everything in `above`.
- The part split lives in the render path and is derived from `model`, so the layout effect rewrites geometry from the last applied values when a column changes part and remounts its nodes.
- `shaftFrame` still never throws, and `HIDDEN_COLUMN` matches the old null-points behaviour.
- Nothing in the change is interactive. Every new node carries `pointer-events: none` and the root keeps `aria-hidden`. No security finding.

No correctness defect found in the new code. One test-coverage gap that guards a regression-prone seam, and four minor quality points.

## Warnings

### WR-03: Nothing tests that slide frames reach the `below` shaft part

**File:** `src/components/domain/encounter/EncounterMapRenderer.tsx:495-499`
**Issue:** `onStackFrame` now fans each motion frame out to two handles (`shaftBelowControl` and `shaftControl`). If the `shaftBelowControl.current?.apply(values)` line is dropped or reordered away, below columns freeze at their rest geometry during a deck slide while the above part and the decks keep moving. Columns would visibly detach from their caps mid-slide. No renderer test references `onFrame`/`onStackFrame` or inspects a below node after a slide frame. R9 and R10 only assert rest geometry, so this regression would pass the suite. The code is correct today; the risk is future edits.
**Fix:** Add a renderer test that mocks `useDeckStackMotion` (or captures its `onFrame` option) and calls it with shifted layer y values. Then assert that `points` and `d` on a node inside `[data-shaft-layer="below"]` change, and that the matching node in `[data-shaft-layer="above"]` changes too. A model-level test is not enough, because the fan-out lives in the renderer.

## Info

### IN-05: The `SHAFT_BELOW_KEY` doc comment split the `ACTIVE_LAYER_KEY` doc comment from its constant

**File:** `src/components/domain/encounter/EncounterMapRenderer.tsx:228-231`
**Issue:** The new constant and its JSDoc were inserted between the existing `/** Layer key of the active deck's wrapper ... */` comment and `const ACTIVE_LAYER_KEY`. The old comment is now orphaned, and the two JSDoc blocks stack above `SHAFT_BELOW_KEY`, so editor hovers show the wrong doc on both constants. The `'\u0000shaft-below'` key also needs an explanation: a NUL prefix is used to rule out a collision with a deck id, and the comment only says "never a deck id".
**Fix:** Move the `SHAFT_BELOW_KEY` block above the `ACTIVE_LAYER_KEY` comment, or below the `ACTIVE_LAYER_KEY` constant. Add "(NUL prefix cannot occur in a deck id)".

### IN-06: Edge and back-edge paths are only checked for a leading `M`

**File:** `src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts:~880-892` and `src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx:354-373`
**Issue:** The faces are verified vertex by vertex, but `edges` and `backEdges` are only matched against `/^M/` (and, in R10, for no NaN and for the dashed attribute). The path content is hand-built in `shaftFrame`: the number of front segments differs for clip-up, clip-down and normal columns, and the back edge is skipped or added by `column.lo.virtual`. A wrong corner or a missing segment would pass. No clip-down column is covered at all: the only clip test is clip-up, and only for `faces.top`.
**Fix:** Assert the segment count and endpoints for one normal column, one clip-up column and one clip-down column. For example, normal gives 5 front subpaths and 2 back subpaths, clip-up gives 4 front and 1 back, and clip-down gives 4 front and 1 back, with `up`/`down` points on the expected planes.

### IN-07: The shade face hardcodes `#000` and `HIDDEN_COLUMN` is a shared mutable object

**File:** `src/components/domain/encounter/renderer/ShaftLayer.tsx:~180` and `src/components/domain/encounter/geometry/shaftGeometry.ts:~523`
**Issue:** Two small points.
- The right-face polygon uses `fill="#000"`, while every other colour here comes from `COLORS` (`mapColors`). A theme or palette change will not reach it.
- `HIDDEN_COLUMN` (and its nested `faces` object) is returned by reference for every layer-less column in every frame. Nothing mutates it today, but a consumer that edits a returned frame would corrupt all later frames. The test file duplicates the same literal as `HIDDEN`, so the two must be kept in step by hand.
**Fix:** Use a named colour from `COLORS` (add a `shade` entry if none fits). Wrap the constant: `Object.freeze({ ..., faces: Object.freeze({ left: null, right: null, top: null }) })`. Optionally export it so the test imports it instead of copying it.

### IN-08: Every slide frame computes the whole shaft frame twice

**File:** `src/components/domain/encounter/renderer/ShaftLayer.tsx:94-117` with `src/components/domain/encounter/EncounterMapRenderer.tsx:497-498`
**Issue:** Each part calls `shaftFrame(model, values)` over the full model on every motion frame, then writes only its own nodes. This is not a correctness defect, and performance is out of scope for this review. It is noted because the cost doubled with this change and each part's `put` silently skips nodes it does not own. Filtering the model by `below` once in the renderer (two sub-models) would remove the duplicate work and the implicit skip.
**Fix:** Optional. Build `{columns, caps}` sub-models per part in the renderer and pass those to each `ShaftLayer`, so `write` only sees its own nodes.

---

_Reviewed: 2026-11-30_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
