# Phase 35: Stacked Deck View with Animated Transitions - Pattern Map

**Mapped:** 2026-10-24
**Files analyzed:** 17 (new or modified)
**Analogs found:** 15 / 17 (2 new files have only a partial analog)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `core/payload_builder.py` (adjacent-deck payload, D-08 filter) | service | transform | `core/payload_builder.py` `_add_encounter_location` (lines 128-177) | exact (same method, extend it) |
| `core/views/encounter.py` (`api_encounter_all_decks` GM fields: rotation, unit_size, hull) | controller | request-response | `core/views/encounter.py` `api_encounter_all_decks` (lines 467-510) | exact |
| `core/tests/test_payload_builder.py` (adjacent-deck + fog tests) | test | request-response | same file, `FakeLoader` (lines 18+) | exact |
| `src/components/domain/encounter/geometry/deckStack.ts` (NEW: `stackLayers`, `ghostOpacity`, `STACK_RADIUS`) | utility | transform | `src/components/domain/encounter/geometry/viewOrientation.ts` (pure helpers, exported consts + functions) | role-match |
| `src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` (NEW) | test | transform | `src/components/domain/encounter/geometry/__tests__/viewOrientation.test.ts` | exact |
| `src/components/domain/encounter/renderer/GhostDeckLayer.tsx` (NEW: inert hull + floors + walls) | component | transform | `src/components/domain/encounter/renderer/RoomsLayer.tsx` (floor/wall drawing only) | role-match (partial; no handlers) |
| `src/components/domain/encounter/EncounterMapRenderer.tsx` (ghost `<g>` per deck, stack transition wiring, fade wrapper) | component | event-driven | same file (svg render at 643-700, `RoomsLayer` mount at 765, `isRoomVisible` at 444) | exact |
| `src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` (NEW) | test | request-response | `src/components/domain/encounter/__tests__/EncounterMapRenderer.viewControls.test.tsx` | exact |
| `src/components/domain/encounter/viewTransition.ts` (add `planDeckSwitch`) | utility | transform | same file `classifyChange` / `planTransition` (lines 33-41, plan steps) | exact |
| `src/components/domain/encounter/__tests__/viewTransition.test.ts` (new cases) | test | transform | same file (existing cases) | exact |
| `src/components/domain/encounter/useOrientationTransition.ts` (deck id in snapshot, stack timeline owner) | hook | event-driven | same file (lines 54-100) | exact |
| `src/components/domain/encounter/EncounterMapDisplay.tsx` (player: pass `adjacent_decks` into renderer) | component | request-response | same file (`multiDeckData.current_deck`, line 117; renderer mounts 148-200) | exact |
| `src/components/gm/views/useLocationMapBundle.ts` (bundle carries new deck fields) | hook | request-response | same file (`allDecks` load, lines 109-121) | exact |
| `src/components/gm/views/EncounterView.tsx` (GM broadcast passes ghost data) | component | event-driven | same file (existing `allDecks` consumption) | role-match |
| `src/services/encounterApi.ts` (type for new all-decks fields, if typed here) | service | request-response | same file (lines 20-35) | exact |
| `data/ships/demeter/deckplan.yaml` (rename colliding room ids, D-19) | config | batch | same file (ids at lines 262, 298, 345, 361, 371, 762, 800, 1007, 1019, 1027 plus refs at 384-392, 1145-1188) | exact |
| `data/campaign/ship/deckplan.yaml` (swap `main_deck` / `lower_deck` levels, D-20) | config | batch | same file (`level:` lines 35 and 168) | exact |
| `docs/schemas/schema-encounters.md` | docs | n/a | not expected to change (D-14); only touch under CLAUDE.md Schema Sync if a field is added to `data/` shape | n/a |

## Pattern Assignments

### `core/payload_builder.py` (service, transform)

**Analog:** `core/payload_builder.py` (same file, `_add_encounter_location` and `_load_ship_deck`)

**Imports / loader contract** (lines 21-27 and 42-66): the builder reads only through `self._loader`, never the file system directly.
```python
def _load_ship_deck(self) -> dict | None:
    ...
    deckplan = self._loader.load_deckplan(location_dir)   # lines ~42-66
    decks = deckplan['decks']
```

