---
phase: 38-scene-contract-and-3d-generation
reviewed: 2026-12-03T00:00:00Z
depth: quick
files_reviewed: 76
files_reviewed_list:
  - codemaps/backend.md
  - codemaps/frontend.md
  - config/settings.py
  - core/data_loader.py
  - core/deck_rotation.py
  - core/payload_builder.py
  - core/ship_scene.py
  - core/tests/fixtures/deck_rotation_vectors.json
  - core/tests/fixtures/ship_scene_base_alpha.json
  - core/tests/test_deck_rotation.py
  - core/tests/test_deckplan_passthrough.py
  - core/tests/test_encounter_hologram.py
  - core/tests/test_model_settings.py
  - core/tests/test_ship_scene.py
  - core/views/encounter.py
  - docs/schemas/schema-encounters.md
  - docs/schemas/schema-ships.md
  - src/components/domain/encounter/EncounterMapRenderer.tsx
  - src/components/domain/encounter/EncounterView.tsx
  - src/components/domain/encounter/__tests__/EncounterMapRenderer.rotationRefusal.test.tsx
  - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
  - src/components/domain/encounter/__tests__/deckplanFault.test.ts
  - src/components/domain/encounter/deckplanFault.ts
  - src/components/domain/hologram/HologramCanvas.tsx
  - src/components/domain/hologram/ShipHologram.tsx
  - src/components/domain/hologram/ShipHologramView.css
  - src/components/domain/hologram/ShipHologramView.tsx
  - src/components/domain/hologram/__tests__/HologramCanvas.boundary.test.tsx
  - src/components/domain/hologram/__tests__/hologramStyle.test.ts
  - src/components/domain/hologram/hologramStyle.ts
  - src/components/domain/ship3d/GeneratedShip.tsx
  - src/components/domain/ship3d/Ship3DView.tsx
  - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
  - src/components/domain/ship3d/__tests__/surfaceChoice.test.ts
  - src/components/domain/ship3d/scene/__tests__/areaGoldens.test.ts
  - src/components/domain/ship3d/scene/__tests__/buildParts.test.ts
  - src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts
  - src/components/domain/ship3d/scene/__tests__/contract.test.ts
  - src/components/domain/ship3d/scene/__tests__/deckPlate.test.ts
  - src/components/domain/ship3d/scene/__tests__/deckRotation.test.ts
  - src/components/domain/ship3d/scene/__tests__/doorGoldens.test.ts
  - src/components/domain/ship3d/scene/__tests__/geometryKey.test.ts
  - src/components/domain/ship3d/scene/__tests__/hullShell.test.ts
  - src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts
  - src/components/domain/ship3d/scene/__tests__/parity.test.ts
  - src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts
  - src/components/domain/ship3d/scene/__tests__/sceneFault.test.ts
  - src/components/domain/ship3d/scene/__tests__/sceneInput.test.ts
  - src/components/domain/ship3d/scene/__tests__/tracer.test.ts
  - src/components/domain/ship3d/scene/buildSceneModel.ts
  - src/components/domain/ship3d/scene/contract.ts
  - src/components/domain/ship3d/scene/deckRotation.ts
  - src/components/domain/ship3d/scene/generate/buildParts.ts
  - src/components/domain/ship3d/scene/generate/doors.ts
  - src/components/domain/ship3d/scene/generate/floors.ts
  - src/components/domain/ship3d/scene/generate/hull.ts
  - src/components/domain/ship3d/scene/generate/rooms.ts
  - src/components/domain/ship3d/scene/generate/shapes.ts
  - src/components/domain/ship3d/scene/geometryKey.ts
  - src/components/domain/ship3d/scene/sceneFault.ts
  - src/components/domain/ship3d/scene/sceneInput.ts
  - src/components/domain/ship3d/scene/windingNormalise.ts
  - src/components/domain/ship3d/surfaceChoice.ts
  - src/components/gm/EncounterPanel.tsx
  - src/components/gm/views/EncounterView.tsx
  - src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx
  - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
  - src/components/gm/views/deckplan/RotationWarningStrip.tsx
  - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.rotationWarnings.test.tsx
  - src/components/gm/views/deckplan/__tests__/rotationWarnings.test.ts
  - src/components/gm/views/deckplan/rotationWarnings.ts
  - src/components/gm/views/useLocationMapBundle.ts
  - src/entries/SharedConsole.tsx
  - src/services/encounterApi.ts
  - src/types/encounterMap.ts
  - src/types/gmConsole.ts
