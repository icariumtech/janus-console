# Phase 38: Scene Contract and 3D Generation - Pattern Map

**Mapped:** 2026-12-03
**Files analyzed:** 42 source files across 13 plans (22 new, 20 modified), plus their tests
**Analogs found:** all except the three listed under No Analog Found

**Revised 2026-12-03 for the 13-plan split.** Removed from the inventory because the plans do not create or touch them: `scene/shipCentre.ts` (the server computes `grid_center` in `core/ship_scene.py`, the browser only reads it), `generate/walls.ts` (room outlines live in `generate/rooms.ts`, hull outlines in `generate/hull.ts`) and `core/encounter_utils.py` (the per-viewer accents filter lives in `core/ship_scene.py`). Added: `sceneInput.ts`, `sceneFault.ts`, `generate/shapes.ts`, `generate/buildParts.ts`, `Ship3DView.tsx`, `surfaceChoice.ts`, `encounter/deckplanFault.ts`, `deckplan/rotationWarnings.ts`, `deckplan/RotationWarningStrip.tsx`, `core/ship_scene.py` and `core/deck_rotation.py`.

All analog paths below were checked with `git ls-files -- <path>` and are tracked source. No gitignored mirror paths are named.

## File Classification

### New files

| New File | Role | Data Flow | Closest Analog | Match Quality |
|----------|------|-----------|----------------|---------------|
| `src/components/domain/ship3d/scene/contract.ts` | utility (pure constants and transforms) | transform | `src/components/domain/hologram/hologramStyle.ts` (constants + pure helpers) and `src/types/encounterMap.ts` `DOOR_STATUSES` (re-export) | role-match |
| `src/components/domain/ship3d/scene/deckRotation.ts` | utility (pure check) | transform | `src/components/domain/encounter/doors/doorValidator.ts` (structural validator, read by `validateDeckDoors`) | role-match |
| `core/ship_scene.py` | service (pure, server) | transform | `core/encounter_utils.py` `build_adjacent_decks` and `is_room_hidden` (player filtering), `tools/blender/deckplan_to_json.mjs:115-124` (centre) | role-match |
| `core/deck_rotation.py` | service (pure rule) | transform | `core/door_contract.py` `structural_errors` and its once-per-version log | role-match |
| `src/components/domain/ship3d/scene/sceneInput.ts` | utility (adapters) | transform | `src/components/domain/encounter/geometry/deckStack.ts` and `src/components/gm/views/gmDeckStack.ts` (how payload decks and hulls are read today) | role-match |
| `src/components/domain/ship3d/scene/sceneFault.ts` | utility (pure fault gate) | transform | `src/components/domain/encounter/doors/doorValidator.ts` | role-match |
| `src/components/domain/ship3d/scene/buildSceneModel.ts` | service (pure, viewer-aware) | transform | `core/encounter_utils.py` `build_adjacent_decks` (server analog for player filtering) | role-match |
| `src/components/domain/ship3d/scene/geometryKey.ts` | utility (pure) | transform | none in repo (use canonical JSON string) | no analog |
| `src/components/domain/ship3d/scene/windingNormalise.ts` | utility (pure) | transform | `src/utils/polygon2d.ts` `polygonAreaCentroid` | role-match |
| `src/components/domain/ship3d/scene/generate/floors.ts` | utility (three geometry) | transform | `src/components/domain/encounter/geometry/roomGeometry.ts` + `ShipHologram.tsx` node build | role-match |
| `src/components/domain/ship3d/scene/generate/rooms.ts` | utility (three geometry) | transform | `src/components/domain/encounter/geometry/roomGeometry.ts` `roomChamferedPolygon` | role-match |
| `src/components/domain/ship3d/scene/generate/shapes.ts` | utility (pure ring builder) | transform | `roomGeometry.ts` `roomChamferedPolygon` and `roomWallEdges` | exact (reuse) |
| `src/components/domain/ship3d/scene/generate/doors.ts` | utility (three geometry) | transform | `roomGeometry.ts` `doorGridPosition`, `doorWallAxis`, `doorEndpoints` | exact (reuse) |
| `src/components/domain/ship3d/scene/generate/buildParts.ts` | utility (three, no React) | event-driven (style updates) | `src/components/domain/hologram/ShipHologram.tsx` parts effect | exact |
| `src/components/domain/ship3d/Ship3DView.tsx` | component (surface) | request-response | `EncounterMapRenderer.tsx` fault wrapper (L276-297) | role-match |
| `src/components/domain/ship3d/surfaceChoice.ts` | utility (pure rule) | transform | none beyond `DOOR_ALERT_STATUSES`-style pure helpers in `hologramStyle.ts` | role-match |
| `src/components/domain/encounter/deckplanFault.ts` | utility (pure copy composer) | transform | the neighbour-deck door line and details block in `EncounterMapRenderer.tsx` (L276-297) | exact (extract) |
| `src/components/gm/views/deckplan/rotationWarnings.ts` | utility (pure) | transform | `src/components/gm/views/deckplan/doorWarnings.ts` | exact |
| `src/components/gm/views/deckplan/RotationWarningStrip.tsx` | component | render | `src/components/gm/views/deckplan/DoorWarningStrip.tsx` | exact |
| `src/components/domain/ship3d/scene/generate/hull.ts` | utility (three geometry) | transform | `src/components/domain/encounter/hull/hullNormalizer.ts` `mergeHulls` + `polygon2d.ts` `pointInPolygon` | role-match |
| `src/components/domain/ship3d/GeneratedShip.tsx` | component (R3F) | event-driven (material updates) | `src/components/domain/hologram/ShipHologram.tsx` | exact |
| `src/components/domain/hologram/HologramCanvas.tsx` | component (R3F shell) | request-response (render) | `src/components/domain/hologram/ShipHologramView.tsx` (extract from) | exact |
| `src/components/domain/ship3d/scene/__tests__/*.test.ts` | test (Vitest, headless) | transform | `src/components/domain/hologram/__tests__/hologramStyle.test.ts` | exact |
| `src/components/domain/ship3d/scene/__tests__/*Parity.test.ts` | test (Vitest, reads Python source) | file-I/O | `src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts` | exact |
| `src/components/domain/ship3d/__tests__/*.test.tsx` (mesh count, fault wrapper) | test | request-response | `src/components/domain/encounter/__tests__/EncounterMapRenderer.doorRefusal.test.tsx` | role-match |
| `core/tests/test_model_settings.py` (loader `model_settings`, path containment) | test (Django) | file-I/O | `core/tests/test_encounter_hologram.py` (+ `resolve_model_url` tests) | role-match |
| Schema pin tests (`SchemaDocShipsModelSettingsTests` / rotation pins) | test (Django) | file-I/O | `core/tests/test_door_contract.py` `SchemaDocDoorTests` (L613) | exact |

