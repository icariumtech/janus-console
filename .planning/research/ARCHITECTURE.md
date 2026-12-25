# Architecture Research: v4.0 3D Ships & Encounters

**Domain:** Existing full-stack GM console (Django 5.2 + React 19 / R3F 9 / Three r182), subsequent milestone. This is integration design, not greenfield.
**Researched:** 2026-12-01
**Confidence:** HIGH for codebase facts (read from source, cited by path). MEDIUM for three.js and glTF API behaviour (checked against three r182 source and the Khronos GLB layout; re-verify at implementation). No new library choices are made here except where named.

---

## Executive Summary

The 3D work plugs into four existing seams: the **payload** (fog-filtered deck JSON over SSE and REST), the **pure geometry modules** (`roomGeometry`, `polygon2d`, `hullNormalizer`, `shaftRules`, `scheduleReveal`, `viewOrientation` enums), the **hologram renderer** (`ShipHologram` + `hologramStyle`, which already reads glTF extras into a style), and the **editor's surgical-edit builders** (`deckplanYamlEdits.ts`). The 2D SVG renderer keeps working until a 3D replacement reaches parity; nothing in the 2D path is deleted until the last phase.

Decisions this document recommends:

1. **Split authority, not renderers.** Anything the game logic can reference (rooms, corridors, doors, deck floors, POIs, shafts, tokens, visibility) comes from the **payload / YAML** and is built by an in-browser **generator**. The `.glb` contributes **appearance-only enrichment** (3D hull shape, engines, props, panel-line outlines). When the glb is current, its rooms and the generator's rooms are identical by construction, because the Blender write-back makes YAML geometry equal to glb geometry at export time.
2. **One scene contract.** A single TypeScript module defines node types, `userData` keys (the existing glTF-extras vocabulary, extended), the grid-to-world transform, and the deck height formula. The glb adapter and the generator both emit nodes of this shape, so `hologramStyle` and the fog predicates (`isRevealed`, `doorVisibility`, shaft rules) are the one styling and visibility path.
3. **Fog stays where it is.** Active-deck fog is client-side today (the player payload carries every room of the active deck). The 3D view keeps that model. The glb is publicly served from `/data/`, which is an accepted-risk extension of AR-35-01, not a new boundary. Keep POI descriptions and statuses out of the glb.
4. **Overlays are payload-driven, not geometry-driven.** Tokens, POIs, vents and shafts are placed from payload data in grid coordinates through the shared transform. Shafts are ship-level static columns (not inside deck groups). Deck switching becomes a camera focus plus opacity crossfade, not a GSAP stack slide, which removes the shaft-to-slide binding entirely.
5. **Picking is a ray against a deck plane, and everything after that is grid math.** Hit testing (room, door, POI, empty cell) is pure and unit-testable without WebGL. Edits go through the existing Monaco-agnostic builders, plus one new door-position builder.
6. **Write-back is a Node-side, comment-preserving CST patch** using the same mechanism as the editor, restricted to an explicit geometry-only key set. It is not a YAML reserialise. The export stamps a canonical geometry fingerprint into the glb; the server recomputes it from YAML and rejects mismatches.
7. **Uploads go to one multipart endpoint with optimistic concurrency.** `base_sha` guards the deckplan write, the server verifies the stamp, and `.blend` files are never served from `/data/`. `If-Match` is added to the existing data `PUT` so Monaco saves and Blender write-backs cannot silently clobber each other.
8. **Distribution needs the normalizers without Vite.** `deckplan_to_json.mjs` currently loads the app's TypeScript through Vite SSR. The toolkit needs a bundled scene-spec module built by esbuild in CI. Sync the toolkit as a directory tree (not `schema-*.md`) and add an installer path plus a `/janus-build-ship` skill.
9. **Door simplification is the first dependency.** Fixed-position doors make the generator's door geometry, the write-back's door fields and door dragging deterministic. Do it first, and convert `along` doors surgically.

---

## Current Architecture: What v4.0 Plugs Into

```
deckplan.yaml ──► DataLoader.load_deckplan ──► PayloadBuilder (fog, ghosts, shaft filters)
   (data/)            (mtime-keyed cache)          │
                                                   ├─ SSE activeview / GET /api/encounter-map/<slug>/ (public)
                                                   │         │
                                                   │         ▼
                                                   │   EncounterMapDisplay ──► EncounterMapRenderer (SVG, 1482 LOC)
                                                   │         │                    └─ renderer/* layers, geometry/*
                                                   │         └─ (encounter_hologram) ──► ShipHologram (glb)
                                                   │
                                                   └─ GM bundle (useLocationMapBundle) ──► MapPreview / editor preview

deckplan.yaml ──► deckplan_to_json.mjs (Vite SSR loads doorNormalizer, hullNormalizer)
              ──► deckplan_to_blend.py ──► hull_from_profile.py ──► export_ship.py ──► model.glb ──► /data/*.glb (public)
```

Facts that constrain the design (all verified in source):

| # | Fact | Where | Consequence |
|---|------|-------|-------------|
| F1 | Active-deck payload carries all rooms; only shaft POIs are withheld by visibility. Ghosts are server-filtered. | `core/payload_builder.py` (`current_deck`, `adjacent_decks`) | Client-side fog for the active deck. The 3D view must keep the same predicate. |
| F2 | `/data/<path>` serves any `.glb` without auth. `api/encounter-map/<slug>/` is public. | `core/urls.py`, `core/views/campaign.py` (`_ALLOWED_MODEL_TYPES`), `core/views/encounter.py` | A glb exposes all decks' geometry and room ids to anyone on the network. Same class as AR-35-01. |
| F3 | Players' location encounter view is **replaced** by the hologram when `encounter_hologram` is on (no tokens, POIs, vents, shafts, deck switch). | `src/components/domain/encounter/EncounterView.tsx` (lines ~224-237) | The 3D encounter must reach full parity before the hologram can be the default. |
| F4 | Blender ignores deck `rotation` (2D honours it). The hologram draws rotated decks unrotated. | `tools/blender/deckplan_to_blend.py` (only `rotation` use is door angle) | **Existing inconsistency.** The contract must define deck rotation once and both producers must apply it. |
| F5 | `model.yaml` (`deck_spacing`, `hull_profile`, `engines`) is read only by `ship.sh`, never by the app. | `docs/schemas/schema-ships.md` P-rules, `deckplan_to_blend.py` | A browser generator needs these values. Expose them in the location payload. |
| F6 | Deck floor Z is `(level - LEVEL0) * DECK_SPACING`, default 3.2. Grid to Blender is `(x - CX, -(y - CY))`. | `deckplan_to_blend.py` lines 46, 57-63 | Both producers must use these exact formulas (see section 1.3). |
| F7 | `hologramStyle.styleFor` returns `null` for unknown `janus_type` (node hidden). `isRevealed` returns true when a node has no room ids. | `src/components/domain/hologram/hologramStyle.ts` | New node types need explicit style cases. Props need a `room_id` or they bypass fog. |
| F8 | Door status enum drifts: `BROKEN` is in the MCP tool docs and `gm_data_mapedit.py` and in `hologramStyle`, but not in `types/encounterMap.ts` or `export_ship.py`. A BROKEN door currently breaks the Blender build. | `mcp_server.py`, `core/views/gm_data_mapedit.py`, `tools/blender/export_ship.py` | Enums must come from one module (the contract). |
| F9 | `PUT /api/gm/data/<path>` has no `If-Match`/ETag. `api_gm_upload_image` calls `uploaded.read()` (whole file in memory). `_ALLOWED_WRITE_EXTENSIONS` is `.yaml/.yml/.md` only. | `core/views/gm_data_files.py`, `core/views/gm_data_uploads.py` | Add concurrency control and a streaming binary endpoint. Do not extend the text write path to binaries. |
| F10 | `data/ships/*/model.glb` is **git-tracked**. The live campaign is on the server volume (`janus-deploy`), a separate copy from the dev repo `data/`. | `git ls-files data/ships`, `janus-deploy/compose.yml` | `ship.blend` in git bloats history. Storage and sync of the two copies is an open decision (section 12). |
| F11 | `payload_builder._add_encounter_location` calls `load_deckplan` (YAML parse) on every broadcast. | `core/payload_builder.py` | Acceptable today. Do not grow the per-broadcast payload casually. |
| F12 | Ship STATUS uses a second producer: the campaign ship deck via `ShipDeckData` / `_get_ship_deck`, not the location payload. | `src/components/domain/dashboard/sections/StatusSection.tsx` (`EncounterMapDisplay` with `slug: 'campaign_ship'`) | The scene model needs two producers that emit the same deck-map shape. |
| F13 | The 2D renderer, `ShipHologram` and the Blender pipeline all re-derive room geometry from YAML independently (three implementations). | `geometry/roomGeometry.ts`, `deckplan_to_blend.py` (`slab_bm`, `room_mesh`), `ShipHologram` | Consolidate the grid-space derivation in the pure layer; Blender keeps its own bpy builder but is validated against the same golden fixtures. |

