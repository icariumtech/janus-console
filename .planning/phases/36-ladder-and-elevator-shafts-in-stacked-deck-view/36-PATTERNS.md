# Phase 36: Ladder and Elevator Shafts in Stacked Deck View - Pattern Map

**Mapped:** 2026-11-21
**Files analyzed:** 22 (new and modified, console repo) plus 3 janus-skills files
**Analogs found:** 19 / 22 (3 new files have no direct analog; see No Analog Found)

Tracked-source gate: every analog path below was checked with `git ls-files` and is tracked. No gitignored mirror paths are named.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `core/encounter_shafts.py` (new) | utility | transform | `core/encounter_utils.py` (`ghost_room`, `ghost_hull`, `build_adjacent_decks`) | role-match |
| `core/encounter_utils.py` (mod) | utility | transform | itself (`normalize_deck_poi`, `build_adjacent_decks`) | exact |
| `core/payload_builder.py` (mod) | service | request-response | itself (`_add_encounter_location`, ghost wiring) | exact |
| `core/views/encounter.py` (mod) | controller | request-response | itself (`api_encounter_all_decks`, lines ~495-511) | exact |
| `core/data_loader.py` (mod) | service | file-I/O | itself (`load_deckplan`, lines 692-720) and `DataLoader` warning sites (lines 197-206) | exact |
| `core/tests/test_encounter_shafts.py` (new) | test | batch | `core/tests/test_deckplan_data.py` + `core/tests/test_payload_builder.py` | role-match |
| `core/tests/fixtures/shaft_vectors.json` (new) | config | batch | none (no golden-vector fixtures exist) | no analog |
| `core/tests/test_deckplan_data.py` (mod) | test | batch | itself (`DeckplanDataIntegrityTests`) | exact |
| `core/tests/test_payload_builder.py` (mod) | test | request-response | itself (`GHOST_DECK_KEYS`, `test_ghost_payload_is_an_allowlist`) | exact |
| `core/tests/test_deckplan_passthrough.py` (mod) | test | request-response | itself | exact |
| `mcp_server.py` (mod, docstring) | config | request-response | `add_poi` docstring (line ~213) | exact |
| `docs/schemas/schema-encounters.md` (mod) | config | n/a | itself (POI Fields table, lines 201-212; pitfalls P4/P5 at 218-231) | exact |
| `src/types/encounterMap.ts` (mod) | model | transform | itself (`PoiData` 115-124, `GhostRoom`/`GhostDeck` ~225-245) | exact |
| `src/services/encounterApi.ts` (mod) | model | request-response | itself (`DeckWithRooms`, lines 23-32) | exact |
| `src/components/gm/views/gmDeckStack.ts` (mod) | service | transform | itself (`buildGmDeckStack` ghost copy, lines 87-102) | exact |
| `src/components/domain/encounter/geometry/shaftRules.ts` (new) | utility | transform | `src/components/domain/encounter/geometry/deckStack.ts` | role-match |
| `src/components/domain/encounter/geometry/shaftGeometry.ts` (new) | utility | transform | `geometry/deckStack.ts` + `renderer/GhostDeckLayer.tsx` (projection) | role-match |
| `src/components/domain/encounter/renderer/ShaftLayer.tsx` (new) | component | event-driven (timeline-driven imperative SVG) | `renderer/GhostDeckLayer.tsx` | role-match |
| `src/components/domain/encounter/useDeckStackMotion.ts` (mod) | hook | event-driven | itself (slide branch ~175-196, settle ~139-149) | exact |
| `src/components/domain/encounter/EncounterMapRenderer.tsx` (mod) | component | request-response | itself (stack wrappers ~1148-1168) | exact |
| `src/components/gm/views/deckplan/useDeckplanModel.ts` (mod) | hook | transform | itself (`RawPoiEntry` 21-31, `normalizeClientPoi` ~265-305) | exact |
| `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (mod) | component | request-response | itself (strip placement between `DeckSelector` and map, ~230-240) | exact |
| `data/campaign/ship/deckplan.yaml` (mod, UAT data) | config | file-I/O | itself (Morrigan, two decks) | exact |
| `../janus-skills/skills/janus-import-deckplan/SKILL.md` (mod) | config | file-I/O | itself (Step 8 append mode, `unit_size: 30` line ~123) | exact |
| `../janus-skills/skills/janus-add-ship/SKILL.md` (mod) | config | file-I/O | itself (stub, `unit_size: 30` line ~89) | exact |
| `../janus-skills/skills/janus-player-ship/SKILL.md` (mod) | config | file-I/O | itself (stub, `unit_size: 30` line ~118) | exact |

## Pattern Assignments

### `core/encounter_utils.py` (utility, transform) - modified

**Analog:** itself. Changes: carry `shaft` in `normalize_deck_poi`; add a ghost-stop builder next to `ghost_room` / `ghost_hull`.

**Imports / constants pattern** (lines ~20-24):
```python
GHOST_HULL_KEYS = ('polygon', 'polygons', 'holes')

