# Phase 42: Editor Preview on 3D - Pattern Map

**Mapped:** 2026-12-17
**Files analyzed:** 13 (7 new, 6 modified)
**Analogs found:** 12 / 13 (one file, `gridCentre.ts`, has only a cross-language analog)

All analog paths below were checked with `git ls-files` and are tracked source under `src/` or `core/`. No gitignored mirror paths are named.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/components/gm/views/deckplan/deckplanYamlEdits.ts` (modify: add `buildDoorPositionEdit`, footprint-aware `_findRoomForPoint`) | utility (text-patch builder) | transform | same file, `buildPositionEdit` (L129-166) | exact |
| `src/components/domain/encounter/doors/doorNormalizer.ts` (modify: export wall-run helpers) | utility | transform | same file, shared-edge check (L580-610) | exact |
| `src/components/domain/encounter/doors/doorWall.ts` (new, optional) | utility | transform | `doorNormalizer.ts` L580-610 | role-match |
| `src/components/gm/views/deckplan/editorSceneInput.ts` (new) | utility (adapter) | transform | `ship3d/scene/sceneInput.ts` `gmSceneInput` (not excerpted) | role-match |
| `src/components/domain/ship3d/scene/gridCentre.ts` (new) | utility | transform | `core/ship_scene.py` `compute_grid_center` L77-102 (Python, cross-language) | role-match |
| `src/components/domain/ship3d/ui/editorPick.ts` (new) | utility (pure picker rules) | request-response | `ship3d/ui/roomPick.ts` `roomAtGrid` (not excerpted) | partial |
| `src/components/domain/ship3d/editor/editorDrag.ts` (new) | service (pure state wrapper) | event-driven | `src/components/domain/ship3d/tokens/tokenDrag.ts` | exact |
| `src/components/domain/ship3d/editor/EditorDragLayer.tsx` (new) | component (R3F pointer adapter) | event-driven | `src/components/domain/ship3d/tokens/TokenDragLayer.tsx` | exact |
| `src/components/domain/ship3d/camera/cameraModes.ts` (modify: pan-only top-down variant) | config | request-response | same file, `'top-down'` block L211-213 | exact |
| `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (modify: `scene3d`, parse revision) | component | request-response | same file, `MapPreview` call L295-307 | exact |
| `src/components/gm/MapPreview.tsx` (modify: pass `scene3d` through) | component (facade) | request-response | `ShipMapSurface` facade (not excerpted) | role-match |
| `src/components/gm/views/FileEditorView.tsx` (modify: wire door drop and 3D tap callbacks) | component | event-driven | same file, `onPoiMove` / `onEmptyCellClick` / `jumpToElement` (~L276-453, not excerpted) | exact |
| `src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts` (new) | test | transform | `src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts` | exact |
| `.planning/PARITY.md` (modify: rows 48-53, glb lines) | doc | n/a | none (doc update) | n/a |

## Pattern Assignments

### `src/components/gm/views/deckplan/deckplanYamlEdits.ts` (utility, transform)

**Analog:** same file. `buildPositionEdit` is the template, but its whole-value rewrite must NOT be copied for doors (see Shared Patterns, and Pitfall 1 in RESEARCH).

**Imports and TextEdit shape** (lines 1-19, 45-56):
```ts
// TextEdit: 1-based line/col, Monaco convention (endCol exclusive)
export interface TextEdit {
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
  text: string;
}
```

**CST helpers to reuse** (lines 21-33, 63-65, 71-77):
```ts
function _valueNode(node: YAMLMap, key: string): AnyNode | undefined {
  return node.items.find((p) => (p?.key as Scalar | undefined)?.value === key)?.value as AnyNode | undefined;
}
function _lineCol(lineCounter: LineCounter, offset: number): { line: number; col: number } {
  return lineCounter.linePos(offset);
}
function _findDeckNode(decksSeq: YAMLSeq | undefined, deckId: string): YAMLMap | null {
  if (!decksSeq || !Array.isArray(decksSeq.items)) return null;
  for (const deckNode of decksSeq.items as YAMLMap[]) {
    if (deckNode?.get?.('id') === deckId) return deckNode;
  }
  return null;
}
```

