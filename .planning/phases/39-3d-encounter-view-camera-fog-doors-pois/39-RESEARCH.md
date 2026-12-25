# Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs) - Research

**Researched:** 2026-12-06
**Domain:** WebGL encounter view on react-three-fiber 9.5 / drei 10.7.7 / three 0.182, built on the Phase 38 generated ship
**Confidence:** MEDIUM overall. HIGH for code facts and library internals (read from the repo and installed `node_modules` source). MEDIUM for the camera approach until a prototype runs. LOW for phone frame budgets (device test only).

<user_constraints>
## User Constraints (from CONTEXT.md)

Copied verbatim from `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-CONTEXT.md`.

### Locked Decisions

**Camera and sync**
- **D-01:** The GM's top-down/orbit choice reaches player displays through the **existing `encounter_projection` wire field** and its SSE sync (no new field). Researcher/planner must read how `encounter_projection` values are used today (`core/encounter_state.py`, `toViewOrientation`) and map them to 3D top-down vs orbit; if the mapping cannot be expressed without ambiguity, adding a field is the fallback and must update the schema docs. The 90° rotation step likewise uses the existing rotation wire fields. — **Reversibility:** reversible.
- **D-02:** **Players may orbit/zoom/pan locally** for a look around. A GM change of camera mode or a 90° step **snaps every display back to the shared view**.
- **D-03:** The 90° rotation step **swings smoothly (~0.5 s, eased)**; users with reduced-motion get an instant cut.
- **D-04 (touch and mouse gestures):** One finger orbits (in top-down mode one finger pans instead, since there is nothing to orbit). Two fingers: slide to pan, pinch to zoom, twist to rotate. Mouse: left-drag orbit, right-drag pan, wheel zoom. **Orbit, rotate, zoom and pan must all be available.** `touch-action: none` on the canvas only.

**Reveal, fog and GM dimming**
- **D-05:** A revealed room **grows up from the floor** (walls rise out of the deck); hiding is the reverse. Order and timing reuse `scheduleReveal.ts` (y-ascending cascade, existing delays and duration). Reduced-motion: instant.
- **D-06:** The GM sees hidden rooms as a **dim ghost** (faint but readable). Players get **no node at all** for hidden rooms (D-09 of Phase 38 stays; fog is never a material toggle on player models).
- **D-07:** Blueprint detail linework (DET-04) is **flat lines on the floor, same style and colours as 2D (thin amber/teal)**, revealed and hidden together with its room.

**Doors**
- **D-08:** Door status shows as **colour plus a small floating icon** (lock, crack, etc.) so it reads at a distance and for colour-blind players. Colours follow the 2D status colours; statuses come from the single shared list (Phase 37 D-05..D-07).
- **D-09:** The GM changes status by **tapping a door and choosing from a small menu**, as in 2D. Players see the change live over the existing door-status SSE path. Touch targets at least 44 px.

