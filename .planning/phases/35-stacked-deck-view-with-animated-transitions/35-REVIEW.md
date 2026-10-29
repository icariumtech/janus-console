---
phase: 35-stacked-deck-view-with-animated-transitions
reviewed: 2026-10-29T00:00:00Z
depth: quick
files_reviewed: 29
files_reviewed_list:
  - core/encounter_utils.py
  - core/payload_builder.py
  - core/tests/test_deckplan_data.py
  - core/tests/test_deckplan_passthrough.py
  - core/tests/test_payload_builder.py
  - core/views/encounter.py
  - data/campaign/ship/deckplan.yaml
  - data/ships/demeter/deckplan.yaml
  - docs/schemas/schema-encounters.md
  - src/components/domain/encounter/EncounterMapDisplay.tsx
  - src/components/domain/encounter/EncounterMapRenderer.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx
  - src/components/domain/encounter/__tests__/viewTransition.test.ts
  - src/components/domain/encounter/geometry/__tests__/deckStack.test.ts
  - src/components/domain/encounter/geometry/deckStack.ts
  - src/components/domain/encounter/renderer/GhostDeckLayer.tsx
  - src/components/domain/encounter/useDeckStackMotion.ts
  - src/components/domain/encounter/useDisplayedDeckContent.ts
  - src/components/domain/encounter/useOrientationTransition.ts
  - src/components/domain/encounter/viewTransition.ts
  - src/components/gm/MapPreview.tsx
  - src/components/gm/views/EncounterView.tsx
  - src/components/gm/views/__tests__/gmDeckStack.test.ts
  - src/components/gm/views/gmDeckStack.ts
  - src/services/encounterApi.ts
  - src/types/encounterMap.ts
findings:
  critical: 0
  warning: 5
  info: 4
  total: 9
status: issues_found
---

# Phase 35: Code Review Report

**Reviewed:** 2026-10-29
**Depth:** quick (with targeted standard-depth tracing of the fog path and the GSAP lifecycle)
**Files Reviewed:** 29
**Status:** issues_found

## Summary

The ghost-deck SSE channel itself is sound. `build_adjacent_decks` builds new dicts key by key, drops rooms where `visibility.get(id) is False`, drops ids that collide across the whole deck list, and fails closed to `[]` on malformed input. `wire_colliding_room_ids` names no hidden id. The GSAP lifecycle (kill on interrupt, settle on cut, kill on unmount, GSAP as sole writer of the wrapper `y`/`opacity`) holds up. React keys are unique, and the ref-callback registry is stable.

Verification run: `tsc --noEmit` is clean. The 22 vitest files under `domain/encounter` and `gm/views` pass (524 tests). The 48 Django tests for deckplan data, passthrough and payload builder pass. Ruff and ESLint could not be run (no ruff in the venv, no ESLint config in the repo).

The weak points are around the channel rather than in it:
- The no-leak guarantee is bypassable through an unauthenticated endpoint that this phase edited.
- The fog predicate fails open on non-boolean values.
- The "allowlist at every nesting depth" claim is not true for `polygon` and `holes`.
- One GM-path crash and one iso race.

## Warnings

### WR-01: `api_encounter_all_decks` (and `api_encounter_map_data`) serve unfiltered hidden-room geometry with no authentication

**File:** `core/views/encounter.py:467-512` (also `:397-462`)
**Issue:** Neither view has `@login_required`, although every other GM-facing encounter endpoint in the file does. `all-decks` returns every deck's full `rooms` (ids, names, descriptions, shapes), plus `room_visibility`. `api_encounter_map_data` returns any deck's full data for `?deck_id=`. Phase 35 extended `all-decks` with `rotation`, `unit_size` and `hull` (lines 504-506) and left it open. The server-side fog filter in `build_adjacent_decks` is therefore bypassable by any unauthenticated client with one GET, and it is the only thing the phase's "no hidden geometry reaches players" invariant relies on. The auth gap was there before this phase. The phase still touched this function and claims the guarantee.
**Fix:** Decorate `api_encounter_all_decks` with `@login_required`. Decide separately whether `api_encounter_map_data` must stay public. If players need it, run it through the same fog filter (`ghost_room` style) instead of returning raw decks.
```python
@login_required
def api_encounter_all_decks(request, location_slug):
```