**Core pattern: deck selection by level, then the `location_data.map` block** (lines 151-177). Decks are already sorted by `level` ascending by `DataLoader.load_deckplan` (see `core/data_loader.py:692-700` docstring). New code adds `adjacent_decks` next to `current_deck`:
```python
current_deck = next((d for d in decks if d.get('id') == current_deck_id), None)
if current_deck:
    response['location_data']['map'] = {
        'is_multi_deck': True,
        'manifest': manifest,
        'current_deck': normalize_deck_poi(current_deck),
        'current_deck_id': current_deck_id,
        # NEW (D-01, D-08): 'adjacent_decks': select_adjacent_decks(...) output
    }
```

**Fog rule to copy (D-18, P1):** the active-deck visibility lives in `state['encounter_room_visibility']` (flat `room_id -> bool`, default `{}`). The ghost predicate must be `visibility.get(room_id) is False` (hidden only when explicitly false), matching the client rule `roomVisibility[roomId] !== false` at `EncounterMapRenderer.tsx:446`.

**Allowlist, not denylist (D-08):** build each ghost room from only the fields the floor/wall/hull renderer reads (`id`, shape/rect or polygon fields, `holes`). Do not copy `doors`, `poi`, `vents`, `details`, `tokens`, `labels`. Use the existing `normalize_deck_poi` only as a reference for field names; do not pass the full room through.

**Selection (D-01):** index-based window over decks sorted by `level`, radius 2 on each side. Only existing decks.

**Error handling:** on any missing or malformed adjacent data, return no `adjacent_decks` key (active deck renders alone, UI-SPEC error row). Do not raise.

**Per-deck shared fields to include on ghosts:** `id`, `name`, `level`, `rotation`, `unit_size`, deck `hull`, filtered `rooms`. Also expose the shared manifest hull by reference only (the renderer merges it; do not copy it per ghost, research P13).

**Scope note (D-17):** the existing `current_deck` (line 174), `ship_deck_all_decks` (lines 73-76), and the public `/api/encounter-map/<slug>/` and `/all-decks/` endpoints continue to send hidden geometry. Do not change them in this phase; record the exposure in the SUMMARY and backlog.

---

### `core/views/encounter.py` (controller, request-response) - GM all-decks fields

**Analog:** `core/views/encounter.py` `api_encounter_all_decks` (lines 467-510)

**Current response shape (verbatim, lines 502-510):**
```python
return JsonResponse({
    'is_multi_deck': True,
    'manifest': manifest,
    'decks': [{'id': d['id'], 'name': d.get('name', d['id']),
                'level': d.get('level', 1), 'rooms': d.get('rooms', [])}
               for d in sorted(decks, key=lambda d: d.get('level', 0))],
    'room_visibility': active_view.get('encounter_room_visibility') or {},
    'current_deck_id': active_view.get('encounter_deck_id', ''),
})
```

**Change:** add `'rotation': d.get('rotation', 0)`, `'unit_size': d.get('unit_size', 40)` and `'hull': d.get('hull')` to each entry. Keep the same comprehension style. This endpoint is GM-only in use but is publicly reachable (P3); the new fields are not leak-sensitive.

**Error handling pattern to keep** (lines 486-487): `JsonResponse({'error': ...}, status=404)` for missing location or deckplan.

---

### `core/tests/test_payload_builder.py` (test, request-response)

**Analog:** same file, `FakeLoader` (lines 18-40) and the existing `TestCase` classes.

**Fake loader pattern (verbatim, lines 18-40):**
```python
class FakeLoader:
    def __init__(self, data_dir: Path, npcs=None, deckplans=None, locations=None, location_paths=None):
        self.data_dir = data_dir
        self._npcs = npcs or []
        self._deckplans = deckplans or {}  # keyed by str(directory)
        self._locations = locations or {}  # keyed by slug
        self._location_paths = location_paths or {}  # keyed by slug

    def load_deckplan(self, directory: Path):
        return self._deckplans.get(str(directory))

    def find_location_by_slug(self, slug):
        return self._locations.get(slug)
```

