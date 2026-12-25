# Requirements: Mothership GM Terminal — v4.0 3D Ships & Encounters

**Defined:** 2026-12-01
**Core Value:** Give the GM a single tool that enhances the tabletop experience with atmospheric digital interfaces without interrupting gameplay flow.

**Decisions taken while scoping (2026-12-01):**
- Full replacement of the 2D/iso SVG renderer, including bridge, status, preview and editor surfaces.
- Two map tiers: `deckplan.yaml` master for simple maps (3D generated in the browser); `ship.blend` master for detailed ships (hull, props), with room/door topology still authored in YAML/Inkscape and geometry written back from Blender.
- Fog stays client-side for v4.0 (same trust model as today; accepted risk AR-35-01 extends to 3D and to the public `model.glb`).
- Uploads keep the current trusted-network model (no token), with size caps and file-type checks.
- Deck-switch transition style and token interaction model are decided in phase discussion.
- Blueprint detail linework is kept as flat lines in 3D.

## v4.0 Requirements

### Doors — fixed positions only

- [x] **DOOR-01**: Every door in every shipped deckplan has an explicit `id` and a fixed `position`; no `along` doors remain, and existing door states (LOCKED, DAMAGED, …) still apply to the same doors after conversion
- [x] **DOOR-02**: A deckplan containing an `along` door is rejected with a message naming the door, wherever it is loaded or saved (editor, loader, MCP)
- [x] **DOOR-03**: The Inkscape converter (`svg_to_map.py`) emits fixed-position doors with explicit ids
- [x] **DOOR-04**: Server, app, MCP tools and the Blender export share one door-status list (BROKEN either valid everywhere or nowhere)
- [x] **DOOR-05**: Schema docs and janus-skills skill instructions describe only fixed-position doors

### 3D from YAML

- [x] **GEN-01**: Any deckplan without a model shows 3D deck plates, room floors, outlines and door markers generated in the browser (rect, chamfered, polygon with holes, circle rooms)
- [x] **GEN-02**: Decks stack at their level with configurable spacing, and `rotation` is honoured with the whole ship rotating as one (decks with different rotations are refused)
- [x] **GEN-03**: A ship with `hull_profile` in `model.yaml` gets a hard-surface hull and nacelles built by the Blender pipeline (the browser does not build profile hulls; decided in Phase 38 discussion)
- [x] **GEN-04**: A map without a hull profile gets a default hull from its hull polygons
- [ ] **GEN-05**: Generated maps and Blender-built ships look and behave the same (one styling, fog and deck-dimming path)
- [x] **DET-04**: Blueprint detail linework is drawn as flat lines on the floors and revealed with its room

### 3D encounter view

- [x] **VIEW-01**: GM can switch the camera between top-down and orbit; player displays follow
- [x] **VIEW-02**: GM can rotate the view in 90° steps; players follow
- [x] **VIEW-03**: Rooms reveal and hide with the existing reveal timing; players never see hidden rooms, the GM sees them dimmed
- [x] **VIEW-04**: Door status is shown and the GM can change it from the 3D view
- [x] **VIEW-05**: POIs are shown in revealed rooms and POI popups work; vents are a GM-toggled layer that players see only while the GM has revealed it (Phase 39 D-R1)
- [x] **VIEW-06**: Ladder/elevator shafts are shown as shaft markers on the active deck (a stub column with an up or down marker and the target deck name); a player sees only the shafts the fog-aware payload reveals (Phase 40 D-11, D-12, D-17)
- [x] **VIEW-07**: GM can switch decks; the old deck crossfades to the new one over about 0.4 s with the camera pose kept, only the selected deck is drawn and no ghost decks appear (Phase 40 D-09, D-10, user decision 2026-12-09)
- [x] **VIEW-08**: Works on phones and tablets: touch pan/zoom, readable at phone size, smooth on a mid-range phone
- [x] **VIEW-09**: A player display that reconnects comes back to the same deck, camera mode and reveal state
- [x] **TOKN-08**: GM can place, select and move tokens in 3D and players see moves live (interaction model decided in phase discussion)
- [x] **TOKN-09**: Token status indicators and the token popup work in 3D

### Every map surface on 3D

- [x] **SURF-01**: The BRIDGE ship map uses the 3D view
- [x] **SURF-02**: The ship STATUS tab shows the 3D map behind its panels
- [x] **SURF-03**: The GM map preview uses the 3D view
- [x] **SURF-04**: Several 3D surfaces open on one page do not exhaust WebGL contexts on an iPad or phone
- [x] **EDIT-07**: The deckplan editor's live preview is 3D top-down; POI drag and add still make surgical YAML edits
- [x] **EDIT-08**: GM can drag a door along a wall in the editor preview, writing its fixed position

### Blender-authored ships

- [x] **BLND-01**: GM can import a deckplan into a `ship.blend` and re-import later without losing the hand-edited hull or props
- [x] **BLND-02**: Exporting a `ship.blend` produces `model.glb` and writes room/door/hull geometry back into `deckplan.yaml`, leaving names, descriptions, POIs and comments untouched
- [ ] **BLND-03**: A ship with `model.glb` shows the Blender hull, props and outlines while rooms and doors still come from the YAML
- [ ] **BLND-04**: GM sees a warning when `model.glb` is out of date with `deckplan.yaml`
- [x] **BLND-05**: A Blender build with validation errors fails loudly instead of producing a broken model

