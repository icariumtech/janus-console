# Phase 37: Fixed-Position Doors - Context

**Gathered:** 2026-12-01
**Status:** Ready for planning

<domain>
## Phase Boundary

Every door in every deckplan has an explicit, ship-unique `id` and a fixed `position`. `along` doors are converted by a re-runnable command. From then on, any deckplan with a structurally invalid door (an `along` door, a missing or duplicate id, or an unknown status) is refused on save (editor, data PUT, MCP) and refuses to render on load. `svg_to_map.py` emits only fixed-position doors with ids. Server, app, MCP and the Blender export share one five-value door-status list (BROKEN removed). Schema docs and janus-skills describe only fixed-position doors.

Out of scope: door dragging in the editor (EDIT-08, Phase 42), 3D door rendering (Phase 38/39), Blender write-back (Phase 43).

</domain>

<decisions>
## Implementation Decisions

### Door ids
- **D-01:** Doors without an id (cronus 82 of 83, demeter all 70) get readable ids of the form `<room>_door_N`, the convention somnus, patrol_gunboat and campaign ship already use (e.g. `engineering_door_0`). Existing ids are never changed. — **Reversibility:** costly — ids key the runtime door state and will be the addressing key for MCP edits, Blender write-back and door drag.
- **D-02:** The conversion also migrates live `ActiveView.encounter_door_status` keys from each old derived id (`a__b__index` / `a__exterior__index`) to its new explicit id, so door state the GM has set is kept.
- **D-03:** After conversion `id` is **required**. A door without one is a structural error, the same as `along`: refused on save, and the map refuses to render. Delete `deriveId` (`doorNormalizer.ts`) and `_derive_door_id` (`gm_data_mapedit.py`). Update the MCP doc string that describes the `<roomA>__<roomB>__<index>` id form. — **Reversibility:** costly — removing the fallback touches the TS normalizer, mapedit, MCP and tests.
- **D-04:** Door ids must be unique across the whole ship or location (all decks), not just within a deck. A duplicate id is a structural error. Every current map already satisfies this.

### Door status list
- **D-05:** **BROKEN is removed everywhere.** The one list is `OPEN | CLOSED | LOCKED | SEALED | DAMAGED`. Remove BROKEN from `gm_data_mapedit.py` `_DOOR_STATUS_ENUM`, the `mcp_server.py` docs, `hologramStyle.ts` `DOOR_ALERT_STATUSES`, and `docs/schemas/schema-encounters.md` (including the "legacy alias" note). This overrides the research lean toward keeping BROKEN. — **Reversibility:** reversible — no shipped data uses BROKEN.
- **D-06:** A deckplan with `status: BROKEN` (or any unknown status) is rejected, and the message names the door. There is no silent alias. The conversion command rewrites any BROKEN it finds to DAMAGED.
- **D-07:** The list lives in one Python constant in `core`, used by `encounter_state`, mapedit, the loader/validator and MCP. A TS `DoorStatus` union mirrors it, and a parity test fails if they differ. `tools/blender/export_ship.py` imports or copies the Python list and is covered by the same parity test.

