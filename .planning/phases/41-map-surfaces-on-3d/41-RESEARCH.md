# Phase 41: Map Surfaces on 3D - Research

**Researched:** 2026-12-16
**Domain:** Browser 3D (React Three Fiber 9.5.0 on three 0.182.0) inside a React 19 console, with a Python/Django payload change, under a WebGL context budget for iPad and phone
**Confidence:** MEDIUM. Code paths and the R3F unmount behaviour were verified in this session. The iOS WebGL limit and device behaviour are not verified. Three points conflict with the locked CONTEXT.md and need user confirmation (Open Questions Q1 to Q3).

<user_constraints>
## User Constraints (from CONTEXT.md)

Copied verbatim from `.planning/phases/41-map-surfaces-on-3d/41-CONTEXT.md`.

> **Research note (not part of the copied text):** `41-UI-SPEC.md` revision 2 records user answers OI-1 to OI-4 (2026-12-16). Two of them contradict the locked text below: OI-2 gives STATUS local gestures (against D-04), and OI-3 drops the thumbnail half of D-07. ROADMAP success criterion 3 still names thumbnails. See Open Questions Q2 and Q3. Resolve these before planning.

### Phase Boundary (Domain)

The BRIDGE ship map, the ship STATUS tab and the GM map preview (side panel and thumbnails) all render the Phase 39/40 3D view, and several 3D surfaces on one page never exhaust WebGL contexts (iPad and phone).

Requirements: SURF-01, SURF-02, SURF-03, SURF-04.

Not in this phase: deckplan editor live preview (42, EDIT-07); glb merging (44); deleting 2D (47).

Carried from Phases 39/40 (locked): 3D view behind the `EncounterMapDisplay` facade, active deck only, D-02 local orbit snaps to shared view on a GM change, D-04 gestures, phone budget ~150 draw calls / DPR cap 1.5 / `frameloop="demand"`, fog is client-side, `/terminal/` never phone-tested.

### Locked Decisions

### WebGL context strategy (SURF-04)
- **D-01:** **One Canvas per visible surface; no shared drei `View` Canvas.** A shared wrapper calls `loseContext()` on unmount. Keeps Phase 39/40 CameraRig, Html cards and `frameloop="demand"` intact. — **Reversibility:** costly — every surface mounts through the wrapper, so moving to a shared Canvas later touches all of them.
- **D-02:** **A hidden surface unmounts its Canvas and releases the context.** Never hide a Canvas with `display:none`. Remount rebuilds the scene from props. Only surfaces actually on screen hold a context.
- **D-03:** Acceptance is the roadmap criterion: switching tabs/views repeatedly with encounter, bridge, status and previews in play never leaves a blank or lost canvas on an iPad and a phone. Needs a device test; the plan must include a manual device-test checkpoint.

### STATUS tab (SURF-02)
- **D-04:** The 3D map behind the dual terminal panels is a **passive, top-down backdrop**: no gestures, so panels receive all pointer events and stay readable/usable. The camera **follows the ship's current deck** (existing deck nav / `viewOrientation`). Crisis tint is kept.

### BRIDGE tab (SURF-01)
- **D-05:** Players and GM get **local orbit/zoom/pan** with the Phase 39 D-04 gestures, top-down default.
- **D-06:** GM **set-ship-location** switches the deck and **snaps the camera to the shared view, overwriting any local pose** (same rule as 39 D-02). The existing BRIDGE selection flow stays.

### GM preview (SURF-03)
- **D-07:** The **single side-panel preview is a live 3D canvas**. **Thumbnails are static snapshots**: rendered once to a still image, then the context is released, so previews hold at most one context.
- **D-08:** `MapPreview` becomes a thin wrapper over the same facade (per ROADMAP "Reuses").

### Parity
- **D-09:** Extend `.planning/PARITY.md` with a row for every surface migrated here, each with a "glb ship parity" line.

### Claude's Discretion
- Snapshot mechanism for thumbnails (toDataURL, offscreen render) and when to refresh them.
- Wrapper API and where the visibility/unmount logic lives.
- How the STATUS backdrop sizes behind the panels.
- Device-test checklist wording.

### Deferred Ideas (OUT OF SCOPE)

### Reviewed Todos (not folded)
- "Teach janus-skills to author deckplan default_view and deck rotation" — belongs to the RETR/janus-skills work, not this phase.
</user_constraints>

<phase_requirements>
## Phase Requirements

Requirement text is copied verbatim from `.planning/REQUIREMENTS.md`.

| ID | Description | Research Support |
|----|-------------|------------------|
| SURF-01 | The BRIDGE ship map uses the 3D view | S1 is `GmBridgeShipPanel` (`src/components/gm/views/BridgeView.tsx:738-770`). It needs a 3D-capable input. `playerSceneInput` reads `location.model_settings`, which the ship payload does not carry (Finding 2). Unit tests: `Ship3DView.test.tsx`, `surfaceChoice.test.ts`. |
| SURF-02 | The ship STATUS tab shows the 3D map behind its panels | S2 is `StatusSection` (`src/components/domain/dashboard/sections/StatusSection.tsx:446-461`). It needs a transparent clear, a gesture layer and a pointer contract. `HologramCanvas` hard-codes an opaque background (Finding 13). |
| SURF-03 | The GM map preview uses the 3D view | S3 is a new ENCOUNTER tool-rail panel (`gm/views/EncounterView.tsx:78-85`). `EncounterPanel` is not imported anywhere (Finding 3). `MapPreview` is the 2D fallback in the same view (`gm/views/EncounterView.tsx:613`). |
| SURF-04 | Several 3D surfaces open on one page do not exhaust WebGL contexts on an iPad or phone | Lease counter plus unmount. R3F 9.5.0 releases a context 500 ms after unmount (Finding 9). Star maps currently hold up to three canvases (Finding 5). The iOS cap is unverified (Assumption A1). |
</phase_requirements>

## Summary

Phase 41 moves three surfaces to the Phase 39/40 3D view behind the dev switch and caps live WebGL contexts. The UI-SPEC (revision 2) is accurate on its main blocker. The 3D facade `EncounterMapDisplay` is 2D only. The ship deck payload has no `model_settings`, so BRIDGE and STATUS never pass the 3D gate today. The UI-SPEC's plan order (payload first, then star maps, lease, S1, S2, S3) is sound.

Checking the UI-SPEC against the code found five things the planner must act on. Several claims in the UI-SPEC are wrong.
1. **R3F releases a WebGL context 500 ms after unmount, not at unmount.** The UI-SPEC's lease design assumes an immediate release. Rapid tab switches can therefore stack live contexts, so the release must be forced synchronously inside the Canvas tree.
2. **The star-map budget is larger than the UI-SPEC says.** The GM BRIDGE map mirror holds up to three canvases today. The player map tab holds two in system and orbit modes. The hidden mechanism is `visibility: hidden`, not `display:none`.
3. **The ship STATUS and BRIDGE maps draw every ship room to players.** No room visibility reaches `EncounterMapDisplay` on those surfaces, and the server does not strip rooms from `ship_deck_data`. The UI-SPEC's fog rules and its "NO SCHEMATIC REVEALED" empty state assume otherwise. This is a user decision (Q1), because it is either a leak to fix or a rule to document.
4. **Two locked CONTEXT decisions are superseded by UI-SPEC answers but not updated.** D-04 (passive STATUS) conflicts with OI-2 (local gestures). D-07 (thumbnails) conflicts with OI-3 (no thumbnails), and ROADMAP success criterion 3 still names thumbnails (Q2, Q3).
5. **`EncounterPanel` is a self-fetching control panel,** not a presentational card. Mounting it whole in S3 would add a second data source and duplicate writes (`toggleRoom`, `setDoorStatus`, `switchLevel`). Extract its MAP PREVIEW card instead.