**Core pattern to copy** (`buildPositionEdit`, lines 129-166): parse with `LineCounter` and `keepSourceTokens`, refuse on `doc.errors`, find the node by id, take `valueNode.range`, return a `TextEdit`. Wrapped in try/catch returning null.
```ts
const lineCounter = new LineCounter();
const doc = parseDocument(yamlText, { lineCounter, keepSourceTokens: true });
if (doc.errors.length > 0) return null;
const decksSeq = doc.get('decks', true) as YAMLSeq | undefined;
const deckNode = _findDeckNode(decksSeq, deckId);
if (!deckNode) return null;
const posValue = _valueNode(poiNode, 'position');
if (!posValue?.range) return null;
const [rangeStart, rangeEnd] = posValue.range;
const startPos = _lineCol(lineCounter, rangeStart);
const endPos = _lineCol(lineCounter, rangeEnd);
return { startLine: startPos.line, startCol: startPos.col,
         endLine: endPos.line, endCol: endPos.col,
         text: `{x: ${newX}, y: ${newY}}` };
```

**Door builder deviation (`buildDoorPositionEdit`, new):** same skeleton, with these differences.
- Find the door in `deckNode.get('doors', true)` by `id`. Return null if `id` is missing or the door has an `along` key.
- Do not replace `position` as a whole. Get `posMap = _valueNode(doorNode, 'position')`, then `xNode = _valueNode(posMap, 'x')` and `yNode = _valueNode(posMap, 'y')`. Return two `TextEdit`s, one per scalar, so `angle` survives.
- Reject non-finite `x` or `y` (`Number.isFinite`). Round to the step before formatting.
- Return `[]` when both values are unchanged.
- Shipped door form to test: `position: {x: 26, y: 32, angle: 0}` (`data/ships/cronus/deckplan.yaml:110`). Test flow and block style.

**Footprint-aware membership (modify `_findRoomForPoint`, lines 360-383):** it checks `polygon` only. Change it to the rect, circle, polygon and hole rule from `ship3d/ui/roomPick.ts` (`footprintOf`/`holdsPoint`, moved to a three-free module). Use the same membership point as the 3D verdict (cell centre `x + 0.5, y + 0.5`, decision A2).

**Room-add fallback** (lines 226-241) stays the same: room list first, deck-level `poi:` as fallback.

---

### `src/components/gm/views/deckplan/__tests__/deckplanDoorEdit.test.ts` (test, transform)

**Analog:** `src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts` (28 tests for `buildPositionEdit` and `buildAddPoiEdit`). Follow its fixture style: a YAML string with `decks:`, call the builder, assert the `TextEdit` range and text. Also apply the edits to the string and assert the full result.

Cases to cover (from UI-SPEC Verification 1):
- flow form keeps `angle`, `width`, `status`, `rooms`, `id`, comments and key order
- block form
- `along` door returns null
- missing `id` returns null
- unparseable buffer returns null
- non-finite value returns null
- no-op returns `[]`

---

### `src/components/domain/encounter/doors/doorNormalizer.ts` (utility, transform)

**Analog:** same file. The wall-run rule to export for the door clamp (EDIT-08, D-05, D-06).

**Shared-run test to reuse** (lines 580-609):
```ts
const runs = findAllSharedEdges(roomA, roomB);
if (runs.length === 0) { throw new DoorNormalizationError(/* ... */, authored); }
let best: { run: Seg; perp: number } | null = null;
for (const run of runs) {
  const proj = projectOntoSeg(center, run);
  if (best === null || proj.perpDist < best.perp) best = { run, perp: proj.perpDist };
}
if (!best || best.perp > EPS * 100) { throw new DoorNormalizationError(/* ... */, authored); }
const edgeLen = segmentLength(best.run);
if (width > edgeLen + EPS) { throw new DoorNormalizationError(/* ... */, authored); }
```

Export `findAllSharedEdges`, `projectOntoSeg`, `segmentLength`, `EPS` (and the exterior polyline helper for one-room doors) rather than reimplementing. The clamp is: project the pointer onto the run's direction, snap to 0.5, clamp so `[c - w/2, c + w/2]` stays inside `[0, edgeLen]` of the run. Do not change the wall-normal coordinate.

Note on doorWall.ts: if a new file is used, it imports from `doorNormalizer.ts` and does not copy code.

---

### `src/components/domain/ship3d/editor/editorDrag.ts` (service, event-driven)

**Analog:** `src/components/domain/ship3d/tokens/tokenDrag.ts` (exact). Reuse it as it stands, and wrap it (do not fork it).

