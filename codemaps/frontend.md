# Frontend Architecture

**Last Updated**: 2026-12-03

React 19 + TypeScript + Vite, Ant Design 6, React Three Fiber 9, GSAP, Zustand.
Three Vite entry points: `SharedConsole` (player display), `GMConsole` (GM
control center), `PlayerConsole` (legacy minimal message view).

## Source Tree

```
src/
├── entries/
│   ├── SharedConsole.tsx       # 1100-line player-side container: SSE routing,
│   │                           #   view transitions. Map/scene state (selection,
│   │                           #   view mode, transitions) now lives in
│   │                           #   sceneStore, not local useState (2026-07).
│   ├── GMConsole.tsx           # GM shell: ViewRail + active GM view + SSE
│   └── PlayerConsole.tsx       # Legacy player message list
│
├── components/
│   ├── ui/                     # Reusable: Panel, DashboardPanel, CompactPanel,
│   │                           #   SSEConnectionToast, ViewStatusOverlay
│   ├── layout/TerminalHeader.tsx
│   │
│   ├── gm/                     # ===== GM CONSOLE =====
│   │   ├── layout/             # ViewRail (52px left rail), ToolRail (48px right),
│   │   │                       #   SlideOutPanel (300px, toggled by tool click)
│   │   ├── views/              # One per GM view — classes MUST be prefixed
│   │   │   │                   #   gm-* (gm-encounter-view etc.) to avoid collision
│   │   │   │                   #   with player views' position:fixed classes
│   │   │   ├── BridgeView.tsx      # ⚠ 1000+ lines; locations tree + bridge control
│   │   │   ├── EncounterView.tsx   # Map + ToolRail + panels
│   │   │   ├── useLocationMapBundle.ts  # Loads deck map + manifest + room
│   │   │   │                       #   visibility as one unit bound to a location
│   │   │   │                       #   slug, with a stale-response guard
│   │   │   ├── FileEditorView.tsx  # ★ Monaco editor (@monaco-editor/react) for
│   │   │   │                       #   data/ YAML+MD, split view w/ live preview
│   │   │   ├── StandbyView.tsx
│   │   │   └── deckplan/           # ===== v3.0 DECKPLAN EDITOR =====
│   │   │       ├── DeckplanPreviewPane.tsx  # Live preview of Monaco buffer
│   │   │       │                            #   (200ms debounce, keeps last-good
│   │   │       │                            #   parse so YAML errors never blank it)
│   │   │       ├── DeckSelector.tsx
│   │   │       ├── useDeckplanModel.ts      # Pure: YAML→GridEncounterMapData adapter
│   │   │       │                            #   + buildIdRangeMap (id→Monaco line/col
│   │   │       │                            #   for click-to-jump)
│   │   │       ├── deckplanYamlEdits.ts     # Pure surgical TextEdit builders (POI
│   │   │       │                            #   move/add, door position) — never
│   │   │       │                            #   re-stringifies the whole doc;
│   │   │       │                            #   Monaco-agnostic, unit-tested
│   │   │       ├── editorSceneInput.ts      # Pure: deck -> `scene3d` input for the
│   │   │       │                            #   3D preview (client-side grid centre)
│   │   │       ├── editorOverlayInput.ts    # Pure: `scene3d.overlay` (POI decals,
│   │   │       │                            #   details, vents of the active deck)
│   │   │       └── deckplanEditorActions.ts # Pure edit plans for drag / add / door
│   │   │                                    #   drops (live buffer read at drop time)
│   │   ├── panels/             # SlideOutPanel contents: LocationTree, Documents,
│   │   │                       #   NpcPortraits, Terminals, TokenPalette
│   │   ├── MapPreview.tsx      # GM map preview — REUSES EncounterMapRenderer
│   │   │                       #   (fill prop = absolute inset:0 for full-bleed)
│   │   ├── EncounterPanel.tsx, JanusPanel.tsx, TokenPalette.tsx,
│   │   ├── DataFileTree.tsx, LocationTree.tsx, DoorStatusPopup.tsx,
│   │   └── TokenImageGallery.tsx
│   │
│   └── domain/                 # ===== PLAYER-FACING =====
│       ├── dashboard/          # BridgeView (player, position:fixed), TabBar,
│       │   │                   #   StandbyView, StarMapPanel, InfoPanel
│       │   └── sections/       # StatusSection (⚠ 1087 tsx + 1729 css),
│       │                       #   PersonnelSection, LogsSection, JanusSection
│       ├── encounter/          # Encounter map rendering (player + GM shared)
│       │   ├── EncounterMapRenderer.tsx  # 780-line orchestrator: pan/zoom, popovers,
│       │   │                             #   projection/view, top-level SVG structure.
│       │   │                             #   Delegates rendering to ./renderer/ layers.
│       │   ├── renderer/       # ★ Layer components extracted from the renderer
│       │   │   │               #   (Tier 2 decomposition) — each takes explicit props,
│       │   │   │               #   no shared closures with the parent.
│       │   │   ├── mapColors.ts        # COLORS, CONNECTION_STYLES, WALL_THICKNESS
│       │   │   ├── RoomsLayer.tsx      # rect/circle/polygon room rendering + hit targets
│       │   │   ├── DoorsLayer.tsx      # door visibility gating + DoorSymbol composition
│       │   │   ├── DoorSymbol.tsx      # pure door SVG (frame/halves/damage/lock/seal)
│       │   │   ├── PoiLayer.tsx        # POI rendering + owns its own drag state machine
│       │   │   │                       #   (self-contained, like TokenLayer)
│       │   │   ├── PoiInfoPopup.tsx    # hover/click POI info card
│       │   │   └── VentTogglePopup.tsx # GM vent reveal/hide popup (owns click-outside-close)
│       │   ├── EncounterMapDisplay.tsx   # Player wrapper (routes grid vs legacy)
│       │   ├── EncounterView.tsx         # Player container (.encounter-view is
│       │   │                             #   position:fixed — do NOT reuse class in GM)
│       │   ├── TokenLayer.tsx, Token.tsx, TokenPopup.tsx, TokenStatusOverlay.tsx
│       │   ├── NPCPortraitOverlay.tsx, RoomContextMenu.tsx, LegendPanel.tsx
│       │   ├── geometry/       # ★ Pure math, unit-tested: roomGeometry,
│       │   │                   #   gridProjection, mapView
│       │   ├── doors/          # ★ doorNormalizer (authored YAML → canonical Door),
│       │   │                   #   doorVisibility — unit-tested
│       │   ├── animation/      # scheduleReveal, useRoomRevealAnimations
│       │   └── EncounterIcons.ts  # import.meta.glob SVG icon registry
│       ├── hologram/           # ★ Shared 3D ship canvas (phase 38): HologramCanvas
│       │                       #   (one Canvas + bloom + error boundary + GM hint, used by
│       │                       #   both the glb and the generated ship), ShipHologramView
│       │                       #   (glb loader), hologramStyle (styleFor/isRevealed/nodeDim)
│       ├── ship3d/             # ★ Generated 3D ship (phase 38) — see "3D Ship Surface"
│       │   ├── Ship3DView.tsx, GeneratedShip.tsx, surfaceChoice.ts
│       │   ├── EncounterHologram.tsx, EncounterScene.tsx, EncounterOverlays.tsx
│       │   │                   # phase 39 encounter hub; phase 40 adds the token,
│       │   │                   #   shaft and crossfade layers (see "3D Encounter")
│       │   ├── tokens/         # ★ phase 40: tokenVisibility/Drop/Drag/Placement/Card/
│       │   │                   #   Glyphs/Fade/Images (pure), tokenContent +
│       │   │                   #   tokenGlyphContent (three builders), TokenSceneLayer,
│       │   │                   #   TokenDragLayer, TokenPlacementLayer, TokenInitialLayer
│       │   ├── camera/         # CameraRig, dragLock.ts (phase 40), poseStore.ts +
│       │   │                   #   usePoseRestore.ts (phase 40), rotationTween, gestures
│       │   ├── ui/             # picker, cards (PoiCard, DoorMenu, RoomCard, TokenCard),
│       │   │                   #   overlay UI, selectionStore
│       │   └── scene/          # contract, sceneInput, buildSceneModel, sceneFault,
│       │                       #   deckRotation, geometryKey, generate/*;
│       │                       #   phase 40: shaftStubs, shaftStubContent, shaftInput,
│       │                       #   shaftAnchors, ShaftStubLayer, deckCrossfade,
│       │                       #   fadeMaterials, useDeckFade, DeckFadeDriver
│       ├── maps/               # 3D: GalaxyMap/SystemMap/OrbitMap Canvas wrappers
│       │   └── r3f/            # ★ Model subtree: galaxy/ system/ orbit/ scenes,
│       │                       #   shared/ (PostProcessing, TypewriterController,
│       │                       #   textureUtils, MapLabel, ViewOffset),
│       │                       #   hooks/ (use*Camera, useProceduralTexture,
│       │                       #   useStarSelection). See shared/POST_PROCESSING.md
│       ├── janus/              # JanusDialog (overlay), JanusTerminal (full view)
│       ├── terminal/CommTerminalDialog.tsx
│       ├── messages/           # MessageList, MessageItem
│       └── DocumentDialog.tsx
│
├── hooks/
│   ├── useSSE.ts               # ★ EventSource wrapper: named events 'activeview',
│   │                           #   'shipstatus', 'data-changed'; manual reconnect
│   │                           #   w/ failure-threshold toast; onConnect re-sync
│   ├── usePanZoom.ts           # Encounter map pan/zoom
│   ├── useTokenPlacement.ts, useViewTransition.ts, useExclusivePopover.ts
│   └── useMessages.ts, useTreeState.ts, useDebounce.ts
│
├── services/                   # Typed axios wrappers over /api
│   ├── api.ts                  # Axios instance + CSRF interceptor
│   └── gmConsoleApi, encounterApi, janusApi, messageApi, terminalApi
│
├── stores/sceneStore.ts        # Zustand: 3D scene state (view mode, selections,
│                               #   map data, camera, transitions, typewriter) +
│                               #   ~15 memoized selector hooks
│
├── types/                      # starMap, systemMap, orbitMap, encounterMap
│   │                           #   (GridEncounterMapData/GridRoom/AuthoredDoor —
│   │                           #   rects is OPTIONAL; doors are top-level, not
│   │                           #   nested in rooms), janus, message, gmConsole,
│   └──                         #   shipStatus, session
│
└── utils/                      # polygon2d (unit-tested), svgCoordinates,
                                #   typewriterUtils, transitionCoordinator
```