**Primary recommendation:** Resolve Q1 to Q3 with the user. Then plan the UI-SPEC's six-step order with three changes: a synchronous context release inside each Canvas, a corrected star-map budget (one canvas per mode), and extraction of the MAP PREVIEW card instead of mounting `EncounterPanel`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Ship deck `model_settings` (grid centre, viewer-filtered accents) | API / Backend | — | `core/payload_builder.py` owns the wire payload and the fog rules. The client may not infer a centre. |
| Ship room and POI fog (owner rule) | API / Backend | Browser (room visibility rule) | Server withholds POIs, vents and shaft stops (`core/encounter_shafts.py:286-296`). The browser hides rooms only through `roomVisibility[id] === false`. |
| Scene model, fault gate, `show3DEncounter` gate | Browser / Client | — | `src/components/domain/ship3d/` builds the model from the payload (`surfaceChoice.ts`, `Ship3DView.tsx`). |
| WebGL context lease, Canvas mount and release | Browser / Client | — | A module-scoped counter plus R3F Canvas lifecycle. No server concern. |
| Local camera pose (BRIDGE, STATUS) and RESET VIEW | Browser / Client | Browser `sessionStorage` | Phase 40 pose store pattern (`camera/__tests__/poseStore.test.ts` exists). Never written to the wire. |
| Set-ship-location | API / Backend | Browser (existing `gmConsoleApi.setShipLocation`) | Existing flow in `gm/views/BridgeView.tsx:66-75`. Unchanged. |
| Star-map canvas mounting (GM mirror, player map tab) | Browser / Client | — | Conditional React mounting in `gm/views/BridgeView.tsx` and `entries/SharedConsole.tsx`. |
| Deckplan editor preview (`DeckplanPreviewPane`) | Browser / Client | — | Keeps the 2D body until Phase 42 (EDIT-07). Not migrated here. |

## Findings: UI-SPEC Claims Checked Against the Code

Each row checks one claim in `41-UI-SPEC.md` (revision 2). Status is one of Confirmed, Corrected, Contradicted, or New.

| # | UI-SPEC claim | Result | Evidence |
|---|---------------|--------|----------|
| 1 | The facade `EncounterMapDisplay` is 2D only; 3D is chosen by callers | **Confirmed** | `src/components/domain/encounter/EncounterMapDisplay.tsx:96-261` renders only `EncounterMapRenderer` (2D) or an `<img>`. Callers: `gm/views/BridgeView.tsx:760`, `dashboard/sections/StatusSection.tsx:451`, `domain/encounter/EncounterView.tsx:315`. |
| 2 | The ship deck payload has no `model_settings`, so the 3D gate fails | **Confirmed** | `core/payload_builder.py:95-108` builds `ship_deck_data` (keys `is_multi_deck`, `manifest`, `current_deck`, `current_deck_id`, `slug`) and `ship_deck_all_decks` with no settings key. `model_settings` is set only for encounter locations (`core/payload_builder.py:208`: `response['location_data']['model_settings'] = model_settings`). The client reads it from `location.model_settings` (`src/components/domain/ship3d/scene/sceneInput.ts:127`: `const settings = isObj(location.model_settings) ? location.model_settings : {};`). BRIDGE and STATUS pass only `{ map: shipDeckData }`, so `gridCenter` is null and `hasCentreOf` is false. |
| 3 | The GM "side panel" preview is unmounted today (`EncounterPanel`) | **Confirmed, with a warning** | No file imports `EncounterPanel` (grep over `src` returns none). `EncounterPanel` owns its data: `useEffect` fetches at `src/components/gm/EncounterPanel.tsx:83-121` and writes via `encounterApi.toggleRoom`, `setDoorStatus`, `switchLevel` (lines 186-235). Mounting it whole duplicates the view's bundle. |
| 4 | Hidden star-map canvases use `display:none` | **Corrected** | The `.hidden` class uses visibility: `src/components/domain/maps/GalaxyMap.css:18-21` reads `.galaxy-map-container.hidden { visibility: hidden; pointer-events: none; }`. SystemMap and OrbitMap use the same rule. The canvas stays mounted and keeps its context. The conclusion (hidden canvases hold contexts) stands. The mechanism does not. |
| 5 | GM BRIDGE MAP MIRROR holds 1 context | **Corrected: up to 3** | `src/components/gm/views/BridgeView.tsx:695-716`: `GalaxyMap` is always mounted in the map tab (line 695). `SystemMap` mounts when `mapState.systemSlug` is set (line 700). `OrbitMap` mounts when `mapState.systemSlug && mapState.bodySlug` (line 708). All three can be live at once, which is the whole page budget of 3. |
| 6 | Player BRIDGE map tab holds 1 context (2 in a transition) | **Corrected: 2 in system and orbit modes** | `src/entries/SharedConsole.tsx:976` mounts `GalaxyMap` when `mapViewMode === 'galaxy' \|\| mapViewMode === 'system'` (or a transition runs), with `hidden` true in system mode (line 983). `SystemMap` mounts in system and orbit modes (line 990) and is hidden in orbit (line 1001). `OrbitMap` mounts in orbit mode (line 1008). So system mode holds two and orbit mode holds two. |
| 7 | Player star maps already mount only the active mode | **Partly** | Conditional mounts exist (`SharedConsole.tsx:976, 990, 1008`). The OI-4 change is still real, because the galaxy canvas stays mounted through system mode and the system canvas through orbit mode. The comment at line 975-977 confirms this is intended for the animation. |
| 8 | `SlideOutPanel` keeps children during the slide-out | **Contradicted** | `src/components/gm/layout/SlideOutPanel.tsx:12`: `if (!open) return null;`. Children unmount at once on close. There is no exit overlap for the preview panel. |
| 9 | R3F releases the context on unmount (the lease release is a fallback) | **Corrected: release is deferred 500 ms** | `node_modules/@react-three/fiber/dist/events-5a94e5eb.esm.js:15822-15837`. `reconciler.updateContainer(null, fiber, null, () => { ... setTimeout(() => { ... state.gl.forceContextLoss() ... }, 500); })`. The context is released 500 ms after React unmounts the Canvas, so a rapid remount holds two contexts for that window. |
| 10 | Dashboard keeps the outgoing tab during exit | **Confirmed, bounded** | `src/components/domain/dashboard/BridgeView.tsx:140-143` swaps after a 120 ms timer. Line 177 renders the exiting section, and the incoming section mounts only after the swap. Only one tab section is live at a time, apart from the R3F 500 ms window (Finding 9). The dashboard passes no `isExiting` flag to `StatusSection`, so the planner must thread one through to release at exit start. |
| 11 | jsdom with a WebGL stub | **Corrected** | `vitest.config.ts:4-8` sets `environment: 'jsdom'` and has no `setupFiles`. Existing tests mock per file: `src/components/domain/ship3d/__tests__/Ship3DView.test.tsx:19` is `vi.mock('@react-three/fiber', () => ({ Canvas: ... }))`. There is no global WebGL stub. |
| 12 | Hidden rooms are absent for the player-shaped payload (no node) | **Contradicted (see Q1)** | The server does not remove rooms. The documented fog chain removes POIs, shaft stops and vents (`core/encounter_shafts.py:286-296`). `ship_deck_data` carries no `room_visibility` (`core/payload_builder.py:96-101`). `StatusSection` passes no `roomVisibility` (`StatusSection.tsx:451-461`). `EncounterMapDisplay` defaults to `{}` (`EncounterMapDisplay.tsx:129`). The renderer shows every room when the map is `{}` (`src/components/domain/encounter/EncounterMapRenderer.tsx:561-562`: `if (!roomVisibility) return true;` then `return roomVisibility[roomId] !== false;`). Result: all ship rooms are drawn to players today. |
| 13 | S2 uses a transparent clear | **New work** | `src/components/domain/hologram/HologramCanvas.tsx:133` is `gl={{ antialias: true, alpha: false }}`. Line 136 is `<color attach="background" args={['#000000']} />`. A transparent S2 needs a new prop on the shared component. |
| 14 | S5: the player BRIDGE has no ship map | **Confirmed** | `dashboard/BridgeView.tsx:164` renders `children` (the star maps) only when `tab === 'map'`. The ship payload goes only to `StatusSection` (`dashboard/BridgeView.tsx:167`). |
| 15 | `show3D` and `show3DEncounter` are the gates | **Confirmed** | `src/components/domain/ship3d/surfaceChoice.ts:28-32` (`show3D`) and `:92-96` (`show3DEncounter`). Both return false when `dev3d !== true`. |
| 16 | `phoneBudget` gives demand loop, DPR cap and canvas-only `touch-action` | **Confirmed** | `HologramCanvas.tsx` `phoneBudget` prop; `phoneCanvasProps` sets `frameloop: 'demand'` and `onCreated: disableCanvasTouchAction`. `EncounterHologram.tsx:952` already passes `phoneBudget`. |
| 17 | The ENCOUNTER tool rail needs a `preview` key | **Confirmed (absent)** | `src/components/gm/views/EncounterView.tsx:78-85` (`ENCOUNTER_TOOLS`) has six keys: `locations`, `tokens`, `portraits`, `terminals`, `documents`, `janus`. |
| 18 | `MapPreview` is used by the panel, the ENCOUNTER view and the editor | **Confirmed, and wider** | Importers: `gm/EncounterPanel.tsx:29`, `gm/views/EncounterView.tsx:29`, `gm/views/deckplan/DeckplanPreviewPane.tsx:19`. `gm/views/EncounterView.tsx:613` uses `MapPreview` as the full-screen 2D tactical map whenever 3D is off, so it is not only a side panel. `MapPreview.tsx` is 925 lines with about 40 props. |
| 19 | The caption `3D PREVIEW (DEV)` exists | **Confirmed** | `src/components/gm/views/EncounterView.tsx:73`: `const DEV_CAPTION = '3D PREVIEW (DEV)';`. |
| 20 | RESET VIEW and the camera-mode label | **Partly** | `CameraRig` exposes a `resetView` handle (`src/components/domain/ship3d/camera/CameraRig.tsx:74`). The aria-label `Toggle map camera between top-down and orbit` does not exist in the code, so it is new. |
| 21 | Parity rows 43 to 47 are the next numbers | **Confirmed** | `.planning/PARITY.md` numbered table ends at row 42. The status key is `pending`, `done`, `deviation-accepted`, `pending-user-decision`, `pending-later-phase` (`PARITY.md` lines 7-11). |
| 22 | The `model_settings` schema section needs an update | **Confirmed** | `docs/schemas/schema-ships.md:130-139` (`### model_settings payload`, keys `deck_spacing`, `grid_center`, `accents`). `core/tests/test_model_settings.py` pins schema-ships. |
| 23 | Test files cited by the UI-SPEC exist | **Confirmed** | `src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts`, `src/components/domain/ship3d/camera/__tests__/poseStore.test.ts`, `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx`, `src/components/domain/ship3d/__tests__/surfaceChoice.test.ts`. |
| 24 | GM console views are exclusive | **Confirmed** | `src/entries/GMConsole.tsx:226` (`gmView === 'BRIDGE' &&`) and `:241` (`gmView === 'ENCOUNTER' &&`). Only one view is mounted. |
| 25 | GM ENCOUNTER with 3D on holds one canvas | **Confirmed** | `gm/views/EncounterView.tsx:611-613`: `showShip3D` gives `Ship3DView`, otherwise `MapPreview`. |
| 26 | Ship deck type fields | **New (type gap)** | `src/types/gmConsole.ts:29-30` types `current_deck` as `{ deck_id: string; name: string; unit_size: number; rooms: ... }`. It has no `id`, `level`, `rotation`, `hull`, `rotation_structure_fault` or `door_structure_fault`. `playerSceneInput` reads `deck.id`, `deck.level`, `deck.rotation`, `deck.rotation_structure_fault` and `deck.door_structure_fault` (`sceneInput.ts:130-131, 140, 177-179`). The runtime payload carries them (`normalize_deck_poi({**default_deck, 'deck_id': ...})` keeps `id`). The type is loose and must be widened. |
| 27 | `ship_deck_all_decks` is a map keyed by deck id | **New (adapter)** | `core/payload_builder.py:104-107` builds `{deck['id']: ... for deck in decks}`. `gmSceneInput` expects an array `decks` (`sceneInput.ts:193-204`). The ship payload cannot reuse `gmSceneInput` without a conversion. |