### Modified files

| Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---------------|------|-----------|----------------|---------------|
| `src/components/domain/hologram/ShipHologramView.tsx` | component | request-response | itself (extract `HologramErrorBoundary`, `BLOOM`, Canvas stack) | exact |
| `src/components/domain/hologram/ShipHologram.tsx` | component (R3F) | event-driven | itself (export `HIDDEN_ROOM_DIM`, `OTHER_DECK_DIM`) | exact |
| `core/data_loader.py` | service (loader) | file-I/O | `resolve_model_url` (L322-343) and the door fault stamp (L790-799) | exact |
| `core/payload_builder.py` | service (payload) | request-response | `build_adjacent_decks` / `deck_hulls` block (L221-233), `encounter_hologram` (L130) | exact |
| `core/views/encounter.py` | view | request-response | `api_encounter_all_decks` (the GM listing gains `doors` and `model_settings`) | exact |
| `config/settings.py` | config | config | `DEBUG` (L34) | exact |
| `src/components/domain/hologram/hologramStyle.ts` | utility | transform | itself (export the dim constants, add `nodeDim` and the `hull_cap` style) | exact |
| `src/components/domain/hologram/ShipHologramView.css` | style | n/a | itself (add the GM hint class) | exact |
| `src/entries/SharedConsole.tsx` | component | request-response | `hologram={...}` pass-through (~L1068), replaced by `dev3d` | exact |
| `src/components/gm/views/useLocationMapBundle.ts` | hook | request-response | `allDecks` commit block (~L130), gains `modelSettings` | exact |
| `src/types/gmConsole.ts` | type | n/a | `encounter_hologram` (L78), gains `dev_3d` | exact |
| `src/services/encounterApi.ts` | service | request-response | `DeckWithRooms` and `AllDecksResponse` types (types gain `doors` and `model_settings`; `setHologram` is removed) | exact |
| `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` | component | request-response | `withDoorFault` and `setDoorRows` (gain the rotation twins) | exact |
| `src/components/domain/encounter/EncounterMapRenderer.tsx` | component | request-response | `EncounterMapRenderer` fault wrapper (L276-297) | exact |
| `src/components/domain/encounter/EncounterView.tsx` | component | request-response | `hologram` prop and GM branch (L77-78, L223-237) | exact |
| `src/components/gm/views/EncounterView.tsx` | component | request-response | the `3D HOLO` toggle (L489-557) to be replaced | exact |
| `src/components/gm/EncounterPanel.tsx` | component | render | caption strings (~L359-361) | exact |
| `src/components/gm/views/deckplan/DoorWarningStrip.tsx` | component | render | itself (pattern for rotation editor row) | exact |
| `src/types/encounterMap.ts` | type | n/a | `GridDeck.rotation` (L476), `GridRoom` (L386-396) | exact |
| `docs/schemas/schema-ships.md` | doc | n/a | `model.yaml` section (L108-118), `P6` (L99-103) | exact |
| `docs/schemas/schema-encounters.md` | doc | n/a | deck `rotation` row and hull fields | exact |