## Real-time Data Flow

SSE, not polling. `useSSE` (both consoles) connects to
`/api/active-view/stream/` and receives:
- `activeview` — full enriched state after every `sync_state()` on the backend
- `shipstatus` — ship.yaml changes
- `data-changed` — a data file was edited (path + action); consoles refetch

SharedConsole keeps a slow polling fallback for when SSE drops;
`SSEConnectionToast` surfaces persistent connection loss.

## GM Console Shell

`GMConsole.tsx` renders `ViewRail` (view switcher, green dot = what players
currently see) + the active GM view. Views manage their own right-side
`ToolRail` + `SlideOutPanel` stack (`__right` container pattern: absolute,
ToolRail first then panel). Player-view pushes go through `gmConsoleApi`.

## Encounter Map Rendering

One renderer serves both audiences:
- Player: `EncounterView` → `EncounterMapDisplay` → `EncounterMapRenderer`
- GM: `EncounterPanel`/`DeckplanPreviewPane` → `MapPreview` → `EncounterMapRenderer`

`isGM` prop gates GM affordances (hidden-room dimming, context menus, token
moves, vent reveal). Room shapes: `rects` (multi-rect w/ optional chamfer),
`circle`, or `polygon` (+ `holes`). Doors: top-level `doors:` array normalized
by `doorNormalizer` into canonical `Door` (explicit x/y/angle format preferred).
Layout styles on the renderer must be INLINE (Ant Design overrides classes).

