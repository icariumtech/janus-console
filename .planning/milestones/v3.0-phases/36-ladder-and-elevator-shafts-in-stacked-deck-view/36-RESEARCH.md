# Phase 36: Ladder and Elevator Shafts in Stacked Deck View - Research

**Researched:** 2026-11-21
**Domain:** Deckplan YAML (schema + loader), Django payload and endpoints, React 19 SVG renderer with a GSAP deck-switch timeline, deckplan editor, janus-skills authoring
**Confidence:** HIGH for codebase facts (each tagged with file and line, read this session); MEDIUM for the recommended designs; LOW for tuning values (UAT only)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Shaft matching (data model)**
- **D-01:** Shafts are linked by an **explicit, optional POI field `shaft: <id>`** (e.g.
  `shaft: main_ladder`). POIs on different decks of a location that share the same `shaft`
  id form one shaft. There is no icon + position auto-matching (the prototype approach is
  dropped). — **Reversibility:** costly — this is a new published deckplan schema field, so
  the schema doc, the janus-skills sync, the editor and any authored data all depend on it.
- **D-02:** `shaft:` counts only on POIs whose icon is a **ladder or elevator** variant
  (`ladder`, `ladder top`, `ladder bottom`, `elevator`, `elevator to top`,
  `elevator to bottom`). **The icon sets the kind** (ladder vs elevator). On any other icon,
  `shaft:` is ignored and flagged (D-15). If one shaft id mixes ladder and elevator icons,
  that is flagged too. The top/bottom icon variants do not restrict direction.
- **D-03:** **Alignment: skip + warn.** If any stop of a shaft is more than **~1 grid cell**
  from the others, the shaft does not draw, and the problem is flagged (D-15). The exact
  tolerance is Claude's discretion (prototype used `SHAFT_MATCH_CELLS = 1`).
- **D-04:** **Pass-through.** A shaft id on decks 1 and 3 but not on deck 2 is one continuous
  column from deck 1 to deck 3, passing deck 2. Stops are the decks that carry the id, in
  `level` order. A shaft with only one stop draws nothing and is flagged.

**Which segments draw**
- **D-05:** Draw **every shaft segment within the visible stack** (active deck plus up to ±2,
  Phase 35 D-01), including ghost↔ghost spans. Segments with an end on the **active deck**
  draw at **full strength**. Ghost↔ghost segments draw **faint, at ghost-level opacity**.
- **D-06:** The `ShaftLayer` renders **on top of the active deck's rooms**, in both
  directions (up and down), so columns are always fully visible. There is no depth-correct
  occlusion or masking.
- **D-07:** A shaft reaching past the drawn window is **clipped at the outermost drawn deck**:
  no stub and no hint of further decks.
- **D-08:** **Shafts are inert** (like ghost decks, Phase 35 D-15): no hover, tooltip or
  click. The active deck's ladder/elevator POI keeps its existing icon and popup.

**Shaft look**
- **D-09:** **Translucent column + caps** (prototype style). The column is a soft filled band
  (~30% opacity) about the width of the POI footprint, with solid iso **diamond caps** where
  it meets each stop deck. Exact widths and opacities are tuned in UAT.
- **D-10:** **Colour by kind:** ladders **amber** (`COLORS.amberBright`), elevators **teal**
  (`COLORS.tealBright`). The two kinds share the same shape.
- **D-11:** **Ghost-deck ends show the cap only.** Ghost decks still show no POI icons, so
  Phase 35 D-03 holds. Only the active deck shows the real POI icon.
- **D-12:** **Pass-through decks get no marker.** The column is unbroken, with caps only at
  real stops.

**Fog, motion and mounts**
- **D-13:** **Player fog: drop hidden stops server-side.** A shaft stop in a hidden room
  (visibility explicitly `false`, the Phase 35 D-18 rule) is **never sent** to players
  (D-08 no-leak, Phase 35). The shaft draws only between revealed stops. With fewer than 2
  revealed stops (in the sent window), nothing draws. The GM sees every stop. Ghost-deck
  POIs are sent typed and allowlisted (`GhostDeck.poi`), and only shaft-relevant fields go
  to players. — **Reversibility:** costly — this extends the player wire payload contract
  built in Phase 35.
- **D-14:** **Shafts ride the stack** during the ~700ms iso deck-switch slide (Phase 35 D-09).
  Columns stretch and move with the deck planes they connect, and their full/faint emphasis
  cross-fades as the active deck changes. `prefers-reduced-motion` gives a cut, and rapid
  switches settle cleanly (Phase 35 D-13). **Top-down view shows no shafts**; this is an
  iso-only feature.
- **D-15:** **Shaft data problems are reported in three places:**
  1. A **repo regression test** over every repo deckplan, like the Phase 35 unique-room-id
     check.
  2. A **server-side loader warning** in the Django log, for live data.
  3. A **warning in the deckplan map editor** (Phase 29, `src/components/gm/views/deckplan/`)
     when a shaft POI is placed, moved or edited.

  The problems are: misaligned stops (D-03), `shaft:` on a non-ladder/elevator icon (D-02),
  mixed kinds (D-02), and a single-stop shaft (D-04).
- **D-16:** **Mounts.** Shafts appear wherever the Phase 35 stack appears: the GM tactical
  map and the player encounter terminal. The BRIDGE ship maps stay single-deck (Phase 35
  D-21).

### Claude's Discretion
- Exact misalignment tolerance (D-03), column width, cap size and the full/faint opacity
  values (D-09, D-05). Tune in UAT.
- The exact typed shape of `GhostDeck.poi` and which POI fields are sent to players beyond
  `shaft`, `icon` and `position` (a minimal allowlist is preferred).
- How the GM path gets ghost POIs (the all-decks bundle in `gmDeckStack.ts` /
  `useLocationMapBundle.ts`) versus the player payload.
- Whether shaft computation is a pure geometry module (like `geometry/deckStack.ts`).
  Recommended, so it can be unit-tested.
- How the editor warning is shown (inline, a list, or a badge), and whether the editor gets a
  `shaft` field input on POIs. Some way to set `shaft:` in the editor is expected if the
  editor edits POI fields today.
- Whether any repo deckplan (e.g. Morrigan or Demeter) gets authored shafts for UAT. The
  prototype added test-only ladder/elevator POIs to `data/campaign/ship/deckplan.yaml`.

### Folded Todos
- **Teach janus-skills to author deckplan default_view and deck rotation**
  (`2026-10-14-janus-skills-default-view-authoring.md`, folded 2026-11-21).
  - Originally: `janus-import-deckplan`, `janus-add-ship` and `janus-player-ship` never ask for
    or write `default_view` or deck `rotation`.
  - In this phase: update those skills in `../janus-skills/skills/` to optionally author
    `default_view` and deck `rotation` (per the todo), **and** the new `shaft:` id on
    ladder/elevator POIs that line up across decks.
  - Edit the skills directly. **Never** edit `janus-skills/resources/schema-*.md`; the sync
    workflow overwrites those from `docs/schemas/`.
  - Respect schema pitfall P3. Keep writing `unit_size: 30`.

### Deferred Ideas (OUT OF SCOPE)
- Shaft tooltips or tap-to-switch-deck. Rejected; shafts stay inert (D-08).
- Up/down badges on shaft POIs in top-down view. Rejected (D-14).
- Depth-correct occlusion of shafts by deck floors. Rejected (D-06).
- Pre-existing player hidden-room exposure on other endpoints (Phase 35 D-17). This is still
  a backlog item.

</user_constraints>

## Phase Requirements

No requirement IDs are mapped. `ROADMAP.md` lists `Requirements: TBD` for Phase 36, and `REQUIREMENTS.md` has no shaft entry. The planner's requirement list is CONTEXT D-01 to D-16 plus the folded janus-skills todo. The Validation Architecture section maps each one to a test.

## Project Constraints (from CLAUDE.md)

- **Schema Sync (binding):** a change to a Django model, to `core/data_loader.py` loader behaviour, or to the deckplan YAML shape updates `docs/schemas/schema-encounters.md` in the same commit. Never edit `janus-skills/resources/schema-*.md`. [CITED: CLAUDE.md "Schema Sync"]
- **Lint and types:** Ruff for Python, TypeScript compiler for TS (`pnpm run typecheck`). [CITED: CLAUDE.md "Technical Stack" and "Quick Reference"] Ruff is not installed here (see Environment Availability).
- **Reuse:** "Create reusable functions, avoid duplication." [CITED: CLAUDE.md "Persona"] This is the basis for the shared rule set in Pattern 1 instead of three independent copies.
- **Import alias:** `@/` maps to `src/`. [CITED: CLAUDE.md "UI Design System"]
- **Colours:** shafts use the existing map palette tokens (D-10). [CITED: CLAUDE.md "UI Design System"]
- **Players are read-only:** shafts are inert for players (D-08). [CITED: CLAUDE.md "Mothership RPG Guidelines"]
- **Live data is separate:** the live campaign directory is on icarium at `/opt/stacks/janus/data`. Authoring shafts in repo data does not change live data. [CITED: CLAUDE.md "Deployed Data Directory"; STATE.md deferred item "Phase 35 carry-over", backlog 999.1]
- **Local UAT build:** `runserver` serves the unhashed Vite build, so rebuild and hard-refresh after frontend changes. [user memory: local-testing-needs-build-and-hard-refresh]

## Summary

Phase 36 is three coupled changes:

1. **Data.** An optional `shaft:` POI field, validated by one rule set that is mirrored in Python (server, loader, repo test) and TypeScript (editor, renderer model).
2. **Wire.** Ghost decks gain a typed, allowlisted `poi` list on the player payload and on the GM all-decks listing. Shaft stops are the only POI data a ghost carries.
3. **Render.** A pure shaft model plus a `ShaftLayer` that is drawn above the stack wrappers. Because it sits above the active deck and spans several decks, it cannot ride a single wrapper's GSAP transform. It has to be driven by the same deck-switch timeline.

