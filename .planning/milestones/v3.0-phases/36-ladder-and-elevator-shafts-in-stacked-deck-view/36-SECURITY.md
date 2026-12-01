---
phase: "36"
slug: "ladder-and-elevator-shafts-in-stacked-deck-view"
status: verified
# threats_open = open registered rows at or above block_on (high)
threats_open: 0
threats_unregistered: 0
threats_unregistered_blocking: 0
asvs_level: 1
created: "2026-11-23"
---

# Phase 36 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register built from the `<threat_model>` blocks of 36-01 … 36-19 (authored at plan time) and verified by gsd-security-auditor at ASVS L1, block_on `high`.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Authored YAML → server | `deckplan.yaml` (Monaco editor, MCP tools, map-edit API, direct file edit) is parsed by the loader and the shaft rule set | Shaft ids, icons, coordinates (untrusted shape) |
| Server → player wire | Player payload (SSE / polling) built by `PayloadBuilder` | Ghost stops `{shaft, icon, position}`, `shaft_continuations` — fog-filtered |
| Server → GM views | All-decks listing and map-data endpoints read by GM code | Every drawable stop incl. `room` (GM-only intent, public endpoints — accepted, see log) |
| Server → logs | `log_shaft_issues` / `_warn_once` | Authored ids and source path (injection / flooding surface) |
| Payload → renderer | `buildShaftModel` / `ShaftLayer` consume wire data | Untrusted stop shapes; must never crash the map or reveal hidden stops |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-36-01 | Information Disclosure | `ghost_shaft_pois` / `attach_ghost_shaft_pois` | high | mitigate | D-13 amendment (user-approved 2026-11-24, wire for the active deck 2026-11-28): a stop in a hidden room is sent only when its shaft has at least one revealed stop (`shaft_view`), and then only as `{shaft, icon, position}` assembled from `GHOST_POI_KEYS` by `_allowlisted_stop`; a shaft with no revealed stop sends nothing and its hidden stops change no byte; colliding-room stops (D-22) are dropped. Tests P1, P1b, P1c, V1 to V7, L7 | closed |
| T-36-02 | Information Disclosure | Ghost stop shape | high | mitigate | `GHOST_POI_KEYS` allowlist, stop rebuilt key by key; tests P3, G6 | closed |
| T-36-03 | Tampering | `log_shaft_issues` (log injection) | medium | mitigate | `%r` formatting, CR/LF stripped from source; test L3 | closed |
| T-36-04 | Denial of Service | `log_shaft_issues` (flooding) | medium | mitigate | Warn-once per file version, `_WARNED_MAX` = 2000 bounded set; tests L2, L5 (residual: a contrived file with >2000 distinct issues re-logs every load) | closed |
| T-36-05 | Information Disclosure | Ghost stop `position` | medium | mitigate | `_coord` rejects NaN/inf/bool; `{x, y}` rebuilt only; test L6 | closed |
| T-36-06 | Information Disclosure | `shaft_continuations` | high | mitigate | Computed over the player view `shaft_view` (D-13 amendment), >=2 in-window stops: reveals only that a revealed shaft continues, never a shaft with no revealed stop; colliding stops count as absent. Tests W5, W6, W7, W12 and the server vectors | closed |
| T-36-07 | Information Disclosure | `api_encounter_all_decks` stops with `room` | low | accept | See AR-36-01 | closed |
| T-36-08 | Denial of Service | `attach_ghost_shaft_pois` on a malformed neighbour | medium | mitigate | Per-deck try + bounded `_warn_once`; test W11; except tuples now include `ArithmeticError` (c39e03b) | closed |
| T-36-09 | Tampering | `add_poi` `shaft` | medium | mitigate | 400 on non-string/empty `shaft` (`gm_data_mapedit.py:303-305`); `test_add_poi_rejects_invalid_shaft_values`. The stored id is now stripped (review IN-03, `test_add_poi_stores_the_stripped_shaft_id`), so ids an author writes always match their sibling stops | closed |
| T-36-10 | Denial of Service | `load_deckplan` shaft validation | medium | mitigate | Wrap can never block loading. Audit reproduced an escaping `OverflowError` (huge finite-int coordinates in `math.hypot`); fixed in c39e03b (float distance math, `ArithmeticError` in loader and payload except tuples); pins `test_huge_finite_int_coordinates_never_raise`, `test_huge_int_coordinates_never_break_loading` (RED 4a4f189) | closed |
| T-36-11 | Tampering | `ShaftWarningStrip` (script injection) | medium | mitigate | Ids rendered as React text only; tests W8, P4 | closed |
| T-36-12 | Tampering | `validateShafts` (TS) on hostile input | medium | mitigate | Finite non-boolean guard, per-deck and outer try, null-prototype results; tests V3, V4 | closed |
| T-36-13 | Information Disclosure | Hidden-room active stop drawn for a player | high | mitigate | `shaftGeometry.ts:244-249` drops unless `isGM` (GM dimmed); tests M11, M12, R1, R2 | closed |
| T-36-14 | Denial of Service | Malformed POI crashing the renderer | medium | mitigate | Sanitise + try/catch → `EMPTY_SHAFT_MODEL`; tests M14, R5 | closed |
| T-36-15 | Tampering | `janus-import-deckplan` append data loss | medium | mitigate | Verbatim-copy rule and `edit_map_element` in all three skills (janus-skills e5fac75, 277f1ef, 7bd713d — local, not yet pushed) | closed |
| T-36-16 | Denial of Service | `onFrame` / proxy tween | low | mitigate | Single `deck-stack-slide` timeline, tween killed on settle/unmount, no React state per frame; test A9 | closed |
| T-36-17 | Information Disclosure | GM-only `room` reaching a player view | medium | mitigate | `buildGmDeckStack` only reachable from the GM console; test X5 | closed |
| T-36-18 | Information Disclosure | `current_deck.poi` + room-level poi | high | mitigate | The `current_deck` withholding is NOT relaxed (CONTEXT D-13 amendment, user-approved 2026-11-28): `withhold_hidden_shaft_pois` in the only player builder keeps shaft-bearing POIs of hidden rooms out of `current_deck` and the room-level `poi` lists; the hidden active-deck ends travel only as geometry, `{shaft, icon, position}`, in `location_data.map.hidden_shaft_stops` (only for drawn shafts, absent when empty), so the client cannot draw a POI icon or popup for a hidden room by accident. Tests A1-A7 | closed |
| T-36-19 | Information Disclosure | Validity verdict influenced by hidden stops | high | mitigate | Validity is judged over all stops of a shaft that has a revealed stop, by design (the player sees what the GM sees); a hidden stop of an unrevealed shaft changes no byte of the response. Validation over `shaft_view`; tests W12, W13 (whole-response comparison, ship-deck fields included) | closed |
| T-36-20 | Information Disclosure | `ship_deck_data` / `ship_deck_all_decks` | high | mitigate | Single filtered merge, owner rule fails closed. The owner of the flat visibility map is the explicit internal key `encounter_visibility_owner_slug`: `api_switch_view` writes the new location's slug when it replaces the map, `set_room_visibility` (the room-visibility POST) clears it, and `visibility_owner_slug` reads that key alone; an empty or non-string value is an unknown owner and fails closed. Tests H1-H6, O1-O13, W12, W13 (D-13 owner amendment, see AR-36-03). Verification re-opened this row (WR-01: a switch to a deckless location moved the old owner inputs and unfiltered the ship-deck fields, reproduced in 36-VERIFICATION.md); gap closure 36-11 closed it | closed |
| T-36-21 | Information Disclosure | `api_encounter_map_data` current_deck `shaft` | low | accept | See AR-36-02 | closed |
| T-36-SC, T-36-SC-02 … T-36-SC-10 | Tampering | npm / pip / cargo installs | high | mitigate | No package manifest or lockfile changed in the phase diff; no installs in any summary | closed |
| T-36-43 | Information Disclosure | `ship_deck_data` / `ship_deck_all_decks` owner rule (re-mitigation of T-36-20) | high | mitigate → accept | Owner key kept in step on the designed paths (switch, POST, read alone; tests O1-O8, O12, O13 pass). Audit 2026-11-30 reproduced two residual fail-open paths: WR-02 (`core/views/encounter.py:78-79` stores a non-dict `room_visibility`; the filters treat it as no map, 0 → 4 hidden `secret_lift` stops in the ship-deck fields and `current_deck`) and WR-01 (`toggle_room` `core/encounter_state.py:36-43` outside the store lock; threaded dev server only). Residual accepted as AR-36-06 | closed |
| T-36-22 | Tampering | persisted or hand-edited `encounter_visibility_owner_slug` | medium | mitigate | `visibility_owner_slug` (`encounter_shafts.py:225-239`) gives '' unless a non-empty str; default '' (`active_view_store.py:48`); tests O10, O11 | closed |
| T-36-23 | Information Disclosure | owner key in the SSE payload or API response | low | mitigate | Explicit field list `payload_builder.py:109-134`; test O9 | closed |
| T-36-24 | Information Disclosure | hidden-end stop fields (`adjacent_decks[].poi`, `hidden_shaft_stops`) | high | mitigate | `_allowlisted_stop` over `GHOST_POI_KEYS` (`encounter_shafts.py:112-122`), finite-only `_coord`; tests V6, A5, A6, P3 | closed |
| T-36-25 | Information Disclosure | revealed-shaft gate | high | mitigate | `shaft_view` / `revealed_shaft_ids` (`encounter_shafts.py:626-656`); tests P1b, W12, W13 (whole-response equality), V7 | closed |
| T-36-26 | Information Disclosure | colliding-room stops (D-22) | medium | mitigate | Dropped before the hidden check (`ghost_shaft_pois`, `_filtered_decks`, `hidden_active_shaft_stops`); tests V1, V3, A6, L7, W14 | closed |
| T-36-27 | Information Disclosure | a revealed shaft reaching a hidden room | low | accept | See AR-36-04 | closed |
| T-36-28 | Denial of Service | `shaft_view` / `hidden_active_shaft_stops` on malformed decks | medium | mitigate | Pure, `_warn_once`, non-list → empty; test V5; audit fuzz 0/6000 exceptions | closed |
| T-36-29 | Denial of Service | `normalizeShaftSize` / footprint with hostile sizes | medium | mitigate | `shaftRules.ts:137-154` cap 20, model try/catch → `EMPTY_SHAFT_MODEL`; tests S1, M18 | closed |
| T-36-30 | Tampering | `shaftSizes` prototype keys | low | mitigate | `usableSizes` own keys into a Map (`shaftGeometry.ts:343-351`); test M18 | closed |
| T-36-31 | Denial of Service | shaft frame cost per tick | low | accept | See AR-36-05 | closed |
| T-36-32 | Denial of Service | hostile `shafts:` block on the server | medium | mitigate | `_coord`, `normalize_shaft_size` cap 20, loader keeps a mapping only, builders return `{}`; tests Z2, Z3, G8, Y3, Y6 | closed |
| T-36-33 | Tampering | log injection via `shafts:` ids | medium | mitigate | `%r` templates, CR/LF-stripped source, bounded warn-once; test Y4 | closed |
| T-36-34 | Information Disclosure | `shaft_sizes` on the player wire | medium | mitigate | `player_shaft_sizes` (`encounter_shafts.py:805-830`) only for drawable revealed shafts in the sent window; test Z2 | closed |
| T-36-35 | Information Disclosure | `shaft_sizes` on the public all-decks listing | low | accept | See AR-36-01 | closed |
| T-36-36 | Information Disclosure | client trusting hidden-end stop shape | medium | mitigate | `sanitizeHiddenStop` (`deckStack.ts:433-447`) three keys, drops entries with `room`; tests H1, H2 | closed |
| T-36-37 | Denial of Service | malformed `hidden_shaft_stops` / `shaft_sizes` | medium | mitigate | Per-entry sanitising, `sanitizeShaftSizes` try/catch, model try/catch; tests H2, H5, H6 | closed |
| T-36-38 | Denial of Service | hostile `shaft_sizes` in the listing | low | mitigate | `sanitizeShaftSizes` in `buildGmDeckStack`; tests J3, J4, X8 | closed |
| T-36-39 | Tampering | warning rows from authored ids (script injection) | medium | mitigate | `ShaftWarningStrip.tsx:74` React text only; tests E3, E1 | closed |
| T-36-40 | Denial of Service | `validateShafts` on a hostile `shafts` value | medium | mitigate | Own keys, null-prototype, cap, outer try → empty report (`shaftRules.ts:163-418`); tests E2, E4 | closed |
| T-36-41 | Tampering | skill rewrite dropping the root `shafts:` block | medium | mitigate | Verbatim-copy rule in janus-import-deckplan, janus-add-ship, janus-player-ship (janus-skills 98a83b7, f106be7, cd95191; local, not yet pushed); worked examples pass `validate_shafts` | closed |
| T-36-42 | Denial of Service | `validate_shafts` / loader on a hostile `shafts:` block | medium | mitigate | Inside the existing loader try (`data_loader.py:719-726`), never raises; tests Y3, Y4, Y6 | closed |
| T-36-SC-11 … T-36-SC-19 | Tampering | npm / pip / cargo installs | high | mitigate | No manifest, lockfile or Dockerfile changed in `9120728~1..HEAD`; no installs in the 36-11 to 36-19 summaries | closed |
*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-36-01 | T-36-07, T-36-35 | Public all-decks endpoint returns `decks[].poi` with positions and `room` for the GM path; extends AR-35-01. Access-control fix is the Phase 35 D-17 backlog item | user (36-03-SUMMARY Accepted Exposure Note) | 2026-11-23 |
| AR-36-02 | T-36-21 | Public `api_encounter_map_data` is the GM read path and stays unfiltered (pinned by G7) | user (36-03-SUMMARY Accepted Exposure Note) | 2026-11-23 |
| AR-36-03 | T-36-20 | D-13 owner amendment: ship stops on room ids shared with another location ride the ship-deck fields during encounters there; a hidden ship room's shaft POIs are absent from BRIDGE ship data during an on-ship encounter. Since gap closure 36-11 the owner is the explicit key `encounter_visibility_owner_slug`, so these consequences hold only where they were approved; a room-visibility POST clears the owner (unknown, fail closed), so after one the ship-deck fields follow the posted map until the next location switch (stricter than consequence 1, never looser) | user (36-01 D-13 amendment) | 2026-11-22 |
| AR-36-04 | T-36-01, T-36-06, T-36-18, T-36-19, T-36-27 | D-13 amendment: players learn that a revealed shaft reaches a deck and where inside it; the hidden room itself, its id, label, contents and visibility stay fogged. Because a revealed shaft is judged over all its stops, a hidden stop's authoring can change whether that revealed shaft draws; a hidden stop of an unrevealed shaft still cannot | user (CONTEXT D-13 amendment) | 2026-11-24 |
| AR-36-05 | T-36-31 | Per-tick shaft frame cost is constant per column (6 SVG nodes, about 11 attribute writes, a few short strings since the 2026-11-29 glass-box shading, 87f32a4), bounded by the ±2 deck window and the number of authored shafts; writes go through refs with no per-frame React state | user (/gsd-secure-phase 36) | 2026-11-30 |
| AR-36-06 | T-36-43 (affects T-36-20, T-36-18) | Residual fail-open paths found by the 2026-11-30 audit and accepted unfixed. WR-02: an authenticated GM POST to the room-visibility endpoint with a non-dict `room_visibility` (e.g. `[1]`) returns 200, persists, and disables the hidden-room filters, so hidden ship shaft stops reach players in `ship_deck_*` and `current_deck` until the next valid POST or location switch; reachable in production by a GM request only. WR-01: `toggle_room` reads and writes outside the store lock, so a concurrent view switch can pair one location's map with another's owner; reachable only under the threaded dev server (gunicorn runs 1 gevent worker). Fix path when wanted: route `toggle_room` through `_sync_fn`, return 400 unless the value is a dict of str to bool, add regression tests | user (/gsd-secure-phase 36, chose accept over fix) | 2026-11-30 |
| AR-35-01 (carried) | — | Hidden-room POIs that are not shaft stops still reach players (Phase 35 D-17); unchanged by Phase 36, pinned by A3 and H3 | user (Phase 35) | — |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-11-23 | 31 | 30 | 1 (T-36-10, medium, non-blocking) | gsd-security-auditor |
| 2026-11-23 | 31 | 31 | 0 | orchestrator — T-36-10 fixed (4a4f189 RED, c39e03b GREEN), user chose fix-now |
| 2026-11-23 | 31 | 30 | 1 (T-36-20, high, blocking) | gsd-verifier — WR-01 reproduced; gap closure required |
| 2026-11-29 | 31 | 31 | 0 registered; 11 blocking declared threats of plans 36-11 to 36-19 await audit | planner gap closure 36-11 (WR-01 fixed, tests O1 to O13); register rows for the 30 declared threats of plans 36-11 to 36-19 are added by the next /gsd-secure-phase audit (see the deferral keys in the frontmatter) |
| 2026-11-29 | 31 | 31 | 0 registered; declared threats T-36-24 to T-36-28 of plan 36-12 await audit | executor gap closure 36-12 (D-13 player-matches-GM amendment; T-36-01, T-36-06, T-36-18, T-36-19 rewritten, AR-36-04 added, review IN-01 to IN-03 fixed) |
| 2026-11-30 | 62 | 62 | 0 | gsd-security-auditor (31 declared threats of 36-11 to 36-19: 29 verified; T-36-31 accepted as AR-36-05; T-36-43 residual WR-01/WR-02 reproduced and accepted by the user as AR-36-06) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-11-30 — all 31 declared threats of plans 36-11 to 36-19 audited (29 closed by verified mitigation; T-36-31 and the T-36-43 residual closed as accepted risks AR-36-05 and AR-36-06)

## Security Audit 2026-11-30

| Metric | Count |
|---|---|
| Threats found | 31 |
| Closed | 31 |
| Open | 0 |