The GM tactical map (`gm/views/EncounterView`) renders only from the unit bound
by `useLocationMapBundle`. On a location change the previous map stays on screen
in its own broadcast view until the new map and manifest have both loaded, then
swaps in one commit (the renderer's location-change cut and pan/zoom reset fire
on that commit). The player terminal needs no such binding: its map, slug and
view arrive in a single payload. While the previous map is frozen the GM view is
read-only (mutating map callbacks withheld, REVEAL ALL / HIDE ALL / deck picker
disabled, token palette not rendered) because the GM mutation endpoints act on
the server's active location and take no slug; controls return when the new
bundle is current.

## 3D Ship Surface (phase 38, dev-gated)

One surface draws a ship in 3D for both displays; the 2D renderer stays the live
default until Phase 47. Entry point: `ship3d/Ship3DView.tsx`.

- **Dev switch**: server env `JANUS_DEV_3D=True` -> `ActiveView.dev_3d` (exact
  boolean). `ship3d/surfaceChoice.ts` `show3D({dev3d, modelUrl, deckCount, hasCentre, drawable})` is THE
  rule both displays call: false for anything but `dev3d === true` (a `.glb` map
  included), else true for a glb url or a deck with a room, a usable centre
  (`hasCentreOf`) and something to draw (`drawableOf`, which builds the same model
  `Ship3DView` builds, quietly, so a fault or warning is logged once, by `Ship3DView`). A deck map without a usable centre, or a player map whose
  model would hold nothing (no revealed room, no hull, no fault), stays 2D; a glb map
  needs neither (Gap 1, D-08, D-09, D-15, D-16, D-17). There is no GM toggle
  (removed in plan 12); live captions carry no "3D" wording.