**Exports to reuse** (lines 19-93):
```ts
export const DRAG_THRESHOLD_PX = 5;
export type DragState =
  | { phase: 'idle' }
  | { phase: 'pending'; tokenId: string; press: PointerSample }
  | { phase: 'dragging'; tokenId: string; press: PointerSample; last: PointerSample };
export function pressToken(state: DragState, tokenId: string, sample: PointerSample): DragState
export function moveDrag(state: DragState, sample: PointerSample): { state: DragState; started: boolean }
export function releaseDrag(state: DragState, _sample: PointerSample): { state: DragState; outcome: ReleaseOutcome; tokenId?: string }
export function cancelDrag(state: DragState, _reason: CancelReason): DragState
export function dragViewKey(mode: string, yawDeg: number, deckId: string | null | undefined): string
export function shouldCancelOnViewChange(prevKey: string, nextKey: string, state: DragState): boolean
```

The `tokenId` field carries the door or POI `id`. Add the slide-home timing (200 ms) and the D-13 hold here as pure functions. Do not add a clock: time arrives in samples or as explicit arguments, as `tokenDrag` does.

**Caveat:** `releaseDrag` returns `tap` with no time limit, which is the element rule (A3). The floor add (300 ms rule, `camera/gestures.ts`) is decided in `editorPick.ts`, not here.

---

### `src/components/domain/ship3d/editor/EditorDragLayer.tsx` (component, event-driven)

**Analog:** `src/components/domain/ship3d/tokens/TokenDragLayer.tsx` (396 lines, exact role). Read it in full at planning time. Its header, pointer adapter and ghost layer are the template.

Differences the new layer needs:
- Its verdict is the POI membership check or the door clamp, not `resolveDrop` (occupancy and hidden-room checks are token-only).
- Do not use its `COMMIT_SAFETY_MS = 2000` timer (`TokenDragLayer.tsx:55`). D-13 holds the ghost until the debounced re-parse lands, so the hold is driven by a parse-revision prop, not a timer.
- Keep the same `createDragLock()` call pattern (synchronous, before camera-controls reads the pointer down).
- Use `prefersReducedMotion()` (`useOrientationTransition.ts`) for the 200 ms slide.

**Lock pattern to copy** (`ship3d/camera/dragLock.ts` L10-20, interface and factory):
```ts
export interface DragLock { /* isLocked(), lock(), unlock() ... */ }
export function createDragLock(): DragLock { /* ... */ }
```
`CameraRig.tsx:125-131` reads `dragLock.isLocked()` to set `controls.enabled`. Reuse it unchanged.

---

### `src/components/domain/ship3d/scene/gridCentre.ts` (utility, transform)

**Analog:** `core/ship_scene.py` `compute_grid_center` (lines 77-102). Python is the source of truth; the TS function must mirror it line for line.

**Formula to mirror** (`core/ship_scene.py:99-102`):
```python
if not xs: return None
center = [(min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2]
```
Inputs: shared hull and per-deck hull vertices, room polygon vertices, circle extents (`cx ± r`), and rect corners. Holes excluded. Hidden rooms included. Return null when nothing finite remains.

**Golden pattern:** `core/tests/fixtures/deck_rotation_vectors.json` is read by both a Python and a TS test. Add `core/tests/fixtures/grid_center_vectors.json` with the same shape, plus a Python test in `core/tests/test_ship_scene.py` and a TS test.

---

### `src/components/domain/ship3d/camera/cameraModes.ts` (config, request-response)

**Analog:** same file, the `'top-down'` entry (L211-213). It maps left button to ROTATE, which yaws the map.

**Current block:**
```ts
'top-down': {
  mouseButtons: { left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.TRUCK, wheel: ACTION.ZOOM },
  touches: { one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.TOUCH_TRUCK },
```
Add a new variant (for example `'editor-top-down'`) with `left: ACTION.TRUCK` (pan) and `touches.one: ACTION.TOUCH_TRUCK`, with the rest unchanged. Pass `twist={false}` from the editor (`CameraRig.tsx:68-69`). Do not change the `'top-down'` entry, which the game views use.

---

### `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (component, request-response)

**Analog:** same file. The `MapPreview` call (L294-307) is the place to add `scene3d`.

**Current call:**
```tsx
<MapPreview
  mapData={mapData}
  roomVisibility={{}}
  fill
  isGM
  editable
  viewControl={{ mode: 'local' }}
  onRoomClick={onRoomClick}
  onDoorClick={onDoorClick}
  onPoiClick={onPoiClick}
  onPoiMove={onPoiMove}
  onEmptyCellClick={onEmptyCellClick}
/>
```
Add `scene3d` (`dev3d={true}` literal, `input` from `editorSceneInput.ts`, `kind: 'preview'`, `mapId`, `behaviour: { localMode: true, twist: false }`). Pass no `modelUrl`, no `onProjectionChange` and no `onRotate`. Keep the existing 2D callbacks, since they are the fallback.

Keep the last good scene input across a failed derivation (`lastGoodParsedRef` already exists for YAML errors). This prevents a remount on each keystroke (RESEARCH Pitfall 5).