Ten findings change the plan before anything is written (F1 to F10 below). Three need a user decision: whether active-deck hidden stops may be sent (D-13 against D-17), how D-07's "clip at the outermost drawn deck" gets its information, and the z-order over active-deck icons (all three are resolved under Open Questions). The rest are implementation constraints. Current baselines are green: 71 Python tests in the three deckplan and payload modules, 601 vitest tests across 24 files in the encounter, deckplan and GM-view folders, and `pnpm run typecheck` exits 0.

**Primary recommendation:** Build the shared rule set Python-first, with a golden-vector JSON file that both test suites read. Ship the server fix (carry `shaft` through `normalize_deck_poi` and add a ghost-stop allowlist) before the client. Drive `ShaftLayer` from the existing `deck-stack-slide` timeline with a progress proxy (Pattern 3, option M3), not from per-wrapper anchoring.

## Findings That Change The Plan

**F1. `shaft` is dropped by the server normaliser for room-level POIs (blocking).** `normalize_deck_poi` rebuilds every room-level POI from a fixed key list: `id`, `type`, `room`, `position`, `name`, `icon`, `status`, `description`. Nothing else is copied. [VERIFIED: core/encounter_utils.py:74-83] Top-level POIs survive only because `top_poi = list(deck.get('poi') or [])` copies them untouched. [VERIFIED: core/encounter_utils.py:46] The editor's TypeScript copy has the same loss: `normalizeClientPoi` pushes an object with `id, type, room, position, name, icon, status, description` only. [VERIFIED: src/components/gm/views/deckplan/useDeckplanModel.ts:292-301] Both copies must change. The prototype never hit this because it read raw `room.poi` lists. [VERIFIED: git show 41d7548 -- src/components/domain/encounter/renderer/GhostDeckLayer.tsx, `shaftsFromRooms`]

**F2. Ghost decks carry no POIs today.** `GhostRoom` has no `poi` field. [VERIFIED: src/types/encounterMap.ts:231-238] `build_adjacent_decks` emits `id, name, level, rotation, unit_size, rooms` and optionally `hull`. [VERIFIED: core/encounter_utils.py:230-238] The payload test pins `GHOST_DECK_KEYS = {'id', 'name', 'level', 'rotation', 'unit_size', 'rooms', 'hull'}`. [VERIFIED: core/tests/test_payload_builder.py:285] `test_ghost_payload_is_an_allowlist` asserts that ghost rooms never carry `poi`. [VERIFIED: core/tests/test_payload_builder.py:330-339] Adding `poi` to ghosts therefore changes two pinned assertions on purpose.

**F3. The active deck already carries every POI, including hidden-room POIs (conflicts with D-13 as written).** `_add_encounter_location` sends `normalize_deck_poi(current_deck)`. [VERIFIED: core/payload_builder.py:176] That function applies no visibility filter. [VERIFIED: core/encounter_utils.py:27-87] Hidden active-deck POIs are hidden only on the client, by `PoiLayer`: `if (!isGM && !isRoomVisible(poi.room)) return null;`. [VERIFIED: src/components/domain/encounter/renderer/PoiLayer.tsx:176] So D-13's "never sent" needs a server filter beyond the ghost decks. The same flaw exists in the ship-deck fields: `_load_ship_deck` flattens every deck with the same `normalize_deck_poi` and `build()` merges the cached result into every response regardless of view type. [VERIFIED: core/payload_builder.py:44-79, 124-126] See Open Question Q1 (resolved: shaft-bearing hidden-room POIs are withheld on the server from the active deck and from the ship-deck fields; other hidden-room POIs stay under D-17).

**F4. D-07 needs information the payload does not carry.** Clipping a shaft "at the outermost drawn deck" requires knowing that the shaft continues beyond the window. Stops outside ±2 are never sent (`select_adjacent_decks`, [VERIFIED: core/encounter_utils.py:149-163]), so the client cannot tell "continues" from "ends". The discussion log records the user's choice of "Clip at outermost deck" (stop at the furthest drawn deck). [VERIFIED: .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-DISCUSSION-LOG.md:55-59] See Open Question Q2.

**F5. The GM path copies a fixed field list, and the all-decks endpoint has no normalised POIs.** `api_encounter_all_decks` returns each deck's `rooms` raw, with room-level `poi` lists unflattened, and no deck-level `poi`. [VERIFIED: core/views/encounter.py:500-511] `buildGmDeckStack` copies a fixed field set onto each ghost: `id, name, level, rotation, unit_size, hull, rooms`. [VERIFIED: src/components/gm/views/gmDeckStack.ts:93-101] `DeckWithRooms` declares only `rooms, rotation, unit_size, hull` beyond the basics. [VERIFIED: src/services/encounterApi.ts:23-32]

**F6. `ShaftLayer` cannot live inside a stack wrapper if it must draw above the active deck.** The stack wrappers are the last children of the fixed rotation group. [VERIFIED: src/components/domain/encounter/EncounterMapRenderer.tsx:1148-1168] The active deck's content (rooms, doors, `PoiLayer`, `TokenLayer`) is mounted inside the active wrapper. [VERIFIED: src/components/domain/encounter/EncounterMapRenderer.tsx:876, 939, 953, 973] GSAP is the sole writer of each wrapper's `y` and `opacity`. [VERIFIED: src/components/domain/encounter/useDeckStackMotion.ts:5-6] A shaft that spans two wrappers must therefore be a sibling and must be moved explicitly.

**F7. Repo data cannot exercise the feature as shipped.**
- No repo deckplan has a ladder or elevator POI icon. A grep over `data/` and a YAML parse of all five deckplans found none. [VERIFIED: grep over data/ and yaml.safe_load of data/**/deckplan.yaml, this session]
- The only `elevator` in data is a room id in Demeter (`- id: elevator`), not an icon. [VERIFIED: data/ships/demeter/deckplan.yaml:253]
- No repo deckplan has more than two decks: Morrigan (`main_deck` level 2, `lower_deck` level 1), Demeter (`deck_b` level 1, `deck_a` level 2), patrol_gunboat (`main_deck` level 1, `upper_deck` level 2), somnus and base_alpha (one each). [VERIFIED: yaml.safe_load of the five repo deckplans, this session]
- Pass-through (D-04) can only be tested with fixtures.
- `test_campaign_ship_level_order` pins two decks on Morrigan (`total_decks == 2`), so a third deck there breaks a pinned test. [VERIFIED: core/tests/test_deckplan_data.py:99-110]

**F8. A loader warning will repeat on every poll.** `load_deckplan` reads and parses the YAML on every call. [VERIFIED: core/data_loader.py:704-720] `normalize_default_view` already logs a warning for each invalid field on each call. [VERIFIED: core/encounter_view.py:40, 50] The payload is rebuilt on every state change [VERIFIED: core/views/active_view.py:36, 48], on every new SSE connection [VERIFIED: core/views/active_view.py:62], and on every GET of the polling endpoint [VERIFIED: core/views/active_view.py:84-90]. A shaft warning placed inside `load_deckplan` without deduplication would repeat on every poll.

**F9. The editor preview does not draw stacks.** `DeckplanPreviewPane` renders `MapPreview` with no `deckStack` prop. [VERIFIED: src/components/gm/views/deckplan/DeckplanPreviewPane.tsx:230-240] The editor therefore gets warnings only (D-15 item 3), not a `ShaftLayer`.

**F10. The janus-skills local clone is behind remote.** Local `main` is at `75a9abe` (2026-06-30). Remote `main` is at `c29b71f` (2026-11-21), the sync of console `92470bd`. The skill files have not changed on remote since `70eeebf` (2026-06-12), so a fast-forward pull has no conflicts. Pull before editing. [VERIFIED: git -C /home/gjohnson/src/janus-skills rev-parse HEAD; gh api repos/icariumtech/janus-skills/commits] The sync workflow has been succeeding on every push to main, including the Phase 35 merge on 2026-11-21. [VERIFIED: gh run list --workflow sync-skills-schemas.yml]

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| `shaft:` authoring (YAML text) | Database / Storage (deckplan.yaml) | Browser (Monaco buffer) | POI fields are text-only in the editor (Phase 29 D-13) |
| Shaft rule set (kind, alignment, pass-through, single stop) | API / Backend (Python, canonical) | Browser (TS mirror) | Loader and repo test are server-side; editor must warn live |
| Load-time warning | API / Backend (DataLoader) | — | D-15 item 2; the log is server-side |
| Ghost POI fog and allowlist (D-13) | API / Backend (payload builder, all-decks view) | — | Hidden stops must never leave the server on the player path |
| GM ghost assembly | Browser (`gmDeckStack.ts`) | API (all-decks listing) | GM data comes from the bundle, not from SSE |
| Shaft geometry (segments, clip, emphasis, stop projection) | Browser (pure TS module) | — | Unit-testable like `deckStack.ts` |
| Shaft rendering and motion | Browser (`ShaftLayer` + GSAP timeline) | — | Must follow the wrapper plan exactly |
| Editor warning list | Browser (`DeckplanPreviewPane`) | — | Runs on each debounced parse |
| janus-skills authoring | External skills repo | API (MCP `add_poi`) | Skills write the YAML; MCP passes POI dicts through |

## Standard Stack