- **Scene contract** (`ship3d/scene/`): `contract.ts` (`JANUS_TYPES`,
  `gridToWorld`, `deckFloorY`, `shipRootRotationY`), `sceneInput.ts` (`SceneInput`
  and the two adapters: `playerSceneInput(locationData)` from the payload alone,
  `gmSceneInput(allDecksListing)` over every deck with doors and unfiltered
  accents), `buildSceneModel(input, viewer, { quiet? })` -> `SceneModel` (nodes: rooms, door
  bars, deck plates, stepped hull shells; a player model never holds a hidden room,
  the GM keeps it flagged), `geometryKey.ts` (content key so geometry rebuilds only
  on real change).
- **Fault gate**: `scene/sceneFault.ts` (`sceneFault`, `sceneFaultDetails`) runs
  first on every path, glb included, and shows `DeckplanFaultScreen` (DECKPLAN DATA
  CORRUPT). It combines the loader-stamped flags with the same rotation and door
  checks as 2D. Shared helpers, one wording for 2D and 3D: `scene/deckRotation.ts`
  (TS mirror of `core/deck_rotation.py`, pinned by a shared golden file) and
  `encounter/deckplanFault.ts` (`deckplanFaultDetails`).
- **Generators** (`scene/generate/`): `shapes` (room outlines), `rooms`, `floors`
  (deck plates), `hull` (stepped shells), `doors` (door bars), `buildParts`
  (geometry assembly, styles, disposal). `windingNormalise.ts` fixes outline winding.
  `GeneratedShip.tsx` draws a `SceneModel` in the shared canvas (additive fresnel
  surface + outline, one root group turned by the shared deck rotation, drei
  `Bounds` framing). A map with `model.glb` keeps `ShipHologramView` (D-08).
- Surfaces: player `encounter/EncounterView.tsx`, GM `gm/views/EncounterView.tsx`
  (`useLocationMapBundle` carries `modelSettings`).
- Local testing: `pnpm run build`, restart with `JANUS_DEV_3D=True`, hard refresh.

## 3D Encounter: tokens, shafts, decks (phase 40)

The encounter hologram (`ship3d/EncounterHologram.tsx`) draws one deck at a time.
No ghost decks (D-10); a shaft is a fading kind-coloured column reaching above or below the deck, a deck switch is a crossfade.

- **Token prop path**: `TokenSurface` (`tokens/tokenSurface.ts`) is `encounter.tokens`
  on `EncounterSurface`, built by the GM `gm/views/EncounterView.tsx` (tokens, onMove,
  onPlace, onRemove, onStatusToggle, `armed`, `onDisarm`) and by the player
  `encounter/EncounterView.tsx` (tokens and onMove only; remove and status only for a
  GM-flagged view) -> `Ship3DView` -> `EncounterHologram`. Only content-keyed
  `tokenContentKey` reaches the canvas, so an identical SSE push never rebuilds it.
