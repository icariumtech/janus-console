# Roadmap: Mothership GM Terminal

## Milestones

- ✅ **v1.0 MVP** — Phases 1–20 (shipped 2026-05-07)
- ✅ **v2.0 AI Tooling** — Phases 21–28 + 28.1 (shipped 2026-06-12)
- ✅ **v3.0 Better Deckplans** — Phases 29, 31–36 (shipped 2026-12-01)
- 🚧 **v4.0 3D Ships & Encounters** — Phases 37–47 (in progress)

## Phases

**Phase Numbering:** integer phases continue from v3.0 (last phase 36); v4.0 starts at Phase 37. Decimal phases (e.g. 39.1) are reserved for urgent insertions.

<details>
<summary>✅ v1.0 MVP (Phases 1–20) — SHIPPED 2026-05-07</summary>

- [x] **Phase 1: Campaign Logs Tab** (2/2 plans) — completed 2026-02-12
- [x] **Phase 2: Ship Status Dashboard** (3/3 plans) — completed 2026-02-12
- [x] **Phase 3: Encounter Tokens** (4/4 plans) — completed 2026-02-21
- [x] **Phase 4: NPC Portrait System** (4/4 plans) — completed 2026-02-21
- [x] **Phase 5: Real-Time Push Architecture** (4/4 plans) — completed 2026-03-01
- [x] **Phase 6: UI Audio System** — DEFERRED
- [x] **Phase 7: Grid-Based Encounter Map Redesign** (4/4 plans) — completed 2026-03-16
- [x] **Phase 8: Rework GM Console UI** (4/4 plans) — completed 2026-03-16
- [x] **Phase 9: Integration + GM Bridge Polish** (2/2 plans) — completed 2026-03-20
- [x] **Phase 10: Player Ship Map View** (3/3 plans) — completed 2026-03-24
- [x] **Phase 11: Close Functional + Security Gaps** (1/1 plan) — completed 2026-03-24
- [x] **Phase 12: Requirements Tracking + Dead Code Cleanup** (1/1 plan) — completed 2026-04-17
- [x] **Phase 13: Atmospheric UI Animations** (5/5 plans) — completed 2026-03-28
- [x] **Phase 14: Rework Bridge STATUS Tab** (3/3 plans) — completed 2026-04-07
- [x] **Phase 15: Data Directory Audit + Bug Fixes** (1/1 plan) — completed 2026-04-18
- [x] **Phase 16: Ship Data Consolidation** (1/1 plan) — completed 2026-04-18
- [x] **Phase 17: Characters Per-Entity Files** (1/1 plan) — completed 2026-04-18
- [x] **Phase 18: Locations Flat Directory** (2/2 plans) — completed 2026-04-20
- [x] **Phase 19: DATA_DIRECTORY_GUIDE.md Rewrite** (1/1 plan) — completed 2026-05-06
- [x] **Phase 20: Audit Closure — Security + Requirements Tracking** (3/3 plans) — completed 2026-05-07

See `.planning/milestones/v1.0-ROADMAP.md` for full phase details.

</details>

<details>
<summary>✅ v2.0 AI Tooling (Phases 21–28 + 28.1) — SHIPPED 2026-06-12</summary>

- [x] **Phase 21: Encounter Geometry Deepening** (5/5 plans) — completed 2026-05-11
- [x] **Phase 22: Renderer Interaction Seams** (3/3 plans) — completed 2026-05-14
- [x] **Phase 23: Containerization — Docker + MCP server** (7/7 plans) — completed 2026-05-18
- [x] **Phase 24: JANUS Skills — Claude Code skill library** (7/7 plans) — completed 2026-05-22
- [x] **Phase 25: Map Rotation Controls** (5/5 plans) — completed 2026-05-24
- [x] **Phase 26: Map Polish — labels, hit targets, centering** (ad-hoc, commit `33e3e07`) — completed 2026-05-25
- [x] **Phase 27: MCP Image Upload** (3/3 plans) — completed 2026-05-27
- [x] **Phase 28: GM Console Data Directory File Editor** (3/3 plans) — completed 2026-06-01
- [x] **Phase 28.1: Close Gap D-10 + Phase 28 UAT + VERIFICATION ×3 (INSERTED)** (3/3 plans) — completed 2026-06-05

See `.planning/milestones/v2.0-ROADMAP.md` for full phase details.

</details>

<details>
<summary>✅ v3.0 Better Deckplans (Phases 29, 31–36) — SHIPPED 2026-12-01</summary>

- [x] **Phase 29: Interactive Deckplan Map Editor** (4/4 plans) — completed 2026-06-30
- [x] **Phase 30: AI Map Editing — element resolver + targeted edit MCP tools** (3/3 plans) — completed 2026-06-06 (outside v3.0 scope; archived with it)
- [x] **Phase 31: Deckplan Format — Per-Deck Hulls & Detail Linework** (3/3 plans) — completed 2026-08-04
- [x] **Phase 32: SVG Converter — Details, Per-Deck Hulls, Circular Rooms** (3/3 plans) — completed 2026-08-25
- [x] **Phase 33: Isometric View** (3/3 plans) — completed 2026-09-07
- [x] **Phase 34: GM-Controlled Projection and Iso Rotation** (7/7 plans) — completed 2026-11-21
- [x] **Phase 35: Stacked Deck View with Animated Transitions** (13/13 plans) — completed 2026-11-16
- [x] **Phase 36: Ladder and Elevator Shafts in Stacked Deck View** (19/19 plans) — completed 2026-11-30

See `.planning/milestones/v3.0-ROADMAP.md` for full phase details.

</details>

### 🚧 v4.0 3D Ships & Encounters (Phases 37–47) — IN PROGRESS

**Milestone Goal:** Every map in JANUS becomes a 3D view. Simple maps are generated in the browser from `deckplan.yaml`, detailed ships are authored in Blender (with props), and the 2D/iso SVG renderer is retired.

**Sequencing:** Phase 37 (fixed-position doors) comes first because the generator, the Blender write-back and door dragging all need explicit ids and fixed positions. Two tracks follow it. The web track is 38 → 39 → 40 → 41 → 42. The Blender track starts with Phase 43, which needs only Phases 37 and 38 and can run in parallel with 39–42. Phase 44 joins the two tracks, and 45 → 46 finish the Blender track. Phase 47 deletes the 2D renderer last, so every earlier phase reverts independently. Fog stays client-side and uploads keep the trusted-network model (both decided at scoping), so there is no separate decisions phase; the remaining open questions are listed on the phase where they get decided.

