# Phase 38: Scene Contract and 3D Generation - Research

**Researched:** 2026-12-03
**Domain:** Browser-side 3D ship generation (three.js / React Three Fiber) from `deckplan.yaml`, behind one pure, headless-tested scene contract
**Confidence:** MEDIUM overall. HIGH for in-repo facts (read this session, quoted in the appendix). MEDIUM for the rotation and door-axis signs (derived by hand, to be pinned by golden tests). Three real conflicts in the approved UI contract need a decision before planning (see "Blocking Conflicts").

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

### Deck rotation
- **D-01:** The whole ship rotates as one. All decks share one `rotation`; the contract applies it once at the ship root, about the ship's grid centre, so decks and the hull turn together. Hull polygons and any future hull input stay in unrotated grid coordinates. The user considered this self-evident: no real map has decks pointing different ways (cronus: all four decks `rotation: 90`; somnus: its single deck `rotation: 90`). — **Reversibility:** costly — the Blender import/export (Phase 43) and the glb adapter (Phase 44) are built on the same rule.
- **D-02:** A deckplan whose decks have different `rotation` values is a **structural error**, always (not only when a hull exists). It's handled like Phase 37's structural door errors (37 D-08..D-10): the 3D map refuses to render, players see the in-character fault screen (`DeckplanFaultScreen.tsx`), and the GM sees the exact message (deck ids and their rotations) in the map preview/editor. Where it is also enforced on save follows the Phase 37 pattern (planner decides).
- **D-03:** Blender ignores `rotation` today. Phase 38 writes the rule into `contract.ts` and the schema docs. The Blender scripts adopt it in **Phase 43**, not now. No glb rebuild in this phase.

### Hull scope
- **D-04:** **The browser does not build profile hulls.** No TypeScript port of `tools/blender/hull_from_profile.py` and no nacelles in this phase or the browser at all. A traced `hull_profile` is Blender's starter block: `ship.blend` turns it into a hand-shaped hull, which reaches the browser only as `model.glb`. GEN-03 is reassigned to Phase 43 (ROADMAP/REQUIREMENTS updated in the same commit). A ship with a `hull_profile` but no glb gets the default hull (D-05). — **Reversibility:** reversible — a browser profile hull could be added later as its own phase.

### Default hull
- **D-05:** **Stacked deck shells.** For each deck, the outline is the top-level (shared) hull polygons plus that deck's own `hull` additions (pods, nacelles), honouring `polygon`, `polygons` and `holes` as the schema defines. It's raised as a wall from that deck's floor to the next deck's floor (`deck_spacing` tall for the top deck and for single-deck maps). The step shape between decks stays visible. It always wraps the floors because the outlines are drawn around them.
- **D-06:** **Side walls plus very faint top and bottom caps**, so the hull reads as closed in an orbit view but doesn't hide the rooms in a top-down view. Styling reuses `hologramStyle.ts` / `holoMaterial.ts` (translucent body plus edge lines), with no new visual language.

### Where the 3D view shows
- **D-07:** **The GM-facing 3D toggle goes away.** The end state is "all maps always in 3D" (Phase 47). Until then, 3D sits behind a **developer-only switch**, not a GM-console button, and live play stays on the 2D map. This phase replaces the GM toggle button in `EncounterView.tsx` (~L489–554, `encounter_hologram`) with that dev switch. — **Reversibility:** reversible.
- **D-08:** When a map has a `model.glb`, the 3D view keeps showing the Blender model (`ShipHologram`) as today. The browser-built ship is used for maps without one (today: `campaign/ship` and glb-less locations). There's no compare/override flag. Phase 44 merges the two (rooms/doors from YAML, looks from glb).

### Claude's Discretion
- How the dev-only switch works (URL flag, Django setting/env var, localStorage), as long as GMs and players can't see or trigger it in normal use and a developer can turn it on for the GM view and player displays together while testing.
- Whether the server keeps the `encounter_hologram` wire field internally behind the dev switch or removes it now.
- A map with no hull polygons at all gets no hull (decks and rooms only).
- How `deck_spacing` reaches the browser (research suggests a small `model_settings` block in the location payload, ARCHITECTURE.md F5) and the default when `model.yaml` is absent (3.2, matching `deckplan_to_blend.py`).
- Cap opacity, wall thickness and edge-line treatment within the hologram style.
- Plan order follows the roadmap note: pure contract layer plus Vitest goldens first (transform, deck height, rotation, node vocabulary, door-status enum, `geometryKey`, winding normalisation, circle tessellation constant, area goldens per shape kind), then the generator (floors, rooms, walls, doors), then the default hull.

### Deferred Ideas (OUT OF SCOPE)

### Input for Phase 43 (Blender) — the user's answers when the browser profile hull was still in scope
- A `hull_profile` too small for its floors (e.g. after a deckplan edit) should be **refused**, not quietly grown as `hull_from_profile.py` does today. On refusal the user chose the **fault screen** treatment. Whether Blender itself refuses was not settled; the user asked what Blender is for, which led to D-04. Re-ask in Phase 43.
- If cronus's current profile only fits because Blender grew it, **fix cronus's `model.yaml`**: write the grown station values back so today's shape is kept.
- A numeric shape test (stations within ~5 cm) was chosen for browser↔Blender parity. It's moot now that the browser doesn't build profile hulls, but useful if Phase 43 regenerates hulls.
- `engines:` (somnus) vs `nacelles:` (cronus) in `model.yaml`: unify in Phase 43.

### Other
- Compare view (show a glb ship as browser-built): not wanted now. Phase 44 merges the two.

### Reviewed Todos (not folded)
- `2026-10-14-janus-skills-default-view-authoring.md` — janus-skills prose for `default_view`/deck `rotation`. Deferred: skill authoring belongs with Phase 46/47, and D-02 (single rotation) should land in the schema first.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| GEN-01 | Any deckplan without a model shows 3D deck plates, room floors, outlines and door markers generated in the browser (rect, chamfered, polygon with holes, circle rooms) | Shape geometry reuses `roomGeometry.ts` and `polygon2d.ts`; three.js `ShapeGeometry`/`ExtrudeGeometry` handle holes and winding (verified headless, see Code Examples); circle constant 48 already shared with Blender; area goldens per shape kind |
| GEN-02 | Decks stack at their level with configurable spacing; `rotation` honoured with the whole ship rotating as one; decks with different rotations refused | `deckFloorY` formula is the Blender formula (verified); `deck_spacing` is not sent to the browser today, so a `model_settings` payload block is needed; rotation sign derived from `topDownProjection` (see Architecture Patterns); refusal reuses the Phase 37 whole-deckplan wrapper, but needs its own flag and copy |
| GEN-04 | A map without a hull profile gets a default hull from its hull polygons | `normalizeHull`/`mergeHulls` (verified) produce the outlines; holes come back unpaired and must be assigned to their containing polygon before Shape construction; wall vs cap split uses ExtrudeGeometry groups (verified) |
</phase_requirements>

## Summary

Phase 38 is mostly a pure-geometry job on top of libraries already installed. three 0.182.0, React Three Fiber 9.5.0 and drei 10.7.7 are in `node_modules`, so no package is added. The room-shape helpers (`roomChamferedPolygon`, `roomWallEdges`, `doorGridPosition`, `doorWallAxis`, `roomBBoxGrid`), `normalizeHull`/`mergeHulls`, the hologram styling (`styleFor`, `createHoloMaterial`) and `DeckplanFaultScreen` all exist and can be reused as the UI contract requires. Headless checks this session confirmed that three's extrude and shape geometry produce correct areas for holed polygons regardless of winding, and that a 48-segment circle is 0.285% under pi, inside the contract's 0.5% golden tolerance.

The risk sits at the boundary between the data and the viewer, and in three places the approved UI contract (`38-UI-SPEC.md`) contradicts itself or the current code. These need a decision before `/gsd-plan-phase` writes tasks:

1. **Mesh budget vs per-room fog.** The contract says one mesh per (deck, style key) and no geometry rebuild on visibility change, but it also says a hidden room must never produce a drawn mesh and that rooms dim per room. Those cannot all hold with merged meshes (details in Blocking Conflicts C1).
2. **Ship centre for players.** The centre is defined over every room of every deck, but the player payload carries only the current deck and its neighbours (C2).
3. **Inputs the browser cannot see today.** `deck_spacing` and room `accent` both live in `model.yaml`, which the app never reads (`docs/schemas/schema-ships.md:110`). Nothing in the payload carries them (C3, C4).