findings:
  critical: 0
  warning: 4
  info: 3
  total: 7
status: issues_found
---

# Phase 38: Code Review Report

**Reviewed:** 2026-12-03
**Depth:** quick (pattern scan, plus a targeted read of every non-test source file and the phase diffs of the Python and wiring code)
**Files Reviewed:** 76 (test files were scanned for reliability problems only)
**Status:** issues_found

## Summary

The scan found no hardcoded secrets, no `eval`/`innerHTML`/`dangerouslySetInnerHTML`, no empty `catch` blocks and no `as any` or `@ts-ignore` in the phase's non-test source. `tsc --noEmit` is clean. Ruff is not installed in this environment, so Python lint was not run.

The security-sensitive parts hold up on a read:
- `read_model_settings` stays inside the data directory, refuses symlinks, caps the file size and uses `yaml.safe_load`.
- Accent output is whitelisted and filtered by `is_room_hidden`, so the filtering matches the client rule `roomVisibility[id] !== false`.
- The player 3D model drops hidden rooms and doors and leaves hidden room ids out of `userData.rooms`.

The findings below are correctness and robustness gaps. WR-01 is the tracked open item.

## Warnings

### WR-01: A map with decks but no usable `grid_center` renders nothing in 3D instead of falling back to 2D (known open item)

**File:** `src/components/domain/ship3d/surfaceChoice.ts:21-24`, `src/components/domain/ship3d/scene/buildSceneModel.ts` (`if (!centre || ...) return finish(empty)`), `src/components/domain/ship3d/Ship3DView.tsx` (`if (!model || model.nodes.length === 0) return null;`)
**Issue:** `show3D` decides on `dev3d` plus `deckCount >= 1` only. When the server sends no centre, the model has zero nodes and `Ship3DView` returns `null`. A centre can be missing in two ways. The deckplan can have no finite coordinates. Or `payload_builder` can hit its `except Exception` fallback and `grid_center_for` can return None. The caller has already chosen `showShip3D`, so the 2D map is suppressed. The result is an empty pane on both the player display and the GM tactical map. This only happens with `JANUS_DEV_3D` on, so the live 2D path is unaffected. A GM or player on the dev switch sees a blank screen with no error text.
**Fix:** Make the surface choice depend on the model being drawable. For example, add `hasCentre` to `Show3DArgs`:
```ts
export function show3D({ dev3d, modelUrl, deckCount, hasCentre }: Show3DArgs): boolean {
  if (dev3d !== true) return false;
  if (typeof modelUrl === 'string' && modelUrl.length > 0) return true;
  return deckCount >= 1 && hasCentre;
}
```
Both callers pass `hasCentre: input?.settings.gridCenter != null`. A rotation or door fault with no centre still needs the fault screen, so also keep 3D when the gate would fault. Easiest is to drop to 2D, since the 2D map shows the same fault screen.

### WR-02: `.nan` or `.inf` deck rotation puts invalid JSON on the player SSE and GM listing wires, so the "invalid rotation" fault screen is unreachable

**File:** `core/encounter_utils.py:239` (adjacent decks), `core/views/encounter.py:536` (`'rotation': d.get('rotation', 0)`), `current_deck` in `core/payload_builder.py` (raw deck dict)
**Issue:** Phase 38 defines NaN and infinity as invalid rotations (`normalized_rotation`, `core/tests/test_deck_rotation.py:74`). The wire still carries the raw authored value. I confirmed that PyYAML loads `.nan` as `nan`, and `json.dumps` and `JsonResponse` emit it as the bare token `NaN` or `Infinity`. `sse_broadcaster.py:26` calls `json.dumps(data, default=str)` with the default `allow_nan=True`. The browser's `JSON.parse` rejects those tokens, so a single `rotation: .nan` breaks the whole active-view event or the all-decks response. The client never gets to its fault gate. `build_deck_hulls` already coerces rotation with `_finite_number`, so only these raw paths are exposed.
**Fix:** Coerce non-finite rotations to a JSON-safe form at the three raw sites. For example, pass `_finite_number(deck.get('rotation'), 0)` through unless the loader has flagged the fault. If the client needs to see a bad value, send a string such as `'nan'`, which the TS `normalizedRotation` already rejects. Add a payload test with a `.nan` rotation that asserts the response parses.

### WR-03: The fault gate fails open when a validator throws