## Pattern Assignments

### `src/components/domain/ship3d/scene/contract.ts` (utility, transform)

**Analog:** `src/types/encounterMap.ts` (re-export source) and `src/components/domain/hologram/hologramStyle.ts` (constants).

**Door-status re-export** (`src/types/encounterMap.ts:68`, verbatim):
```typescript
export const DOOR_STATUSES = ['OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'] as const;
```
Contract must re-export this, not redefine it:
```typescript
import { DOOR_STATUSES, type DoorStatus } from '@/types/encounterMap';
export { DOOR_STATUSES, type DoorStatus };
```

**Constant pattern** (`hologramStyle.ts:29`):
```typescript
export const DEFAULT_EDGE_ANGLE = 20;
```

**Values to pin** (from the Blender source, verified):
- `CIRCLE_SEGMENTS = 48` (mirror `tools/blender/holo_lib.py:26` `CIRCLE_SEGS = 48`)
- `DEFAULT_DECK_SPACING = 3.2` (mirror `tools/blender/deckplan_to_blend.py:46`)
- `FLOOR_T = 0.08`, `ROOM_T = 0.12`, `DOOR_H = 0.3`, `DOOR_T = 0.35` (`deckplan_to_blend.py:47-50`)

**Transform rules to implement (Pattern 1-2 of research):**
- `gridToWorld(x, y, c) = [x - c.cx, y - c.cy]`
- `deckFloorY(level, lowest, spacing) = (level - lowest) * spacing`
- `shipRootRotationY(deg) = (-deg * Math.PI) / 180` (sign derived; pin with golden at 90 and 270, not 180)

### `src/components/domain/ship3d/scene/deckRotation.ts` (utility, transform)

**Analog:** `src/components/domain/encounter/doors/doorValidator.ts` (`validateDeckDoors`, the structural-validator shape used by the wrapper at `EncounterMapRenderer.tsx:286`). Mirror its signature: pure function over deck list, returns a list of issues with a `message` field the GM sees.

**Rules:** absent `rotation` reads 0. Valid set is `{0, 90, 180, 270}` (D-12). Any mismatch or invalid value is a structural error (D-02, D-12). GM details copy is in `38-UI-SPEC.md` Copywriting, including the D-18 rows for an invalid rotation and for a fault on a deck the viewer does not hold (verbatim lines: `Mixed deck rotation: every deck must share one rotation.`, `<deck_id>: rotation <N>`, `Set the same rotation on every deck in deckplan.yaml.`). The copy is pinned by `core/tests/fixtures/deck_rotation_vectors.json`, which the Python rule and this module both read.

### Ship centre (server, `core/ship_scene.py`; there is no `shipCentre.ts`)

The server computes `grid_center` once per location and sends it as `model_settings.grid_center` (D-10), so every viewer shares one value and the browser never recomputes it. Mirror `tools/blender/deckplan_to_json.mjs:115-124` in Python. The browser's headless tests compute the centre independently with `roomBBoxGrid(allRooms, mergeHulls(shared, ...deckHulls))` from `roomGeometry.ts` as the oracle (`nodeCount.test.ts`).

**Pitfall to guard:** the bounds helper returns `(0,0)-(10,10)` for empty input, so the server returns `null` when there are no rooms and no hull polygons (research Pitfall 13), and the browser builds zero nodes for a null centre.

### `src/components/domain/ship3d/scene/buildSceneModel.ts` (service, transform)

**Server analog for viewer filtering:** `core/encounter_utils.py:208-248` `build_adjacent_decks`. It is the only player-facing builder for neighbour data. It drops hidden rooms with `is_room_hidden(visibility, id)` and drops colliding room ids:

