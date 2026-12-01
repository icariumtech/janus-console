---
phase: 35-stacked-deck-view-with-animated-transitions
fixed_at: 2026-11-16T12:50:00Z
review_path: .planning/phases/35-stacked-deck-view-with-animated-transitions/35-REVIEW.md
iteration: 1
findings_in_scope: 2
fixed: 2
skipped: 0
status: all_fixed
---

# Phase 35: Code Review Fix Report

**Fixed at:** 2026-11-16T12:50:00Z
**Source review:** .planning/phases/35-stacked-deck-view-with-animated-transitions/35-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 2 (Critical + Warning; the two Info findings are out of scope)
- Fixed: 2
- Skipped: 0

## Fixed Issues

### WR-01: The `bundleIsCurrent` deck gate can freeze the GM map permanently and disable the deck selector

**Files modified:** `src/components/gm/views/EncounterView.tsx`, `src/components/gm/views/useLocationMapBundle.ts`, `src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx`
**Commit:** b9132b7
**Status:** fixed: requires human verification (gate logic)
**Applied fix:** Instead of a plain `deckLoading` flag, `useLocationMapBundle` now returns `deckMapSettled`, derived during render by comparing the last settled `{slug, deck}` key with the live inputs. A flag set from an effect would read "not loading" for the first render after a deck change, which would let the new deck's tokens paint onto the old map for a frame. The derived value reads unsettled from that first render. The deck refetch marks the key settled on success and on failure, and failure now also calls `onError('Failed to load deck map')`. The old map is still kept, per the "must not blank the map" rule. In `EncounterView`, `bundleIsCurrent` is now `bundle.slug === locationSlug && !(deckMismatch && !deckMapSettled)`. A deck mismatch holds the map only while the refetch is outstanding. After a server fallback to the default deck, or after a failed refetch, the controls and deck selector re-enable. Two tests were added to `EncounterView.locationChange.test.tsx`, one for a failed refetch and one for a server fallback. Both fail without the fix and pass with it.

### WR-02: `build_deck_hulls` forwards unvalidated `level`, `unit_size` and `rotation` values to players

**Files modified:** `core/encounter_utils.py`, `core/tests/test_payload_builder.py`
**Commit:** c073be5
**Applied fix:** Added `_finite_number(value, default)`, which accepts only a finite `int` or `float` and excludes `bool`, `NaN` and `inf`. `build_deck_hulls` now uses it for `level` (default 1), `unit_size` (default 40) and `rotation` (default 0), and the docstring notes this. The reviewer's suggested helper did not reject `NaN` or `inf`, which are not JSON-safe, so the helper checks for those as well. Added `test_non_numeric_level_unit_size_and_rotation_fall_back_to_defaults`. It plants dict, list, bool, null, string, `NaN` and `inf` values, which must fall back to `1`, `40` and `0`, and checks that valid values pass through unchanged.

## Verification

Gates ran in the **isolated review-fix worktree** (`.claude/worktrees/rf-35-*`) on branch `gsd-reviewfix/35-*`. The worktree has no `node_modules` of its own, so a symlink to the main checkout's `node_modules` was used for the frontend gates. The symlink was removed with a plain `rm` (no `-r`) before teardown. The results are reproducible from the main checkout once the branch is fast-forwarded.

- `pnpm run typecheck`: clean
- `vitest run src/components/domain/encounter src/components/gm/views`: 24 files, 601 tests passed (the 2 new tests included)
- `python manage.py test core.tests.test_payload_builder` (project `.venv`, `SECRET_KEY` set in the environment): 57 tests OK (the 1 new test included)
- ruff was not run (not installed, as in the review)

---

_Fixed: 2026-11-16T12:50:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