# G-35-1: the COMPLETE list of keys a deck-hull entry may carry to a player. No
# room, door, POI, detail, vent, name or description is ever read from a deck.
DECK_HULL_ENTRY_KEYS = ('id', 'level', 'unit_size', 'rotation', 'hull')
```
Copy this style for a `GHOST_POI_KEYS = ('shaft', 'icon', 'position')` constant with the same comment shape (D-13 allowlist).

**Room-level POI normaliser to change** (`normalize_deck_poi`, starts ~line 27; the literal is at ~72-83):
```python
        for idx, entry in enumerate(room_poi):
            # Skip if this looks like a fully-specified top-level POI already merged
            if entry.get('room') and entry.get('id') in existing_ids:
                continue
            poi_id = entry.get('id') or f"{room['id']}_poi_{idx}"
            pos = entry.get('position') or {'x': cx, 'y': cy}
            top_poi.append({
                'id': poi_id,
                'type': entry.get('type', 'item'),
                'room': room['id'],
                'position': pos,
                'name': entry.get('label') or entry.get('name') or entry.get('icon', 'POI'),
                'icon': entry.get('icon', ''),
                'status': entry.get('status'),
                'description': entry.get('description'),
            })
```
**Gotcha (F1, R1):** the fixed literal drops `shaft`. Add it conditionally so existing POIs keep their exact shape:
```python
            poi = {...same keys...}
            if entry.get('shaft') is not None:
                poi['shaft'] = entry['shaft']
            top_poi.append(poi)
```
Top-level POIs survive untouched (`top_poi = list(deck.get('poi') or [])`, ~line 46), so they already carry `shaft`.

**Ghost-room allowlist pattern to copy** (`ghost_room`, ~line 180-200 region; `ghost_hull` directly above it):
```python
def ghost_hull(hull) -> dict | None:
    """Copy only the allowlisted hull keys that hold lists; None when nothing survives."""
    if not isinstance(hull, dict):
        return None
    result = {
        key: copy.deepcopy(hull[key])
        for key in GHOST_HULL_KEYS
        if isinstance(hull.get(key), list)
    }
    return result or None
```
Copy this key-by-key style for `ghost_shaft_pois`. Never `dict(poi)` or `{**poi}` (D-08 rule stated in the `ghost_room` docstring).

**Hidden-room predicate to reuse** (`is_room_hidden`, ~line 90-98): `visibility.get(id) is False`. Use it as-is; do not write a new rule.

**Ghost assembly to extend** (`build_adjacent_decks`, ~line 230-265). Current entry literal:
```python
            entry = {
                'id': deck['id'],
                'name': deck.get('name', deck['id']),
                'level': deck.get('level', 1),
                'rotation': deck.get('rotation', 0),
                'unit_size': deck.get('unit_size', 40),
                'rooms': rooms,
            }
            hull = ghost_hull(deck.get('hull'))
            if hull:
                entry['hull'] = hull
            ghosts.append(entry)
        return ghosts
    except (KeyError, TypeError, AttributeError, ValueError) as exc:
        logger.warning('adjacent decks omitted: %s', exc)
        return []
```
Add the POI list the same way `hull` is added (only when non-empty). **R16:** the outer `except` returns `[]` for the whole location, so wrap the shaft-stop extraction in its own `try` per deck so one malformed neighbour cannot drop the others.

**Proposed ghost-stop builder** (follows the `ghost_hull` / `ghost_room` shape):
```python
GHOST_POI_KEYS = ('shaft', 'icon', 'position')  # D-13: minimal allowlist, no room, no label