- **Pure modules** (`ship3d/tokens/`, no React, no three): `tokenVisibility` (fog and
  GM dim 0.22), `tokenDrop` (ground point -> cell, drop verdict), `tokenDrag` (5 px
  state machine), `tokenPlacement` (armed hint, empty-deck line), `tokenCard` (card
  model, 3 s two-tap remove), `tokenGlyphs` (glyph table, initial letter rule),
  `tokenFade` (400 ms fade tween), `tokenImages` (url rule, texture cache). Colours
  and the status list are the shared `encounter/tokenConstants.ts` (2D uses it too).
- **Builders**: `tokenContent` (instanced discs per type and per image, one rim,
  drag and placement previews) and `tokenGlyphContent` (screen-sized points and a
  dashed ring), both with a per-token alpha and a `uOpacity` uniform for `applyFade`.
- **R3F layers**: `TokenSceneLayer`, `TokenDragLayer`, `TokenPlacementLayer`,
  `TokenInitialLayer` (tokens/), `ShaftStubLayer` and `DeckFadeDriver` (scene/). The
  card is `ui/TokenCard.tsx`, selected through `ui/selectionStore.ts` (kind `token`).
- **Camera**: `camera/dragLock.ts` is a synchronous lock the drag layer takes from the
  capture-phase press; `CameraRig` and the twist hook subscribe. The shared camera
  key is mode plus rotation only (`mode|yawDeg`, D-19), so a deck switch keeps the
  camera. `poseStore.ts` (versioned `sessionStorage` entry per location, strict
  decoder) and `usePoseRestore.ts` restore the display's own pose after a reload when
  slug, projection, rotation and deck match; RESET VIEW and a GM mode or 90 degree
  change clear it (D-13, D-14).
- **Shafts**: `scene/shaftStubs.ts` derives stubs from `validateShafts` (fog-aware,
  never re-derives shafts), `shaftInput.ts` has the player and GM adapters,
  `shaftStubContent.ts` draws them, `shaftAnchors.ts` gives the picker anchors (no text labels).
  A GM tap calls `onDeckJump` (the existing deck switch); a player has no tap.
- **Crossfade**: `scene/deckCrossfade.ts` (pure state machine, at most two decks, 400 ms),
  `fadeMaterials.ts` (`applyFade` multiplies the baked base opacity), `useDeckFade.ts`
  (promotes the previous deck to a passive outgoing scene), `DeckFadeDriver.tsx`.
  DOM labels do not fade with it.
- **Server**: `core/token_guard.py` (`is_gm_request`, `player_move_refusal`,
  `cell_occupied`) and the `gm_only` decorator guard the token endpoints; see
  `docs/schemas/schema-encounters.md`.
- **Draw-call ceilings** (fixed, never grow with the count): tokens 20, glyphs 4, stubs
  2; the phone budget of 150 is held at the worst load by
  `scene/__tests__/drawBudgetPhase40.test.ts` (measured peak 112 with two decks).
- **Memo rule**: selection, drag and placement state live outside the canvas
  children props (selection store, refs, the drag lock, an external anchor store), so
  a tap, a drag or a hover never re-renders the Canvas children and never rebuilds
  the bloom pass.
- Parity record: `.planning/PARITY.md` rows 33 to 42.

## Deckplan Editor (v3.0, phase 29)

`FileEditorView` = Monaco + `DeckplanPreviewPane` split (ratio persisted in
localStorage). Two-way wiring:
- Preview click on room/door/POI → `buildIdRangeMap` lookup →
  `revealRangeInCenter` + decoration in Monaco (click-to-jump)
- POI drag / add on preview → `deckplanYamlEdits` builds a surgical `TextEdit`
  → `editor.executeEdits` (never a whole-document re-stringify)
- Monaco buffer change → debounced parse → preview re-render (last-good parse
  kept on error)

**3D preview (phase 42, EDIT-07/EDIT-08):** the pane mounts `ShipMapSurface` with
`scene3d` (pan-only top-down, GM-only `editor` option, `scene3d.overlay` for POI
decals) and falls back to the 2D `MapPreview` on no WebGL, zero rooms or a lost
context. Ungated by `dev_3d`; one Canvas per open file, kept across keystrokes.
- `ship3d/editor/` — interaction layer (`EditorInteractionLayer`: POI and door
  drag, pick and highlight, floor-tap add), `editorDrag.ts` (pure drop verdicts and
  ghost hold), `editorSignals.ts` (parse signal and highlight store),
  `editorOptions.ts` (the `editor` option)