## Standard Stack

No new packages are needed. Every library the phase uses is already installed.

### Core
| Library | Installed Version | Purpose | Why Standard |
|---------|-------------------|---------|--------------|
| `@react-three/fiber` | 9.5.0 | R3F `Canvas`, `useThree`, unmount and context release | Already used by `HologramCanvas`, the star maps and the encounter hologram. Verified: `node_modules/@react-three/fiber/package.json:3` `"version": "9.5.0",` |
| `@react-three/drei` | 10.7.7 | `OrbitControls`, `Html` overlays, `CameraRig` helpers | Verified: `node_modules/@react-three/drei/package.json:3` `"version": "10.7.7",` |
| `three` | 0.182.0 | Renderer, `WebGLRenderer`, `forceContextLoss` | Verified: `node_modules/three/package.json:3` `"version": "0.182.0",` |
| Vitest | per `package.json` | Unit tests, jsdom | `package.json` test script `"test": "vitest run",`. Environment `jsdom` (`vitest.config.ts:6`). |
| Django | 5.2.7 | Payload view and tests | `CLAUDE.md` Technical Stack [CITED: CLAUDE.md]. |

### Supporting
| Library | Purpose | When to Use |
|---------|---------|-------------|
| Ant Design 6.1 | GM toolbar, `SlideOutPanel` chrome, `message` | Existing GM controls; the new `preview` tool uses the existing `ToolRail` [CITED: CLAUDE.md]. |
| Existing ship3d modules | `buildSceneModel`, `show3DEncounter`, `Ship3DView`, `EncounterHologram`, `CameraRig`, pose store | Reuse. Do not re-implement any of them. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| One Canvas per surface (D-01) | drei `View` in one shared Canvas | Rejected by D-01. A shared Canvas makes `loseContext()` on unmount affect every surface. |
| Synchronous `forceContextLoss` in a cleanup (recommended) | Rely on R3F's 500 ms timer | The timer leaves a zombie context for 500 ms per switch (Finding 9). |
| Mounting `EncounterPanel` whole in S3 | Extract its MAP PREVIEW card | The whole panel duplicates fetches and writes (Finding 3). |

**Version verification:** Installed versions were read from `node_modules/*/package.json` this session. No new package is added, so no registry check is required. Registry checks would only add value for a new dependency, and none is proposed.

**Installation:** none.

## Package Legitimacy Audit

