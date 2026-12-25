# Phase 41: Map Surfaces on 3D - Pattern Map

**Mapped:** 2026-12-16
**Files analyzed:** 16 (11 modified, 5 new)
**Analogs found:** 13 / 16

Scope follows the UI-SPEC revision 2 plus its 2026-12-16 Amendment (players see every ship room; no thumbnails; STATUS has local gestures). RESEARCH Q2 to Q5 are still open and noted where they change a pattern. All analog paths below were checked with `git ls-files` and are tracked source.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `core/payload_builder.py` (modify) | service (payload builder) | request-response | itself, encounter `model_settings` block (lines 200-208) | exact |
| `docs/schemas/schema-ships.md` (modify) | docs | n/a | itself, `### model_settings payload` (lines ~130-139) | exact |
| `src/types/gmConsole.ts` (modify) | type | transform | itself, `ShipDeckData` (lines 21-40) | exact |
| `src/components/domain/ship3d/surface/webglLease.ts` (new) | utility (module-scoped counter) | event-driven | none in repo | no analog |
| `src/components/domain/ship3d/surface/useWebGLLease.ts` (new) | hook | event-driven | R3F `useThree` usage in `hideOverlays.tracer.test.tsx` (test only) | role-match (partial) |
| `src/components/domain/ship3d/ShipMapSurface.tsx` (new) | component (switch) | request-response | `gm/views/EncounterView.tsx` `showShip3D ? Ship3DView : MapPreview` (~lines 605-615) | role-match |
| `src/components/domain/ship3d/scene/shipSceneInput.ts` (new, optional) | utility (adapter) | transform | `ship3d/scene/sceneInput.ts` `playerSceneInput` (lines 124-127) | exact |
| `src/components/gm/MapPreview.tsx` (modify to thin wrapper) + `MapPreview2D.tsx` (new split) | component | request-response | itself (925 lines, 2D body moves unchanged) | exact |
| `src/components/gm/MapPreviewCard.tsx` (new, extracted) | component | request-response | `gm/EncounterPanel.tsx` MAP PREVIEW card (~lines 425-470) | exact |
| `src/components/gm/views/BridgeView.tsx` (modify: S1 + star-map mirror) | component | request-response | itself, `GmBridgeMapPanel` star maps (lines 695-716) and `GmBridgeShipPanel` (738-770) | exact |
| `src/components/domain/dashboard/sections/StatusSection.tsx` (modify: S2) | component | request-response | itself, `EncounterMapDisplay` mount (lines 446-461) | exact |
| `src/components/domain/hologram/HologramCanvas.tsx` (modify: `transparent` prop) | component | request-response | itself, `Canvas` props (lines 125-136) | exact |
| `src/entries/SharedConsole.tsx` (modify: star-map mount rule) | component | event-driven | itself, conditional star-map mounts (lines 976-1008) | exact |
| `src/components/gm/views/EncounterView.tsx` (modify: `preview` tool, S3) | component | request-response | itself, `ENCOUNTER_TOOLS` (78-85) and `SlideOutPanel` blocks (675-735) | exact |
| `src/components/domain/ship3d/surface/__tests__/webglLease.test.ts` (new) | test | n/a | `src/components/domain/ship3d/camera/__tests__/poseStore.test.ts` | role-match |
| `src/components/domain/ship3d/surface/__tests__/useWebGLLease.test.tsx` (new) | test | event-driven | `src/components/domain/ship3d/__tests__/Ship3DView.test.tsx` (mock block lines 19-25) | role-match |
| `src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx`, `BridgeView.starMaps.test.tsx`, `EncounterView.preview.test.tsx` (new) | test | n/a | `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx` | exact |
| `.planning/PARITY.md` (modify, rows 43-47 + glb lines) | docs | n/a | existing numbered table, rows 1-42 | exact |

## Pattern Assignments

### `core/payload_builder.py` (service, request-response)

**Analog:** itself, encounter `model_settings` path (lines ~200-208).

**Fallback pattern to copy** (a settings failure never fails the payload):
```python
        try:
            model_settings = model_settings_for_player(
                deckplan, self._loader.data_dir, location_dir, state.get('encounter_room_visibility') or {})
        except Exception:
            logger.warning('model_settings skipped for %s', location_dir, exc_info=True)
            model_settings = {'grid_center': grid_center_for(deckplan), 'accents': {}}
        response['location_data']['model_settings'] = model_settings
```