**Add a new `TestCase` class** that builds a 3-deck `deckplans` fixture (levels 1, 2, 3, with a colliding id across two decks and a missing visibility key). Cover D-06 (`visibility[id] is False` excluded, missing key kept), P2 (colliding id hidden on one deck does not hide on another), D-08 (no `doors`/`poi`/`details`/`vents` keys on ghost rooms). Use `PayloadBuilder(FakeLoader(...))` the same way the existing tests do.

---

### `src/components/domain/encounter/geometry/deckStack.ts` (utility, transform) - NEW

**Analog:** `src/components/domain/encounter/geometry/viewOrientation.ts` (pure, exported constants and functions, no React, no GSAP).

**Pattern to copy:** exported `const` for tunables and small pure functions with a file-top doc comment that names the decision IDs. Existing exports to reuse for projection: `buildProjection(projection, rotationOffset, unitSize, authoredRotation)` at `viewOrientation.ts:83`, `screenRotationFor` at `:100`, `ViewProjection`/`RotationOffset` types at `:23-24`.

**Contract to implement:**
```ts
export const STACK_RADIUS = 2;            // D-01
export const STACK_STEP_UNITS = 3;       // x active unitSize (UI-SPEC Discretion 3); one constant
export function stackLayers(decks: { id: string; level: number }[], activeId: string): { deckId: string; slot: number }[];
export function ghostOpacity(distance: number): number; // 1 active; 0.5 at 1; 0.25 at 2 (UI-SPEC Discretion 1)
```
Sort by `level` ascending, index-based window (gaps in level numbers still give neighbours). Slot sign: higher `level` = higher on screen (D-20); keep the sign in one place.

---

### `src/components/domain/encounter/renderer/GhostDeckLayer.tsx` (component, transform) - NEW

**Analog (partial):** `src/components/domain/encounter/renderer/RoomsLayer.tsx`. Copy the floor and wall drawing only.

**Floor and wall pattern to copy** (`RoomsLayer.tsx` lines ~259-310): floors use `roomChamferedPolygon` and walls use `roomWallEdges` from `geometry/roomGeometry.ts` (`:209`, `:167`). Walls use `fill="none"`, `stroke={COLORS.hullFill}`, `strokeWidth={WALL_THICKNESS}`, `strokeLinejoin="miter"` (`RoomsLayer.tsx:185` pattern).

**Do NOT copy:** the hit shapes (`pointerEvents="all"` at `RoomsLayer.tsx:146, 216, 226, 349, 361`), the `onPointerDown` / `onRoomContextMenu` handlers, `key={room.id}` on hit shapes, labels, `DetailShape`, or any `id` attribute (P4, P5, UI-SPEC D-15).

**Required wrapper:** `<g data-ghost-deck={deckId} pointerEvents="none" aria-hidden="true">`. Opacity and transform are set by GSAP on this `<g>` ref, never via React props (P6). Hull: `hullPathD` from `hull/hullNormalizer.ts:125`, with `mergeHulls(manifestHull, ghost.hull)` at `:98`. Wrap in `React.memo` (P7).

---

### `src/components/domain/encounter/EncounterMapRenderer.tsx` (component, event-driven)

**Analog:** same file.

**Visibility predicate (verbatim, lines 444-447):**
```tsx
const isRoomVisible = useCallback((roomId: string): boolean => {
  if (!roomVisibility) return true;
  return roomVisibility[roomId] !== false;
}, [roomVisibility]);
```
Ghosts must reuse this rule (GM: dim as active; player: filter already done server-side).

**Hull merge pattern (lines 231-237):** `effectiveHull = useMemo(() => mergeHulls(hullProp, mapData.hull), ...)`. Keep the manifest hull by reference (P13).

**Unit size and default (line 270):** `const unitSize = mapData.unit_size ?? 40;`. Ghost projection uses `ghost.unit_size ?? 40` and `ghost.rotation ?? 0` (UI-SPEC layout).

**Projection and view memo (lines 301-305):**
```tsx
const projection = useMemo(
  () => buildProjection(displayed.projection, displayed.rotationOffset, unitSize, authoredRotation),
  [...],
);
const view = useMemo(() => makeMapView(projection), [projection]);
```
Ghost views: memoize per ghost by `(deckId, displayed.projection, displayed.rotationOffset)`.