### WR-02: The fog predicate fails open for any non-`False` falsy visibility value

**File:** `core/encounter_utils.py:93`, fed by `core/encounter_state.py:46` and `core/views/encounter.py:76-77`
**Issue:** `is_room_hidden` is `visibility.get(room_id) is False`, which mirrors the client's `!== false`. `api_encounter_room_visibility` POST stores the request body's `room_visibility` verbatim via `set_room_visibility`, with no type check. A value of `0`, `null`, `"false"` or `"hidden"` (hand-edited state, an older client, a buggy tool) is not `is False`, so the room's geometry is sent to players on every ghost. `toggle_room` coerces with `bool()`, so only the bulk POST path is exposed.
**Fix:** Normalize at the write boundary. Either reject non-dict or non-bool payloads in `api_encounter_room_visibility`, or coerce with `{str(k): bool(v) for k, v in visibility.items()}` before `set_room_visibility`. A one-time `bool` coercion of existing state at read time in `PayloadBuilder.build` would close the already-stored case.

### WR-03: The "allowlist at every nesting depth" claim is false for `polygon` and `holes`

**File:** `core/encounter_utils.py:192-194` (docstring at `:13-15` and `:173-179`)
**Issue:** `ghost_room` copies `polygon` and `holes` with `copy.deepcopy(room[key])` and no element validation. The rect and circle branches filter key by key, but a polygon authored as a list of dicts, or points carrying extra members, is forwarded whole. The comment `applied at every nesting depth` and the D-08 "unknown authored key is never forwarded" guarantee do not hold there. `GHOST_HULL_KEYS` has the same shape for `polygon`, `polygons` and `holes`. Current repo data is numeric, so this is latent, but the whole point of the allowlist is to hold against authored content.
**Fix:** Validate points when copying, and drop any ring that has a bad point.
```python
def _points(ring):
    if not isinstance(ring, list):
        return None
    out = [[p[0], p[1]] for p in ring
           if isinstance(p, (list, tuple)) and len(p) >= 2
           and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in p[:2])]
    return out if len(out) == len(ring) else None
```
Apply the same to `holes` (a list of rings) and to the hull keys.

### WR-04: `dropCollidingRooms` throws on a non-array `rooms`, which would crash the map render

**File:** `src/components/domain/encounter/EncounterMapRenderer.tsx:217-221`, fed by `src/components/gm/views/gmDeckStack.ts:86-95`
**Issue:** `deck.rooms.filter(...)` runs unguarded. The GM path passes `d.rooms` through without sanitising when it is not an array. This happens when a deck authors `rooms:` as null, because the server's `d.get('rooms', [])` returns `None`. `GhostDeckLayer.sanitiseRooms` handles that case and reports it with `console.error`, but `dropCollidingRooms` runs first for exiting layers. When the colliding set is non-empty and such a deck leaves the window mid-slide, render throws and the whole GM tactical map goes blank. This contradicts the "malformed rooms are skipped, nothing else is affected" contract.
**Fix:**
```ts
function dropCollidingRooms(deck: GhostDeck, colliding?: ReadonlySet<string>): GhostDeck {
  if (!colliding || colliding.size === 0 || !Array.isArray(deck.rooms)) return deck;
  ...
}
```

### WR-05: A rotation change and a deck change in the same request leave the iso active wrapper keyed to one deck but drawing the other