```python
def build_adjacent_decks(decks, active_deck_id, visibility, radius=ADJACENT_DECK_RADIUS) -> list:
    try:
        collisions = colliding_room_ids(decks)
        ghosts = []
        for deck in select_adjacent_decks(_valid_decks(decks), active_deck_id, radius):
            rooms = []
            for room in deck['rooms']:
                ghost = ghost_room(room)
                if ghost is None or ghost['id'] in collisions or is_room_hidden(visibility, ghost['id']):
                    continue
                rooms.append(ghost)
            entry = {
                'id': deck['id'],
                'name': deck.get('name', deck['id']),
                'level': deck.get('level', 1),
                'rotation': deck.get('rotation', 0),
                ...
            }
            ...
    except (KeyError, TypeError, AttributeError, ValueError) as exc:
        ...  # yields []
```

**Apply to `accents` (D-11):** filter the `accents` map by the same `is_room_hidden` rule for players, so a hidden room id never reaches a player. Note: `rotation` is already carried on ghosts (L239), but the fallback `[]` on exception hides it, which is why C5 needs a loader flag.

**Client-side rule (AR-35-01):** the browser omits hidden rooms and their doors from the scene model entirely for players (`isRevealed` per node for GM dimming).

### `src/components/domain/ship3d/scene/geometryKey.ts` (utility, transform)

**No repo analog.** Use a canonical JSON string (sorted keys) or a non-cryptographic hash. Do not use `crypto.subtle` (not secure context on LAN, D-14c). Memoise geometry on this key, not on object identity.

### `src/components/domain/ship3d/scene/windingNormalise.ts` and `__tests__` area goldens

**Analog:** `src/utils/polygon2d.ts` (`polygonAreaCentroid`, `pointInPolygon`, `octagonFromRect`). Area goldens compare `ShapeGeometry`/`ExtrudeGeometry` cap area to `polygonAreaCentroid` results. Holed-square golden: cap group 0 area 192 for 10x10 with 2x2 hole at depth 1 (research, verified).

### `src/components/domain/ship3d/scene/generate/hull.ts` (utility, transform)

**Analog:** `src/components/domain/encounter/hull/hullNormalizer.ts` (`normalizeHull`, `mergeHulls`). Never throws; drops malformed polygons with a warning.

**Hull holes are unpaired** (`src/types/encounterMap.ts:406-407`): assign each hole to the first outer polygon where `pointInPolygon` holds on one of its vertices (`src/utils/polygon2d.ts`). Drop with a warning any hole in none. Room-level `holes` are already paired and need no step.

**Walls and caps:** `ExtrudeGeometry` with groups (verified): group 0 = caps (faint, fill 0.02, no edges), group 1 = walls (hull style, fill 0.05, edge 1.4).

### `src/components/domain/ship3d/scene/generate/shapes.ts`, `rooms.ts`, `floors.ts`, `doors.ts` (utility, transform)

There is no separate `walls.ts`: room outline segments are built in `rooms.ts` and hull wall and outline geometry in `hull.ts`.

**Reuse `src/components/domain/encounter/geometry/roomGeometry.ts` directly:**
- `roomWallEdges` for rect outlines (explicit segments, not `EdgesGeometry`; 48-gon facets are below the 20 degree threshold, see `hologramStyle.ts:29`)
- `roomChamferedPolygon` for chamfer footprints
- `doorGridPosition`, `doorWallAxis`, `doorEndpoints` for door placement

**Door rotation rule (derived, pin at a non-axis angle such as 45):** `door.rotation.y = -angle (radians)`, the same sign as the ship root. Reference: `tools/blender/deckplan_to_blend.py:332-333` (`ob.location = P(d['x'], d['y'], z + DOOR_H / 2)`; `ob.rotation_euler.z = -math.radians(d['angle'])`).

**Circle rooms:** tessellate at `CIRCLE_SEGMENTS = 48`. No shipped map has circle rooms, so use synthetic fixtures.

### `src/components/domain/ship3d/GeneratedShip.tsx` (component, event-driven)

**Analog:** `src/components/domain/hologram/ShipHologram.tsx`. Copy its per-node pattern exactly. One node per room, door and deck floor, each with its own material (D-09, C1 option A).

**Node visibility and dimming** (`ShipHologram.tsx:125-139`, verbatim core):
```typescript
useEffect(() => {
  for (const p of parts) {
    const style = styleFor(p.extras, doorStatus);
    if (!style) continue;
    const revealed = isRevealed(p.extras, roomVisibility);
    p.mesh.visible = revealed || isGM;
    const otherDeck = !!currentDeckId && !!p.extras.deck_id && p.extras.deck_id !== currentDeckId;
    const dim = (revealed ? 1 : HIDDEN_ROOM_DIM) * (otherDeck ? OTHER_DECK_DIM : 1);
    if (p.surface) {
      p.surface.uniforms.uColor.value.set(style.color);
      p.surface.uniforms.uOpacity.value = style.fill * dim;
    }
    p.edgeMaterial.color.set(style.color).multiplyScalar(style.edge * dim);
  }
}, [parts, roomVisibility, doorStatus, currentDeckId, isGM]);
```