**Ship payload to extend** (`ship_deck_data`, lines ~95-108):
```python
            'ship_deck_data': {
                'is_multi_deck': True,
                'manifest': wire_non_finite(manifest),
                'current_deck': wire_non_finite(normalize_deck_poi({**default_deck, 'deck_id': default_deck['id']})),
                'current_deck_id': default_deck['id'],
                'slug': 'deckplan',
            },
```

**Apply:** add `'model_settings'` to `ship_deck_data` per request, beside the existing `withhold_ship_deck_fog` call (lines ~166-172). Use `grid_center_for(deckplan)` for the fallback. Accents must be filtered with `filter_accents_for_player` using the owner-ruled map from `ship_deck_visibility(state, ship_slug, visibility)` (`core/encounter_shafts.py:251`), not the raw `encounter_room_visibility`. Do not add viewer-filtered accents to the TTL-cached `_load_ship_deck`. Keep `model_settings_raw` in the cached result (RESEARCH Pattern 3).

**Per UI-SPEC amendment:** players see every room, so no room-visibility filter is added to `ship_deck_data` itself. Only the accent filter applies.

### `docs/schemas/schema-ships.md` (docs)

**Analog:** itself, `### model_settings payload` (keys `deck_spacing`, `grid_center`, `accents`).

**Apply:** document the new `ship_deck_data.model_settings` key in the same commit (CLAUDE.md Schema Sync). Update the pin in `core/tests/test_model_settings.py`.

### `src/types/gmConsole.ts` (type)

**Analog:** itself, `ShipDeckData` (lines ~21-40). `current_deck` is typed only as `{ deck_id; name; unit_size; rooms }`.

**Apply:** widen `current_deck` with `id`, `level`, `rotation`, `rotation_structure_fault`, `door_structure_fault` (read by `sceneInput.ts` lines 130-131, 140, 177-179). Run `pnpm run typecheck`.

### `src/components/domain/ship3d/scene/shipSceneInput.ts` (adapter, transform) - optional

**Analog:** `src/components/domain/ship3d/scene/sceneInput.ts`, `playerSceneInput`, lines ~124-127:
```ts
  const location = isObj(locationData) ? locationData : {};
  const map = isObj(location.map) ? location.map : {};
  const deck = isObj(map.current_deck) ? map.current_deck : {};
  const settings = isObj(location.model_settings) ? location.model_settings : {};
```

**Apply:** call `playerSceneInput({ model_settings: shipModelSettings, map: shipDeckData })` from S1, S2 and S3. Do not change `playerSceneInput`. `ship_deck_all_decks` is a map keyed by deck id, not the array `gmSceneInput` expects (RESEARCH Finding 27), so convert it in the adapter if a multi-deck input is needed.

### `src/components/domain/ship3d/ShipMapSurface.tsx` (component switch, request-response) - NEW

**Analog:** `src/components/gm/views/EncounterView.tsx` around lines 605-615, the existing 3D-or-2D choice:
```tsx
        ) : currentDeckMapData ? (
          <MapPreview
            mapData={currentDeckMapData}
            roomVisibility={shownMapInputs.roomVisibility}
            doorStatus={shownMapInputs.doorStatus}
            showAllRooms={true}
            tokens={shownMapInputs.encounterTokens}
            isGM={true}
            fill={true}
```
(The `showShip3D` branch above it renders `Ship3DView` with `encounter` props.)

**Decision rules to reuse, not re-implement:**
- `show3DEncounter({ dev3d, modelUrl, deckCount, hasCentre, buildable })` at `src/components/domain/ship3d/surfaceChoice.ts:92-96`. Returns false unless `dev3d === true`.
- Caller passes the same props it gives the 2D map today. Callers never read `dev_3d` directly (UI-SPEC Mount rules).
- Lease check: `takeLease()` first; if refused, render `EncounterMapDisplay` (2D).

### `src/components/domain/ship3d/surface/webglLease.ts` and `useWebGLLease.ts` (utility/hook) - NEW

**No codebase analog.** Use RESEARCH Pattern 1 as the design, with the cap of 3 from UI-SPEC Open Item 9.