---

## 1. The Scene Contract (single graph for glb and generator)

### 1.1 Authority split (the principle that makes two producers safe)

| Concern | Authority | Built by | Rationale |
|---|---|---|---|
| Rooms, corridors, door slots, deck floors (anything with a `room_id`/`door_id`/`deck_id` the game uses) | YAML / payload | **Generator** always | Gameplay correctness must not depend on whether a glb is current. |
| Hull 3D shape, engines, engine glow, panel-line `outline` lines, props | glb | **glb adapter**; generator provides a fallback hull only | Appearance-only. Hand-modelled in Blender. Staleness affects appearance only. |
| Tokens, POIs, vents, shafts, door status, room visibility | Payload (SSE / REST) | Overlay layers | Runtime or fog state. Never stored in the glb. |

Consequence: when the glb is stale (YAML edited since the last export), rooms and doors are still correct, and only hull and props are out of date. The stale warning then has a precise meaning.

Write-back closes the loop: after an export and write-back, YAML geometry equals glb geometry, so the generator and glb agree for rooms and doors by construction. A golden test should assert this on `somnus`, `cronus`, `demeter` and `patrol_gunboat`.

### 1.2 Node vocabulary and `userData`

The existing vocabulary (from `export_ship.py`, `holo_lib.py` and `hologramStyle.ts`) is kept. Additions are marked **new**.

| `janus_type` | Node | `userData` keys | Source |
|---|---|---|---|
| `ship` | root | `slug`, `decks` (ids bottom to top), `janus_format`, `janus_geometry_fingerprint` **(new)** | glb (stamp); generator writes `decks` |
| `deck` | group per deck | `deck_id`, `level`, `floor_z`, `rotation` **(new: explicit)** | both |
| `deck_floor` | slab | `deck_id`, `outline` `{polygons, holes}` | generator |
| `room` / `corridor` | slab per room | `room_id`, `deck_id`, `accent`, `outline` `{polygon, holes}` | generator |
| `door` | door panel | `door_id`, `deck_id`, `rooms` ("a,b"), `door_type`, `door_status`, `x`, `y`, `angle`, `width` | generator |
| `hull` | ship hull | none, or `outline` | glb (fallback: generator) |
| `engine`, `engine_glow` | pods | `name`, `accent` | glb |
| `outline` | LINES node | `edge_style`, `edge_angle` | glb |
| `prop` **(new)** | furniture / consoles | `deck_id`, **`room_id` (required for fog)**, `kind` | glb |
| `vent` **(new)** | vent run | `vent_id`, `deck_id`, `points` | generator (payload) |
| `poi` **(new)** | POI marker | `poi_id`, `deck_id`, `room_id`, `icon`, `shaft` | generator (payload) |

Rules:

- `styleFor` must gain explicit cases for `prop`, `vent`, `poi`. Its current `default: return null` silently hides unknown types.
- `roomsOf` must return `[room_id]` for `prop`, or props bypass the fog predicate (F7).
- Door and room status colours stay in `hologramStyle`. The door-status enum is defined once, in the contract module, and is consumed by the TS type, the MCP docs, the mapedit validator and the Blender exporter (F8).

### 1.3 Transform and height (load-bearing; the only place these are defined)

```ts
// scene/contract.ts: the only definition of grid <-> world
// Three is Y-up. Blender (X, -(y - CY), Z) exports to glTF (X, Z, -Y), so the same
// mapping holds for both producers: grid (x, y) -> world (x - cx, height, y - cy).
export function gridToWorld(x: number, y: number, c: { cx: number; cy: number }): [number, number] {
  return [x - c.cx, y - c.cy];          // [X, Z]; Y is the deck floor height
}
export function worldToGrid(X: number, Z: number, c: { cx: number; cy: number }): [number, number] {
  return [X + c.cx, Z + c.cy];          // inverse, used by picking
}
export function deckFloorY(level: number, lowestLevel: number, deckSpacing = 3.2): number {
  return (level - lowestLevel) * deckSpacing;   // same formula as deckplan_to_blend.py deck_z()
}
```

Verify at implementation: the sign of `angle` for door panels. `deckplan_to_blend.py` line 333 negates the angle because grid y is flipped. The generator must match this with a golden test.

Deck rotation (F4): apply it as a rotation of the **deck group** about the ship's grid centre. Never bake it into vertices or extras. The exporter must write the same transform on `Deck_<id>` empties (or otherwise make the glb's deck subtree rotate identically). Write-back must invert any deck transform before it reads positions. Open question: whether the shared hull rotates with a deck (section 12).

### 1.4 Where the contract lives

| File (new) | Contents | Pure? |
|---|---|---|
| `src/components/domain/ship3d/scene/contract.ts` | node types, `userData` type, transform, `deckFloorY`, style-key enums | yes |
| `scene/buildSceneModel.ts` | payload or GM-bundle deck map to `SceneModel` (rooms, doors, decks, POIs, shafts, vents, ghosts, deck order) | yes |
| `scene/glbAdapter.ts` | glTF object tree to contract nodes (replaces `extrasOf` walking in `ShipHologram`) | three only |
| `scene/generate/*.ts` | `floors.ts`, `rooms.ts` (ExtrudeGeometry from `roomGeometry` polygons), `walls.ts` (from `roomWallEdges`), `doors.ts`, `hull.ts` (from `normalizeHull`) | three only |
| `scene/merge.ts` | identity-keyed merge: enrichment from glb, geometry from generator, stale flag | pure |