**Node vocabulary** (research Pattern 5): set `userData` keys read by `styleFor`, `roomsOf`, `isRevealed`: `janus_type`, `room_id`, `door_id`, `rooms`, `door_type`, `accent`, `deck_id`, `edge_style`, `edge_angle`. `ShipHologram`'s `extrasOf` (L51) walks up parents for `janus_type`; the generator sets it on each node directly.

**Door status colour** (`hologramStyle.ts:70-71`): one material per door node, colour by uniform on status change (Pitfall 2).

**Geometry build:** memoised on `geometryKey` (not object identity). Rebuild only when the key changes. Error boundary `resetKey` = `geometryKey`.

**Mesh count:** expose the node count from the pure model so the test can assert about 290 (demeter) and about 320 (cronus).

### `src/components/domain/hologram/HologramCanvas.tsx` (extracted shell) and `ShipHologramView.tsx` (modify)

**Analog:** `src/components/domain/hologram/ShipHologramView.tsx`. Extract the canvas, orbit rig, bloom and error boundary. Its props must not demand `url`. The glb path stays unchanged.

**Error boundary** (`ShipHologramView.tsx:23-42`, file-private today; export it):
```typescript
class HologramErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error('Ship hologram failed to load:', error); }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (this.state.failed) return <div className="ship-hologram-view__status ship-hologram-view__status--error">HOLOGRAM SIGNAL LOST</div>;
    return this.props.children;
  }
}
```
Add the `gmHint` prop (UI-SPEC Copywriting) here so both paths get it.

**Canvas stack** (`ShipHologramView.tsx:58-80`, verbatim core):
```typescript
export const ShipHologramView = memo(function ShipHologramView({ bloom = true, autoRotate = false, label, ...hologram }: ShipHologramViewProps) {
  return (
    <div className="ship-hologram-view">
      <HologramErrorBoundary resetKey={hologram.url}>
        <Canvas dpr={[1, 2]} camera={{ position: [-70, 55, 70], fov: 35, near: 0.1, far: 5000 }} gl={{ antialias: true, alpha: false }}>
          <color attach="background" args={['#000000']} />
          <Suspense fallback={null}><ShipHologram {...hologram} /></Suspense>
          <OrbitControls makeDefault autoRotate={autoRotate} autoRotateSpeed={0.35} enablePan={false} enableDamping maxPolarAngle={Math.PI * 0.49} />
          <PostProcessing enabled={bloom} bloom={BLOOM} />
        </Canvas>
```
Note `memo` wrapping: keep it, because re-renders remount `EffectComposer`'s pass (`ShipHologramView.tsx:54-57`). `BLOOM` is at L51 and must stay a stable module-level object.

**Constants to export** (currently file-private): `HIDDEN_ROOM_DIM = 0.22` and `OTHER_DECK_DIM = 0.3` (`ShipHologram.tsx:21-22`); `BLOOM` (`ShipHologramView.tsx:51`).

### `src/components/domain/encounter/EncounterMapRenderer.tsx` (fault wrapper, modify)

**Analog:** the existing door fault wrapper (L276-297, verbatim core):
```typescript
const ANOTHER_DECK_FAULT_LINE =
  'Another deck of this deckplan has a door error. Open the deckplan editor to see every deck\'s errors.';

export function EncounterMapRenderer(props: EncounterMapRendererProps) {
  const doors = props.mapData?.doors;
  const activeDeckId = props.deckStack?.activeDeckId;
  const issues = useMemo(() => validateDeckDoors(doors, activeDeckId), [doors, activeDeckId]);
  const marked = props.mapData?.door_structure_fault === true;

  if (issues.length === 0 && !marked) return <EncounterMapRendererInner {...props} />;

  let details: string[] | undefined;
  if (props.isGM) {
    details = issues.length > 0 ? issues.map((issue) => issue.message) : [ANOTHER_DECK_FAULT_LINE];
  }
  return <DeckplanFaultScreen details={details} />;
}
```
**Add a sibling branch** for `mapData?.rotation_structure_fault === true` (D-13). Its own constant and copy, `ANOTHER_DECK_ROTATION_LINE` in `deckRotation.ts`. Do not reuse `door_structure_fault` or `ANOTHER_DECK_FAULT_LINE` for a rotation fault (Pitfall 9). GM details come from the deck list (`rotation` per deck), not from the door copy. The neighbour-deck door line moves out of this file into `encounter/deckplanFault.ts`, with `deckplanFaultDetails`, so the 3D surface composes the same door and rotation copy as 2D (D-17, D-18).