No package is added. Everything the phase needs is already in the repo.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19 [CITED: CLAUDE.md "Technical Stack"] | `ShaftLayer` SVG output | Renderer already uses it |
| GSAP | 3.14 [CITED: CLAUDE.md "Technical Stack"] | Shaft motion on the existing `deck-stack-slide` timeline | Phase 34/35 pattern (`useDeckStackMotion.ts`) |
| Django | 5.2.7 [CITED: CLAUDE.md "Technical Stack"] | Payload builder and endpoints | Existing |
| PyYAML | in use [VERIFIED: core/data_loader.py:11] | Loader reads `deckplan.yaml` | Existing |
| `yaml` (npm) | in use [VERIFIED: src/components/gm/views/deckplan/useDeckplanModel.ts:12] | Editor buffer parse | Existing; `parseYamlSafe` already wraps it |
| Vitest | ^2.1.9 [VERIFIED: package.json:60] | TS unit and component tests | Existing |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Python-canonical rules mirrored in TS | TS-only validator; the loader calls a server endpoint | A TS-only validator cannot run in the loader. A server endpoint adds a round trip to every debounced editor parse and a new API surface. |
| Shared golden-vector JSON | Hand-duplicated test cases in each language | Duplicated cases drift silently. The golden file makes parity a test failure. |
| GSAP progress proxy (M3) | Anchoring segments inside wrappers (M2) | M2 is exact only while no slide is interrupted (see Pattern 3). |

**Package Legitimacy Audit:** Not applicable. This phase installs no external package, so the legitimacy gate does not run.

## Architecture Patterns

### System Architecture Diagram

```
deckplan.yaml  (Monaco text | MCP add_poi | janus-skills write_file)
   |
   +--> DataLoader.load_deckplan ----> validate_shafts (Python canonical) ----> logger.warning (deduplicated)
   |                                                                          (F8)
   v
PayloadBuilder._add_encounter_location (player SSE, ~ every state change, every poll)
   normalize_deck_poi (F1 fix: carry shaft)
   -> build_adjacent_decks: ghost_shaft_pois(deck, visibility, collisions)  [D-13 allowlist + fog]
   -> location_data.map.adjacent_decks[].poi  = [{shaft, icon, position}]
   |
api_encounter_all_decks (GM bundle, public endpoint, no decorator)
   -> decks[].poi = ghost_shaft_pois(deck, {}, collisions)   [GM sees every stop]
   |
   v
client:  deckStackFromPayload (player)  |  buildGmDeckStack (GM)
   -> DeckStackInput { activeDeckId, activeLevel, decks[].poi, collidingRoomIds, deckHulls }
   |
   v
EncounterMapRenderer (iso only)
   stackLayers (+-2 window)  -> computeStackSpacing -> stepY
   stack wrappers  <-- GSAP writes y/opacity  <-- useDeckStackMotion (deck-stack-slide timeline)
   ShaftLayer (sibling, drawn above the active wrapper, pointer-events none)
        <-- shaftGeometry: segments, clip, emphasis, projection + slotOffsetY(stepY)
        <-- same timeline progress (M3 onUpdate) during a slide; rest frame otherwise

Editor: DeckplanPreviewPane.doParse -> shaftRules (TS mirror) -> warning list only (no ShaftLayer)
```

### Recommended Project Structure

NEW:
```
core/encounter_shafts.py                       # kinds, stop collection, validate_shafts, ghost_shaft_pois, warn helper
core/tests/test_encounter_shafts.py            # Python unit tests + golden-vector runner
core/tests/fixtures/shaft_vectors.json         # golden vectors, read by Python and TS tests
src/components/domain/encounter/geometry/shaftRules.ts       # TS mirror of validate_shafts
src/components/domain/encounter/geometry/shaftGeometry.ts    # segments, clip, emphasis, frame at progress
src/components/domain/encounter/renderer/ShaftLayer.tsx      # SVG output, pointer-events none
src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts
src/components/domain/encounter/geometry/__tests__/shaftGeometry.test.ts
src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx
```

MODIFIED:
```
core/encounter_utils.py          normalize_deck_poi (carry shaft); build_adjacent_decks (poi on ghosts)
core/views/encounter.py          api_encounter_all_decks ('poi' per deck)
core/data_loader.py              load_deckplan (validate, warn once)
core/tests/test_payload_builder.py   GHOST_DECK_KEYS (line 285), allowlist test (330-339), new poi tests
core/tests/test_deckplan_data.py     repo-wide shaft integrity test (DATA_ROOT at line 21)
core/tests/test_deckplan_passthrough.py   normalize carries shaft; all-decks poi
mcp_server.py                    add_poi docstring (line 213) lists shaft
docs/schemas/schema-encounters.md   POI Fields table (201-212), shaft semantics, pitfall P6 (after P5 at 229-231)
src/types/encounterMap.ts        PoiData (115-124) gets shaft; GhostDeck (241) gets poi; new GhostPoi
src/services/encounterApi.ts     DeckWithRooms (23-32) gets poi
src/components/gm/views/gmDeckStack.ts   buildGmDeckStack ghost copy (87-102) gets poi
src/components/domain/encounter/EncounterMapRenderer.tsx   mount ShaftLayer after the stack map (1148-1168)
src/components/domain/encounter/useDeckStackMotion.ts      progress proxy + frame callback (slide 182-196, settle 139-149)
src/components/gm/views/deckplan/useDeckplanModel.ts       RawPoiEntry (21-31) gets shaft; normalizeClientPoi carries shaft
src/components/gm/views/deckplan/DeckplanPreviewPane.tsx   warnings after each parse
data/campaign/ship/deckplan.yaml (UAT data, see Repo Data Plan)
janus-skills: skills/janus-import-deckplan, janus-add-ship, janus-player-ship (after pull)
```

### Pattern 1: One rule set, two implementations, one golden file

**What:** `validate_shafts` in Python is the canonical rule set. `shaftRules.ts` mirrors it. Both test suites read `core/tests/fixtures/shaft_vectors.json`, which holds inputs and expected issues and expected stop lists.

**When to use:** Whenever a predicate must agree on the server and the client. The codebase already does this for D-18: the server rule `visibility.get(id) is False` mirrors the client rule `roomVisibility[id] !== false`. [VERIFIED: core/encounter_utils.py:90-98; src/components/domain/encounter/renderer/GhostDeckLayer.tsx:10-11 (doc comment)] It also does it for D-22 colliding ids (`colliding_room_ids` and `collidingRoomIds`). [VERIFIED: core/encounter_utils.py:126-146; src/components/gm/views/gmDeckStack.ts:54-70]

**Example:**
```python
# Source: proposed, core/tests/test_encounter_shafts.py
import json
from pathlib import Path
VECTORS = json.loads((Path(__file__).parent / 'fixtures' / 'shaft_vectors.json').read_text())
# each case: {"name", "decks", "expect": {"issues": [...], "segments": [...]}}
```
```ts
// Source: proposed, shaftRules.vectors.test.ts (same file, read through node fs)
// Every case in shaft_vectors.json must produce the same issues and stop lists in TS.
```

### Pattern 2: Pure shaft model over the rendered window

**What:** A pure function takes the rendered layers (`stackLayersToDraw`, which includes exiting layers during a slide), each deck's POIs and projection inputs, `stepY`, `isGM` and `isRoomVisible`. It returns segments. Each segment has a `kind`, its stops with screen points, an emphasis, and whether it is clipped.

**Projection:** a stop's screen point uses the same formula as the ghost and active decks, then the stack offset:
`buildProjection(displayed.projection, displayed.rotationOffset, unitSize, rotation)` with `unitSize = deck.unit_size ?? 40` and `rotation = deck.rotation ?? 0` (the `GhostDeckLayer` fallbacks, [VERIFIED: src/components/domain/encounter/renderer/GhostDeckLayer.tsx:72-73]), then `y + slotOffsetY(slot, stepY)`. [VERIFIED: src/components/domain/encounter/geometry/deckStack.ts:343-345]

### Pattern 3: Motion, three options

`useDeckStackMotion` builds one timeline per slide. For each layer it calls `tl.fromTo(el, {y, opacity from}, {y, opacity to, duration, ease, lazy: false}, 0)`, with values from `planStackTween`. [VERIFIED: src/components/domain/encounter/useDeckStackMotion.ts:175-194; src/components/domain/encounter/geometry/deckStack.ts:441-475] All layers share one duration and one ease (`STACK_SLIDE_SECONDS = 0.7`, `STACK_SLIDE_EASE = 'power2.inOut'`). [VERIFIED: src/components/domain/encounter/geometry/deckStack.ts:38, 40]

Because every layer moves by the same shift in a normal slide, the relative offsets between layers are constant during that slide. A shaft frame is exact if it uses the same eased progress.

| Option | How | Exact? | Cost |
|---|---|---|---|
| **M3 (recommended)** | Add a plain `progress = {t: 0}` tween to the same timeline with `ease: plan.ease` and `duration: plan.seconds`. In `onUpdate`, compute each needed layer's y as `from.y + (to.y - from.y) * t` (and opacity likewise) and write the shaft nodes' attributes through refs. Settle writes the rest frame. | Yes, for interrupted slides too, because `from` is the live value (`planStackTween` takes `current`). | One pure function `valuesAt(plan, t)` plus one callback. No React state. |
| M2 | Render each segment inside its lower wrapper, using local coordinates. Caps for the active deck go inside the active wrapper. | Only while the slide is not interrupted. Mid-slide interruption shows stale relative offsets until settle. Emphasis cannot use the wrapper opacity, which already carries `ghostOpacity`. | Cheap; no timeline change. Puts shafts under active POIs and tokens unless caps are split out (D-06 would fail for the column). |
| M1 | Read each wrapper's live `y` and `opacity` with `gsap.getProperty` inside `onUpdate`. | Yes, as with M3. | Reads the DOM each frame. M3 avoids that. |

