---
phase: 35-stacked-deck-view-with-animated-transitions
reviewed: 2026-11-15T18:30:00Z
depth: quick
files_reviewed: 17
files_reviewed_list:
  - core/encounter_utils.py
  - core/payload_builder.py
  - core/tests/test_payload_builder.py
  - src/components/domain/encounter/EncounterMapRenderer.tsx
  - src/components/domain/encounter/TokenLayer.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx
  - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
  - src/components/domain/encounter/geometry/deckStack.ts
  - src/components/gm/views/EncounterView.tsx
  - src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx
  - src/components/gm/views/__tests__/gmDeckStack.test.ts
  - src/components/gm/views/gmDeckStack.ts
  - src/types/encounterMap.ts
findings:
  critical: 0
  warning: 2
  info: 2
  total: 4
status: issues_found
---

# Phase 35: Code Review Report

**Reviewed:** 2026-11-15T18:30:00Z
**Depth:** quick (incremental, diff base 7d511fd, gap-closure plans 35-10 to 35-13)
**Files Reviewed:** 17
**Status:** issues_found

## Summary

Reviewed the delta since 7d511fd: the `deck_hulls` payload channel (`build_deck_hulls`), `computeStackSpacing` / `verticalClearance`, `stackMarginMultiplier` and the svg box growth, the `panOrigin` sync, the TokenLayer unmount lock release, and the `bundleIsCurrent` deck gate in EncounterView.

Pattern scans found no hardcoded secrets, `eval`, `innerHTML`, empty catches or debug artifacts. `tsc --noEmit` is clean. `manage.py test core.tests.test_payload_builder` passes (56 tests). The vitest suites under `src/components/domain/encounter` and `src/components/gm/views` pass (599 tests). I could not run ruff (not installed).

The new geometry is sound. `verticalClearance` measures at every vertex column, and the convexity argument holds. `stackMarginMultiplier` is clamped and guards non-finite input. The `panOrigin` object is stable and is only read inside event handlers, so the layout-effect overwrite is safe. The TokenLayer cleanup is correct because its effect has empty deps, so it runs on unmount only.

Two robustness defects remain, one in the GM view gate and one in the player-facing payload allowlist.

## Warnings

### WR-01: The `bundleIsCurrent` deck gate can freeze the GM map permanently and disable the deck selector

**File:** `src/components/gm/views/EncounterView.tsx:417-421`
(related: `src/components/gm/views/useLocationMapBundle.ts:87-101`, `core/views/encounter.py:441-449`)
**Issue:** The new condition requires `bundleDeckId === currentDeckId` whenever both are set. Two reachable states make that never true:
1. The server silently falls back. `core/views/encounter.py:445-449` returns the default deck when `encounter_deck_id` is not in the deckplan (a stale id after a deckplan edit or rename). `bundleDeckId` is then the default deck and never equals `currentDeckId`.
2. The deck-switch refetch fails. `useLocationMapBundle` only does `console.error` on failure ("must not blank the map"). The bundle keeps the previous deck's map, so `bundleIsCurrent` stays false.

In both cases `shownMapInputs` is latched to old values. Show all, Hide all and the deck `<Select>` (`disabled={!bundleIsCurrent}`, line 528) are all disabled, and no toast tells the GM why. Before this change a failed refetch left a working, merely stale, map. The only recovery is to change location.
**Fix:** Treat "deck switch pending" as current only while a refetch is outstanding, and fall back to current once it settles or fails. For example, have `useLocationMapBundle` return a `deckLoading` flag, and compute:
```ts
const deckMismatch = !!currentDeckId && !!bundleDeckId && bundleDeckId !== currentDeckId;
const bundleIsCurrent = bundle !== null && bundle.slug === locationSlug && !(deckMismatch && deckLoading);
```
Also surface the refetch failure through `onError`.

### WR-02: `build_deck_hulls` forwards unvalidated `level`, `unit_size` and `rotation` values to players

**File:** `core/encounter_utils.py:270-276`
**Issue:** The comment calls the five keys the "COMPLETE list" allowed to reach a player, but only the keys are allowlisted, not the values. `deck.get('level', 1)`, `deck.get('unit_size', 40)` and `deck.get('rotation', 0)` pass through whatever the YAML author wrote: `null`, a string, a list or a nested mapping (or a YAML date, which is not JSON serialisable and would fail later, outside the try/except, in the broadcast). A mapping under `level:` would carry arbitrary authored data to the player channel, which defeats the D-08 style "copy only what is expected" rule that `ghost_room` follows. The client copes (`usableUnit` and `usableRotation`), but the server guarantee in the docstring is not enforced. Python `bool` is also an `int`, so `unit_size: true` passes any naive numeric check.
**Fix:** Coerce to numbers and fall back to the defaults:
```python
def _num(value, default):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else default

entry = {
    'id': deck['id'],
    'level': _num(deck.get('level'), 1),
    'unit_size': _num(deck.get('unit_size'), 40),
    'rotation': _num(deck.get('rotation'), 0),
}
```
Add a test that plants a dict `level` and expects `1`.

## Info

### IN-01: The room-outline fallback step depends on the active deck and on fog state, unlike the hull stage

**File:** `src/components/domain/encounter/EncounterMapRenderer.tsx:436-462`
(`src/components/domain/encounter/geometry/deckStack.ts` `computeStackSpacing` room stage)
**Issue:** The doc comment says "the result never depends on which deck is active". That holds only for the hull stage. For a hull-less location the room stage measures `layerDecks` (the +/-2 window plus the active deck) and applies `isRoomVisible`, so `stepY` and the svg box growth change on a deck switch and when a room is revealed. `useDeckStackMotion` then receives a new `stepY` mid-session and layers jump or slide to a different pitch. The code documents this as a safety net, so the risk is low.
**Fix:** Qualify the docstring ("hull stage only"), or leave `stepY` unchanged for the session once measured (latch it per location).

### IN-02: `normalizeHull` is re-run (with `console.warn`) per deck on every spacing recompute

**File:** `src/components/domain/encounter/geometry/deckStack.ts` (`computeStackSpacing`, the `mergeHulls(manifestHull, deck.hull)` loop)
**Issue:** The shared manifest hull is normalised once per deck, so one malformed manifest polygon logs one warning per deck on each recompute (projection toggle, `layerDecks` identity change). `layerDecks` is rebuilt whenever `mapData` changes, so this can spam the console on every poll update.
**Fix:** Normalise the manifest hull once before the loop and pass the normalised value. `mergeHulls` accepts `NormalizedHull`, so `mergeHulls(normalizedManifest, deck.hull)` works. Or memoise on `hullProp`.

---

_Reviewed: 2026-11-15T18:30:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