### `src/components/domain/encounter/DeckplanFaultScreen.tsx` (reused, unchanged)

Props: `details?: string[]`, one string per line, GM-only (`DeckplanFaultScreen.tsx:5`). Player text is fixed: `DECKPLAN DATA CORRUPT` / `// SCHEMATIC UNAVAILABLE` (L52-55). Reuse for D-02 and D-12 refusal with no restyle.

### `core/data_loader.py` (service, modify)

**Loader fault stamp analog** (L790-799, verbatim core):
```python
try:
    door_issues = structural_errors(decks_sorted)
    if door_issues:
        for deck in decks_sorted:
            if isinstance(deck, dict):
                deck['door_structure_fault'] = True
        log_door_issues(str(deckplan_path), deckplan_path.stat().st_mtime_ns, door_issues)
except (OSError, KeyError, TypeError, AttributeError, ValueError, ArithmeticError):
    logger.debug("Door validation skipped for %s", deckplan_path, exc_info=True)
```
**Copy this for rotation:** a new `rotation_structure_fault` boolean on every deck dict when decks disagree or any value is outside `{0, 90, 180, 270}` (D-12, D-13). Put it in its own `try` block, after the door block, with its own log line.

**Model settings analog** (`resolve_model_url`, L322-343, verbatim core): the containment pattern that `core/ship_scene.py` copies for `model.yaml` (the loader itself only gains the rotation stamp in this phase, plan 02):
```python
data_root = self.data_dir.resolve()
path = (Path(location_dir) / model.strip()).resolve()
if path.suffix.lower() != '.glb' or not path.is_relative_to(data_root) or not path.is_file():
    logger.warning("Ignoring model %r in %s: not a .glb file inside the data directory", model, location_dir)
    return
```
For `model.yaml`: resolve `location_dir / 'model.yaml'`, require `is_relative_to(data_root)` and `is_file()`, read with `yaml.safe_load(f) or {}` (the loader pattern at L427, L465, L682). The payload builder calls the reader and exposes `model_settings` next to the deck data (D-11). Log and ignore invalid values, as `resolve_model_url` does; never block the location. `grid_center` (D-10) is computed in `core/ship_scene.py` over the whole location's rooms and hulls.

### `core/payload_builder.py` (service, modify)

**Wire field analog** (L130): `'encounter_hologram': state.get('encounter_hologram', False),`. Add a `dev_3d` boolean in the same dict style, read from `settings.JANUS_DEV_3D`.

**Adjacent and hull block** (L221-233):
```python
adjacent = build_adjacent_decks(decks, current_deck_id, visibility)
adjacent = attach_ghost_shaft_pois(adjacent, decks, visibility, current_deck_id)
if adjacent:
    map_dict['adjacent_decks'] = adjacent
    ...
    deck_hulls = build_deck_hulls(decks)
    if deck_hulls:
        map_dict['deck_hulls'] = deck_hulls
```
Single-deck maps get no `deck_hulls`, so the client reads `current_deck.hull` plus `manifest.hull` (C5, CONTEXT D-14e).

### `core/ship_scene.py` (service, new): accents filter, `grid_center`, `model_settings`

**Analog:** `core/encounter_utils.py` `build_adjacent_decks` (L208-248), which this phase does not modify. `core/ship_scene.py` holds the `accents` filter helper with the same `is_room_hidden(visibility, room_id)` check, so the player's `accents` map drops hidden room ids, and the `model.yaml` reader and `grid_center` computation. Follow the same `try/except` with WARNING log, and never raise.

### `config/settings.py` (config, modify)

**Analog** (L34):
```python
DEBUG = os.environ.get('DEBUG', 'False') == 'True'
```
Add: `JANUS_DEV_3D = os.environ.get('JANUS_DEV_3D', 'False') == 'True'` (D-14a: enabled only when exactly `'True'`).

### `src/components/domain/encounter/EncounterView.tsx` (player surface, modify)

**Current hologram branch** (L77-78, L223-237): the `hologram?: boolean` prop ("GM toggle: show the 3D hologram instead of the 2D map") and the conditional `viewMode === 'map' && hologram && locationData?.model_url`. Replace the GM-toggle semantics with the dev boolean from the payload (UI-SPEC Dev switch): plan 06 adds the `dev3d` prop and the first generated-ship branch, plan 12 replaces both branches with `Ship3DView` behind `show3D`, which keeps the Blender model for glb maps only while the switch is on (D-08, D-15). `SharedConsole.tsx` (~L1068) passes the prop through.

