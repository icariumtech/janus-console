# Mothership GM Terminal

## What This Is

A retro-futuristic game master tool for running Mothership RPG campaigns. Full-stack web app (Django + React/TypeScript) that serves as an interactive command center with atmospheric CRT-styled interfaces, 3D galaxy maps, grid-based encounter maps with token tracking, top-down/isometric deckplans with stacked decks and shafts, an in-browser deckplan editor, CHARON AI terminal, NPC portrait overlays, real-time SSE state push, and a structured campaign data system.

## Core Value

Give the GM a single tool that enhances the tabletop experience with atmospheric digital interfaces — maps, messaging, and information displays — without interrupting gameplay flow.

## Current State

**Shipped:** v1.0 MVP (2026-05-07) · v2.0 AI Tooling (2026-06-12) · v3.0 Better Deckplans (2026-12-01) · **Current:** v4.0 3D Ships & Encounters

- Phases 1–36 complete · v3.0 archived 2026-12-01
- ~52k LOC first-party source excluding tests (~63k with tests; TypeScript + Python) + standalone `janus-skills` repo (10 Claude Code skills, schema resources, install.sh)
- Tech stack: Django 5.2.7, React 19, TypeScript, Vite 5.4, React Three Fiber 9.0, Zustand, GSAP, Ant Design 6.1
- Data: YAML/Markdown files, flat location directory, per-entity character files; `deckplan.yaml` is the sole map format
- Deployed: Docker image on GHCR, docker-compose homelab deploy (icarium), MCP server on port 8001

Key systems shipped in v3.0:
- Deckplan editor — live map preview under Monaco, deck selector, click-to-jump, POI drag/add as surgical text patches; legacy `map/` format removed
- Blueprint detail — per-deck (additive, multi-polygon) hulls, reveal-gated detail linework, `svg_to_map.py` details/hulls/circle rooms
- Isometric view — true 30° iso, GM-broadcast projection + 90° rotation, authored `default_view`
- Stacked deck view — ±2 ghost decks, 0.7 s GSAP slide on deck switch
- Ladder/elevator shafts — prism columns across decks with fog-aware player payload and live editor warnings

Key systems shipped in v2.0:
- Encounter renderer deepening — four-module geometry stack, canonical Door model, reveal-cascade scheduler, interaction hooks; Vitest infrastructure
- Containerization — multi-stage Docker image, external data mount, GHCR CI publish
- JANUS MCP server (FastMCP HTTP) — campaign read/write tools delegating to Django REST, plus image upload and targeted map-element editing (Phase 30)
- janus-skills repo — Claude Code skills for AI-driven campaign data management
- Map playback controls (Chronoscope) + map polish on 3D views
- GM Console file editor — Monaco-based data-directory editing with `data-changed` SSE auto-refresh on player terminals

Key systems shipped in v1.0:
- Grid-based encounter maps with wall-segment rendering and room reveal
- GM Console redesigned as view-driven architecture (ViewRail/ToolRail/SlideOutPanel)
- Real-time SSE push replacing 2s polling; ActiveView in-memory store
- Atmospheric CRT animations across all player-facing transitions
- Ship STATUS tab with dual terminal panels, reactor, and consumable resource tracking
- Encounter token system (placement, movement, status indicators)
- NPC portrait overlays on player terminal
- Flat location hierarchy with orbit map self-registration

## Current Milestone: v4.0 3D Ships & Encounters

**Goal:** Every map in JANUS becomes a 3D view: simple maps are generated in the browser from `deckplan.yaml`, detailed ships are authored in Blender (with props), and the 2D/iso SVG renderer is retired.

**Target features:**
- Door simplification: drop relative (`along`) doors; every door has a fixed position; existing maps converted; `doorNormalizer` becomes a validator
- 3D from YAML: any deckplan without a `model.glb` gets 3D floors, doors and hull generated in the browser (incl. procedural side-profile hull from `model.yaml`)
- 3D encounter view: top-down and orbit modes, tokens, room reveal/fog, door status, vents, POIs, shafts, deck switching; GM and players in sync over SSE
- All map surfaces move to 3D: BRIDGE ship map, ship STATUS tab, GM map preview, deckplan editor preview (POI drag in top-down); 2D/iso renderer deleted
- Blender-authored ships: `ship.blend` master for detailed ships; export writes `model.glb` + geometry back into `deckplan.yaml`; hand-edited hull and props survive re-imports; stale-model warning
- Scatter props: chairs, consoles, computers placed in Blender and shown in 3D
- Out-of-repo build: Blender scripts distributed via janus-skills, `/janus-build-ship` skill, upload endpoint for `.glb`/`.blend`