Golden fixtures: `scene` output for the four shipped ships, compared against glb extras (room outlines, door x/y/angle/width) within an epsilon. Both Blender (bpy) and the generator are checked against the same fixture, not against each other's meshes.

---

## 2. Tokens, POIs, Shafts, Vents and Doors in 3D

| Element | Data source | 3D home | Gating and notes |
|---|---|---|---|
| **Rooms** | `SceneModel` rooms (generator) | `RoomsLayer3D`: slabs at `deckFloorY`, walls from `roomWallEdges` | Fog via `isRevealed` (player: hidden removed; GM: dimmed 0.25). Reveal cascade from `scheduleReveal` (pure), written to per-room opacity uniforms, no React state per frame. |
| **Doors** | `SceneModel` doors (fixed `position`) | `DoorsLayer3D`: panel of `width` in the wall gap at `(x, y)`, oriented by `angle` | Status colour via `styleFor(door_status)`. Visibility via `doorVisibility`. Click opens the existing `DoorStatusPopup`. |
| **Tokens** | `encounter_tokens` (ActiveView, per deck) | `TokenLayer3D`: billboard markers on the displayed deck at `(x, y)`, `deckFloorY + 0.05` | Runtime state, never in scene nodes. Labels via drei `Html`. `TokenPopup` anchored by projecting the world point to screen. Placement by drop: raycast to deck plane (section 4). |
| **POIs** | payload `poi` (active deck) and `adjacent_decks[].poi` (ghosts) | `PoiLayer3D` inside the deck group; icons from `EncounterIcons` rasterised to sprite textures | Same room-gating as 2D. Shaft POIs are not drawn here (see Shafts). Popups via `PoiInfoPopup` with projected anchor. |
| **Shafts** | `shaftRules.validateShafts` plus stops from `adjacent_decks[].poi`, `hidden_shaft_stops`, `shaft_continuations`, `shaft_sizes` | `ShaftLayer3D`: **child of the ship root**, not of a deck group, so columns span decks | Column footprint from `shaft_sizes` (w, h cells), vertical span from stop Ys. Continuations stop at the window edge. Hidden ends are geometry only. Static (no slide), so no per-frame binding. |
| **Vents** | deck `vents` (polylines) in payload | `VentLayer3D`: tubes at a fixed height in the deck group | GM toggle (`ventsVisible`). Anchored popup (`VentTogglePopup`). |
| **Ghost decks** | `adjacent_decks` (server-filtered for players) | Extra `DeckGroup`s at reduced opacity, raycast disabled | Replaces `GhostDeckLayer`. Only ±2 decks, as today. |
| **Details** (decorative linework) | deck `details` | **Decision** (section 12). Recommended: flat `LineSegments` at floor Y, gated by room id via `partitionDetails` | Not named in the v4.0 target list. Confirm before building. |
| **Deck switch** | `encounter_deck_id` | Camera focus to the new `deckFloorY` plus opacity crossfade, 0.7 s, reduced-motion cut | Replaces the GSAP stack slide. Keeps the user-visible behaviour and removes the shaft-binding problem. |
| **Projection / rotation** | `encounter_projection`, `encounter_rotation_offset` (unchanged SSE fields) | Camera presets: `top-down` = orthographic from above; `iso` = orbit at fixed elevation; rotation = azimuth in 90 degree steps | Wire names stay so the SSE contract and `rotate-view` endpoint are unchanged. Only interpretation changes. |

Tokens and POIs belong in the scene as children of the deck group they belong to, so they inherit the deck transform, the opacity crossfade and the ghost-deck dimming for free. Shafts are the exception, since they connect decks.

---

## 3. 2D modules: map to 3D or remove

Line counts are approximate (`wc -l`). Retirement is staged (section 10). Nothing is deleted before the last phase.