**Bounding box and framing (lines 339-341, 361-373):** `view.bbox(mapData.rooms, effectiveHull, viewPadding)` must stay active-deck only (D-05). Do not include ghost rooms in `bb`. Keep `contentOrigin`/`GRID_MARGIN_MULTIPLIER` (line 198) unchanged.

**Fade wrapper and svg (lines 643-660):**
```tsx
<div ref={fadeRef} className="encounter-map-renderer__fade">
  <svg
    ref={svgRef}
    viewBox={`${gridViewBoxX} ${gridViewBoxY} ${gridViewBoxW} ${gridViewBoxH}`}
    className="encounter-map-renderer__svg"
    preserveAspectRatio="xMidYMid meet"
    style={ containerSize.width > 0 && containerSize.height > 0 ? { position: 'absolute', ... } : ... }
```
Ghost `<g>` elements go inside this `<svg>`, before the active `RoomsLayer` (paint order: descending `|slot|`, active last; UI-SPEC Discretion 7). Mount ghosts only when `displayed.projection === 'iso'`.

**Active layer mount (line 765):** `<RoomsLayer rooms=... isRoomVisible={isRoomVisible} ... />`. Leave unchanged.

**Pan/zoom:** `usePanZoom` receives the svg origin (lines 264-267). Do not change it.

---

### `src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` (test) - NEW

**Analog:** `src/components/domain/encounter/__tests__/EncounterMapRenderer.viewControls.test.tsx`

**Setup pattern (lines 1-25):** `beforeAll` sets `IS_REACT_ACT_ENVIRONMENT = true` and stubs `ResizeObserver` (class with `observe`/`unobserve`/`disconnect`). Uses `createRoot` from `react-dom/client`, `act` from `react`, and a `MAP: GridEncounterMapData` fixture typed from `../../../../types/encounterMap`. `mounted` array cleaned in `afterEach`. Copy this harness. Assertions for D-03 and D-15: `[data-ghost-deck] [pointer-events="all"]` and `[data-ghost-deck] [onpointerdown]` are absent; no `.encounter-map__door`, POI, or token elements under ghosts.

---

### `src/components/domain/encounter/viewTransition.ts` (utility, transform)

**Analog:** same file.

**Classification pattern to extend (lines 33-41, verbatim):**
```ts
export function classifyChange(prev: ViewSnapshot, next: ViewSnapshot, reducedMotion = false): ViewChange {
  if (prev.projection === next.projection && prev.rotationOffset === next.rotationOffset) {
    return 'none';
  }
  if (prev.projection !== next.projection || prev.locationKey !== next.locationKey) {
    return 'cut';
  }
  return reducedMotion ? 'cut' : 'fade';
}
```
**Constants to reuse (lines 22-25):** `FADE_OUT_SECONDS = 0.2`, `FADE_IN_SECONDS = 0.2`, `FADE_OUT_EASE = 'power1.in'`, `FADE_IN_EASE = 'power1.out'`.

**Step type to extend (lines 43-51):** `TransitionStep` union (`fadeOut` / `snap` / `fadeIn`) and `TransitionPlan { change, steps }`. Add `planDeckSwitch(prev, next, displayed, reducedMotion)` returning `none | cut | stack (iso, 0.7s, power2.inOut) | fade (top-down, reuse the constants)`. Add `deckId` to `ViewSnapshot` (`interface ViewSnapshot extends ViewOrientation { locationKey?: string }`, line 16), and keep it optional so existing callers still type-check.

---

### `src/components/domain/encounter/__tests__/viewTransition.test.ts` (test)

**Analog:** same file. Add cases for `planDeckSwitch` (D-09, D-12, D-13 reduced-motion cut, same deck = none, projection change = cut). Follow the existing `describe`/`it` layout in that file.

---

### `src/components/domain/encounter/useOrientationTransition.ts` (hook, event-driven)

**Analog:** same file (lines 34-100).