---

### `src/components/gm/views/FileEditorView.tsx` (component, event-driven)

**Analog:** same file. `onPoiMove`, `onEmptyCellClick` and `jumpToElement` (~L276-453, not excerpted here; read the range at planning time). The 3D picks and drops route to these callbacks, as the 2D ones do. Add `onDoorMove` (calls `buildDoorPositionEdit` on the live text, then `executeEdits`), reusing the same apply path as `onPoiMove`.

Route 3D picks to `jumpToElement` and the `selectionStore` highlight. Do not open GM cards (RESEARCH B5, Pitfall 7).

---

### `src/components/domain/ship3d/ui/editorPick.ts` (utility, request-response)

**Analog:** `src/components/domain/ship3d/ui/roomPick.ts` (`roomAtGrid`, `groundPointAt`), and the 22 px `PICK_RADIUS_PX` in `camera/gestures.ts:14-18`. Those files import `three`, so the pure rules go in this new three-free module.

Pure rules to implement and test:
- Priority: door, then POI, then room label, then nothing.
- Proxy radius 22 px (a 44 px square).
- Element tap: under 10 px, no time limit.
- Floor add: under 10 px and under 300 ms, inside a room only.

---

### Shared Patterns

### Surgical YAML text edits
**Source:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts` L45-56 (`TextEdit`), L129-166 (`buildPositionEdit`)
**Apply to:** `buildDoorPositionEdit`, footprint-aware membership, `buildPoiRoomMoveEdit` (goldens needed before reuse)

Rules:
- Parse with `parseDocument` and `LineCounter`. Never `yaml.dump`.
- Refuse (return null) on any `doc.errors`.
- Replace only the scalar ranges that change. Whole-value rewrites drop sibling keys (`angle`), so do not copy `buildPositionEdit`'s approach for doors.
- Write finite, rounded numbers only.

### Drag machine
**Source:** `src/components/domain/ship3d/tokens/tokenDrag.ts` L19-93
**Apply to:** POI drag, door drag, and the cancel rules (deck switch, Escape, pointer cancel)

### Camera lock
**Source:** `src/components/domain/ship3d/camera/dragLock.ts` L10-20; consumed by `CameraRig.tsx:125-131`
**Apply to:** all element drags. Lock must be synchronous.

### Door wall rule
**Source:** `src/components/domain/encounter/doors/doorNormalizer.ts` L580-610
**Apply to:** the door clamp. Export and reuse; do not reimplement.

### Membership point and picks
**Source:** `src/components/domain/ship3d/tokens/tokenDrop.ts:75` (`roomAtGrid(input.rooms, cell.x + 0.5, cell.y + 0.5)`)
**Apply to:** the builder and the 3D verdict use the same cell-centre point (decision A2).

### Validation and tests
**Source:** `src/components/gm/views/deckplan/__tests__/deckplanYamlEdits.test.ts`
**Apply to:** all builder goldens. Test the written text, not only the numbers.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/components/domain/ship3d/editor/editorDrag.ts` slide-home timing | service | timing | No existing 200 ms slide timer in the pure layer. `TokenDragLayer` does the slide in the component. Planner should keep the timing pure, with time passed in |
| Parse-revision signal (D-13) | state | event-driven | None exists. `DeckplanPreviewPane.tsx` `doParse` (L145-184) has no revision counter. Add a counter that bumps on each successful parse |
| Ghost hold until re-parse | component | event-driven | No analog. `TokenDragLayer` uses a 2-second safety timer, which conflicts with D-13 |
| Wall-normal clamp for diagonal doors (A6) | utility | transform | No analog for `(cos a, sin a)` slide. Use the `generate/doors.ts` rotation convention |

## Metadata

**Analog search scope:** `src/components/gm/views/deckplan/`, `src/components/domain/ship3d/` (tokens, camera, ui), `src/components/domain/encounter/doors/`, `core/ship_scene.py`, `core/tests/fixtures/`
**Files read directly:** `deckplanYamlEdits.ts` (L20-229, L360-383 by reference), `tokenDrag.ts` (all), `doorNormalizer.ts` (L580-620), `DeckplanPreviewPane.tsx` (L280-315)
**Files cited from RESEARCH.md without a fresh read:** `TokenDragLayer.tsx`, `dragLock.ts`, `cameraModes.ts`, `roomPick.ts`, `FileEditorView.tsx`, `ship_scene.py`, `sceneInput.ts`. Re-verify line numbers before the plan cites them.
**Pattern extraction date:** 2026-12-17