| Module (path under `src/components/domain/encounter/`) | Lines | Current role | v4.0 fate |
|---|---|---|---|
| `EncounterMapRenderer.tsx` | 1482 | 2D orchestrator (pan/zoom, popovers, layers, motion) | **DELETE** (last phase) |
| `geometry/gridProjection.ts` | 161 | Grid to SVG projection seam | **DELETE**; replaced by `gridToWorld`/`worldToGrid` |
| `geometry/mapView.ts` | 317 | SVG-space facade over projection | **DELETE** |
| `geometry/roomGeometry.ts` | 378 | Grid-space: label centroid, wall edges, door endpoints and axis | **KEEP**: generator's wall, door and label source; drop `hullPathD`-style SVG helpers |
| `geometry/viewOrientation.ts` | 102 | Closed enums, `toViewOrientation`, rotation step | **KEEP** enums and normalizers; **REPLACE** `buildProjection`/`screenRotationFor` with camera presets |
| `geometry/deckStack.ts` | 584 | Ghost layers, hull-projection stack spacing, slide tween plan | **SPLIT**: keep `stackLayers`/`ghostOpacity` (pure, reusable for ghost ordering); **DELETE** hull-projection spacing (G-35-1) and slide plan. 3D spacing = `deckSpacing`. |
| `geometry/shaftGeometry.ts` | 643 | Iso prism columns and per-frame slide frames | **DELETE**; `ShaftLayer3D` is a simple column builder |
| `geometry/shaftRules.ts` | 418 | Shaft validation, size normalisation | **KEEP** (editor warnings; server parity via golden vectors) |
| `geometry/__tests__/*` | - | 2D geometry tests | Delete with their modules; keep `shaftRules` and `roomGeometry` tests |
| `doors/doorNormalizer.ts` | 867 | Authored B-rel / B-pos to canonical `Door` (with `along`) | **SHRINK** to `doorValidator` (fixed position only, shared-edge check). Used by generator, editor warnings and Blender toolkit. |
| `doors/doorVisibility.ts` | 37 | Player door visibility | **KEEP** |
| `details/detailNormalizer.ts` | 157 | Partition details by room (gating) | **KEEP** gating rules; rendering per section 12 |
| `hull/hullNormalizer.ts` | 140 | Single validation gate for hull polygons (`normalizeHull`, `mergeHulls`) | **KEEP** (`hullPathD` is SVG-only: delete it) |
| `animation/scheduleReveal.ts` | 147 | Pure cascade ordering | **KEEP** (pure) |
| `animation/useRoomRevealAnimations.ts` | 141 | `setTimeout` plumbing, returns React state | **REWRITE** output as per-room opacity uniform writes; keep timer semantics |
| `viewTransition.ts` | 191 | Pure transition decisions (cut, fade, restore, stack) | **KEEP**, re-label intents for camera focus and fade |
| `useOrientationTransition.ts` | 179 | GSAP executor of plans, owns displayed deck | **REWRITE** as camera and opacity executor |
| `useDisplayedDeckContent.ts` | 64 | Keeps previous deck during a fade | **KEEP** if a fade remains; otherwise delete |
| `useDeckStackMotion.ts` | 260 | GSAP writes to SVG layer wrappers, shaft `onFrame` | **DELETE** (camera focus replaces stack slide) |
| `renderer/GhostDeckLayer.tsx` | 226 | Faded neighbour decks (SVG) | **DELETE**; ghosts become `DeckGroup`s |
| `renderer/RoomsLayer.tsx` | 380 | SVG room polygons, reveal classes, GM dimming | **REPLACE** by `RoomsLayer3D` |
| `renderer/DoorsLayer.tsx`, `DoorSymbol.tsx` | 92, 251 | SVG door symbols | **REPLACE** by `DoorsLayer3D`; keep popup logic |
| `renderer/PoiLayer.tsx` | 319 | SVG POI icons, popups | **REPLACE** by `PoiLayer3D`; keep `PoiInfoPopup` |
| `renderer/ShaftLayer.tsx` | 205 | SVG prisms | **DELETE**; replaced by `ShaftLayer3D` |
| `renderer/DetailsLayer.tsx` | 116 | SVG decorative linework | Per section 12 |
| `renderer/VentTogglePopup.tsx` | 63 | Popover | **KEEP** (anchor change only) |
| `renderer/mapColors.ts` | - | Palette | **KEEP** (shared with `hologramStyle`) |
| `TokenLayer.tsx`, `Token.tsx` | 398, 188 | SVG tokens and drag | **REPLACE** rendering by `TokenLayer3D`; keep `TokenPopup`, token data types |
| `EncounterIcons.ts` | 57 | Icon ids and SVG symbols | **KEEP** the id map; rasterise to sprite textures |
| `LegendPanel.tsx`, `LevelIndicator.tsx` | 177, 45 | HTML overlays | **KEEP** |
| `RoomContextMenu.tsx`, `TokenPopup.tsx` | 188, 198 | HTML popovers | **KEEP**, anchor by projection |
| `hooks/useExclusivePopover.ts` | - | One open popover | **KEEP** |
| `src/hooks/usePanZoom.ts` | - | 2D pan/zoom (used only by `MapPreview` and the renderer) | **DELETE** with them |
| `src/hooks/useTokenPlacement.ts` | - | DOM drag to grid via SVG coords | **REWRITE**: drag drop to raycast to grid |
| `src/utils/svgCoordinates.ts` | - | Screen to SVG to grid | **DELETE** (replaced by picking) |
| `src/utils/polygon2d.ts` | 199 | `pointInPolygon`, centroid, octagon | **KEEP** (picking and generator) |
| `src/components/gm/MapPreview.tsx` | 925 | GM preview, includes a legacy SVG branch | **REWRITE** as a thin wrapper over the 3D view; delete the legacy branch |
| `domain/encounter/EncounterMapDisplay.tsx` | 261 | Router (grid, multi-deck, legacy SVG, PNG) | **KEEP** as the single facade; add a `renderer` switch; delete legacy branches in the last phase |
| `gm/views/gmDeckStack.ts`, `useLocationMapBundle.ts` | 164, 160 | GM producers of ghost input and bundle | **KEEP** as producers into `buildSceneModel` |
| `gm/views/deckplan/useDeckplanModel.ts`, `deckplanYamlEdits.ts` | 386, 584 | Editor model, Monaco-agnostic CST edit builders | **KEEP**; **ADD** `buildDoorPositionEdit`; reuse for write-back (section 5) |
| `hologram/ShipHologram.tsx`, `ShipHologramView.tsx`, `hologramStyle.ts`, `holoMaterial.ts` | 171, 86, 100, 62 | glb renderer and style | **KEEP and GENERALISE**: `ShipHologram` becomes a glb source adapter under the shared scene; styles extended for new node types |

Approximate totals: about 8k lines sit on the 2D path in `domain/encounter/` plus `MapPreview`. Roughly 6k are retired. The reusable core is the pure geometry, normalizers and CST editor code.

**Parity checklist (the gate for deleting the 2D path):** room reveal cascade; GM room toggle; door status popup; token place, move and status; POI popup; vents toggle; shafts with warnings; deck switch; GM projection and rotation broadcast with player mirror; editor POI drag in top-down; click-to-jump from the editor; touch pan, zoom and orbit on phones; player views with no GM controls; SSE refresh on `data-changed`.

---

## 4. Editor picking with surgical YAML patching

Pipeline:

```
pointer on canvas
  -> raycast against per-deck pick plane (y = deckFloorY, inverse deck rotation applied)
  -> worldToGrid -> float grid point -> snap to cell
  -> resolveHit(gridPoint, SceneModel)            [pure: pointInPolygon, nearest door, POI radius]
       -> { kind: 'room' | 'door' | 'poi' | 'empty', id, cell }
  -> editor intent (drag POI, select door, click empty cell)
  -> existing Monaco-agnostic builder (TextEdit[])
  -> Monaco executeEdits (the only writer during editing)
  -> text change -> useDeckplanModel (debounced parse) -> SceneModel -> merge
```

Principles:

- **Only the plane hit is 3D.** Room, door and POI resolution is grid-space math on the same data the generator uses. It is testable in Vitest with no WebGL, and CI stays headless.
- **Builders are reused.** `buildPoiRoomMoveEdit` and `buildPositionEdit` already return `TextEdit` ranges and never call `YAML.stringify`. The door-drag path needs one new builder, `buildDoorPositionEdit`, which writes `position: {x, y, angle}` for a door (B-pos). This is only possible after door simplification (section 10, Wave 0).
- **Geometry rebuilds are keyed, not identity-based.** Each deck computes `geometryKey` (canonical string of the geometry subset; same subset as the fingerprint in section 7). The generator rebuilds only when that key changes, so typing names or POI text does not rebuild meshes. `ShipHologramView` already has this lesson: memoise, and keep props stable, to avoid `EffectComposer` rebuilds on every parent render.
- **Preview cost.** The editor preview rebuilds on every keystroke that changes geometry. Debounce the parse (existing hook) and keep the Canvas mounted. Do not remount it.
- **Writes stay in one place.** The 3D view never writes YAML. Save remains the existing data `PUT`, which gains `If-Match` (section 6).

---

## 5. Write-back: Blender to `deckplan.yaml`

### 5.1 Pipeline

```
ship.blend (master)
  -> export_ship.py: validate, read meshes (grid units, deck transform inverted)
       -> out/<slug>.geometry.json      (geometry-only, rounded, fixed keys)
       -> model.glb                     (enrichment + stamp: janus_geometry_fingerprint)
  -> writeback.mjs (Node): CST patch of deckplan.yaml using the editor's edit mechanism
       -> deckplan.yaml (geometry keys only changed; comments and layout preserved)
  -> upload (section 6): deckplan (If-Match base_sha), blend, glb (last)
```

Why Node for the patch and not Python: Blender's bundled Python has no PyYAML (a constraint already recorded in `deckplan_to_json.mjs`). The Node `yaml` library's CST is what `deckplanYamlEdits.ts` already uses for Monaco. One proven edit mechanism then serves both the editor and the Blender write-back, and it ships in the toolkit bundle (section 8).