**Two rules that apply to any option:**
- React must not set the geometry of shaft nodes after mount. A re-render that changes a shaft's `transform` or `d` would jump the column mid-slide. Keep React-rendered geometry at rest values, and write the frame imperatively. This mirrors Phase 35 P6, where React never sets a wrapper's `y` or `opacity`. [VERIFIED: useDeckStackMotion.ts:5-6]
- The `onUpdate` callback is GSAP's own timeline callback, not a RAF loop, and it sets no React state. The header of `useDeckStackMotion` says "no per-frame callback", so the planner must confirm this exception with the user (Q10).

### Pattern 4: Deck-switch emphasis

Emphasis follows D-05: a segment with an endpoint on the active deck is full strength, and a ghost-to-ghost segment is at ghost level. The ghost level already exists as `ghostOpacity(distance)`, which returns `1`, `0.5` and `0.25` for distances `0`, `1` and `2`. [VERIFIED: src/components/domain/encounter/geometry/deckStack.ts:68-74] Those values belong to wrappers. Shafts are outside the wrappers, so they need their own opacity values, and must not multiply in a wrapper's opacity. (Proposed values, Assumption A2.)

## Shaft Rules (shared, server and client)

| Rule | Decision | Source | Shared by |
|------|----------|--------|-----------|
| Kind from icon | Exact match only. Ladder = `ladder`, `ladder top`, `ladder bottom`. Elevator = `elevator`, `elevator to top`, `elevator to bottom`. Do not use prefix matching (the prototype used `startsWith`). | D-02; schema icon list (below) | Python, TS |
| Stop position | Explicit `position` if present. Otherwise the room centre. | Python fallback: `encounter_utils.py:54-66` | Python, TS (same formula) |
| Room-centre order | rects, then circle, then polygon (Python). The TS copy checks polygon first. Make Python canonical and test it. | [VERIFIED: encounter_utils.py:55-66; useDeckplanModel.ts:274-283] | Python, TS |
| Alignment | Aligned when every pair of stops is within 1.0 grid cell (Euclidean, inclusive). | D-03; tolerance is Assumption A1 | Python, TS |
| Pass-through | Stops are the decks carrying the id, in ascending `level` order. | D-04 | Python, TS |
| Single stop | Draws nothing; flagged `single-stop`. | D-04, D-15 | Python, TS |
| Non-ladder/elevator icon | `shaft:` ignored; flagged `icon-not-ladder-or-elevator`. | D-02, D-15 | Python, TS |
| Mixed kinds | Flagged `mixed-kinds`. Recommended: not drawn (Q5). | D-02, D-15 | Python, TS |
| Misaligned | Flagged `misaligned`; not drawn. | D-03, D-15 | Python, TS |
| Invalid shaft value | Non-string or empty `shaft` ignored; flagged `invalid-shaft-id` (proposed code). | Extension | Python, TS |
| Two stops on one deck | Flagged `duplicate-stop-on-deck` (proposed); recommended: not drawn. | Extension | Python, TS |
| Unresolvable position | Flagged `unresolved-position` (proposed). | Extension | Python, TS |

The schema's icon list (verbatim) includes these shaft icons: [VERIFIED: docs/schemas/schema-encounters.md:252-254]
- line 252: "`duct access`, `elevator`, `elevator to bottom`, `elevator to top`, `emergency capsule`,"
- line 253: "`exit`, `factory`, `fuel`, `full`, `galley`, `intercom`, `jumpdrive`, `lab`, `ladder`,"
- line 254: "`ladder bottom`, `ladder top`, `laser`, `medbay`, `ramp`, `reactor core`, `refinery`,"

The matching SVG assets exist, one per name: `Elevator - Light - 64x64.svg`, `Elevator to bottom - Light - 64x64.svg`, `Elevator to top - Light - 64x64.svg`, `Ladder - Light - 64x64.svg`, `Ladder bottom - Light - 64x64.svg`, `Ladder top - Light - 64x64.svg`. [VERIFIED: ls src/assets/icons; names derived by `extractName`, src/components/domain/encounter/EncounterIcons.ts:36] No icon work is needed.

**Wire contract for ghost stops (D-13).** Each ghost stop has exactly these keys: `shaft`, `icon`, `position`. [Proposed; the minimal allowlist preferred by CONTEXT "Claude's Discretion"] A stop is dropped when:
- its room's visibility is explicitly `false` (`is_room_hidden`, [VERIFIED: core/encounter_utils.py:90-98]);
- its room id is in the location-wide colliding set (D-22, [VERIFIED: core/encounter_utils.py:126-146]);
- it has no resolvable position or its `shaft` is not a non-empty string;
- its icon is not a ladder or elevator icon (recommended, Assumption A7).