```ts
export const MAX_LIVE_CANVASES = 3;
let live = 0;
export function takeLease(): boolean {
  if (live >= MAX_LIVE_CANVASES) return false;
  live += 1;
  return true;
}
export function giveLease(): void {
  live = Math.max(0, live - 1);
}
export function liveCanvasCount(): number {
  return live;
}
```

Release inside the R3F tree, so `useThree` gives the live `gl` (RESEARCH Pattern 1):
```tsx
function ReleaseContext({ onRelease }: { onRelease: () => void }) {
  const gl = useThree((state) => state.gl);
  useEffect(() => () => {
    gl.forceContextLoss();
    onRelease();
  }, [gl, onRelease]);
  return null;
}
```

**Why synchronous:** R3F 9.5 releases the context 500 ms after unmount (`node_modules/@react-three/fiber/dist/events-5a94e5eb.esm.js:15822-15837`). The forced loss in cleanup avoids that window (RESEARCH Pitfall 1). Assumption A2 (cleanup ordering) must be tested with fake timers.

**Also:** `webglcontextlost` handler unmounts the Canvas and shows 2D, logging one `console.warn` (UI-SPEC Open Item 12).

### `src/components/gm/MapPreview.tsx` and `MapPreview2D.tsx` (component, request-response)

**Analog:** the existing `MapPreview.tsx` (925 lines, about 40 props). Move its body unchanged into `MapPreview2D.tsx`. `MapPreview.tsx` becomes a thin wrapper that chooses `ShipMapSurface` (3D) or `MapPreview2D` (2D).

**Importers that must keep working:** `gm/EncounterPanel.tsx:29`, `gm/views/EncounterView.tsx:29`, `gm/views/deckplan/DeckplanPreviewPane.tsx:19`. `DeckplanPreviewPane` keeps the 2D body until Phase 42 (EDIT-07), so it imports `MapPreview2D` directly.

### `src/components/gm/MapPreviewCard.tsx` (component, extracted) - NEW

**Analog:** `src/components/gm/EncounterPanel.tsx` MAP PREVIEW card (~lines 425-470). `EncounterPanel` is self-fetching (`useEffect` at ~83-121) and writes via `encounterApi.toggleRoom`, `setDoorStatus`, `switchLevel` (~186-235). Do not mount it whole in S3 (RESEARCH Finding 3, Pitfall 7).

**Apply:** extract only the card. It receives the ENCOUNTER view's bundle and callbacks as props. The callbacks are the ones `EncounterPanel` already passes to `MapPreview`.

Open decision (RESEARCH Q5): UI-SPEC OI-1 says "mount `EncounterPanel` inside the slide-out". The extraction departs from that Default and needs recording in the plan.

### `src/components/gm/views/BridgeView.tsx` (S1 + star-map mirror)

**Star-map analog** (lines ~695-716): all three canvases mount together, and two are hidden with `visibility: hidden` through the `hidden` class:
```tsx
      <GalaxyMap
        data={starMapData}
        hidden={mapState.mode !== 'galaxy'}
        paused={mapState.mode !== 'galaxy'}
      />
      {mapState.systemSlug && (
        <SystemMap ... hidden={mapState.mode !== 'system'} ... />
      )}
      {mapState.systemSlug && mapState.bodySlug && (
        <OrbitMap ... hidden={mapState.mode !== 'orbit'} ... />
      )}
```
**Apply (OI-4):** `{mapState.mode === 'galaxy' && <GalaxyMap ... />}` and the same for system and orbit. Keep `paused` on the active map. Keep ref calls null-safe.

**S1 analog** (`GmBridgeShipPanel`, lines ~738-770): today it renders `EncounterMapDisplay` with `isGM={false}` and `viewPadding={5}`, read-only. Replace the call with `ShipMapSurface`, passing the same props. Mount only while `gmTab === 'ship'`. Set-location (`gmConsoleApi.setShipLocation`, lines ~66-75) is unchanged.

### `src/components/domain/dashboard/sections/StatusSection.tsx` (S2)