**Starting point:** prototype branch `feat/somnus-3d-model` (Blender pipeline + `ShipHologram` renderer + `encounter_hologram` toggle). Production-ready pieces: location-cache fingerprint, test DATA_DIR isolation, hologram toggle/`model:` field/`.glb` serving, `hologramStyle`/`holoMaterial`. Prototype pieces to rework: `tools/blender/*`, generated `model.glb` files, `model.yaml` schema, preview renders.

## Requirements

### Validated

- ✓ Multi-view terminal system (STANDBY, BRIDGE, MESSAGES, COMM_TERMINAL, ENCOUNTER, SHIP_DASHBOARD, CHARON_TERMINAL) — existing
- ✓ 3D galaxy map with star systems, nebulae, and travel routes (React Three Fiber) — existing
- ✓ 3D system map with orbiting planets, drill-down navigation — existing
- ✓ 3D orbit map with moons, orbital stations, surface markers — existing
- ✓ CHARON AI terminal with typewriter effect, inline query input — existing
- ✓ Broadcast messaging system with priority levels (LOW/NORMAL/HIGH/CRITICAL) — existing
- ✓ Communication terminals with inbox/sent, central message store — existing
- ✓ Bridge view with tabbed interface (MAP, LOGS, STATUS, CREW, CONTACTS) — existing + v1.0
- ✓ Personnel tab with crew roster and NPC directory — existing
- ✓ Retro CRT aesthetic (teal/amber palette, chamfered panels, scanline effects) — existing
- ✓ Network access for players on local network — existing
- ✓ Campaign LOGS tab — session logs with Markdown rendering — v1.0
- ✓ Ship STATUS tab — dual terminal panels over deck map, reactor + resource tracking — v1.0
- ✓ Encounter tokens — GM placement/movement, type/status indicators, SSE live updates — v1.0
- ✓ NPC portrait overlays — typewriter reveal, multi-portrait, fade-in — v1.0 (player terminal)
- ✓ Real-time SSE architecture — in-memory ActiveView store, named events, instant push — v1.0
- ✓ Grid-based encounter maps — wall-segment renderer, doors, room reveal, scanline texture — v1.0
- ✓ GM Console redesign — ViewRail/ToolRail/SlideOutPanel, full-screen maps, DISPLAY button — v1.0
- ✓ Atmospheric CRT animations — glitch transitions, overlay entrances, room reveal flicker, bridge stagger — v1.0
- ✓ Player ship deck map in BRIDGE mode + GM set-ship-location — v1.0
- ✓ Flat location hierarchy with orbit map self-registration — v1.0
- ✓ Per-entity character files (crew + NPCs) — v1.0
- ✓ DATA_DIRECTORY_GUIDE.md — documented data structure — v1.0
- ✓ Encounter renderer deepening — geometry modules, canonical Door model, reveal scheduler, interaction hooks, Vitest — v2.0
- ✓ Containerized deployment — Docker image on GHCR, external data mount, compose deploy — v2.0
- ✓ JANUS MCP server — AI read/write access to campaign YAML over HTTP — v2.0
- ✓ janus-skills — Claude Code skill library for campaign data management — v2.0
- ✓ Map playback controls (Chronoscope) + map polish — v2.0
- ✓ MCP image upload — portraits/logos/maps with conversion — v2.0
- ✓ GM Console file editor — Monaco editor + data-changed SSE refresh — v2.0
- ✓ AI targeted map editing — element resolver + find/edit_map_element MCP tools — post-v2.0 (Phase 30)
- ✓ Interactive deckplan map editor — live preview, YAML sync, POI placement — v3.0 (Phase 29)
- ✓ Per-deck hull polygons — additive merge with the shared silhouette, multi-polygon + evenodd holes — v3.0 (Phase 31)
- ✓ Map detail linework — room-interior + hull-exterior decorative linework, interior details reveal-gated via the room's own SVG reveal group — v3.0 (Phase 31)
- ✓ Isometric view — true 30° iso projection; GM-broadcast top-down/iso toggle + 90° iso rotation mirrored live on player views; authored per-location `default_view` — v3.0 (Phases 33–34)
- ✓ Stacked deck view — ±2 neighbouring decks as semi-transparent, fog-filtered, non-interactive ghosts in iso; whole-stack 0.7 s GSAP slide on deck switch, top-down fade, reduced-motion cut; non-overlapping hull-derived stack spacing — v3.0 (Phase 35)
- ✓ Circular room SVG conversion — `svg_to_map.py` emits `circle` rooms from circles/ellipses/Inkscape arcs — v3.0 (Phase 32)
- ✓ Ladder/elevator shafts — translucent iso prism columns (lit/shaded faces, dashed back edges) linking aligned `shaft:` POIs across stacked decks, occluded by the active deck's floors, riding the deck-switch slide; optional root `shafts:` sizes (≤20 cells); live SHAFT WARNINGS strip in the GM editor; player path sends only revealed shafts (hidden ends as geometry only) — v3.0 (Phase 36)
- ✓ Fixed-position doors — every door has an explicit unique `id` and fixed `position {x, y, angle}`; `along` refused on save and load (server `safe_write_yaml` gate + shared golden vectors with the TS validator); player fault screen leaks no names; repo maps converted by `manage.py convert_doors`; live icarium rollout via runbook (backlog 999.2) — v4.0 (Phase 37)