**File:** `src/components/domain/encounter/EncounterMapRenderer.tsx:365-366`, `src/components/domain/encounter/useOrientationTransition.ts:120-133`
**Issue:** `layerDeckId` takes the REQUESTED deck id in iso, on the assumption that the displayed deck never lags there. That only holds for the deck-only `stack` path. When projection stays iso but the rotation offset and the deck change together (two quick GM actions coalesced into one SSE payload, or a deck switch during a rotation fade), `planTransition` returns `fade`. The deck is then applied only at the `snap` step, so `useDisplayedDeckContent` returns the OLD deck's `mapData` while the active wrapper is already keyed to the NEW deck id. `layerDecks` then stores the old deck's rooms under the new deck's key. The old deck is also drawn a second time as a ghost, from the new payload's `adjacent_decks`. `useDeckStackMotion` starts a 0.7 s slide in that state, and `renderedRef` records the wrong data for the next exit. The `snap` step then changes the rotation offset and forces a settle, so the slide is cut mid-flight. It is a visible one-off glitch rather than corruption, and I have not reproduced it. No test covers a combined rotation and deck change.
**Fix:** Key the active layer by `displayed.deckId` whenever `useDisplayedDeckContent` is lagging. For example, use `layerDeckId = displayed.projection === 'iso' && requestedDeckId === displayed.deckId ? requestedDeckId : displayed.deckId`. Alternatively make the `fade` branch of `useOrientationTransition` apply the deck immediately when the next projection is iso. Add a test for rotate plus deck in one render.

## Info

### IN-01: Level default mismatch between ghost selection and the emitted level

**File:** `core/encounter_utils.py:152` vs `:228`; `core/payload_builder.py:58-59`, `:162`
**Issue:** `select_adjacent_decks` sorts with `d.get('level', 0)`, but the entry and manifest report `d.get('level', 1)`. A deck with no `level` is ordered as 0 on the server and drawn as 1 on the client, so the client can rank ghosts differently from how the server picked the window. The schema marks `level` as required, so this is hygiene only.
**Fix:** Use one default (and a shared constant) in both places, or skip decks without an integer `level` in `_valid_decks`.

### IN-02: New player payload fields are undocumented

**File:** `core/payload_builder.py:177-188`, `docs/schemas/schema-encounters.md`, `codemaps/backend.md`
**Issue:** `location_data.map.adjacent_decks` and `location_data.map.colliding_room_ids` are new wire contracts. `docs/schemas/schema-encounters.md` gained the P4/P5 authoring pitfalls but not the payload shape. The codemap was not updated either. The shapes and their server-side fog rules only live in code comments and TypeScript types.
**Fix:** Add a short "player payload ghost decks" subsection with the allowlisted keys, the fog and collision rules, and the `radius=2` window.

### IN-03: Impure render in `useDeckStackMotion`; a deck id of `'active'` collides with the fallback key

**File:** `src/components/domain/encounter/useDeckStackMotion.ts:101-115`, `src/components/domain/encounter/EncounterMapRenderer.tsx:210`, `:366`, `:396-406`
**Issue:** The render body reads refs (`prevSnapshotRef`, `renderedRef`), calls `prefersReducedMotion()` (reads `matchMedia`), and assigns `latest.current` during render. These are safe today because the refs are written only in layout effects, but they are fragile under concurrent rendering. Separately, `ACTIVE_LAYER_KEY = 'active'` would produce a duplicate React key if a deck were ever authored with id `active`. `layerRefCallbacks` is never pruned (bounded by the deck count, so harmless).
**Fix:** Document the invariant next to the render-phase reads, or move `latest.current` assignment into a layout effect. Use a key that cannot be an authored id, for example `'\u0000active'`.

### IN-04: Ghost data for the GM is a one-shot snapshot of the all-decks listing

**File:** `src/components/gm/views/EncounterView.tsx:137-143`, `src/components/gm/views/useLocationMapBundle.ts` (deck switch refetches the deck map only)
**Issue:** `buildGmDeckStack` reads `bundle.allDecks`, which is loaded once per location. Edits to a deckplan on disk (for example from the editor, or the live-data rename that D-19 asks for) are not reflected in the GM ghost decks until the location is reselected. This is not wrong for normal play, but the GM and player ghost data can diverge after an edit. The player path reloads the deckplan every broadcast.
**Fix:** Refetch `allDecks` on deck switch (cheap, same endpoint), or note the limitation in the bundle docs.

---

_Reviewed: 2026-10-29_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