def ghost_shaft_pois(deck, visibility, collisions) -> list:
    stops = []
    for poi in normalize_deck_poi(deck).get('poi') or []:
        shaft = poi.get('shaft')
        if not isinstance(shaft, str) or not shaft or poi.get('position') is None:
            continue
        room = poi.get('room')
        if room is not None and (room in collisions or is_room_hidden(visibility, room)):
            continue
        stops.append({k: copy.deepcopy(poi[k]) for k in GHOST_POI_KEYS if k in poi})
    return stops
```
Icon-kind filtering (D-02) belongs in the shared `core/encounter_shafts.py` rule set (see that entry), not here.

---

### `core/encounter_shafts.py` (new, utility, transform)

**Analog:** `core/encounter_utils.py`. Same module style: docstring with decision IDs (D-xx), `logger = logging.getLogger(__name__)`, pure functions, allowlist constants with a `G-35-1`-style comment.

**Module style to copy:** the `build_adjacent_decks` docstring is the template for decision-referencing docstrings (D-01, D-06, D-18, D-22 cited inline).

**Shared logic it holds:** kind map (exact six icons, no prefix match, R14 Demeter `elevator` room id is not an icon), `validate_shafts` (codes `misaligned`, `icon-not-ladder-or-elevator`, `mixed-kinds`, `single-stop`, `duplicate-stop-on-deck`, `invalid-shaft-id`, `unresolved-position`), and the `ghost_shaft_pois` builder above. Room centre must reuse the `normalize_deck_poi` centre order (rects, then circle, then polygon). Do not add a third copy (R11).

---

### `core/payload_builder.py` (service, request-response) - modified

**Analog:** itself. The active deck already goes through `normalize_deck_poi` (line ~176), and the ghost builder is already wired through `build_adjacent_decks` imported at line 14.

**Import pattern** (lines 14-15):
```python
    build_adjacent_decks, build_deck_hulls, normalize_deck_poi, wire_colliding_room_ids,
```
Add the new ghost-shaft builder to this import list, or call it from inside `build_adjacent_decks` (preferred, so the ghost entry carries `poi` in one place).

**Active deck POI send** (`_add_encounter_location`, ~line 176):
```python
                'current_deck': normalize_deck_poi(current_deck),
```
**Change this narrowly** for D-13 (plan revision 2026-11-21): wrap the flattened deck in the new `withhold_hidden_shaft_pois(deck, visibility)` from `core/encounter_shafts.py`, which drops only shaft-bearing POIs in hidden rooms (from `poi` and from the room-level `poi` list), copy-on-write, and leaves every other POI alone. Hidden-room POIs that carry no `shaft` still reach players here; that is the Phase 35 D-17 backlog item and stays deferred. Move the `visibility = state.get('encounter_room_visibility') or {}` line above the `map_dict` literal so both calls share it.

**Ship-deck fields** (`build()`, the merge of `self._get_ship_deck()` into the response, round 2, plan 36-01 Task 3, T-36-20): the cached dict holds `ship_deck_data.current_deck` and `ship_deck_all_decks`, both built by `normalize_deck_poi`, and is shared across requests, so it must never be mutated. Keep `_load_ship_deck` and `_get_ship_deck` as they are and merge a per-request copy instead: `withhold_ship_deck_shaft_pois(ship_deck, ship_deck_visibility(state, self._get_ship_slug(), visibility))`. The visibility map is one flat dict keyed by room id with no location key, replaced by `api_switch_view` with every room id of the newly selected ENCOUNTER location, and the repo deckplans share room ids across locations, so the map is applied to the ship fields only (a user-approved amendment under D-13, 2026-11-22) when it belongs to the ship (owner = active ENCOUNTER `location_slug`, else the internal `encounter_view_location_slug` marker; ship slug from `ship.yaml` through `load_ship_status`, cached 30 seconds beside the ship deck) or when ownership is unknown (fail closed). `withhold_hidden_shaft_pois` is reused unchanged per deck.

**Test that pins the ghost shape:** see `core/tests/test_payload_builder.py` below.

---

### `core/views/encounter.py` (controller, request-response) - modified

**Analog:** itself, `api_encounter_all_decks` (~lines 495-511). Current per-deck literal:
```python
    return JsonResponse({
        'is_multi_deck': True,
        'manifest': manifest,
        'decks': [{'id': d['id'], 'name': d.get('name', d['id']),
                    'level': d.get('level', 1), 'rooms': d.get('rooms', []),
                    'rotation': d.get('rotation', 0),
                    'unit_size': d.get('unit_size', 40),
                    'hull': d.get('hull')}
                   for d in sorted(decks, key=lambda d: d.get('level', 0))],
        'room_visibility': active_view.get('encounter_room_visibility') or {},
        'current_deck_id': active_view.get('encounter_deck_id', ''),
    })