### Active

**v4.0 (this milestone)** — see `.planning/REQUIREMENTS.md`
- [ ] In-browser 3D generation from `deckplan.yaml` (floors, doors, procedural hull)
- [ ] 3D encounter view replacing the 2D/iso map (modes, tokens, fog, doors, vents, POIs, shafts, deck switching)
- [ ] All map surfaces (bridge, status, preview, editor) on the 3D view; 2D/iso renderer removed
- [ ] Blender-authored ships with write-back to `deckplan.yaml`, preserved hull/props, stale-model warning
- [ ] Scatter props from Blender in the 3D view
- [ ] Out-of-repo Blender build via janus-skills + `.glb`/`.blend` upload endpoint

**Later**
- [ ] UI audio — click sounds, transition effects, ambient atmosphere (AUDI-01..03, deferred since v1.0)
- [ ] Deckplan editor v2 — dedicated map-editor view with property/widget forms; bidirectional Monaco caret → map highlight
- [ ] Map geometry editing — room/hull polygon vertex drag; POI rename/type/icon/delete via UI

### Out of Scope

- Mobile native app — web-first, mobile responsive is enough
- Player character sheet editing — read-only for now
- Player-controlled token movement — GM-controlled paradigm; Mothership is theater-of-mind
- Animated token movement — unnecessary visual complexity for CRT aesthetic
- AI-generated NPC portraits — GM curates portrait assets
- Token editing in the deckplan editor — tokens are runtime encounter state, not map data
- Animated projection toggle — top-down↔iso stays a cut (CRT aesthetic); deck-switch slides and rotation fades are the only map tweens
- Per-map projection lock — projection is a live GM view setting; `deckplan.yaml` only authors a `default_view` applied on location change
- v3.0 tech debt in v4.0 (AR-35-01 endpoint auth, Phase 34/36 review warnings) — handled as a separate cleanup to keep v4.0 focused on 3D
- Relative (`along`) door placement — v4.0 removes it; fixed positions are what Inkscape/Blender produce and need no shared-wall solver

## Context

- Developed collaboratively between GM and Claude Code
- Tech stack: Django 5.2.7, React 19, TypeScript, Vite 5.4, React Three Fiber 9.0, Zustand, GSAP, Ant Design 6.1
- Data stored as YAML + Markdown files in structured directory hierarchy (git-friendly)
- SQLite stores only broadcast Messages (persistent); all ephemeral GM state in in-memory ActiveView store
- Campaign data: `data/` directory — `data/galaxy/` for celestial bodies, `data/locations/` for non-celestial, `data/ships/` for ships, `data/campaign/` for session/crew/NPC files; every map is a single `deckplan.yaml`
- Codebase map exists at `.planning/codebase/`
- UI follows Alien Romulus (2024) aesthetic — muted multi-color palette, monospaced fonts, angular panels
- Players access from phones/tablets at the gaming table
- Known tech debt after v3.0: two GM encounter endpoints serve full map geometry without login (accepted risk AR-35-01); open review warnings in phases 34/36; see `milestones/v3.0-MILESTONE-AUDIT.md`
- SSE broadcaster uses named events: `activeview`, `shipstatus`, `bridge` — each with dedicated `useSSE` listeners

## Constraints

