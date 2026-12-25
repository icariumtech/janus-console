# Phase 38: Scene Contract and 3D Generation - Context

**Gathered:** 2026-12-02
**Status:** Ready for planning

<domain>
## Phase Boundary

The browser builds a 3D ship from `deckplan.yaml` (plus `deck_spacing` from `model.yaml`) for any map that has no `model.glb`. It draws stacked deck plates, room floors and outlines for every room shape (rect, chamfered, polygon with holes, circle), door markers, and a **default hull** built from the deckplan's top-down hull polygons. The phase rests on one pure, headless-tested scene contract (`scene/contract.ts`: grid-to-world transform, deck height, node vocabulary, door-status enum, rotation rule) that the glb adapter (Phase 44) and the Blender pipeline (Phase 43) later share.

**Not in this phase (changed by this discussion):** the browser does **not** build hulls from a traced `hull_profile` or `nacelles`. GEN-03 moved to Phase 43 (Blender). See D-04.

Not in this phase (unchanged roadmap): camera modes, fog/reveal, door status changes, POIs, tokens, deck switching, shafts (Phases 39–40), and merging glb looks with YAML rooms (Phase 44).

### Source-of-truth reminder (explained during discussion, already project policy)
- `deckplan.yaml` owns gameplay geometry: rooms, doors, decks, levels, `rotation`, hull polygons. Rooms/doors in 3D always come from YAML.
- `model.yaml` holds 3D build settings (`deck_spacing`; `hull_profile`/`nacelles` are Blender inputs only, D-04).
- `model.glb` adds looks only (hull skin, props), exported from `ship.blend` (Phase 43).

</domain>

<decisions>
## Implementation Decisions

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

