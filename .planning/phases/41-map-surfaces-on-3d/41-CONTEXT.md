# Phase 41: Map Surfaces on 3D - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning

<domain>
## Phase Boundary

The BRIDGE ship map, the ship STATUS tab and the GM map preview (side panel and thumbnails) all render the Phase 39/40 3D view, and several 3D surfaces on one page never exhaust WebGL contexts (iPad and phone).

Requirements: SURF-01, SURF-02, SURF-03, SURF-04.

Not in this phase: deckplan editor live preview (42, EDIT-07); glb merging (44); deleting 2D (47).

Carried from Phases 39/40 (locked): 3D view behind the `EncounterMapDisplay` facade, active deck only, D-02 local orbit snaps to shared view on a GM change, D-04 gestures, phone budget ~150 draw calls / DPR cap 1.5 / `frameloop="demand"`, fog is client-side, `/terminal/` never phone-tested.

</domain>

<decisions>
## Implementation Decisions

### WebGL context strategy (SURF-04)
- **D-01:** **One Canvas per visible surface; no shared drei `View` Canvas.** A shared wrapper calls `loseContext()` on unmount. Keeps Phase 39/40 CameraRig, Html cards and `frameloop="demand"` intact. — **Reversibility:** costly — every surface mounts through the wrapper, so moving to a shared Canvas later touches all of them.
- **D-02:** **A hidden surface unmounts its Canvas and releases the context.** Never hide a Canvas with `display:none`. Remount rebuilds the scene from props. Only surfaces actually on screen hold a context.
- **D-03:** Acceptance is the roadmap criterion: switching tabs/views repeatedly with encounter, bridge, status and previews in play never leaves a blank or lost canvas on an iPad and a phone. Needs a device test; the plan must include a manual device-test checkpoint.

### STATUS tab (SURF-02)
- **D-04 (amended 2026-12-16, user OI-2):** The 3D map behind the dual terminal panels is a **top-down backdrop with local orbit/zoom/pan gestures** (D-05); the panels keep every pointer event they own and stay readable/usable. Originally passive; see UI-SPEC Gesture contract for STATUS. The camera **follows the ship's current deck** (existing deck nav / `viewOrientation`). Crisis tint is kept.

### BRIDGE tab (SURF-01)
- **D-05:** Players and GM get **local orbit/zoom/pan** with the Phase 39 D-04 gestures, top-down default.
- **D-06 (amended 2026-12-16, plan-phase checker):** GM **set-ship-location** **snaps the camera to the shared view, overwriting any local pose** (same rule as 39 D-02). It does not switch the deck: the server's set-location call only writes `location_slug`, and no backend change is made. The existing BRIDGE selection flow stays.

### GM preview (SURF-03)
- **D-07 (amended again 2026-12-17, user):** The Map Preview side panel is **replaced by a floating, view-only Player View card** on the GM ENCOUNTER view: lower left, left edge aligned with the map caption, no caption or controls of its own (RESET VIEW never shows), inert to touch and mouse. It mounts the player display's own `EncounterView` with the live broadcast values (deck, projection, rotation, revealed rooms, doors, vents, tokens), so it shows what the players see. It uses its own pose key, so it never reads the GM main map's local pose. It is a 16:9 box so it frames like the terminal. The earlier amendment follows.
- **D-07 (amended 2026-12-16, user OI-3):** The **single side-panel preview is a live 3D canvas**. **No thumbnails are built** (the static-snapshot half is dropped), so previews hold at most one context.
- **D-08:** `MapPreview` becomes a thin wrapper over the same facade (per ROADMAP "Reuses").

### Parity
- **D-09:** Extend `.planning/PARITY.md` with a row for every surface migrated here, each with a "glb ship parity" line.

### Claude's Discretion
- Snapshot mechanism for thumbnails (toDataURL, offscreen render) and when to refresh them.
- Wrapper API and where the visibility/unmount logic lives.
- How the STATUS backdrop sizes behind the panels.
- Device-test checklist wording.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/ROADMAP.md` §"Phase 41" (goal, criteria, Reuses, Notes)
- `.planning/REQUIREMENTS.md` — SURF-01..SURF-04
- `.planning/PARITY.md` — extend with surface rows
- `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-CONTEXT.md` — camera, gestures, budget
- `.planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-CONTEXT.md` — deck switch, camera pose, budget
- `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-UI-SPEC.md`, `40-UI-SPEC.md` — UI specs to reuse
- `docs/schemas/schema-encounters.md` — update if any wire field changes

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/domain/encounter/EncounterMapDisplay.tsx`: facade used by BRIDGE (`gm/views/BridgeView.tsx:760`) and STATUS (`domain/dashboard/sections/StatusSection.tsx:451`)
- `src/components/gm/MapPreview.tsx` (925 lines): used by `EncounterPanel`, `gm/views/EncounterView`, deckplan `DeckplanPreviewPane`
- `src/components/domain/ship3d/` (`EncounterScene`, `camera/CameraRig`, tokens, scene): the 3D view

### Established Patterns
- Dev-only 3D switch until Phase 47; 2D stays default in live play
- Camera pose: shared wire view wins over local pose

### Integration Points
- BRIDGE `viewOrientation`/deck props, STATUS deck nav, GM set-ship-location flow

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches.

</specifics>

<deferred>
## Deferred Ideas

### Reviewed Todos (not folded)
- "Teach janus-skills to author deckplan default_view and deck rotation" — belongs to the RETR/janus-skills work, not this phase.

</deferred>

---

*Phase: 41-Map Surfaces on 3D*
*Context gathered: 2026-12-16*

- **D-08 (2026-12-16, plan-phase research Q1):** Players see **every ship room** on STATUS and BRIDGE, as today (server fog removes only POIs, vents and shaft stops). No server-side room visibility filtering is added; the UI-SPEC's "hidden rooms absent" and `NO SCHEMATIC REVEALED` copy do not apply to ship maps. Only the `model_settings` payload key is added (per request, not in the TTL-cached `_load_ship_deck`).
- **D-09b (2026-12-16, user; superseded 2026-12-17):** The GM map preview panel (S3) supported token move, remove and status only. The Player View card is now read-only (no token callbacks at all); armed token placement stays on the tactical map.
- **D-20 (2026-12-17, user):** The Player View card mirrors the players' **zoom, pan and orbit** as well as deck and rotation. These are local to the terminal, so the terminal reports its camera pose (`POST /api/encounter/player-pose/`, public like the player token move) and the server sends `encounter_player_pose` while it matches the live location, deck, projection and rotation (see `docs/schemas/schema-encounters.md`). The orthographic zoom is scaled by card height over terminal canvas height. No pose: shared framing.
- **D-21 (2026-12-17, user):** The GM encounter view's rotate, orbit/top-down and VENTS buttons sit at the **bottom centre** (all surfaces that use `ViewControls`), the "TAP A ROOM TO PLACE" hint sits 64 px above them, and the empty-deck "NO TOKENS ON THIS DECK. ADD ONE FROM THE TOKEN PALETTE" line is removed.