```
Add `'poi': ghost_shaft_pois(d, {}, collisions)` per deck (GM sees every stop, empty visibility). Per the UI spec (Open Decision 3), the GM listing also adds `room` to these stops; that is the one place `room` may appear, and it must not reach the player wire. Note this endpoint is public with no decorator (F5), so this adds no new exposure class.

---

### `core/data_loader.py` (service, file-I/O) - modified

**Analog:** itself, `load_deckplan` (lines 692-720). Current body:
```python
        deckplan_path = Path(location_dir) / 'deckplan.yaml'
        if not deckplan_path.exists():
            return {'decks': [], 'hull': None, 'total_decks': 0, 'default_view': dict(DEFAULT_VIEW)}

        with open(deckplan_path) as f:
            data = yaml.safe_load(f)

        decks = data.get('decks', [])
        decks_sorted = sorted(decks, key=lambda d: d.get('level', 0))
        hull = data.get('hull', None)
```
**Insert the shaft validation after `decks_sorted`.** `load_deckplan` runs on every poll and state change (F8), so the warning must be deduplicated by `(path, mtime, code, shaft id)` per process (R5). Use a module-level set, the same way the loader already uses `logger.warning` (lines 197-206) with `%r` for the authored id (CWE-117).

**Logger style to copy** (lines 197, 203, 206):
```python
logger.warning(f"Skipping crew file {path}: {e}")
logger.warning(f"Duplicate crew id '{char_id}' in {path} — skipping")
```
For shafts use the `%r` form from the UI spec: `logger.warning('deckplan %s: shaft %r on deck %r: stops are more than 1 cell apart; not drawn.', path, shaft, deck)`.

---

### `core/tests/test_deckplan_data.py` (test, batch) - modified

**Analog:** itself. Add the repo-wide shaft check alongside `DeckplanDataIntegrityTests`.

**Helpers to reuse** (lines 21-40):
```python
DATA_ROOT = Path(__file__).resolve().parents[2] / 'data'

def _repo_deckplans():
    return sorted(DATA_ROOT.glob('**/deckplan.yaml'))

def _decks(path):
    with open(path, encoding='utf-8') as fh:
        data = yaml.safe_load(fh) or {}
    return data.get('decks') or []

def _rel(path):
    return str(path.relative_to(DATA_ROOT))
```
**Test pattern to copy** (`test_room_ids_unique_across_decks`, lines ~45-60): collect a dict `collisions[_rel(path)] = ...` across every file, then `self.assertEqual(collisions, {})`. The shaft test should collect issue codes per file the same way and assert an empty dict. Add a guard like `test_glob_finds_deckplans` if shafts are authored (Morrigan UAT data).

**Pinned constraint:** `test_campaign_ship_level_order` (lines 99-110) asserts Morrigan has `total_decks == 2`. Do not add a third deck to Morrigan (F7, R-pass-through is covered by a fixture).

---

### `core/tests/test_payload_builder.py` (test, request-response) - modified

**Analog:** itself. Pinned shape at line ~285:
```python
GHOST_DECK_KEYS = {'id', 'name', 'level', 'rotation', 'unit_size', 'rooms', 'hull'}
GHOST_ROOM_ALLOWED_KEYS = {'id', 'rects', 'circle', 'polygon', 'holes'}
```
Changes required on purpose (F2): add `'poi'` to `GHOST_DECK_KEYS` (only when a shaft exists, so the key set test holds for other decks). The `test_ghost_payload_is_an_allowlist` test (lines ~330-339) asserts ghost ROOMS never carry `'poi'`. That remains true: the new `poi` lives on the deck, not the room. Add a test asserting the exact stop key set `{'shaft', 'icon', 'position'}` and that a hidden-room stop is absent (R3).

**Fog test pattern** (lines ~326-328, the D-18 case): `self._ghosts('middle', {})` for open fog, and `self._ghosts('middle')` for the default. Reuse `_ghosts` for the shaft fog cases.

---

### `core/tests/test_deckplan_passthrough.py` (test, request-response) - modified

**Analog:** itself. Add: (a) `normalize_deck_poi` carries `shaft` on room-level POIs (R1 regression test); (b) all-decks endpoint returns `poi` per deck. Follow the same fixture-builder style as `test_payload_builder.py` (`_room(...)` helper, `{'name', 'total_decks', 'hull', 'decks'}` dict shape, around line 280).

---

### `src/types/encounterMap.ts` (model, transform) - modified

**Analog:** itself.

**`PoiData` to extend** (lines 115-124):
```ts
export interface PoiData {
  id: string;
  type: PoiType;
  room: string;
  position: PoiPosition;
  name: string;
  icon: string;
  status?: string;
  description?: string;
}
```
Add `shaft?: string;` (D-01, optional).

**`GhostRoom` / `GhostDeck`** (~lines 225-245). Doc-comment style to copy:
```ts
/**
 * A room on a ghost deck. Geometry only: ghost rooms never carry doors, POIs
 * or labels. `name` exists only for the GM path and is never rendered.
 */