- [x] **Phase 37: Fixed-Position Doors** - Every door gets an explicit id and a fixed position; `along` doors are converted and rejected from then on (completed 2026-12-02)
- [x] **Phase 38: Scene Contract and 3D Generation** - Any deckplan without a model renders as a stacked 3D ship (floors, doors, default hull from hull polygons) generated in the browser (completed 2026-12-06)
- [x] **Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs)** - Players and GM see the active deck in 3D with camera modes, room reveal, door status, vents and POIs, behind a flag (completed 2026-12-09)
- [x] **Phase 40: 3D Encounter View (Tokens, Decks, Shafts)** - Token placement and movement, deck switching with a crossfade (no ghost decks), shaft markers on the active deck and reconnect restore in 3D (completed 2026-12-15)
- [x] **Phase 41: Map Surfaces on 3D** - The BRIDGE ship map, STATUS tab and GM map preview move to 3D without exhausting WebGL contexts (completed 2026-12-17)
- [x] **Phase 42: Editor Preview on 3D** - The deckplan editor previews in 3D top-down; POI drag/add and new door drag stay surgical YAML edits (completed 2026-12-24)
- [x] **Phase 43: Blender Authoring Pipeline** - Import and re-import a `ship.blend` that keeps hand-shaped hull and props; export `model.glb` and write geometry back to `deckplan.yaml` (completed 2026-12-25)
- [ ] **Phase 44: Ship Models in the 3D View** - Blender-built models show in 3D with YAML-driven rooms and doors, a stale-model warning, safe upload and gzip serving
- [ ] **Phase 45: Scatter Props** - Chairs, consoles and computers placed in Blender appear in their rooms, revealed with the room, smooth on a phone
- [ ] **Phase 46: Build Outside the Repo** - janus-skills installs the Blender scripts; `/janus-build-ship` builds, previews, uploads and writes back from any machine
- [ ] **Phase 47: Retire the 2D Renderer** - After a parity gate, the SVG/iso renderer and hologram toggle are deleted; `default_view` maps to 3D camera presets
- [ ] **Phase 48: Blender ship round-trip over MCP** - Claude Desktop imports a ship over the janus-console MCP, edits the `.blend`, uploads it, and gets structured export errors back to fix and re-upload

## Phase Details

Phase details below are for the current milestone (v4.0). Earlier milestones are archived under `.planning/milestones/`.

### Phase 37: Fixed-Position Doors
**Goal**: Every door in every map has a stable id and a fixed position, so the 3D generator, the Blender write-back and door dragging all work from one unambiguous door model.
**Depends on**: Nothing (first phase)
**Requirements**: DOOR-01, DOOR-02, DOOR-03, DOOR-04, DOOR-05
**Success Criteria** (what must be TRUE):
  1. Every door in every shipped deckplan has an explicit `id` and a fixed `position` and no `along` door remains; on the GM map and on player displays each door sits in the same place with the same state (LOCKED, DAMAGED, ...) as before the conversion
  2. Saving a deckplan that contains an `along` door (editor save, data PUT, MCP edit) is refused with a message naming the door, and loading such a file reports the same door by name
  3. Running `svg_to_map.py` on an Inkscape SVG produces doors that all have explicit ids and fixed positions
  4. A door status, including BROKEN, is accepted or rejected the same way by the server, the app, the MCP tools and the Blender export, because they share one status list
  5. The schema docs and janus-skills skill instructions describe only fixed-position doors; nothing tells an author to use `along`
**Plans:** 14/14 plans complete

Plans:
**Wave 1**
- [x] 37-01-PLAN.md — Python door contract: one status list, structural validator, shared vectors, load-time door report
- [x] 37-02-PLAN.md — TypeScript oracle snapshot of every door and frozen legacy deckplan fixtures

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 37-03-PLAN.md — Python port of the along-door geometry plus the D-16 snap rule, checked against the oracle

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 37-04-PLAN.md — Surgical text-patch engine: pin ids, convert along to position, BROKEN to DAMAGED, verification
- [x] 37-10-PLAN.md — svg_to_map emits fixed positions with explicit ids; converter tests in CI

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 37-05-PLAN.md — convert_doors management command with dry-run, check and ActiveView door-state migration

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 37-06-PLAN.md — Run the conversion on repo data: cronus as-is, pin ids, convert, repo-wide gates

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 37-07-PLAN.md — Server save-time refusal on every write path, mapedit explicit ids, MCP error bodies
- [x] 37-08-PLAN.md — TypeScript validator, fixed-position-only normalizer, one TypeScript status list

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 37-09-PLAN.md — Renderer refusal with in-character fault screen and GM door warning strip
- [x] 37-13-PLAN.md — Blender exporter fail-fast on structural door errors and the cross-language status-list parity test

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 37-11-PLAN.md — Schema docs, janus-skills instructions and the icarium runbook

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 37-12-PLAN.md — Full gate, cronus and demeter glb rebuild, visual check

**Gap closure** *(UAT G-37-6; no dependencies on open work)*
- [x] 37-14-PLAN.md — Gap closure G-37-6: DATA_DIRECTORY_GUIDE.md door section and checklist, and root CONTEXT.md door glossary, teach only fixed-position doors with explicit ids

**Reuses**: `doorNormalizer.ts` (becomes a validator that rejects `along`), the surgical text-patch builders in `deckplanYamlEdits.ts`, the door emission in `svg_to_map.py`, the existing door-status handling in `data_loader`, the MCP tools and the app.
**Notes**: Pin explicit `id:` on every door as its own step before converting any `along` door. Without it, ids derive from list position (`a__b__index`) and door status is keyed by them, so a conversion would silently move state. Convert with before/after snapshots of `{x, y, width, rooms}` per door and count implicit 0.5 doors too. Relative doors today: cronus 82 of 92, campaign ship 12, somnus 14, patrol_gunboat 6, base_alpha 3. Keep the conversion re-runnable, because the live data directory on icarium is a separate copy (see Backlog 999.1). The door-status list needs one decision: BROKEN valid everywhere (research leans this way) or removed everywhere.