**Key pattern to extend:** deps are primitives only (line 100): `}, [requested.projection, requested.rotationOffset, requested.locationKey]);`. Add `requested.deckId` to this list so a deck switch runs the transition path. Keep the "keyed ONLY on primitives" comment (lines 52-53) accurate.

**Timeline ownership (lines 64-97):** kill the previous timeline (`timelineRef.current?.kill()`, line 64), `cut` branch uses `gsap.set(target, { clearProps: 'opacity' })` (line 70), `snap` reads `latestRef.current` at snap time (lines 83-86), fade step `tl.to(target, { opacity, duration, ease, onComplete: clearProps })` (lines 88-95).

**Stack branch (new):** tween `y` and `opacity` on each layer `<g>` ref from displayed slot to new slot over 0.7s. Do not call `clearProps: 'transform'` (P6). Finalize with `gsap.set` per layer on completion (D-13). Keep `fadeRef` as the sole owner of wrapper opacity (P9).

**Cleanup (lines 102-106):** the unmount effect kills the timeline. Keep it.

---

### `src/components/domain/encounter/EncounterMapDisplay.tsx` (component, request-response)

**Analog:** same file.

**Current player routing (line 117):** `const deckData = multiDeckData.current_deck;`. The `multiDeckData` type (lines 42-43) has `current_deck` and `current_deck_id`; add `adjacent_decks?: GhostDeck[]` in the same type block. Renderer mounts at lines 148, 158, 172, 200: pass the ghost list to each mount that mirrors the broadcast view. StatusSection thumbnail (`ship_deck_*` path) stays single-deck (UI-SPEC Mount ownership).

---

### `src/components/gm/views/useLocationMapBundle.ts` (hook, request-response)

**Analog:** same file.

**Bundle commit (lines 109-121):**
```ts
const [allDecksData, mapResponse] = await Promise.all([
  encounterApi.getMapData(locationSlug),   // line 111
  ...
]);
const next = {
  ...
  manifest: allDecksData.manifest || null,
  allDecks: allDecksData.decks || [],
  roomVisibility: allDecksData.room_visibility || {},
};
setBundle(next);
```
`allDecks` already carries ghost decks. The new `rotation`, `unit_size`, `hull` fields are read from `allDecks` entries. Typing: `DeckWithRooms` (line 22). Extend that type; no new fetch. Effect deps (line 137): `[locationSlug, enabled, currentDeckId]`. The slide starts when the new active geometry commits (research P12), at the `setBundle` commit point.

---

### `src/components/gm/views/EncounterView.tsx` (component, event-driven)

**Analog:** same file. Pass `bundle.allDecks` into `EncounterMapRenderer` in broadcast mode, with the active `currentDeckId`. No new fetch.

---

### `data/ships/demeter/deckplan.yaml` (config, batch) - D-19 rename

**Analog:** same file (room ids are `- id:` entries under `rooms:` and referenced by string in `doors`, `details`, `pois`, `vents`).

**Colliding ids (verified by grep this session):**
- `vac_suits`: deck_b line 262 (and `vac_suits_2` line 271); deck_a line 762
- `reactor`: deck_b line 298; deck_a line 800 (`reactor_2` at 813 on deck_a; also referenced at 390 and 1176 as `reactor`)
- `corridor_2`: deck_b line 345; deck_a line 1007 (door refs at 384-389 and 1145-1187)
- `corridor_3`: deck_b line 361; deck_a line 1019
- `corridor_4`: deck_b line 371; deck_a line 1027

**Rule (D-19):** rename every colliding id on one deck (pick deck_a, or both, consistently), then update every reference in the file (door `rooms: [...]`, details, POI, vent entries). Keep `encounter_room_visibility` keys unchanged. Saved reveal state for renamed rooms resets. Flag `/opt/stacks/janus/data` on icarium in the plan and SUMMARY (out of repo). Add the regression check from the Validation Architecture (unique ids per location across decks) as a Python or vitest test that scans every repo deckplan.

---

### `data/campaign/ship/deckplan.yaml` (config, batch) - D-20 level swap