export interface GhostRoom { ... }

/** A neighbouring deck drawn as an inert, faded layer under the iso projection. */
export interface GhostDeck { ... rotation?: number; ... }
```
Add (per research Client types):
```ts
/** A shaft stop on a ghost deck: the only POI data a neighbour carries (D-13). */
export interface GhostPoi {
  shaft: string;
  icon: string;
  position: PoiPosition;
}
// GhostDeck gains: poi?: GhostPoi[];
```
The GM listing adds `room?: string` to the GM-only variant (UI spec Open Decision 3). Keep the player type without `room` (R3).

---

### `src/services/encounterApi.ts` (model, request-response) - modified

**Analog:** itself, `DeckWithRooms` (lines 20-32):
```ts
// Deck data with rooms for the all-decks endpoint
interface DeckWithRooms {
  id: string;
  name: string;
  level: number;
  rooms: RoomData[];
  /** Per-deck fields a ghost layer needs (Phase 35 D-07); the server always sends them. */
  rotation?: number;
  unit_size?: number;
  hull?: HullDef;
}
```
Add `poi?: GhostPoi[];` with the same comment style. **F5:** without this field the GM copy drops it silently.

---

### `src/components/gm/views/gmDeckStack.ts` (service, transform) - modified

**Analog:** itself, `buildGmDeckStack` ghost copy (lines 87-102):
```ts
  const ghosts: GhostDeck[] = decks
    .filter((d) => d.id !== activeDeckId)
    .map((d) => {
      // The listing carries grid rooms at runtime although the legacy type says otherwise.
      const rooms = d.rooms as unknown as GhostRoom[];
      const keepsAll = !Array.isArray(rooms) || !rooms.some((r) => colliding.has(roomIdOf(r) ?? ''));
      return {
        id: d.id,
        name: d.name,
        level: d.level,
        rotation: d.rotation,
        unit_size: d.unit_size,
        hull: d.hull,
        rooms: keepsAll ? rooms : rooms.filter((r) => !colliding.has(roomIdOf(r) ?? '')),
      };
    });
```
Add `poi: d.poi,` next to `hull: d.hull,`. The server already filters collisions for POIs; keep the GM side as a straight copy (R3).

---

### `src/components/domain/encounter/geometry/shaftRules.ts` (utility, transform) - new

**Analog:** `src/components/domain/encounter/geometry/deckStack.ts` (pure geometry module, no React, unit-tested). Follow its module style: top-of-file doc comment, exported constants (`STACK_SLIDE_SECONDS = 0.7`, `STACK_SLIDE_EASE`), pure exported functions. Mirror `core/encounter_shafts.py` exactly and test both against `core/tests/fixtures/shaft_vectors.json` (Pattern 1 in research).

**Mirror-rule precedent:** `GhostDeckLayer.tsx` doc comment lines 10-11 states the client mirror `roomVisibility[id] !== false` of the server rule `visibility.get(id) is False`. Use the same kind of comment to cite the Python canonical source.

---

### `src/components/domain/encounter/geometry/shaftGeometry.ts` (utility, transform) - new

**Analog:** `geometry/deckStack.ts` for slot offsets and `restValues`/`planStackTween`. **Projection:** copy the `GhostDeckLayer.tsx` pattern (lines ~72-80):
```ts
  const unitSize = deck.unit_size ?? 40;
  const rotation = deck.rotation ?? 0;
  const view = useMemo(
    () => makeMapView(buildProjection(projection, rotationOffset, unitSize, rotation)),
    [projection, rotationOffset, unitSize, rotation],
  );