Two smaller facts change the plan. First, two real maps are glb-less and run the generator today: `data/campaign/ship` (two decks, shared hull, polygon rooms) and `data/galaxy/kepler-442/kepler-442b/base_alpha` (one deck, rect rooms, no hull). The four ships under `data/ships/` all have `model.glb` and exercise only the glb path. Circle rooms appear in no shipped map, so circle goldens need synthetic fixtures. Second, the existing `ShipHologramView` requires a `url` and calls `useGLTF`, so the generated ship needs a shared canvas shell extracted first.

**Primary recommendation:** Build the pure layer first (`contract.ts`, `buildSceneModel`, `geometryKey`, rotation and centre rules, golden tests), then the generator using the existing one-node-per-room-and-door pattern from `ShipHologram.tsx` (which keeps fog, dimming and door-status colour as uniform updates), then the default hull. Resolve C1 to C5 first, and record the chosen answers as amendments to `38-UI-SPEC.md`.

## Blocking Conflicts and Gaps (resolve before planning)

### C1. Mesh budget conflicts with per-room fog, dimming and door status (HIGH impact)

The UI contract makes three statements that cannot all hold together:

- "One mesh per (deck, style key) plus one LineSegments per (deck, style key)." (`38-UI-SPEC.md` Scene and geometry, Mesh budget)
- "Visibility and door status change material uniforms in place, with no geometry rebuild." (same section, Build and update)
- "A player display must never receive a drawn mesh for a hidden room" and "the GM sees the same room dimmed at 0.22". (Visibility gating; Copywriting-adjacent Dimming rule)

A merged mesh for a deck holds rooms that are revealed and rooms that are hidden together. Changing a uniform changes the whole mesh, not one room. Door colour by status has the same problem, because `styleFor(extras, doorStatus)` gives each door its own colour (`hologramStyle.ts:70-71`), and a merged door mesh cannot hold per-door uniforms.

Options:

| Option | What it means | Cost |
|---|---|---|
| A. One node per room and per door (recommended) | Same pattern as `ShipHologram.tsx`, which gives each node its own material and sets `mesh.visible` (`ShipHologram.tsx:125-139`). Fog, dimming and door colour stay uniform updates. | Draw calls scale with rooms and doors. Estimated about 290 for demeter and about 320 for cronus (see Data facts). Above Phase 39's roughly 150 budget, so the test must record the true number and Phase 39 must merge later. |
| B. Merged per (deck, style key) plus per-vertex attributes | Visibility and door colour become vertex attributes read by a new shader path. | Needs changes to `holoMaterial.ts`, which the contract says to reuse unchanged. Hidden geometry is hidden by alpha, not omitted. |
| C. Merged per (deck, style key), rebuilt for players when the revealed set changes | Player geometry excludes hidden rooms. | Breaks "no geometry rebuild" for players. The build key must include the revealed set, not only `geometryKey`. |