### `src/components/gm/views/EncounterView.tsx` (GM surface, modify)

**Toggle to remove** (L489-557):
- L489: `const showHologram = !!modelUrl && !!activeView?.encounter_hologram;`
- L497-498: `{showHologram && modelUrl ? (<ShipHologramView ... />)`
- L532-533: caption strings `'3D system view'` / `'3D orbit view'` (change to `System view` / `Orbit view`; the `Map view` fallback is for the non-orbit default, UI-SPEC Caption change)
- L243 `handleHologramToggle` and L553-557 button (`3D HOLO` / `2D MAP`, title, style): remove.

Replace with the dev switch: when the payload's `dev_3d` is true, render `Ship3DView` (fed `gmSceneInput` over the shown bundle) with the `3D PREVIEW (DEV)` caption through the existing `label` prop; with it off, every map including glb maps stays 2D (D-15). The `EncounterPanel` captions and the dead `setHologram` client call are handled in plan 13.

### `src/components/gm/EncounterPanel.tsx` (GM caption, modify)

Caption strings near L359-361 (`3D view`) change to `Map view` per UI-SPEC Caption change. Line numbers come from UI-SPEC and were not re-verified in this pass.

### `src/components/gm/views/deckplan/DoorWarningStrip.tsx` (editor row, modify or sibling)

**Analog** for the mixed-rotation editor row (UI-SPEC E4). Mirror its `DOOR WARNING // ...` line style (rendered as `DOOR WARNING // ${dropped.length} DOOR...`). Add a sibling `ROTATION WARNING` row that renders the GM lines from `deckRotation.ts`. The existing `doorWarnings.test.ts` and `DeckplanPreviewPane.doorWarnings.test.tsx` are the test pattern.

### `src/types/encounterMap.ts` (type, modify)

**Existing types:** `rotation?: number;    // fixed display rotation in degrees (0, 90, 180, 270)` (L476) and `hull?: HullDef;` (L477) on `GridDeck`. Add `rotation_structure_fault?: boolean` next to `door_structure_fault` on the map type, and `model_settings` (`deck_spacing`, `grid_center`, `accents`) on the location type.

### `docs/schemas/schema-ships.md` and `docs/schemas/schema-encounters.md` (docs, modify)

**Analog text to amend** (same commit, CLAUDE.md Schema Sync):
- `schema-ships.md:110`: `Read only by \`ship.sh build\`, never by the app.` becomes "read by the app for `deck_spacing`, `accents`, `grid_center`".
- `schema-ships.md:55` and `:103`: the "Enables the GM's **3D HOLO** toggle" wording changes to the dev switch.
- `schema-ships.md:116` `deck_spacing` default 3.2 stays.
- `schema-encounters.md`: deck `rotation` row gets "one rotation for all decks; mixed is refused".

### Schema pin tests (`core/tests/test_door_contract.py`, modify or new file)

**Analog:** `SchemaDocDoorTests` (L613-630, verbatim opening):
```python
class SchemaDocDoorTests(SimpleTestCase):
    """The door section of the canonical schema doc says what the system enforces (DOOR-05)."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.doc = _read(SCHEMA_DOC)

    def test_real_doc_has_no_problems(self):
        self.assertEqual(schema_doc_door_problems(self.doc), [])

    def test_mutation_along_line_is_rejected(self):
        mutated = self.doc.replace('**Door status enum:**', '...', 1)
        self.assertTrue(any('along' in p for p in schema_doc_door_problems(mutated)))
```
Copy this for the `schema-ships.md` `model.yaml` rule and the `schema-encounters.md` rotation rule: a `*_problems(doc)` function, a real-doc test, and mutation tests.

### `src/components/domain/ship3d/scene/__tests__/*Parity.test.ts` (test, file-I/O)

**Analog:** `src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts`. Its header and helpers (verbatim core):
```typescript
import { readFileSync } from 'fs';
import { resolve } from 'path';
function readRepoFile(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}
/** Upper-case words quoted on the line that assigns DOOR_STATUSES (a Python file). */
function pythonStatusWords(text: string): Set<string> {
  const line = text.split('\n').find((l) => /^DOOR_STATUSES\s*=/.test(l));
  ...
}
```
**Copy for `CIRCLE_SEGMENTS` parity:** read `tools/blender/holo_lib.py`, find the line `^CIRCLE_SEGS\s*=\s*(\d+)` (`holo_lib.py:26`), and assert it equals `CIRCLE_SEGMENTS` from `contract.ts`. Include a "matches at least one number" guard, like the door test's "at least five words" guard. Also read `tools/blender/deckplan_to_blend.py` for `DECK_SPACING` (L46) and `FLOOR_T`/`ROOM_T`/`DOOR_H`/`DOOR_T` (L47-50).