- `ship3d/ui/editorPick.ts` — pick priority and gesture rules (door, POI, room
  label, floor; 5 px element drag, 10 px / 300 ms floor tap)
- `encounter/doors/doorWall.ts` — door wall math; YAML builder is
  `buildDoorPositionEdit` (writes the fixed `position`, never `along`)
- `encounter/geometry/roomMembership.ts` — the one room-membership rule shared by
  the YAML builders and the 3D drop verdict

## State Management

- **sceneStore (Zustand)**: single source of truth for map/scene state
  (selection, view mode, per-layer transitions, camera, animations,
  typewriter). SharedConsole reads via selector hooks (`useMapViewMode`,
  `useSelectedPlanet`, ...) and writes via store actions instead of local
  `useState` (migrated 2026-07 — see Known Issues item 1). `GalaxyMap`/
  `SystemMap`/`OrbitMap`/`StarMapPanel` still receive these as props from
  SharedConsole (which now sources them from the store) rather than
  subscribing to the store directly — a deliberate scope decision to avoid
  touching the R3F rendering internals of 4+ files in one pass.
- **Backend is the source of truth** for view state: GM actions POST →
  `sync_state()` → SSE → both consoles update.
- sessionStorage: bridge tab; localStorage: tree expansion, editor path/split.

## Testing

vitest (`vitest.config.ts`, jsdom, `src/**/__tests__/**`). Coverage is the
pure-logic islands only: encounter geometry/doors/animation, deckplan model +
YAML edits, polygon2d. No store/service/hook/component tests yet.
Run: `pnpm vitest run` · types: `pnpm run typecheck`.

## Known Issues / Gotchas

1. **Scene state migration (2026-07)**: SharedConsole's map/selection/transition
   useState hooks (selectedSystem, starMapData, mapViewMode, systemMapData,
   selectedPlanet, orbitMapData, selectedOrbitElement, galaxy/system/orbit
   transitions) moved into sceneStore — 28→17 useState hooks in SharedConsole.
   `sceneStore.TransitionState` was redesigned from a single global enum to
   three independent per-layer fields (`galaxyTransition`/`systemTransition`/
   `orbitTransition`), since a galaxy→system dive has galaxy 'transitioning-out'
   while system is simultaneously 'transitioning-in'. Fixed a latent bug as a
   byproduct: `GalaxyScene` read the old single `transitionState` from the
   store to gate `GalaxyControls`, but nothing ever wrote it (SharedConsole's
   transition state was local-only) — the gate was permanently a no-op. It now
   reads the live `galaxyTransition` field. `SystemScene`/`OrbitScene` were
   unaffected — they already received transition state via props, not the
   store. Remaining 17 useState hooks in SharedConsole (dialogs/overlays,
   active tab, encounter tokens, performance mode, corp branding) are
   legitimately component-local, not scene state.
2. **CSS is global** (no CSS Modules). `.panel-content`/`.panel-wrapper`
   appear in many files but are legitimate ancestor-scoped variant overrides
   of the shared `Panel.css` component (specificity resolves correctly
   regardless of load order) — not a live collision, verified 2026-07.
   The real hazard: bare/unscoped class names. Namespace new classes
   (`gm-*` for GM console) and never reuse `.encounter-view`/`.bridge-view`
   (player position:fixed classes) — that collision was real and is fixed.
3. **Giant files**: SharedConsole (1117), StatusSection (1087+1729 css),
   gm BridgeView (1038) — read before editing. EncounterMapRenderer was
   780 lines as of the Tier-2 decomposition (2026-07) — see the `renderer/`
   subdirectory for the extracted room/door/POI layer components.
4. **`GridRoom.rects` is optional** — always guard (`room.rects ?? []`).
5. **Two BridgeView.tsx** exist (gm/views vs domain/dashboard) — unrelated
   components; check the import path.
6. **deckplan YAML edit layer** (deckplanYamlEdits/useDeckplanModel) is now
   typed against the `yaml` package's CST classes (`YAMLMap`/`YAMLSeq`/`Scalar`)
   and domain types (`DeckplanDoc`/`DeckplanDeck`/`DeckplanRoom`/`RawPoiEntry`,
   exported from `useDeckplanModel.ts`) — zero `any` as of Tier 3 (2026-07).