Not applicable. This phase adds no external package. All libraries are already in `package-lock.json` (verified above). `gsd_run query package-legitimacy check` was not run because the input set is empty.

## Architecture Patterns

### System Architecture Diagram

```
SERVER  core/payload_builder.py  build(state)
  |  ship_deck_data, ship_deck_all_decks, dev_3d (+ NEW ship model_settings, per request)
  |  SSE / polling -> activeView
  v
CLIENT
  SharedConsole (player)                    GMConsole (exclusive gmView)
   |- dashboard BridgeView                    |- gm BridgeView
   |   tab 'status' -> StatusSection  [S2]    |   gmTab 'ship' -> GmBridgeShipPanel [S1]
   |   tab 'map'    -> star maps              |   gmTab 'map'  -> GmBridgeMapPanel (star maps)
   |                                          |- gm EncounterView
   |                                          |   showShip3D -> Ship3DView (tactical, existing)
   |                                          |   tool 'preview' -> SlideOutPanel [S3, NEW]
   v                                          v
  ShipMapSurface (NEW switch)  <-- S1, S2, S3 all call this, never dev_3d directly
   |- input: playerSceneInput({ model_settings, map: shipDeckData })   (adapter, NEW wrapper)
   |- gate:  show3DEncounter({ dev3d, modelUrl, deckCount, hasCentre, buildable })
   |- lease: takeLease()  (module counter, cap 3)
   |     granted  -> Ship3DView -> HologramCanvas -> R3F <Canvas>   (3D)
   |     refused, context lost, or builder throw -> EncounterMapDisplay (2D)
   |- unmount: giveLease() and gl.forceContextLoss() synchronously in cleanup
```

### Recommended Project Structure

New files (names are proposals):
```
src/components/domain/ship3d/
├── ShipMapSurface.tsx            # NEW: the one switch for S1, S2, S3 (2D or 3D)
├── surface/
│   ├── webglLease.ts             # NEW: module-scoped counter, cap 3, pure, testable
│   └── useWebGLLease.ts          # NEW: hook, takes and gives the lease
└── scene/
    └── shipSceneInput.ts         # NEW (optional): thin adapter over playerSceneInput
src/components/gm/
├── MapPreview2D.tsx              # NEW (split): current 925-line body, unchanged
└── MapPreview.tsx                # CHANGED: thin wrapper choosing 2D or ShipMapSurface
src/components/gm/
└── MapPreviewCard.tsx            # NEW (extracted): MAP PREVIEW card from EncounterPanel
```

Changed files: `core/payload_builder.py`, `core/ship_scene.py` (if a helper is added), `docs/schemas/schema-ships.md`, `src/types/gmConsole.ts` (widen `current_deck`), `src/components/gm/views/BridgeView.tsx` (S1, star-map mirror), `src/components/domain/dashboard/sections/StatusSection.tsx` (S2), `src/components/domain/hologram/HologramCanvas.tsx` (transparent clear prop), `src/entries/SharedConsole.tsx` (star-map mount rule), `src/components/gm/views/EncounterView.tsx` (`preview` tool, S3), `.planning/PARITY.md` (rows 43-47 and glb list).

### Pattern 1: Lease-gated Canvas surface (recommended)

**What:** Each Phase 41 surface takes a lease on mount and gives it back on unmount. The give-back also forces the context loss synchronously, so the GPU context does not wait for R3F's 500 ms timer.

**When to use:** Every Canvas that Phase 41 mounts (S1, S2, S3). Also the star maps, if they stay in the same budget.