- **Tech stack**: Must stay Django + React/TypeScript + R3F — significant existing investment
- **File-based data**: Campaign data must remain YAML/Markdown files, not migrated to DB
- **CRT aesthetic**: All new UI must follow the established teal/amber design system (STYLE_GUIDE.md)
- **Performance**: 3D scenes must maintain smooth framerates; new features should not compete with RAF loop
- **Mobile-friendly**: All player-facing views must work on phones/tablets

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| File-based data over DB | Git-friendly, no sync required, easy to edit manually | ✓ Good |
| React Three Fiber over imperative Three.js | Declarative, less code, unified RAF loop | ✓ Good |
| Zustand for 3D scene state | Single source of truth, no prop drilling, performant selectors | ✓ Good |
| SSE over WebSockets | Named-event fan-out, simpler than WS, sufficient for tabletop pace | ✓ Good |
| In-memory ActiveView store | Eliminates DB write bottleneck; ephemeral state doesn't need persistence | ✓ Good |
| Wall-segment algorithm for grid maps | Edge-count exclusion naturally handles L/T/U shapes; no explicit interior-edge config | ✓ Good |
| View-driven GM Console (GMViewType local state) | DISPLAY button is the only action that reaches server; no API chatter | ✓ Good |
| Flat location directory | Self-registration into orbit maps eliminates galaxy tree traversal | ✓ Good |
| Per-entity character files | Glob-based loading; better for manual editing and AI token cost | ✓ Good |
| Ant Design for layout/forms | Rapid development, consistent components | ✓ Good |
| PORT-03 design revert | NPCPortraitOverlay not needed on GM screen; toggle controls in NPC Portraits panel are sufficient | ✓ Accepted |
| api_bridge_selection intentionally public | Player terminal is the caller; player auth not yet implemented; ephemeral write-only, low risk | ✓ Accepted |
| MCP server delegates to Django REST (no direct file access) | Single write path with traversal guard + atomic YAML write; SSE broadcast for free | ✓ Good |
| janus-skills as standalone repo with symlink installer | Skills versioned independently; schema docs synced from main repo via CI | ✓ Good |
| Monaco editor for GM file editing | Full YAML/MD editing in browser; eliminates SSH round-trips during play | ✓ Good |
| Generic `data-changed` SSE event | One event covers all AI/GM data writes; player terminals re-fetch active view | ✓ Good |
| Targeted map-element edit endpoint (resolver + verbs) | AI edits one room/door/POI without rewriting deckplan.yaml; 404/409 return suggestions instead of failing | ✓ Good |
| Phase 26 shipped ad-hoc without plans | Small polish pass; formal planning overhead not justified | ✓ Accepted |
| `deckplan.yaml` as the sole map format (legacy `map/` loaders removed, Phase 29) | One file per location for the editor, MCP tools and converter; no dual-format loader paths | ✓ Good |
| Map-driven editor writes are surgical text patches, never a YAML reserialize | Preserves GM comments and formatting; save reuses the existing data PUT | ✓ Good |
| Per-deck hulls are additive, not override | Roadmap originally said a deck hull "overrides" the shared silhouette; discussion refined this so the shared outline always renders and deck hulls add geometry on top — avoids a deck hull ever hiding the ship's baseline shape | ✓ Good |
| Projection/rotation is GM-broadcast, players read-only | One shared view at the table; only the GM tactical map carries controls, editor preview uses a private local mode | ✓ Good |
| Stack step = tallest vertical slice of the union of all decks' projected hulls + 1 cell (G-35-1) | Fixed 3-unit step overlapped ghost slabs; hull-derived step is identical for every active deck and never overlaps | ✓ Good |
| Player payload carries `deck_hulls` (hull outline only, every deck) — knowing D-17 amendment | Player stack spacing must match the GM's; hull outlines reveal no room geometry | ✓ Accepted |
| Room ids unique across a location's decks; colliding ids dropped from ghosts (D-19/D-22) | Flat `encounter_room_visibility` map would otherwise apply one room's reveal state to another deck | ✓ Good |
| GM map binds to its location (slug-bound bundle, frozen during load) | Eliminated top-down flash / mixed-frame flicker on location change and the latent A→B→C stale-map race | ✓ Good |
| Shafts are a dedicated `ShaftLayer` split below/above the active deck (2026-11-29 UAT) | Columns drawn in one layer floated over the active deck; splitting lets opaque floors hide columns underneath | ✓ Good |
| Revealed shaft sends hidden ends to players as `{shaft, icon, position}` only (D-13 amendment, AR-36-04) | Column must reach its far stop to read as a shaft; no room id or name leaks | ✓ Accepted |
| Python `validate_shafts` + TS `validateShafts` held to shared golden vectors | Server and GM editor must agree on every warning byte-for-byte | ✓ Good |
| Two map tiers (v4.0): `deckplan.yaml` master for simple maps (3D generated in the browser), `ship.blend` master for detailed ships (exports `model.glb` + writes geometry back to YAML) | Inkscape/YAML stays the low-effort path; Blender gives props, hand-shaped hulls and quick visual iteration | — Pending |
| 3D view replaces the 2D/iso SVG renderer everywhere (v4.0) | One renderer to maintain; top-down mode covers the flat-map use | — Pending |
| Blender build runs on the GM's machine via janus-skills, not in the Docker image | Server image stays small; ship-building sessions want Blender on the desk anyway | — Pending |
| Doors are fixed-position only with explicit ids; `along` refused on save and load, whole deckplan refused on a structural fault (Phase 37, D-08/D-12) | One door form for Inkscape, Blender and the AI; no shared-wall solver; strictness surfaces bad data at edit time | ✓ Good |
| Live data converted by an operator runbook (backup first), never by the phase itself (Phase 37, D-18) | icarium data is outside git; a one-way rewrite needs a human with a backup | ✓ Accepted |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-02 after Phase 37*