```
Use `makeMapView` and `buildProjection` from `geometry/mapView.ts` and `geometry/viewOrientation.ts`; do not hand-write iso maths. Then add `slotOffsetY(slot, stepY)` (`geometry/deckStack.ts`, ~343-345). Emphasis uses the ghost ramp only as a reference; shaft constants are their own (R9). Faint = 0.5 times full (UI spec G7).

---

### `src/components/domain/encounter/renderer/ShaftLayer.tsx` (component, event-driven) - new

**Analog:** `renderer/GhostDeckLayer.tsx`. Copy its inert-root contract exactly (its header comment, lines 1-17):
- root `<g>` with `pointerEvents="none"`, `aria-hidden="true"`
- no event handlers, no focusable children, no DOM `id` attributes (Phase 35 D-15)
- no `transform` or `opacity` on the root (GSAP owns position and fade; `useDeckStackMotion.ts:5-6`)

Also copy its malformed-input pattern (`isDrawableRoom` / `sanitiseRooms`, lines ~35-50): filter bad input, report once with `console.error` in a `useEffect`, never throw.

Colours: `COLORS.amberBright` for ladders, `COLORS.tealBright` for elevators, from `renderer/mapColors.ts` (never hex literals). Stroke for caps: `DETAIL_STROKE_WIDTH` with `vectorEffect="non-scaling-stroke"`, as used by `GhostDeckLayer` walls (`WALL_THICKNESS`).

**Imperative frame (Pattern 3):** React sets rest geometry only. The slide writes `transform` and `d` through refs from the GSAP `onUpdate`, the same rule as `useDeckStackMotion.ts`.

---

### `src/components/domain/encounter/useDeckStackMotion.ts` (hook, event-driven) - modified

**Analog:** itself. Slide branch (~lines 175-196) builds the per-layer tweens:
```ts
  tl.fromTo(el, {y, opacity from}, {y, opacity to, duration, ease, lazy: false}, 0)
```
values from `planStackTween` (`geometry/deckStack.ts` ~441-475). Add the progress proxy beside them (M3), using the same `plan.seconds`, `plan.ease` and `lazy: false`:
```ts
const progress = { t: 0 };
tl.to(progress, { t: 1, duration: plan.seconds, ease: plan.ease, lazy: false,
  onUpdate: () => onShaftFrame(valuesAt(plan, progress.t)) }, 0);
```
Settle (~139-149) writes the rest frame. The header says "no per-frame callback"; the planner must confirm this `onUpdate` exception (research Q10).

---

### `src/components/domain/encounter/EncounterMapRenderer.tsx` (component, request-response) - modified

**Analog:** itself. Stack wrappers are the last children of the fixed rotation group (~lines 1148-1168). Mount `ShaftLayer` as a sibling after the stack map, above the active wrapper, `pointerEvents="none"`. Shafts must not sit inside a wrapper (R9). Feed it from `stackLayersToDraw` (includes exiting layers, ~492-500) so exiting decks keep their shaft ends (R7). Shafts mount only in iso (D-14), and the Phase 34 fade wrapper already covers rotation.

---

### `src/components/gm/views/deckplan/useDeckplanModel.ts` (hook, transform) - modified

**Analog:** itself.

**Raw entry type to extend** (lines 21-31):
```ts
export interface RawPoiEntry {
  id?: string;
  type?: string;
  room?: string;
  position?: { x: number; y: number };
  label?: string;
  name?: string;
  icon?: string;
  status?: string;
  description?: string;
}
```
Add `shaft?: string;`.

**Normaliser to fix** (`normalizeClientPoi`, ~lines 265-305, the push at ~292-301):
```ts
      topPoi.push({
        id: poiId,
        type: (entry.type as PoiType) ?? 'item',
        room: room.id,
        position: pos,
        name: entry.label ?? entry.name ?? entry.icon ?? 'POI',
        icon: entry.icon ?? '',
        status: entry.status,
        description: entry.description,
      });