### How strict rejection is
- **D-08:** **Structural errors are strict:** an `along` door, a missing id, a duplicate id or an unknown status. On load the **whole map refuses to render** (the user's choice over dropping the door and rendering the rest).
- **D-09:** On a refused map the player display shows an **in-character fault screen** (terse JANUS-style text such as "DECKPLAN DATA CORRUPT // SCHEMATIC UNAVAILABLE"). It never shows door names or room ids.
- **D-10:** The GM sees the exact error (door id, or its rooms when there's no id, plus the reason) as an inline warning in the GM console map preview/editor, in the same style as the existing shaft warnings in `DeckplanPreviewPane`.
- **D-11:** **Geometry errors stay lenient:** a door that isn't on its shared wall, or overlapping doors, are dropped with a GM-visible warning and the rest of the map renders. (Confirmed 2026-12-02: planning found `EncounterMapRenderer` today drops off-wall doors but still *draws* overlapping ones and only logs `console.error`. Decision stands: overlapping doors are now dropped too — the later door in list order is dropped — and every geometry warning reaches the GM instead of only `console.error`.)
- **D-12:** **Save-time checks (server):** the editor save, data PUT of `deckplan.yaml` and the MCP write/edit tools refuse structural errors with a message naming the door. Geometry is **not** checked in Python. It shows up as editor warnings via the existing TS edge logic. There is no Python port of the polygon/shared-edge maths.

### Conversion and icarium rollout
- **D-13:** Conversion is a Django management command (`manage.py convert_doors`, with `--dry-run`). It is idempotent, so re-running it on converted data does nothing. It converts files in the data directory and migrates ActiveView door-status keys (D-02) in one run. It works the same locally and inside the icarium container (`docker compose exec`).
- **D-14:** It edits by **surgical text patch**: it rewrites only door lines or blocks (adds `id:`, replaces `along:` with `position: {x, y, angle}`, changes BROKEN to DAMAGED) and keeps comments, flow style `{...}`, key order and every other line byte-for-byte. It never loads and re-dumps the YAML.
- **D-15:** It pins ids (D-01) as a separate pass or commit before any `along` is converted, as the roadmap note requires. It records before/after snapshots of `{x, y, width, rooms, status}` per door, and the conversion is verified against them (same door, same place within tolerance, same state).
- **D-16:** **Rounding:** a converted position snaps to a 0.25 cell, matching `svg_to_map.py`, only if the snapped point still lies on the shared wall. Otherwise (diagonal edges) it keeps the fewest decimals from 3 up to 6 that still put the point within the renderer's 1e-4 on-wall tolerance (amended 2026-12-02: plain 3 decimals can push a diagonal-wall door off the wall). The snapshot comparison allows for that snap.
- **D-17:** **Cronus:** commit `data/ships/cronus/` as-is first (it's currently untracked), then pin ids, then convert, so it gets the same diff and snapshot trail as the other maps.
- **D-18:** **icarium:** the phase ships the command plus a short runbook; it does **not** touch live data. Runbook order: deploy, then immediately `convert_doors --dry-run`, then the real run, before any session. The few-minute fault-screen gap is accepted. There's no auto-convert on container start and no two-stage deploy. — **Reversibility:** one-way — the live campaign data on icarium is rewritten and isn't in git, so the runbook must say to back up first.

### Claude's Discretion
- The id counter in `<room>_door_N` is per first-listed room, continuing after any existing ids for that room. Exterior doors use their single room.
- `svg_to_map.py`: the single-shared-edge case (today `along: 0.5`) emits a fixed `position` at the shared-edge midpoint, rounded per D-16. Every emitted door gets a D-01 id.
- Where the TS structural validator lives (a reduced `doorNormalizer.ts` or a new `doorValidator.ts`) and how the GM warning reaches the preview.
- Exact wording of the player fault screen, as long as it matches the JANUS tone and names nothing (D-09).
- How the Blender exporter shares the status list (import vs copy), as long as the parity test covers it.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope and requirements
- `.planning/ROADMAP.md` §"Phase 37: Fixed-Position Doors" — goal, success criteria, notes (pin ids first, snapshots, re-runnable conversion, along counts)
- `.planning/REQUIREMENTS.md` — DOOR-01..05, plus "Out of Scope: relative (`along`) door placement"

### Research findings
- `.planning/research/PITFALLS.md` §3 (door ids derived from list position) — why ids must be pinned before conversion
- `.planning/research/ARCHITECTURE.md` — F8 / P2 (status enum drift, BROKEN breaks the Blender build); `types/encounterMap.ts` changes
- `.planning/research/SUMMARY.md` §"Phase 2: Fixed-position doors" — the deliverables list (`doorValidator`, svg_to_map, docs)

### Schema and docs (update in the same commit as code, per CLAUDE.md Schema Sync)
- `docs/schemas/schema-encounters.md` — door fields table (~L170), status enum and BROKEN alias note (~L196-198); remove `along`
- `../janus-skills/skills/janus-import-deckplan/SKILL.md`, `../janus-skills/skills/janus-add-ship/SKILL.md`, `../janus-skills/skills/janus-player-ship/SKILL.md` — currently mention `along`; edit directly (never `janus-skills/resources/schema-*.md`)

### Code touched
- `src/components/domain/encounter/doors/doorNormalizer.ts` — B-rel path, `deriveId`, overlap detection
- `src/components/domain/encounter/EncounterMapRenderer.tsx` ~L612-640 — current lenient door fallback
- `src/types/encounterMap.ts` — `AuthoredDoorRel`, `DoorStatus` (L67), and the stray status union at L144
- `src/components/domain/hologram/hologramStyle.ts` L46 — BROKEN in `DOOR_ALERT_STATUSES`
- `src/components/gm/views/deckplan/` — `DeckplanPreviewPane` (shaft-warnings pattern), `deckplanYamlEdits.ts` (surgical patch builders)
- `core/encounter_state.py` L56 — `VALID_DOOR_STATUSES`
- `core/views/gm_data_mapedit.py` L27, L53 — `_DOOR_STATUS_ENUM`, `_derive_door_id`
- `core/views/gm_data_files.py` — data PUT validation hook point
- `mcp_server.py` ~L179, L212 — derived-id docs, status docs
- `tools/svg_to_map.py` `_build_doors` (~L813) and `tools/test_svg_to_map.py`
- `tools/blender/export_ship.py` L38 — `DOOR_STATUSES`
- `core/management/commands/sync_campaign_data.py` — existing management command pattern
- `core/tests/test_gm_api.py` (~L391, L505), `core/tests/test_encounter_state.py` — tests built on derived ids

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `doorNormalizer.ts`: the B-pos validation (point on shared or exterior edge) and overlap detection stay. The B-rel `along` maths (`pointAlong`, `polylinePointAt`) are what the converter needs to compute positions, so port them or reuse them for the one-off conversion before deleting them from the runtime path.
- `deckplanYamlEdits.ts` builders (`buildPositionEdit`, etc.): proven surgical, comment-preserving edits on the TS side. The Python converter follows the same principle.
- `DeckplanPreviewPane` shaft warnings: the existing UI pattern for named inline map warnings.
- `svg_to_map.py` already emits B-pos `{x, y, angle}` with 0.25 rounding via `edge_slot_angle` for multi-edge pairs. Extend it to the single-edge case.

### Established Patterns
- Runtime door state is `ActiveView.encounter_door_status`, a `{door_id: status}` JSON map, so renaming ids needs a key migration (D-02).
- Data directory files are hand-edited and AI-edited live on icarium, so changes must be minimal diffs with comments preserved.
- Flow-style door entries (`- {id: ..., rooms: [...], ...}`) in somnus/demeter; block style in cronus. The patcher must handle both.

### Integration Points
- Save paths: GM editor save, `gm_data_files` PUT, `gm_data_mapedit`, and MCP `patch_yaml` / `write_file` / `edit_map_element`. All go through the one Python structural validator.
- Load paths: the renderer (TS structural check, so the whole map is refused) and the GM preview (shows the warning).
- Current per-deckplan state: campaign ship 20 doors (12 along), base_alpha 5 (3), cronus 83 (82 along, 1 id), demeter 70 (0 along, 0 ids), patrol_gunboat 14 (6), somnus 18 (14). There are no implicit/default-0.5 doors and no BROKEN statuses in the data.

</code_context>

<specifics>
## Specific Ideas

- Example player fault screen: "DECKPLAN DATA CORRUPT // SCHEMATIC UNAVAILABLE" (terse ship-AI tone).
- The ids follow the existing somnus style `engineering_door_0` so the GM and the AI can say them out loud.

</specifics>

<deferred>
## Deferred Ideas

### Reviewed Todos (not folded)
- **Teach janus-skills to author deckplan default_view and deck rotation** (`2026-10-14-janus-skills-default-view-authoring.md`): it touches the same three skill files but covers view/rotation authoring, not doors. The user kept Phase 37 tightly scoped.

</deferred>

---

*Phase: 37-fixed-position-doors*
*Context gathered: 2026-12-01*