`room` is not sent. Without it the client cannot re-apply `PoiLayer`'s gate, so the server filter is the only gate for ghost stops. A test must assert the key set exactly.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Iso projection of a stop | Hand-written iso maths | `buildProjection` / `makeMapView` (`geometry/viewOrientation.ts`, `geometry/mapView.ts`) | Authored rotation is folded into the azimuth (34-03); a hand copy will drift |
| Vertical stack offsets | Own y arithmetic | `slotOffsetY`, `restValues`, `stackLayers`, `planStackTween` (`geometry/deckStack.ts`) | Direction flip (`STACK_Y_DIRECTION`) lives in one place |
| Step between decks | Fixed 3 cells | `computeStackSpacing(...).stepY` | G-35-1: the step comes from geometry, and the renderer already computes it |
| Ghost opacity | Hard-coded numbers | `ghostOpacity` (wrappers only) | Shaft opacities are separate values; do not reuse the wrapper ramp in the shaft layer by accident |
| Revealed-room predicate | New rule | `is_room_hidden` (server), `isRoomVisible` (client) | D-18 exact rule; mirrored, not reinvented |
| Colliding room ids | New logic | `colliding_room_ids`, `collidingRoomIds` | D-22 is already mirrored GM and player |
| Room centre | A third copy (the prototype's `roomCentre` has yet another order) | One Python function, one TS mirror, both golden-tested | CLAUDE.md "avoid duplication"; three copies already exist (encounter_utils, useDeckplanModel, prototype) |
| POI icon kind | `startsWith('ladder')` | Explicit six-entry map from the schema list | D-02 defines an exact set; prefix matching would accept unknown variants |
| Colours | Hex literals | `COLORS.amberBright`, `COLORS.tealBright` (`renderer/mapColors.ts`) | D-10 names them |
| Editor YAML parse | New parser | `parseYamlSafe` (`useDeckplanModel.ts`) | Already keeps last-good parse on error |
| Shaft emphasis across a slide | Own tween | The `planStackTween` plan plus the same progress (Pattern 3) | One timeline, one ease |

**Key insight:** every shaft value that appears on screen already has an owner in the stack code. Only the shaft-specific rule and its opacity constants are new.

## Common Pitfalls

### R1. Shafts silently lost in normalisation (F1)
**What goes wrong:** Room-level POIs lose `shaft` in both normalisers. Ghost and active stops become "no shaft", and no error is raised.
**Why:** Both normalisers rebuild POIs from a fixed key list.
**How to avoid:** Carry `shaft` in the server normaliser (conditionally, so existing POIs keep their exact shape) and in `normalizeClientPoi`. Add a test where a room-level POI has `shaft` and assert it survives.
**Warning signs:** Shafts draw for top-level POIs but not for room-level ones.

### R2. Active-deck hidden stops are already on the wire (F3)
**What goes wrong:** Writing "no hidden-room POI leak" for the whole payload would be false. The active deck's full POI list is already sent, and the ship-deck fields carry the campaign ship's decks in every payload. Reasoning that the BRIDGE ship map draws no fog (Phase 35 D-21) so "nothing is hidden there" confuses what is rendered with what is sent (withdrawn in round 2).
**How to avoid:** State the scope in the plan and the SUMMARY: ghost stops are fog-filtered on the server. Active stops are gated on the client exactly as `PoiLayer` gates them (`isRoomVisible(poi.room)`). Decide Q1 explicitly. Resolved in the plans: the server withholds shaft-bearing hidden-room POIs from the active deck and from the ship-deck fields as well (the ship fields only while the one flat visibility map belongs to the ship, 36-01 Task 3), and the client gate stays as defence in depth.

### R3. A ghost stop with no `room` cannot be re-gated on the client
**What goes wrong:** Adding `room` to the wire later would leak the room id of a stop the client should not see. Omitting it means the server is the only gate.
**How to avoid:** Keep `room` off the wire (Wire contract above). Test the exact key set.

### R4. D-07 cannot be implemented from the current payload (F4)
**What goes wrong:** A shaft that continues beyond ±2 is either drawn to an arbitrary point or ends at its last visible stop, depending on guesswork.
**How to avoid:** Resolve Q2 first. Either add an allowlisted continuation signal or accept the narrower clip rule with the user's approval.

### R5. Log flooding from the loader (F8)
**What goes wrong:** Every poll and every state change repeats the warning for each invalid stop.
**How to avoid:** Warn once per `(file path, mtime, code, shaft id)` per process. Log the shaft id with `%r` so a crafted id cannot inject log lines (CWE-117; see Security Domain).

### R6. React re-render overwrites a mid-slide shaft frame
**What goes wrong:** A token move or any re-render during the 0.7s slide re-applies rest geometry, and the column jumps.
**How to avoid:** Keep geometry out of React props after mount (Pattern 3). Re-apply the current frame in a layout effect guarded by the slide state.

### R7. Exiting layers lose their shafts during a slide
**What goes wrong:** A deck leaving the window takes its shaft ends with it instantly, while the deck itself fades.
**How to avoid:** Feed shaft computation from `stackLayersToDraw`, which includes exiting layers (`EncounterMapRenderer.tsx:492-500`). Apply the D-22 collision drop to their POIs too. `dropCollidingRooms` only drops rooms. [VERIFIED: EncounterMapRenderer.tsx:232-236]

### R8. A column crossing the active deck with no active endpoint
**What goes wrong:** A pass-through from deck -1 to deck +1 (no stop on the active deck 0) has no endpoint on the active deck, so D-05 makes it faint. It still crosses the active deck, which D-06 draws it over.
**How to avoid:** Decide the emphasis rule for this case (Q8). Recommended: faint, because D-05's wording is about endpoints, and the column still reads over the active deck at D-06's position.

### R9. Shaft opacity multiplies a wrapper opacity
**What goes wrong:** If a shaft were inside a wrapper, `ghostOpacity` would apply on top of its own values.
**How to avoid:** Keep shafts outside the wrappers (sibling). Their opacities are their own.

### R10. Grid-equal stops do not line up on a rotated deck (P5)
**What goes wrong:** Each deck projects with its own `rotation` and `unit_size` (`GhostDeckLayer.tsx:72-73`). Two stops with equal grid coordinates on decks with different rotations land at different screen positions, so the column is slanted or broken.
**Why it matters:** The schema says to keep `rotation` and `unit_size` consistent between decks of one location (P5). [VERIFIED: docs/schemas/schema-encounters.md:229-231]
**How to avoid:** Check alignment in grid space, which is what the server can do. Decide whether a mismatch warning is in scope (Q3).

### R11. Room-centre fallback disagrees between languages
**What goes wrong:** Python checks rects, then circle, then polygon. The TS copy checks polygon first. A room with two shape keys would position differently.
**Why it is still worth handling:** The schema says exactly one of `rects`, `polygon` or `circle` is present (shape field). So this only shows on malformed data. Golden vectors should include it.
**How to avoid:** Canonical order is Python's. The golden case expects that order.

### R12. Top-level POIs without `position` break the renderer
**What goes wrong:** `PoiLayer.renderPoi` reads `poi.position.x` directly. [VERIFIED: src/components/domain/encounter/renderer/PoiLayer.tsx, `renderX` assignment in `renderPoi`] A top-level POI with no `position` throws during render. `normalize_deck_poi` does not fill `position` for top-level entries.
**How to avoid:** The validator flags a missing position (`unresolved-position`) and the ghost builder drops it. The active path is pre-existing; mention it in the plan, do not fix it silently.

### R13. Round-trip loss in janus-skills
**What goes wrong:** `janus-import-deckplan` reads, then reconstructs the whole deckplan in append mode ("reconstruct the full file"). A rebuilt deck can drop `poi` and `shaft`.
**How to avoid:** Skill edits must state that POI lists (room-level and deck-level) are copied verbatim. [VERIFIED: skills/janus-import-deckplan/SKILL.md, "Append mode" text in Step 8]

### R14. Room id `elevator` on Demeter is not an icon
**What goes wrong:** A validator keyed on room ids would treat Demeter's `elevator` room as a shaft kind.
**How to avoid:** Key only on the POI `icon`. Include the Demeter room in a golden case as a negative example. [VERIFIED: data/ships/demeter/deckplan.yaml:253]

### R15. Unvalidated `add_poi` payloads
**What goes wrong:** The MCP `add_poi` path validates `icon` and `type` only, and appends the rest of the dict unchanged. A bad `shaft` value is stored.
**Why it is acceptable:** The loader validator warns on load. [VERIFIED: core/views/gm_data_mapedit.py:289-306]
**How to avoid:** Optionally validate `shaft` type in `add_poi` (small change, same rule). Update the docstring at `mcp_server.py:213` either way.

### R16. A new failure mode in `build_adjacent_decks`
**What goes wrong:** `normalize_deck_poi` is not defensive. It indexes `r['x']`, `r['w']` and `r['h']` (`encounter_utils.py:57-58`). `build_adjacent_decks` catches `KeyError` at the top and returns `[]`, which drops every ghost deck for the location.
**How to avoid:** Wrap ghost-POI extraction per deck, so one malformed neighbour's POIs cannot remove the others' geometry. Add a test with a malformed neighbour's POI.

### R17. Skill writes that pass `unit_size` other than 30
**What goes wrong:** Phase 34 and the todo say keep `unit_size: 30` explicit in authoring. Changing it breaks P3-style consistency.
**How to avoid:** Keep the three existing `unit_size: 30` lines (`janus-import-deckplan` `unit_size: 30` at line 123; `janus-add-ship` at line 89; `janus-player-ship` at line 118). [VERIFIED: the three SKILL.md files]

## Code Examples

### Carry `shaft` through the room-level normaliser (proposed)
```python
# Source: core/encounter_utils.py:72-83 (current literal), change proposed
poi = {
    'id': poi_id,
    'type': entry.get('type', 'item'),
    'room': room['id'],
    'position': pos,
    'name': entry.get('label') or entry.get('name') or entry.get('icon', 'POI'),
    'icon': entry.get('icon', ''),
    'status': entry.get('status'),
    'description': entry.get('description'),
}
if entry.get('shaft') is not None:  # carried only when authored, so existing POIs keep their shape
    poi['shaft'] = entry['shaft']
top_poi.append(poi)
```

### Ghost stop allowlist (proposed)
```python
# Source: proposed core/encounter_shafts.py
GHOST_POI_KEYS = ('shaft', 'icon', 'position')  # D-13: minimal allowlist, no room, no label

def ghost_shaft_pois(deck, visibility, collisions) -> list:
    stops = []
    for poi in normalize_deck_poi(deck).get('poi') or []:
        shaft = poi.get('shaft')
        if not isinstance(shaft, str) or not shaft or poi.get('position') is None:
            continue
        room = poi.get('room')
        if room is not None and (room in collisions or is_room_hidden(visibility, room)):
            continue
        stops.append({k: copy.deepcopy(poi[k]) for k in GHOST_POI_KEYS if k in poi})
    return stops
```
Call this per neighbour inside its own `try`, so one malformed deck cannot empty the rest (R16).

### Client types (proposed)
```ts
// Source: proposed src/types/encounterMap.ts (PoiData at lines 115-124, GhostDeck at 241)
/** A shaft stop on a ghost deck: the only POI data a neighbour carries (D-13). */
export interface GhostPoi {
  shaft: string;
  icon: string;
  position: PoiPosition;
}
// GhostDeck gains:  poi?: GhostPoi[];
// PoiData gains:    shaft?: string;
// DeckWithRooms (encounterApi.ts:23-32) gains:  poi?: GhostPoi[];
```

### GM ghost assembly (proposed)
```ts
// Source: src/components/gm/views/gmDeckStack.ts:93-101 (current field list), change proposed
return {
  id: d.id,
  name: d.name,
  level: d.level,
  rotation: d.rotation,
  unit_size: d.unit_size,
  hull: d.hull,
  rooms: keepsAll ? rooms : rooms.filter((r) => !colliding.has(roomIdOf(r) ?? '')),
  poi: d.poi,  // already allowlisted and collision-filtered by the server (R3, D-22)
};
```

### M3 timeline hook (sketch, API not final)
```ts
// Source: sketch for useDeckStackMotion.ts, inside the slide branch (lines 182-196 region)
const progress = { t: 0 };
tl.to(progress, {
  t: 1,
  duration: plan.seconds,
  ease: plan.ease,   // the same ease the layer tweens use, so values match exactly
  lazy: false,
  onUpdate: () => onShaftFrame(valuesAt(plan, progress.t)),  // pure function, unit-tested
}, 0);
// settle(): onShaftFrame(restFrame(currentLayers, stepY))
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Prototype: match ladder/elevator by icon and position within 1 cell (`SHAFT_MATCH_CELLS`) | Explicit `shaft:` id; icon sets kind; exact icon set | D-01, D-02 (this phase) | No inferred links; authors must set ids. Prototype code is reference only. |
| Prototype: ghost shafts read `room.poi` from the ghost | Typed `GhostDeck.poi` allowlist | D-13 (this phase) | Works with the Phase 35 allowlist, which strips unknown room keys |
| Prototype: `shaftKind` by `startsWith` | Exact six-icon map | D-02 | Unknown variants no longer count as shafts |
| Prototype: mask to hide columns behind the active hull | No mask; shafts drawn on top | D-06 | Simpler; accepted visual trade-off |
| Phase 35: ghost wrapper opacity and GSAP tween only | Shaft frame also driven by the slide timeline | D-14 (this phase) | New motion surface; needs its own tests |

**Deprecated / outdated for this phase:**
- The prototype commit `41d7548` is a visual reference only (its own commit message says "Not for merge").
- `InterDeckConnection` in `src/types/encounterMap.ts` (type `'ladder' | 'lift' | 'hatch' | 'stairs'`) has no uses in `src` outside its own definition. It is not a shaft model and must not be used as one. [VERIFIED: grep for `InterDeckConnection` in src, only the definition]

## Janus-skills Work (folded todo)

**Prerequisite:** `git -C /home/gjohnson/src/janus-skills pull --ff-only`. The local clone is three sync commits behind remote, with a clean tree. [VERIFIED: F10]

Edit the skills in `../janus-skills/skills/` only. Never edit `resources/schema-*.md`.

| Skill | Current deckplan writes | Phase 36 change |
|-------|------------------------|-----------------|
| `janus-import-deckplan` | Deck entries with `unit_size: 30`, `level`, `default`, `rooms`, `doors` (Step 8). Append mode reconstructs the file. | Optionally ask for a starting view (`default_view: {projection, rotation_offset}` at the location root, only when it differs from the default) and per-deck `rotation` (only when the SVG is drawn sideways). Add an optional shaft step, only when the location has two or more decks: add ladder or elevator POIs with a shared `shaft:` id using `edit_map_element` `add_poi`. State that POI lists are copied verbatim on append (R13). |
| `janus-add-ship` | Stub with one `main_deck`, `unit_size: 30` (line 89) | Optional `default_view` and rotation prompts. No shaft step: a single-deck stub cannot hold a shaft. |
| `janus-player-ship` | Stub with one `main_deck`, `unit_size: 30` (line 118) | Same as `janus-add-ship`. |

Skills should refer to the synced schema (`resources/schema-encounters.md`) for field definitions and not duplicate them. After the Phase 36 schema change reaches `main`, the sync delivers it. The `add_poi` docstring at `mcp_server.py:213` documents the accepted fields and must list `shaft`.

**Check:** write a sample skill-generated deckplan into a scratch file and run the Python validator on it. The janus-skills repo has no test suite (no `tests/` directory). [VERIFIED: ls /home/gjohnson/src/janus-skills]

## Repo Data Plan (UAT)

- **Morrigan (`data/campaign/ship/deckplan.yaml`, two decks, `lower_deck` level 1 and `main_deck` level 2, default `main_deck`):** author one ladder pair and one elevator pair as a two-deck shaft each. This covers both colours and the active-deck emphasis. Pinned constraints: `test_campaign_ship_level_order` (total_decks 2, default `main_deck`); the `W8` real-ship tests in `src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx` ("stackMarginMultiplier on the real ships") read this file's viewBox math. Re-run both after editing. [VERIFIED: core/tests/test_deckplan_data.py:99-110; vitest output "W8: data/campaign/ship/deckplan.yaml"; grep -rln "stackMarginMultiplier on the real ships" src]
- **Pass-through (D-04):** no repo plan has three decks. Cover it with a fixture in `shaft_vectors.json` and a unit test. Do not add a third deck to Morrigan without updating the pinned level-order test.
- **patrol_gunboat (two decks: `main_deck` level 1, `upper_deck` level 2):** optional second UAT location. It already has one POI.
- **Live data:** not in the repo. Authored repo shafts reach icarium only with a deploy or a manual edit. The Phase 35 D-20 level swap is still pending there (backlog 999.1). [VERIFIED: .planning/ROADMAP.md backlog 999.1]
- **Test guard:** the repo test (D-15 item 1) must pass on all repo data, including the new authored shafts. Add a "shafts exist" guard only if shafts are authored, following `test_glob_finds_deckplans` (`core/tests/test_deckplan_data.py:45-47`).

## Open Questions (RESOLVED)

**Q1. Active-deck hidden stops (D-13 against D-17). Decided (see RESOLVED below).**
- What we know: the active deck's full POI list is sent today (F3). D-17 defers that exposure.
- Options: (a) keep active-stop gating on the client, exactly as `PoiLayer` does, and state in the SUMMARY that the no-leak claim covers ghost decks only; (b) amend D-17 to filter hidden-room POIs out of the SSE `current_deck`. Option (b) changes the shape of the active payload and is not visible to the GM, whose map comes from `getMapData`, but the planner should confirm that before choosing it.
- Recommendation: (a). It matches the locked D-17 and needs no new filter.
- RESOLVED: neither (a) alone nor a general D-17 amendment. The server withholds only shaft-bearing POIs in hidden rooms from the player `current_deck` (flattened `poi` list and room-level `poi` list) through `withhold_hidden_shaft_pois`; every other hidden-room POI stays under the Phase 35 D-17 deferral, and the client `PoiLayer`-style gate stays as defence in depth. The GM map reads the public map and all-decks endpoints, not this payload, so it is unaffected; those two public endpoints keep every stop (accepted exposure, T-36-07 and T-36-21 in 36-03). — locked CONTEXT D-13 (literal 'never sent to players'), plan 36-01 Task 1 (threat T-36-18), UI-SPEC Locked-Decision Reconciliation (amended).
- ROUND 2 CORRECTION (checker blocker; the user directed closing the leak on the ship-deck fields and extending the leak tests to the whole player response; the owner rule below is a user amendment under D-13, user-approved 2026-11-22, recorded in 36-CONTEXT.md): the first resolution reasoned only about `location_data.map.current_deck` and treated the ship-deck fields as exempt because the BRIDGE ship map applies no room fog. That premise is withdrawn: `ship_deck_data.current_deck` and every entry of `ship_deck_all_decks` are built by `normalize_deck_poi` and merged into every payload from a 30 second cache, so a hidden-room stop reached every player on every poll once `shaft` is carried. Fix: `withhold_ship_deck_shaft_pois`, per request and copy-on-write (the cache keeps the unfiltered deck), plan 36-01 Task 3, threat T-36-20, whole-response invariance in 36-03 (W12, W13). WHICH visibility applies was verified in code: `encounter_room_visibility` is ONE flat map keyed by room id with no location key; `api_switch_view` replaces it with every room id of the newly selected ENCOUNTER location set to False; the campaign ship is itself selectable as an encounter location (`find_location_by_slug` resolves it by the slug in ship.yaml); and 14 room ids are shared between repo deckplans (among them `bridge` and `corridor_3`, where 36-04 authors the Morrigan stops). Rule chosen: the map applies to the ship-deck fields when it belongs to the ship (active ENCOUNTER location, else the last one in the internal `encounter_view_location_slug` marker, equals the ship slug) or when its owner cannot be established (fail closed); when it is known to belong to another location nothing is withheld, so a colliding id never hides the Morrigan's own stops. An empty map withholds nothing. Accepted consequences (user-approved 2026-11-22): (1) Morrigan shaft stops on room ids shared with another location are sent to players in the ship-deck fields during encounters at that other location, whatever that location hides; (2) a shaft-bearing POI in a ship room the GM keeps hidden during an encounter on the ship is absent from the BRIDGE ship map data until the room is revealed. `location_data.map` fields (`current_deck`, `adjacent_decks`) keep the literal rule and take no owner exception.

**Q2. D-07 continuation signal. Decided (see RESOLVED below).**
- What we know: stops beyond ±2 are never sent (F4). The user chose "clip at the outermost drawn deck".
- Option (a): mark the nearest in-window stop of a shaft with a continuation direction when a revealed stop exists beyond the window, applying the same hidden-stop rule. The client draws the column to the outermost drawn deck with no cap. Active stops carry no such flag, because they come from `current_deck`, so the signal would be a separate per-shaft entry on the map. This honours D-07 exactly. It adds one field, and it reveals only that a revealed stop exists beyond the window.
- Option (b): draw only between in-window stops. This removes the extension and the signal, but changes the visible behaviour the user chose.
- Recommendation: (a), then confirm with the user.
- RESOLVED: option (a), a per-shaft continuation list computed from revealed stops only. — UI-SPEC Open Decision 2 (user-approved 2026-11-21), CONTEXT D-07 amendment, plans 36-03 Task 1 (server list) and 36-10 (clip column).

**Q3. Alignment in grid space or on screen? Decided (see RESOLVED below).** Recommended: grid space, because the server can check it and P5 requires consistent `rotation` and `unit_size`. A warning for mismatched rotation or unit size is an extension beyond D-15, so it needs the user's approval. RESOLVED: grid space, and no extra rotation or unit-size warning (it is outside D-15 and not planned; schema pitfall P5 stays documentation). — CONTEXT D-03 (tolerance and space are Claude's discretion), plan 36-02 Task 1.

**Q4. Alignment tolerance.** Recommended: pairwise Euclidean distance at most 1.0 cell, inclusive. This follows the prototype's `hypot <= 1` (`SHAFT_MATCH_CELLS = 1`). Tune in UAT (A1). RESOLVED: 1.0 cell, pairwise Euclidean, inclusive, held in one constant. — CONTEXT D-03 (discretion), plan 36-02 (`SHAFT_ALIGN_TOLERANCE_CELLS`).

**Q5. Mixed-kind shaft: draw or not?** Recommended: flag and do not draw, since a shaft cannot have one colour. RESOLVED: flag `mixed-kinds` and do not draw. — CONTEXT D-02, plan 36-02 golden vector `mixed-kinds`.

**Q6. Two stops of one shaft on one deck.** Recommended: flag `duplicate-stop-on-deck` and do not draw. RESOLVED: adopted as an extra code beside the four D-15 problems. — CONTEXT D-15 (the UI-SPEC row copy gives it a message), plan 36-02 golden vector `duplicate-stop-on-deck`.

**Q7. Stops in colliding (D-22) rooms.** Recommended: drop them from ghost stops on both paths, server-side, the same way rooms are dropped. GM ghosts get the same filter from the server listing. RESOLVED: stops in colliding rooms are dropped server-side on both paths. — CONTEXT D-13 with Phase 35 D-22, plans 36-01, 36-03 (player wire and GM listing).

**Q8. Emphasis for a column with no active endpoint (R8).** Recommended: faint. RESOLVED: faint (a pass-through across the active deck with no active stop is faint). — UI-SPEC rule G7, plan 36-10 Task 1.

**Q9. Z-order over active-deck icons and tokens (D-06). Decided (see RESOLVED below).** The `ShaftLayer` as a sibling after the wrappers paints above the active deck's POIs and tokens. D-06 requires the column above rooms, and nothing in the spec says icons must stay uncovered. Options: (a) accept a translucent column over icons, with `pointer-events="none"`, which keeps D-08's inertness; (b) move `PoiLayer` and `TokenLayer` out of the active wrapper into their own sibling layer (scope increase). Recommendation: (a), and check in UAT. RESOLVED: option (a), accept the translucent column over icons and tokens, with `pointer-events` none, and check it in UAT. — UI-SPEC Open Decision 4 (user-approved 2026-11-21), plan 36-06 Task 3 human check.

**Q10. Per-frame callback exception. Decided (see RESOLVED below).** Pattern 3 relies on a timeline `onUpdate`. The `useDeckStackMotion` header says "no per-frame callback". The callback is GSAP's, sets no React state, and runs only during a slide. Confirm the exception. RESOLVED: the exception is adopted; the hook gains one `onFrame` callback driven by the stack timeline's own update, setting no React state and running only during a slide. — UI-SPEC Motion Contract implementer rule, plan 36-08 Task 2.

**Q11. GM stops in hidden rooms.** Recommended: draw them dimmed at 0.3, which matches `PoiLayer`'s GM opacity for hidden-room POIs (`PoiLayer.tsx`, `opacity = isGM && !isRoomVisible(poi.room) ? 0.3 : 1.0`). RESOLVED: draw them dimmed at 0.3. — UI-SPEC Interaction Contract (per-viewer table) and Open Decision 3, plans 36-06 Task 2 and 36-09.

**Q12. Which repo deckplans get UAT shafts?** Recommended: Morrigan, one ladder pair and one elevator pair (see Repo Data Plan). Confirm. RESOLVED: Morrigan gets one ladder pair and one elevator pair. — CONTEXT Claude's Discretion (repo UAT data), plan 36-04 Task 1.

**Q13. Loader warning dedupe policy.** Recommended: warn once per `(path, mtime, code, shaft id)` per process. RESOLVED: adopted, with the deck id list added to the key and a bounded set. — plan 36-02 Task 2 (`log_shaft_issues`, `_WARNED_MAX`), threat T-36-04.

**Q14. Editor `shaft:` input.** Recommended: no input field. POI fields are text-only in the editor (Phase 29 D-13, REQUIREMENTS.md EDIT constraints), and the editor edits only position (drag) and stub creation today. `shaft:` is typed in Monaco and the editor shows warnings. Confirm, because CONTEXT says "some way to set `shaft:` in the editor is expected". RESOLVED: no input field; the GM types `shaft: <id>` in Monaco and the editor shows warnings. — UI-SPEC Open Decision 5 (user-approved 2026-11-21), plan 36-05 Task 3.

**Q15. Exposure of the all-decks endpoint (GM listing).** The GM must see every stop (D-13), but `api_encounter_all_decks` is public, has no decorator, and already sends hidden-room rooms raw (`encounter.py:467, 503-508`). Recommended: include all stops there (the GM needs them), and record this as an extension of the accepted exposure (AR-35-01 and D-17) in the deferred items, not as a new class. Gating the endpoint would be scope creep. Confirm. RESOLVED: include every drawable stop with its `room` on the GM listing and record it as an extension of the accepted exposure, not a new class. — UI-SPEC Open Decision 3 (user-approved 2026-11-21), plan 36-03 Task 3, threat T-36-07.

**Q16. Commit policy.** This research file is written but not committed, because no commit was requested. The orchestrator may commit it. RESOLVED: the research file was committed with the phase documents (`docs(phase-36): add research and validation strategy`). — git history of this file.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Alignment tolerance is 1.0 cell, pairwise, inclusive | Shaft Rules | Shafts draw or fail too eagerly; tune in UAT (D-03 is discretionary) |
| A2 | Shaft opacities: full for active-touching segments, `ghostOpacity(max slot)` for ghost-only segments, column about 30% and caps solid (D-09) | Pattern 4 | Visual only; UAT |
| A3 | Column width = projected one-cell footprint; caps = projected cell diamond (prototype style) | Pattern 2 | Visual only; UAT |
| A4 | GSAP timeline `onUpdate` with a progress proxy gives values identical to the wrapper tweens | Pattern 3 (M3) | Shafts drift from layers mid-slide; must be tested with `progress()` as Phase 35 tests do |
| A5 | Interrupted slides: planStackTween's `current` values are the correct `from` for shaft frames too | Pattern 3 | Shafts snap at interruption; test rapid switches |
| A6 | Proposed issue codes `invalid-shaft-id`, `unresolved-position`, `duplicate-stop-on-deck` are acceptable extensions | Shaft Rules | Planner must confirm the extra codes are in scope |
| A7 | Non-ladder icons are not sent to players at all | Wire contract | A malformed icon would reach the client; the client still ignores it |
| A8 | Shafts stay within the existing stack margin, so no viewBox change is needed | Pattern 2 | A column outside the box would clip; verified by the existing W8-style tests |
| A9 | The prototype's room-centre order is not reused (the TS copy's order is also not reused) | Don't Hand-Roll | Only malformed rooms are affected |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python venv (`.venv/bin/python`) | Django tests, loader | Yes (ran 71 tests) | symlink to python3 | — |
| Django test runner | `manage.py test` | Yes | Django 5.2.7 [CITED: CLAUDE.md] | — |
| pnpm and node_modules | vitest, tsc | Yes (ran 601 tests, typecheck exit 0) | vitest ^2.1.9 [VERIFIED: package.json:60] | — |
| Ruff | Python lint [CITED: CLAUDE.md] | No (not in `.venv`, not on PATH) | — | `pip install ruff` into `.venv` before the phase gate; not done here |
| gh CLI | janus-skills remote and workflow checks | Yes (API reads succeeded) | — | Local clone only |
| janus-skills clone | Folded todo edits | Present, three sync commits behind | — | `git pull --ff-only` (F10) |
| Browser for visual UAT | D-09 tuning, D-14 motion, D-16 phone smoothness | Not checked | — | Human UAT with a rebuild and hard refresh |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** Ruff (install), janus-skills clone (pull).

## Validation Architecture

> Nyquist validation is enabled (`workflow.nyquist_validation: true`, `.planning/config.json`).

### Test Framework
| Property | Value |
|----------|-------|
| Python framework | Django `TestCase` via `.venv/bin/python manage.py test` |
| TS framework | Vitest ^2.1.9 (`pnpm exec vitest run`), React Testing via `createRoot` in existing renderer tests |
| Config | `package.json` scripts (`test: vitest run`, `typecheck: tsc --noEmit`) |
| Quick run (per task) | `.venv/bin/python manage.py test core.tests.test_encounter_shafts core.tests.test_deckplan_data` and `pnpm exec vitest run src/components/domain/encounter/geometry` |
| Wave run | `.venv/bin/python manage.py test core.tests.test_deckplan_data core.tests.test_payload_builder core.tests.test_deckplan_passthrough core.tests.test_encounter_shafts` and `pnpm exec vitest run src/components/domain/encounter src/components/gm/views/deckplan src/components/gm/views/__tests__` |
| Phase gate | Full `core` suite (not measured here), `pnpm exec vitest run`, `pnpm run typecheck`, Ruff once installed, and manual UAT |

**Baseline measured this session:**
- `manage.py test core.tests.test_deckplan_data core.tests.test_payload_builder core.tests.test_deckplan_passthrough`: 71 tests, OK.
- `pnpm exec vitest run src/components/domain/encounter src/components/gm/views/deckplan src/components/gm/views/__tests__`: 24 files, 601 tests, all passed.
- `pnpm run typecheck`: exit 0.

### Phase Requirements to Test Map
| Decision | Behaviour | Test type | Automated command | File exists? |
|----------|-----------|-----------|-------------------|--------------|
| D-01 | Stops group by explicit `shaft` id | unit (golden) | `manage.py test core.tests.test_encounter_shafts` | Wave 0 |
| D-02 | Kind from exact icon set; other icons ignored and flagged; mixed kinds flagged | unit (golden) | both suites over `shaft_vectors.json` | Wave 0 |
| D-03 | Tolerance boundary: distance exactly 1.0 draws, 1.01 is `misaligned` | unit (golden) | both suites | Wave 0 |
| D-04 | Pass-through over an unstopped deck; single stop draws nothing | unit (golden, three-deck fixture) | both suites | Wave 0 |
| D-05 | Full versus faint emphasis; active-endpoint rule | unit | `pnpm exec vitest run .../geometry/__tests__/shaftGeometry.test.ts` | Wave 0 |
| D-06 | `ShaftLayer` follows the stack wrappers in DOM order, iso only | component | `pnpm exec vitest run .../__tests__/EncounterMapRenderer.shafts.test.tsx` | Wave 0 |
| D-07 | Column ends at the outermost drawn deck (depends on Q2) | unit | `shaftGeometry.test.ts` | Wave 0 (after Q2) |
| D-08 | Shaft nodes have `pointer-events="none"`, no handlers, no tab stops | component | same renderer test | Wave 0 |
| D-09, D-10 | Colours from `COLORS.amberBright` and `COLORS.tealBright`; opacities as assumed | unit (tokens) plus UAT | `shaftGeometry.test.ts`; manual tuning | Wave 0 |
| D-11 | Ghost wrappers still show no POI icons | component | existing `EncounterMapRenderer.ghostDecks.test.tsx` | Yes (extend) |
| D-12 | Pass-through deck has no cap | unit | `shaftGeometry.test.ts` | Wave 0 |
| D-13 | Ghost POI key set exactly `{shaft, icon, position}`; hidden and collision stops absent; malformed neighbour isolated | pytest | `manage.py test core.tests.test_payload_builder core.tests.test_encounter_shafts` | Extend (`test_payload_builder.py`) and Wave 0 |
| D-13 | All-decks listing carries every stop for the GM | pytest | `manage.py test core.tests.test_deckplan_passthrough` | Extend |
| D-13 | Active-stop gating on the client mirrors `PoiLayer` | component | `EncounterMapRenderer.shafts.test.tsx` | Wave 0 |
| D-14 | Shaft frame equals layer values at progress 0, 0.5, 1 (M3); reduced motion cuts; rapid switches settle | timeline (progress) | `EncounterMapRenderer.shafts.test.tsx`, mirroring `EncounterMapRenderer.stackMotion.test.tsx` | Wave 0 |
| D-14 | Top-down shows no shafts | component | `EncounterMapRenderer.shafts.test.tsx` | Wave 0 |
| D-15 item 1 | Repo-wide shaft integrity over every `data/**/deckplan.yaml` | pytest | `manage.py test core.tests.test_deckplan_data` | Extend |
| D-15 item 2 | Loader warning names the shaft and code, once per file version | pytest with `assertLogs` | `manage.py test core.tests.test_encounter_shafts` | Wave 0 |
| D-15 item 3 | Editor warning appears after parse and clears after a fix | unit (pure) plus component | `pnpm exec vitest run src/components/gm/views/deckplan` | Wave 0 |
| D-16 | Shafts mount on GM tactical and player terminal; BRIDGE maps get none | component | `EncounterMapRenderer.shafts.test.tsx` plus existing `deckStackFromPayload` tests | Wave 0 |
| Todo | Skills author `default_view`, `rotation`, `shaft`; keep `unit_size: 30` | manual review plus validator dry run | run the Python validator on a generated sample file | Manual |

### Sampling Rate
- Per task commit: the quick run commands above.
- Per wave merge: the wave run commands above.
- Phase gate: the full suites, typecheck, Ruff, then UAT: iso switch smoothness on a phone (D-16), tuning of widths and opacities (D-09, D-05), reduced motion, rapid switches, GM and player parity. Remember to rebuild and hard-refresh first.

### Wave 0 Gaps
- [ ] `core/encounter_shafts.py` (new module, pure)
- [ ] `core/tests/test_encounter_shafts.py` (new; golden runner and loader-warning test)
- [ ] `core/tests/fixtures/shaft_vectors.json` (new; includes the Demeter negative case, pass-through, boundary, mixed kinds, room-centre order)
- [ ] `src/components/domain/encounter/geometry/shaftRules.ts` and its test (new)
- [ ] `src/components/domain/encounter/geometry/shaftGeometry.ts` and its test (new)
- [ ] `src/components/domain/encounter/renderer/ShaftLayer.tsx` (new)
- [ ] `src/components/domain/encounter/__tests__/EncounterMapRenderer.shafts.test.tsx` (new)
- [ ] Extend `core/tests/test_payload_builder.py`: `GHOST_DECK_KEYS` at line 285, the allowlist test at 330-339, a new `poi` test class
- [ ] Extend `core/tests/test_deckplan_passthrough.py`: room-level `shaft` survives `normalize_deck_poi`; all-decks `poi`
- [ ] Extend `core/tests/test_deckplan_data.py`: repo-wide shaft integrity test

## Security Domain

> `security_enforcement` is enabled (absent means enabled), ASVS level 1.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | No | No auth change. The map endpoints remain unauthenticated (see V4). |
| V3 Session Management | No | — |
| V4 Access Control | Yes (existing gap) | The map and all-decks endpoints have no decorator (`encounter.py:397, 467`) and are public. The new `poi` on the all-decks listing extends that surface (Q15). Player no-leak for ghosts is enforced server-side (D-13). |
| V5 Input Validation | Yes | Validate `shaft` as a non-empty string, `position` as finite numbers (precedent `_finite_number`, `encounter_utils.py:248-252`), and `icon` against the exact six-name set. `add_poi` validates only `icon` and `type` (`gm_data_mapedit.py:295-306`). |
| V6 Cryptography | No | — |
| V7 Error Handling and Logging | Yes | Log shaft ids with `%r`, so a crafted id cannot inject log lines. Deduplicate warnings (R5). |
| V8 Data Protection | Yes | Hidden-room stops must not reach players (D-13). Shaft-bearing POIs in hidden rooms are withheld from the active deck (T-36-18) and from the ship-deck fields (T-36-20); the exposure of other hidden-room POIs is pre-existing (F3, D-17), and the public map and all-decks endpoints stay unfiltered by design (T-36-07, T-36-21). |

### Known Threat Patterns for this stack
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Hidden ghost stop disclosed to a player (position or existence) | Information Disclosure | Server-side fog and allowlist (`ghost_shaft_pois`), tested by exact key set and by a hidden fixture |
| Hidden stop disclosed through the continuation signal (Q2) | Information Disclosure | Compute the signal from revealed stops only |
| Log injection through a crafted `shaft` id | Tampering (logs) | Log with `%r`, never raw interpolation |
| Log flooding through polling | Denial of Service | Warn once per file version and code (R5) |
| NaN or Infinity in an authored position | Tampering | Finite-number check on the server; `Number.isFinite` on the client before projecting |
| Oversized or hostile shaft id in the editor warning | Tampering (UI) | React escapes text; never use `dangerouslySetInnerHTML` or `innerHTML` for shaft ids |
| Unvalidated `add_poi` value stored | Tampering | Validate `shaft` in `add_poi` (optional, R15); the loader warns on load |

## Sources

### Primary (HIGH confidence, read this session)
- `.planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-CONTEXT.md` (full read; decisions copied verbatim above)
- `.planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-DISCUSSION-LOG.md` (options and selections)
- `.planning/phases/35-stacked-deck-view-with-animated-transitions/35-CONTEXT.md` (D-01 to D-22, post-research decisions)
- `.planning/REQUIREMENTS.md`, `.planning/STATE.md`, `.planning/ROADMAP.md` (Phase 36 entry: `Requirements: TBD`; backlog 999.1)
- `core/encounter_utils.py` (lines 27-87, 90-98, 126-146, 149-163, 203-245, 248-252, 293-324)
- `core/payload_builder.py` (lines 130-196)
- `core/views/active_view.py` (lines 20-22, 33-50, 62, 84-90)
- `core/views/encounter.py` (lines 397, 467, 500-511)
- `core/views/gm_data_mapedit.py` (lines 289-306)
- `core/data_loader.py` (lines 11-18, 692-720)
- `core/encounter_view.py` (lines 40, 50)
- `core/urls.py` (lines 89-90)
- `core/tests/test_payload_builder.py` (lines 285-286, 330-339, 740 region)
- `core/tests/test_deckplan_data.py` (lines 21, 45-47, 74-97, 99-110)
- `core/tests/test_deckplan_passthrough.py` (lines 143, 206)
- `docs/schemas/schema-encounters.md` (lines 201-212, 224-246, 248-256)
- `src/types/encounterMap.ts` (lines 107-124, 231-241)
- `src/components/domain/encounter/geometry/deckStack.ts` (lines 27-40, 68-74, 343-345, 373-397, 441-475)
- `src/components/domain/encounter/useDeckStackMotion.ts` (lines 5-8, 139-149, 175-196)
- `src/components/domain/encounter/EncounterMapRenderer.tsx` (lines 222, 224-236, 876, 939, 953, 973, 1143-1172)
- `src/components/domain/encounter/renderer/GhostDeckLayer.tsx` (lines 10-11, 72-73, 199-203)
- `src/components/domain/encounter/renderer/PoiLayer.tsx` (visibility gate, GM opacity 0.3, `renderX` assignment)
- `src/components/domain/encounter/renderer/mapColors.ts` (lines 9-27, COLORS)
- `src/components/domain/encounter/EncounterIcons.ts` (line 36)
- `src/components/gm/views/gmDeckStack.ts` (lines 54-70, 77-112)
- `src/components/gm/views/deckplan/useDeckplanModel.ts` (lines 12-31, 263-306)
- `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (lines 230-240)
- `src/services/encounterApi.ts` (lines 23-32)
- `mcp_server.py` (lines 195-228, add_poi docstring at 213)
- `data/**/deckplan.yaml` (five repo files; parsed with `yaml.safe_load`, grep for ladder and elevator)
- `package.json` (line 60, vitest)
- `.github/workflows/sync-skills-schemas.yml` (triggers: push to main with `docs/schemas/**`)
- janus-skills: `skills/janus-import-deckplan/SKILL.md` (lines 118-125, Step 8 text), `skills/janus-add-ship/SKILL.md` (lines 86-90), `skills/janus-player-ship/SKILL.md` (line 118, via grep)
- Prototype: `git show 41d7548` (`GhostDeckLayer.tsx`, `data/campaign/ship/deckplan.yaml`)

### Remote and tool results (this session)
- `gh api repos/icariumtech/janus-skills/commits` (remote main at `c29b71f`; skills last changed in `70eeebf`)
- `gh run list --workflow sync-skills-schemas.yml` (recent runs succeeded, latest 2026-11-21)
- `.venv/bin/python manage.py test ...` (71 tests OK)
- `pnpm exec vitest run ...` (24 files, 601 tests passed)
- `pnpm run typecheck` (exit 0)

### Secondary / Tertiary
None. No web search or external library documentation was consulted. The phase uses only libraries already pinned in the repo, so every external-library behaviour the plan relies on (GSAP timelines, `lazy`, `ease`) is inferred from existing repo usage and is listed in the Assumptions Log where it is not already exercised by tests.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. No new packages; versions taken from `package.json` and `CLAUDE.md`.
- Architecture (where shafts mount, what the payload carries, how the timeline drives layers): HIGH. Each point is a verified line.
- Motion design (M3): MEDIUM. Sound by construction from `planStackTween`, but the progress-proxy approach is not yet exercised in this repo and must be tested (A4, A5).
- Pitfalls: HIGH for F1 to F10 (verified). MEDIUM for R8 to R10 (design interpretation).
- Tuning values: LOW until UAT (A1 to A3).

**Research date:** 2026-11-21
**Valid until:** 14 days, or until any file under `src/components/domain/encounter/` or `core/encounter_utils.py` changes, whichever comes first. The janus-skills remote may move; re-check the pull prerequisite.