**File:** `src/components/domain/ship3d/scene/sceneFault.ts:75-94` (`safe(false, ...)` in `sceneFault`)
**Issue:** The 3D surface is meant to refuse a faulty deckplan on every path. `sceneFault` wraps `rotationFaultKind` and `validateDoorStructure` in `safe(false, ...)`. If either throws on odd authored data, for example a door entry that breaks the validator, the result is "no fault", and the model is built and drawn. The 2D wrapper (`EncounterMapRenderer`) calls the same validators unguarded. A throw there goes to the React error boundary, which fails closed. The 3D path is therefore weaker than 2D for exactly the malformed-data cases the gate exists for. It also hides the cause, because the catch is silent.
**Fix:** On a caught exception, return a fault instead of `false` (`safe(true, ...)`), or at least `console.error` the exception. A fault with empty detail lines is acceptable. Alternatively, let it throw inside the `HologramCanvas` boundary, as 2D does.

### WR-04: Room accent changes do not rebuild or repaint, so accent colours go stale

**File:** `src/components/domain/ship3d/scene/buildSceneModel.ts:127-143` (`nodeGeometryKeyPart`), `src/components/domain/ship3d/Ship3DView.tsx:57-65` (memo comparator), `src/components/domain/ship3d/scene/generate/buildParts.ts` (`applyNodeStyles` reads `s.extras`)
**Issue:** `userData.accent` is stamped on a room node and baked into `part.extras` at build time. It is not part of `nodeGeometryKeyPart`. `GeneratedHologram` and the `GeneratedShip` `useMemo` both key on `model.key` alone. Editing `accents` in `model.yaml` without changing geometry produces the same key, so the colours do not update until some geometry changes or the page reloads. A player is similarly affected when the server begins sending an accent for an already revealed room. This is inconsistent with the stated rule that `key` fingerprints everything that drives the look, apart from `revealed` and door status, which have prop-driven update paths. Accent has none.
**Fix:** Include `node.userData.accent` in the room entry of `nodeGeometryKeyPart` (`{ kind, id, floorY, geometry, accent: node.userData.accent }`). That rebuilds on an accent change and costs nothing for unchanged maps.

## Info

### IN-01: Console warnings repeat on every poll and several times per build

**File:** `src/components/domain/ship3d/scene/contract.ts:67-71` (`resolveDeckSpacing`), `src/components/domain/ship3d/scene/generate/shapes.ts:101-134` (`roomShapeParts`), `buildSceneModel.ts` (door-drop `console.warn`)
**Issue:** The docs say an invalid `deck_spacing` gets "exactly one console.warn". The player's `playerSceneInput` and `buildSceneModel` re-run whenever `locationData` changes identity, which is on every SSE update. `roomShapeParts` runs up to three times per room per build: `roomOutlines` in the model, then `roomSlabGeometry` and `roomOutlineSegments`. A single bad shape or spacing therefore logs repeatedly.
**Fix:** Dedupe warnings by message in a module-level `Set`, as `core/deck_rotation.py` does for its log. Alternatively, log only in the model builder, not in the generators.

### IN-02: A ghost deck with no id inherits the active deck id, which can create duplicate hull node ids

**File:** `src/components/domain/ship3d/scene/sceneInput.ts:150-155` (`id: idOf(entry.id) || deckId`)
**Issue:** When `deck_hulls` is absent, the hull list is the current deck plus its ghost decks. A ghost entry with a non-string id falls back to `deckId`. Two hull nodes can then share the id `hull:<deckId>`. The server only emits ghosts with string ids, so this is theoretical. It also shows that `ghostRoom` drops the room `type`, so a ghost corridor is styled as a room.
**Fix:** Skip hull entries whose id is not a non-empty string. Optionally carry `type` through `ghostRoom`.

### IN-03: The all-decks listing now also exposes `doors` and unfiltered accents to every client

**File:** `core/views/encounter.py:528-546`
**Issue:** This extends the accepted AR-35-01 exposure, and the code comment records it as T-38-11. It is noted here only because the endpoint has no GM check. Players, or anyone on the LAN, can read hidden-room accents and door positions for hidden rooms from `/api/encounter-map/<slug>/all-decks/`, in addition to the room geometry they could already read. It is not a regression against the documented decision.
**Fix:** None required for this phase. If AR-35-01 is ever tightened, gate the whole listing on a GM session.

---

_Reviewed: 2026-12-03_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