```
Carry `shaft` the same conditional way as the server (`if (entry.shaft != null) poi.shaft = entry.shaft`). Note: the existing centre order here checks polygon first; the Python order is rects, circle, polygon. Make the TS order match Python and add a golden case (R11).

**Parse path to reuse:** `parseYamlSafe` (keeps last good parse) and the debounced `doParse` (`DEBOUNCE_MS` 200). The warning list is computed from the same parse.

---

### `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (component, request-response) - modified

**Analog:** itself. Insert the warning strip between `DeckSelector` and the map container (`flex: 1` area, ~230-240). Existing style to reuse: `FONT_FAMILY` constant, the `MAP PREVIEW` header style (`paddingLeft: 16`, 11px, weight 600, 1px letter-spacing), `#0d1616` background and `1px solid #1e3333` bottom border (same as the DeckSelector strip, UI spec Editor Warning Surface).

Structure: `<ul aria-label="Shaft warnings">` with rows, 8x8 marker in `#8b5555`, text in `#7ab8b8`. Render ids as text only, never HTML. Show the strip only when issues exist, with no all-clear message.

---

### `data/campaign/ship/deckplan.yaml` (config, file-I/O) - modified (UAT data)

**Analog:** itself (Morrigan, two decks, `lower_deck` level 1, `main_deck` level 2, default `main_deck`). Authored shafts: one ladder pair and one elevator pair, each on both decks, shared `shaft:` id on the POI. Keep two decks (pinned by `test_campaign_ship_level_order`, `core/tests/test_deckplan_data.py:99-110`). Re-run the `W8` real-ship stack-spacing tests in `src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx` after editing (they read this viewBox).

Authored POI shape to copy (room-level, from the schema POI table):
```yaml
rooms:
  - id: airlock
    poi:
      - icon: ladder
        label: "Main Ladder"
        shaft: main_ladder
        type: item
        position: {x: 4, y: 6}
```

---

### `docs/schemas/schema-encounters.md` (config) - modified

**Analog:** itself, POI Fields table (lines ~201-212) and pitfalls P4/P5 (lines ~218-231). Add a `shaft` row to the table with the same column layout (`Field | Type | Required | Note`), a shaft-semantics section (D-01 to D-04, D-13), and pitfall **P6** after P5, in the same `**P6 - ...**` bold form. Update the icon list near line 252 only if the icon set changes (it does not).

Schema Sync (CLAUDE.md): this doc change lands in the same commit as the loader and model change. Never edit `janus-skills/resources/schema-*.md`.

---

### `mcp_server.py` (config, docstring) - modified

**Analog:** the `add_poi` docstring (~line 213). Add `shaft` to the listed accepted fields. `core/views/gm_data_mapedit.py:289-306` validates `icon` and `type` only and appends the rest unchanged (R15). Optional: validate `shaft` as a non-empty string there, using the same rule set.

---

### janus-skills: `skills/janus-import-deckplan/SKILL.md`, `skills/janus-add-ship/SKILL.md`, `skills/janus-player-ship/SKILL.md` (config) - modified

**Analog:** each file itself. Pull first (`git -C /home/gjohnson/src/janus-skills pull --ff-only`, F10). Edit only `skills/`, never `resources/schema-*.md`.

- `janus-import-deckplan`: optional `default_view: {projection, rotation_offset}` at the location root (only when it differs from the default), optional per-deck `rotation` (only when the SVG is drawn sideways), and an optional shaft step when the location has two or more decks: ladder or elevator POIs with a shared `shaft:` id, added with `edit_map_element` `add_poi`. **R13:** state that POI lists (room-level and deck-level) are copied verbatim on append (Step 8, "Append mode").
- `janus-add-ship` (`unit_size: 30` line ~89) and `janus-player-ship` (`unit_size: 30` line ~118): optional `default_view` and rotation prompts. No shaft step (single-deck stub). Keep `unit_size: 30` (pitfall P3, R17).

Reference the synced schema (`resources/schema-encounters.md`) for field definitions rather than duplicating them.

---

## Shared Patterns

### One rule set, two implementations, one golden file
**Source:** `core/encounter_utils.py` (`is_room_hidden`, `colliding_room_ids`) and `GhostDeckLayer.tsx` lines 10-11 (client mirror)
**Apply to:** `core/encounter_shafts.py`, `geometry/shaftRules.ts`, `useDeckplanModel.ts`, both test suites
The server predicate `visibility.get(id) is False` mirrors the client `roomVisibility[id] !== false`. The shaft rule set follows the same mirror pattern, with `core/tests/fixtures/shaft_vectors.json` read by both test suites so drift is a failure.