### Phase 38: Scene Contract and 3D Generation
**Goal**: Any deckplan without a model renders as a 3D ship generated in the browser (stacked decks, rooms of every shape, doors, a default hull from the hull polygons), built on one headless-tested scene contract that Blender and the glb adapter later share.
**Depends on**: Phase 37
**Requirements**: GEN-01, GEN-02, GEN-04
**Success Criteria** (what must be TRUE):
  1. With 3D enabled (developer-only switch), a deckplan that has no `model.glb` shows 3D deck plates, room floors, outlines and door markers for rect, chamfered, polygon-with-holes and circle rooms
  2. A multi-deck ship shows its decks stacked at their levels with the configured spacing; a ship whose decks set `rotation` appears rotated as one (decks and hull together), and a deckplan whose decks have different rotations is refused (player fault screen, exact message for the GM)
  3. A map with hull polygons gets a default hull of stacked deck shells (shared outline plus each deck's own hull additions, walls with faint caps) that wraps every floor
  4. The GM-facing 3D toggle is gone; 3D is reachable only through a developer-only switch, live play stays on 2D (glb maps included while the switch is off), and with the switch on, maps with a `model.glb` keep showing it (D-15)
**Plans:** 16/16 plans complete

Plans:
**Wave 1**
- [x] 38-01-PLAN.md — Server tracer: base_alpha grid_center from the data directory to the payload and a committed fixture, plus the JANUS_DEV_3D switch and the dev_3d payload field
- [x] 38-02-PLAN.md — Server single-rotation rule: rotation_structure_fault stamped on every deck, shared vectors, schema-encounters doc and pin

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 38-03-PLAN.md — Client tracer: pure scene contract, viewer-aware model with fail-closed fault flags, room slab and outline geometry, geometryKey
- [x] 38-04-PLAN.md — model_settings payload (deck_spacing, grid_center, per-viewer accents), GM listing doors, schema-ships doc and pin
- [x] 38-05-PLAN.md — TypeScript rotation check driven by shared vectors, shared fault copy, and the 2D live-map refusal

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 38-06-PLAN.md — Client tracer B: shared dim rule and hull cap style, shared HologramCanvas, first GeneratedShip mounted on the player display behind the dev switch
- [x] 38-07-PLAN.md — Room shapes (rect, chamfer, polygon with holes, circle at 48), deck plates and stacked hull shells with area goldens
- [x] 38-08-PLAN.md — Door bars, ship-root rotation goldens against the 2D projection, and Blender-parity tests
- [x] 38-09-PLAN.md — Deckplan editor ROTATION WARNING row and a refusing preview

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 38-10-PLAN.md — 3D fault gate (D-17), full viewer-aware scene model with plates and shells, player and GM adapters, node counts

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 38-11-PLAN.md — GeneratedShip renderer with in-place fog, dim and door status, GM-only error hint, Ship3DView with fault refusal

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 38-12-PLAN.md — Dev-switch surfaces for GM and player (glb maps 2D when the switch is off), GM toggle removed

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 38-13-PLAN.md — Live captions, dead client call removal, codemaps and the phase gate

**Wave 8 — gap closure** *(blocked on Wave 7 completion)*
- [x] 38-14-PLAN.md — Gap 1: show3D needs a usable centre and a drawable model; 2D stays when 3D would be blank (player and GM)
- [x] 38-15-PLAN.md — Gap 2: non-finite deck rotations travel as JSON-safe strings at every wire site; strict-JSON tests
- [x] 38-16-PLAN.md — WR-04 accent in the room geometry key; WR-03 fault gate fails closed when a validator throws

**Reuses**: Prototype from `feat/somnus-3d-model`: `ShipHologram`/`ShipHologramView` (keeps rendering glb models until Phase 44), `hologramStyle.ts`/`holoMaterial.ts` for styling. Existing `roomGeometry.ts`, `polygon2d.ts`, `hullNormalizer.ts` and Phase 37's `DeckplanFaultScreen` are kept.
**Notes**: Build the pure layer first and test it without WebGL in Vitest: `scene/contract.ts` (grid-to-world transform `[x - cx, y - cy]`, deck floor `Y = (level - lowest) * deckSpacing`, one ship-root rotation, node vocabulary, door-status enum), `buildSceneModel`, `geometryKey` fingerprint, polygon winding normalisation, circle tessellation constant, and area golden tests per shape kind. Then the generator (floors, rooms, walls, doors), then the default hull. Decided in discussion (38-CONTEXT.md): the browser does not build profile hulls; `hull_profile`/`nacelles` stay Blender inputs and GEN-03 moved to Phase 43.

### Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs)
**Goal**: Players and the GM see the active deck of an encounter in 3D (top-down or orbit, rotated in 90° steps) with rooms revealing and hiding, door status, vents, POIs and blueprint linework, kept in sync over SSE, behind a feature flag. The player display comes first, then the GM tactical map.
**Depends on**: Phase 38
**Requirements**: VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-08, DET-04
**Success Criteria** (what must be TRUE):
  1. The GM can switch the camera between top-down and orbit and rotate it in 90° steps, and every player display follows both changes
  2. When the GM reveals a room it appears on player displays with the existing reveal timing, together with its blueprint detail linework, and hiding it removes it again; players never see hidden rooms, the GM sees them dimmed
  3. Door status (LOCKED, DAMAGED, ...) is shown on every door, and the GM can change it from the 3D view with players seeing the change
  4. POIs show in revealed rooms and tapping one opens its popup; vents are a GM-toggled layer that players see only while the GM has revealed it
  5. On a phone or tablet the view pans and zooms by touch, labels are readable at phone size, and it stays smooth on a mid-range phone
**Plans:** 18/18 plans complete

Plans:
**Wave 1**
- [x] 39-01-PLAN.md — Tracer: wire projection and rotation to a mode-keyed camera rig and ship yaw on the active deck, player path only; camera limits and per-mode actions
- [x] 39-02-PLAN.md — Server withholding of hidden-room POIs and hidden vents from the player payload, schema-encounters doc, PARITY.md seed
- [x] 39-03-PLAN.md — Geometry builders: room walls, blueprint detail lines and fills, vent polylines
- [x] 39-04-PLAN.md — Overlay input and viewer-aware overlay model, door icon table, LOCKED door colour to amber
- [x] 39-05-PLAN.md — Pure motion state: reveal progress and retention, shortest-path yaw tween, degrade ladder
- [x] 39-06-PLAN.md — Pure interaction maths: tap and pick, twist, label overlap, floating card placement

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 39-16-PLAN.md
- [x] 39-07-PLAN.md — Merged geometry content builder, node geometry cache and the 150 draw-call budget test on demeter deck_a
- [x] 39-08-PLAN.md — Twist gesture, local look-around with RESET VIEW, and the phone profile of HologramCanvas (coarse DPR, demand loop, degrade ladder)
- [x] 39-11-PLAN.md — Touch-sized DOM UI: POI card, door status menu and view controls (bespoke chrome, approved exception; shared overlay button styles)
- [x] 39-14-PLAN.md — Screen-space tap picker, room label anchors and the single room label layer

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 39-09-PLAN.md — Scene controller, yaw driver and the EncounterScene component (rooms grow up from the floor)
- [x] 39-10-PLAN.md — Overlay meshes: details, vents, POI decals and door status icon sprites
- [x] 39-15-PLAN.md — Selection store, anchor tracker, DOM overlay UI and the encounter surface rule

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 39-12-PLAN.md — Player 3D encounter display composed and switched on behind the dev flag, with the empty state

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 39-13-PLAN.md — GM console wiring (door menu, VENTS, rotate, camera), GM tests, PARITY finalised, full suite and device checks

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 39-17-PLAN.md — GM selects a room in 3D and confirms reveal/hide in a card (gap closure, VIEW-03); PARITY row 32

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 39-18-PLAN.md — A hiding room keeps its doors, POIs and detail lines until its fall ends (gap closure G-39-6, VIEW-03/04/05, DET-04); PARITY row 19

**UI hint**: yes
**Reuses**: The `ShipHologram`/`ShipHologramView` renderer and the `encounter_hologram` toggle become the flagged renderer switch (2D stays the default until Phase 47). `scheduleReveal.ts` for reveal timing, `doorVisibility.ts` and `roomGeometry.ts` for rules, the unchanged wire fields (`encounter_projection`, rotation, room visibility) and SSE channels, so an authored `default_view` keeps applying on location change.
**Notes**: Discussion items: whether drei `CameraControls` can swap between an orthographic top-down camera and a perspective orbit camera (unverified; fallback is keying the controls on mode); fog is client-side (decided; accepted risk AR-35-01 extends to 3D); iOS WebGL behaviour needs a device test; keep the view component independent of who owns the Canvas so Phase 41's context decision does not force a rewrite; phone budget (~150 draw calls, DPR cap 1.5 on coarse pointers, `frameloop="demand"`, `touch-action: none` on the canvas only). Start the 2D-to-3D parity checklist here; it becomes the gate in Phase 47.

### Phase 40: 3D Encounter View (Tokens, Decks, Shafts)
**Goal**: The 3D encounter view is complete: the GM places and moves tokens, switches decks with a crossfade of the selected deck only (no ghost decks), shaft markers on the active deck show where ladders and elevators lead, and a reconnecting player display returns to the same state.
**Depends on**: Phase 39
**Requirements**: VIEW-06, VIEW-07, VIEW-09, TOKN-08, TOKN-09
**Success Criteria** (what must be TRUE):
  1. The GM can place, select and move tokens in 3D and players see each move live
  2. Token status indicators and the token popup work in 3D
  3. The GM can switch decks with a crossfade of the old deck to the new one (camera pose kept, only the selected deck drawn, no ghost decks) and player displays follow the switch
  4. Ladder and elevator shafts appear as shaft markers on the active deck (a stub with an up or down marker and the target deck name), and a player sees only what the existing fog-aware payload reveals
  5. A player display that reloads or reconnects comes back to the same deck, camera mode and reveal state
**Plans**: 13/13 plans complete

Plans:
**Wave 1**
- [x] 40-01-PLAN.md — Server token guard: player move refusal, GM-only writes, occupied-cell 409 (TOKN-08)
- [x] 40-02-PLAN.md — Shared token constants, token visibility rules and status glyph specs (TOKN-08, TOKN-09)
- [x] 40-03-PLAN.md — Token drop rules, drag state machine, placement and surface contract (TOKN-08)
- [x] 40-04-PLAN.md — Shaft stub derivation, three-call stub content and POI decal suppression (VIEW-06)
- [x] 40-05-PLAN.md — Crossfade state machine, material fade and session pose store (VIEW-07, VIEW-09)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 40-06-PLAN.md — Tracer: tokens drawn on the 3D deck with fog fade, glyphs and images (TOKN-08, TOKN-09)
- [x] 40-07-PLAN.md — Token card model, selection store token kind and overlay UI (TOKN-08, TOKN-09)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 40-08-PLAN.md — Drag lock, token picking and the token drag layer (TOKN-08)
- [x] 40-09-PLAN.md — GM and player token surfaces, move revert, palette arming (TOKN-08)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 40-10-PLAN.md — Token card wiring, armed placement, empty-deck line and initial letters (TOKN-08, TOKN-09)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 40-11-PLAN.md — Shaft stub layer, labels, GM deck jump through the deck dropdown call (VIEW-06)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 40-12-PLAN.md — Camera kept on deck switch, two-deck crossfade, local pose restore (VIEW-07, VIEW-09)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 40-13-PLAN.md — Draw-call peak test, PARITY rows, codemap and browser checks (TOKN-08, TOKN-09, VIEW-06, VIEW-07, VIEW-09)
**UI hint**: yes
**Reuses**: The v3.0 payload fields (`adjacent_decks`, `deck_hulls`, `shaft_continuations`, `hidden_shaft_stops`), `shaftRules.ts` and the shared golden vectors, the hull-derived stack step, and the existing token placement and popup components and SSE token events.
**Notes**: Open questions decided in this phase's discussion: (1) deck-switch style, either keep the validated 0.7 s slide look or use camera focus plus an opacity crossfade, with a reduced-motion cut either way (confirm with the GM); (2) token interaction model, drag versus click-to-move, using a ground-plane raycast with snap-to-cell, pick proxies of at least 44 px, and camera controls disabled during a drag. Carry D-21 forward (stack on the tactical map and player encounter terminal; BRIDGE ship maps stay single-deck) unless the discussion revisits it. Re-check the phone budget from Phase 39 with tokens, shaft markers and the two-deck crossfade loaded (decided in discussion: crossfade, drag interaction, no ghost decks).

### Phase 41: Map Surfaces on 3D
**Goal**: The BRIDGE ship map, the ship STATUS tab and the GM map preview all use the 3D view, and several 3D surfaces on one page never exhaust WebGL contexts.
**Depends on**: Phase 40
**Requirements**: SURF-01, SURF-02, SURF-03, SURF-04
**Success Criteria** (what must be TRUE):
  1. The BRIDGE tab shows the ship map in 3D, and the GM's set-ship-location still moves it
  2. The ship STATUS tab shows the 3D map behind its dual terminal panels, and the panels stay readable and usable
  3. The GM console shows a floating, read-only Player View card on the ENCOUNTER view that mirrors exactly what the players see (deck, rotation, zoom, pan, revealed rooms), in 3D (no thumbnails; dropped by user decision)
  4. With the encounter view, bridge, status and previews all in play on an iPad or phone, switching tabs and views repeatedly never leaves a blank or lost canvas
**Plans**: 8/8 plans complete

Plans:
**Wave 1**
- [x] 41-01-PLAN.md — Ship deck payload: per-request `ship_deck_data.model_settings`, schema doc sync and the widened `ShipDeckData` type (SURF-01, SURF-02)
- [x] 41-02-PLAN.md — WebGL budget: lease counter, `useWebGLLease`, synchronous `ContextGuard` release, and HologramCanvas transparent, guard and render-error options (SURF-04)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 41-03-PLAN.md — Star maps mount only the active mode (GM mirror and player map tab), counted in the budget, with a bounded camera-focus retry (SURF-04)
- [x] 41-04-PLAN.md — `ShipMapSurface` facade, payload adapter and the opt-in surface options through Ship3DView, EncounterHologram, CameraRig and ViewControls (SURF-01, SURF-02, SURF-03)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 41-05-PLAN.md — S1: GM BRIDGE ship tab in 3D with local controls and the set-ship-location snap (SURF-01)
- [x] 41-06-PLAN.md — S2: player STATUS map behind the panels with the gesture contract (SURF-02)
- [x] 41-07-PLAN.md — S3: `MapPreview` thin wrapper, `MapPreviewCard` and the Map Preview tool-rail panel (SURF-03)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 41-08-PLAN.md — Cross-surface budget test, PARITY rows 43 to 47 and the iPad and phone device checkpoint (SURF-01, SURF-02, SURF-03, SURF-04)
**UI hint**: yes
**Reuses**: The Phase 39/40 view behind a single facade (`EncounterMapDisplay`), `MapPreview` as a thin wrapper, and the existing BRIDGE selection and set-ship-location flow.
**Notes**: Open question decided in this phase's discussion: the WebGL context architecture, either one shared Canvas (drei `View`) or one Canvas per visible surface that calls `loseContext()` on unmount; never hide a Canvas with `display:none`. Needs a device test on an iPad and a phone. Extend the parity checklist with every surface migrated here.

### Phase 42: Editor Preview on 3D
**Goal**: GM authoring in the deckplan editor runs against a 3D top-down preview, and doors can be dragged along walls, with every edit still a surgical YAML text patch.
**Depends on**: Phase 37, Phase 41
**Requirements**: EDIT-07, EDIT-08
**Success Criteria** (what must be TRUE):
  1. Editing a deckplan in the editor updates a 3D top-down preview, and the deck tabs and click-to-jump still work
  2. Dragging an existing POI or adding a new one in the preview changes only that POI's text in the YAML; comments and formatting elsewhere are untouched
  3. Dragging a door along its wall in the preview writes the door's fixed position to the YAML as a surgical patch and the door stays on its wall
**Plans**: 16/16 plans complete

Plans:
**Wave 1**
- [x] 42-01-PLAN.md — Tracer: the editor pane shows the active deck as a 3D top-down preview, with the client grid centre and shared golden vectors (EDIT-07)
- [x] 42-02-PLAN.md — Pure builders and geometry: footprint-aware room membership, `buildDoorPositionEdit`, door wall-run clamp, with goldens (EDIT-07, EDIT-08)
- [x] 42-03-PLAN.md — Pan-only top-down camera and the GM-only editor option plumbing, with the fault-screen guard (EDIT-07)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 42-04-PLAN.md — Pick rules (drawn-label proxies, 44 px targets, tap and drag gestures), the dev-only gesture probe and the pane enabling pan-only (EDIT-07, EDIT-08)
- [x] 42-05-PLAN.md — Pure drop rules: POI and door verdicts with 90 and 270 degree rotation goldens, edit plans, ghost hold machine, parse signal (EDIT-07, EDIT-08)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 42-12-PLAN.md — Feed the active deck overlay (POI decals, details, vents) into the editor 3D preview; gap found in the 42-06 device check (EDIT-07)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 42-06-PLAN.md — Blocking GM touch-screen and laptop-pointer picking gate (checkpoint only) (EDIT-07, EDIT-08)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 42-07-PLAN.md — Editor lifecycle: one Canvas per file, last-good input, 2D fallbacks, `3D PREVIEW` caption (EDIT-07)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 42-08-PLAN.md — POI drag layer: ghost, target marker, slide-home and hold until the re-parse; replaces the probe (EDIT-07)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 42-09-PLAN.md — Pick, highlight and click-to-jump; floor-tap add; highlight lifetime incl. Escape and bare-space clear (EDIT-07)

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 42-10-PLAN.md — Door drag along its wall: ghost bar, wall-run marker, 3D-only boundary (EDIT-08)

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 42-11-PLAN.md — PARITY rows 48 to 53 and glb lines, codemap note, full phase gate, blocking end-of-phase device check (EDIT-07, EDIT-08)

**Gap closure** *(from 42-VERIFICATION.md gaps; four sequential waves because every plan edits `deckplanYamlEdits.ts`)*
- [x] 42-13-PLAN.md — Gap 3 (WR-02): a same-room POI drag patches only the x and y scalars through one helper shared with the door builder; non-finite coordinates refused (EDIT-07, EDIT-08)
- [x] 42-14-PLAN.md — Gap 2 (CR-03 add half, CR-04): a floor-tap add in a room handles an empty `poi:` key and refuses flow-style rooms and lists (EDIT-07)
- [x] 42-15-PLAN.md — Gap 1 (CR-01, CR-02): a cross-room POI drop moves the POI's own source text with only its position patched; block-list sources are deleted by item span (EDIT-07)
- [x] 42-16-PLAN.md — Gap 1 (CR-03 delete half): flow-list sources deleted by exact span plus one comma; round-trip matrix, doc comments, review ledger (EDIT-07)

**UI hint**: yes
**Reuses**: The `deckplanYamlEdits.ts` builders (`buildPositionEdit`, `buildAddPoiEdit`) plus a new `buildDoorPositionEdit`, the deck selector, click-to-jump, and the editor's private local camera mode.
**Notes**: Picking in a top-down 3D view on touch hardware needs a prototype before planning. Door drag depends on Phase 37 (fixed positions only). Finish the parity checklist for the editor here.

### Phase 43: Blender Authoring Pipeline
**Goal**: A GM can build a detailed ship in Blender from a deckplan: import it into a `ship.blend`, shape the hull by hand, re-import after YAML changes without losing that work, and export a `model.glb` with the geometry written back into `deckplan.yaml`.
**Depends on**: Phase 37, Phase 38
**Requirements**: BLND-01, BLND-02, BLND-05, GEN-03
**Success Criteria** (what must be TRUE):
  1. The GM imports a deckplan into a `ship.blend`, hand-edits the hull and places an object, changes the deckplan, and re-imports; the YAML change appears and the hand-edited hull and the placed object are still there
  2. Exporting the `.blend` produces `model.glb` and updates room, door and hull geometry in `deckplan.yaml`; a diff shows only geometry values changed (names, descriptions, POIs, comments and key order are untouched) and a second export with no edits produces no diff
  3. A Blender build with validation errors stops with a non-zero exit and a clear message, and writes neither `model.glb` nor any YAML
**Plans**: 16/16 plans complete

Plans:
**Wave 1**
- [x] 43-01-PLAN.md — Tracer: stable `janus_id` identities and the pure shape layer with the total reshape rule (rect, chamfer, circle, polygon with holes, hull outline and hull hole, door; a reshape keeps its kind when it fits and becomes a polygon otherwise) with quantisation and only impossible-shape refusals (BLND-01, BLND-02, BLND-05)
- [x] 43-03-PLAN.md — Tracer: canonical geometry fingerprint with golden vectors, and the host validators (slug, rotation and the root-node rotation quaternion, door structure and wall, identity, glb extras allowlist) (BLND-02, BLND-05)
- [x] 43-11-PLAN.md — Tracer: Blender exit-code spike (D-09) with the committed result, and the shared test harness that always passes `--python-exit-code 1` and `--disable-autoexec` (BLND-05)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 43-02-PLAN.md — Tracer: pure hull-containment solver that derives widths or refuses a too-small `hull_profile`, the unified `engines:` parser and the `check` CLI (GEN-03)
- [x] 43-04-PLAN.md — Tracer: pure Python comment-preserving text splicer for the write-back allowlist (per-vertex splice, no comment ever removed), atomic write helper and the owned-value snapshot, with two-deck fixtures (BLND-02)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 43-05-PLAN.md — Tracer: unify `engines`/`nacelles` in cronus and somnus data, the ships schema and server tests, and fix the cronus profile to pass the check (GEN-03)
- [x] 43-07-PLAN.md — Tracer: importer rewrite for a durable `ship.blend`: ship root rotated once by the deck rotation (Phase 38 rule), stable identities, per-rect rooms, hull outlines and holes, starter hull and engines, refusals and dry run (BLND-01)
- [x] 43-14-PLAN.md — Tracer: splicer shape-group edits: rect, chamfer, circle and multi-rect rooms convert to polygon rooms in place, missing `chamfer`, `holes` and door `width` keys are inserted, hole lists change, every comment kept (BLND-02)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 43-06-PLAN.md — Tracer: host write-back staging and commit (fingerprint conflict guard, reshapes and room conversions, only impossible-shape refusals, YAML then master then glb) (BLND-02, BLND-05)
- [x] 43-08-PLAN.md — Tracer: profile hull, pods, rings and engines by kind built on first import only, with a refused too-small profile saving nothing (GEN-03)
- [x] 43-12-PLAN.md — Tracer: read geometry back in the ship root's frame, the pure upsert plan (YAML wins for rooms and doors with a hand-moved report, hull never touched, hull conflicts reported) and the re-import path (BLND-01)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 43-09-PLAN.md — Tracer: two-pass exporter, allowlisted `model.glb` with the root rotation applied once, round-trip, reshape and refusal tests, and the `ship.sh export` command (BLND-01, BLND-02, BLND-05)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 43-13-PLAN.md — Tracer: `ship.sh import` and `check`, the retired `build` command, Node converter options and the Node parity test (BLND-01, BLND-05)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 43-10-PLAN.md — Tracer: real-ship gates on temporary copies of all four ships, README (reshape, rotation and hull-plate rules), ignore patterns, CI step and the GUI human check (BLND-01, BLND-02, BLND-05, GEN-03)

**Gap closure** *(from 43-VERIFICATION.md and 43-REVIEW.md)*
- [x] 43-15-PLAN.md — Tracer: CR-01 CI gap: the Node-gated authoring tests skip when `node_modules` is missing (shared gate), `backend-test` installs the Node dependencies and requires those tests to run, job timeouts and a read-only token (WR-01), a pure test pins the workflow shape (BLND-01, BLND-02, BLND-05, GEN-03)
- [x] 43-16-PLAN.md — Tracer: WR-02 `ship.sh` host steps never hide a failing step's error lines, and the review disposition ledger (WR-03, WR-04, IN-01 to IN-03 deferred with reasons) (BLND-05)

**Reuses**: Prototype from `feat/somnus-3d-model`: `tools/blender/deckplan_to_blend.py`, `deckplan_to_json.mjs`, `export_ship.py`, `holo_lib.py`, `hull_from_profile.py` and `ship.sh`, reworked for stable object identity, a preserved hand-edited hull, a geometry stamp and loud failure. The preview renders under `tools/blender/renders/` are prototype output to regenerate.
**Notes**: Runs against the local data directory in this phase; out-of-repo use is Phase 46. Open question decided in discussion: the write-back mechanism, either host Python with a fenced text splice (no Node needed on the GM machine) or a Node CST patch (`yaml` library) shared with the editor. The choice decides whether GM machines need Node. Both avoid `yaml.dump`. Write-back is limited to an allowlist (`rooms[].rects/polygon/circle/holes`, `doors[].position/width`, `hull`) using stable `janus_id` values, world-space transforms and 3-decimal quantisation. Interactive data stays out of the glb (explicit extras allowlist) because `/data/` serves `.glb` files without login. Blender exporter behaviour (extras, `--python-exit-code 1`, Blender 5.x Python) is only medium-confidence, so start with a test-export spike. `ship.blend` storage (server-side and gitignored is the current lean) and the dev-versus-server data copies need a decision here. From Phase 38 discussion: the profile hull is Blender-only (GEN-03). The user leaned toward refusing a `hull_profile` too small for its floors instead of quietly growing it, with fault-screen treatment, and toward fixing cronus's `model.yaml` if it relies on growth. Blender applies the contract's ship-root `rotation` rule. Unify `engines:` and `nacelles:`.

### Phase 44: Ship Models in the 3D View
**Goal**: A ship with a Blender-built model shows its hull, props and outlines in the 3D view while rooms, doors and fog still come from the YAML; the GM is warned when the model is out of date; the server accepts and serves models safely.
**Depends on**: Phase 40, Phase 43
**Requirements**: BLND-03, BLND-04, GEN-05, SKIL-03, SKIL-04
**Success Criteria** (what must be TRUE):
  1. A ship with a `model.glb` shows the Blender hull, props and outlines, while its rooms, doors and door states still follow the YAML
  2. A generated ship and a Blender-built ship look and behave the same in one session: same styling, same fog, same deck dimming
  3. After `deckplan.yaml` geometry changes without a re-export, the GM sees a stale-model warning; re-exporting clears it
  4. The GM can upload a `.glb` or `.blend` for a ship; oversized files and wrong file types are rejected, the file lands in `data/ships/<slug>/`, and the `.blend` cannot be fetched from the public data URL
  5. `.glb` files are served gzip-compressed, visibly smaller on the wire than the raw file
  6. Every Phase 39 encounter behaviour works on a ship with a `model.glb`: active deck only, top-down and orbit, room reveal and hide animation, GM room select-then-confirm card, door status menu, POI cards, vents layer, and the player no-write-path rule. The Phase 39 tests run against a glb fixture as well as a generated one, and every row in the PARITY.md "glb ship parity" list is checked off
**Plans**: TBD
**UI hint**: yes
**Reuses**: Prototype: `ShipHologram`'s extras walking becomes a `glbAdapter` that emits the Phase 38 contract nodes, plus the `model:` field, `.glb` serving, the location-cache fingerprint, and `hologramStyle`/`holoMaterial` as the one styling path.
**Notes**: Rooms and doors always come from the YAML; the glb supplies hull shape, engines and outlines. The stale check compares the geometry stamp in the glb with the YAML fingerprint (the current `?v=<mtime>` is not enough); the GM-facing warning placement is undesigned and is settled here. Upload: multipart, streamed, size caps, magic-byte checks (`glTF`, `BLENDER`), external-URI rejection, 422 on a stamp mismatch, 409 when the deckplan changed under a write-back. Fix the `startswith` containment check in `serve_data_file` (`Path.is_relative_to`) because the new serving path inherits it, add `GZipMiddleware` and `nosniff`, and check the reverse-proxy body limit on icarium before relying on large uploads. Uploads keep the trusted-network model (decided) and the glb stays public (decided).

### Phase 45: Scatter Props
**Goal**: Props (chairs, consoles, computers) placed in Blender show up in the 3D view inside their rooms, visible to players only in revealed rooms, and a ship with a few hundred of them stays smooth on a phone.
**Depends on**: Phase 43, Phase 44
**Requirements**: PROP-01, PROP-02, PROP-03
**Success Criteria** (what must be TRUE):
  1. The GM places props in Blender, exports, and sees them in the 3D view inside the room where they were placed
  2. A prop in a hidden room is invisible to players and appears with its room when the GM reveals it
  3. A ship with a few hundred props pans, zooms and rotates smoothly on a mid-range phone
**Plans**: TBD
**Reuses**: The Phase 43 write-back and Blender scripts (a scatter tool is added), the Phase 44 glb adapter, and the Phase 39 room-reveal gating.
**Notes**: Open question decided in discussion: prop storage. Research recommends prototypes in the glb and placements in the YAML (`props: [{type, pos, room_id, deck_id}]`, written back with the Phase 43 allowlist extended), because room membership inside a public glb leaks hidden rooms and the YAML gives reveal gating for free. Render with instancing and per-kind materials and cap textures at 512 px. A new YAML key changes the loader and the schema, so `docs/schemas/schema-encounters.md` is updated in the same commit.

### Phase 46: Build Outside the Repo
**Goal**: A GM with Blender and a janus-skills install (no janus-console checkout) can build a detailed ship end to end with `/janus-build-ship`.
**Depends on**: Phase 44, Phase 45
**Requirements**: SKIL-01, SKIL-02, SKIL-05
**Success Criteria** (what must be TRUE):
  1. On Windows, macOS or Linux with only Blender and a janus-skills install, the installer finds Blender and a self-test builds a sample ship
  2. `/janus-build-ship` pulls the deckplan from the server, builds the ship, renders a preview image, uploads the `.glb`/`.blend` and writes the YAML back, and the ship then shows in 3D on the server
  3. Changing the Blender scripts in janus-console updates the copies in janus-skills automatically, the way the schema docs already sync
**Plans**: TBD
**Reuses**: The `.github/workflows/sync-skills-schemas.yml` pattern, the janus-skills `install.sh` and skill layout, and the Phase 44 upload endpoint.
**Notes**: The scene-spec the Blender scripts need is bundled with esbuild in CI (generated, not committed) rather than shipped as source. Add `install.ps1` (ASCII-only), Blender detection (`BLENDER` env var, PATH, per-OS install locations, WSL detection), a Blender version gate and a self-test fixture. The scripts carry a provenance file so a janus-skills copy can be traced to its janus-console commit. This phase has a human-verification gate on a machine without a janus-console checkout.

### Phase 47: Retire the 2D Renderer
**Goal**: One renderer remains. After a parity gate proves the 3D view covers everything the 2D renderer did, the SVG/iso renderer and the hologram toggle are deleted. This runs last so every earlier phase can be reverted on its own.
**Depends on**: Phase 41, Phase 42, Phase 44
**Requirements**: RETR-01, RETR-02
**Success Criteria** (what must be TRUE):
  1. Before any deletion, every item on the parity checklist (built up in Phases 39–42) works in 3D on desktop, an iPad and a phone
  2. After the removal the GM console, player terminal, BRIDGE, STATUS, previews and editor all work, and the build, typecheck and tests pass with no reference to the deleted modules
  3. The hologram toggle is gone and 3D is the only map view
  4. A location's authored `default_view` selects the matching 3D camera preset when the location changes, and the schema docs describe it
**Plans**: TBD
**Notes**: Plan 1 is the parity gate and blocks the deletion plans. Candidates to delete (verify against the code at planning time): `EncounterMapRenderer`, `geometry/gridProjection.ts`, `mapView.ts`, `shaftGeometry.ts`, `useDeckStackMotion.ts`, `GhostDeckLayer`, `RoomsLayer`, `ShaftLayer`, `usePanZoom`, `svgCoordinates.ts` and their tests. Keep `roomGeometry.ts`, `shaftRules.ts`, `doorVisibility.ts`, `scheduleReveal.ts`, `hullNormalizer.ts`, `polygon2d.ts` and the `deckplanYamlEdits.ts` builders. The schema update for `default_view` follows the CLAUDE.md schema-sync rule.

## Progress

**Execution Order:**
Phases execute in numeric order: 37 → 38 → ... → 47. Phase 43 depends only on Phases 37 and 38, so it can run in parallel with 39–42.

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1–20 (see v1.0 archive) | v1.0 | 49/49 | ✓ Complete | 2026-05-07 |
| 21–28.1 (see v2.0 archive) | v2.0 | 36/36 + ad-hoc 26 | ✓ Complete | 2026-06-12 |
| 29, 31–36 (see v3.0 archive) | v3.0 | 52/52 | ✓ Complete | 2026-12-01 |
| 30. AI Map Editing MCP Tools | (ad-interim) | 3/3 | ✓ Complete | 2026-06-06 |
| 37. Fixed-Position Doors | v4.0 | 14/14 | Complete    | 2026-12-02 |
| 38. Scene Contract and 3D Generation | v4.0 | 16/16 | Complete    | 2026-12-06 |
| 39. 3D Encounter View (Camera, Fog, Doors, POIs) | v4.0 | 18/18 | Complete    | 2026-12-09 |
| 40. 3D Encounter View (Tokens, Decks, Shafts) | v4.0 | 13/13 | Complete    | 2026-12-15 |
| 41. Map Surfaces on 3D | v4.0 | 8/8 | Complete    | 2026-12-17 |
| 42. Editor Preview on 3D | v4.0 | 16/16 | Complete    | 2026-12-24 |
| 43. Blender Authoring Pipeline | v4.0 | 16/16 | Complete    | 2026-12-25 |
| 44. Ship Models in the 3D View | v4.0 | 0/TBD | Not started | - |
| 45. Scatter Props | v4.0 | 0/TBD | Not started | - |
| 46. Build Outside the Repo | v4.0 | 0/TBD | Not started | - |
| 47. Retire the 2D Renderer | v4.0 | 0/TBD | Not started | - |

## Backlog

### Phase 999.1: Follow-up — Phase 35 deferred UAT follow-up: Test 8 (BACKLOG)

**Goal:** Resolve the UAT checkpoint deferred during Phase 35 verification
**Source phase:** 35
**Deferred at:** 2026-11-16 during /gsd-verify-work 35 session completion
**Follow-ups:**
- [ ] Test 8: later follow-up — apply D-20 level swap (lower_deck level 1, main_deck level 2) to live /opt/stacks/janus/data/campaign/ship/deckplan.yaml on icarium (root-only file); D-19 Demeter rename n/a on live (no ships/ dir) (deferred 2026-11-16)

### Phase 999.2: Follow-up — Phase 37 deferred UAT follow-up: Test 7 (BACKLOG)

**Goal:** Resolve the UAT checkpoint deferred during Phase 37 verification
**Source phase:** 37
**Deferred at:** 2026-12-02 during /gsd-verify-work 37 session completion
**Follow-ups:**
- [ ] Test 7: icarium rollout by an operator following docs/runbooks/convert-doors.md (backup, deploy, --dry-run, stop app+mcp, convert, --check, restart; door state keys migrate) — Lets deffer Test 7 and 8 to a new phase.  These are hard to test until I have the new skills deployed (deferred 2026-12-02)

### Phase 999.3: Follow-up — Phase 37 deferred UAT follow-up: Test 8 (BACKLOG)

**Goal:** Resolve the UAT checkpoint deferred during Phase 37 verification
**Source phase:** 37
**Deferred at:** 2026-12-02 during /gsd-verify-work 37 session completion
**Follow-ups:**
- [ ] Test 8: publish janus-skills commit 8550e29 and merge the console branch; schema sync refreshes janus-skills/resources/schema-encounters.md (no along) — Lets deffer Test 7 and 8 to a new phase.  These are hard to test until I have the new skills deployed (deferred 2026-12-02)

### Phase 999.4: GLB hulls in 3D — hull stays fixed across deck switches (BACKLOG)

**Goal:** When GLB hull support lands, the 3D encounter view always shows the hull and never changes it when the deck switches (no fade, no swap).
**Source phase:** 40
**Noted at:** 2026-12-10 during Phase 40 UI review
**Context:** Today the 3D hull is a generated shell per deck. Commit `24e34cb` stops it fading in the crossfade, but each deck still has its own shell, so its shape can change at a switch. A GLB hull is one ship-wide model, so it should sit outside the per-deck content and the crossfade.

### Phase 48: Blender ship round-trip over MCP

**Goal:** Claude Desktop, through the janus-console MCP, can request an import of a ship, download the generated `ship.blend`, and later upload the edited `.blend`. The server exports it automatically and returns machine-parseable results, so the client can fix the blend from the errors and re-upload.
**Requirements**: TBD
**Depends on:** Phase 43, Phase 44
**Success Criteria** (what must be TRUE; refine at planning time):
  1. `ship.sh --json` (import, check, export) prints one JSON document with `ok`, `errors`, `warnings` and the import report; human text goes to stderr, and local filesystem paths are not in the JSON
  2. Validation errors carry stable codes and enough data to fix the blend without parsing prose, e.g. `door_off_wall` with `janus_id`, Blender object name, deck, rooms, actual position, expected wall segment, offset and a hint
  3. Validation failures and crashes exit with different codes
  4. An MCP tool imports a ship and hands back the `.blend` for download; another accepts an uploaded `.blend`, runs the export, and returns the structured result
  5. An upload that fails validation writes nothing under the ship directory (atomic), and the client can correct the file and re-upload
  6. Uploaded `.blend` files are treated as untrusted: size limit, per-ship lock, slug validation, Blender run with `--disable-autoexec`
**Plans:** 0 plans
**Notes**: Overlaps Phase 44 (safe upload endpoint, gzip serving) and Phase 46 (`/janus-build-ship` pulls, builds, uploads and writes back from any machine). At planning time decide whether this reuses the Phase 44 upload endpoint and whether Phase 46 consumes the `--json` contract, to avoid two upload paths. Origin: Phase 43 UAT, where the `door_off_wall` validation error was readable by a person but not by a client. Today's export errors are single sentences and success output carries `\\wsl.localhost\...` paths.

Plans:
- [ ] TBD (run /gsd-plan-phase 48 to break down)