### `src/components/domain/encounter/__tests__/EncounterMapRenderer.doorRefusal.test.tsx` (test, modify or copy)

**Analog** for the rotation refusal wrapper test (Vitest, render the wrapper with a `mapData` carrying the flag, assert the fault screen and that GM `details` contain the rotation lines, and players get no details).

### `src/components/domain/hologram/__tests__/hologramStyle.test.ts` (test)

**Analog** for the node-vocabulary and `styleFor` tests: pure Vitest, no WebGL. Use the same style for `contract.ts`, `buildSceneModel.ts` and `geometryKey.ts` goldens.

## Shared Patterns

### Structural error handling (Phase 37 mechanism)
**Source:** `core/data_loader.py:790-799` and `src/components/domain/encounter/EncounterMapRenderer.tsx:276-297`
**Apply to:** the rotation fault (D-02, D-12, D-13) on the loader, the payload and the 2D and 3D wrappers.
Rules: a bare boolean stamped on every deck dict (so `current_deck` carries it to players); a separate flag name (never `door_structure_fault`); a separate wrapper branch and copy; GM `details` only; players get fixed text only.

### Player data filtering (AR-35-01)
**Source:** `core/encounter_utils.py:208-248` `build_adjacent_decks` and `is_room_hidden`
**Apply to:** `accents` (D-11), `grid_center` (D-10, computed server-side over the whole location), and every new player payload field. Hidden room ids never reach a player. Client also omits hidden rooms from the scene model (`buildSceneModel`, C1 option A).

### Safe file loading inside the data directory
**Source:** `core/data_loader.py:322-343` `resolve_model_url`
**Apply to:** `model.yaml` reading in the loader. Use `resolve()`, `is_relative_to(data_root)`, `is_file()`, log-and-ignore on failure, and never block the location load.

### Settings flags from environment
**Source:** `config/settings.py:34` `DEBUG = os.environ.get('DEBUG', 'False') == 'True'`
**Apply to:** `JANUS_DEV_3D` (D-14a, default off, enabled only for exact `'True'`).

### Shared hologram styling (GEN-05)
**Source:** `src/components/domain/hologram/hologramStyle.ts` (`styleFor`, `edgeAngle`, `isRevealed`, `roomsOf`, `DOOR_ALERT_STATUSES` at L47) and `holoMaterial.ts` (`createHoloMaterial`, `createEdgeMaterial`)
**Apply to:** every generated node (floors, rooms, walls, doors, hull). No new visual language.

### Headless tests
**Source:** `vitest.config.ts:7` `include: ['src/**/__tests__/**/*.test.{ts,tsx}']`
**Apply to:** all new Vitest files must sit under a `__tests__/` directory to be collected.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/components/domain/ship3d/scene/geometryKey.ts` | utility | transform | No fingerprint helper exists in the repo. Use a canonical JSON string with sorted keys, or a non-cryptographic hash (D-14c). Do not use `crypto.subtle`. |
| Circle room footprint and tessellation | utility | transform | No circle rooms in any shipped map. Use `CIRCLE_SEGMENTS = 48` and synthetic YAML fixtures for goldens. |
| `grid_center` server computation | service | transform | No whole-location bounds function on the server. Mirror `tools/blender/deckplan_to_json.mjs:115-124` in Python. |

## Metadata

**Analog search scope:** `src/components/domain/hologram/`, `src/components/domain/encounter/` (geometry, hull, doors, renderer, `__tests__`), `src/components/gm/views/` and `src/components/gm/`, `src/types/`, `src/utils/`, `core/data_loader.py`, `core/payload_builder.py`, `core/encounter_utils.py`, `core/tests/`, `config/settings.py`, `tools/blender/`, `docs/schemas/`
**Files scanned:** about 30 (targeted greps and ranges; no whole-file loads of files over 2,000 lines)
**Tracked-source check:** all named analog paths verified with `git ls-files`. New files are not yet tracked by definition.
**Pattern extraction date:** 2026-12-03

**Unverified in this pass:** exact line numbers for `EncounterView.tsx` (`hologram` prop and L223-237 came from grep, not a full read), `EncounterPanel.tsx` captions (taken from UI-SPEC), and `doorValidator.ts` (named by the research and the wrapper import, not read in full).
