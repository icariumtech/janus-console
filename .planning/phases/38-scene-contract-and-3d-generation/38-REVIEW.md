---
phase: 38-scene-contract-and-3d-generation
reviewed: 2026-12-03T00:00:00Z
depth: quick
files_reviewed: 13
files_reviewed_list:
  - core/deck_rotation.py
  - core/encounter_utils.py
  - core/payload_builder.py
  - core/views/encounter.py
  - core/tests/test_deck_rotation.py
  - src/components/domain/ship3d/surfaceChoice.ts
  - src/components/domain/encounter/EncounterView.tsx
  - src/components/gm/views/EncounterView.tsx
  - src/components/domain/ship3d/scene/buildSceneModel.ts
  - src/components/domain/ship3d/scene/sceneFault.ts
  - src/components/domain/ship3d/scene/__tests__/sceneFault.failClosed.test.ts
  - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
  - src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts
findings:
  critical: 0
  warning: 1
  info: 2
  total: 3
status: issues_found
---

# Phase 38: Code Review Report (incremental, after gap plans 38-14, 38-15, 38-16)

**Reviewed:** 2026-12-03
**Depth:** quick (diff since 4f35b75, with call-site tracing for the changed paths)
**Files Reviewed:** 13
**Status:** issues_found

## Summary

Scope was the diff `4f35b75..HEAD` for the 13 listed files. I traced each changed call site and ran
`npx vitest run src/components/domain/ship3d`. All 18 files and 369 tests pass. `ruff` is not installed here, so
the Python files were not linted.

Previous findings:

| ID | Status | Evidence |
|----|--------|----------|
| WR-01 (blank 3D pane with no grid centre) | RESOLVED | `show3D` now requires `hasCentre` and `drawable` for a deck map. A glb path is exempt, which is correct because it needs no centre. Both callers (`src/components/domain/encounter/EncounterView.tsx:206-215`, `src/components/gm/views/EncounterView.tsx:490-498`) pass both fields. The type makes them required, so a caller cannot fail open. `drawableOf` makes the same `buildSceneModel` call as `Ship3DView`, including the `roomVisibility` override and the gm/player viewer kind. It counts a fault as drawable, which matches `Ship3DView` showing the fault screen. |
| WR-02 (non-finite rotation as bare NaN/Infinity on the wire) | RESOLVED | `wire_rotation` and `with_wire_rotation` are applied at every site that carries a raw authored rotation: `build_adjacent_decks`, `ship_deck_data.current_deck`, `ship_deck_all_decks`, the player `current_deck`, `api_encounter_map_data` and `api_encounter_all_decks`. `build_deck_hulls` already coerces to a finite number. The manifest decks carry no rotation. The string form fails `normalizedRotation` (`typeof value !== 'number'` gives `null`), so every client still refuses the deckplan. The helpers never mutate the loader dicts, because `with_wire_rotation` shallow-copies. New tests parse with `parse_constant` and `allow_nan=False`, and a guard test proves those checks are not vacuous. |
| WR-03 (fault gate failing open when a validator throws) | RESOLVED | `sceneFault` wraps both checks in `failClosed`, which returns `true` on a throw and logs. `knownDecks(input)` is evaluated inside the callback, so a throw while building the deck list is also covered. The fail-soft `safe` helper is kept only for the GM detail lines, which is right because the fault screen is already showing. |
| WR-04 (accents-only change leaving colours stale) | RESOLVED | `nodeGeometryKeyPart` includes `userData.accent` for room nodes. `GeneratedHologram`'s memo comparator and `HologramCanvas resetKey` both key on `model.key`, so an accent change now repaints. A player's hidden rooms are skipped before the node is created, so the accent of a hidden room cannot move a player key (T-38-39). The tests cover this. |

No critical issues. One new warning and two info items follow.

## Warnings

### WR-05: `drawableOf` runs `buildSceneModel` unguarded in the parent view's render, so malformed geometry takes down the whole encounter view

**File:** `src/components/domain/ship3d/surfaceChoice.ts:48-57` (called from `src/components/domain/encounter/EncounterView.tsx:208` and `src/components/gm/views/EncounterView.tsx:491`)
**Issue:** `buildSceneModel` can throw outside the fault gate. For example, `roomGeometry` in
`src/components/domain/ship3d/scene/buildSceneModel.ts:130-135` destructures `([x, y])` over `room.polygon` and
`room.holes` with no shape checks, so authored `polygon: [1, 2]` throws a `TypeError`. `drawableOf` now calls that
function inside a `useMemo` in the top-level player and GM `EncounterView`, with no `try/catch`. A throw there unmounts
the whole display, 2D fallback included. It runs only when `dev3d` is on. The same data would also have crashed
`Ship3DView`'s own `useMemo`, since `HologramCanvas`'s boundary wraps only its children. So this is not a new failure
mode. It is a missed chance to degrade to the 2D map, and it is the very function whose purpose is "never show a
broken pane". Fault gating is fail-closed in 38-16, but this probe is not.
**Fix:**
```ts
export function drawableOf(input, isGM, roomVisibility): boolean {
  if (!input) return false;
  try {
    const model = buildSceneModel(roomVisibility ? { ...input, roomVisibility } : input, { kind: isGM ? 'gm' : 'player' });
    return model.fault !== null || model.nodes.length > 0;
  } catch (error) {
    console.error('ship3d: the scene model threw, so the 2D map stays', error);
    return false; // 2D map, never a crashed view
  }
}
```
Add a `drawableOf` test with a malformed polygon that expects `false` and no throw. `Ship3DView` still has the same
exposure if it is reached through the glb path or by another caller. Wrapping its memo the same way, with a null model,
would close that too.

## Info

### IN-01: The model is built twice per render path, so the same warning or error is logged twice

**File:** `src/components/domain/ship3d/surfaceChoice.ts:52` and `src/components/domain/ship3d/Ship3DView.tsx:84-93`
**Issue:** `drawableOf` and `Ship3DView` each build the model for the same input. The `console.warn` for dropped doors
(`buildSceneModel.ts` door loop) and the new `failClosed` `console.error` therefore fire twice for one fault. The probe
also gets no `roomVisibility` override memoization benefit from `Ship3DView`. This is cosmetic noise, and the design
comment already admits the duplicate build. A follow-up could pass the built model into `Ship3DView` instead.
**Fix:** Optional. Build once in the parent and hand `model` to `Ship3DView`, or accept the duplicate logging.

### IN-02: `_has_non_finite` and `_wired` stop at depth 8, so a non-finite float nested deeper would still ship bare

**File:** `core/deck_rotation.py:122-148`
**Issue:** The depth cap exists to defeat self-referencing lists and is sound for that. Any real authored rotation is a
scalar (or at most a short list), so this is unreachable in practice. However, the docstring says "nothing in it is
non-finite", which is not true beyond depth 8. A list nested more than 8 deep that holds `nan` passes through
unchanged and `json.dumps` emits a bare `NaN`.
**Fix:** Note the cap in the `wire_rotation` docstring, or, if a hard guarantee is wanted, serialise the payload with
`allow_nan=False` at the SSE boundary so the failure is loud rather than silent.

---

_Reviewed: 2026-12-03_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