**Analog:** the existing deck-map mount (lines ~446-461):
```tsx
      <div
        className="status-map-layout"
        ref={layoutRef}
        onClick={() => selectedRow && triggerDismiss()}
      >
        {/* Deck map */}
        <div
          className={`status-map-fill glitch-enter${hasCrisis ? ' crisis-tint' : ''}`}
          ref={mapFillRef}
        >
          {activeDeckData ? (
            <EncounterMapDisplay
              locationData={{ slug: 'campaign_ship', name: ship.name || 'USCSS Morrigan', type: 'ship', map: activeDeckData }}
              isGM={false}
              currentLevel={currentDeckLevel}
              totalLevels={shipDeckTotalDecks || 1}
              deckName={currentDeckName}
              viewPadding={8}
              showLegend={false}
              viewOrientation={viewOrientation}
            />
```

**Apply:**
- Swap in `ShipMapSurface` with a transparent clear (see HologramCanvas below). Keep `glitch-enter` and the crisis tint.
- Gesture contract (UI-SPEC OI-2): canvas wrapper `position:absolute; inset:0; pointer-events:auto`. Panels keep their own events. `setPointerCapture` on pointer down. A move of 10 px or more sets a one-shot flag that suppresses the click on `status-map-layout` (line ~443, `onClick={() => selectedRow && triggerDismiss()}`).
- `touch-action: none` on the canvas element only, through `onCreated` (see `disableCanvasTouchAction`, HologramCanvas line 95). `overscroll-behavior: contain` on `status-map-fill`.
- No caption. Deck nav stays 2D chrome with its existing `stopPropagation`.

### `src/components/domain/hologram/HologramCanvas.tsx` (transparent prop)

**Analog:** itself, lines ~125-136:
```tsx
  const phoneCanvasProps = phoneBudget ? { frameloop: 'demand' as const, onCreated: disableCanvasTouchAction } : {};

  return (
    <div className="ship-hologram-view">
      <HologramErrorBoundary resetKey={resetKey} isGM={isGM} gmHint={gmHint}>
        <Canvas
          dpr={dpr}
          camera={{ position: [-70, 55, 70], fov: 35, near: 0.1, far: 5000 }}
          gl={{ antialias: true, alpha: false }}
          {...phoneCanvasProps}
        >
          <color attach="background" args={['#000000']} />
```

**Apply:** add a `transparent?: boolean` prop. When true, set `gl={{ alpha: true }}` and skip `<color attach="background">`. The default stays identical so the other surfaces are unchanged. Reuse the `phoneCanvasProps` spread for the phone budget.

### `src/entries/SharedConsole.tsx` (star-map mount rule, S5 review)

**Analog:** itself, conditional mounts at lines ~976, ~990, ~1008. `GalaxyMap` mounts in galaxy or system mode, and `SystemMap` and `OrbitMap` mount per mode. Today `hidden` keeps the outgoing canvas alive. Apply the same conditional-render rule as BridgeView.

**Open (RESEARCH Q4):** keep the galaxy canvas through a system transition, then drop it when `galaxyTransition === 'idle'`. Confirm the reveal animation still plays on mount.

### `src/components/gm/views/EncounterView.tsx` (S3 tool rail)

**Tool rail analog** (lines ~78-85):
```tsx
const ENCOUNTER_TOOLS: ToolRailButton[] = [
  { key: 'locations', icon: <ApartmentOutlined />, tooltip: 'Locations' },
  { key: 'tokens', icon: <TeamOutlined />, tooltip: 'Token Palette' },
  { key: 'portraits', icon: <UserOutlined />, tooltip: 'NPC Portraits' },
  { key: 'terminals', icon: <MessageOutlined />, tooltip: 'Terminals' },
  { key: 'documents', icon: <FileTextOutlined />, tooltip: 'Documents' },
  { key: 'janus', icon: <RobotOutlined />, tooltip: 'JANUS' },
];
```

**Panel analog** (lines ~675-688; each tool uses the same shape):
```tsx
        <SlideOutPanel open={activePanel === 'tokens'} title="Token Palette" onClose={closePanel}>
          ...
        </SlideOutPanel>
```

**Apply:**
- Add `{ key: 'preview', icon: <EyeOutlined />, tooltip: 'Map Preview' }`.
- Add `<SlideOutPanel open={activePanel === 'preview'} title="Map Preview" onClose={closePanel}>` with the S3 surface inside.
- Conditional render only: `SlideOutPanel` returns `null` when closed (`gm/layout/SlideOutPanel.tsx:12`), so the Canvas unmounts at close and the lease releases then. The slide-out has no exit overlap.
- Caption: reuse `DEV_CAPTION` (line 73), giving `{location name} · 3D PREVIEW (DEV)`.

