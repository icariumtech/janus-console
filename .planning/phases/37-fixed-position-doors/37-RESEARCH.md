# Phase 37: Fixed-Position Doors - Research

**Researched:** 2026-12-01
**Domain:** Deckplan YAML door model, Django save/load validation, TypeScript door normalizer and renderer, Python SVG converter, Blender export pipeline
**Confidence:** HIGH for codebase facts (read or parsed this session); MEDIUM for the conversion-numerics approach (not yet prototyped); LOW items are listed in the Assumptions Log

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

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
- **D-11:** **Geometry errors stay lenient:** a door that isn't on its shared wall, or overlapping doors, are dropped with a GM-visible warning and the rest of the map renders. This is what `EncounterMapRenderer` does today, except the warning now reaches the GM instead of only `console.error`.
- **D-12:** **Save-time checks (server):** the editor save, data PUT of `deckplan.yaml` and the MCP write/edit tools refuse structural errors with a message naming the door. Geometry is **not** checked in Python. It shows up as editor warnings via the existing TS edge logic. There is no Python port of the polygon/shared-edge maths.

### Conversion and icarium rollout
- **D-13:** Conversion is a Django management command (`manage.py convert_doors`, with `--dry-run`). It is idempotent, so re-running it on converted data does nothing. It converts files in the data directory and migrates ActiveView door-status keys (D-02) in one run. It works the same locally and inside the icarium container (`docker compose exec`).
- **D-14:** It edits by **surgical text patch**: it rewrites only door lines or blocks (adds `id:`, replaces `along:` with `position: {x, y, angle}`, changes BROKEN to DAMAGED) and keeps comments, flow style `{...}`, key order and every other line byte-for-byte. It never loads and re-dumps the YAML.
- **D-15:** It pins ids (D-01) as a separate pass or commit before any `along` is converted, as the roadmap note requires. It records before/after snapshots of `{x, y, width, rooms, status}` per door, and the conversion is verified against them (same door, same place within tolerance, same state).
- **D-16:** **Rounding:** a converted position snaps to a 0.25 cell, matching `svg_to_map.py`, only if the snapped point still lies on the shared wall. Otherwise (diagonal edges) it keeps 3 decimals. The snapshot comparison allows for that snap.
- **D-17:** **Cronus:** commit `data/ships/cronus/` as-is first (it's currently untracked), then pin ids, then convert, so it gets the same diff and snapshot trail as the other maps.
- **D-18:** **icarium:** the phase ships the command plus a short runbook; it does **not** touch live data. Runbook order: deploy, then immediately `convert_doors --dry-run`, then the real run, before any session. The few-minute fault-screen gap is accepted. There's no auto-convert on container start and no two-stage deploy. — **Reversibility:** one-way — the live campaign data on icarium is rewritten and isn't in git, so the runbook must say to back up first.

### Claude's Discretion
- The id counter in `<room>_door_N` is per first-listed room, continuing after any existing ids for that room. Exterior doors use their single room.
- `svg_to_map.py`: the single-shared-edge case (today `along: 0.5`) emits a fixed `position` at the shared-edge midpoint, rounded per D-16. Every emitted door gets a D-01 id.
- Where the TS structural validator lives (a reduced `doorNormalizer.ts` or a new `doorValidator.ts`) and how the GM warning reaches the preview.
- Exact wording of the player fault screen, as long as it matches the JANUS tone and names nothing (D-09).
- How the Blender exporter shares the status list (import vs copy), as long as the parity test covers it.

### Deferred Ideas (OUT OF SCOPE)

### Reviewed Todos (not folded)
- **Teach janus-skills to author deckplan default_view and deck rotation** (`2026-10-14-janus-skills-default-view-authoring.md`): it touches the same three skill files but covers view/rotation authoring, not doors. The user kept Phase 37 tightly scoped.

Out of scope (from CONTEXT.md Phase Boundary): door dragging in the editor (EDIT-08, Phase 42), 3D door rendering (Phases 38/39), Blender write-back (Phase 43).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DOOR-01 | Every door in every shipped deckplan has an explicit `id` and a fixed `position`; no `along` doors remain, and existing door states (LOCKED, DAMAGED, ...) still apply to the same doors after conversion | Inventory below: 117 along doors and 152 id-less doors across six files. Conversion design in Architecture Patterns 3-4. Snapshot and state-key migration in Runtime State Inventory. |
| DOOR-02 | A deckplan containing an `along` door is rejected with a message naming the door, wherever it is loaded or saved (editor, loader, MCP) | Save paths all funnel through `safe_write_yaml` (gm_data_files.py:78). Three of four call sites currently turn ValueError into a generic 500, and two MCP tools drop the response body. See Common Pitfalls 5-6. |
| DOOR-03 | The Inkscape converter (`svg_to_map.py`) emits fixed-position doors with explicit ids | `_build_doors` (svg_to_map.py:813-871) emits `along: 0.5` and no ids. Emission at svg_to_map.py:1170-1192. svg tests run outside CI. |
| DOOR-04 | Server, app, MCP tools and the Blender export share one door-status list (BROKEN either valid everywhere or nowhere) | Five-plus status lists currently disagree (table in Current State). The Blender exporter already excludes BROKEN. |
| DOOR-05 | Schema docs and janus-skills skill instructions describe only fixed-position doors | docs/schemas/schema-encounters.md has `along` and BROKEN. The three named SKILL.md files contain no `along:` door syntax (see Pitfall 15). |
</phase_requirements>

## Summary

Phase 37 is a data migration plus a validator plus tooling change. The data side is well bounded: across the six shipped deckplans there are **210 doors**, of which **117 are `along` doors** (cronus 82, campaign ship 12, somnus 14, patrol_gunboat 6, base_alpha 3) and **152 have no `id`** (cronus 82, demeter 70). Demeter has no `along` doors at all, so the "pin ids first" step touches it only by adding ids. No shipped deckplan has an implicit (neither `along` nor `position`) door, no duplicate explicit id within a ship, and no BROKEN status. The status values in the data are only OPEN, CLOSED, LOCKED and SEALED.

Five findings change how the plan should be sequenced or scoped:

1. **Conversion geometry has to be pure Python at run time.** The runtime image is `python:3.12-slim` and Node appears only in the frontend-builder stage (docker/Dockerfile), and PyYAML is the only YAML library (requirements.txt). The converter must therefore port the B-rel geometry (`findSharedEdge`, `pointAlong`, `normalAngleDeg`, `exteriorPolyline`) and carry before-snapshots generated offline from the TS normalizer as fixtures. Of the 117 along doors, 80 are rect-to-rect, 32 polygon-to-polygon, 2 mixed and 3 exterior (all cronus). Circle rooms do not occur among them.
2. **Enabling rejection before conversion turns every along map into a fault screen.** The conversion must land before the strict validator is switched on, as the CONTEXT decision sequence already implies, and the plan should make that ordering explicit.
3. **The save paths do not currently surface a door-naming message.** PATCH, list-append and map-edit map a `ValueError` from `safe_write_yaml` to a generic HTTP 500 "Could not write file". The MCP `write_file` and `patch_yaml` tools call `raise_for_status()` without reading the body. Only `edit_map_element` surfaces 4xx bodies.
4. **Derived-id state and cached model artifacts are a hidden risk.** The cronus and demeter `model.glb` files (both untracked or regenerated artifacts) embed derived door ids such as `balcony__catwalk__18` and `bridge__path146__1`. `hologramStyle.ts:69` keys door status by `door_id`. The GM console's in-process payload cache also means the server must restart after conversion. Blender is not on PATH here, so the glb cannot be rebuilt in this environment.
5. **Several inputs are wrong and should be corrected in the plan.** ROADMAP and PITFALLS say cronus has "82 of 92" relative doors; the real count is 83 doors (82 along). The three janus-skills files named in CONTEXT do not contain `along:` door syntax. `docs/schemas/schema-encounters.md:193` says ids are auto-derived as `${room.id}_door_${index}`, but the code derives `a__b__index`, so the schema doc is already wrong.

**Primary recommendation:** sequence the work as (1) commit cronus as-is; (2) pin explicit ids on all 152 id-less doors in its own commit, with a before-snapshot fixture; (3) build the Python converter (pure text patch plus ported geometry), with dry-run, idempotency and snapshot verification, and run it on repo data; (4) switch on the strict validator on save and load only after the shipped data is converted; (5) unify the status list with BROKEN removed and parity tests; (6) update `svg_to_map.py`; (7) update docs and skills; (8) write the icarium runbook (no live data touched).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Structural door validation on write (along, missing or duplicate id, unknown status) | API / Backend (Django `safe_write_yaml` chokepoint) | — | Every save path (PUT, PATCH, list-append, map-edit) funnels through one function, so the server is the only place a refusal can be enforced for all writers, including MCP. |
| Structural door validation on load (whole-map refusal) | Browser / Client (EncounterMapRenderer) | API (none) | D-08 requires refusal at render time, and the renderer is the consumer. The server loads and ships the decks unchanged (data_loader.py:754-794). |
| GM-visible door warnings (D-10, D-11) | Browser / Client (GM preview, DeckplanPreviewPane) | — | Follows the existing shaft-warning strip pattern in the client. |
| Player fault screen (D-09) | Browser / Client (player display) | — | Pure presentation; must never include door names or room ids. |
| Door-status list (one source) | API / Backend (core constant, Django-free module) | Browser (TS union mirror), Blender (copy or import) | Server accepts and rejects statuses; TS and Blender mirror it with a parity test. |
| Id pinning and along-to-position conversion | Data file (YAML on disk) via Django management command | API (ActiveView state key migration) | One-off, re-runnable, runs in the container (`docker compose exec`). |
| Door-status state key migration | API / Backend (`var/active_view.json` via active_view_store) | — | State lives in a JSON file, not a database table (active_view_store.py:58). |
| svg-to-deckplan door emission | Tooling (Python CLI, tools/svg_to_map.py) | — | Emits ids and positions at generation time. |
| Blender export door validation | Tooling (tools/blender/export_ship.py) | Tooling (deckplan_to_json.mjs via Vite SSR) | Exporter loads the TS normalizer, so the TS change reaches the Blender build. |
| Schema and skill documentation | Static docs (docs/schemas, janus-skills repo) | — | docs/schemas is canonical; janus-skills resources/ is synced, not edited. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Django | 5.2.7 | Management command (`convert_doors`), `safe_write_yaml` callers, data endpoints | Already the backend; `core/management/commands/sync_campaign_data.py` is the pattern to copy (BaseCommand, add_arguments, handle). [VERIFIED: requirements.txt; core/management/commands/sync_campaign_data.py:1-40] |
| PyYAML | >=6.0 | Validation (`yaml.safe_load`) and conversion-side reads | The only YAML library in requirements.txt (no ruamel), so the converter must do line-level patching. [VERIFIED: requirements.txt] |
| TypeScript + Vitest | Vitest 2.1.9 (`node_modules/.bin/vitest`); `tsc --noEmit` via `pnpm run typecheck` | Normalizer, renderer, parity tests | Existing test runner in CI. [VERIFIED: pnpm vitest run output "RUN v2.1.9"; package.json scripts "typecheck": "tsc --noEmit", "test": "vitest run"] |
| `yaml` (npm) | ^2.9.0 | Parses deckplans in TS tests (migratedMaps) and in deckplanYamlEdits (CST with LineCounter) | Existing dependency. [VERIFIED: package.json:61 via grep] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Python stdlib `unittest` | — | `tools/test_svg_to_map.py` (19 tests) | DOOR-03 tests. Not run by CI. [VERIFIED: `python3 -m unittest tools.test_svg_to_map` printed "Ran 19 tests ... OK"] |
| Python stdlib `re`, `tempfile`, `os` | — | Surgical patching and atomic writes | Converter. Reuse `safe_write_yaml` for the write itself rather than writing a second writer. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Line-level text patch in Python | ruamel.yaml round-trip | Would preserve comments but adds a dependency not in requirements.txt. The TS side already patches by CST position, so line-level Python matches the established principle (D-14). |
| Pure-Python geometry port | Shelling out to Node and the TS normalizer from the command | Node is not in the runtime image (see Assumptions A1), so this would not run on icarium. Keep the TS normalizer as the offline oracle that generates the before-snapshot fixtures. |
| Django-free constant module | Constant inside `core/encounter_state.py` | Importing that from `tools/blender/export_ship.py` would pull in Django. `core/__init__.py` is empty (0 bytes), so a dedicated Django-free module is importable without side effects. |

**Installation:** none. This phase adds no external packages.

## Package Legitimacy Audit

Not required. This phase installs no external packages. The converter uses only the stdlib and PyYAML, which is already a dependency. Do not add a package without running the gate.

## Current State (verified inventory)

### Door counts per deckplan
Parsed with PyYAML this session (`decks[].doors[]`, all doors counted).

| Deckplan | Tracked in git | Doors | `along` | `position` | No `id` | Rooms per along door |
|----------|----------------|-------|---------|------------|---------|----------------------|
| data/campaign/ship/deckplan.yaml | yes | 20 | 12 | 8 | 0 | polygon-polygon |
| data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml | yes | 5 | 3 | 2 | 0 | rect-rect |
| data/ships/cronus/deckplan.yaml | **no (entire dir untracked)** | 83 | 82 | 1 | 82 | 77 rect-rect, 2 rect+polygon, 3 exterior |
| data/ships/demeter/deckplan.yaml | yes | 70 | 0 | 70 | 70 | n/a |
| data/ships/patrol_gunboat/deckplan.yaml | yes | 14 | 6 | 8 | 0 | polygon-polygon |
| data/ships/somnus/deckplan.yaml | yes | 18 | 14 | 4 | 0 | polygon-polygon |
| **Total** | | **210** | **117** | **84** | **152** | 80 rect-rect, 32 polygon-polygon, 2 mixed, 3 exterior |

- The cronus count is 83, not 92. ROADMAP "82 of 92" and PITFALLS.md §"Scale" are wrong on the denominator. [VERIFIED: parsed data/ships/cronus/deckplan.yaml]
- Cronus `deck_d` holds the one cronus position door, which has the explicit id `vehicle_ramp` (status SEALED, type blast_door). Existing ids must not change (D-01). [VERIFIED: data/ships/cronus/deckplan.yaml:889-893 read via grep context and parse]
- Explicit ids are unique within each ship (no duplicates per ship). Derived ids (`a__b__index`) computed for cronus (82) and demeter (70) have no cross-deck collisions, so the D-02 key mapping is unambiguous for those two ships. [VERIFIED: parse script, this session]
- No implicit doors (neither `along` nor `position`). The schema doc's default-0.5 rule (schema-encounters.md:167) therefore matters only for future authoring. [VERIFIED: parse, count 0]
- Every `status:` value in the six files is one of CLOSED, LOCKED, OPEN or SEALED. No BROKEN, and no inter-deck connection carries a status. [VERIFIED: parse; per-ship status counts equal door counts]

### Status and type lists in the repo (current drift)

| Location | Values | Contains BROKEN? |
|----------|--------|------------------|
| `core/encounter_state.py:56` | `VALID_DOOR_STATUSES = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}` | no |
| `core/views/gm_data_mapedit.py:27` | `_DOOR_STATUS_ENUM = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED', 'BROKEN'}` | **yes** |
| `tools/blender/export_ship.py:38` | `DOOR_STATUSES = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}` | no |
| `src/types/encounterMap.ts:67` | `export type DoorStatus = 'OPEN' \| 'CLOSED' \| 'LOCKED' \| 'SEALED' \| 'DAMAGED';` | no |
| `src/types/encounterMap.ts:144` (InterDeckConnection, not doors) | `status?: 'OPEN' \| 'CLOSED' \| 'LOCKED' \| 'DAMAGED';` | no (and no SEALED) |
| `src/components/gm/DoorStatusPopup.tsx:20-26` | OPEN, CLOSED, LOCKED, SEALED, DAMAGED | no |
| `src/components/domain/hologram/hologramStyle.ts:46` | `const DOOR_ALERT_STATUSES = new Set(['LOCKED', 'SEALED', 'DAMAGED', 'BROKEN']);` | **yes** (alert subset) |
| `mcp_server.py:212` (docs string) | `(OPEN|CLOSED|LOCKED|SEALED|DAMAGED|BROKEN)` | **yes** |
| `docs/schemas/schema-encounters.md:170` and `:196` | `OPEN \| CLOSED \| LOCKED \| SEALED \| DAMAGED \| BROKEN` plus alias note at :198 | **yes** |
| `svg_to_map.py:290` (`_parse_door_label`) | `status_map = {"locked": "LOCKED", "sealed": "SEALED", "open": "OPEN", "damaged": "DAMAGED"}` | no (never emits BROKEN) |

Behavioral consequence today: the mapedit `set` path accepts BROKEN (gm_data_mapedit.py:279 checks `_DOOR_STATUS_ENUM`), while `set_door_status` rejects it (encounter_state.py:61). The Blender build rejects BROKEN (export_ship.py:208), so a BROKEN deckplan breaks the Blender build. These match ARCHITECTURE.md F8 and P2.

Door type lists are the same shape. `_DOOR_TYPE_ENUM` (gm_data_mapedit.py:28), `DOOR_TYPES` (export_ship.py:37) and TS `DoorType` (encounterMap.ts:66) all hold `standard, blast_door, airlock, emergency, open` (the Python and Blender sets are written in different orders). Consider including the type list in the same parity test.

### Runtime door state
- `var/active_view.json` holds `encounter_door_status`. The file path comes from `_STATE_PATH = Path(os.environ.get('JANUS_STATE_PATH', _BASE_DIR / 'var' / 'active_view.json'))` (core/active_view_store.py:58). [VERIFIED: core/active_view_store.py:58]
- The local copy has two keys, both explicit somnus ids and therefore unaffected by the conversion: `cargo_door_1` (OPEN) and `computer_core_door_1` (OPEN). [VERIFIED: parsed var/active_view.json]
- The icarium copy under `/opt/stacks/janus/data` was not inspected (no SSH in this session). Its state is unknown.

### Existing consumers of the derived id
- `doorNormalizer.ts:683-692` (`deriveId`) returns `authored.id` if set, else `${aId}__${bId ?? 'exterior'}__${index}`. [VERIFIED: doorNormalizer.ts:683-692 read]
- `gm_data_mapedit.py:53-66` (`_derive_door_id`) replicates it. [VERIFIED: read]
- `mcp_server.py:179` describes `<roomA>__<roomB>__<index>` for `find_map_element`. [VERIFIED: grep]
- `docs/schemas/schema-encounters.md:47-49` documents the derived form for `edit_map_element`. [VERIFIED: grep]
- `core/tests/test_gm_api.py:369-525` builds fixtures and assertions on `mess_hall__main_corridor__0` and `mess_hall__exterior__1`. [VERIFIED: grep]
- `tools/blender/deckplan_to_json.mjs:79` calls `normalizeDoor(d, deck.rooms, i)` and writes `id: n.id` to the JSON the Blender build uses. [VERIFIED: grep]

## Architecture Patterns

### System Architecture Diagram

```
WRITE PATHS (all must be refused when structurally invalid)
  GM editor (Monaco)  --PUT /api/gm/data/<path>-->  api_gm_data_file (gm_data_files.py:240)  --+
  MCP write_file      --PUT /api/gm/data/<path>-->  (same)                                   --+
  MCP patch_yaml      --PATCH /api/gm/data/<path>-> api_gm_data_file (gm_data_files.py:261)  --+
  MCP edit_map_element--> /api/gm/data-map-edit/     gm_data_mapedit.py:179  (yaml.dump!)     --+
  list-append         --> api_gm_data_list_append (gm_data_files.py:372)                       --+
  manage.py convert_doors (NEW, surgical text patch, no yaml.dump)                             --+
  svg_to_map.py (CLI / MCP upload_svg_map)  --> writes deckplan.yaml                           --+
                                                                                               v
                                       safe_write_yaml (gm_data_files.py:78)
                                       [NEW: structural validator for deckplan files]
                                                                                               v
                                       data/**/deckplan.yaml  (atomic write)

LOAD PATH
  data/**/deckplan.yaml -> DataLoader.load_deckplan (data_loader.py:754)
     -> payload_builder (payload_builder.py:75,185) -> SSE -> client
     -> EncounterMapRenderer: normalizeDoors (EncounterMapRenderer.tsx:612)
        [NEW: structural check first -> refuse whole map -> fault screen (D-09)]
     -> GM preview (DeckplanPreviewPane): warnings strip (D-10)

BLENDER BUILD
  deckplan_to_json.mjs (Vite SSR loads doorNormalizer.ts; per-door try/catch) -> deckplan_to_blend.py -> export_ship.py (DOOR_STATUSES)
  [DOOR_STATUSES must match the one list; parity test]
```

### Recommended Project Structure

New and changed files (suggested; the planner decides final names):

```
core/
├── door_contract.py            # NEW Django-free: DOOR_STATUSES, structural validator (no Django import)
├── door_convert.py             # NEW pure text patch + ported geometry (no Django import, testable)
├── encounter_state.py          # CHANGED: VALID_DOOR_STATUSES imports the contract constant
├── views/gm_data_files.py      # CHANGED: safe_write_yaml calls validator; 400 path for structural errors
├── views/gm_data_mapedit.py    # CHANGED: drop _derive_door_id and BROKEN; validate after merge
├── management/commands/convert_doors.py   # NEW (pattern: sync_campaign_data.py)
└── tests/
    ├── fixtures/doors/         # NEW before-snapshots (generated offline from TS normalizer)
    └── test_door_convert.py    # NEW
src/components/domain/encounter/doors/
├── doorNormalizer.ts           # CHANGED: rejects along, requires id, validates status; deriveId removed
└── doorValidator.ts            # NEW (or reduced normalizer; discretion)
src/types/encounterMap.ts       # CHANGED: AuthoredDoorRel removed; DoorStatus unchanged (5 values)
tools/svg_to_map.py             # CHANGED: _build_doors emits position + id
tools/test_svg_to_map.py        # CHANGED: new door assertions
tools/blender/export_ship.py    # CHANGED: DOOR_STATUSES loaded from contract (see Pattern 5)
```

### Pattern 1: Single structural validator behind `safe_write_yaml` (save) and the renderer (load)

**What:** One Python function returns a list of structured errors for a parsed deckplan. Each error carries the door id (or rooms when no id) and a reason. Every save path calls it through `safe_write_yaml`. The renderer runs the TS equivalent before any geometry.

**When to use:** every write of a `deckplan.yaml`, and every render.

**Why:** the save paths are already unified by `safe_write_yaml` (gm_data_files.py:78, called from PUT at :247, PATCH at :290, list-append at :431, and map-edit at gm_data_mapedit.py:341). Adding the check once there covers the editor, data PUT, MCP and map-edit. It does not cover the `DataLoader` read path, which is fine because D-08 puts the load refusal in the client.

**Design note:** `safe_write_yaml` is generic. Gate the deckplan check on the path (the file is named `deckplan.yaml`) or pass the validator in explicitly. Do not hard-code path checks in the four callers.

### Pattern 2: Surgical line patch for each door entry (both YAML styles)

**What:** Find each door entry and change only the affected line or span. The repo has two door layouts:
- Flow style, one line per door, as in somnus: `  - {id: engine_core_door_0, rooms: [engine_core, corridor_1], type: standard, status: CLOSED, along: 0.5}` (somnus/deckplan.yaml:242). [VERIFIED: grep]
- Block style, one key per line, as in cronus: `    along: 0.5` on its own line (cronus/deckplan.yaml:110, 115, 120, 125, 130), and `  - rooms: [vehicle_bay]` followed by `    position: {...}` (cronus deck_d). [VERIFIED: grep]
- Demeter uses flow style with `position` and no ids, for example `  - {rooms: [janus, corridor_1], position: {x: 8, y: 65, angle: 90}, type: blast_door, status: CLOSED}` (data/ships/demeter/deckplan.yaml:382). [VERIFIED: grep of data/ships/demeter/deckplan.yaml:382-391]
- Patrol_gunboat is flow style with explicit ids and `along`, for example `  - {id: engineering_door_0, rooms: [engineering, corridor_3], type: standard, status: CLOSED, along: 0.5}` (data/ships/patrol_gunboat/deckplan.yaml:153). [VERIFIED: grep of data/ships/patrol_gunboat/deckplan.yaml:153-155]

**Steps for each along door (proposed design):**
1. Locate the door's span (flow: the `{...}` on one line; block: from the `- ` line to the next `- ` line at the same indent).
2. Replace the `along: <f>` token (or line) with `position: {x: X, y: Y, angle: A}`, keeping its surrounding text and comments.
3. For a pinned id, insert `id: <value>, ` after the opening `{` (flow) or add an `    id: <value>` line (block).
4. Re-parse the whole file and assert that only the door keys changed (semantic diff of `parse(before)` vs `parse(after)` restricted to the touched door, per PITFALLS §"round-trip").

### Pattern 3: Geometry port of the B-rel resolver (oracle = TS normalizer)

The Python command must reproduce, for each along door, the same `x, y, angle` that the TS normalizer produces at runtime. The relevant TS code:
- `findSharedEdge(roomA, roomB)` picks the **longest** shared segment (doorNormalizer.ts:265; header comment at :29-31 says disjoint shared segments are reduced to the longest one).
- `pointAlong(s, t)` linearly interpolates a fraction along a segment (doorNormalizer.ts:100-108; comment at :100 "Linearly interpolate a point fraction `t` along segment `s`").
- `normalAngleDeg(s)` gives the door angle (doorNormalizer.ts:80).
- `exteriorPolyline(room)` walks the full exterior boundary for exterior doors (doorNormalizer.ts:359); `polylinePointAt` (:405) finds the point at a fraction of arc length.
- `validateAlongFits` (:648) checks the door width fits inside the edge.

Only rect and polygon rooms occur in the along set (no circle), so the circle branch (doorNormalizer.ts:226, 64-gon approximation) does not need a Python port for this phase.

**Rounding (D-16):** `round(x*4)/4` on each coordinate, accepted only if the rounded point still lies on the shared segment within EPS (use the same projection test as `projectOntoSeg` at :121). Otherwise keep the 3-decimal value. The existing svg code rounds without that check (svg_to_map.py:854-855), so the on-wall test is new in both places.

**Tolerance:** rounding to the nearest 0.25 moves a coordinate by at most 0.125 cell, so the snapshot comparison needs an explicit tolerance of at least 0.125 on snapped doors and a tight tolerance (for example 1e-3) on unsnapped ones. [ASSUMED: arithmetic of nearest-0.25 rounding]

### Pattern 4: Conversion order and idempotence (D-13, D-15)

1. `--dry-run`: parse each file, build the before-snapshot in memory, print counts and the planned edits. Writes nothing.
2. Pin pass: add ids to every door lacking one, using `<room>_door_N` where room = first-listed room and N continues from the count of existing `<room>_door_N` ids for that room (Claude's Discretion). Ids are unique across the ship (D-04). Commit this as its own step.
3. Convert pass: for each `along` door compute position (Pattern 3) and patch the span (Pattern 2).
4. BROKEN to DAMAGED (D-06). Note: none exist in the data today.
5. State migration (D-02): for each key in `encounter_door_status` that equals a derived id `a__b__index` (or `a__exterior__index`), rename it to the new explicit id. The index is the door's position in its deck's `doors` list **as it was before the pin pass**, so compute the derived id from the original list before any edit. Write atomically.
6. Verify: re-parse, compare against the snapshot fixture (same id-to-door mapping, same rooms, width, status, position within tolerance).
7. Idempotence: a second run finds no `along`, no id-less door and no derived-key state, and changes nothing.

### Pattern 5: One status list, imported where possible

- Python: one Django-free module (for example `core/door_contract.py`) defines `DOOR_STATUSES`. `encounter_state.py`, `gm_data_mapedit.py`, the validator and the MCP docs string consume it. `core/__init__.py` is empty, so importing the module has no Django side effects. [VERIFIED: core/__init__.py is 0 bytes]
- Blender: `export_ship.py` imports `bpy` at module top (export_ship.py:20, `import bpy, bmesh, json, math, os, sys`). It cannot import a Django module but can load a Django-free file by path with `importlib.util.spec_from_file_location`, or it can keep a copy and let the parity test compare the two. The repo already uses `sys.path.insert(0, HERE)` for `holo_lib` (export_ship.py:26-27), so a path-based import is consistent with existing code.
- TS: the `DoorStatus` union stays a hand-written union; a vitest parity test reads the Python constant from the source file text and asserts equal sets. The same test reads `export_ship.py` text for `DOOR_STATUSES` and `hologramStyle.ts` for `DOOR_ALERT_STATUSES` (subset check).

### Pattern 6: Whole-map refusal in the renderer (replacing the lenient path)

The current code path (EncounterMapRenderer.tsx:612-640) normalizes all doors and, on any exception, retries per door and silently drops failures (with one `console.error`). D-08 needs the opposite: a structural error refuses the whole map. Geometry errors (D-11) keep the per-door drop, but now with a GM-visible warning. Implement a structural pass (`along`, missing id, duplicate id, unknown status) that runs before `normalizeDoors`, returns a refusal result, and let the caller render the fault screen instead of the map. The per-door fallback should only ever see geometry errors.

### Anti-Patterns to Avoid
- **`yaml.dump` in any conversion path.** gm_data_mapedit.py:340 already re-dumps the whole deckplan on every map-edit, which discards comments and flow style. The converter must not copy this (D-14).
- **Using the TS normalizer's derived index after editing.** Compute derived keys from the original list order (Pattern 4 step 5).
- **Enabling strict rejection before the conversion lands.** Every along map becomes a fault screen (D-18 accepts a gap only for icarium, after deploy).
- **Shelling out to Node from the management command.** Node is not in the runtime image (Assumptions A1).
- **Letting the renderer keep a per-door silent drop for structural errors.** It hides exactly the errors D-08 says must refuse the map.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Shared-edge and exterior geometry for along doors | A new geometry implementation | Port the existing TS functions named in Pattern 3 and check against the TS oracle | Two geometries will drift. The before-snapshot must come from the TS normalizer. |
| Comment-preserving YAML edits | A YAML round-trip writer | Line-level text patch (Pattern 2) | PyYAML cannot preserve comments and ruamel is not a dependency. |
| Atomic file write | A second writer | `safe_write_yaml` (gm_data_files.py:78) | Already used by PUT, PATCH, list-append and map-edit. |
| Status list in six places | Hard-coded literals | One Django-free constant plus a parity test | The enum drift (F8/P2) is already in the repo. |
| Path containment for the new command | Ad-hoc path checks | The `resolve()` plus `is_relative_to(data_root)` pattern from gm_data_files.py:210-215 | Already the project's traversal guard. |
| Door-id generation in svg_to_map | A new id scheme | The D-01 `<room>_door_N` scheme with a per-room counter over the deterministic `ordered_ids` loop (svg_to_map.py:820-871) | Deterministic ordering makes re-runs produce stable ids. |

**Key insight:** this phase is mostly about not creating a second definition of anything. Every row above is a place where a parallel implementation would silently disagree with the runtime.

## Runtime State Inventory

This is a migration phase (door id rename, status-key migration, status removal). Each category is answered explicitly.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| **Stored data** | `var/active_view.json` key `encounter_door_status` (local copy: `cargo_door_1`, `computer_core_door_1`, both explicit and unaffected). Derived-id keys (`a__b__index`) for cronus and demeter appear only if the GM has set a status on those doors. The icarium copy was not inspected. | **Data migration** inside `convert_doors` (D-02): remap each derived key to its explicit id, using the pre-pin derived id computed from the original list. Open question on BROKEN values in state (Open Questions Q1). |
| **Live service config** | The running server holds an in-process payload cache (`invalidate_payload_cache`, core/views/active_view.py:25-29 calls `_builder.invalidate_stable_cache()`), and a separate management process cannot reach it. The MCP server (mcp_server.py) has its own docstrings with the derived id form and the BROKEN list. | **Restart** the icarium container or gunicorn after conversion (runbook). The MCP server docs change needs its process restarted too. |
| **OS-registered state** | None found in the repo. The icarium host was not inspected. | None (no OS registrations reference door ids or statuses, as far as the repo shows). |
| **Secrets and env vars** | `JANUS_STATE_PATH` overrides the state file path (core/active_view_store.py:58). A grep of yml, Dockerfile and sh files for `JANUS_STATE_PATH` returned nothing. No env var names door ids or statuses. | None. |
| **Build artifacts / installed packages** | `data/ships/cronus/model.glb` (untracked, 472,376 bytes, generated 2026-11-30) contains derived door_id strings such as `balcony__catwalk__18`, `bridge__junction_b1__0`. `data/ships/demeter/model.glb` contains `bridge__path146__1`, `cabin_1__living_quarters__8`. `hologramStyle.ts:69` looks up `doorStatus[extras.door_id]`, so door status on those glb nodes stops matching after the rename. `tools/blender/out/*.blend` (not inspected). | **Rebuild** `model.glb` for cronus and demeter with `tools/blender/ship.sh build <slug>` on a machine with Blender (not available here). Otherwise add a stale-model note. Phase 44 owns the formal stale-model warning. |

**The canonical question:** after every file in the repo is updated, what runtime systems still have the old string cached, stored or registered? Answer: the ActiveView state file (derived keys, icarium only if the GM set any), the in-process server cache (restart), the cronus and demeter glb artifacts (rebuild), and the janus-skills synced copy of `schema-encounters.md` (replaced by the sync workflow on the next push to janus-console main).

## Common Pitfalls

### Pitfall 1: Demeter needs ids too
**What goes wrong:** the plan pins ids only on the 82 cronus doors because the roadmap note mentions only along doors.
**Why it happens:** the note is written about `along` conversion. Demeter has 70 position doors and no ids, and D-01/D-03 require ids everywhere.
**How to avoid:** the pin pass covers 152 doors (cronus 82, demeter 70). Demeter's glb also needs a rebuild (Build artifacts row).
**Warning signs:** a validator run on demeter returns "missing id" errors after the phase lands.

### Pitfall 2: Derived ids are list positions
**What goes wrong:** the door list is reordered or edited between snapshot and migration, and the state key maps to a different door.
**Why it happens:** `index` in `deriveId` is the position in the deck's `doors` array (doorNormalizer.ts:683-692; deckplan path in deckplan_to_json.mjs:79).
**How to avoid:** derive old keys from the original list and migrate in the same run, before any edit. Verify with the snapshot that each key maps to the same `{rooms, status}` before and after.
**Warning signs:** a door's status changes after the migration without a GM action (PITFALLS Critical Pitfall 3).

### Pitfall 3: Enabling strict rejection before conversion
**What goes wrong:** the validator is switched on while along maps are still on disk, so every along map shows the fault screen.
**How to avoid:** order the commits so the data conversion lands first, and the validator's enforcement lands in the same or a later commit. Test "converted data passes the validator" before turning it on.

### Pitfall 4: The renderer's lenient path must be replaced, not extended
**What goes wrong:** the new structural check is added on top of the existing try/catch that drops bad doors (EncounterMapRenderer.tsx:612-640). A structural error then still renders the rest of the map.
**How to avoid:** Pattern 6. Keep the per-door fallback only for geometry errors (D-11).

### Pitfall 5: Save-path errors are turned into generic 500s
**What goes wrong:** a structural refusal from `safe_write_yaml` is raised as `ValueError`, and three of the four callers catch it and return a generic error. PUT returns 400 with the message (gm_data_files.py:249-251). PATCH, list-append and map-edit return 500 "Could not write file":
- PATCH: `except (yaml.YAMLError, ValueError, OSError):` then `return JsonResponse({'error': 'Could not write file'}, status=500)` (gm_data_files.py:290-293).
- map-edit: `except (yaml.YAMLError, ValueError, OSError):` returns `{'error': 'Could not write file'}` with status 500 (gm_data_mapedit.py:341-344).
- list-append: `except (yaml.YAMLError, ValueError, OSError):` at gm_data_files.py:432.

**How to avoid:** introduce a distinct exception type (for example `DoorStructureError(ValueError)` with the list of errors) and map it to a 400 response carrying the door-naming message in all four callers. Test each path.

### Pitfall 6: MCP tools drop the response body
**What goes wrong:** the server returns a clean 400 with the door name, and the MCP client shows an `HTTPStatusError` without the message.
**Why it happens:** `write_file` (mcp_server.py:107) and `patch_yaml` (mcp_server.py:162) call `r.raise_for_status()` without reading the body. `edit_map_element` is the one tool that surfaces 4xx bodies (mcp_server.py:238-241, with the comment "crafted rather than a generic '400 Bad Request'").
**How to avoid:** make `write_file` and `patch_yaml` surface the 4xx body the way `edit_map_element` does, or a shared helper does it for all three.

### Pitfall 7: Map-edit re-dumps the whole file
**What goes wrong:** any `edit_map_element` call rewrites the entire deckplan in block style (gm_data_mapedit.py:340 `yaml.dump(data, default_flow_style=False, allow_unicode=True)`). That loses comments and changes the flow-style doors in somnus and demeter.
**Why it matters:** D-14 keeps the converter surgical, but the MCP map-edit route will still rewrite files. This is existing behavior, and the plan must say whether to keep it (Open Question Q5).

### Pitfall 8: Stale protection message in map-edit
**What goes wrong:** the message at gm_data_mapedit.py:272-276 says "door ids are derived from room ids". After D-03 this is false.
**How to avoid:** update the message and its test in test_gm_api.py.

### Pitfall 9: `normalizeDoor` does not validate status
**What goes wrong:** the status is copied through unchanged (`status: authored.status`, doorNormalizer.ts:567). Typos reach the renderer.
**How to avoid:** the structural pass (Pattern 6) must check status against the five-value list.

### Pitfall 10: The Blender build keeps its own error policy
**What goes wrong:** `deckplan_to_json.mjs` normalizes each door in a try/catch and turns failures into warnings (lines 75-83), so the exporter keeps going and drops the door. Under the new rules this silently changes what gets built.
**How to avoid:** decide the exporter's policy (Open Question Q2). The most consistent choice is to fail the export on structural errors, matching `export_ship.py`'s existing abort-on-error behavior (its header says validation errors abort the export).

### Pitfall 11: Snap rule is new in both converters
**What goes wrong:** the svg code rounds positions with `round(mid[0] * 4) / 4` and no on-wall check (svg_to_map.py:854-855), so a diagonal edge can be pushed off the wall. The D-16 rule must be added to the Python converter and to `_build_doors` together.
**How to avoid:** a single shared helper in `core/door_convert.py` (or in a tools module both can import) implements snap-if-on-wall, and both call it.

### Pitfall 12: Two YAML door layouts
**What goes wrong:** the patcher handles flow style only and misses block-style cronus doors, or the reverse.
**How to avoid:** test both layouts on fixtures from cronus (block) and somnus (flow). Include a case with a trailing comment on the `along:` line.

### Pitfall 13: Circle rooms are approximated
**What goes wrong:** circle-room doors converted through the normalizer are 64-gon approximations (doorNormalizer.ts:25-26 header). None of the 117 along doors is on a circle room today, so this only matters for future authoring.
**How to avoid:** record it in the converter docstring; the validator does not need to reject circle-room doors.

### Pitfall 14: Inter-deck status union
**What goes wrong:** `InterDeckConnection.status` (encounterMap.ts:144) omits SEALED. It is not a door, and no data uses it.
**How to avoid:** leave it alone or fold it into the parity test as a deliberate subset (Open Question Q3).

### Pitfall 15: Several inputs are wrong
**What goes wrong:** the plan follows an incorrect input.
- ROADMAP and PITFALLS say cronus has "82 of 92" doors. The real count is 83. [VERIFIED: parse]
- CONTEXT says the three janus-skills files "currently mention `along`". Grep finds no `along:` door syntax in `janus-import-deckplan/SKILL.md`, `janus-add-ship/SKILL.md` or `janus-player-ship/SKILL.md`. The only "along" hits are prose ("runs along the deck's grid x"). Those files reference doors only generically (`doors:` at janus-import-deckplan/SKILL.md:182-183, "doors from step 7" at :182, and `detect_doors` at :73). DOOR-05 work there is to describe the fixed-position id and position output of `svg_to_map.py`, not to delete `along`. [VERIFIED: grep]
- `docs/schemas/schema-encounters.md:193` says ids are auto-derived as `${room.id}_door_${index}`. The code derives `a__b__index`, so the doc is wrong today. The rewrite must describe the D-01 scheme.
- The derived-id default described at schema-encounters.md:167 ("default 0.5 = centre") applies to authoring, and the validator makes it invalid.

### Pitfall 16: svg tests are outside CI
**What goes wrong:** a DOOR-03 regression passes CI. The workflow runs `pnpm run typecheck` (docker-publish.yml:33), `pnpm vitest run` (:36) and `python manage.py test core` (:56), and nothing runs `tools/test_svg_to_map.py`. [VERIFIED: grep of .github/workflows/docker-publish.yml]
**How to avoid:** add a CI step or a Django test wrapper for the svg tests, and say so in the plan.

### Pitfall 17: Blender-built glb keeps old ids
See Runtime State Inventory (Build artifacts). The phase changes the YAML, not the glb. Either rebuild the glb (needs Blender) or record that cronus and demeter hologram door status is stale until rebuilt.

### Pitfall 18: svg ids must be deterministic
**What goes wrong:** re-running `svg_to_map.py` on the same SVG yields different ids, and the state keys drift.
**How to avoid:** the counter must follow the deterministic `ordered_ids` loop (svg_to_map.py:820-871). Add a re-run equality test.

## Code Examples

### Existing refusal pattern to reuse (verified)
```python
# core/encounter_state.py:56-64
VALID_DOOR_STATUSES = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}

def set_door_status(connection_id: str, door_status: str) -> dict:
    """Set a door's runtime status. Raises ValueError for unrecognized statuses."""
    if door_status not in VALID_DOOR_STATUSES:
        raise ValueError(
            f"Invalid door_status '{door_status}'. Must be one of: {', '.join(sorted(VALID_DOOR_STATUSES))}"
        )
```
Source: core/encounter_state.py:56-64 (opened this session). The PUT handler already maps `ValueError` to HTTP 400 (core/views/gm_data_files.py:250-251), which is the shape the structural refusal should follow (with a distinct exception type; see Pitfall 5).

### Proposed structural validator shape [ASSUMED: design only; values are the ones quoted above]
```python
# core/door_contract.py  (Django-free)
DOOR_STATUSES = frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'})  # values as in encounter_state.py:56

def door_label(door: dict) -> str:
    """Name a door for messages: its id, or its rooms when it has none."""
    if door.get('id'):
        return str(door['id'])
    return '[' + ', '.join(str(r) for r in door.get('rooms') or []) + ']'

def structural_errors(decks: list[dict]) -> list[str]:
    errors, seen = [], {}
    for deck in decks:
        for door in deck.get('doors') or []:
            label = door_label(door)
            if 'along' in door:
                errors.append(f"door {label}: 'along' is no longer supported; use position: {{x, y, angle}}")
            if 'position' not in door:
                errors.append(f"door {label}: missing position")
            if not door.get('id'):
                errors.append(f"door {label}: missing id")
            elif door['id'] in seen:
                errors.append(f"door {door['id']}: duplicate id (also on deck {seen[door['id']]})")
            else:
                seen[door['id']] = deck.get('id')
            if door.get('status') not in DOOR_STATUSES:
                errors.append(f"door {label}: status {door.get('status')!r} is not one of {sorted(DOOR_STATUSES)}")
    return errors
```

### Proposed flow-style span patch [ASSUMED: design only]
```python
import re
ALONG_FLOW = re.compile(r'\balong:\s*[0-9.]+')          # replaces one token inside {...}
ALONG_BLOCK = re.compile(r'^(\s*)along:\s*[0-9.]+(.*)$', re.M)  # replaces a whole block line; keeps trailing comment in group 2
```
The regexes must be applied only inside a door's span (Pattern 2 step 1), never across the file.

### Existing command skeleton to copy
```python
# core/management/commands/sync_campaign_data.py:1-40 (opened this session)
from django.core.management.base import BaseCommand

class Command(BaseCommand):
    help = 'Sync campaign data from filesystem to database'

    def add_arguments(self, parser):
        parser.add_argument('--location', type=str, help='Sync only a specific location (slug)')
        parser.add_argument('--clear', action='store_true', help='Clear all existing campaign data before syncing')

    def handle(self, *args, **options):
        ...
```
Add `--dry-run` as a `store_true` argument the same way.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Relational `along` door (B-rel) with derived ids | Fixed `position {x, y, angle}` with explicit `id` | This phase (37) | Removes list-position identity; enables glb and door-drag work in later phases. |
| Derived id `a__b__index` | Explicit `<room>_door_N` (D-01) | This phase | State keys are stable across edits. |
| BROKEN as a legacy alias for DAMAGED (schema-encounters.md:198) | BROKEN removed; the converter rewrites it to DAMAGED (D-05, D-06) | This phase | One list everywhere. |
| Lenient door normalization (drop and warn) | Structural refusal on load and save (D-08) | This phase | A bad map is no longer silently partial. |

**Deprecated / outdated:**
- `along` (B-rel) door form: removed from runtime, validator and svg output.
- `deriveId` and `_derive_door_id`: removed (D-03).
- BROKEN: removed from every list (D-05).
- The schema doc's auto-derive wording (schema-encounters.md:193): wrong today, rewrite it.

## Assumptions Log

> Claims tagged `[ASSUMED]`, or not verified by this session's tools, that the planner and discuss-phase should confirm before locking a decision.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The app runtime stage (`FROM python:3.12-slim AS app`, docker/Dockerfile) installs no Node. Basis: grep of the Dockerfile showed Node only in the frontend-builder stage. The full file was not read. | Standard Stack, Pattern 3, Anti-Patterns | If Node is present, a Node-based converter is possible. Pure Python is still the safer choice. |
| A2 | A Python port of `findSharedEdge`, `pointAlong`, `normalAngleDeg` and `exteriorPolyline` reproduces the TS output within the D-16 tolerance on all 117 along doors. Not prototyped. | Pattern 3 | If not, the snapshot check fails on conversion and the converter needs more of the TS geometry. |
| A3 | The icarium data and state match the repo copies. The roadmap says icarium is a separate copy (Backlog 999.1). | Runtime State Inventory | The icarium dry-run may find door keys or deckplan shapes not present locally. |
| A4 | A bulk conversion under the same snapshot and key migration is safe for the GM console's live door state on icarium. Basis: D-02 and D-15 as written; no icarium state was inspected. | Runtime State Inventory | Lost or moved door status for a live session. |
| A5 | The Django test suite runs under `python manage.py test core` with `pip install -r requirements.txt`. Django is not installed in the system Python here, so this was not run. | Validation Architecture | Validation commands need a venv before the plan can rely on them. |
| A6 | `ShipHologram` is the consumer of the cronus and demeter glb door statuses in the live app (hologramStyle.ts:69 keys by `door_id`). The exact render path was not traced. | Runtime State Inventory | If the glb is not used for these ships, the rebuild is lower priority. |
| A7 | Exporter behavior under structural errors has not been decided. `deckplan_to_json.mjs` currently warns and drops (lines 75-83). | Pitfall 10 | Blender builds may silently drop doors. |
| A8 | The Blender `export_ship.py` can load a Django-free constant file by path without side effects, since it already uses `sys.path.insert` for `holo_lib` (export_ship.py:26-27). Not executed (bpy is not available). | Pattern 5 | The parity test may need a text-parse fallback instead. |

## Open Questions

1. **BROKEN values in icarium state.**
   - What we know: D-06 covers deckplan BROKEN. No BROKEN status can be set through `set_door_status` (encounter_state.py:61).
   - What's unclear: whether the converter should also rewrite BROKEN in `encounter_door_status` on icarium.
   - Recommendation: rewrite to DAMAGED in the same D-02 pass and note it in the dry-run output.

2. **Blender exporter policy for structural errors.**
   - What we know: `deckplan_to_json.mjs` warns and drops (lines 75-83). `export_ship.py` aborts on its own validation errors (its header).
   - Recommendation: fail the export on structural errors. That matches D-08 and the exporter's existing behavior.

3. **Inter-deck `status` union (encounterMap.ts:144).**
   - Recommendation: leave it out of the door parity list and document it as a deliberate subset (no data uses it).

4. **Who rebuilds cronus and demeter `model.glb`, and when?**
   - What we know: Blender is not on PATH here, and `tools/blender/ship.sh build <slug>` needs it. The Blender MCP server failed to connect this session (CONNECTION_CLOSED).
   - Recommendation: add an explicit checkpoint for a human with Blender, or accept stale hologram door status for cronus and demeter until Phase 43/44.

5. **Keep or change the map-edit re-dump (gm_data_mapedit.py:340)?**
   - Recommendation: keep it out of scope for 37 (Phase 42 owns surgical editor edits), but make sure the structural validator runs on the merged data before the dump.

6. **Snapshot fields.**
   - D-15 lists `{x, y, width, rooms, status}`. Recommendation: add `angle`, since `position` includes it and the renderer uses it.

7. **Restart versus in-process invalidation after conversion.**
   - Recommendation: the runbook says restart the container. Alternatively, the command could POST to an endpoint that calls `invalidate_payload_cache()`, but that is more scope.

8. **`<room>_door_N` counter edge cases.**
   - Clarify how the counter treats a room whose existing `_door_N` ids are not contiguous (for example `cargo_door_0` and `cargo_door_2` already exist). Recommendation: continue from max+1, never reuse a number.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node / pnpm | Vitest, typecheck, deckplan_to_json.mjs | yes (pnpm at /home/gjohnson/.npm-global/bin/pnpm) | pnpm present; Vitest 2.1.9 ran | — |
| Vitest | Frontend tests | yes | 2.1.9 | — |
| Python 3 | svg tests, converter, scripts | yes (/usr/bin/python3) | not recorded | — |
| PyYAML | Parsing in scripts and the converter | yes (import succeeded) | not recorded | — |
| Django 5.2.7 | `manage.py test core`, convert_doors | **no** (ModuleNotFoundError: No module named 'django'); no `.venv` or `venv` in the repo | — | Create a venv and `pip install -r requirements.txt` before running Django tests (Assumption A5). |
| Blender | `ship.sh build`, glb rebuild | **no** (`command -v blender` empty) | — | Checkpoint for a human with Blender (Open Question Q4). |
| Blender MCP server | Blender tooling | **no** (failed to connect: CONNECTION_CLOSED) | — | Not needed for research; needed for any Blender-driven rebuild. |
| Docker | Container-run convert_doors | not checked | — | — |
| icarium host (ssh gjohnson@icarium, /opt/stacks/janus/data) | Live data dry-run | not inspected this session | — | Runbook (D-18). |

**Missing dependencies with no fallback:**
- Django environment for Python tests in this session: the Python test baseline could not be run. Plan the first wave to set up a venv (or run in CI).
- Blender for the cronus and demeter glb rebuild: needs a human checkpoint.

**Missing dependencies with fallback:**
- None beyond the above.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework (Python, Django) | Django `TestCase` via `manage.py test` (CI: docker-publish.yml:56, `python manage.py test core`) |
| Framework (Python, svg) | stdlib `unittest` (`python3 -m unittest tools.test_svg_to_map -v`); **not in CI** |
| Framework (TS) | Vitest 2.1.9 (`pnpm vitest run`, CI: docker-publish.yml:36) |
| Typecheck | `pnpm run typecheck` (`tsc --noEmit`, CI: docker-publish.yml:33) |
| Config file | none for Python (Django settings); `vitest.config.ts` for TS |
| Quick run (TS, doors) | `pnpm vitest run src/components/domain/encounter/doors` (baseline: 3 files, 54 tests pass, verified this session) |
| Quick run (svg) | `python3 -m unittest tools.test_svg_to_map -v` (baseline: 19 tests OK, verified this session) |
| Quick run (Python, deckplan and gm) | `python manage.py test core.tests.test_deckplan_data core.tests.test_gm_api core.tests.test_encounter_state` (not run: Django missing, Assumption A5) |
| Full suite | `pnpm run typecheck && pnpm vitest run && python manage.py test core && python3 -m unittest tools.test_svg_to_map` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DOOR-01 | Every shipped deckplan has explicit id and position, no along | Django | `python manage.py test core.tests.test_deckplan_data` (extend `_repo_deckplans()`, test_deckplan_data.py:31 glob) | Wave 0: add test method |
| DOOR-01 | Converted positions match before-snapshot (same door, place within tolerance, same state) | Django unit | `python manage.py test core.tests.test_door_convert` | Wave 0: new file and fixtures |
| DOOR-01 | Re-running convert_doors is a no-op; dry-run writes nothing | Django unit | same | Wave 0 |
| DOOR-01 | D-02 state keys remapped, explicit keys untouched | Django unit | same | Wave 0 |
| DOOR-02 | PUT, PATCH, list-append and map-edit refuse along, missing id, duplicate id, bad status, with the door named and a 400 | Django | `python manage.py test core.tests.test_gm_api` plus new `test_gm_data_files` | Wave 0 (touches Pitfall 5 paths) |
| DOOR-02 | Loader and renderer refuse the whole map on structural error; fault screen names nothing | Vitest | `pnpm vitest run src/components/domain/encounter/doors` plus renderer test | Wave 0 |
| DOOR-02 | GM preview shows a warning row with the door id | Vitest | `pnpm vitest run src/components/gm/views/deckplan` (`__tests__/DeckplanPreviewPane.shaftWarnings.test.tsx` exists as the pattern) | Wave 0 |
| DOOR-03 | svg emits id and position for every door, deterministic across re-runs | unittest | `python3 -m unittest tools.test_svg_to_map -v` | Wave 0: new assertions (no along or position assertions exist today) |
| DOOR-04 | Python constant, TS union, export_ship DOOR_STATUSES, MCP docs and DoorStatusPopup agree; BROKEN rejected by every writer | Django + Vitest | parity tests (Wave 0) | Wave 0 |
| DOOR-05 | No `along:` door syntax in docs/schemas or the janus-skills SKILL.md files | script or Django test | `grep -rn "along:" docs/schemas /home/gjohnson/src/janus-skills/skills` should be empty | Wave 0 (grep check) |

### Sampling Rate
- **Per task commit:** the quick command for the touched area (for example `pnpm vitest run src/components/domain/encounter/doors`).
- **Per wave merge:** the full suite above.
- **Phase gate:** full suite green, plus the manual check below.

### Manual verification (not automatable here)
- Success criterion 1 includes "on the GM map and on player displays each door sits in the same place with the same state". Compare before and after on a built app. Per CLAUDE.md the runserver serves an unhashed Vite build, so run `pnpm run build` and hard-refresh (Ctrl+Shift+R) before comparing (project memory: local testing needs build + hard refresh).

### Wave 0 Gaps
- [ ] `core/tests/test_door_convert.py` and fixtures under `core/tests/fixtures/doors/` (before-snapshots generated offline from the TS normalizer; covers DOOR-01)
- [ ] `core/tests/test_gm_data_files.py` (structural refusal on PUT, PATCH, list-append; covers DOOR-02)
- [ ] Renderer and doors Vitest tests for whole-map refusal and fault screen (covers DOOR-02)
- [ ] Parity test (Python constant vs TS union vs export_ship DOOR_STATUSES vs hologramStyle subset) (covers DOOR-04)
- [ ] svg door assertions in `tools/test_svg_to_map.py` and a CI step or Django wrapper for it (covers DOOR-03; Pitfall 16)
- [ ] Venv with `requirements.txt` for local Django runs (Assumption A5)
- [ ] Update existing tests that depend on derived ids: `core/tests/test_gm_api.py:369-525`; `src/components/domain/encounter/doors/__tests__/doorNormalizer.test.ts` (uses `along` throughout, e.g. :104-126); `migratedMaps.test.ts` (MIGRATED_FILES lists four files and omits cronus and demeter)
- [ ] Check `corridorDoorVisibility.test.ts` for `along` use (imports `normalizeDoors`; not read in full)

*(Test infrastructure otherwise exists: `core/tests/test_deckplan_data.py` already scans every deckplan.)*

## Security Domain

> Required: `security_enforcement` is enabled (`true` in .planning/config.json:49), ASVS level 1, block on high.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Data endpoints are intentionally unauthenticated under the trust-network model (gm_data_files.py:205-209, D-09). Out of scope for this phase. |
| V3 Session Management | no | Not touched. |
| V4 Access Control | yes | Player fault screen must not reveal door names or room ids (D-09). Path containment for the new command (gm_data_files.py:210-215 pattern). |
| V5 Input Validation | yes | The structural validator is the control. Door ids and room ids reach surgical text patches, so they must match a safe slug before they are written (see threat table). |
| V6 Cryptography | no | None. |
| V12 Files and Resources | yes | Atomic writes via `safe_write_yaml`; no partial files on live data; dry-run and backup (D-18). |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| YAML or flow-style injection through a door id or room name written into a surgical patch (for example a room id containing `, status: OPEN}`) | Tampering | Validate every generated and existing id against the project's slug rule before writing. Reject, do not escape. Re-parse after patching and compare the semantic diff (Pattern 2 step 4). |
| Partial or half-converted live data after an interrupted run | Tampering / Integrity | Per-file atomic write; idempotent command; `--dry-run`; backup before the real run (D-18); verify against snapshot before reporting success. |
| Door names or room ids leaking to players through the fault screen | Information disclosure | Fixed fault string with no interpolated values (D-09). Names go to GM-only warnings (D-10). |
| Structural error text returned to an unauthenticated PUT caller | Information disclosure (low; trust network) | Accepted under the trust-network model (D-09). Keep messages to door id plus reason. |
| Unvalidated `along` or status injected through map-edit `set` | Tampering | Run the validator after `_deep_merge` and before the dump (gm_data_mapedit.py:272-341). |
| Path traversal in the new command or in fixture paths | Tampering | `resolve()` and `is_relative_to(settings.DATA_DIR)` (gm_data_files.py:210-215). |

## Sources

### Primary (HIGH confidence; read or parsed this session)
- `.planning/phases/37-fixed-position-doors/37-CONTEXT.md` (locked decisions D-01 to D-18)
- `.planning/REQUIREMENTS.md` lines 18-22 (DOOR-01 to DOOR-05), 110-114 (traceability)
- `.planning/ROADMAP.md` lines 97-109 (Phase 37 success criteria and notes)
- `.planning/STATE.md` (phase 37 is current; roadmap v4.0 history)
- `.planning/config.json` (nyquist_validation true; security_enforcement true; ASVS 1)
- `.planning/research/PITFALLS.md` lines 12-154 (Pitfall 3, door scale, conversion method)
- `.planning/research/ARCHITECTURE.md` lines 56, 101, 282, 392-397, 474 (F8, P2, enum contract)
- `core/encounter_state.py:40-68`
- `core/views/gm_data_mapedit.py:1-90, 179-345`
- `core/views/gm_data_files.py:197-300` (PUT, PATCH); `:78-117` (safe_write_yaml signature and docstring, grep)
- `core/data_loader.py:754-794`
- `core/active_view_store.py:56-58`
- `core/views/active_view.py:20-30`
- `core/tests/test_deckplan_data.py` (scanner pattern)
- `core/management/commands/sync_campaign_data.py:1-40`
- `src/types/encounterMap.ts:515-614, 55-150`
- `src/components/domain/encounter/doors/doorNormalizer.ts:1-70, 453-510, 511-569, 683-692`
- `src/components/domain/encounter/EncounterMapRenderer.tsx:600-650`
- `src/components/gm/DoorStatusPopup.tsx:20-26`
- `src/components/domain/hologram/hologramStyle.ts:40-50` (and :69 by grep)
- `src/components/gm/views/deckplan/deckplanYamlEdits.ts:40-130` (POI-oriented builders; no door builders)
- `tools/svg_to_map.py:286-298, 813-871, 1166-1195`
- `tools/blender/export_ship.py:1-40, 199-209` (imports and DOOR_STATUSES)
- `tools/blender/deckplan_to_json.mjs` (SSR normalizer, lines 9-11, 47, 75-83, 24-34 by grep)
- `tools/blender/deckplan_to_blend.py:323-338` (by grep)
- `mcp_server.py:85-108, 167-241` (write_file, edit_map_element)
- `docs/schemas/schema-encounters.md:155-200, 527-531`
- `docs/schemas/` and CLAUDE.md (Schema Sync table)
- `docker/Dockerfile` (grep only)
- `.github/workflows/docker-publish.yml` (test steps, grep)
- `requirements.txt`, `package.json` scripts and `yaml`/`vitest` versions (grep)
- Parsed deckplans: `data/campaign/ship/deckplan.yaml`, `data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml`, `data/ships/cronus/deckplan.yaml`, `data/ships/demeter/deckplan.yaml`, `data/ships/patrol_gunboat/deckplan.yaml`, `data/ships/somnus/deckplan.yaml` (counts; scratch scripts in the session scratchpad)
- `var/active_view.json` (keys only)
- `data/ships/cronus/` (untracked: deckplan.yaml, location.yaml, model.glb 472,376 bytes, model.yaml); `data/ships/demeter/model.glb` and `data/ships/cronus/model.glb` (door_id strings, grep -a)
- Test baselines run this session: `pnpm vitest run src/components/domain/encounter/doors` (54 passed); `python3 -m unittest tools.test_svg_to_map` (19 OK)

### Secondary (MEDIUM confidence)
- `/home/gjohnson/src/janus-skills/CLAUDE.md` (rule 1: do not edit `resources/schema-*.md`; synced from janus-console `docs/schemas/`)
- `/home/gjohnson/src/janus-skills/skills/janus-import-deckplan/SKILL.md`, `janus-add-ship/SKILL.md`, `janus-player-ship/SKILL.md` (grep only)
- `/home/gjohnson/src/janus-skills/resources/schema-encounters.md` (grep only; still contains BROKEN at :169, :195, :197 and `along`; this copy is synced, not edited)

### Tertiary (LOW confidence)
- None. No web sources were used; all claims come from the repository.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (requirements.txt, package.json, Vitest run observed)
- Architecture and integration points: HIGH for the files read; MEDIUM for `EncounterMapRenderer` and `DeckplanPreviewPane` consumer lists (read only in part)
- Conversion numerics (Python port): MEDIUM, unprototyped (Assumption A2)
- Pitfalls: HIGH (each tied to a file and line)
- Validation commands: HIGH for TS and svg (run this session); LOW for Django (not runnable here, Assumption A5)

**Cronus count and workspace notes:** `data/ships/cronus/` is entirely untracked (git ls-files returns nothing). Unrelated untracked files (`46d9c572_L239_0.jpeg`, `tools/blender/renders/cronus*.png`) should stay out of the phase commits.

**Research date:** 2026-12-01
**Valid until:** 2026-12-31 for codebase facts (re-check if the deckplans or the schema doc change); the icarium state is unknown and must be re-checked at runbook time.