**POIs and vents**
- **D-10:** Vents and POIs are **flat icons lying on the room floor**, same icons as 2D, shown only in revealed rooms.
- **D-11:** Tapping a POI opens a **floating card attached next to the POI in 3D space** (user's choice over the screen-overlay popup). The card must be clamped inside the viewport and readable at phone size; planner/researcher decide the technique (e.g. drei `Html`), but it must not go off-screen or become tiny when zoomed out.

**Phone and touch feel**
- **D-12:** Touch devices (phone, tablet, touch TV) are a requirement of this phase's view (VIEW-08). Labels readable at phone size. Budget carried from the roadmap: ~150 draw calls on coarse pointers, DPR cap 1.5, `frameloop="demand"`. Phase 38 left merging to this phase (about 290 to 320 calls today), so geometry merging or instancing is in scope here.
- **D-13:** If a phone struggles, degrade in this order: **lower pixel density first, then turn off the bloom glow**. Layout and content stay identical.

**Sequencing and parity**
- **D-14:** **Player display first, then the GM tactical map.** Plans for the player view are verified before GM-only features (door status editing, dimmed hidden rooms) are layered on. Shared parts are built once.
- **D-15:** Start the **2D-to-3D parity checklist** as `.planning/PARITY.md`: one running file, rows added by phases 39-42, used as Phase 47's gate.

### Claude's Discretion
- Exact colours, icon art, ghost opacity, grow-up easing within the hologram style.
- How `CameraControls`/`OrbitControls` handle swapping an orthographic top-down camera and a perspective orbit camera (unverified; roadmap fallback: key the controls on mode).
- How the view component stays independent of who owns the Canvas (Phase 41).

### Deferred Ideas (OUT OF SCOPE)
- Tokens, deck switching, ghost decks, shafts, reconnect restore: Phase 40.
- Screen-overlay POI popup as an alternative to the floating card: revisit only if the card fails phone legibility in UAT.

### Carried from Phase 38 (locked, quoted from the CONTEXT domain block)
"dev-only switch, 2D stays default in live play (D-07, D-15); one scene node per room/door/deck floor (D-09); whole ship rotates as one (D-01); rotation faults and door faults refuse to render (D-02, D-12, D-17); `default_view.rotation_offset` ignored in 3D until Phase 47 (D-19); fog is client-side, AR-35-01 extends to 3D."

Phase 38 decisions D-01..D-19 are in `.planning/phases/38-scene-contract-and-3d-generation/38-CONTEXT.md`. The ones this phase depends on are D-01, D-02, D-07, D-09, D-12, D-15, D-17 and D-19. D-19 conflicts with the wire behaviour described in the Decisions Needed table below.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description (REQUIREMENTS.md) | Research Support |
|----|-------------------------------|------------------|
| VIEW-01 | GM can switch the camera between top-down and orbit; player displays follow | `encounter_projection` already syncs over SSE (`core/payload_builder.py:131`, `SharedConsole.tsx:924`). Mapping `top-down`→ortho and `iso`→perspective is in Standard Stack / Patterns 1. The 3D path does not read the value yet. |
| VIEW-02 | GM can rotate the view in 90° steps; players follow | `encounter_rotation_offset` and `rotate_view(±90)` exist (`core/encounter_state.py`, `services/encounterApi.ts` `rotateView`). Pattern 2 gives the yaw composition and tween. |
| VIEW-03 | Rooms reveal and hide with the existing reveal timing; players never see hidden rooms, the GM sees them dimmed | `scheduleReveal.ts` timing is reusable; Phase 38 already drops hidden rooms from player nodes and dims them for the GM. The reveal needs new wall geometry and a mount/retain lifecycle (Pitfalls 2-3). Hidden-room POI text reaches the player wire (Pitfall 12). |
| VIEW-04 | Door status is shown and the GM can change it from the 3D view | Door bars already colour by status (`hologramStyle.ts`). The GM write path exists (`encounterApi.setDoorStatus`, `@login_required` at `core/views/encounter.py:158-160`). Icons, pick proxies and the menu are new. |
| VIEW-05 | Vents and POIs are shown in revealed rooms and POI popups work | POIs are flattened to a deck-level `poi` list with `room` (`core/encounter_utils.py` `normalize_deck_poi`). Vents have no room reference (`VentPath`, Decision C). The 3D scene input carries neither (`sceneInput.ts`). |
| VIEW-08 | Works on phones and tablets: touch pan/zoom, readable at phone size, smooth on a mid-range phone | Gesture mapping per mode and the budget/degradation ladder are in Patterns 1, 4 and 6. Device test only, see Validation. |
| DET-04 | Blueprint detail linework is drawn as flat lines on the floors and revealed with its room | `details` are normalised in 2D (`details/detailNormalizer.ts`) and absent from the 3D model (no node kind). New node kind needed (Pattern 5). |
</phase_requirements>

## Summary

Phase 39 is a feature build on top of a working Phase 38 generated ship. The data path is mostly in place: the server already sends `encounter_projection`, `encounter_rotation_offset`, room visibility, door status and the `dev_3d` switch, and the SSE sync for visibility and door status is verified live (`38-UAT.md` test 4e). What is missing is almost all presentation: the 3D view ignores the camera and rotation wire fields, has no walls (rooms are 0.12-unit slabs plus outline segments), has no POIs, vents, details or door icons, has no tap or gesture handling, and has no draw-call budget. Several Phase 38 design choices will fight the Phase 39 behaviour if left as they are: the geometry key includes the rotation, so a 90° step would rebuild the whole ship; a player's reveal changes the node list, so every reveal rebuilds all parts; and `drei` `Bounds` writes to the camera, which would fight `CameraControls`.

The camera question from the roadmap is answered from installed source. drei's `CameraControls` rebuilds its controls whenever its `camera` prop changes, and camera-controls picks its wheel and touch actions by camera type in its constructor. Orthographic cameras do not support `fitToBox`. So swapping ortho and perspective works, but the controls state and the touch mapping need explicit per-mode setup. The recommended approach is to key the controls on mode (the roadmap fallback), which is deterministic, and to prototype it first.

Six decisions block a clean plan and need the user's confirmation, listed in the next section. The largest is that the phase's own requirement set conflicts with Phase 38 D-19: the shared `encounter_rotation_offset` is overwritten by the deckplan's `default_view` on every location change (`core/views/navigation.py:86-89`), so a 3D view that follows the wire cannot ignore `default_view.rotation_offset`.

**Primary recommendation:** Plan the player display first (D-14) as: (1) a camera spike in the real `HologramCanvas` that keys `CameraControls` on mode; (2) pure modules for camera config, gesture/tap rules, rotation tween, label overlap, POI card placement, reveal tween and draw-budget counting, all Vitest-tested; (3) scene additions (walls, POIs, vents, details, door icons) with merged static geometry; (4) wiring into the player `EncounterView` and `SharedConsole`; then the GM view (`gm/views/EncounterView.tsx`). Resolve the six blocking decisions first.

## Decisions Needed Before Planning

These conflict with CONTEXT, the UI spec defaults, the roadmap, or existing code. Each needs a decision. "Recommendation" is what this research would plan unless the user overrides.

| # | Decision | Evidence | Recommendation | User confirm? |
|---|----------|----------|----------------|---------------|
| A | **Vent gating** (UI spec Open Item 3, D-10) | `VentPath` is `{ id, points, label? }` with no room reference (`src/types/encounterMap.ts:430-435`, Read). The 2D renderer draws vents behind the global flag: `(isGM || ventsVisible)` (`EncounterMapRenderer.tsx:1128`, grep). | Option C (recommended): a vent is visible when any of its points lies inside a revealed room, computed client-side with the existing containment helpers. No data or schema change. Option A adds a `room:` key to every vent (demeter has 62 vent polylines) and needs schema and janus-skills sync. Option B keeps only the global toggle, which departs from D-10. | Yes |
| B | **`default_view` vs D-19** | D-19 says 3D ignores `default_view.rotation_offset` until Phase 47. But `navigation.py` writes `encounter_projection` and `encounter_rotation_offset` from `default_view` on every location change (`core/views/navigation.py:86-89`, Read). The roadmap says an authored `default_view` "keeps applying on location change". The 3D view and the GM rotate buttons read the same field. | Honour the shared wire value in 3D, which satisfies the roadmap wording. Amend D-19 in `38-CONTEXT.md` and the schema doc. A literal "ignore" would need a second field and a second state path. | Yes |
| C | **Active deck only** vs Phase 38 stacked view | Phase 38 stacks all decks (`gmSceneInput` holds every deck; `UAT 4a` passed "stacked decks"). The roadmap goal is "the active deck". UI spec Open Item 11 defaults to active deck only, and Phase 40 owns ghosts. | Follow the roadmap and UI spec default: draw the current deck's plate, rooms, doors, hull shell and overlays only. This removes a Phase 38 behaviour that was UAT-validated, so state it explicitly in the plan and the UAT script. | Yes |
| D | **Hidden-room POI text on the player wire** | `current_deck` goes through `withhold_hidden_shaft_pois(normalize_deck_poi(...))` (`core/payload_builder.py:232-234`). That function withholds only shaft-bearing POIs (comment at lines 230-231). Other hidden-room POIs keep `name`, `status` and `description` (`normalize_deck_poi` sets all three, `core/encounter_utils.py:76-86`). VIEW-03 says players never see hidden rooms. | Withhold non-shaft POIs of hidden rooms in the same `current_deck` path (same pattern, same function family). The 2D view already hides them client-side, so the visible result does not change. Changes wire content, not fields. | Yes |
| E | **Font for 3D text** | CLAUDE.md states "**Font**: Cascadia Code (monospace)". The UI spec default is `'Share Tech Mono', 'Cascadia Code', 'Courier New', monospace` from `global.css:12`, with Open Item 7 asking for confirmation. The current 3D caption uses `'Cascadia Code', monospace` (`ShipHologramView.css:12`). | Follow CLAUDE.md: 3D text uses Cascadia Code, matching the existing caption. The project-level stack conflict in `global.css` is a separate issue. This reverses the UI spec default. | Yes |
| F | **LOCKED door colour** | `DOOR_ALERT_STATUSES` contains LOCKED (`src/components/domain/hologram/hologramStyle.ts:60`, Read), so LOCKED is hazard-coloured (`hologramStyle.ts:86`, Read). UI spec and D-08 want amber, as 2D. | Amber, as D-08 says. Changes a Phase 38 style rule, so the parity checklist row must say so. | Yes (UI spec Open Item 4) |
| G | **Floating card chrome vs CLAUDE.md panel rule** | CLAUDE.md: "Panels: Use `DashboardPanel` or `CompactPanel` from `@/components/ui/`". The UI spec specifies bespoke chamfer, border and background for the POI card and door menu. `CompactPanel` exists at `src/components/ui/CompactPanel.tsx` (not read in this session). | Evaluate `CompactPanel` as the card shell first. If its chrome does not fit, record the deviation in `PARITY.md`. | No (planner check). **RESOLVED 2026-12-07: the user approved bespoke chrome for the POI card and door menu as an exception to the CLAUDE.md panel rule (the cards need 16 px and 14 px text; `CompactPanel` text is 11 to 13 px). Recorded in plan 11 and PARITY.md.** |

**Status (2026-12-07):** A to F are resolved by CONTEXT D-R1 to D-R5 (F, the LOCKED colour, by D-R5 and D-08). G is resolved by the user approval above. The seven Open Questions at the end of this file carry the resolutions.

Non-blocking decisions the planner can take without the user: ship-root yaw versus camera yaw for the 90° step (Pattern 2 recommends ship root); instant mode cut (UI spec Open Item 2); mouse left-drag pans in top-down (Open Item 15, recommended, consistent with touch); GM reveals instant to match 2D, which passes `enabled = !isGM` to the reveal hook (`useRoomRevealAnimations.ts` header comment, Read).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Shared camera mode and 90° step | Database / Storage (ActiveView state) | Browser / Client (animates the change) | `encounter_projection` and `encounter_rotation_offset` persist server-side and sync by SSE. The browser only animates. |
| Local look-around (orbit, pan, zoom) | Browser / Client | — | D-02: local to each display, reset by any GM change. |
| Room reveal and hide, player node set | Browser / Client | API / Backend (payload carries all rooms) | The payload carries hidden geometry (AR-35-01). The client drops it. Server withholding for POIs is Decision D. |
| GM dim ghosts for hidden rooms | Browser / Client | — | Existing `isRevealed`/`nodeDim` rule (`hologramStyle.ts`). |
| Door status write | API / Backend | Browser / Client (menu) | `api_encounter_set_door_status` is `@login_required` (`core/views/encounter.py:158-160`) and validates against the list (`core/encounter_state.py` `set_door_status`). |
| POI, vent and detail visibility | Browser / Client | API / Backend (Decision D for POIs) | Client gating by revealed room, as 2D does. |
| Vent global toggle | API / Backend | Browser / Client | `set-vents-visible` (`encounterApi.ts:258-260`, grep). `encounter_vents_visible` is global state. |
| Dev switch | API / Backend (env var) | — | `JANUS_DEV_3D` is read from the environment (`config/settings.py:39`, Read) and sent as `dev_3d` (`core/payload_builder.py:135`, Read). There is no UI control. |
| Phone degradation ladder | Browser / Client | — | DPR, then bloom. Layout does not change. |
| Canvas ownership | Browser / Client (`HologramCanvas`) | — | Keep the view component free of Canvas ownership for Phase 41. |

## Standard Stack

### Core (already installed; no new install)

| Library | Installed version | Purpose | Why this one |
|---------|-------------------|---------|--------------|
| three | 0.182.0 [VERIFIED: node_modules/three/package.json version via `node -p`] | Geometry, materials, cameras | Already the renderer |
| @react-three/fiber | 9.5.0 [VERIFIED: node_modules/@react-three/fiber/package.json] | `Canvas`, `useFrame`, `invalidate`, `frameloop="demand"` | Already used; `frameloop={paused ? 'demand' : 'always'}` in `maps/*` |
| @react-three/drei | 10.7.7 [VERIFIED: node_modules/@react-three/drei/package.json] | `CameraControls`, `Html`, `OrthographicCamera`, `PerspectiveCamera`, `Bounds` | Provides `CameraControls` (wraps camera-controls) and `Html` for overlays |
| camera-controls | 3.1.2 [VERIFIED: node_modules/.pnpm/camera-controls@3.1.2_three@0.182.0/node_modules/camera-controls/package.json via `node -p`] | Orbit, pan, zoom, touch | Pulled in by drei. Import via drei's `CameraControlsImpl` export (`drei/core/CameraControls.js`, line 7 `export { default as CameraControlsImpl } from 'camera-controls'`), so no new direct dependency |
| @react-three/postprocessing | 3.0.4 [VERIFIED: node_modules] | Bloom (`maps/r3f/shared/PostProcessing`) | Existing; `enabled` prop is the degradation switch |
| vitest | 2.1.9 [VERIFIED: node_modules] | Unit tests | Existing; `vitest.config.ts` includes `src/**/__tests__/**/*.test.{ts,tsx}` |
| jsdom | ^25.0.1 [VERIFIED: package.json] | Test environment | Existing |

### Supporting (in-repo, reuse)

| Module | Use in this phase |
|--------|-------------------|
| `ship3d/scene/contract.ts` | `shipRootRotationY`, `gridToWorld`, `ROOM_T`, `FLOOR_T`, `DOOR_H`, `DOOR_T`, `CIRCLE_SEGMENTS` |
| `ship3d/scene/buildSceneModel.ts` | Viewer-aware node set (extend, do not fork) |
| `ship3d/scene/generate/buildParts.ts` | Part build, `applyNodeStyles`, `disposeParts` |
| `hologram/hologramStyle.ts` | `styleFor`, `isRevealed`, `nodeDim`, `HIDDEN_ROOM_DIM`, `OTHER_DECK_DIM`, `DOOR_ALERT_STATUSES` |
| `encounter/animation/scheduleReveal.ts` | Cascade order and timing (pure) |
| `encounter/geometry/viewOrientation.ts` | `toViewOrientation`, `stepRotationOffset`, `normalizeRotationOffset` |
| `encounter/doors/doorVisibility.ts` | `playerDoorVisible` (parity reference; see Pitfall 14) |
| `encounter/details/detailNormalizer.ts` | Detail normalisation and `room:` fail-safe (reuse, do not copy) |
| `encounter/useOrientationTransition.ts` | `prefersReducedMotion()` |
| `encounter/renderer/mapColors.ts` | `COLORS`, `DETAIL_STROKE_WIDTH` |
| `encounter/EncounterIcons.ts` | `ENCOUNTER_ICONS` (raw SVG strings) |
| `services/encounterApi.ts` | `setDoorStatus`, `rotateView`, `setProjection`, `setVentsVisible` |

### Alternatives Considered

| Instead of | Could use | Tradeoff |
|------------|-----------|----------|
| `CameraControls` (drei) | `OrbitControls` (current, `HologramCanvas.tsx`) | OrbitControls has no orthographic pan/zoom parity with touch and no per-mode actions. The drei discourse thread recommends CameraControls for transitions (see Sources). Keep `OrbitControls` on the glb path so its behaviour is unchanged. |
| Key controls on mode (`key={mode}`) | Swap camera prop and rely on drei's memo | Key-on-mode forces a fresh controls instance and avoids the drei camera-toggle bug in the discourse thread. Recommended. |
| drei `Html` for labels, POI card | `Billboard` + `Text` (troika), used in `maps/r3f` | `Html` gives fixed CSS px and real DOM text for wrapping and scroll. `Text` scales with the camera and draws extra calls. Use `Html`. |
| `Bounds` (current `GeneratedShip`) | Manual fit at mount | `Bounds` writes camera position and quaternion itself (`Bounds.js:213-237`), which fights CameraControls. Drop it on the encounter path. |
| One draw per node (Phase 38) | Merged static geometry plus transient meshes (Pattern 4) | Needed for the phone budget. See Pattern 4 for trade-offs. |

**Installation:** none. No package is added or upgraded. `camera-controls` stays a transitive dependency of drei, reached through `CameraControlsImpl`.

**Version verification:** Versions above are the installed versions from `node_modules`. I did not check registry "latest" because this phase does not install anything. drei's registry publish date is 2026-09-25 and camera-controls' is 2025-11-17 (seam legitimacy check output below).

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| @react-three/drei | npm | published 2026-09-25 | 6.1M/wk | github.com/pmndrs/drei | [OK] | Already installed, no change |
| camera-controls | npm | published 2025-11-17 | 6.5M/wk | github.com/yomotsu/camera-controls | [OK] | Transitive via drei, no direct install |

Packages removed due to [SLOP]: none. Packages flagged [SUS]: none. This phase adds no packages. Any package added later must go through the seam check again.

Source: `gsd_run query package-legitimacy check --ecosystem npm @react-three/drei camera-controls` (run this session; verdicts OK).

## Architecture Patterns

### System Architecture Diagram

```
Server state (ActiveView)                    Browser: encounter 3D surface
---------------------------                  ---------------------------------------------
encounter_projection  ──┐                    toViewOrientation()  ──► camera mode
encounter_rotation_offset ─┤  SSE / payload  (top-down → ortho, iso → perspective)
encounter_room_visibility ─┼─────────────►  playerSceneInput / gmSceneInput  (sceneInput.ts)
encounter_door_status ────┤                       │
current_deck (rooms, doors, │                      ▼
   poi, vents, details)   │                buildSceneModel(viewer)    (pure, player drops hidden)
dev_3d (JANUS_DEV_3D) ────┘                        │
                                                   ▼
                                       buildParts()  (cached per node; merged static + transient)
                                                   │
GM actions ──► encounterApi ──► Django           HologramCanvas (owns Canvas, bloom, error boundary)
  set-door-status (login)                          │  injected rig: mode-keyed CameraControls
  rotate-view, set-projection                       │  ship-root group yaw tween (useFrame)
  set-vents-visible (login)                         │  reveal progress (useFrame, scheduleReveal timing)
                                                   ▼
                              gestures ──► tap (<10 px, <300 ms) ──► door menu / POI card (drei Html)
```

### Recommended Project Structure (new files only; names are suggestions)

```
src/components/domain/ship3d/scene/generate/
├── walls.ts               # side-only room walls from outline rings (new; Pattern 3)
├── details.ts             # flat detail linework per room / exterior (DET-04)
├── vents.ts               # vent polylines as LineSegments (Decision A)
├── poiDecals.ts           # POI icon textures and instanced decals
└── doorIcons.ts           # status icon table (pure) and instanced icons
src/components/domain/ship3d/camera/
├── cameraModes.ts         # mode -> CameraControls props (pure)
├── rotationTween.ts       # unwrapped yaw tween, reduced-motion cut (pure)
├── gestures.ts            # tap threshold, drag vs tap (pure)
├── labelOverlap.ts        # greedy overlap rule (pure)
├── poiCardPlacement.ts    # flip and clamp with 16 px margin (pure, Html calculatePosition)
├── drawBudget.ts          # counts draw groups per node (pure; Vitest budget test)
└── degradeLadder.ts       # frame-time ladder: DPR 1.5 → 1.0, bloom off (pure)
src/components/domain/ship3d/EncounterScene.tsx   # R3F children, no Canvas ownership
```

### Pattern 1: Mode-keyed camera rig (VIEW-01, VIEW-08)

**What:** Render both cameras, make the active one default, and key `CameraControls` on mode so each mode gets a fresh controls instance with its own actions.

**Why:** drei creates the controls in `useMemo(() => new Impl(explCamera), [Impl, explCamera])` [VERIFIED: node_modules/@react-three/drei/core/CameraControls.js:66], and camera-controls chooses wheel and touch actions in its constructor from the camera type [VERIFIED: node_modules/.pnpm/camera-controls@3.1.2_three@0.182.0/node_modules/camera-controls/dist/camera-controls.module.js:662-676]. A remount is therefore the clean way to change camera type. Forum reports of OrbitControls misbehaving after `makeDefault` toggles were fixed in drei [CITED: https://discourse.threejs.org/t/react-three-fiber-toggling-between-cameras-unexpected-behaviour/37199, fetched; confidence LOW, see Sources].

**Facts the planner must respect:**
- `orthographic` `wheel` defaults to `ACTION.ZOOM`, `perspective` to `ACTION.DOLLY` [VERIFIED: camera-controls.module.js:666-668].
- `touches.two` defaults to `TOUCH_ZOOM_TRUCK` for ortho and `TOUCH_DOLLY_TRUCK` for perspective [VERIFIED: camera-controls.module.js:672-674].
- `touches.one` defaults to `TOUCH_ROTATE` for both. Top-down needs `TOUCH_TRUCK` (one-finger pan, D-04) [VERIFIED: camera-controls.module.js:671].
- `mouseButtons.left` defaults to `ROTATE` for both. Top-down left-drag should pan (UI spec Open Item 15) [VERIFIED: camera-controls.module.js:663].
- `getDistanceToFitBox` and `_collisionTest` are not supported for ortho and warn [VERIFIED: camera-controls.module.js:168-172, 1950-1952]. Do not call `fitToBox` in top-down.
- `minZoom` defaults to `0.01` and `maxZoom` to `Infinity` [VERIFIED: camera-controls.module.js:417, 422]. Set limits from the one-cell-96-px rule explicitly.
- `smoothTime` defaults to `0.25` and `draggingSmoothTime` to `0.125` [VERIFIED: camera-controls.module.js:427, 432]. Damping means frames keep coming after a release, so `frameloop="demand"` relies on the controls' `update` events (drei calls `invalidate` on `control`, `update`, `transitionstart`, `wake`; `CameraControls.js:74-96`).
- `restProps` are forwarded to the controls instance [VERIFIED: node_modules/@react-three/drei/core/CameraControls.js:148], so `touches`, `mouseButtons` and polar limits can be passed as props.

```ts
// PROPOSED (ASSUMED until the spike runs). Property names verified in camera-controls.module.js:662-676.
// Module-level constant; never a new object per render (drei re-applies props each render).
const TOP_DOWN_CONTROLS = {
  minPolarAngle: 0,
  maxPolarAngle: 0,
  mouseButtons: { left: ACTION.TRUCK, middle: ACTION.DOLLY, right: ACTION.TRUCK, wheel: ACTION.ZOOM },
  touches: { one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.TOUCH_TRUCK },
};
```

`ACTION` is `CameraControls.ACTION` (the enum in camera-controls.module.js:19-30 includes `TOUCH_ROTATE`, `TOUCH_TRUCK`, `TOUCH_DOLLY_TRUCK` and `TOUCH_ZOOM_TRUCK` in its docs table). Confirm the enum keys in the spike.

**Top-down orientation (derived, ASSUMED until the spike):** With the camera at `(0, H, 0)` looking at the origin, `camera.up = (0, 0, -1)` puts screen-right at world +X and screen-down at world +Z. That matches `gridToWorld` (X = x − cx, Z = y − cy) and the 2D top-down map at offset 0 (UI spec Camera section). Verify with a golden on the projection of two known points.

### Pattern 2: Rotation is a ship-root yaw tween, not a rebuild (VIEW-02, D-03)

**What:** The 90° step animates one yaw on the existing ship root. Nothing is rebuilt and the geometry key does not change.

**Sign and composition:** `shipRootRotationY(degrees) = (−degrees × π) / 180` [VERIFIED: src/components/domain/ship3d/scene/contract.ts:55-61, Read]. The 2D top-down projection rotates by `+offset` clockwise on screen [VERIFIED: src/components/domain/encounter/geometry/gridProjection.ts:105-106, `x = cos·gx − sin·gy`, `y = sin·gx + cos·gy`, SVG y-down]. Since `shipRootRotationY` is linear, the total yaw is `shipRootRotationY(rotationDeg + offset)`. The sign is pinned by `rotationGolden.test.ts` (Phase 38, T-38-06); extend that golden rather than re-deriving it.

**Tween must unwrap:** `stepRotationOffset` wraps modulo 360 [VERIFIED: src/components/domain/encounter/geometry/viewOrientation.ts:72-74, Read]. A 270→0 step tweened on the wrapped value would swing the long way (−270°). Keep an unwrapped accumulator in the tween and apply `shipRootRotationY` to it.

**Where the ship root lives:** `GeneratedShip.tsx:63-66` wraps the content in `<Bounds>` and `<group rotation-y={rotationY}>`. Replace `Bounds` on this path with the manual fit and move the rotation to a ref-driven `useFrame` tween. Do not put `rotationDeg` into `model.key` (see Pitfall 1).

**Reduced motion:** `prefersReducedMotion()` [VERIFIED: src/components/domain/encounter/useOrientationTransition.ts:35-41, grep] gives an instant cut.

**Camera on GM change:** D-02 says a GM change snaps every display to the shared view. Reset the camera to the mode's rest pose on any GM change (mode or step). Local camera state is then cleared, and the ship yaw tweens.

### Pattern 3: Reveal is mount, progress and retain (VIEW-03, D-05, D-06)

**Timing:** `scheduleReveal(prev, curr, rooms, mapIdentity, prevMapIdentity, opts)` is pure and returns steps with `delayMs = baseDelayMs + idx × staggerMs` [VERIFIED: src/components/domain/encounter/animation/scheduleReveal.ts:82-147]. Defaults: `DEFAULT_BASE_DELAY_MS = 50`, `DEFAULT_STAGGER_MS = 75`, `DEFAULT_ANIMATION_DURATION_MS = 400` [VERIFIED: scheduleReveal.ts:40-42]. Reuse it; do not write a new cascade.

**Lifecycle conflict:** Phase 38 excludes hidden rooms from the player model entirely [VERIFIED: src/components/domain/ship3d/scene/buildSceneModel.ts:235-236, `if (player && !revealed) continue;`]. D-06 keeps that. So:
- **Reveal:** a node is mounted with progress 0 and tweened to 1 over `DEFAULT_ANIMATION_DURATION_MS`, starting at `delayMs`.
- **Hide:** the node must stay mounted until its tween reaches 0, even though `buildSceneModel` already excludes it. The view layer keeps a `retained` set of hiding node ids and drops each one after its clear timer, as `useRoomRevealAnimations.ts` does for CSS (its clear timer is `step.delayMs + DEFAULT_ANIMATION_DURATION_MS + 50`, `useRoomRevealAnimations.ts:115-123`, grep-confirmed).
- **Mode:** the reveal hook takes `enabled` and returns an empty map when disabled (`useRoomRevealAnimations.ts:80-85` and `:138`, grep-confirmed). Use the same flag: GM instant (2D parity), player animated.

**Walls are new geometry:** Phase 38 rooms are `roomSlabGeometry` (a `ROOM_T` slab, `rooms.ts:15-19`) plus outline segments (`rooms.ts:70-87`). There are no walls. `extrudeOutlines` produces caps and sides together [VERIFIED: src/components/domain/ship3d/scene/generate/shapes.ts:146-156], which is not enough for a side-only wall. Build walls from ring edges (quads, no caps) with a unit height, and grow them with `scale.y` (0→1) in `useFrame`. This avoids rebuilding geometry per frame.

**Per-part rise on a merged mesh:** see Pattern 4.

### Pattern 4: Merged static geometry plus transient meshes (VIEW-08, D-12)

**Budget (derived, ASSUMED until measured):** Phase 38 counts one mesh per node. A room is a mesh plus an outline `LineSegments` (2 draw calls). A door is 1 draw call. A hull shell is one mesh with two material groups (2 draw calls) plus an outline (1). A deck plate is 1. The grid helper is 1. For demeter's largest deck (`deck_a`: 55 rooms, 59 doors, 48 vent polylines; [VERIFIED: data/ships/demeter/deckplan.yaml via `yaml.safe_load` this session]), the node rules give about 110 (rooms) + 59 (doors) + 1 (plate) + 3 (hull) + 1 (grid) = **174 draw calls before postprocessing**, already over the 150 target. Phase 38's CONTEXT figure for all decks is about 290. A three.js mesh with several material groups issues one draw call per group.

**Option M1 (recommended):** One merged static mesh and one merged outline per deck for the revealed set, rebuilt whenever the revealed set changes (pure builder, testable), plus a short-lived transient mesh per room while it animates. Doors merge into one mesh per status (at most five, `DOOR_STATUSES`), with icons as one `InstancedMesh` per status. Vents and details are one `LineSegments` each. POI decals are one `InstancedMesh` per icon. Expected count for `deck_a` is roughly 25 to 35 (derived, ASSUMED), inside the budget with room for bloom.

**Option M2:** One merged room-wall mesh with a per-vertex room index and a `DataTexture` holding each room's progress and dim. No rebuild on reveal, but more shader work, and the holo material must take per-vertex colour and opacity. Phase 38 uses one `ShaderMaterial` per surface (`holoMaterial.ts:31-62`, Read), so M2 needs a new material.

**Choose after the spike.** M1 is simpler and testable in node. M2 avoids rebuilding the static mesh on each player reveal.

**GM side:** the GM model keeps hidden rooms and updates visibility in place (`applyNodeStyles`, `buildParts.ts:160-180`, Read), so the GM path needs no rebuild on visibility change. Merging must keep that property, or the GM path loses its in-place update.

### Pattern 5: Details, vents and POIs as new scene nodes (DET-04, VIEW-05)

The Phase 38 scene model has four node kinds: `room`, `door`, `deck_floor`, `hull` (`buildSceneModel.ts:111`, Read). Details, vents, POIs and door icons need new node kinds or a separate overlay builder fed by the same viewer rule.

- **Details (DET-04):** `DetailEntry` carries `room` as the gating condition. Present means interior (reveal-gated), absent means exterior (always visible), and an unknown `room` is dropped for players and shown dim to the GM (`encounterMap.ts` comment around lines 442-449, grep). Reuse `details/detailNormalizer.ts`. Style: `COLORS.detail` (`#3a5a5a`, `mapColors.ts:26`, Read) at 1 CSS px, because WebGL lines do not scale with the 2D `DETAIL_STROKE_WIDTH` (1.25, derived `WALL_THICKNESS / 4` with `WALL_THICKNESS = 5`, `mapColors.ts:39, 45`, Read).
- **Vents:** `VentPath` has no room reference (Decision A). Draw as flat `LineSegments` in `COLORS.vent` (`#2d7a5a`, `mapColors.ts:24`, Read) and `COLORS.ventHidden` (`#1a4a35`, `mapColors.ts:25`, Read) for the GM while hidden, gated by `encounter_vents_visible` for players. Icon asset: `Ventillation - Light - 64x64.svg` (`src/assets/icons`, exists).
- **POIs:** `PoiData` is `{ id, type, room, position, name, icon, status?, description?, shaft? }` [VERIFIED: src/types/encounterMap.ts:117-129, Read]. Shown only when `room` is revealed. The flattening that sets `room`, `name`, `status` and `description` is `core/encounter_utils.py:80-85` (grep-confirmed). Icons come from `ENCOUNTER_ICONS` as raw SVG strings with `currentColor` (`EncounterIcons.ts:14-37`, Read). Rasterise through an `Image` and a canvas to a `CanvasTexture`, colouring per type. Colours per UI spec: hazard `#8b5555`, objective `#8b7355`, item `#5a7a7a`, other `#4a6b6b`.
- **Door icons:** `DOOR_STATUSES` is `['OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED']` [VERIFIED: src/types/encounterMap.ts:68, Read]. The Python mirror is `frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'})` [VERIFIED: core/door_contract.py:28, Read]. The icon table must be keyed on this list and tested for parity.

**Node-type gating for the GM:** the GM sees hidden-room POIs as dim ghosts (UI spec Default). Players get no node.

### Pattern 6: Overlays as drei `Html` with fixed CSS size (VIEW-05, D-11, VIEW-08)

`Html` with `transform` off (the default) and no `distanceFactor` keeps the DOM at a fixed CSS size: the scale is `1` when `distanceFactor` is undefined [VERIFIED: node_modules/@react-three/drei/web/Html.js:274-275, Read]. It repositions only when the projected position changes by more than `eps` (`Html.js:224`, Read). Its `calculatePosition` prop decides placement [VERIFIED: Html.js:100, 148, 223, grep], so the POI card clamp and flip can live in a pure function (`poiCardPlacement.ts`).

- Use the default (`transform=false`) for labels and the POI card. Labels get `pointer-events: none`; the card gets `pointer-events: auto` and `touch-action: pan-y` so its text scrolls while the canvas keeps `touch-action: none`.
- Per-frame cost: every `Html` runs a `useFrame` projection (`Html.js:219-224`). With ~60 labels and demand rendering this is small, but overlap culling should run once per frame over all labels, not per label.

```tsx
// Fixed CSS size: no transform, no distanceFactor (verified Html.js:274-275).
<Html position={[poi.x, poiY, poi.z]} zIndexRange={[20, 0]} calculatePosition={placeCardFor(card)}>
  <PoiCard poi={poi} />
</Html>
```

`zIndexRange` appears in drei's Html props [VERIFIED: Html.js:99] with default `[16777271, 0]`; a small range keeps the card above the labels inside the overlay stacking context (ASSUMED until checked in the spike).

### Pattern 7: Gestures and tap rule (VIEW-08, D-04)

Tap = pointer-up within 10 CSS px of pointer-down and under 300 ms (UI spec). Only a tap opens a card or menu, so orbiting over a POI never opens it. Mouse: left-drag orbit (perspective) or pan (top-down), right-drag pan, wheel zoom, Shift + left-drag yaw (Open Item 5 default). Touch: one finger orbit or pan, two-finger pan, pinch zoom, twist yaw. Pick proxies: at least 44 CSS px, sized in screen space per frame. Make them visible meshes with `colorWrite = false` and `depthWrite = false`. Whether invisible-material meshes still raycast in R3F 9.5 is ASSUMED; prototype it.

### Pattern 8: Degradation ladder (D-13)

A pure `degradeLadder(state, frameMs)` steps DPR `1.5 → 1.0` and then bloom off when the average frame time stays above 33 ms for 3 consecutive seconds, and never steps back up for the session (UI spec, Phone Budget). `HologramCanvas` hardcodes `dpr={[1, 2]}` (`HologramCanvas.tsx:82`, Read) and `frameloop` is unset (default `always`). Add these as props so the glb path keeps its current behaviour (D-14(b) of Phase 38).

### Anti-Patterns to Avoid

- **Putting `rotationDeg` or any visibility into `model.key`.** It forces `GeneratedShip`'s `useMemo([model.key])` to rebuild the whole ship (Pitfall 1).
- **Using `Bounds` alongside `CameraControls`.** `Bounds` writes camera position and quaternion in its own `useFrame` (`Bounds.js:213-237`) and will fight the controls.
- **Calling `fitToBox`/`getDistanceToFitBox` on the ortho camera.** Not supported (camera-controls.module.js:1950-1952).
- **Passing `touch-action: none` to the page or card.** It breaks scroll and the card (UI spec: canvas only).
- **Treating `encounter_hologram` as the switch.** Phase 38 made `JANUS_DEV_3D` the switch (`config/settings.py:39`, Read). `encounter_hologram` is still on the wire until Phase 47 (`core/payload_builder.py:133-134`, Read comment). Do not read it for 3D.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Camera gestures, damping, pinch, twist | Custom pointer math | `CameraControls` with per-mode `touches` and `mouseButtons` | Pinch, twist and damping are already implemented and tested in camera-controls |
| Reveal cascade order and timing | New sort and delay code | `scheduleReveal` (pure) | Same timing as 2D is a locked requirement (VIEW-03) |
| Hidden-room and door visibility rules | New predicate | `isRevealed` / `roomsOf` (`hologramStyle.ts`), `playerDoorVisible` as parity reference | One rule across glb, generated and 2D |
| Dim rules | New dim table | `nodeDim` with `HIDDEN_ROOM_DIM` and `OTHER_DECK_DIM` | Existing constants |
| Rotation sign | Re-derived angle maths | `shipRootRotationY` and the existing goldens | Sign is pinned by Phase 38 tests |
| Door status colours and icon meanings | Hand-written colours | `styleFor` plus a status→icon table keyed on `DOOR_STATUSES` | Single list (Phase 37 D-05..D-07) |
| POI and vent icons | Redrawn SVGs | `ENCOUNTER_ICONS` rasterised to a canvas texture | Same icon set as 2D (D-10) |
| Overlay DOM placement | Manual `project()` every frame | drei `Html` with `calculatePosition` | Projection and z-index handled by drei |
| Label collision | Hard-coded zoom thresholds | Greedy y-ascending overlap rule (UI spec) | Pure and testable |
| Reduced-motion check | New media query code | `prefersReducedMotion()` | Existing helper |

**Key insight:** Most of the work is wiring. The risk is in the new geometry (walls, merged meshes) and in camera mode changes, not in gesture or timing logic.

## Common Pitfalls

### Pitfall 1: Rotation inside the geometry key rebuilds the whole ship on every 90° step
**What goes wrong:** Each GM step rebuilds every part and disposes the old ones.
**Why it happens:** `buildSceneModel.ts:162-170` (`finish`) passes `rotationDeg` into `geometryKey`, and `GeneratedShip.tsx:35-39` memoises `buildParts` on `model.key`. `Ship3DView.tsx:76` also compares `rotationDeg` in its memo.
**How to avoid:** Remove `rotationDeg` from the key for the encounter path, or pass the offset separately. Keep the authored `rotationDeg` in the key only if the deck rotation is part of the geometry (it is not: rotation is applied at the root).
**Warning signs:** A 90° step causes a visible hitch, or the disposal test counts a dispose on rotation change.

### Pitfall 2: A player's reveal rebuilds all geometry
**What goes wrong:** Each reveal or hide changes the node list, so `model.key` changes and every part is rebuilt. The reveal animation has no mounted node to animate.
**Why it happens:** Players get no node for hidden rooms (D-06), and `nodeGeometryKeyPart` includes the node list (`buildSceneModel.ts:141-160`, `finish` at 162-171).
**How to avoid:** Cache geometry per node id plus its own geometry key, so adding a room builds one part. Keep the player node list driven by visibility, with the retained-set rule of Pattern 3.
**Warning signs:** Reveal frame time spikes with deck size; `buildParts` call count equals the node count on each SSE echo.

### Pitfall 3: Room walls do not exist yet
**What goes wrong:** The plan assumes an existing wall mesh to grow. Phase 38 has only slabs and outline segments (`rooms.ts`).
**Why it happens:** Phase 38 D-06 only gave walls to the hull shell.
**How to avoid:** Add `walls.ts` (side-only quads from ring edges). Test it against the room outlines in `roomGeometry`/`shapes.ts`.
**Warning signs:** A "grow up" that is just a slab appearing.

### Pitfall 4: `Bounds` fights `CameraControls`
**What goes wrong:** Camera jumps or the orbit snaps back after a reveal or a resize.
**Why it happens:** `Bounds` writes camera position and quaternion in its own `useFrame` (`Bounds.js:213-237`) and refits in a layout effect whose dependencies include `size` and `camera` (`Bounds.js:206-212`). `GeneratedShip.tsx:63` uses `fit clip observe`.
**How to avoid:** Remove `Bounds` on the encounter path. Compute the rest pose from the deck footprint once, then use `CameraControls.setLookAt` in an effect keyed on mode and on GM change.
**Warning signs:** The camera returns to rest on every SSE echo.

### Pitfall 5: Camera mode change loses or corrupts the controls
**What goes wrong:** After switching ortho↔perspective the controls ignore input, or pinch zoom acts as dolly on an ortho camera (no dolly).
**Why it happens:** Actions are fixed at construction by camera type (`camera-controls.module.js:662-676`). The drei controls are recreated on camera change, so state is lost (`CameraControls.js:66`). The thread reports the same class of problem (see Sources).
**How to avoid:** Key the `CameraControls` element on mode, set `touches`/`mouseButtons`/polar props explicitly per mode, and call `setLookAt` (and `camera.zoom` for ortho) after mount. Prototype this first; it is the roadmap's stated unknown.
**Warning signs:** Pinch does nothing in top-down; first drag after a switch orbits instead of pans.

### Pitfall 6: Rotation tween spins the long way
**What goes wrong:** 270→0 animates through 180°.
**Why it happens:** `stepRotationOffset` wraps (`viewOrientation.ts:72-74`).
**How to avoid:** Tween an unwrapped accumulator (Pattern 2).
**Warning signs:** A test where 270 + 90 takes −270 across the tween.

### Pitfall 7: Rotation sign is wrong for the offset
**What goes wrong:** The GM's clockwise step turns the 3D ship counter-clockwise.
**Why it happens:** 2D clockwise is positive `offset` in `gridProjection`, and `shipRootRotationY` negates degrees.
**How to avoid:** Use `shipRootRotationY(rotationDeg + offset)` and extend `rotationGolden.test.ts` to offset 90 and 270 on the composed total.
**Warning signs:** Cronus (authored 90) looks correct at offset 0 but mirrored at offset 90.

### Pitfall 8: `frameloop="demand"` stops animation and damping
**What goes wrong:** Reveal tweens or damping freeze mid-way.
**Why it happens:** Nothing invalidates the frame unless something calls `invalidate()`.
**How to avoid:** Call `invalidate()` from every tween step while progress is in `(0, 1)`, and rely on drei's controls events for damping. The glb path's `autoRotate` (`HologramCanvas.tsx:90`) needs continuous frames, so keep `always` on that path if any caller sets `autoRotate`.
**Warning signs:** Camera stops a few frames after a fling.

### Pitfall 9: DOM overlays steal or leak touches
**What goes wrong:** Scrolling the POI card rotates the camera, or taps on the card close the card.
**Why it happens:** R3F listens on the canvas element only, but the card is a sibling DOM node whose pointers can bubble to the container.
**How to avoid:** Card: `pointer-events: auto; touch-action: pan-y; onPointerDown={e => e.stopPropagation()}` on the card root. Labels: `pointer-events: none`. Canvas only: `touch-action: none`.
**Warning signs:** Card closes when the user scrolls inside it.

### Pitfall 10: Labels and POI cards cost per frame
**What goes wrong:** Frame time rises with label count on phones.
**Why it happens:** Each `Html` runs a `useFrame` projection (`Html.js:219-224`).
**How to avoid:** Run overlap culling once per frame in the parent and render only visible labels. Keep the label count low (revealed rooms only for players).
**Warning signs:** Frame time rises when labels are on and falls when they are off.

### Pitfall 11: Shared `HologramCanvas` props change the glb path
**What goes wrong:** Changing `dpr` or `frameloop` in `HologramCanvas` alters the glb view that Phase 38 UAT validated.
**Why it happens:** `HologramCanvas` is shared (`ShipHologramView.tsx`, `Ship3DView.tsx`).
**How to avoid:** Add `dpr`, `frameloop` and a `cameraRig` slot as props with the current values as defaults. Phase 38 D-14(b) requires glb behaviour to stay unchanged.
**Warning signs:** The DEV caption glb view looks different on the hologram path.

### Pitfall 12: Hidden-room POI text reaches the player wire
**What goes wrong:** A player's devtools shows the name and description of a POI in a hidden room. VIEW-03 says players never see hidden rooms.
**Why it happens:** `withhold_hidden_shaft_pois` withholds only shaft-bearing POIs (`core/payload_builder.py:230-234`, Read). `normalize_deck_poi` keeps `name`, `status` and `description` for every POI (`core/encounter_utils.py:80-85`, grep-confirmed).
**How to avoid:** Decision D. Recommended: extend the withholding to all POIs of hidden rooms in the player `current_deck` path. Add a payload test to `core/tests/test_payload_builder.py`.
**Warning signs:** The payload test finds a hidden room's POI `name`.

### Pitfall 13: LOCKED colour mismatch
**What goes wrong:** LOCKED reads as hazard in 3D and amber in 2D.
**Why it happens:** `DOOR_ALERT_STATUSES` includes LOCKED (`hologramStyle.ts:60`, Read), and `styleFor` returns hazard for it (`hologramStyle.ts:86`, Read).
**How to avoid:** Decision F. Changing it alters the Phase 38 style table. Update the parity row.
**Warning signs:** Colour-blind check on a LOCKED door fails the 2D comparison.

### Pitfall 14: Exterior-door parity gap
**What goes wrong:** A single-room exterior door shows in 2D but not in 3D when its room is hidden and its other side is revealed.
**Why it happens:** The 2D renderer adds a spatial fallback for exterior doors (`DoorsLayer.tsx` around lines 53-65, grep-confirmed), but `isRevealed` in 3D checks only the door's own rooms (`hologramStyle.ts:113-116`, Read; `roomsOf` at 103-107).
**How to avoid:** Either add the same fallback to the 3D door visibility (needs the room list and cell lookup), or log it in `PARITY.md` as a known difference. Not a blocker.
**Warning signs:** A parity test where a 2D-visible exterior door is missing in 3D.

### Pitfall 15: POI and vent colours and fonts drift from the spec
**What goes wrong:** The 3D text font or colours differ from the agreed palette.
**Why it happens:** Decision E: CLAUDE.md names Cascadia Code, while `global.css:12` leads with `'Share Tech Mono'`.
**How to avoid:** Decision E; use the palette constants from `mapColors.ts`, not hex literals.

### Pitfall 16: Merging breaks per-room hide and per-room colour
**What goes wrong:** One merged mesh cannot hide one room or change one room's dim.
**Why it happens:** Each surface has its own `ShaderMaterial` with `uOpacity`/`uColor` uniforms (`holoMaterial.ts:31-62`, `buildParts.ts:169-178`).
**How to avoid:** M1 rebuilds the static mesh on visibility change for players and keeps GM visibility in place with per-vertex attributes; M2 needs per-vertex colour and opacity. Decide in the spike.

### Pitfall 17: Vents with no room, global toggle
**What goes wrong:** Vents in hidden rooms appear for players when the global toggle is on.
**Why it happens:** `VentPath` has no room (Decision A), and 2D gates vents globally (`EncounterMapRenderer.tsx:1128`, grep).
**How to avoid:** Decision A, Option C recommended. Test it with the demeter vent fixture.

### Pitfall 18: Door menu opens on right-click in 2D, not tap
**What goes wrong:** D-09 says "tapping a door ... as in 2D", but the 2D GM door menu opens on right-click (`DoorsLayer.tsx:84` binds `onContextMenuHandler`; `EncounterMapRenderer.tsx:950` comment "Door right-click handler", grep-confirmed).
**Why it happens:** Mouse-first 2D.
**How to avoid:** Mouse: right-click opens the menu (2D parity). Touch: tap opens it. Both routes call the same handler.

### Pitfall 19: Dev switch and stale wire fields
**What goes wrong:** The plan reads `encounter_hologram` as the flag, as the roadmap "Reuses" line says.
**Why it happens:** The roadmap predates Phase 38 D-07/D-14(a), which made `JANUS_DEV_3D` the switch (`config/settings.py:39`).
**How to avoid:** Read `dev_3d` only. Leave `encounter_hologram` alone until Phase 47.

### Pitfall 20: Phase 38 stacked view is removed without a UAT line
**What goes wrong:** Phase 38's "stacked decks" UAT behaviour disappears silently.
**Why it happens:** Decision C.
**How to avoid:** Decision C; write the removal into the plan and the UAT.

### Pitfall 21: Reveal GM and player animation mismatch
**What goes wrong:** The GM sees an animation the 2D map does not show.
**Why it happens:** 2D reveal hook receives `enabled = !isGM` (`useRoomRevealAnimations.ts` header, Read).
**How to avoid:** Mirror it: GM instant, player animated (planner decision, not blocking).

### Pitfall 22: iOS WebGL and the touch device
**What goes wrong:** The GM tablet loses its WebGL context or runs slowly.
**Why it happens:** Unknown here; no device was available. ROADMAP notes a device test.
**How to avoid:** Device test on the GM's actual iPad or phone (Validation, manual).

## Code Examples

### Rotation target from wire values (derived from verified `shipRootRotationY`)

```ts
// Source: contract.ts:59-61 (shipRootRotationY) and viewOrientation.ts:72-74 (stepRotationOffset).
// The total yaw is linear in degrees, so the sum of two sign-correct yaws is one yaw of the sum.
// `unwrapped` is the tween accumulator (not wrapped), so 270 -> 0 swings +90, not -270.
import { shipRootRotationY } from '../scene/contract';

export function totalYaw(authoredDeg: number, unwrappedOffsetDeg: number): number {
  return shipRootRotationY(authoredDeg + unwrappedOffsetDeg);
}
```

### Top-down camera orientation (ASSUMED until the spike)

```ts
// Derived: up = (0,0,-1) makes screen-right +X and screen-down +Z (grid +y), matching gridToWorld.
camera.position.set(0, cameraHeight, 0);
camera.up.set(0, 0, -1);
camera.lookAt(0, 0, 0);
```

### Reveal step timing (uses the existing pure scheduler)

```ts
// Source: scheduleReveal.ts:82-147 (pure) and defaults at :40-42.
// Caller keeps a `progressStartMs` per room and tweens 0->1 over DEFAULT_ANIMATION_DURATION_MS.
const steps = scheduleReveal(prevVisibility, visibility, rooms, mapIdentity, prevMapIdentity);
for (const s of steps) starts.set(s.roomId, { anim: s.anim, startMs: now + s.delayMs });
```

### Tap rule (pure)

```ts
// UI spec: a tap is pointer-up within 10 CSS px of pointer-down and under 300 ms.
export function isTap(down: { x: number; y: number; t: number }, up: { x: number; y: number; t: number }): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) < 10 && up.t - down.t < 300;
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `OrbitControls` for every 3D map (`HologramCanvas.tsx:88-95`) | `CameraControls` for camera-type changes and transitions | camera-controls 3.x; drei wrapper (installed 10.7.7) | Per-mode touch and mouse actions and smooth transitions; the discourse thread recommends it for transitions [CITED, LOW] |
| `makeDefault` camera toggling with OrbitControls | Mode-keyed controls remount | drei fix referenced in the thread (commit `0f44e35`, not verified in 10.7.7) | Avoids the reported misbehaviour; verify in the spike |
| One mesh per node | Merged static geometry plus transient meshes | Phase 39 (this phase) | Brings active-deck draws under 150 |
| `Bounds` auto-fit | Manual rest pose and `setLookAt` | Phase 39 | No camera writes outside the controls |

**Deprecated / outdated for this phase:**
- `encounter_hologram` as the 3D switch: superseded by `JANUS_DEV_3D` (Phase 38 D-07/D-14(a)).
- `Bounds` on the encounter path: conflicts with the controls.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Keying `CameraControls` on mode gives a clean ortho↔perspective swap with the touch overrides applied | Pattern 1 | Camera spike fails; fall back to separate canvases or `OrbitControls` for orbit only |
| A2 | Top-down camera `up = (0,0,-1)` matches the 2D orientation at offset 0 | Pattern 1, Code Examples | Mirror or 90° offset in top-down; caught by projection golden |
| A3 | Merged static mesh keeps draws around 25 to 35 for `deck_a` | Pattern 4 | Budget missed; go to M2 |
| A4 | Invisible pick proxies (`colorWrite=false`) still raycast in R3F 9.5 | Pattern 7 | Taps miss; use visible low-opacity proxies |
| A5 | `calculatePosition` on `Html` can implement the card flip and clamp without extra re-renders | Pattern 6 | Card jitter; move placement to parent |
| A6 | `zIndexRange` small range keeps the card above labels | Pattern 6 | Labels cover the card; adjust range |
| A7 | The drei fix for camera toggling is present in 10.7.7 | State of the Art | Bug still present; keyed remount still avoids it |
| A8 | iOS WebGL handles the merged geometry and `frameloop="demand"` on the GM tablet | Pitfall 22 | Device test fails; degrade ladder or reduce scope |
| A9 | Walls built from ring-edge quads, scaled by `scale.y`, look like "growing from the floor" | Pattern 3 | Visual mismatch; prototype |
| A10 | Vent option C (any point in a revealed room) gives acceptable results on demeter | Decision A | Vents show in wrong rooms at boundaries; choose option A |
| A11 | Player payload carries all `current_deck` keys (`details`, `vents`) unfiltered | Decision D and Pitfall 12 | Details or vents missing on the wire; a payload test would show it |
| A12 | Draw-call count for demeter `deck_a` under Phase 38 rules is about 174 | Pattern 4 | Count wrong; measure with `renderer.info` on a desktop build |

**If this table is empty:** not applicable. Items A1-A12 need confirmation through the spike or the device test before plans lock.

## Open Questions (RESOLVED)

All seven are resolved. Q1 to Q5 were decided by the user during plan-phase (CONTEXT `Post-Research Decisions` D-R1 to D-R5); Q6 and Q7 are resolved by the plan set.

1. **Vent gating (Decision A). (RESOLVED)**
   - What we knew: `VentPath` has no room; 2D is global.
   - Resolution: CONTEXT D-R1. Vents are their own GM-toggled layer, not tied to room reveal, using the existing `encounter_vents_visible` state and `set-vents-visible` endpoint (no new wire field). The player payload omits `current_deck.vents` while hidden (plan 02); the overlay model returns vents only while `ventsVisible` (plan 04). Options A and C are not used. REQUIREMENTS VIEW-05 and ROADMAP success criterion 4 were amended to match.
2. **`default_view` (Decision B). (RESOLVED)**
   - Resolution: CONTEXT D-R2. The 3D view honours the wire values (`encounter_rotation_offset`, `encounter_projection`), so an authored `default_view` keeps applying on location change. This amends Phase 38 D-19 (supersession note added to `38-CONTEXT.md`; schema doc updated by plan 02).
3. **Active deck only (Decision C). (RESOLVED)**
   - Resolution: CONTEXT D-R3. The encounter view draws the active deck only; the Phase 38 stacked view is not carried over and ghost decks are Phase 40 (plan 01 `narrowToActiveDeck`, recorded as a PARITY row).
4. **Hidden-room POI text (Decision D). (RESOLVED)**
   - Resolution: CONTEXT D-R4. `core/payload_builder.py` withholds every POI of a hidden room from the player payload, not only shaft POIs (plan 02, T-39-03).
5. **Font (Decision E). (RESOLVED)**
   - Resolution: CONTEXT D-R5. 3D text uses Cascadia Code, per CLAUDE.md (plans 10 and 11).
6. **Merge strategy (M1 vs M2). (RESOLVED)**
   - Resolution: **M1** (static merge per style bucket, rebuilt when the player's visible room set changes, with transient meshes only for rooms mid-animation). Evidence: plan 07's `drawBudget` unit test measures the real demeter `deck_a` (55 rooms, 59 doors) and cronus' largest deck under the 150 draw-call budget, with a floor so it cannot pass vacuously; plan 10 re-measures with overlays composed. Rebuild cost is bounded by the node geometry cache (plan 07) and the rebuild count is asserted in plan 09's controller test.
   - Fallback trigger to **M2** (one merged wall mesh with a per-vertex room index and a `DataTexture` for progress and dim, no rebuild on reveal): taken only if plan 13's device check shows a reveal or hide hitch or a frame-time drop on the GM touch device that the DPR-then-bloom degrade ladder does not absorb. M2 would be a new follow-up plan, not a change to the plans as written.
7. **Who owns the `Canvas` in Phase 41. (RESOLVED)**
   - Resolution: `HologramCanvas` keeps the Canvas. The scene (`EncounterScene`, plan 09) and its overlay children are plain R3F children with no Canvas ownership, mounted as one separate memoised subtree (`EncounterCanvasContent`, plan 12) that takes only stable props. Phase 41 can wrap that subtree in `View` or another Canvas owner without changing it.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Vitest, Vite build | ✓ | v24.19.0 | — |
| pnpm | `pnpm vitest run`, `pnpm run typecheck`, `pnpm run build` | ✓ | 10.32.0 | — |
| Python 3 | Django tests (`python manage.py test core`) | ✓ | 3.14.4 | — |
| iOS or Android touch device (GM tablet or phone) | VIEW-08 frame rate and touch check | ✗ in this session | — | Desktop Chrome device emulation only for logic; real device test required before UAT sign-off |
| Blender | Not used this phase | — | — | — |

**Missing dependencies with no fallback:** a touch device for the GM tablet check. Plans must include a device-test step that the user runs.

**Missing dependencies with fallback:** none.

## Validation Architecture

> `workflow.nyquist_validation` is `true` in `.planning/config.json`, so this section is included.

### Test Framework

| Property | Value |
|----------|-------|
| Framework (frontend) | Vitest 2.1.9 with jsdom 25 (`vitest.config.ts`: environment `jsdom`, include `src/**/__tests__/**/*.test.{ts,tsx}`) |
| Framework (backend) | Django `TestCase` via `python manage.py test core` (CI, `.github/workflows/docker-publish.yml:56`) |
| Config file | `vitest.config.ts`; Django settings in `config/settings.py` |
| Quick run (frontend) | `pnpm vitest run src/components/domain/ship3d` |
| Full suite (frontend) | `pnpm vitest run` (CI, `.github/workflows/docker-publish.yml:36`) |
| Quick run (backend) | `python manage.py test core.tests.test_payload_builder core.tests.test_encounter_view_state` |
| Full suite (backend) | `python manage.py test core` |
| Typecheck and build | `pnpm run typecheck`, `pnpm run build` (CLAUDE.md quick reference) |

**Baseline (this session):** `pnpm vitest run` gave 67 test files and 1623 tests, all passing. The Django suite and typecheck were not run this session.

### Phase Requirements → Test Map

| Req ID | Behaviour | Test Type | Automated Command | File Exists? |
|--------|-----------|-----------|-------------------|--------------|
| VIEW-01 | `top-down`→ortho, `iso`→perspective; mode change is an instant cut | unit (pure) | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/cameraModes.test.ts` | ❌ Wave 0 (`viewOrientation.test.ts` ✅ covers the wire mapping) |
| VIEW-01/02 | GM change resets camera to rest pose | unit (pure) | `pnpm vitest run .../camera/__tests__/rest.test.ts` | ❌ Wave 0 |
| VIEW-02 | ±90 wrap and composed total yaw | unit | `pnpm vitest run src/components/domain/encounter/geometry/__tests__/viewOrientation.test.ts src/components/domain/ship3d/scene/__tests__/rotationGolden.test.ts` | ✅ (extend golden to offset 90/270) |
| VIEW-02 | Tween from 270 to 0 goes +90 | unit | `pnpm vitest run .../camera/__tests__/rotationTween.test.ts` | ❌ Wave 0 |
| VIEW-03 | Player node set excludes hidden rooms and doors; GM keeps them | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts src/components/domain/ship3d/scene/__tests__/tracer.test.ts` | ✅ (extend) |
| VIEW-03 | `geometryKey` ignores visibility and rotation offset | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/geometryKey.test.ts` | ✅ (extend) |
| VIEW-03 | Reveal timing = scheduleReveal defaults; reduced motion instant | unit | `pnpm vitest run src/components/domain/encounter/animation/__tests__/scheduleReveal.test.ts` | ✅ (timing); ❌ Wave 0 (3D tween) |
| VIEW-03 | Wall generator produces side-only quads from outlines | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/walls.test.ts` | ❌ Wave 0 |
| VIEW-03 | Hidden node retained until hide finishes, then dropped | unit (pure reducer) | `pnpm vitest run .../camera/__tests__/retainedNodes.test.ts` | ❌ Wave 0 |
| VIEW-04 | Five statuses; icon table keyed on `DOOR_STATUSES`; parity with Python | unit | `pnpm vitest run src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts` + new `doorIcons.test.ts` | ✅ parity; ❌ Wave 0 (icons) |
| VIEW-04 | GM status change persists, unknown status refused | Django | `python manage.py test core.tests.test_gm_api core.tests.test_encounter_state` | ✅ |
| VIEW-04 | Two displays see a door change live | manual UAT | two browser windows, `JANUS_DEV_3D=True` | manual |
| VIEW-05 | POI shown only in revealed rooms | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/poiVisibility.test.ts` | ❌ Wave 0 |
| VIEW-05 | POI card clamp and flip with 16 px margin | unit (pure) | `pnpm vitest run .../camera/__tests__/poiCardPlacement.test.ts` | ❌ Wave 0 |
| VIEW-05 | Vent gating per Decision A | unit | `pnpm vitest run .../scene/__tests__/ventVisibility.test.ts` | ❌ Wave 0 |
| VIEW-05 | Hidden-room POI text withheld from player payload (Decision D) | Django | `python manage.py test core.tests.test_payload_builder` | ✅ (extend) |
| VIEW-08 | Tap threshold 10 px / 300 ms; drag never opens | unit | `pnpm vitest run .../camera/__tests__/gestures.test.ts` | ❌ Wave 0 |
| VIEW-08 | Per-mode touch and mouse actions | unit | `pnpm vitest run .../camera/__tests__/cameraModes.test.ts` | ❌ Wave 0 |
| VIEW-08 | Draw-call estimate ≤ 150 for demeter `deck_a` (merged counts) | unit (count proxy) | `pnpm vitest run .../camera/__tests__/drawBudget.test.ts` | ❌ Wave 0 (style of `nodeCount.test.ts` ✅) |
| VIEW-08 | DPR cap 1.5 on coarse pointers; glb path unchanged | unit | `pnpm vitest run .../hologram/__tests__/HologramCanvas.boundary.test.tsx` + new dpr test | ✅ (extend) |
| VIEW-08 | Degradation ladder order and no step back up | unit (pure) | `pnpm vitest run .../camera/__tests__/degradeLadder.test.ts` | ❌ Wave 0 |
| VIEW-08 | `touch-action: none` only on canvas | unit (jsdom computed style) | `pnpm vitest run .../hologram/__tests__/touchAction.test.tsx` | ❌ Wave 0 |
| VIEW-08 | Frame time on mid-range phone, iOS WebGL | manual device | GM tablet, Safari, `pnpm run build` + hard refresh | manual |
| DET-04 | Interior detail gated by room; exterior always; unknown room dropped for players | unit | `pnpm vitest run src/components/domain/encounter/details/__tests__/detailNormalizer.test.ts` + new 3D `details.test.ts` | ✅ (normaliser); ❌ Wave 0 (3D) |

### Sampling Rate
- **Per task commit:** `pnpm vitest run <changed test files>` (the quick command above).
- **Per wave merge:** `pnpm vitest run` (full frontend suite, baseline 1623 passing).
- **Per backend change:** `python manage.py test core`.
- **Phase gate:** full frontend suite, `pnpm run typecheck`, `pnpm run build`, Django suite, then the manual device and two-display UAT before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `src/components/domain/ship3d/camera/__tests__/cameraModes.test.ts` covers VIEW-01, VIEW-08 (per-mode actions)
- [ ] `.../camera/__tests__/rotationTween.test.ts` covers VIEW-02 (unwrap, reduced motion)
- [ ] `.../camera/__tests__/rest.test.ts` covers VIEW-01/02 (GM change resets pose)
- [ ] `.../camera/__tests__/retainedNodes.test.ts` covers VIEW-03 (hide retention)
- [ ] `.../camera/__tests__/gestures.test.ts` covers VIEW-08 (tap threshold)
- [ ] `.../camera/__tests__/poiCardPlacement.test.ts` covers VIEW-05
- [ ] `.../camera/__tests__/drawBudget.test.ts` covers VIEW-08 (draw count)
- [ ] `.../camera/__tests__/degradeLadder.test.ts` covers VIEW-08
- [ ] `src/components/domain/ship3d/scene/__tests__/walls.test.ts` covers VIEW-03
- [ ] `.../scene/__tests__/poiVisibility.test.ts` and `ventVisibility.test.ts` cover VIEW-05
- [ ] `src/components/domain/encounter/doors/__tests__/doorIcons.test.ts` covers VIEW-04
- [ ] `src/components/domain/ship3d/scene/__tests__/details.test.ts` covers DET-04
- [ ] `src/components/domain/hologram/__tests__/touchAction.test.tsx` covers VIEW-08
- [ ] Rotation golden extended to composed offsets in `rotationGolden.test.ts` (existing file)
- [ ] Payload test extended in `core/tests/test_payload_builder.py` for Decision D
- [ ] Framework install: none needed

### Manual device and UAT checklist (not automated)

- GM tablet or phone (the device the GM uses for the tactical map), Safari on iOS and Chrome on Android if available: camera mode switch, 90° steps, one-finger orbit or pan, two-finger pan, pinch, twist, tap on door and POI, card scroll, labels readable.
- Frame rate: average frame time over a 30-second orbit on the largest deck (`deck_a` demeter); the degradation ladder should step only when expected.
- Two displays: a GM change of mode, step and door status reaches a player display; a player's local orbit resets.
- **Do not** add phone-fit checks for `/terminal/` (project decision 2026-12-06, CLAUDE.md). Phone checks are for the GM device only.
- Local testing per project memory: run `pnpm run build`, then hard refresh (Ctrl+Shift+R) after frontend changes, because `runserver` serves the unhashed build.

## Security Domain

> `security_enforcement` is enabled (absent or true in `.planning/config.json`).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no change | existing session auth |
| V3 Session Management | no change | — |
| V4 Access Control | yes | GM-only writes: `@login_required` on `api_encounter_set_door_status` (`core/views/encounter.py:158-160`, Read) and on `api_encounter_all_decks` (`core/views/encounter.py:491-492`, Read). Player display is read-only (CLAUDE.md) |
| V5 Input Validation | yes | Door status validated server-side (`core/encounter_state.py` `set_door_status`, raises for unknown; `VALID_DOOR_STATUSES`). Client icon table keyed on `DOOR_STATUSES` (`src/types/encounterMap.ts:68`). POI text rendered as React text children only |
| V6 Cryptography | no | — |
| V7 Error handling and logging | yes | Existing `console.warn`/`console.error` patterns in `scene/sceneLog.ts`; log once per source |
| V8 Data Protection | yes | Hidden geometry on the wire (AR-35-01, accepted); hidden-room POI text (Decision D) |
| V12 Files | no new uploads | — |

### Known Threat Patterns for this phase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Hidden-room POI name or description reaches a player | Information Disclosure | Decision D: withhold in the `current_deck` path (`withhold_hidden_shaft_pois` pattern) |
| Hidden geometry on player wire | Information Disclosure | Accepted: AR-35-01 extends to 3D (roadmap decision 2026-12-02) |
| `api_encounter_map_data` is still unauthenticated | Information Disclosure | Accepted: AR-35-01 (unchanged); not widened by this phase |
| Door status changed by a player | Tampering | `@login_required` plus GM-only UI; the 3D player path has no write call |
| POI text rendered as HTML | Tampering (XSS) | React text children only; test with markup-like text (pattern from T-38-16) |
| Icon SVG injection | Tampering | Icons are build-time repo assets (`import.meta.glob ?raw`); rasterise through `Image` and canvas, do not inject markup |
| Frame-loop or tween DoS | Denial of Service | Degradation ladder; `frameloop="demand"`; no per-frame allocation |

**Register note:** `38-SECURITY.md` says `api_encounter_all_decks` is unauthenticated (AR-35-01). The code now has `@login_required` (narrowed by quick task 261206-hrm, per STATE.md). That register line is stale. Refresh it when Phase 39 is verified. The live `api_encounter_map_data` is still open under AR-35-01.

## Project Constraints (from CLAUDE.md)

Directives the plan must follow. Research does not recommend anything that contradicts them.

- **Schema Sync:** update the matching schema in the same commit when a YAML, model or wire shape changes. Phase 39 affects `docs/schemas/schema-encounters.md` (vents `room` if Decision A is Option A; any `encounter_*` wire change; `default_view` note for Decision B). If `model.yaml` or ship settings change, update `docs/schemas/schema-ships.md`. Do not edit `janus-skills/resources/schema-*.md`.
- **Panels:** use `DashboardPanel` or `CompactPanel` from `@/components/ui/`, except the POI card and the door menu, which use bespoke chrome as a user-approved exception (Decision G, resolved 2026-12-07).
- **Font:** Cascadia Code (Decision E).
- **Colours:** Teal `#4a6b6b` for structure, Amber `#8b7355` for actions and highlights (Decision F for LOCKED).
- **Chamfer 12 px** for angular corners (UI spec card and menu).
- **Import alias** `@/` → `src/`.
- **Mobile:** `/terminal/` is never phone-tested. Drop phone-fit checks for it. GM device checks stay.
- **Players are read-only.** No door or vent write from the player display.
- **Commands:** `pnpm run typecheck`, `pnpm run build`, `pnpm run dev`; Ruff for Python; `python manage.py test core` for the backend.
- **Data:** the live campaign data is on `icarium` at `/opt/stacks/janus/data`. Do not edit live data; test fixtures live in `data/` in the repo.
- **Reusable functions:** avoid duplication (persona). Reuse `isRevealed`, `scheduleReveal`, `DOOR_STATUSES` and `ENCOUNTER_ICONS`.
- **Visual language:** muted multi-colour CRT, terse computer text (copy in UI spec).

## Sources

### Primary (HIGH confidence for code and installed library behaviour)

Repository files, read this session with line references:
- `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-CONTEXT.md`, `39-UI-SPEC.md`, `39-DISCUSSION-LOG.md`
- `.planning/phases/38-scene-contract-and-3d-generation/38-CONTEXT.md`, `38-UAT.md`, `38-REVIEW-DISPOSITION.md`, `38-SECURITY.md` (register lines cited, stale line noted)
- `.planning/ROADMAP.md` (Phase 39 section, lines 194-207), `.planning/REQUIREMENTS.md` (VIEW-01..05, VIEW-08, DET-04)
- `.planning/STATE.md` (v4.0 open questions, quick task log)
- `src/components/domain/ship3d/scene/contract.ts:18-27, 55-61`
- `src/components/domain/ship3d/scene/buildSceneModel.ts:111, 141-171, 201-306` (partial reads; key construction and player filter at 235-236, 257-259)
- `src/components/domain/ship3d/scene/generate/buildParts.ts:117-190`
- `src/components/domain/ship3d/scene/generate/rooms.ts`, `doors.ts`, `floors.ts`
- `src/components/domain/ship3d/scene/generate/shapes.ts:146-169`
- `src/components/domain/ship3d/scene/sceneInput.ts:123-223`
- `src/components/domain/ship3d/Ship3DView.tsx`, `GeneratedShip.tsx`
- `src/components/domain/ship3d/surfaceChoice.ts` (shell read)
- `src/components/domain/hologram/HologramCanvas.tsx:70-103`, `ShipHologramView.tsx`, `ShipHologramView.css:8-15`, `holoMaterial.ts`, `hologramStyle.ts:12-116`
- `src/components/domain/encounter/animation/scheduleReveal.ts:40-147`, `useRoomRevealAnimations.ts`
- `src/components/domain/encounter/geometry/viewOrientation.ts:21-102`
- `src/components/domain/encounter/geometry/gridProjection.ts:97-112`
- `src/components/domain/encounter/doors/doorVisibility.ts:1-37`
- `src/components/domain/encounter/renderer/DoorsLayer.tsx:1-92`, `PoiInfoPopup.tsx:1-54`, `mapColors.ts:1-46`
- `src/components/domain/encounter/EncounterView.tsx:195-285`
- `src/components/gm/views/EncounterView.tsx:236-244, 470-560` (partial)
- `src/types/encounterMap.ts:66-69, 117-129, 425-436, 430-435`
- `src/services/encounterApi.ts` (grep: `rotateView` 270, `setProjection` 282, `setVentsVisible` 258)
- `core/payload_builder.py:120-140, 224-236`
- `core/encounter_state.py` (rotate_view, set_door_status, set_projection)
- `core/views/navigation.py:84-92`
- `core/views/encounter.py:156-162, 488-496`
- `core/door_contract.py:26-28`
- `core/encounter_utils.py:29-92` (partial)
- `config/settings.py:36-39`
- `data/ships/demeter/deckplan.yaml`, `patrol_gunboat/deckplan.yaml`, `cronus/deckplan.yaml` (counts via `yaml.safe_load`, this session)
- `.github/workflows/docker-publish.yml:36, 56` (CI test commands)
- `vitest.config.ts`, `package.json` (scripts and versions)
- `CLAUDE.md` (project instructions, read at session start)

Installed library sources (`node_modules`, versions from `package.json`):
- `camera-controls@3.1.2` `dist/camera-controls.module.js`: lines 21-30 (ACTION enum), 168-172 (ortho unsupported), 417, 422, 427, 432 (zoom and damping defaults), 655-676 (mouseButtons and touches by camera type), 1170-1185 (camera setter), 1947-1952 (`getDistanceToFitBox` unsupported in ortho). The package ships only `dist/` (no `src/`).
- `@react-three/drei@10.7.7` `core/CameraControls.js`: 29-55 (`Impl.install`), 56-66 (`controls = useMemo(() => new Impl(explCamera), [Impl, explCamera])`), 70-96 (events invalidate), 148 (`restProps` forwarded).
- `@react-three/drei@10.7.7` `core/Bounds.js`: 206-212 (layout effect), 213-237 (`useFrame` writes camera).
- `@react-three/drei@10.7.7` `web/Html.js`: 99-100 (`zIndexRange`, `calculatePosition`), 148, 219-224 (per-frame projection with `eps`), 274-275 (scale).

### Secondary (MEDIUM or LOW)

- [CITED: https://discourse.threejs.org/t/react-three-fiber-toggling-between-cameras-unexpected-behaviour/37199] fetched via WebFetch. Reports OrbitControls misbehaving after toggling a `makeDefault` `PerspectiveCamera` in R3F; cause described as drei bug; fix committed in drei (commit `0f44e35`); suggests CameraControls for transitions. Confidence per seam classification for a verified WebFetch: **LOW** (`gsd_run query classify-confidence --provider webfetch --verified` → LOW). Treat as a warning, verify in the spike.
- [WebSearch result, not fetched] `https://npmjs.com/package/camera-controls`, `https://github.com/yomotsu/camera-controls` (search links only; no content read). Used only for package identity; the installed dist is the authority.
- [WebSearch result, snippet only] drei docs on `makeDefault` and the camera-controls docs note on touch defaults by camera type (consistent with the installed source). Confidence **MEDIUM** (`classify-confidence --provider websearch --verified` → MEDIUM), but the installed source takes precedence.

### Tertiary (LOW, training knowledge or derived)

- iOS WebGL behaviour, degradation thresholds, and draw-call estimates in Pattern 4 are derived or training knowledge and are tagged ASSUMED in the Assumptions Log.

### Seam operations (this session)
- `gsd_run query research-plan` returned Context7 as the provider for every question. Context7 was not available in this session, so each question was answered from installed source and WebSearch/WebFetch, as the seam's fallback allows.
- `gsd_run query classify-confidence`: websearch unverified LOW; websearch verified MEDIUM; webfetch verified LOW.
- `gsd_run query research-store put` cached the camera-swap digest (key `91e8ec84…5ddc`, provider `webfetch`, confidence LOW).
- `gsd_run query package-legitimacy check` returned OK for `@react-three/drei` and `camera-controls`.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (installed versions read from `node_modules`; no new packages).
- Architecture and camera approach: MEDIUM (library behaviour verified in installed source; ortho↔perspective swap not yet run; drei fix status for 10.7.7 unverified).
- Pitfalls: HIGH for the code-level pitfalls (1, 2, 3, 4, 6, 7, 11, 12, 13, 14, 18, 20); MEDIUM for device-dependent ones (8, 10, 16, 22).
- Phone budget: LOW (derived counts; no `renderer.info` measurement this session).

**Research date:** 2026-12-06
**Valid until:** 14 days for the camera and drei details (fast-moving WebGL libraries); 30 days for the repo facts, unless Phase 38 or 39 code changes in the meantime.

**Baseline before the phase:** `pnpm vitest run` 67 files, 1623 tests, all passing (run this session). Django suite and typecheck not run.

**Not done:** no commit made (per the project's commit rule, the user asks for commits). `.planning/phases/39-.../39-RESEARCH.md` is uncommitted.