### Scatter props

- [ ] **PROP-01**: GM can place props (chairs, consoles, computers, …) in Blender and they appear in the 3D view in their room
- [ ] **PROP-02**: Players only see props in revealed rooms
- [ ] **PROP-03**: A ship with a few hundred props stays smooth on a phone

### Build outside the repo

- [ ] **SKIL-01**: GM can build a ship from a janus-skills install (Blender installed, no janus-console checkout) on Windows, macOS or Linux
- [ ] **SKIL-02**: A `/janus-build-ship` skill pulls the deckplan from the server, builds, renders a preview, uploads `.glb`/`.blend` and writes the YAML back
- [ ] **SKIL-03**: The server accepts a `.glb`/`.blend` upload into `data/ships/<slug>/` with a size cap and file-type check; the `.blend` is never served publicly
- [ ] **SKIL-04**: `.glb` models are served gzip-compressed
- [ ] **SKIL-05**: The Blender scripts sync from janus-console to janus-skills automatically, like the schema docs

### Retire 2D

- [ ] **RETR-01**: The 2D/iso SVG renderer and the hologram toggle are removed; nothing depends on them
- [ ] **RETR-02**: A deckplan's `default_view` maps onto 3D camera presets; schema docs updated

## Future Requirements

- **TOKN-F1**: Stand-up figure tokens
- **VIEW-F1**: Exploded-view slider for multi-deck ships
- **VIEW-F2**: Camera glides to a selected room
- **PROP-F1**: Consoles glow from YAML state
- **BLND-F1**: Create and reshape rooms in Blender (topology authored in Blender)
- **SEC-F1**: Server-side per-viewer fog filtering (players receive only revealed geometry)
- **SEC-F2**: Upload token for model/image/SVG uploads
- **PERF-F1**: Mesh compression (Draco/meshopt) if models grow large

## Out of Scope

| Feature | Reason |
|---------|--------|
| Per-token line of sight | Fragile in 3D; Mothership is theater-of-mind |
| Player-controlled tokens or camera | GM-controlled paradigm (existing decision) |
| Auto-rotate / free-fly camera | Disorienting at the table; GM-broadcast camera only |
| Procedural auto-furnishing | Props are placed deliberately in Blender |
| v3.0 tech debt (AR-35-01 auth, Phase 34/36 review warnings) | Separate cleanup to keep v4.0 focused on 3D |
| Relative (`along`) door placement | Removed in v4.0; fixed positions are what Inkscape and Blender produce |
| Blender in the Docker image | Build runs on the GM's machine via janus-skills; keeps the server image small |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| DOOR-01 | Phase 37 | Complete |
| DOOR-02 | Phase 37 | Complete |
| DOOR-03 | Phase 37 | Complete |
| DOOR-04 | Phase 37 | Complete |
| DOOR-05 | Phase 37 | Complete |
| GEN-01 | Phase 38 | Complete |
| GEN-02 | Phase 38 | Complete |
| GEN-03 | Phase 43 | Complete |
| GEN-04 | Phase 38 | Complete |
| GEN-05 | Phase 44 | Pending |
| DET-04 | Phase 39 | Complete |
| VIEW-01 | Phase 39 | Complete |
| VIEW-02 | Phase 39 | Complete |
| VIEW-03 | Phase 39 | Complete |
| VIEW-04 | Phase 39 | Complete |
| VIEW-05 | Phase 39 | Complete |
| VIEW-06 | Phase 40 | Complete |
| VIEW-07 | Phase 40 | Complete |
| VIEW-08 | Phase 39 | Complete |
| VIEW-09 | Phase 40 | Complete |
| TOKN-08 | Phase 40 | Complete |
| TOKN-09 | Phase 40 | Complete |
| SURF-01 | Phase 41 | Complete |
| SURF-02 | Phase 41 | Complete |
| SURF-03 | Phase 41 | Complete |
| SURF-04 | Phase 41 | Complete |
| EDIT-07 | Phase 42 | Complete |
| EDIT-08 | Phase 42 | Complete |
| BLND-01 | Phase 43 | Complete |
| BLND-02 | Phase 43 | Complete |
| BLND-03 | Phase 44 | Pending |
| BLND-04 | Phase 44 | Pending |
| BLND-05 | Phase 43 | Complete |
| PROP-01 | Phase 45 | Pending |
| PROP-02 | Phase 45 | Pending |
| PROP-03 | Phase 45 | Pending |
| SKIL-01 | Phase 46 | Pending |
| SKIL-02 | Phase 46 | Pending |
| SKIL-03 | Phase 44 | Pending |
| SKIL-04 | Phase 44 | Pending |
| SKIL-05 | Phase 46 | Pending |
| RETR-01 | Phase 47 | Pending |
| RETR-02 | Phase 47 | Pending |

**Coverage:**
- v4.0 requirements: 43 total
- Mapped to phases: 43 (Phases 37–47)
- Unmapped: 0

---
*Requirements defined: 2026-12-01*
*Last updated: 2026-12-01 after roadmap creation (traceability filled)*