**Example:**
```ts
// webglLease.ts (proposed design, not an existing API)
// Source for the cap: UI-SPEC Open Item 9 (design budget, not a platform limit).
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

```tsx
// Inside the R3F tree, so useThree gives the live gl (proposed).
// useThree(selector) form is used in the repo's tests (hideOverlays.tracer.test.tsx:22-27).
// state.gl.forceContextLoss() is the call R3F itself makes (events-5a94e5eb.esm.js:15829).
function ReleaseContext({ onRelease }: { onRelease: () => void }) {
  const gl = useThree((state) => state.gl);
  useEffect(() => () => {
    gl.forceContextLoss();
    onRelease();
  }, [gl, onRelease]);
  return null;
}
```

**Caveat (Assumption A2):** The ordering of a child cleanup against R3F's 500 ms timer is not verified. The lease count must be tested with fake timers and a fake `gl` that records `forceContextLoss` calls.

### Pattern 2: Adapter over `playerSceneInput` for the ship payload

**What:** The ship payload differs from an encounter location only in the missing `model_settings`. Wrap the ship payload in the same shape the adapter already reads, so no change is needed to `playerSceneInput`.

**Verified shape:** `src/components/domain/ship3d/scene/sceneInput.ts:124-127` reads `const location = isObj(locationData) ? locationData : {};`, then `const map = isObj(location.map) ? location.map : {};`, then `const settings = isObj(location.model_settings) ? location.model_settings : {};`.

```ts
// proposed call site in S1 and S2
const shipInput = playerSceneInput({ model_settings: shipModelSettings, map: shipDeckData });
```

**Caveat:** `shipDeckData` must carry the fault flags the adapter reads (`deck.rotation_structure_fault`, `deck.door_structure_fault`). They travel on the deck object from `_load_ship_deck` (`payload_builder.py:99`). The type in `gmConsole.ts` must be widened (Finding 26).

### Pattern 3: Server `model_settings` per request, not in the TTL cache (proposed)

**What:** `_load_ship_deck` is cached for `_SHIP_DECK_TTL` (`payload_builder.py:49-54`, `_get_ship_deck`). `grid_center` does not depend on the viewer, so it can be cached. Accents do depend on the viewer, so they must be filtered per request with the owner-ruled visibility, as `withhold_ship_deck_fog` already is (`payload_builder.py:166-172`).

```python
# proposed, inside build(), beside the existing withhold_ship_deck_fog call
owner_visibility = ship_deck_visibility(state, ship_slug, visibility)
settings = ship_deck['model_settings_raw']          # cached: grid_center, deck_spacing, accents (unfiltered)
response['ship_deck_data'] = {
    **response['ship_deck_data'],
    'model_settings': {**settings, 'accents': filter_accents_for_player(settings['accents'], owner_visibility)},
}
```
`ship_deck_visibility` is at `core/encounter_shafts.py:251`. `filter_accents_for_player` is at `core/ship_scene.py:193`. `read_model_settings` and `grid_center_for` are in `core/ship_scene.py`. **Note:** `_load_ship_deck` must keep `model_settings_raw` in its cached result, because the loaded `deckplan` is not cached.

### Anti-Patterns to Avoid

- **Hiding a Canvas with `visibility: hidden` or `display:none`.** This is the current star-map behaviour, and it keeps the context alive. D-02 forbids it for Phase 41 surfaces.
- **Mounting `EncounterPanel` whole in S3.** Its `useEffect` fetches and its write handlers duplicate the ENCOUNTER view's bundle (Finding 3).
- **Relying on R3F's 500 ms timer** to free a context (Finding 9).
- **Putting viewer-filtered accents in the cached `_load_ship_deck`.** It would leak accents across viewers or serve stale fog.
- **Making `MapPreview` 3D everywhere.** `DeckplanPreviewPane` keeps 2D until Phase 42 (EDIT-07), and the ENCOUNTER fallback stays 2D when `dev_3d` is off.
- **Reading `dev_3d` in a caller.** The UI-SPEC rule is that no caller reads `dev_3d` directly. Route it through `ShipMapSurface`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Deciding 2D or 3D | A new surface rule | `show3DEncounter` (`surfaceChoice.ts:92-96`) | Already encodes the zero-deck, no-centre and builder-throw fallbacks. |
| Room fog and accent filtering | New visibility logic in Python or TS | `is_room_hidden` and `filter_accents_for_player` (`core/ship_scene.py:193-198`), `ship_deck_visibility` (`core/encounter_shafts.py:251`), `withhold_player_deck_fog` (`:286`) | Owner rule (T-36-20, T-38-08). A second copy would drift. |
| Scene build, fault gate, draw calls | New model code | `buildSceneModel`, `Ship3DView`, `EncounterHologram` | Phase 38/39/40 tests (`drawBudget.test.ts`, `Ship3DView.test.tsx`) already cover them. |
| Context release | A custom WebGL `loseContext` call through a raw canvas | `gl.forceContextLoss()` from R3F `state.gl` | Requires `WEBGL_lose_context` (three.js docs, LOW tier, see A5). R3F already calls it (`events-5a94e5eb.esm.js:15829`). |
| Local camera pose | A new store | Phase 40 pose store (`camera/__tests__/poseStore.test.ts`, key pattern `janus.ship3d.pose.<slug>`) | Already has the exact-key JSON shape `{v:1, wire, pose}`. Add a `bridge` and `status` key, do not replace it. |
| Reduced motion | A new media query helper | `prefersReducedMotion()` (`src/components/domain/encounter/useOrientationTransition.ts:36`) | Existing helper. |
| RESET VIEW | A new reset | `CameraRig` `resetView` handle (`camera/CameraRig.tsx:74`) | Existing. |
| Thumbnails (only if D-07 is reinstated) | A new capture | `gl.domElement.toDataURL` after a render, or `preserveDrawingBuffer` | three.js `preserveDrawingBuffer` defaults to `false` (LOW tier, A4). The capture must happen in the same frame. |

**Key insight:** The fog, the centre, and the gate already exist and are tested. The new work is the wiring, the lease and the gesture layer.

## Runtime State Inventory

Not applicable. This phase is not a rename, refactor or migration. It adds a payload key and mounts surfaces. No stored string or registration changes.

## Common Pitfalls

### Pitfall 1: Zombie contexts from R3F's 500 ms release
**What goes wrong:** A Canvas unmounts, but its context lives on for 500 ms (`events-5a94e5eb.esm.js:15822-15837`). Rapid tab switches (STATUS to map and back) stack live contexts. On Safari, the oldest context is lost when too many are active (WebKit behaviour as cited in WebSearch snippets, A1). The result is a lost canvas, which is the failure SURF-04 forbids.
**Why it happens:** R3F defers `forceContextLoss` to a timer after React unmount.
**How to avoid:** Release the lease and force the context loss synchronously in the Canvas cleanup (Pattern 1). Count the live contexts in tests with fake timers.
**Warning signs:** Console warning about too many active WebGL contexts; a blank canvas after 10 or more quick switches on the device.

### Pitfall 2: Lease counts React mounts, not GPU contexts
**What goes wrong:** A lease released in a parent effect does not reflect the child Canvas's real GPU state.
**How to avoid:** Give the lease back from the same cleanup that forces the loss (Pattern 1). Test: after unmount, `liveCanvasCount()` returns to its prior value and `forceContextLoss` was called.

### Pitfall 3: The star maps hold the cap today
**What goes wrong:** The GM BRIDGE map tab mounts up to three canvases (`gm/views/BridgeView.tsx:695-716`), and the player map tab mounts two in system and orbit modes (`SharedConsole.tsx:976, 990, 1008`). Adding any Phase 41 surface on a page with these canvases breaks the budget.
**How to avoid:** Mount only the active mode's star map (OI-4). Keep the galaxy canvas through system mode only if the transition needs it (Q4). Test the mounted count per mode.

### Pitfall 4: The ship has no centre, so 3D silently stays 2D
**What goes wrong:** S1 and S2 render 2D with no error, because `hasCentreOf` is false (`surfaceChoice.ts:41-43`).
**How to avoid:** Plan the payload change first (UI-SPEC step 1). Add a test that the BRIDGE surface mounts `Ship3DView` when the payload carries `model_settings`.

### Pitfall 5: Ship rooms are drawn to players today (see Q1)
**What goes wrong:** The planner writes the UI-SPEC's "hidden rooms absent" rule and the "NO SCHEMATIC REVEALED" empty state into the tasks. Neither matches what the 2D path does. Both would be dead or misleading copy, or a silent new behaviour.
**How to avoid:** Resolve Q1 before planning the S1 and S2 empty and partial states. Add a test that pins whichever behaviour the user chooses.

### Pitfall 6: Accents of hidden rooms leak through the new `model_settings`
**What goes wrong:** `model_settings` is added to `ship_deck_data` with the raw `encounter_room_visibility` instead of the owner-ruled map. Accents then leak, or are filtered against the wrong map.
**How to avoid:** Use `ship_deck_visibility(state, ship_slug, visibility)` (Pattern 3). Keep T-38-08 as a test: a hidden room's accent is absent from the payload when the owner rule applies.

### Pitfall 7: `EncounterPanel` duplicates writes
**What goes wrong:** Mounting `EncounterPanel` in S3 adds a second source of `toggleRoom`, `setDoorStatus`, `switchLevel` and `getAllDecks` calls beside the ENCOUNTER view.
**How to avoid:** Extract the MAP PREVIEW card (`EncounterPanel.tsx:425-470`). Pass the view's bundle and callbacks to it. The UI-SPEC's Default (mount `EncounterPanel` whole) needs to change in the plan.

### Pitfall 8: Transparent S2 needs a shared-component change
**What goes wrong:** S2 draws a black background over the status grid (`HologramCanvas.tsx:133, 136`).
**How to avoid:** Add a prop (`transparent`) to `HologramCanvas` that sets `alpha: true` and skips the `<color attach="background">`. Default unchanged, so the other surfaces are not affected.

### Pitfall 9: S2 pointer and click collisions
**What goes wrong:** A pan on the map also fires `status-map-layout`'s `onClick`, which dismisses a selected row (`StatusSection.tsx:443`: `onClick={() => selectedRow && triggerDismiss()}`).
**How to avoid:** Implement the 10 px tap rule and the click-suppression flag from the UI-SPEC gesture contract. Test that a pan of 10 px or more does not dismiss.

### Pitfall 10: `ShipDeckData` type is too narrow
**What goes wrong:** `playerSceneInput` reads `deck.id`, `deck.level`, `deck.rotation` and the fault flags. The TS type (`src/types/gmConsole.ts:29-40`) has none of them except `deck_id`. Typecheck passes but intent is hidden.
**How to avoid:** Widen the type in the same change. Run `pnpm run typecheck`.

### Pitfall 11: The R3F test mock hides the release path
**What goes wrong:** Existing tests mock `@react-three/fiber` as `Canvas: ({ children }) => <div>{children}</div>` (`Ship3DView.test.tsx:19`). A mock Canvas never calls `forceContextLoss`, so the lease test passes for the wrong reason.
**How to avoid:** Write the lease test against a fake `gl` object with a `forceContextLoss` spy, mounted through a test Canvas that calls the cleanup.

### Pitfall 12: The GM mirror's `hidden` prop still mounts all three canvases
**What goes wrong:** Setting `hidden` on an inactive map keeps it mounted (`visibility: hidden`). OI-4 is not met by a CSS change.
**How to avoid:** Conditionally render each map (`{mode === 'galaxy' && <GalaxyMap ... />}`). Keep `ref` calls null-safe (UI-SPEC Star Map Canvases bullet 3).

## Code Examples

Examples below are either verified verbatim from the repo or marked as proposed design.

### Verified: the ship payload block to extend (core/payload_builder.py:95-108)
```python
        return {
            'ship_deck_data': {
                'is_multi_deck': True,
                'manifest': wire_non_finite(manifest),
                'current_deck': wire_non_finite(normalize_deck_poi({**default_deck, 'deck_id': default_deck['id']})),
                'current_deck_id': default_deck['id'],
                'slug': 'deckplan',
            },
            'ship_deck_total_decks': deckplan['total_decks'],
            'ship_deck_all_decks': {
                deck['id']: wire_non_finite(normalize_deck_poi({**deck, 'deck_id': deck['id']}))
                for deck in decks
            },
        }