**Recommendation:** Option A now. It is the proven pattern, it is testable headless, and it gives the strongest fog guarantee (hidden rooms can be left out of the player's scene model entirely). Amend the mesh-budget line in `38-UI-SPEC.md` to "one node per room, door and deck floor, counted in a test". Leave merging to Phase 39.

### C2. Ship centre (cx, cy) cannot be computed the same way by every viewer (MEDIUM impact)

The contract defines the centre as the bounding-box centre of every room outline and every hull vertex across all decks (`38-UI-SPEC.md` Scene and geometry). The GM bundle carries all decks (`LocationMapBundle.allDecks`), so the GM can compute it. Players receive only the current deck and its neighbours in `adjacent_decks`, plus `deck_hulls` (hull outlines only) and `manifest.hull`. A player therefore cannot compute the room part of the centre for decks outside the window.

Visible impact in Phase 38 is small. A centre that differs by viewer only translates the ship, and the orbit camera fits the bounding box (`Bounds fit`), so the difference is not visible. The impact is on the contract itself: it stops being one definition, and Phase 44 must match Blender's centre anyway, since `holo_lib.py` stores `grid_center` on the glb root.

Options:
- (a) **Recommended:** the server computes `grid_center` over the whole location, with the same formula as `deckplan_to_json.mjs:115-124`, and sends two numbers in `model_settings`. The only leak is the bounding numbers of hidden rooms. Decide whether that fits the accepted risk AR-35-01, which already covers the payload.
- (b) Each viewer computes it from what they hold. Accept a per-viewer translation, and record that Phase 44 must take the glb's `grid_center`.

### C3. Room accent is authored only in model.yaml (MEDIUM impact)

Room colour accents (`amber`, `hazard`, and so on) come from `model.yaml` `accents:` (`deckplan_to_blend.py:105-106`, and schema-ships.md line 118 describes the field as "Preview colour override per room"). `GridRoom` has no accent field (`src/types/encounterMap.ts:386-396`). The contract's reserved-accent rule (rooms "whose authored accent is amber") therefore cannot be met from `deckplan.yaml`.

Options: (a) pass `accents` in `model_settings`, filtered per viewer so that hidden room ids never reach a player (adjacent ghosts already drop hidden rooms, `encounter_utils.py` `build_adjacent_decks`); or (b) every generated room gets the default `room` style, and the amber and hazard accents appear only on glb maps. Option (a) keeps the UI promise; option (b) needs a `38-UI-SPEC.md` edit.

### C4. deck_spacing is not delivered to the browser (HIGH impact for GEN-02)

`docs/schemas/schema-ships.md:110` says `model.yaml` is "Read only by `ship.sh build`, never by the app." `deck_spacing` (default 3.2, line 116) appears in no payload builder. The contract requires `deck_spacing` for every generated map, so the server must read `model.yaml` and expose a `model_settings` block. Put it next to `model_url`, which the loader already sets (`data_loader.py:322-343`), so both the GM (`activeView.location_data`) and the player payload carry it.

Read the file with `yaml.safe_load` (the loader already uses it, `data_loader.py:37`, `:75`, `:198`), resolve the path under the location directory, and apply the same containment check as `resolve_model_url` (`is_relative_to(data_root)`). Pass the raw value and let the browser validate it: the contract requires one `console.warn` and the 3.2 fallback, with no fault screen.

### C5. Mixed-rotation detection on player displays can fail open (HIGH impact for GEN-02, D-02)

The rotation of every deck reaches a player only through `deck_hulls`, which the server emits only when `adjacent` is non-empty (`payload_builder.py:227-233`). For a single-deck location nothing is needed, and the current deck's `rotation` covers it. If `build_adjacent_decks` raises, it returns `[]` (`encounter_utils.py`, `except` branch), so `deck_hulls` disappears and a multi-deck location's player display sees only one rotation. The refusal would then not fire.

Also, the existing 2D wrapper's neighbour message reads "Another deck of this deckplan has a door error" (`EncounterMapRenderer.tsx:276-277` region). A rotation fault must not reuse the `door_structure_fault` flag, because the flag would show door copy for a rotation problem.

**Recommendation:** Follow the Phase 37 mechanism (`data_loader.py:796-799`, which stamps a bare boolean on every deck). Add a separate rotation flag stamped on every deck of a mixed deckplan, so `current_deck` carries it to players. Give it its own wrapper branch and copy. The GM detail lines come from `allDecks` (which carries `rotation`), and the editor row follows `DoorWarningStrip`.

### Corrections to statements in 38-UI-SPEC.md

- "No tessellation constant exists ... so this constant is new." Correct for TypeScript only. Blender already defines `CIRCLE_SEGS = 48` (`tools/blender/holo_lib.py:26`). Add a parity test like `doorStatusParity.test.ts`, which reads the Python source.
- "Hull shells come from `deck_hulls`, which the payload already sends for every deck." True for multi-deck locations with at least one neighbour. For single-deck maps there is no `deck_hulls`; the hull comes from `current_deck.hull` plus `manifest.hull`. Record both paths.
- "`geometryKey` ... memoised" should not hash with SHA-256 in the browser. `crypto.subtle` is available only in secure contexts (HTTPS or localhost), per MDN, and the app is served on a LAN. Use the canonical string or a non-cryptographic hash in the browser. ARCHITECTURE.md section 7 SHA-256 applies only to the server and Blender stamps (Phase 44/46).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Deckplan validation and structural flags (mixed rotation, door faults) | API / Backend (`data_loader.load_deckplan`) | Browser (editor preview, `DeckplanFaultScreen`) | The server owns the file and stamps faults on every deck so every payload knows; the editor re-checks live |
| `model.yaml` build settings (`deck_spacing`, later `accents`) | API / Backend (loader) | Browser (validates, falls back to 3.2) | The app never reads `model.yaml`; the server must expose it (C4) |
| Dev-only 3D switch | API / Backend (`settings.py` env, payload boolean) | Browser (shows or hides 3D surfaces) | One env value must switch GM and player displays together (D-07 reasoning in UI-SPEC) |
| Grid to world transform, deck height, rotation, ship centre | Browser (pure `scene/contract.ts`) | Blender (Phase 43, same formulas) | Single definition for both producers; tested headless |
| Fog and reveal (which rooms a player may see) | API payload (ghosts filtered server-side) plus Browser (`isRevealed` per node) | — | Existing trust model: hidden rooms are filtered for neighbours on the server and hidden for the current deck on the client (AR-35-01) |
| Geometry generation (floors, rooms, walls, doors, hull shells) | Browser (`scene/generate/*`, three only) | — | Built from YAML at render time; no build step |
| Styling (colour, opacity, edge lines) | Browser (`hologramStyle.ts`, `holoMaterial.ts`) | — | One styling path for generated and glb nodes (GEN-05) |
| glb model (looks only) | CDN / static (`/data/<path>?v=mtime`) | Browser (`ShipHologram`, unchanged) | Appearance only; served as-is until Phase 44 |

## Standard Stack

### Core (all already installed; no new packages)

| Library | Version (installed) | Purpose | Why Standard |
|---------|---------------------|---------|--------------|
| three | 0.182.0 | Geometry (`ShapeGeometry`, `ExtrudeGeometry`, `BufferGeometry`), materials | Already the 3D engine; `THREE.REVISION` reports `182` in this session's run |
| @react-three/fiber | 9.5.0 | R3F `Canvas`, scene graph | Already used by `ShipHologramView` |
| @react-three/drei | 10.7.7 | `Bounds`, `OrbitControls`, `useGLTF`, `useProgress` | Already used; `Bounds fit observe margin 0.9` is the contract's camera fit |
| vitest | 2.1.9 | Headless unit tests (jsdom environment) | Ran in this session (`pnpm vitest run src/components/domain/hologram`: 7 of 7 pass) |
| TypeScript | project `^5.9.3` | Type checks | `pnpm run typecheck` exits 0 at baseline in this session |

### Supporting (existing project modules to reuse)

| Module | Purpose | When to Use |
|--------|---------|-------------|
| `src/components/domain/hologram/hologramStyle.ts` | `styleFor`, `edgeAngle`, `roomsOf`, `isRevealed`, `DOOR_ALERT_STATUSES` | Every generated node: same `userData` keys as glb nodes (`janus_type`, `room_id`, `door_id`, `rooms`, `door_type`, `accent`, `deck_id`) |
| `src/components/domain/hologram/holoMaterial.ts` | `createHoloMaterial`, `createEdgeMaterial` | Translucent surface and additive edge lines for every generated style |
| `src/components/domain/encounter/geometry/roomGeometry.ts` | `roomChamferedPolygon`, `roomWallEdges`, `roomBBoxGrid`, `doorGridPosition`, `doorWallAxis`, `doorEndpoints` | Floors, outlines, door placement, ship bounds |
| `src/utils/polygon2d.ts` | `pointInPolygon`, `polygonAreaCentroid`, `octagonFromRect` | Pairing holes to outer polygons; area goldens |
| `src/components/domain/encounter/hull/hullNormalizer.ts` | `normalizeHull`, `mergeHulls` | Per-deck hull outlines (D-05); never throws, drops malformed polygons with a warning |
| `src/components/domain/encounter/renderer/mapColors.ts` | `COLORS`, `CONNECTION_STYLES` | Palette for every 3D style (values in Appendix) |
| `src/components/domain/encounter/DeckplanFaultScreen.tsx` | Player fault screen with GM `details` lines | Mixed-rotation refusal (D-02) |
| `src/types/encounterMap.ts` `DOOR_STATUSES` | The one TypeScript door-status list | Contract's door-status enum: re-export, do not redefine |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `ExtrudeGeometry` for walls and caps | Hand-built side quads | More code, same result. Extrude already splits caps (group 0) from walls (group 1) (verified). |
| Reusing `ShipHologramView` as is | Extracting a shared canvas shell | Shell extraction is required (its props demand `url`, and `ShipHologram` calls `useGLTF`). |
| `EdgesGeometry` for room outlines | Explicit outline segments from `roomWallEdges` and polygon edges | `EdgesGeometry` drops facet edges under its threshold, so a 48-gon circle loses its outline at the default 20 degrees (see Pitfalls). The contract already specifies explicit outlines. |
| SHA-256 `geometryKey` | Canonical string or non-crypto hash | SHA-256 needs a secure context in the browser (MDN, see Sources). |

**Installation:** none. No package is installed in this phase.

**Version verification:** versions were read from `node_modules` this session (`node_modules/three/package.json:3` `"version": "0.182.0"`, `node_modules/@react-three/fiber/package.json:3` `"version": "9.5.0"`, `node_modules/@react-three/drei/package.json:3` `"version": "10.7.7"`). Release dates were not checked; the packages are the versions this repo already pins.

## Package Legitimacy Audit

No external package is installed or recommended in this phase. The gate is not triggered. Every library named above is already a project dependency.

## Architecture Patterns

### System Architecture Diagram

```
deckplan.yaml (+ model.yaml)  in data/ships/<slug>/ or data/campaign/...
   |
   v  data_loader.load_deckplan: structural checks, stamps fault flags on every deck
   |  data_loader.resolve_model_url: model_url (existing)
   |  NEW: model_settings { deck_spacing, [accents] } read with yaml.safe_load, path-contained
   v
payload_builder (SSE active view)                 GM bundle (LocationMapBundle)
   location_data { model_url, model_settings,        mapData, manifest, allDecks (rotation,
     map { current_deck, adjacent_decks,               unit_size, hull, rooms), roomVisibility
           deck_hulls (only if neighbours), ... } }
   dev_3d boolean (NEW, from JANUS_DEV_3D)
   |
   v  client, pure (Vitest, no WebGL)
   1. deckRotation check       -> mixed? -> DeckplanFaultScreen (player) / details (GM)
   2. buildSceneModel(input, viewer) -> SceneModel { centre, rotation, deckSpacing,
                                        decks[], nodes with glb-vocabulary userData }
   3. geometryKey(SceneModel)  -> canonical string (no SHA-256 in browser)
   |
   v  generate/* (three only): floors, rooms (+outline), walls (roomWallEdges), doors,
      hull shells (mergeHulls, holes paired to containing polygon)
   |
   v  React: HologramCanvas shell (Canvas, OrbitControls, Bounds, PostProcessing, error boundary)
      <- ShipHologram (glb path, unchanged)
      styling via styleFor + createHoloMaterial (shared with glb path)
```

### Recommended Project Structure

```
src/components/domain/ship3d/
├── scene/
│   ├── contract.ts          # gridToWorld, deckFloorY, shipRootRotationY, node vocabulary,
│   │                        #   CIRCLE_SEGMENTS, FLOOR_T/ROOM_T/DOOR_H/DOOR_T, DOOR_STATUSES re-export
│   ├── deckRotation.ts      # all-decks rotation check + exact GM detail lines (pure)
│   ├── shipCentre.ts        # ship centre over all decks, via roomBBoxGrid + mergeHulls (pure)
│   ├── buildSceneModel.ts   # payload / GM bundle -> SceneModel (pure, viewer-aware fog)
│   ├── geometryKey.ts       # canonical fingerprint string (pure)
│   ├── windingNormalise.ts  # outer CCW, holes CW (pure; used by area goldens and tests)
│   └── generate/
│       ├── floors.ts        # deck plate, room slab footprints
│       ├── rooms.ts         # rect / chamfer / polygon-with-holes / circle footprints
│       ├── walls.ts         # room outlines (explicit segments, not EdgesGeometry)
│       ├── doors.ts         # door bars at doorGridPosition, rotation.y = -angle (derived)
│       └── hull.ts          # per-deck shells, caps
├── GeneratedShip.tsx        # R3F content, mounts inside the shared HologramCanvas shell
└── __tests__/               # Vitest goldens (vitest.config.ts includes only __tests__ paths)
```

Also: extract `HologramCanvas` from `src/components/domain/hologram/ShipHologramView.tsx` (Canvas, OrbitControls, PostProcessing, error boundary, label) and export `HologramErrorBoundary` and `BLOOM` (both file-private today, `ShipHologramView.tsx:23`, `:51`). `ShipHologramView` keeps its public behaviour.

### Pattern 1: One transform, one height rule (the contract)

**What:** Grid (x right, y down) to world uses `X = x - cx`, `Z = y - cy`; Y is height. The deck floor is `Y = (level - lowestLevel) * deckSpacing`.
**Verified against:** `deckplan_to_blend.py:57-63` (`P()` maps grid to `(x - CX, -(y - CY), z)`, and `deck_z` is `(level - LEVEL0) * DECK_SPACING`). Blender's Y is `-(y - CY)`, and the glTF exporter maps Blender `(X, Y, Z)` to glTF `(X, Z, -Y)` (Y-up), so glTF Z = `y - CY`, which matches the browser's Z = `y - cy`. The glTF axis conversion is standard but was not executed here; confirm with the Phase 44 glb comparison.
**Source-of-truth note:** the glTF step is [ASSUMED] until a glb is compared with a generated scene.

### Pattern 2: Rotation sign (derived, pin with a golden)

**2D (the reference, `gridProjection.ts`):** `topDownProjection.project` maps `(gx, gy)` to `x = us*(cos*gx - sin*gy)`, `y = us*(sin*gx + cos*gy)`, with exact cos and sin for quarter turns (`cosSin`, lines 60-76). That is an SVG-style rotation of the grid in y-down space.

**3D (derived this session by hand):** rotate about the ship centre by `θ`, where the world coordinates are `(X, Z) = (x - cx, y - cy)`. The 2D matrix in (X, Z) is `[[cosθ, -sinθ], [sinθ, cosθ]]`. three.js `rotation.y = φ` gives `X' = cosφ*X + sinφ*Z`, `Z' = -sinφ*X + cosφ*Z`. Matching the two requires **φ = -θ**. So the ship root uses `rotation.y = -θ` in radians.

Check at 90 degrees: grid point `(1, 0)` maps in 2D to screen `(0, us)`, that is down. In 3D `X=1, Z=0`, and φ = -90 degrees gives `X'=0, Z'=1`, which is also down, with the top-down camera's screen-down equal to +Z. That camera convention is [ASSUMED] and is part of the golden.

**Discriminating angles:** at 180 degrees the sign error is invisible (sin = 0), so the golden must use 90 and 270. The same applies to doors: a door at angle 0 or 180 hides a sign error.

### Pattern 3: Door bar orientation (derived)

Blender sets `ob.rotation_euler.z = -math.radians(d['angle'])` (`deckplan_to_blend.py:333`). In grid terms the door's long axis is `(cosθ, sinθ)`, and Blender's `Y = -(y - CY)` gives `(cosθ, -sinθ)` = Rz(-θ). glTF carries Rz(α) to Ry(α), so the glTF Y-rotation is `-θ`. In the browser the door's local X axis is `Ry(-θ)·(1,0,0) = (cosθ, 0, sinθ)`, which matches the grid direction. So **door `rotation.y = -angle (radians)`**, the same sign as the ship root. [ASSUMED] until the golden (`doorWallAxis` `EW` at angle 0 means a horizontal slot, consistent with this axis).

### Pattern 4: Ship centre = Blender bounds

`deckplan_to_json.mjs:115-124` builds the bounds from shared hull polygons, every deck hull polygon, room polygon vertices, circle bounding squares (`cx ± r`, `cy ± r`) and rect corners. `roomBBoxGrid(rooms, hull)` covers rooms, circles, polygons and rects, and normalises the hull. Build it with `roomBBoxGrid(allRooms, mergeHulls(shared, ...deckHulls))`. Guard the empty case: `roomBBoxGrid` returns a fake `(0,0)-(10,10)` box for empty input (`roomGeometry.ts`, the `!isFinite(minX)` branch), so an empty ship would silently get centre `(5, 5)`. Zero decks already means no canvas (UI-SPEC), so the guard is about correctness, not display.

### Pattern 5: Node vocabulary reuses glb `userData`

Generated nodes should carry exactly the keys `styleFor`, `roomsOf`, and `isRevealed` already read: `janus_type` (`room`, `corridor`, `door`, `hull`, `deck_floor`), `room_id`, `door_id`, `rooms` (comma-separated), `door_type`, `accent`, `deck_id`, `edge_style`, `edge_angle`. `ShipHologram`'s `extrasOf` walks up parents for `janus_type`, so set it on each generated node directly. Then the glb and generated paths share one style table (GEN-05).

### Pattern 6: Fog and dimming per node

The existing rule, in `ShipHologram.tsx:125-139`, gives each node its own `HoloMaterial` and sets `mesh.visible = revealed || isGM`, dimming by `HIDDEN_ROOM_DIM` (0.22) and `OTHER_DECK_DIM` (0.3). The generator keeps this pattern (C1 option A). For the player, `buildSceneModel` should omit hidden rooms and their doors from the model completely, which is the strongest reading of "never receive a drawn mesh for a hidden room" and is testable headless.

### Anti-Patterns to Avoid

- **Baking rotation into vertices or extras.** The contract applies it once at the ship root (D-01). ARCHITECTURE.md F4 mentions per-deck groups; D-01 supersedes it.
- **Hashing `geometryKey` with SHA-256 in the browser** (see Blocking Conflicts).
- **Reusing `door_structure_fault` for a rotation fault** (the message would say "door error").
- **Using `EdgesGeometry` for room outlines** at the default crease angle.
- **Reading `model.yaml` in the browser.** It is not served to the client; the server must expose the values.
- **Scaling by `unit_size`.** Grid coordinates are world units (1 cell = 1 m). `unit_size` is a 2D pixel scale and differs between ships (cronus 16, demeter 30, patrol_gunboat 30, somnus 30).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Triangulating polygons with holes | Your own ear clipping | `THREE.ShapeGeometry` / `ExtrudeGeometry` (three uses Earcut internally: `ShapeUtils.js:75`) | Verified headless: holed square area is correct, both winding orders |
| Winding correction | Forcing winding before every call | three already reverses contours and holes when needed (`ExtrudeGeometry.js:145-157`, `ShapeGeometry.js:103-113`) | Verified: outer and hole winding both produce `cap = 96` for the 10x10 test. Keep `windingNormalise` for the golden tests and documentation, not as a render requirement |
| Hull outlines and pods | Hull merge logic | `normalizeHull`, `mergeHulls` (`hullNormalizer.ts`) | Already validated, never throws, dedupes by reference |
| Room outlines from cell edges | Custom edge walk | `roomWallEdges` (`roomGeometry.ts`) | Already used by the 2D renderer; shared-edge cancellation is tested |
| Point-in-polygon for hole pairing | Custom test | `pointInPolygon` (`polygon2d.ts`) | Same algorithm as the 2D code |
| Circle facets | A local constant | `CIRCLE_SEGMENTS = 48`, matching `holo_lib.py:26` | Shared with Blender; 32 facets would fail the 0.5% area golden (0.641%) |
| Door-status list | A new union | Re-export `DOOR_STATUSES` (`types/encounterMap.ts:68`) | Parity already tested by `doorStatusParity.test.ts` |
| Canvas, orbit, bloom, error boundary | A second Canvas stack | Extract a shared `HologramCanvas` shell | Keeps one camera rig (contract: unchanged rig) and one bloom config |
| Ship bounds | New bbox code | `roomBBoxGrid` plus `mergeHulls` | Same definition as Blender's bounds |

**Key insight:** the contract's geometry is mostly already implemented in the 2D code. The new work is the 3D assembly, the viewer-aware data rules, and the rotation and height definitions.

## Runtime State Inventory

This phase removes a GM control and keeps a wire field. It is not a rename.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | Active view state persisted on disk includes `encounter_hologram` (test `test_flag_survives_store_reload` in `core/tests/test_encounter_hologram.py`) | None. D-07 keeps the server field; the client ignores it |
| Live service config | None. The 3D toggle is in-app only (`EncounterView.tsx` ~L489-557) | None |
| OS-registered state | None | None |
| Secrets and env vars | New `JANUS_DEV_3D` env var (Django setting, read like `DEBUG` at `config/settings.py:34`) | Document in deploy notes; default off |
| Build artifacts | None. No glb is rebuilt (D-03) | None |

## Common Pitfalls

### Pitfall 1: Merged meshes cannot hide one room
**What goes wrong:** A single mesh per (deck, style key) keeps hidden rooms visible under the same material, or forces a geometry rebuild. See C1.
**How to avoid:** Use one node per room and door (C1 option A), and count nodes in a test.
**Warning signs:** a "reveal" that changes a whole deck's colour; a player mesh count that does not change when rooms are hidden.

### Pitfall 2: Door status colour needs a per-door material
**What goes wrong:** `styleFor` returns different colours for LOCKED, SEALED and DAMAGED (`hologramStyle.ts:70-71`). A shared door mesh cannot show that per door.
**How to avoid:** One material per door node, colour set by uniform on status change (existing `ShipHologram` effect, `:131-137`).

### Pitfall 3: Holes come back unpaired
**What goes wrong:** `normalizeHull` returns `holes` with no owner ("a hole is inside whichever polygon contains it", `encounterMap.ts:406-407`). Passing all holes to one shape puts them in the wrong outline when there are several hull polygons (for example pods). `roomBBoxGrid` skips holes for bounds, since a hole never extends them.
**How to avoid:** Assign each hole to the first outer polygon for which `pointInPolygon` holds on one of its vertices. Drop, with a warning, any hole that lies in none. (The room-level `holes` on `GridRoom` are already paired to their room, so only hull holes need this step.)

### Pitfall 4: EdgesGeometry drops facet edges
**What goes wrong:** `EdgesGeometry` renders an edge only when the adjacent face normals differ by more than the threshold (`EdgesGeometry.js:32-33`). A 48-gon has 7.5 degree facets, below `DEFAULT_EDGE_ANGLE = 20` (`hologramStyle.ts:29`), so a circle room loses its outline.
**How to avoid:** Build outlines from explicit segments (`roomWallEdges` for rects, polygon edges for others), as the contract says.

### Pitfall 5: Circle tessellation below 48 fails the area golden
**What goes wrong:** Measured this session: 32 segments give 0.641% under pi (fails the 0.5% tolerance); 48 gives 0.285%; 64 gives 0.161%.
**How to avoid:** `CIRCLE_SEGMENTS = 48`, with a parity test against `holo_lib.py:26`.

### Pitfall 6: Sign errors hide at 0 and 180
**What goes wrong:** Rotation and door sign errors are invisible at 0 and 180 (sin = 0, and door angles that are multiples of 180).
**How to avoid:** Golden tests at 90 and 270 for ship rotation and at a non-axis door angle (for example 45) for door orientation.

### Pitfall 7: The browser cannot use SHA-256 on HTTP
**What goes wrong:** `crypto.subtle` is only available in secure contexts (MDN). The app is reached over the LAN.
**How to avoid:** Use the canonical string or a non-crypto hash as `geometryKey` in the browser. Keep SHA-256 for the server and Blender stamps (later phases).

### Pitfall 8: Mixed-rotation check fails open on the player side
**What goes wrong:** Without `deck_hulls` (no neighbours, or an exception in `build_adjacent_decks`), a player sees one rotation and renders a multi-deck ship as if it were consistent (C5).
**How to avoid:** Stamp a rotation flag on every deck in the loader and check it on the client.

### Pitfall 9: Wrong copy from the door-fault wrapper
**What goes wrong:** `EncounterMapRenderer.tsx` uses door-specific text for another-deck faults.
**How to avoid:** Separate branch and text for rotation (UI-SPEC copy is verbatim).

### Pitfall 10: Blender glbs ignore rotation (existing inconsistency)
**What goes wrong:** cronus and somnus have `rotation: 90` decks, while their `model.glb` files are built without rotation (D-03, F4). Their 3D view disagrees with 2D until Phase 43.
**How to avoid:** Do not rebuild glbs here. Document the known mismatch in the plan so it is not reported as a Phase 38 regression.

### Pitfall 11: Shipped ships exercise only the glb path
**What goes wrong:** The four `data/ships/*` maps all have `model.glb`, so the generator never runs on them. Its real-data exercise comes only from `campaign/ship` and `base_alpha`. Circle rooms and any `rotation` other than 0 or 90 appear in no glb-less map.
**How to avoid:** Use `campaign/ship` (multi-deck with a hull) and `base_alpha` (single deck, no hull) as manual-check maps, and synthetic YAML fixtures for circles and mixed rotations. Do not delete or edit the real glbs.

### Pitfall 12: Rotation values outside the enum
**What goes wrong:** The schema allows `0, 90, 180, 270` (`schema-encounters.md` deck `rotation` row), but no validator in `core/` enforces it. The 2D path accepts any angle through `Math.cos`.
**How to avoid:** Decide the behaviour (C-open question 3). Do not assume the 3D rule will be exercised with other values.

### Pitfall 13: roomBBoxGrid fallback for empty input
**What goes wrong:** Empty input returns `(0,0)-(10,10)`, so the centre becomes `(5,5)` silently.
**How to avoid:** Check for "no rooms and no hull polygons" before calling, and treat that as no canvas.

### Pitfall 14: Accent colour is not in the payload
**What goes wrong:** Generated rooms all get the default `room` style unless `accents` is delivered (C3).
**How to avoid:** Make the decision in C3 and test the chosen behaviour.

## Code Examples

### Verified headless geometry facts (run this session)

```js
// /tmp/gsd-scratch-38/area_check.mjs (outside the repo; run with node)
// 10x10 square with a 2x2 hole, depth 1, both winding orders:
//   cap group 0 area = 192.0000 (two caps of 96), wall group 1 area = 48.0000
// 48-gon, radius 1: area 3.132629, deficit vs pi 0.285%
// 32-gon: deficit 0.641%; 64-gon: deficit 0.161%
```

### Contract skeleton (design; values are the verified constants)

```ts
// src/components/domain/ship3d/scene/contract.ts  [ASSUMED structure; values VERIFIED in Appendix]
import { DOOR_STATUSES, type DoorStatus } from '@/types/encounterMap';

export { DOOR_STATUSES, type DoorStatus };

/** Matches tools/blender/holo_lib.py:26 `CIRCLE_SEGS = 48`. */
export const CIRCLE_SEGMENTS = 48;

/** Matches tools/blender/deckplan_to_blend.py:46 `OVR.get('deck_spacing', 3.2)`. */
export const DEFAULT_DECK_SPACING = 3.2;

/** Matches deckplan_to_blend.py:48-50. */
export const FLOOR_T = 0.08;
export const ROOM_T = 0.12;
export const DOOR_H = 0.3;
export const DOOR_T = 0.35;

export interface Centre { cx: number; cy: number }

/** Grid (x right, y down) to world [X, Z]. Y is height. [CITED: ARCHITECTURE.md section 1.3] */
export function gridToWorld(x: number, y: number, c: Centre): [number, number] {
  return [x - c.cx, y - c.cy];
}

/** Deck floor height; the same formula as deckplan_to_blend.py deck_z. */
export function deckFloorY(level: number, lowestLevel: number, deckSpacing = DEFAULT_DECK_SPACING): number {
  return (level - lowestLevel) * deckSpacing;
}

/** Ship-root rotation.y in radians for a grid rotation in degrees. DERIVED: pin with golden at 90 and 270. */
export function shipRootRotationY(rotationDeg: number): number {
  return (-rotationDeg * Math.PI) / 180;
}
```

### Extrude caps and walls by group (verified)

```ts
// group 0 = caps (top and bottom), group 1 = side walls: verified by the area run above
const geom = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, steps: 1 });
// caps:  geom.groups.filter((g) => g.materialIndex === 0)  -> faint cap material (fill 0.02, no edges)
// walls: geom.groups.filter((g) => g.materialIndex === 1)  -> hull style (fill 0.05, edge 1.4)
```

### Viewer-aware scene model (design)

```ts
// buildSceneModel(input, viewer): player omits hidden rooms and their doors completely (C1 option A).
// GM keeps them with HIDDEN_ROOM_DIM (0.22). Hull shells come from deck_hulls or current_deck.hull.
```

## In-Repo Value Quotes (verbatim, read this session)

| Claim | Path:lines | Verbatim |
|---|---|---|
| Door-status list (TS) | `src/types/encounterMap.ts:68` | `export const DOOR_STATUSES = ['OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'] as const;` |
| Door-status list (Python) | `core/door_contract.py:28` | `DOOR_STATUSES = frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'})` |
| Circle segments (Blender) | `tools/blender/holo_lib.py:26` | `CIRCLE_SEGS = 48` |
| Deck spacing default | `tools/blender/deckplan_to_blend.py:46` | `DECK_SPACING = OVR.get('deck_spacing', 3.2)   # floor-to-floor (1 grid unit = 1 m)` |
| Room and floor thickness | `tools/blender/deckplan_to_blend.py:47-50` | `SHELL_H = OVR.get('room_height', 2.4)`; `FLOOR_T = 0.08`; `ROOM_T = 0.12`; `DOOR_H, DOOR_T = 0.3, 0.35` |
| Grid to Blender | `tools/blender/deckplan_to_blend.py:57-63` | `return Vector((x - CX, -(y - CY), z))`; `return (deck['level'] - LEVEL0) * DECK_SPACING` |
| Door placement and angle | `tools/blender/deckplan_to_blend.py:332-333` | `ob.location = P(d['x'], d['y'], z + DOOR_H / 2)`; `ob.rotation_euler.z = -math.radians(d['angle'])      # grid y is flipped` |
| Bounds definition | `tools/blender/deckplan_to_json.mjs:115-124` | `// Bounding box over hull + every room, in grid units (centres the model).` and `const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };` |
| Deck rotation type | `src/types/encounterMap.ts:476` | `rotation?: number;    // fixed display rotation in degrees (0, 90, 180, 270)` |
| Deck hull type | `src/types/encounterMap.ts:477` | `hull?: HullDef;       // optional ship/structure outer frame polygon` |
| Shared hull on manifest | `src/types/encounterMap.ts:165` | `hull?: HullDef;  // optional ship hull polygon — same outline shown on every deck` |
| Room holes | `src/types/encounterMap.ts:392` | `holes?: [number, number][][];                      // polygons punched out of the room floor` |
| Hull holes unpaired | `src/types/encounterMap.ts:406-407` | `are subtracted from the hull fill (SVG fill-rule evenodd) and are NOT` / `paired to a specific outer polygon — a hole is "inside whichever polygon contains it".` |
| 2D rotation (cosSin) | `src/components/domain/encounter/geometry/gridProjection.ts:60-76` | `case 90: return { cos: 0, sin: 1 };` and `case 270: return { cos: 0, sin: -1 };` |
| 2D projection formula | `src/components/domain/encounter/geometry/gridProjection.ts:106` | `return { x: us * (cos * gx - sin * gy) + 0, y: us * (sin * gx + cos * gy) + 0 };` |
| Hologram style: default edge angle | `src/components/domain/hologram/hologramStyle.ts:29` | `export const DEFAULT_EDGE_ANGLE = 20;` |
| Hologram style: door alert set | `src/components/domain/hologram/hologramStyle.ts:47` | `export const DOOR_ALERT_STATUSES: ReadonlySet<DoorStatus> = new Set<DoorStatus>(['LOCKED', 'SEALED', 'DAMAGED']);` |
| Hologram style: door colour | `src/components/domain/hologram/hologramStyle.ts:70-71` | `const status = extras.door_id ? doorStatus[extras.door_id] : undefined;` / `if (status && DOOR_ALERT_STATUSES.has(status)) return { color: COLORS.hazard, fill: 0.35, edge: 2.4 };` |
| Glb renderer props | `src/components/domain/hologram/ShipHologram.tsx:25-26` | `/** URL of the .glb (location_data.model_url). */` / `url: string;` |
| Dimming constants | `src/components/domain/hologram/ShipHologram.tsx:21-22` | `const HIDDEN_ROOM_DIM = 0.22;` / `const OTHER_DECK_DIM = 0.3;` |
| Error boundary is file-private | `src/components/domain/hologram/ShipHologramView.tsx:23` | `class HologramErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {` |
| Bloom config is file-private | `src/components/domain/hologram/ShipHologramView.tsx:51` | `const BLOOM = { intensity: 0.9, luminanceThreshold: 0.35, luminanceSmoothing: 0.2 };` |
| Fault screen copy | `src/components/domain/encounter/DeckplanFaultScreen.tsx:52-55` | `DECKPLAN DATA CORRUPT` / `{'// SCHEMATIC UNAVAILABLE'}` |
| Door fault copy (2D wrapper) | `src/components/domain/encounter/EncounterMapRenderer.tsx:276-277` | `'Another deck of this deckplan has a door error. Open the deckplan editor to see every deck\'s errors.'` |
| Loader door-fault stamp | `core/data_loader.py:796-798` | `for deck in decks_sorted:` / `if isinstance(deck, dict):` / `deck['door_structure_fault'] = True` |
| Adjacent window | `core/encounter_utils.py:12` | `ADJACENT_DECK_RADIUS = 2` |
| Hologram wire field | `core/payload_builder.py:130` | `'encounter_hologram': state.get('encounter_hologram', False),` |
| deck_hulls condition | `core/payload_builder.py:227-233` | `if adjacent:` / `map_dict['adjacent_decks'] = adjacent` / `deck_hulls = build_deck_hulls(decks)` / `if deck_hulls:` / `map_dict['deck_hulls'] = deck_hulls` |
| DEBUG setting pattern | `config/settings.py:34` | `DEBUG = os.environ.get('DEBUG', 'False') == 'True'` |
| Test include glob | `vitest.config.ts:7` | `include: ['src/**/__tests__/**/*.test.{ts,tsx}'],` |
| model.yaml is build-only | `docs/schemas/schema-ships.md:110` | `Located at \`data/ships/<ship-slug>/model.yaml\`. Read only by \`ship.sh build\`, never by the app.` |
| deck_spacing default (schema) | `docs/schemas/schema-ships.md:116` | `| \`deck_spacing\` | number | Floor-to-floor height (default 3.2) |` |
| accents are model.yaml only | `docs/schemas/schema-ships.md:118` | `| \`accents\` | map room_id -> \`room \| corridor \| amber \| hazard\` | Preview colour override per room |` |
| Mesh count budget (UI) | `.planning/phases/38-scene-contract-and-3d-generation/38-UI-SPEC.md` (Scene and geometry, Mesh budget) | "One mesh per (deck, style key) plus one LineSegments per (deck, style key)." |
| Palette values | `src/components/domain/encounter/renderer/mapColors.ts:9-27` | `teal: '#4a6b6b'`, `amber: '#8b7355'`, `hazard: '#8b5555'`, `hullFill: '#142020'`, `borderSubtle: '#2a3a3a'` |

## Data Facts (computed this session from the shipped YAML)

Computed with PyYAML over `data/ships/*/deckplan.yaml` (run this session; the counts are mine):

| Ship | Decks (level, rotation, unit_size) | Rooms | Shape kinds | Doors | Hull |
|---|---|---|---|---|---|
| cronus | deck_a (4, 90, 16), deck_b (3, 90, 16), deck_c (2, 90, 16), deck_d (1, 90, 16) | 16, 25, 25, 10 (76 total) | rect 76; chamfered rects 23; polygon 2 (deck_b); holes 0 | 15, 31, 27, 10 (83) | no top-level hull; every deck has a polygon hull; deck_c hull also has `holes` |
| demeter | deck_b (1, 0, 30), deck_a (2, 0, 30) | 15, 55 (70) | polygon 70; polygon with holes 4 (deck_a) | 11, 59 (70) | top-level polygon |
| patrol_gunboat | main_deck (1, 0, 30), upper_deck (2, 0, 30) | 9, 3 (12) | polygon 12 | 14, 0 (14) | top-level polygon; upper deck hull has `holes` and `polygons` |
| somnus | main_deck (1, 90, 30) | 15 | polygon 15 | 18 | top-level polygon |
| campaign/ship (glb-less) | main_deck (2, 0, 30), lower_deck (1, 0, 30) | 9, 9 (18) | polygon 18 | 14, 6 (20) | top-level polygon; no deck hulls |
| base_alpha (glb-less) | main (1, 0, 40) | 5 | rect 5 | 5 | no hull |

Points that matter for the plan:
- **Circle rooms: none in any shipped map.** Circle goldens need synthetic fixtures.
- **Polygon with holes: demeter deck_a (4 rooms)**. Chamfered rects: cronus.
- **Glb-less real maps:** `campaign/ship` and `base_alpha` (table below). They run the generator on real data; `deck_spacing` is 3.2 for both, since neither has a `model.yaml`.
- **Only cronus has `deck_spacing` (3.5, `data/ships/cronus/model.yaml:4`).** Grep over `data/` found no other `deck_spacing`, so the 3.2 default applies everywhere else.

**Mesh-budget estimate (arithmetic, one surface and one line set per node):**
- demeter per node: 70 rooms and 70 doors, times 2 = 280, plus deck plates and hull shells, so about 290. Per merged style key: about 30 (style keys: room accent variants, corridor, door, deck floor, hull, times 2 decks).
- cronus per node: 76 rooms and 83 doors, times 2 = 318, plus plates and shells.
- Phase 39's phone budget (about 150, UI-SPEC) is exceeded by per-node meshes on both large ships.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js + pnpm | Vitest, typecheck | ✓ | pnpm present (vitest run this session) | — |
| Vitest | Headless goldens | ✓ | 2.1.9 | — |
| TypeScript | Typecheck | ✓ | `pnpm run typecheck` exit 0 | — |
| three / R3F / drei | Generator, shell | ✓ | 0.182.0 / 9.5.0 / 10.7.7 | — |
| Python venv (`.venv`) | Django tests | ✓ | `manage.py test core.tests.test_encounter_hologram`: 14 tests OK | — |
| Blender | Not needed this phase (D-03, no glb rebuild) | not used | — | — |
| Blender MCP server | Not needed this phase | failed to connect (CONNECTION_CLOSED, reported by the harness) | — | Not required; no Phase 38 task calls it |

**Missing dependencies with no fallback:** none.

## Validation Architecture

> Nyquist validation is enabled (`.planning/config.json` `workflow.nyquist_validation: true`).

### Test Framework

| Property | Value |
|----------|-------|
| Frontend framework | Vitest 2.1.9, jsdom, `globals: false` (`vitest.config.ts`) |
| Backend framework | Django `TestCase` / `SimpleTestCase`, run via `.venv/bin/python manage.py test` |
| Frontend config | `vitest.config.ts`; include glob `src/**/__tests__/**/*.test.{ts,tsx}` |
| Quick run (frontend) | `pnpm vitest run src/components/domain/ship3d` (new dir; create with its `__tests__`) |
| Quick run (backend) | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_hologram core.tests.test_deck_rotation` (new module) |
| Typecheck | `pnpm run typecheck` |
| Full suite | `pnpm vitest run` and `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` (runtime not measured in this session) |

**Baselines measured this session:**
- `pnpm vitest run src/components/domain/hologram`: 7 of 7 tests pass (`hologramStyle.test.ts`).
- `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_hologram`: 14 tests OK.
- `pnpm run typecheck`: exit 0.

### Phase Requirements to Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| GEN-01 | Rect, chamfered, polygon-with-holes and circle room area equals the expected area within 0.5% (circle at 48) | unit (golden) | `pnpm vitest run src/components/domain/ship3d/__tests__/areaGoldens` | ❌ Wave 0 |
| GEN-01 | Door bar at `Y_floor`, width = door width, `rotation.y = -angle`, golden at 45 and 90 degrees | unit (golden) | `pnpm vitest run src/components/domain/ship3d/__tests__/doorGoldens` | ❌ Wave 0 |
| GEN-01 | Player scene omits hidden rooms and their doors; GM keeps them dimmed at 0.22 | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/buildSceneModel` | ❌ Wave 0 |
| GEN-01 | Node counts per deck and style key are recorded (C1 budget) | unit | same as above | ❌ Wave 0 |
| GEN-02 | `deckFloorY` equals `(level - lowest) * spacing`; spacing fallback to 3.2 with one `console.warn` | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/contract` | ❌ Wave 0 |
| GEN-02 | Ship rotation at 90, 180 and 270 matches `topDownProjection` for a sample room's corners (sign test at 90 and 270) | unit (golden) | `pnpm vitest run src/components/domain/ship3d/__tests__/rotationGolden` | ❌ Wave 0 |
| GEN-02 | Mixed rotation refused; exact GM detail lines; absent `rotation` reads 0 | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/deckRotation` | ❌ Wave 0 |
| GEN-02 | Loader stamps the rotation flag on every deck of a mixed deckplan; not on a uniform one | Django unit | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_deck_rotation` | ❌ Wave 0 |
| GEN-02 | `model_settings.deck_spacing` read with `safe_load`, path-contained, absent `model.yaml` gives no block | Django unit | `... manage.py test core.tests.test_model_settings` | ❌ Wave 0 |
| GEN-04 | Per-deck hull equals `mergeHulls(shared, deck)`; wall top at next distinct level floor; top deck at spacing; no hull when no polygons; hole paired to containing polygon | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/hullShell` | ❌ Wave 0 |
| GEN-04 | Malformed hull polygon dropped with a warning, siblings kept | unit | existing `src/components/domain/encounter/hull/__tests__/hullNormalizer.test.ts` plus the new hull test | ✅ (normalizer) / ❌ (shell) |
| Parity | Circle segments constant equals `CIRCLE_SEGS` in `holo_lib.py` | unit (source parity) | `pnpm vitest run src/components/domain/ship3d/__tests__/parity` | ❌ Wave 0 |
| Parity | Contract door statuses equal `DOOR_STATUSES` (TS, Python, exporter) | unit | `pnpm vitest run src/components/domain/encounter/doors/__tests__/doorStatusParity.test.ts` | ✅ |
| D-07 | Dev switch off by default; `encounter_hologram` still round-trips; GM 3D button removed | Django + unit | `manage.py test core.tests.test_encounter_hologram` (extend) and a component test | ✅ / ❌ Wave 0 |
| Schema | Schema docs describe one rotation and the `JANUS_DEV_3D` switch | Django pin | pattern of `SchemaDocDoorTests` (`core/tests/test_door_contract.py:613`) | ❌ Wave 0 |
| Types | No type errors | typecheck | `pnpm run typecheck` | ✅ |

### Sampling Rate
- **Per task commit:** the quick run for the touched module.
- **Per wave merge:** `pnpm vitest run src/components/domain/ship3d src/components/domain/hologram src/components/domain/encounter` and the Django hologram and deck-rotation modules.
- **Phase gate:** full frontend and backend suites green, then `pnpm run typecheck`, then the manual checks below.

### Manual checks (cannot be automated headless)
- On the real glb-less maps `campaign/ship` (multi-deck, shared hull) and `base_alpha` (single deck, no hull): the generated ship renders, deck stack height and hull steps look right, and door bars sit in their doorways. Compare the rotation direction against the 2D map (both maps are rotation 0, so this check also needs a temporary `rotation: 90` copy, not committed).
- Dev switch: with `JANUS_DEV_3D` on, the GM and a player display both show 3D together. With it off, no 3D control exists in any UI.
- On-device fit of the whole stack (UI-SPEC backstop row).

### Wave 0 Gaps
- [ ] `src/components/domain/ship3d/__tests__/` directory and the goldens listed above (none exist)
- [ ] Synthetic fixtures for circle rooms, holes, multi-rotation and mixed hulls (no shipped map has circles, and none is glb-less)
- [ ] `core/tests/test_deck_rotation.py` and `core/tests/test_model_settings.py` (new modules; `core/tests/__init__.py` exists)
- [ ] A small `core/tests/fixtures/` golden JSON for the rotation and centre rule, shared with the TypeScript test (pattern: `shaft_vectors.json`, per Phase 36 notes)
- [ ] A TypeScript parity test that reads `tools/blender/holo_lib.py` (pattern: `doorStatusParity.test.ts`)

## Security Domain

> `security_enforcement` is enabled (`.planning/config.json` `workflow.security_enforcement: true`; `security_asvs_level: 1`).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | No new auth; dev switch is an env setting, not a login |
| V3 Session Management | no | No session data added |
| V4 Access Control | yes (fog) | Viewer-aware `buildSceneModel` omits hidden rooms for players; server ghosts already filtered (`build_adjacent_decks`). AR-35-01 (fog is client-side) applies to the current deck, so the browser rule is a UI safety rule, not a security boundary |
| V5 Input Validation | yes | `deck_spacing` must be finite and greater than 0, else fall back (C4); rotation must be in the enum (open question); hull polygons validated by `normalizeHull`; circle `r` must be finite and greater than 0 |
| V6 Cryptography | no (but avoid) | Do not hash in the browser (secure-context issue); no secrets involved |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Path traversal reading `model.yaml` | Tampering / Info disclosure | Resolve under the location directory and check `is_relative_to(data_root)`, as `resolve_model_url` does (`data_loader.py:322-343`) |
| Hidden room geometry drawn for a player | Info disclosure | Omit hidden rooms from the player `SceneModel` (testable); do not rely on `visible` alone for players |
| Non-finite or huge numbers in YAML (NaN, Infinity, enormous circle radius or polygon) | DoS / broken render | Finite checks, fallbacks with warnings, `CIRCLE_SEGMENTS` fixed, hull normaliser drops bad polygons |
| Dev switch enabled on a live server | Elevation (feature exposure) | Default off; env only; no UI control; test the default |
| XSS through deck or room names in labels | Tampering | React text children only (existing `DeckplanFaultScreen` rule) |
| Public glb with hidden rooms | Info disclosure | Already an accepted risk (AR-35-01 and PITFALLS); not changed by this phase |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Ship root `rotation.y = -θ` matches the 2D top-down map (derivation by hand; screen-down equals +Z) | Architecture Patterns 2 | Ship rotated 180 degrees or mirrored on every rotated map. Pin with 90 and 270 goldens |
| A2 | Door bar `rotation.y = -angle` (derived from `deckplan_to_blend.py:333` and the glTF axis mapping) | Architecture Patterns 3 | Door bars mirrored along the wall. Pin with a 45-degree golden |
| A3 | glTF exporter maps Blender `(X, Y, Z)` to `(X, Z, -Y)` and so Blender `Y = -(y - CY)` becomes browser `Z = y - cy` | Architecture Patterns 1 | Generated and glb ships disagree on Z. Check at Phase 44 |
| A4 | Top-down camera has screen-down equal to +Z | Architecture Patterns 2 | Mirror for a top-down view; does not change the orbit view. Golden defines it |
| A5 | Per-node draw-call counts (about 290 demeter, about 318 cronus) | C1 | Estimates are arithmetic, not a measured render. Record the real count in a test |
| A6 | Phase 39's budget of about 150 draw calls (cited from UI-SPEC, not re-checked) | C1 | Only matters for the Phase 39 merge decision |
| A7 | The merged-mesh alternative would need a shader change in `holoMaterial.ts` | C1 | Scope of option B may be smaller than stated |
| A8 | `EdgesGeometry` threshold semantics as stated in three 0.182.0 (`EdgesGeometry.js:32-33`) | Pitfall 4 | Circle outlines drawn at 20 degrees would render; the explicit-outline rule is safe either way |
| A9 | Accent colour is only in `model.yaml` (`deckplan_to_blend.py:105-106`), so the browser cannot colour rooms from `deckplan.yaml` | C3 | If an accent field exists elsewhere, C3 shrinks. Searched `data/ships` and the loader; none found |

**This table is not empty.** A1-A4 need golden confirmation (the rotation and door goldens) before tasks depend on them; A5 is confirmed by the node-count test; A6-A9 need user or implementation-time confirmation as noted.

## Open Questions (RESOLVED)

> **Resolved 2026-12-03 during plan-phase:** C1–C5 and questions 1–6 below are decided in `38-CONTEXT.md` D-09..D-14, and `38-UI-SPEC.md` is amended to match. Question 7 is an executor note.

1. **C1 mesh budget.** Recommend option A (one node per room and door) and amend the mesh-budget line of `38-UI-SPEC.md`. Needs user sign-off, because it changes an approved contract. — **RESOLVED: CONTEXT D-09 (option A).**
2. **C2 ship centre.** Recommend the server sends `grid_center` for the whole location. Needs a decision on the bounding-number leak versus the viewer-dependent centre. — **RESOLVED: CONTEXT D-10 (server grid_center).**
3. **Rotation values outside 0, 90, 180, 270.** The schema says the enum, and no validator enforces it. Options: refuse as a structural error (like D-02, with a rotation check added), or accept and render with the 2D cos and sin. Recommend refusing, so 2D and 3D cannot disagree silently. Needs a decision. — **RESOLVED: CONTEXT D-12 (refuse as structural error).**
4. **Dev switch enabled value.** The UI contract says any value other than "the enabled value" reads as off, but does not name it. Recommend `'True'` to match the `DEBUG` pattern. — **RESOLVED: CONTEXT D-14a (`'True'`).**
5. **Accents in the payload (C3).** Choose option (a) with per-viewer filtering, or option (b) with a UI-SPEC edit. — **RESOLVED: CONTEXT D-11 (option a, filtered per viewer).**
6. **Shell extraction.** Confirm that extracting `HologramCanvas` from `ShipHologramView` (keeping the glb behaviour unchanged) is acceptable. — **RESOLVED: CONTEXT D-14b (extract HologramCanvas).**
7. **Caption copy.** The UI contract names `EncounterView.tsx` (~L532-533) and `EncounterPanel.tsx` (~L359-361). Those line numbers were taken from the UI contract; re-check them when editing. — **RESOLVED: no decision needed; executor re-checks line numbers when editing.**

## Sources

### Primary (HIGH confidence, read or executed this session)
- `.planning/phases/38-scene-contract-and-3d-generation/38-CONTEXT.md`, `38-UI-SPEC.md`, `.planning/REQUIREMENTS.md`, `.planning/STATE.md`
- `.planning/research/ARCHITECTURE.md` sections 1.2-1.4, 4, 6.3, 7, 11, 12 ([CITED])
- `.planning/research/PITFALLS.md` Pitfalls 19 and 21 ([CITED])
- Repo files quoted in the Appendix table (each read with the Read tool or shell this session)
- Headless three.js 0.182.0 runs: `/tmp/gsd-scratch-38/area_check.mjs`, `/tmp/gsd-scratch-38/circle_check.mjs` (outside the repo; executed with node)
- `/tmp/deck_summary.py` over `data/ships/*/deckplan.yaml` (executed with `.venv/bin/python`)
- Baseline runs: vitest hologram suite, Django `test_encounter_hologram`, `pnpm run typecheck`

### Secondary (MEDIUM)
- MDN, SubtleCrypto: secure-context requirement. https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto (fetched this session)

### Tertiary (LOW, flagged)
- The glTF Y-up axis mapping (A3) is standard but was not executed in this repo.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (installed versions read from `node_modules`; no new packages)
- Architecture and data flow: HIGH for facts read in the code; MEDIUM for the rotation and door signs (derived, pinned by goldens)
- Pitfalls: HIGH for the ones executed or read; MEDIUM for C1 draw-call estimates

**Research date:** 2026-12-03
**Valid until:** 2027-01-02 (30 days for the codebase snapshot; re-check if the Phase 37 branch changes `EncounterMapRenderer.tsx`, `payload_builder.py` or `data_loader.py`)

**Not committed.** This file is written to disk and left uncommitted, so the orchestrator can decide when to commit it.
