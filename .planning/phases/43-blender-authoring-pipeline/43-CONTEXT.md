# Phase 43: Blender Authoring Pipeline - Context

**Gathered:** 2026-12-24
**Status:** Ready for planning

<domain>
## Phase Boundary

A GM builds a detailed ship in Blender from an existing `deckplan.yaml`: import it into a durable `ship.blend`, hand-shape the hull and place props, re-import after YAML changes without losing that work, and export a `model.glb` while writing geometry back to `deckplan.yaml`. Requirements: BLND-01, BLND-02, BLND-05, GEN-03. Runs against the local data directory; out-of-repo use is Phase 46, showing the glb in the 3D view is Phase 44. Creating rooms in Blender (BLND-F1) is out of scope: rooms and doors always start in YAML/Inkscape.

</domain>

<decisions>
## Implementation Decisions

### Ownership model
- **D-01:** YAML owns topology (rooms, doors, names, POIs); Blender owns the hand-shaped hull and props. Blender may move or reshape existing rooms/doors/hull footprint and write those values back; it never creates rooms or doors.
- **D-02:** The exported `model.glb` contains **only hull and props**. Deck plates, room slabs and door markers stay in the `.blend` (reference and write-back) and are excluded from export. This replaces the prototype behaviour (it exported every `janus_type` object). Interactive data stays out of the glb via an explicit extras allowlist. — **Reversibility:** costly — Phase 44's glb adapter is built against this.

### Write-back
- **D-03:** Write-back is a **host Python text splice** (no Node needed on the GM machine). Python finds each allowlisted value by stable `janus_id` and replaces only that text; never `yaml.dump`. Allowlist: `rooms[].rects/polygon/circle/holes`, `doors[].position/width`, `hull`. World-space transforms, 3-decimal quantisation. Names, descriptions, POIs, comments and key order untouched; a second export with no edits yields no diff.
- **D-04:** Splicer must be pure Python and unit-testable without Blender.

### Re-import
- **D-05:** On re-import **YAML wins** for rooms and doors. Re-import rebuilds them from YAML and **reports every hand-moved room/door it overwrote**. The hull and props are never touched. Objects are matched by stable `janus_id`.

### Storage and testability
- **D-06 (Claude's discretion, user delegated):** The real master lives at `data/ships/<slug>/ship.blend`, gitignored. The user's constraint: **everything in git must be able to test each feature.** So tests use small committed fixture deckplans and build `.blend` files on the fly (no committed binary `.blend`); the splicer, validator and geometry maths are tested in plain Python; Blender-dependent tests are gated and skipped when Blender is absent (it is not installed in WSL; the prototype calls the Windows `blender.exe`). The dev data dir is dev-only; the deployed data dir is fresh. Committed `model.glb` files are prototype output to regenerate, not a contract.

### Hull
- **D-07:** A `hull_profile` too small to wrap its floors is **refused**: non-zero exit, message naming the deck/room and by how much it sticks out, nothing written. Fix cronus's `model.yaml` if it relies on growth. `hull_profile` is a first-import starter block only; after hand-shaping, the `.blend` is the source for the hull mesh.
- **D-08:** Blender applies the contract's ship-root `rotation` rule (Phase 38 D-01/D-03). Unify `engines:` and `nacelles:`. GEN-03 (profile hull and nacelles built by Blender) lives here.

### Failure
- **D-09:** Any validation error exits non-zero with a clear message and writes neither `model.glb` nor any YAML (BLND-05). `--python-exit-code 1` behaviour in Blender 5.x is only medium-confidence: start with a test-export spike.

### Claude's Discretion
- Command surface and naming (evolution of `ship.sh`), Blender exe discovery, geometry stamp format, how props are identified in the `.blend`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Roadmap and requirements
- `.planning/ROADMAP.md` §Phase 43 — goal, success criteria, notes
- `.planning/REQUIREMENTS.md` — BLND-01, BLND-02, BLND-05, GEN-03; BLND-F1 deferred
- `.planning/phases/38-scene-contract-and-3d-generation/38-CONTEXT.md` — D-01..D-05 (ship-root rotation, no browser profile hull), D-10 grid_center

### Schemas
- `docs/schemas/schema-ships.md` §model.yaml — build settings and `model_settings` payload (update in same commit if shape changes)
- `docs/schemas/schema-galaxy.md`, `docs/schemas/schema-encounters.md` — deckplan, room, door, hull fields

### Prototype
- `tools/blender/` — `ship.sh`, `deckplan_to_json.mjs`, `deckplan_to_blend.py`, `hull_from_profile.py`, `export_ship.py`, `holo_lib.py`, `README.md`
- `data/ships/cronus/model.yaml`, `data/ships/somnus/model.yaml` — hull_profile / nacelles / engines examples

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `tools/blender/*`: prototype pipeline (YAML->JSON->.blend->glb), `janus_type` custom properties already tag objects.
- `PyYAML` is a Python dependency; the `yaml` npm library exists but is not used here (D-03).

### Established Patterns
- `deckplan_to_json.mjs` needs Node and the app's normalizers; decide whether a Python replacement is needed so GM machines need no Node.
- `export_ship.py` already validates and exits 1 on errors; reads outlines back from meshes.

### Integration Points
- Phase 44 consumes the glb; Phase 46 distributes scripts via janus-skills; `grid_center` formula must match server (38 D-10).

</code_context>

<specifics>
## Specific Ideas

Reason for generating rooms into the `.blend`: see where decks/rooms are so the hull isn't shaped through a room, and to enable write-back.

</specifics>

<deferred>
## Deferred Ideas

- Creating/reshaping room topology in Blender (BLND-F1) — decks authored in Blender are not supported this phase.

</deferred>

---

*Phase: 43-Blender Authoring Pipeline*
*Context gathered: 2026-12-24*