### 5.2 Allowed keys (explicit allowlist)

| Written | Never touched |
|---|---|
| `decks[i].rooms[j]` geometry: `rects`, `polygon`, `circle`, `holes` (replace the shape group when the kind changes) | `name`, `type`, `description`, `label_offset` |
| `decks[i].doors[k]` as `position: {x, y, angle}` and `width` (B-pos form) | door `type`, `status`, `id`, `rooms` |
| `decks[i].hull`, root `hull` (outer polygons, holes) | `poi`, `vents`, `details`, `shafts`, `default_view`, `metadata`, `unit_size`, `rotation`, unknown keys |
| | all comments, key order, quoting, flow vs block style of untouched nodes |

### 5.3 Mechanism rules

- Replace **value nodes only**, using their CST ranges. A comment inside a replaced value is lost; a comment outside it survives. Test with a fixture that has comments inside rooms and doors.
- Never `YAML.stringify` the document (same rule as the editor, D-12 in the editor code).
- Unknown room id in the geometry JSON: **error**. Topology (new ids, names, POIs) stays in YAML in v4.0.
- A door that is not on a shared edge: **error** from `doorValidator` (fixed-position validator).
- Geometry JSON is produced after the deck transform is inverted (deck rotation, section 1.3). Otherwise a rotated deck writes rotated coordinates back.

### 5.4 Re-import (YAML to blend)

Direction is one-way per operation. Export and write-back go blend to YAML. Import goes YAML to blend only on first build or on explicit request.

- **Keyed merge.** Objects are identified by `janus_type` + id (`room_id`, `door_id`, `deck_id`). Existing matches have their mesh replaced. New ids are created. Geometry objects whose ids vanished are removed.
- **Never touched on re-import:** objects with `janus_type` `prop`, the hand-shaped hull (flag `janus_hull_master = 'blend'`, so a YAML hull is not imported over it), and any object the toolkit does not recognise.
- **Conflict guard.** Compare the current YAML geometry fingerprint with the stamp in the last export. If they differ, YAML was edited after the last export, so refuse to overwrite blend geometry unless forced.

### 5.5 Current pipeline caveats to fix on the way

- `export_ship.py` `G(v)` reads world positions. With deck transforms it must invert them.
- `ship.sh` is WSL-only (`wslpath`, `/mnt/c`) and resolves `REPO` relative to itself. The distributed driver cannot use either (section 8).
- Door status enum drift (F8). The exporter must accept the contract enum.

---

## 6. Upload endpoint and server-side verification

### 6.1 Endpoints

| Method and path (new) | Purpose | Notes |
|---|---|---|
| `POST /api/gm/upload-ship-model/<slug>/` (multipart) | Store `model.glb`, optional `ship.blend`, optional patched `deckplan.yaml` | Naming follows `upload-image/` and `upload-svg-map/`. Trust-network auth, as all GM endpoints. |
| `GET /api/gm/ship-blend/<slug>/` | Download the master `.blend` | GM only, `Content-Disposition: attachment`. **Not** under `/data/`. |
| `PUT /api/gm/data/<path>` (existing) | Add optional `If-Match: <sha256>` | 412 on mismatch. Backward compatible (header optional). |

Form fields for the POST: `model` (file, required); `blend` (file, optional); `deckplan` (file, optional); `base_sha` (text, required when `deckplan` is sent: sha256 of the `deckplan.yaml` the build started from).

### 6.2 Server behaviour, in order