```

### Verified: the existing encounter-location `model_settings` (core/payload_builder.py:202-208)
```python
        try:
            model_settings = model_settings_for_player(
                deckplan, self._loader.data_dir, location_dir, state.get('encounter_room_visibility') or {})
        except Exception:
            logger.warning('model_settings skipped for %s', location_dir, exc_info=True)
            model_settings = {'grid_center': grid_center_for(deckplan), 'accents': {}}
        response['location_data']['model_settings'] = model_settings
```
The `except` fallback is the pattern to copy for the ship path, so a model-settings failure never fails the payload.

### Verified: the adapter's read of `model_settings` (sceneInput.ts:124-127)
```ts
  const location = isObj(locationData) ? locationData : {};
  const map = isObj(location.map) ? location.map : {};
  const deck = isObj(map.current_deck) ? map.current_deck : {};
  const settings = isObj(location.model_settings) ? location.model_settings : {};
```

### Verified: the transparent-clear blockers (HologramCanvas.tsx:132-136)
```tsx
        <Canvas
          dpr={dpr}
          camera={{ position: [-70, 55, 70], fov: 35, near: 0.1, far: 5000 }}
          gl={{ antialias: true, alpha: false }}
          {...phoneCanvasProps}
        >
          <color attach="background" args={['#000000']} />