### Player no-leak allowlist
**Source:** `core/encounter_utils.py` `ghost_room` (key-by-key copy, never `dict(room)`) and `GHOST_HULL_KEYS` / `DECK_HULL_ENTRY_KEYS` comments
**Apply to:** `ghost_shaft_pois` and the ghost `poi` list
```python
stops.append({k: copy.deepcopy(poi[k]) for k in GHOST_POI_KEYS if k in poi})
```

### Malformed-input tolerance
**Source:** `build_adjacent_decks` (`except (KeyError, TypeError, AttributeError, ValueError)` with `logger.warning`) and `GhostDeckLayer.tsx` `sanitiseRooms` + `console.error` in `useEffect`
**Apply to:** shaft extraction per deck (R16), `ShaftLayer` input

### Repo data integrity test
**Source:** `core/tests/test_deckplan_data.py` `DeckplanDataIntegrityTests` (`_repo_deckplans`, `_decks`, `_rel`, `assertEqual(collisions, {})`)
**Apply to:** the repo-wide shaft check

### Stack motion ownership
**Source:** `src/components/domain/encounter/useDeckStackMotion.ts` lines 5-6 (GSAP is sole writer of wrapper `y` and `opacity`); `GhostDeckLayer.tsx` header (root has no transform or opacity)
**Apply to:** `ShaftLayer` (root carries no transform or opacity, geometry written imperatively from the timeline)

### Map colours
**Source:** `src/components/domain/encounter/renderer/mapColors.ts` (`COLORS`, `WALL_THICKNESS`)
**Apply to:** `ShaftLayer` (`COLORS.amberBright`, `COLORS.tealBright`); the editor strip uses the hex values in UI-SPEC, not `COLORS.warning` (R-UI, UI spec Color section)

### Import alias
**Source:** CLAUDE.md, `@/` maps to `src/`. The existing `GhostDeckLayer.tsx` uses relative imports (`'../../../../types/encounterMap'`); follow the file neighbourhood's convention.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `core/tests/fixtures/shaft_vectors.json` | config | batch | No golden-vector fixture exists in the repo. Create it new; both test suites read it. Include the pass-through case (D-04, three decks, since no repo deckplan has three), the Demeter `elevator` room-id negative case (R14), and the polygon-vs-rects centre-order case (R11). |
| `src/components/domain/encounter/geometry/shaftGeometry.ts` projection of a stop | utility | transform | Partial analog only: reuse `buildProjection` / `makeMapView` (`geometry/viewOrientation.ts`, `geometry/mapView.ts`). The segment, clip and emphasis logic has no existing analog and follows UI-SPEC Shaft Geometry Contract G1-G14. |
| Timeline progress proxy (`onUpdate` writing shaft frame) | hook | event-driven | No existing per-frame or per-timeline shaft writer. Follows research Pattern 3 (M3), pending confirmation of the `onUpdate` exception (research Q10). |

## Open Questions Carried From Research and UI Spec

These are settled in the approved UI-SPEC (all eight confirmed 2026-11-21). The planner should follow them:
- Active-stop cap is an outline (G4), not solid. A literal-D-09 route is available but not chosen.
- D-07 clipping uses a per-shaft continuation flag computed from revealed stops only (option a).
- GM ghost stops carry `room` on the GM all-decks listing only. The player wire has no `room`.
- Translucent columns over active icons and tokens are accepted, to be checked in UAT.
- No `shaft` input field in the editor. The GM types `shaft:` in Monaco.
- Editor preview draws warnings only, no shafts.

## Metadata

**Analog search scope:** `core/` (encounter_utils, payload_builder, data_loader, views/encounter, tests), `src/components/domain/encounter/` (geometry, renderer, motion hook, EncounterMapRenderer), `src/components/gm/views/` (gmDeckStack, deckplan editor), `src/types/`, `src/services/`, `docs/schemas/`, `data/campaign/ship/`, `../janus-skills/skills/`
**Files scanned:** 20 read or grep-located (research and UI spec read in full)
**Tracked-source check:** all console-repo analog paths confirmed tracked with `git ls-files`; the janus-skills paths are in a separate repo and were not checked against the console repo's index.
**Pattern extraction date:** 2026-11-21