1. Resolve `<slug>` to a directory through the loader (ships under `data/ships/<slug>/`, or the campaign ship under `data/campaign/<dir>/` whose `ship.yaml` slug matches). Validate the slug pattern and that the resolved path stays under `DATA_DIR`.
2. If `deckplan` is posted, compare `base_sha` with the current file's sha256. Mismatch: **409** (lost update).
3. Validate the glb: magic `glTF`, version 2, declared length equals the body size, JSON chunk parses, root `janus_format` is supported, `janus_geometry_fingerprint` present.
4. Compute the canonical geometry fingerprint (section 7) over the YAML that will be live (posted or current). It must equal the glb stamp. Mismatch: **422**. This is the check that makes the stale badge trustworthy.
5. Validate the `.blend` by file signature (uncompressed `BLENDER` header; also handle Blender's compressed form, confirm exact bytes at implementation).
6. Size caps per file, configurable. Stream to disk. Use Django's `TemporaryUploadedFile` and `chunks()`. Do **not** use `uploaded.read()` (F9).
7. Write order: `deckplan` (via `safe_write_yaml`, atomic) then `blend` then `glb` last, each via temp file and `os.replace`. A partial failure leaves the glb stamp mismatched, which shows as stale. It never leaves corrupt data.
8. `_announce_data_changed({'action': 'ship-model', 'slug': slug})`. This invalidates the loader cache (its fingerprint includes mtimes and sizes under `ships/`), so `model_url` gets a new `?v=` and clients re-fetch.

### 6.3 Loader and payload

- `resolve_model_url` gains `model_status`: `none | current | stale | unstamped`. Computed at cache-rebuild time from the glb JSON chunk stamp and the canonical YAML fingerprint. Cheap, and cached by the existing fingerprint.
- Consider defaulting `model:` to `model.glb` when the file exists. This removes the manual `location.yaml` step. It is a schema change to record in `schema-ships.md`.
- Expose `model.yaml` build values the generator needs (`deck_spacing`, and later `hull_profile` for the profile hull) as a small `model_settings` block in `location_data`. The app currently never reads `model.yaml` (F5).
- The `.blend` must **never** be added to `_ALLOWED_MODEL_TYPES` (public `/data/` serving).

### 6.4 Client calls

```bash
curl -s -X POST <django_url>/api/gm/upload-ship-model/<slug>/ \
  -F "model=@<path-to-model.glb>" -F "blend=@<path-to-ship.blend>" \
  -F "deckplan=@<path-to-deckplan.yaml>" \
  --form-string "base_sha=<sha256>"
```

Use `--form-string` for untrusted text values, `-F` only for files (janus-skills convention). `django_url` comes from the `get_django_url` MCP tool.

---

## 7. Canonical geometry fingerprint

**Subset hashed** (the same subset as the `geometryKey` in section 4):

- per deck: `id`, `level`, `rotation`, rooms (`id`, shape kind, `rects` or `polygon` or `circle`, `holes`), doors (`id`, `x`, `y`, `angle`, `width`, `rooms`, `type`), `hull`;
- root `hull`;
- `model.yaml` keys that shape the mesh: `deck_spacing`, `hull_profile`, `nacelles`, `engines`.

**Excluded** (non-geometry, changes must not mark the model stale): names, descriptions, POIs, vents, details, shafts, statuses, `default_view`, comments.

**Serialisation.** Sorted keys. Numbers formatted as fixed 3-decimal strings (`toFixed(3)` in JS, `format(v, '.3f')` in Python), with `-0` normalised to `0`. Never rely on JSON number formatting: Python and JavaScript disagree on float text. SHA-256 hex.

**Golden vectors.** A fixture file of input geometry and expected digests, checked by the Python server, Node (writeback and bundle) and Blender's Python (stdlib `hashlib`). This is the same pattern as the shaft validation golden vectors already in the project. A failing golden test blocks the build.

---

## 8. Distribution through janus-skills

### 8.1 Current state

- `sync-skills-schemas.yml` triggers only on `docs/schemas/**` and copies `schema-*.md` into `janus-skills/resources/`.
- `install.sh` symlinks `resources/*.md` and `skills/janus-*/` into `~/.claude/`. `install.ps1` copies and must stay ASCII-only (per the janus-skills CLAUDE.md).
- Skills `@-include` schema files from `$HOME/.claude/janus-skills/resources/`.
- The Blender toolkit is not distributed. It is repo-relative, WSL-bound and needs Vite.

### 8.2 Target

| Piece | Where | Notes |
|---|---|---|
| Toolkit source | `janus-console/tools/blender/` (scripts) | Remove `REPO`-relative paths, `wslpath`, `/mnt/c`. Add `build_ship.py` as a platform-neutral driver that takes `--base-url`, fetches inputs, runs Blender via `BLENDER` env, runs `writeback.mjs`, uploads. |
| Scene-spec bundle | built in CI by `pnpm run build:toolkit` (esbuild over `doorValidator`, `hullNormalizer`, `roomGeometry`, `polygon2d`, `deckplanYamlEdits`) | Replaces Vite SSR in `deckplan_to_json.mjs`. Output `dist/janus-scene-spec.mjs` is **generated, not committed**. |
| Sync job | new step in `sync-skills-schemas.yml` (rename to `sync-skills.yml` when it grows) | Add paths `tools/blender/**`, `src/components/domain/encounter/**` (for bundle inputs), `docs/schemas/**`. Build the bundle, then `rsync -a --delete` the toolkit into `janus-skills/blender/`, excluding `out/`, `renders/`, `__pycache__`. Write a provenance file like `_SYNCED_FROM_JANUS_CONSOLE.md`. Commit with the source sha. |
| Installer | `janus-skills/install.sh` (symlink `blender/`) and `install.ps1` (copy, ASCII only) | Install to `~/.claude/janus-skills/blender/`. |
| Skill | `janus-skills/skills/janus-build-ship/SKILL.md` (new) | `allowed-tools`: `get_django_url`, Bash. Steps: fetch inputs, build, upload. Follows the existing `janus-upload-image` pattern. |
| Skill text | `janus-add-ship`, `janus-import-deckplan`, `janus-player-ship` | Remove `along` door guidance (door simplification). Janus-skills repo edits, not synced. |
| Runtime assumptions | GM machine has Blender (5.x) and Node (for the bundle) | Node is needed only for the bundle and `writeback.mjs`. Document it in the installer output. |

### 8.3 Constraints to record

- Schema docs keep their existing sync. Toolkit sync is a separate path with the same rule: never edit the synced copy directly.
- Binary assets: `data/ships/*/model.glb` is already git-tracked (F10). Decide whether `ship.blend` is tracked (section 12). Recommendation: gitignore `ship.blend` and keep it in the server store.

---

## 9. New vs modified components (explicit)

### 9.1 Frontend

**New**

- `src/components/domain/ship3d/scene/`: `contract.ts`, `buildSceneModel.ts`, `glbAdapter.ts`, `merge.ts`, `generate/{floors,rooms,walls,doors,hull}.ts`
- `src/components/domain/ship3d/picking/resolveHit.ts` (pure), `pickPlane.ts` (raycast helper)
- `src/components/domain/ship3d/EncounterScene3D.tsx` (Canvas, camera modes, GM and player props, same props as `EncounterMapDisplay`)
- `CameraRig.tsx` (top-down ortho, iso orbit, azimuth steps, focus tween), `DeckGroup.tsx` (per-deck group, opacity, ghost mode)
- `RoomsLayer3D.tsx`, `DoorsLayer3D.tsx`, `PoiLayer3D.tsx`, `ShaftLayer3D.tsx`, `VentLayer3D.tsx`, `TokenLayer3D.tsx`
- `useRevealUniforms.ts` (scheduleReveal output to uniforms), `ModelStatusBadge.tsx` (none, stale, unstamped)
- `deckplan/useDeckplanPicking.ts`, `buildDoorPositionEdit` in `deckplanYamlEdits.ts`

**Modified**

- `domain/encounter/EncounterMapDisplay.tsx`: add `renderer: '2d' | '3d'` routing; becomes the single facade for all surfaces.
- `domain/encounter/EncounterView.tsx`, `gm/views/EncounterView.tsx`: replace the hologram-vs-2D toggle with the renderer switch during transition.
- `domain/hologram/ShipHologram.tsx`: becomes a glb source adapter; uses `glbAdapter`.
- `domain/hologram/hologramStyle.ts`: cases for `prop`, `vent`, `poi`; `roomsOf` for `prop`; import enums from `contract.ts` (fixes F8).
- `domain/encounter/doors/doorNormalizer.ts` to `doorValidator.ts` (fixed position only).
- `domain/encounter/animation/useRoomRevealAnimations.ts`: output to uniforms.
- `domain/encounter/geometry/viewOrientation.ts`: replace projection builders with camera presets; keep enums.
- `domain/encounter/geometry/deckStack.ts`: split (keep ordering, delete hull-projection spacing).
- `types/encounterMap.ts`: remove `along` from `AuthoredDoorRel`; make door status a single union that includes `BROKEN` (or remove it everywhere; decide once).
- `domain/dashboard/sections/StatusSection.tsx`, `domain/dashboard/BridgeView.tsx`, `gm/views/BridgeView.tsx`: consumers, unchanged props, renderer switch.
- `gm/MapPreview.tsx`, `gm/views/deckplan/DeckplanPreviewPane.tsx`: consumers; `MapPreview` becomes thin.
- `gm/views/deckplan/useDeckplanModel.ts`: expose `geometryKey` per deck.
- `hooks/useTokenPlacement.ts`: raycast drop.
- `types/gmConsole.ts`, `services/encounterApi.ts`: `model_status`, `model_settings`, renderer setter (if the broadcast toggle is used).

**Deleted** (last phase only): everything listed as DELETE in section 3.

### 9.2 Backend (Django)

**New**

- `core/ship_fingerprint.py`: canonical geometry fingerprint (section 7).
- `core/glb_header.py`: read the glTF header and JSON chunk (stamp and `janus_format`).
- `core/views/ship_model.py`: `upload_ship_model`, `get_ship_blend`.
- `core/tests/fixtures/ship_fingerprint_vectors.json` and tests.

**Modified**

- `core/urls.py`, `core/views/__init__.py`: new routes.
- `core/data_loader.py`: `resolve_model_url` adds `model_status`; `model_settings` from `model.yaml`; optional `model` default.
- `core/views/gm_data_files.py`: `If-Match` on `PUT`.
- `core/views/campaign.py`: no change to `_ALLOWED_MODEL_TYPES` (`.glb` only).
- `core/active_view_store.py`, `core/encounter_state.py`, `core/views/encounter.py`, `core/payload_builder.py`: only if the `encounter_renderer` broadcast flag is used (mirrors the existing `encounter_hologram` plumbing exactly).
- `core/views/gm_data_uploads.py` and `tools/svg_to_map.py`: emit fixed-position doors, not `along`.
- `mcp_server.py`: `edit_map_element` docs (door `along` removal; status enum from contract). No binary tools.
- `docs/schemas/schema-encounters.md`, `schema-ships.md` (`model_status`, stamp, `prop`/`vent`/`poi` node rules, `model` default), `schema-janus-context.md` (`along` removal).

**Unchanged (intentionally):** `core/encounter_shafts.py`, `core/encounter_utils.py` (fog and ghost filtering are the trust logic; the 3D view consumes their output as-is).

### 9.3 Blender toolkit

**New:** `writeback.mjs`, `build_ship.py` (platform-neutral driver), `geometry.json` emitter in `export_ship.py`, keyed-merge in `deckplan_to_blend.py`, `dist/` bundle build script (`scripts/build-toolkit.mjs`), golden vector fixtures.

**Modified:** `deckplan_to_json.mjs` (bundle import instead of Vite SSR), `export_ship.py` (deck transform inverse, `prop` nodes with `room_id`, stamp, `BROKEN` accepted, `janus_hull_master`), `holo_lib.py` (paths), `ship.sh` (kept for the repo workflow, delegates to the same steps).

**Unchanged:** `hull_from_profile.py` (Blender-side profile hull stays authoritative for the `.blend` path). A TypeScript port is needed only for the generator's profile hull, and can be deferred.

### 9.4 janus-skills and janus-console CI

**New:** `janus-skills/blender/` (synced), `skills/janus-build-ship/SKILL.md`, provenance file, `janus-console/.github/workflows/` job step.

**Modified:** `install.sh`, `install.ps1`, three skill files (door `along` text), `janus-console/.github/workflows/sync-skills-schemas.yml` (paths and steps).

---

## 10. Suggested build order (respecting dependencies)

The 2D renderer stays the default and fully working throughout. `EncounterMapDisplay` is the single switch point, and the 3D path is added behind a flag (per-GM broadcast field, mirroring `encounter_hologram`, or a local preference for the editor).

| Wave | Work | Depends on | Unblocks | Parallel with |
|---|---|---|---|---|
| **0. Decisions and fixtures** | Freeze the scene contract (1.2, 1.3), the geometry subset and fingerprint spec (7), fog stance (section 12), the enum source (F8). Create golden fixtures for `somnus`, `cronus`, `demeter`, `patrol_gunboat`. | none | everything | - |
| **1. Fixed-position doors** | `doorValidator` (fixed only), surgical `along`-to-`position` conversion of existing YAML, `svg_to_map.py` emits `position`, schema and MCP doc updates, janus-skills text. Keep the 2D renderer reading B-pos (it already does). | 0 (enum) | generator doors, write-back doors, door drag | 2 and 6a |
| **2. Pure scene layer** | `contract.ts`, `buildSceneModel`, `merge`, `resolveHit`, `gridToWorld` and `deckFloorY`, `geometryKey`. Vitest only, no WebGL. | 0, 1 | 3, 4, 5 | 6a-6c |
| **3. Generator and glb adapter** | `generate/*` (floors, rooms, walls, doors, extruded hull), `glbAdapter`, style additions. Show a generated deck in a standalone test scene. Golden test vs glb extras. | 2 | 4 | 6a-6c |
| **4. 3D encounter view (behind flag)** | `EncounterScene3D`, `CameraRig`, `DeckGroup`, rooms and doors with fog and reveal uniforms, POI, vents, tokens, shafts, deck focus, GM controls via popups. Player view first, then GM. | 3 | 5 | 6 |
| **5. Surface migration and parity** | BridgeView, StatusSection (player), GM EncounterView, `MapPreview`, editor preview with picking and door drag (`buildDoorPositionEdit`), touch controls. Gate on the parity checklist (section 3). | 4 | 7 | - |
| **6a. Blender identity and stamp** | Keyed re-import (props and hull preserved), `prop` nodes with `room_id`, deck transform in export, `geometry.json`, stamp, `BROKEN` enum, `build_ship.py` skeleton. | 1 (fixed doors), 0 (fingerprint spec) | 6b, 6c | 2-4 |
| **6b. Write-back and server verification** | `writeback.mjs` (CST, allowlist), `core/ship_fingerprint.py`, `core/glb_header.py`, loader `model_status`, `model_settings`. Golden vectors across Python, Node, Blender. | 6a | 6c, 6d | 3-4 |
| **6c. Upload and concurrency** | `upload-ship-model`, `ship-blend` download, `If-Match` on `PUT`, streaming, size caps, `_announce_data_changed`. | 6b | 6d | 4-5 |
| **6d. Distribution** | Bundle build (esbuild, no Vite), sync job paths and rsync, installers, `janus-build-ship` skill, janus-skills text updates. | 6b, 6c, 1 | done (end-to-end on a second machine) | 5 |
| **6e. Scatter props** | Blender scatter tool in the toolkit, prop styling, room-gated visibility in 3D. | 6a, 4 | - | 5, 6d |
| **7. Retire the 2D renderer** | Delete the modules in section 3, legacy branches in `EncounterMapDisplay` and `MapPreview`, `usePanZoom`, `svgCoordinates`, `encounter_hologram` toggle (replaced by the renderer switch), tests. | 5 complete, parity checklist green | - | - |

Critical path: **0 to 1 to 2 to 3 to 4 to 5 to 7**. The Blender track (6a to 6d) runs in parallel with 2 to 5 and joins at 6d. The 2D renderer is only deleted in Wave 7, so every earlier wave can ship and be reverted independently.

Why this order: door simplification must precede the generator and write-back, otherwise door geometry is defined twice. The pure layer must precede any WebGL work so the rules are tested headless. The 3D encounter must reach parity before the hologram can replace the 2D map for players (F3). The stamp and fingerprint must exist before the upload endpoint can verify anything.

---

## 11. Existing defects and pitfalls the milestone should fix on the way

| # | Issue | Evidence | Fix in |
|---|---|---|---|
| P1 | Deck `rotation` ignored by the Blender path; hologram disagrees with 2D | F4 | Wave 6a (contract 1.3) |
| P2 | `BROKEN` door status rejected by Blender exporter, accepted by MCP and mapedit, absent from TS type | F8 | Wave 0 (single enum) |
| P3 | Props without `room_id` would be always visible (bypass fog) and unknown types are hidden silently | F7 | Wave 3 and 6a |
| P4 | `model.yaml` values are invisible to the app | F5 | Wave 6b (`model_settings`) |
| P5 | `uploaded.read()` loads whole uploads into memory | F9 | Wave 6c |
| P6 | Data `PUT` has no concurrency control; Monaco and write-back can clobber each other | F9 | Wave 6c (`If-Match`) |
| P7 | Public glb and `/api/encounter-map/` expose all decks and room ids | F2 | Section 12 decision |
| P8 | `load_deckplan` per broadcast | F11 | Watch; do not add per-broadcast fields without measuring |
| P9 | Three independent room-geometry derivations (2D, Blender, generator) | F13 | Golden fixtures (Wave 0) and the shared pure layer |
| P10 | Hologram path and encounter path disagree on which data source feeds the scene (glb vs payload) | F1, F3 | Section 1.1 authority split |
| P11 | Re-mounting a Canvas on every parent render causes visible hitches (EffectComposer) | `ShipHologramView` comment | Memoise; stable props; keep the Canvas mounted in the editor |
| P12 | Mobile: top-down pan and pinch are currently provided by `usePanZoom` (2D) only | `src/hooks/usePanZoom.ts` | Wave 5 touch controls |

---

## 12. Open decisions for the roadmap

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | **Fog stance:** glb and active-deck payload are public | Accept for v4.0 and record it as an extension of AR-35-01. Keep POI descriptions, statuses and shaft-hidden ends out of the glb. | Same trust model as today. Stopping it means per-deck glbs or a fog-filtered scene per viewer, which is a larger change. |
| D2 | **Deck switch:** keep the GSAP stack slide or switch to camera focus | Camera focus plus crossfade. | Removes shaft-to-slide binding and the hull-projection spacing; the user-visible behaviour is kept. |
| D3 | **Details linework (`details`) in 3D** | Keep as flat lines gated by room, or drop it for v4.0. Decide before Wave 4. | Not in the v4.0 target list. |
| D4 | **Deck rotation in 3D** (F4) | Group rotation about the ship grid centre; exporter writes it on `Deck_<id>`. Confirm whether the shared hull rotates with a deck. | Matches the 2D behaviour and keeps the write-back inverse simple. |
| D5 | **`ship.blend` storage** | Server store, gitignored in the repo. Git tracks only `model.glb`, as today. | Binary master bloats git history (F10). |
| D6 | **Two data copies** (dev repo `data/` and server volume) | The write-back target is the server copy. Define how the git copy is refreshed (pull or export). | Otherwise the stamp and YAML drift between copies. |
| D7 | **New rooms created in Blender** | Not in v4.0: topology is authored in YAML. Blender edits shape for existing ids. | Keeps IDs, names and POIs in one authority. |
| D8 | **Renderer switch mechanism** | Per-GM broadcast field `encounter_renderer` ('2d' or '3d'), mirroring `encounter_hologram`, removed in Wave 7. | Lets the GM flip live without a deploy, and keeps the 2D path intact. |
| D9 | **`model:` default** | Default to `model.glb` when present. | Removes a manual step and a source of stale-badge confusion. |
| D10 | **Blender-side enum and `rotation` consistency** | Single contract module generates or shares the enum lists. | F8, F4. |
| D11 | **Upload size caps and blend validation depth** | Caps per file in settings; signature checks only (no full parse). | Keeps the server dumb and fast; the GM's Blender is the real validator. |
| D12 | **Profile hull in the browser** | Defer the TypeScript port of `hull_from_profile`; generator uses extruded footprint first. | Enrichment, not gameplay. The glb covers the authored look. |

---

## Sources

**Codebase (read directly; paths relative to the repo root):**

- `.planning/PROJECT.md`, `.planning/codebase/ARCHITECTURE.md` (note: its own header marks it stale; used only for orientation), `tools/blender/README.md`
- `core/payload_builder.py`, `core/encounter_shafts.py`, `core/encounter_utils.py`, `core/data_loader.py` (`resolve_model_url`, `load_deckplan`, `_locations_source_fingerprint`), `core/urls.py`, `core/views/campaign.py` (`serve_data_file`, `_ALLOWED_MODEL_TYPES`), `core/views/encounter.py` (`api_encounter_map_data`), `core/views/gm_data_files.py` (`safe_write_yaml`, `api_gm_data_file`, `_announce_data_changed`), `core/views/gm_data_uploads.py` (`api_gm_upload_image`), `core/views/gm_data_mapedit.py`, `mcp_server.py`
- `src/components/domain/encounter/EncounterMapDisplay.tsx`, `EncounterMapRenderer.tsx`, `EncounterView.tsx`, `geometry/*.ts`, `doors/doorNormalizer.ts`, `hull/hullNormalizer.ts`, `animation/*.ts`, `renderer/*.tsx`, `useDeckStackMotion.ts`, `viewTransition.ts`
- `src/components/domain/hologram/ShipHologram.tsx`, `ShipHologramView.tsx`, `hologramStyle.ts`
- `src/components/gm/MapPreview.tsx`, `gm/views/deckplan/useDeckplanModel.ts`, `deckplan/deckplanYamlEdits.ts`, `gm/views/gmDeckStack.ts`, `gm/views/useLocationMapBundle.ts`
- `src/components/domain/dashboard/sections/StatusSection.tsx`, `src/hooks/usePanZoom.ts`, `src/utils/polygon2d.ts`, `src/types/encounterMap.ts`
- `tools/blender/deckplan_to_json.mjs`, `deckplan_to_blend.py` (`deck_z`, `P`, `DECK_SPACING`), `export_ship.py` (`DOOR_STATUSES`, `G`), `ship.sh`, `holo_lib.py` (`MASTER_FORMAT`)
- `tools/svg_to_map.py` (emits `along`)
- `docs/schemas/schema-ships.md` (model.yaml rules), `.github/workflows/sync-skills-schemas.yml`
- `/home/gjohnson/src/janus-skills`: `install.sh`, `CLAUDE.md`, `resources/_SYNCED_FROM_JANUS_CONSOLE.md`, `skills/janus-upload-image/SKILL.md`
- `/home/gjohnson/src/janus-deploy/compose.yml` (shared `./data` volume between app and MCP containers)
- `git ls-files data/ships` (model.glb is tracked)

**External (MEDIUM or LOW; verify at implementation):**

- three.js r182 `examples/jsm/loaders/GLTFLoader.js` (raw GitHub source, read via WebFetch; `assignExtrasToUserData`; mode 1 gives `LineSegments`, mode 3 `Line`, mode 2 `LineLoop`). Confidence tier from the classifier: LOW (summarised fetch). The repo's `ShipHologram` already depends on this behaviour in production, which corroborates it.
- three.js r182 `src/geometries/ExtrudeGeometry.js` (raw GitHub source via WebFetch): holes triangulated with the contour via `ShapeUtils.triangulateShape`; contour forced clockwise; `curveSegments` default 12. Tier LOW; verify against source in the generator spike.
- glTF 2.0 GLB container (Khronos spec as summarised in search results): 12-byte header (`glTF` magic 0x46546C67, version 2, total length), chunks of (length, type, data); JSON chunk type 0x4E4F534A first; optional BIN chunk 0x004E4942. Tier MEDIUM.
- Blender `.blend` signature and compressed-file form: not verified in this pass; flagged in section 6.2 for confirmation at implementation.

---
*Architecture research for: v4.0 3D Ships & Encounters (subsequent milestone)*
*Researched: 2026-12-01*