```

### Verified: the R3F release path (events-5a94e5eb.esm.js:15822-15829, 15837)
```js
    reconciler.updateContainer(null, fiber, null, () => {
      if (state) {
        setTimeout(() => {
          ...
          (_state$gl2 = state.gl) == null ? void 0 : _state$gl2.forceContextLoss == null ? void 0 : _state$gl2.forceContextLoss();
          ...
        }, 500);
```

### Verified: the star-map canvases mounted together (gm/views/BridgeView.tsx:695-716)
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

### Verified: the 2D visibility default (EncounterMapRenderer.tsx:560-562)
```ts
  const isRoomVisible = useCallback((roomId: string): boolean => {
    if (!roomVisibility) return true;
    return roomVisibility[roomId] !== false;
```

### Proposed: lease and synchronous release
See Pattern 1 above. Tagged `[ASSUMED]` for the cleanup ordering (A2).

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Hidden canvas via `visibility: hidden` (star maps today) | Conditional mount, lease-gated | This phase (OI-4, D-02) | Frees the context and cuts the budget on the GM mirror and player map. |
| Canvas unmount assumed to free the context | Forced synchronous `forceContextLoss` in cleanup | This phase (recommended) | Avoids R3F's 500 ms window (Finding 9). |
| Shared drei `View` Canvas | One Canvas per surface | D-01 (locked) | Costly to reverse, per CONTEXT. |

**Deprecated / superseded in the locked text:**
- D-04 (passive STATUS): superseded by OI-2 in the UI-SPEC, pending user confirmation (Q2).
- D-07 thumbnail half: superseded by OI-3 in the UI-SPEC, pending user confirmation (Q3).

## Assumptions Log

> Every `[ASSUMED]` claim in this research. The planner and discuss-phase must confirm these before they become locked decisions.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The iOS Safari active WebGL context cap is about 8 to 16 (UI-SPEC), or the oldest is lost above a cap (WebKit, from a search snippet). No official Apple figure was found. The WebKit primary source returned 403 (LOW tier). | Standard Stack, Pitfall 1 | Budget too loose (lost canvas on device) or too strict (2D fallback everywhere). Verify on device (D-03). |
| A2 | A `gl.forceContextLoss()` call inside a child component cleanup runs before R3F's 500 ms timer, and releases the GPU context promptly. | Pattern 1 | If wrong, zombie contexts remain. The lease count would then be correct but the GPU budget would not. Test with a device check. |
| A3 | iPadOS can lose the WebGL context after backgrounding Safari, and `webglcontextlost` with `preventDefault` plus `webglcontextrestored` can recover it. Sourced from forum and bug-report snippets (LOW tier), not a current fix. | Pitfalls, Assumptions | A blank canvas after backgrounding. The 2D fallback on `webglcontextlost` (UI-SPEC OI-12) covers it. |
| A4 | Thumbnails via `toDataURL` must be captured in the same frame or with `preserveDrawingBuffer: true`. Only relevant if D-07 thumbnails are reinstated. three.js default is `false` (LOW tier). | Don't Hand-Roll | Blank thumbnails. |
| A5 | `forceContextLoss` requires the `WEBGL_lose_context` extension (three.js docs text, fetched via WebFetch, LOW tier). | Don't Hand-Roll | Context release fails silently on a browser without the extension. |
| A6 | The ship STATUS and BRIDGE maps drawing all ship rooms to players is the current behaviour and is not an intentional design. Derived from code (Finding 12). Intent is not documented. | Findings, Q1 | A fog regression if the user assumed fog, or an unnecessary restriction if the user intended full visibility. |
| A7 | The UI-SPEC's record of user answers OI-1 to OI-4 reflects the user's real decisions. Not re-verifiable from this session. | Summary, Q2, Q3 | Planning against an unconfirmed decision. |
| A8 | The 3D player path with an empty `roomVisibility` draws the same rooms as 2D. Not run. | Q1 | A different player view in 3D than 2D. Add a test. |
| A9 | The phone draw-call budget (150) holds for ship decks with `model_settings`. Not measured in this research. `drawBudget.test.ts` exists but was not run. | Validation | Phone stutter on glb-less ship maps. |

**If this table is non-empty:** A1 to A9 need user confirmation or a planner-time check. A1 and A3 need device checks, which are already in the UI-SPEC's Verification Notes.

## Open Questions (RESOLVED)

All resolved 2026-12-16: Q1 by CONTEXT D-08, Q2 by D-04 amended (UI-SPEC OI-2), Q3 by D-07 amended (UI-SPEC OI-3), Q4 by plan 41-03, Q5 by plan 41-07 (extract `MapPreviewCard`).

1. **Q1 (blocking): Should players see every ship room on the STATUS and BRIDGE maps?**
   - What we know: The ship payload has no room fog. Only POIs, vents and shaft stops are withheld (`core/encounter_shafts.py:286-296`). The 2D map draws every room when no visibility map is passed (`EncounterMapRenderer.tsx:561-562`, `StatusSection.tsx:451-461`).
   - What's unclear: Whether this is intentional (the ship's own layout is public to the crew) or an oversight. The UI-SPEC assumes it is hidden.
   - Recommendation: Ask the user before planning S1 and S2 empty and partial states. Option A: keep all rooms visible and remove the "NO SCHEMATIC REVEALED" state and the "hidden rooms absent" rule. Option B: apply the owner-ruled room visibility to `ship_deck_data` on the server, which is a behaviour and security change, and add a test. Either way, record it in the schema doc.

2. **Q2 (blocking): D-04 says the STATUS backdrop is passive, but OI-2 gives it local gestures.**
   - What we know: CONTEXT.md D-04 is locked and says "no gestures". The DISCUSSION-LOG records the passive choice. UI-SPEC OI-2 records a user answer for gestures.
   - Recommendation: Confirm with the user, then update D-04 in CONTEXT.md so the planner is not given two briefs.

3. **Q3 (blocking): Are GM thumbnails in scope?**
   - What we know: CONTEXT.md D-07 is locked and requires static thumbnails. ROADMAP Phase 41 success criterion 3 says "The GM map preview (side panel and thumbnails) shows the 3D view". UI-SPEC OI-3 drops thumbnails. No thumbnail surface exists in code today (`MapPreview` is 2D and has no thumbnail mount).
   - Recommendation: Confirm with the user. If dropped, update ROADMAP criterion 3 and D-07. If kept, the snapshot mechanism is a new surface, and its context-release timing needs the same synchronous release (Pattern 1).

4. **Q4: Should the galaxy star canvas unmount in system mode (player)?**
   - What we know: `SharedConsole.tsx:975-977` keeps it mounted "during system view" for the animation. OI-4 wants only the active mode mounted.
   - Recommendation: Keep it for the transition, and drop it after the transition completes (`galaxyTransition === 'idle'`). Test the reveal animation on mount (UI-SPEC Star Map Canvases bullet 3).

5. **Q5: Should S3 mount the whole `EncounterPanel`, or only its MAP PREVIEW card?**
   - What we know: The UI-SPEC Default says mount `EncounterPanel`. Finding 3 shows it owns its fetches and writes.
   - Recommendation: Extract a `MapPreviewCard` and pass it the view's bundle. This departs from the UI-SPEC Default and should be recorded in the plan.

6. **Q6: Does the ship STATUS hold `dev_3d` for the player?** Yes. `dev_3d` is in every payload (`core/payload_builder.py:134`: `'dev_3d': bool(settings.JANUS_DEV_3D),`). No open question. Recorded for completeness.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Vitest, `tsc`, `vite build` | Yes | v24.19.0 (`node --version`) | — |
| pnpm | `pnpm vitest run`, `pnpm run typecheck` | Yes | path `/home/gjohnson/.npm-global/bin/pnpm`; version not probed | `npx vitest run` |
| `node_modules` | All JS tests | Yes | R3F 9.5.0, drei 10.7.7, three 0.182.0 (installed) | — |
| Python venv | Django tests | Yes | `.venv/bin/python` (run successfully) | — |
| `manage.py` | Django tests | Yes | present at repo root | — |
| iPad (iOS Safari) | SURF-04 device checkpoint (D-03) | No (human device) | — | None. A manual checkpoint is required (UI-SPEC Verification Notes). |
| Phone (GM console) | SURF-04 GM device check | No (human device) | — | None. Manual. |
| WebGL in jsdom | Unit tests | Not native | — | Per-file `vi.mock('@react-three/fiber')` pattern (see Pitfall 11). |

**Missing dependencies with no fallback:**
- iPad and phone devices. These are human checkpoints, and the phase cannot close without them (D-03).

**Missing dependencies with fallback:**
- None.

## Validation Architecture

> `workflow.nyquist_validation` is `true` (`.planning/config.json`), so this section is included.

### Test Framework
| Property | Value |
|----------|-------|
| Framework (JS) | Vitest 2 (`package.json` test script `"test": "vitest run",`), environment `jsdom` (`vitest.config.ts:6`) |
| Framework (Python) | Django `manage.py test` |
| Config file | `vitest.config.ts`. No `setupFiles` (no global WebGL stub). |
| Include glob | `src/**/__tests__/**/*.test.{ts,tsx}` (`vitest.config.ts:7`) |
| Quick run command (JS) | `pnpm vitest run <path>` |
| Quick run command (Python) | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_model_settings` |
| Full suite command | `pnpm test` and `pnpm run typecheck` (`"typecheck": "tsc --noEmit"`) and `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` |

**Observed in this session:** `pnpm vitest run src/components/domain/ship3d/__tests__/Ship3DView.test.tsx` gave 36 passed. The Django command for `core.tests.test_model_settings` gave 38 tests, OK. The full suite was not run.

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SURF-01 | With `dev_3d` true and `model_settings` present, S1 mounts `Ship3DView`; with `dev_3d` false, output is unchanged and `buildSceneModel` is never called | unit | `pnpm vitest run src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx` | No, Wave 0 (pattern: `EncounterView.dev3d.test.tsx`) |
| SURF-01 | Set-location: deck changes with crossfade, camera snaps to shared pose, pose key overwritten | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/` | Partly (`poseStore.test.ts`, `usePoseRestore.test.tsx` exist) |
| SURF-02 | S2 gesture contract: canvas `pointer-events: auto`; panels keep events; 10 px drag suppresses the row dismiss; `touch-action: none` only on the canvas | unit | `pnpm vitest run src/components/domain/dashboard/sections/__tests__/StatusSection.gesture.test.tsx` | No, Wave 0 |
| SURF-02 | `HologramCanvas` transparent prop: `alpha: true`, no background colour; default unchanged | unit | `pnpm vitest run src/components/domain/hologram/__tests__/HologramCanvas.test.tsx` | No, Wave 0 |
| SURF-03 | ENCOUNTER `preview` tool opens a `SlideOutPanel`; the Canvas mounts only while open; close releases the lease | unit | `pnpm vitest run src/components/gm/views/__tests__/EncounterView.preview.test.tsx` | No, Wave 0 |
| SURF-04 | Lease: a fourth live surface gets 2D; release returns the count; `forceContextLoss` called on unmount | unit | `pnpm vitest run src/components/domain/ship3d/surface/__tests__/webglLease.test.ts` | No, Wave 0 |
| SURF-04 | Star maps: GM mirror and player map tab mount only the active mode; no `visibility:hidden` on an inactive canvas | unit | `pnpm vitest run src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx` | No, Wave 0 |
| SURF-04 | Draw calls for the ship deck stay within 150 | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts` | Yes (existing) |
| SURF-01 to 03 | `ship_deck_data.model_settings` carries `grid_center` for a player and accents filtered by the owner rule | server unit | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder` | Yes, extend the file |
| Schema | `docs/schemas/schema-ships.md` pin test passes after the new key is documented | server unit | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_model_settings` | Yes, update the pin |
| Types | Widened `ShipDeckData.current_deck` compiles | typecheck | `pnpm run typecheck` | Yes |
| SURF-04 | Device: cycle S1, star map, ENCOUNTER with preview open, STATUS 20 times each, with reloads, on iPad; 5 each on phone (GM) | manual | recorded in `41-VERIFICATION.md` | Manual |

### Sampling Rate
- **Per task commit:** the single test file for the task (`pnpm vitest run <file>`).
- **Per wave merge:** `pnpm vitest run src/components/domain/ship3d src/components/gm src/components/domain/dashboard src/components/domain/hologram` plus the matching Django suite.
- **Phase gate:** `pnpm test`, `pnpm run typecheck`, the full Django `core` suite, and the iPad and phone checkpoints. Green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `src/components/domain/ship3d/surface/__tests__/webglLease.test.ts` covers SURF-04 (cap, release, count)
- [ ] `src/components/domain/ship3d/surface/__tests__/useWebGLLease.test.tsx` covers the synchronous release, using a fake `gl` with a `forceContextLoss` spy and fake timers (Pitfall 11)
- [ ] `src/components/gm/views/__tests__/BridgeView.ship3d.test.tsx` covers SURF-01
- [ ] `src/components/gm/views/__tests__/BridgeView.starMaps.test.tsx` covers SURF-04 star maps
- [ ] `src/components/domain/dashboard/sections/__tests__/StatusSection.gesture.test.tsx` covers SURF-02
- [ ] `src/components/domain/hologram/__tests__/HologramCanvas.test.tsx` covers the transparent prop (no existing test file was found in this session)
- [ ] `src/components/gm/views/__tests__/EncounterView.preview.test.tsx` covers SURF-03
- [ ] Per-file `vi.mock('@react-three/fiber', ...)` helper (no global setup exists)
- [ ] Payload tests in `core/tests/test_payload_builder.py` for `ship_deck_data.model_settings`

*(Gaps are listed for planning. Creating them is a planner task.)*

## Security Domain

> `security_enforcement` is enabled (absent means enabled, and `.planning/config.json` does not disable it). ASVS level 1, block on high.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No new auth. Player surfaces are unauthenticated by design (`api_encounter_map_data` AR-35-01). |
| V3 Session Management | No | No session change. The pose store is client-side `sessionStorage`. |
| V4 Access Control | Yes | The owner-ruled visibility (`ship_deck_visibility`, `core/encounter_shafts.py:251`) governs what a player receives. The GM listing stays behind login (`api_encounter_all_decks`). |
| V5 Input Validation | Yes | `read_model_settings` validates `model.yaml` through a contained read (`core/tests/test_model_settings.py`). The client `readGridCenter` accepts only finite numbers (`sceneInput.ts:75-81`). |
| V6 Cryptography | No | No cryptography. |

### Known Threat Patterns for this phase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Player receives hidden ship room geometry (Q1) | Information disclosure | Decision required. If the user wants hiding, withhold rooms server-side under the owner rule, as POIs already are. Client-side fog alone is the accepted AR-35-01 position for POIs. |
| Accents of a hidden room leak through the new `model_settings` | Information disclosure | Filter with `filter_accents_for_player` and the owner-ruled map, per request, not from the cache (Pitfall 6). Test it. |
| Too many WebGL contexts exhaust the page on a device | Denial of service (client) | Lease cap of 3, synchronous release, 2D fallback (Pattern 1). |
| A blank or lost canvas hides state from the GM | Availability (client) | Fallback to 2D on `webglcontextlost` (UI-SPEC OI-12). |

No new external input, network call, file write or credential is introduced. The new payload key is derived from `model.yaml` through the existing contained reader.

## Sources

### Primary (HIGH: verified this session in repo or node_modules)
- `.planning/phases/41-map-surfaces-on-3d/41-CONTEXT.md` (locked decisions, read in full)
- `.planning/phases/41-map-surfaces-on-3d/41-UI-SPEC.md` (revision 2, read in full)
- `.planning/REQUIREMENTS.md` (SURF-01 to SURF-04 text, read)
- `.planning/ROADMAP.md` (Phase 41 section and success criterion 3, read)
- `.planning/STATE.md` (read)
- `.planning/PARITY.md` (status key, rows 1 to 42, read)
- `core/payload_builder.py` (lines 73-108, 128-134, 200-208: read)
- `core/ship_scene.py` (lines 193-213: read)
- `core/encounter_shafts.py` (lines 251-296: read)
- `src/components/domain/ship3d/scene/sceneInput.ts` (full: read)
- `src/components/domain/ship3d/surfaceChoice.ts` (full: read)
- `src/components/domain/ship3d/Ship3DView.tsx` (full: read)
- `src/components/domain/encounter/EncounterMapDisplay.tsx` (full: read)
- `src/components/domain/encounter/EncounterMapRenderer.tsx` (lines 558-563: read)
- `src/components/domain/hologram/HologramCanvas.tsx` (lines 126-140: read; full file via `cat`)
- `src/components/gm/views/BridgeView.tsx` (lines 642-648, 694-716, 738-770: read)
- `src/components/domain/dashboard/sections/StatusSection.tsx` (lines 440-461: read)
- `src/components/domain/dashboard/BridgeView.tsx` (lines 158-167: read)
- `src/entries/SharedConsole.tsx` (lines 976-1010: read)
- `src/entries/GMConsole.tsx` (grep for `gmView === 'BRIDGE' &&`, `gmView === 'ENCOUNTER' &&`)
- `src/components/gm/views/EncounterView.tsx` (lines 72-85, 604-615: read)
- `src/components/gm/layout/SlideOutPanel.tsx` (lines 11-14: read)
- `src/components/domain/maps/GalaxyMap.css` (lines 16-22: read)
- `src/types/gmConsole.ts` (lines 21-40: read)
- `docs/schemas/schema-ships.md` (lines 128-139: read)
- `vitest.config.ts` (lines 4-8: read)
- `node_modules/@react-three/fiber/dist/events-5a94e5eb.esm.js` (lines 15815-15838: read)
- `node_modules/@react-three/fiber/package.json`, `node_modules/@react-three/drei/package.json`, `node_modules/three/package.json` (line 3: read)
- `package.json` (lines 9-14: read)

### Secondary (MEDIUM: provider `context7` tier per seam; not used, MCP not available in this session)
- None used. The seam requested Context7 for two library questions, which was unavailable (see Tertiary).

### Tertiary (LOW: provider `websearch` and `webfetch`, per seam `classify-confidence`)
- R3F docs, Canvas API page, fetched via WebFetch (`https://r3f.docs.pmnd.rs/api/canvas`). The page says "R3F owns the renderer it creates and disposes it on unmount" and "unmounting still releases its WebGL context when supported". `forceContextLoss` is not covered. Tier LOW.
- three.js WebGLRenderer docs, fetched via WebFetch (`https://threejs.org/docs/pages/WebGLRenderer.html`). `forceContextLoss()` "requires support for the `WEBGL_lose_context` extension". `dispose()` frees GPU resources. `preserveDrawingBuffer` defaults to `false`. Tier LOW.
- WebSearch on iOS Safari context limits (LOW). Results cited a WebKit change where the oldest context is lost when too many are active, a historical cap of 64, and an unconfirmed limit of 8: `https://webkit.googlesource.com/WebKit/+/70e10861eb2fbd9d0862fd8702874c25ae5d8bfd%5E%21` (snippet only, not fetched). `https://developer.apple.com/forums/thread/737042` (iPadOS 17 backgrounding, snippet only).
- WebSearch on iPad backgrounding and context restoration (LOW). `https://discourse.threejs.org/t/context-lost-when-backgrounding-safari-on-ios-17-developer-beta-8/55772` (snippet only).
- WebFetch of `https://webkit.googlesource.com/WebKit/+/master/LayoutTests/webgl/many-contexts-expected.txt` returned 403 and was not used.

Research digests cached via `research-store put` (confidence LOW for all four).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Versions read from installed `package.json` files.
- Architecture and code paths: HIGH for every cited path. The R3F release timing was read from the installed source.
- Pitfalls: HIGH for the code-verified items (1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12). MEDIUM for the device-dependent item (Pitfall 1 on Safari). LOW for the iOS limit (A1).
- Security: MEDIUM. Q1 decides the fog posture, which changes the threat table.

**Conflicts with locked decisions (resolve before planning):** D-04 (Q2), D-07 thumbnail half (Q3), and the ship-room fog posture (Q1).

**Research date:** 2026-12-16
**Valid until:** 2027-01-15 for the code-level findings (30 days), or sooner if `payload_builder.py`, `EncounterView.tsx` or the star maps change. Device and iOS findings stay open until the iPad checkpoint is recorded.