### Post-research decisions (2026-12-03, from 38-RESEARCH.md conflicts C1–C5; user-approved during plan-phase)
- **D-09 (C1, mesh budget):** **One scene node per room, per door and per deck floor**, the existing `ShipHologram.tsx` pattern. Fog, GM dimming and door-status colour stay per-node material/visibility updates with no geometry rebuild. Hidden rooms (and doors with no visible room) are left out of the player's scene model entirely. The draw-call count is asserted in a test (it's about 290 for demeter and about 320 for cronus) and is not reduced here; Phase 39 owns merging to its phone budget. Supersedes the UI-SPEC's "one mesh per (deck, style key)" line (amended). — **Reversibility:** reversible.
- **D-10 (C2, ship centre):** **The server computes `grid_center` `[cx, cy]` over the whole location** (every room outline and every hull vertex across all decks, using the same formula as `tools/blender/deckplan_to_json.mjs:115-124`). It's sent in the new `model_settings` block (D-11), so every viewer uses one centre. This leaks only the bounding numbers of hidden rooms, which is accepted under AR-35-01. Phase 44 must match Blender's glb `grid_center`. — **Reversibility:** costly — Blender and the glb adapter share this definition.
- **D-11 (C3 + C4, model_settings payload):** The loader reads `model.yaml` (with `yaml.safe_load` and the same path containment as `resolve_model_url`) and exposes a **`model_settings` block next to `model_url`** in both the GM location data and the player payload: `deck_spacing` (the raw value; the browser validates it and falls back to 3.2 with one `console.warn`, with no fault screen), `grid_center` (D-10) and `accents`. **Accents are filtered per viewer**: players never receive the id of a hidden room (follow the `build_adjacent_decks` filtering). The rooms' amber and hazard accents are kept as the UI-SPEC promises. Update `docs/schemas/schema-ships.md`, which now says `model.yaml` is "never read by the app", in the same commit (Schema Sync).
- **D-12 (rotation values):** A deck `rotation` other than 0, 90, 180 or 270 is a **structural error**, handled like D-02 (fault screen for players, exact message for the GM, and the 2D map refuses too, so 2D and 3D can't disagree).
- **D-13 (C5, rotation fault flag):** Mixed or invalid rotations are reported by a **separate loader-stamped flag on every deck** (the Phase 37 `door_structure_fault` mechanism at `data_loader.py:796-799`, but its own field, e.g. `rotation_structure_fault`). That way `current_deck` carries it to players even when `deck_hulls` is absent. It gets its own wrapper branch and its own copy, and must **not** reuse `door_structure_fault` or its "door error" text.
- **D-14 (minor defaults, Claude's call per research):** (a) The dev switch is enabled only when its value is exactly `'True'` (the `DEBUG` pattern in `config/settings.py:34`). (b) A shared `HologramCanvas` shell is extracted from `ShipHologramView` (the canvas, bloom and error boundary), and glb behaviour is unchanged. (c) `geometryKey` is a canonical string or a non-cryptographic hash in the browser, never `crypto.subtle` SHA-256 (the LAN is not a secure context). (d) Room outlines are explicit outline segments, not `EdgesGeometry`. (e) Single-deck maps take their hull from `current_deck.hull` plus `manifest.hull`, because `deck_hulls` is not sent without neighbours. (f) A TS `CIRCLE_SEGMENTS = 48` parity test reads `tools/blender/holo_lib.py` `CIRCLE_SEGS`.

### Plan-check decisions (2026-12-03, user-approved after the first plan-checker pass)
- **D-15 (glb maps in live play):** With the dev switch **off**, every map is 2D on every display, **glb maps included**. ShipHologram and the glb path show only when the switch is on (D-08 then applies: glb maps show their model and glb-less maps show the generated ship). ROADMAP SC4 is reworded to match. Glb ships lose 3D in live play until Phase 47. — **Reversibility:** reversible.
- **D-16 (player deck plate):** For a player, the deck plate footprint is the union of **revealed** rooms only, and no plate is drawn when nothing on that deck is revealed, so the plate never outlines hidden rooms. The GM plate uses all rooms. This amends the UI-SPEC Deck plate line and the E5 row.
- **D-17 (door faults in 3D):** The 3D view **refuses a deckplan with a Phase 37 `door_structure_fault`** exactly as 2D does (same fault screen, same door copy), as well as rotation faults (D-02/D-12/D-13). Both refusals read the loader-stamped flags on the decks the viewer holds (`current_deck` for players), so they can't fail open when `deck_hulls` is absent.
- **D-18 (fault copy):** Approved new copy, to be added to the UI-SPEC Copywriting table: invalid-rotation heading `Invalid deck rotation: use 0, 90, 180 or 270.`, closing line `Set a rotation of 0, 90, 180 or 270 on every deck in deckplan.yaml.`, a neighbour-deck rotation line in the style of the existing door line (but about rotation, never "door"), and the editor strip heading `ROTATION WARNING`.
- **D-19 (rotation_offset in 3D):** The 3D view **ignores `default_view.rotation_offset` until Phase 47**, which owns `default_view`. The live 2D map keeps applying it, so a map with a non-zero offset faces differently in 2D and 3D on dev-switch surfaces until then. The schema doc says so (plan 38-02). — **Reversibility:** reversible.
  - **SUPERSEDED by Phase 39 D-R2 (2026-12-06):** the 3D encounter view now honours the wire values (`encounter_rotation_offset`, `encounter_projection`), so an authored `default_view` keeps applying on location change in 3D as in 2D. The schema doc is updated by Phase 39 plan 02 (`docs/schemas/schema-encounters.md`). The glb hologram path keeps ignoring the wire view until Phase 44 retires it. See `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-CONTEXT.md` (Post-Research Decisions).

### Claude's Discretion
- How the dev-only switch works (URL flag, Django setting/env var, localStorage), as long as GMs and players can't see or trigger it in normal use and a developer can turn it on for the GM view and player displays together while testing.
- Whether the server keeps the `encounter_hologram` wire field internally behind the dev switch or removes it now.
- A map with no hull polygons at all gets no hull (decks and rooms only).
- How `deck_spacing` reaches the browser (research suggests a small `model_settings` block in the location payload, ARCHITECTURE.md F5) and the default when `model.yaml` is absent (3.2, matching `deckplan_to_blend.py`).
- Cap opacity, wall thickness and edge-line treatment within the hologram style.
- Plan order follows the roadmap note: pure contract layer plus Vitest goldens first (transform, deck height, rotation, node vocabulary, door-status enum, `geometryKey`, winding normalisation, circle tessellation constant, area goldens per shape kind), then the generator (floors, rooms, walls, doors), then the default hull.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/ROADMAP.md` §"Phase 38: Scene Contract and 3D Generation" (updated by this discussion: SC3 is now the default hull, the profile hull moved to Phase 43)
- `.planning/REQUIREMENTS.md` — GEN-01, GEN-02, GEN-04 (GEN-03 now Phase 43)

### Research
- `.planning/research/ARCHITECTURE.md` §1 "The Scene Contract" (1.1 authority split, 1.2 node vocabulary/`userData`, 1.3 transform and `deckFloorY`), F4 (deck rotation), F5 (`model.yaml` not read by app), F6 (Blender formulas), §4 `geometryKey`, §7 fingerprint subset, file layout `src/components/domain/ship3d/scene/`
- `.planning/research/SUMMARY.md` — Phase 38 deliverables list
- `.planning/research/PITFALLS.md` — coordinate conventions (grid y-down, metres, Blender Z-up, glTF Y-up), `ignore_rooms` glob note (now Blender-only)

### Prior phase decisions
- `.planning/phases/37-fixed-position-doors/37-CONTEXT.md` — D-05..D-07 (single door-status list; the contract's enum must use it), D-08..D-10 (structural-error handling reused for mixed rotations, D-02)

### Schema docs (update in the same commit as code, per CLAUDE.md Schema Sync)
- `docs/schemas/schema-encounters.md` — hull fields (top-level vs per-deck `hull`, `polygon`/`polygons`/`holes`), deck `rotation` (add: one rotation for all decks, ship rotates as one; mixed is an error)
- `docs/schemas/schema-ships.md` — `model.yaml` (`deck_spacing` read by the browser; `hull_profile`/`nacelles` Blender-only)

### Blender reference (read-only this phase)
- `tools/blender/deckplan_to_blend.py` — `deck_z`, `DECK_SPACING` default 3.2, grid→Blender transform, door angle sign (L333)
- `tools/blender/hull_from_profile.py` — not ported (D-04), only context for Phase 43

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/domain/hologram/hologramStyle.ts`, `holoMaterial.ts` — the styling for generated floors, rooms, doors and the default hull (one look, GEN-05)
- `src/components/domain/hologram/ShipHologram.tsx`, `ShipHologramView.tsx` — the existing glb renderer and view. It keeps rendering glbs (D-08); the generated ship plugs into the same view surface.
- `src/components/domain/encounter/geometry/roomGeometry.ts`, `src/utils/polygon2d.ts` — room shape geometry (rect, chamfer, polygon/holes, circle) to reuse for floors
- `src/components/domain/encounter/hull/hullNormalizer.ts` — normalises top-level + per-deck hull polygons, the input to D-05
- `src/components/domain/encounter/DeckplanFaultScreen.tsx` — the player fault screen from Phase 37, reused for D-02
- Phase 37 door contract (TS `DoorStatus` union with parity test, door validator) — the source for the contract's door-status enum

### Established Patterns
- Structural error → map refuses, player fault screen, GM inline warning (Phase 37)
- Geometry rebuilds keyed on `geometryKey`, not object identity; memoise to avoid `EffectComposer` rebuilds (lesson from `ShipHologramView`)
- Pure modules tested in Vitest without WebGL

### Integration Points
- `src/components/gm/views/EncounterView.tsx` ~L489–554 — the GM toggle that becomes dev-only (D-07)
- `src/entries/SharedConsole.tsx` ~L1068 — player display hologram switch
- `core/payload_builder.py` L130, `core/encounter_state.py`, `core/active_view_store.py` — the `encounter_hologram` wire field
- Location payload — needs `deck_spacing` (F5)

</code_context>

<specifics>
## Specific Ideas

- Default hull side view should read as stacked slices with visible steps between decks, not a single block or a lofted body.
- "All maps are always in 3D space" is the user's stated end goal. Avoid adding new GM-facing 2D/3D choices.

</specifics>

<deferred>
## Deferred Ideas

### Input for Phase 43 (Blender) — the user's answers when the browser profile hull was still in scope
- A `hull_profile` too small for its floors (e.g. after a deckplan edit) should be **refused**, not quietly grown as `hull_from_profile.py` does today. On refusal the user chose the **fault screen** treatment. Whether Blender itself refuses was not settled; the user asked what Blender is for, which led to D-04. Re-ask in Phase 43.
- If cronus's current profile only fits because Blender grew it, **fix cronus's `model.yaml`**: write the grown station values back so today's shape is kept.
- A numeric shape test (stations within ~5 cm) was chosen for browser↔Blender parity. It's moot now that the browser doesn't build profile hulls, but useful if Phase 43 regenerates hulls.
- `engines:` (somnus) vs `nacelles:` (cronus) in `model.yaml`: unify in Phase 43.

### Other
- Compare view (show a glb ship as browser-built): not wanted now. Phase 44 merges the two.

### Reviewed Todos (not folded)
- `2026-10-14-janus-skills-default-view-authoring.md` — janus-skills prose for `default_view`/deck `rotation`. Deferred: skill authoring belongs with Phase 46/47, and D-02 (single rotation) should land in the schema first.

</deferred>

---

*Phase: 38-scene-contract-and-3d-generation*
*Context gathered: 2026-12-02*