**Analog:** same file. `main_deck` has `level: 1` and `default: true` (lines 35-36). `lower_deck` has `level: 2` (line 168). Swap to `main_deck: level: 2`, `lower_deck: level: 1`. Keep `default: true` on `main_deck`. Confirm `total_decks` (not changed by a swap) stays 2.

---

## Shared Patterns

### Visibility (fog) predicate
**Source:** `src/components/domain/encounter/EncounterMapRenderer.tsx:444-447` and `core/active_view_store.py:30` (default `{}`)
**Apply to:** `core/payload_builder.py` adjacent-deck filter, `GhostDeckLayer` (through `isRoomVisible`), test fixtures
```
client:  roomVisibility[id] !== false
server:  visibility.get(id) is False  -> excluded
```

### Pure geometry helpers, no GSAP or React
**Source:** `src/components/domain/encounter/geometry/viewOrientation.ts`, `gridProjection.ts`, `roomGeometry.ts`, `hull/hullNormalizer.ts`
**Apply to:** `deckStack.ts`, `planDeckSwitch` in `viewTransition.ts`
Reuse `buildProjection`, `roomChamferedPolygon`, `roomWallEdges`, `hullPathD`, `mergeHulls`. Do not write new trig or hull merge (research "Don't Hand-Roll").

### GSAP owns DOM opacity and transform on the layer refs
**Source:** `src/components/domain/encounter/useOrientationTransition.ts` lines 64-100
**Apply to:** stack timeline in `useOrientationTransition.ts` (or a sibling hook sharing the same timeline owner)
Kill the previous timeline first; set final values with `gsap.set`; never pass `opacity` or `transform` as React props on animated `<g>` elements.

### Inert SVG layers
**Source:** `src/components/domain/encounter/renderer/RoomsLayer.tsx` (what NOT to copy: lines 137-149, 216-229, 349-363)
**Apply to:** `GhostDeckLayer.tsx`
`pointerEvents="none"` on the wrapper plus no explicit `"all"`, no handlers, `aria-hidden="true"`, no DOM `id` attributes.

### Payload allowlist (server)
**Source:** `core/payload_builder.py` `normalize_deck_poi` (applied at lines 68, 174, 73-76) shows the existing shape; the adjacent-deck builder must build a new dict with an explicit field list instead.
**Apply to:** `_add_encounter_location` (adjacent decks) only. The existing full-deck exposure is out of scope (D-17).

### Error handling: missing data degrades to active-only
**Source:** `core/views/encounter.py` lines 486-487 and 508-510 (`JsonResponse({'error': ...}, status=404)`); client renders without ghosts when data is absent (UI-SPEC error row).
**Apply to:** adjacent-deck builder and `GhostDeckLayer` inputs. Console log only; no toast.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` | test | request-response | Partial analog only (viewControls test harness). The ghost-specific DOM assertions have no precedent; follow RESEARCH Validation Architecture rows D-03, D-05, D-07, D-15. |
| Stack slide timeline (per-layer `y` + `opacity` on multiple refs) | hook | event-driven | No existing multi-element `y` tween. Use RESEARCH Pattern 4 and 5 and UI-SPEC "Deck-switch motion". Verify on iOS Safari in UAT (RESEARCH A1). |

## Metadata

**Analog search scope:** `src/components/domain/encounter/` (renderer, geometry, hull, `__tests__`), `src/components/gm/views/`, `core/payload_builder.py`, `core/views/encounter.py`, `core/tests/test_payload_builder.py`, `data/ships/demeter/deckplan.yaml`, `data/campaign/ship/deckplan.yaml`
**Files scanned:** 14 source files plus the 3 phase planning documents
**Tracked-source gate:** every path above was confirmed with `git ls-files` (tracked source, not a gitignored mirror).
**Pattern extraction date:** 2026-10-24

## Notes for the Planner

- Open decisions from CONTEXT are already locked (D-17 scope, D-19 rename, D-20 swap). Use them as written.
- Working-tree files not owned by this phase: `data/ships/somnus/deckplan.yaml` (modified), `data/test_stub.md` (untracked), `.planning/config.json` (modified). Do not commit them with Phase 35.
- Real collision and visibility facts were checked by grep against the repo this session; recheck line numbers at plan time because Phase 34-35 files change.