### Test patterns

**Mock pattern for R3F** (`src/components/domain/ship3d/__tests__/Ship3DView.test.tsx`, lines ~19-25):
```ts
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }: { children?: ReactNode }) => <div>{children}</div> }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Bounds: () => null, useProgress: () => ({ active: false, progress: 0 }) }));
```
**Caveat (RESEARCH Pitfall 11):** a mock Canvas never calls `forceContextLoss`. The lease test needs a fake `gl` with a `forceContextLoss` spy, mounted through a test Canvas that runs cleanup. Use fake timers for the 500 ms window.

**Dev switch test pattern:** `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx`. Copy it for the BridgeView and preview tests, and assert `buildSceneModel` is never called with `dev_3d` off.

**Pose store test pattern:** `src/components/domain/ship3d/camera/__tests__/poseStore.test.ts`. Use it for the `janus.ship3d.pose.bridge.<slug>` and `janus.ship3d.pose.status.<slug>` keys, which must differ from `janus.ship3d.pose.<slug>`. Shape `{v:1, wire, pose}`.

### `.planning/PARITY.md` (docs)

**Analog:** the existing numbered table (rows 1-42). Status key: `pending`, `done`, `deviation-accepted`, `pending-user-decision`, `pending-later-phase`.

**Apply:** append rows 43 to 47 exactly as in UI-SPEC "Parity Checklist Seed", plus the three `glb ship parity` checklist lines. No thumbnail row.

## Shared Patterns

### Surface gate (dev switch and fallback)
**Source:** `src/components/domain/ship3d/surfaceChoice.ts:28-32, 92-96`
**Apply to:** `ShipMapSurface`, S1, S2, S3
- Use `show3DEncounter`, not `show3D`. Zero decks, no centre, or builder throw stays 2D.
- No caller reads `dev_3d` directly.

### Conditional mount, never `display:none`
**Source:** `gm/views/BridgeView.tsx` `gmTab === 'ship' && ...`, `dashboard/BridgeView.tsx` `tab === 'status' && ...`, `SlideOutPanel` returning null
**Apply to:** every Phase 41 Canvas and every star-map canvas.

### Payload fallback
**Source:** `core/payload_builder.py` encounter `model_settings` try/except (lines ~202-208)
**Apply to:** the new ship `model_settings` block.

### Phone budget
**Source:** `HologramCanvas.tsx` `phoneBudget` prop, `phoneCanvasProps` (`frameloop: 'demand'`, `disableCanvasTouchAction`), used by `EncounterHologram.tsx:952`
**Apply to:** S1, S2, S3 with the `phoneBudget` profile.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/components/domain/ship3d/surface/webglLease.ts` | utility | event-driven | No module-scoped WebGL lease exists. Use RESEARCH Pattern 1 |
| S2 gesture layer (pointer capture, 10 px tap rule, click suppression) | hook/UI | event-driven | No existing pointer-over-panel layer. Use UI-SPEC "Gesture contract for STATUS" |

## Open Items That Change Patterns

- **RESEARCH Q2:** D-04 (passive STATUS) versus OI-2 (local gestures). This pattern assumes OI-2 (gestures), as the UI-SPEC amendment does.
- **RESEARCH Q3:** thumbnails. This pattern assumes no thumbnails (OI-3). ROADMAP criterion 3 still names them.
- **RESEARCH Q5:** S3 mounts the extracted `MapPreviewCard`, not the whole `EncounterPanel`.

## Metadata

**Analog search scope:** `src/components/domain/ship3d/`, `src/components/domain/hologram/`, `src/components/domain/dashboard/`, `src/components/gm/`, `src/entries/`, `core/payload_builder.py`
**Files read directly:** CONTEXT, RESEARCH, UI-SPEC, EncounterView.tsx (excerpts), HologramCanvas.tsx (excerpts), StatusSection.tsx (excerpts), SlideOutPanel.tsx, payload_builder.py (excerpts), surfaceChoice.ts (excerpt), Ship3DView.test.tsx (head)
**Analogs verified tracked:** `git ls-files` run on all cited analog paths
**Pattern extraction date:** 2026-12-16
