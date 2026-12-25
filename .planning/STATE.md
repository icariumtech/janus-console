---
gsd_state_version: "1.0"
milestone: v4.0
milestone_name: 3D Ships & Encounters
current_phase: 44
current_phase_name: Ship Models in the 3D View
status: planning
stopped_at: Phase 43 complete, ready to plan Phase 44
last_updated: "2026-12-25T21:18:01.361Z"
last_activity: 2026-12-25
last_activity_desc: Phase 43 complete, transitioned to Phase 44
state_head: 8247ae0091840ddff850dce0c30d1b798e36108b
progress:
  total_phases: 12
  completed_phases: 7
  total_plans: 101
  completed_plans: 101
  percent: 58
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-12-02)

**Core value:** Give the GM a single tool that enhances the tabletop experience with atmospheric digital interfaces without interrupting gameplay flow.
**Current focus:** Phase 43 — Blender Authoring Pipeline

## Current Position

Phase: 44 — Ship Models in the 3D View
Plan: Not started
Status: Ready to plan
Last activity: 2026-12-25 — Phase 43 complete, transitioned to Phase 44

Progress: [██████░░░░] 58% (1/11 phases)


## v1.0 Milestone Archive

- `.planning/milestones/v1.0-ROADMAP.md` — full phase details (19 phases, 49 plans)
- `.planning/milestones/v1.0-REQUIREMENTS.md` — 51/51 requirements satisfied
- `.planning/milestones/v1.0-MILESTONE-AUDIT.md` — audit (gaps closed by Phase 20)
- `.planning/MILESTONES.md` — milestone index
- v3.0 archive: `.planning/milestones/v3.0-ROADMAP.md`, `v3.0-REQUIREMENTS.md`, `v3.0-MILESTONE-AUDIT.md`, `v3.0-phases/`

## Accumulated Context

Decisions are logged in PROJECT.md Key Decisions table.

See `.planning/milestones/v1.0-ROADMAP.md` for full v1.0 decision log.

### Roadmap Evolution

- Phase 23 added: Containerization — Docker image with external data directory mount, live-reload for AI-managed game data, and best-practices for remote data mutations during play
- Phase 25 added: Map rotation controls
- Phase 28 added: GM Console Data Directory File Editor
- Phase 28.1 inserted (URGENT) after 28: Close gap: D-10 — data-changed SSE consumer + Phase 28 UAT + VERIFICATION.md for phases 25/27/28
- Phase 29 added: Interactive deckplan map editor with live preview, YAML sync, and POI placement
- Phase 30 added + executed (2026-06-06, out of order before 29): AI map editing — element resolver + find_map_element/edit_map_element MCP tools
- Phase 34 added (2026-10-14): GM-Controlled Projection and Iso Rotation — GM-broadcast top-down/iso mode, 90° iso rotation
- Phase 35 added (2026-10-14): Stacked Deck View with Animated Transitions — semi-transparent stacked decks in iso, GSAP deck-switch animation
- Phase 36 added (2026-11-15): Ladder and Elevator Shafts in Stacked Deck View — shaft columns between stacked decks where ladder/elevator POIs align (from the 35 ghost-depth prototype)
- v4.0 roadmap created (2026-12-01): Phases 37–47 added — 37 Fixed-Position Doors, 38 Scene Contract and 3D Generation, 39–40 3D Encounter View (two halves), 41 Map Surfaces on 3D, 42 Editor Preview on 3D, 43 Blender Authoring Pipeline, 44 Ship Models in the 3D View, 45 Scatter Props, 46 Build Outside the Repo, 47 Retire the 2D Renderer. Blender track (43) needs only 37 + 38 and can run in parallel with 39–42; 44 joins both tracks; 47 runs last.
- Phase 48 added (2026-12-25): Blender ship round-trip over MCP — Claude Desktop imports a ship via the janus-console MCP, edits the .blend, uploads it and gets structured, machine-parseable export errors (`ship.sh --json`, stable error codes, atomic upload). Origin: Phase 43 UAT. Overlaps Phases 44 and 46.

### v4.0 Open Questions (decided in the named phase's discussion)

- Phase 38 (decided 2026-12-02): the ship rotates as one and mixed deck rotations are refused; the browser builds only a default stacked-shell hull; the profile hull moved to Phase 43 (GEN-03); the GM 3D toggle becomes a dev-only switch
- Phase 39: drei `CameraControls` swap between orthographic top-down and perspective orbit (fallback: key controls on mode); iOS WebGL device test
- Phase 40: deck-switch style (validated 0.7 s slide vs camera focus plus crossfade; confirm with the GM); token interaction model (drag vs click-to-move)
- Phase 41: WebGL context architecture (one shared Canvas via drei `View` vs one Canvas per visible surface with `loseContext()`)
- Phase 43: write-back mechanism (host Python text splice vs Node CST patch); Blender exporter behaviour spike; `ship.blend` storage and dev-vs-server data copies
- Phase 44: stale-model warning placement; reverse-proxy body limit on icarium
- Phase 45: prop storage (YAML placements + glb prototypes recommended)
- Decided at scoping (do not reopen): fog stays client-side (AR-35-01 extends to 3D and the public glb); uploads keep the trusted-network model with size caps and file-type checks; blueprint detail stays flat lines in 3D

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 261203-xbm | Fix WR-05: guard drawableOf against buildSceneModel throws and gate GM drawable memo on dev_3d | 2026-12-04 | ef0c0c1 | [261203-xbm-fix-wr-05-guard-drawableof-against-build](./quick/261203-xbm-fix-wr-05-guard-drawableof-against-build/) |
| 261204-cq4 | Widen non-finite wire form: NaN/Infinity in any deck payload number is JSON-safe on SSE and GM listings; 2D refuses it (also fixes 38 IN-02) | 2026-12-04 | b7e0813 | [261204-cq4-widen-non-finite-wire-form-make-nan-infi](./quick/261204-cq4-widen-non-finite-wire-form-make-nan-infi/) |
| 261206-hrm | IN-03: require GM login on the all-decks listing (narrows AR-35-01; map-data unchanged) | 2026-12-06 | cd56c26 | [261206-hrm-in-03-filter-the-all-decks-listing-per-v](./quick/261206-hrm-in-03-filter-the-all-decks-listing-per-v/) |
| 261206-idu | IN-01: drawableOf builds its probe model quietly, so model warnings and errors log once (via Ship3DView) | 2026-12-06 | 74e279c | [261206-idu-in-01-make-the-drawableof-probe-build-qu](./quick/261206-idu-in-01-make-the-drawableof-probe-build-qu/) |

## Deferred Items

### Phase 37 carry-over (2026-12-02)

- ⚠️ [Phase 37] icarium live door conversion not run — follow docs/runbooks/convert-doors.md (backup first); UAT test 7 deferred → ROADMAP backlog 999.2
- ⚠️ [Phase 37] janus-skills commit 8550e29 unpushed and console branch unmerged; schema-encounters.md in janus-skills still shows `along` until sync — UAT test 8 deferred → ROADMAP backlog 999.3
- [Phase 37] 37-VALIDATION.md still draft (nyquist audit not run) — /gsd-validate-phase 37
- [Phase 37] demeter `corridor_2_b_door_0` joins a room to itself; accepted as a permanent GM-only dropped-door warning (UAT test 5)

### Phase 36 carry-over (2026-11-30)

- ⚠️ [Phase 36] AR-36-06: WR-02 room-visibility POST with a non-dict body fails open (reachable in production); WR-01 owner-slug race (dev server only) — accepted risk, unfixed
- [Phase 36] Advisory review findings open: WR-03 (no test that slide frames reach the below shaft part), IN-01..IN-08 (see 36-REVIEW-DISPOSITION.md)
- [Phase 36] Known limit: a shaft column passing through the active deck without a stop there draws in the above part (over the active floor)
- [Phase 36] janus-skills has unpushed local commits (36-07/36-18 skill prose)

### Phase 35 carry-over (2026-11-16)

- ⚠️ [Phase 35] Live data on icarium: D-20 level swap for campaign/ship/deckplan.yaml not applied/checked (root-only file) — ROADMAP backlog 999.1
- ⚠️ [Phase 35] `api_encounter_map_data` remains unauthenticated (accepted risk AR-35-01, pre-existing). AR-35-01 narrowed 2026-12-06 (quick 261206-hrm, de9cd0c): `api_encounter_all_decks` now requires a GM login
- [Phase 35] IN-01: room-outline fallback stack step depends on active deck/fog; docstring claims otherwise (no current location affected)


Items acknowledged and deferred at v3.0 milestone close, most recent first (the 2 Phase 29 deferred_items were resolved, not acknowledged):

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| debug_sessions | 34-default-view-flicker | diagnosed | 2026-12-01 | v3.0 |
| debug_sessions | custom-token-not-placeable | investigating | 2026-12-01 | v3.0 |
| debug_sessions | token-drag-preview-too-large | diagnosed | 2026-12-01 | v3.0 |
| debug_sessions | token-labels-gm-console | investigating | 2026-12-01 | v3.0 |
| debug_sessions | token-popup-missing-controls | investigating | 2026-12-01 | v3.0 |
| debug_sessions | token-visibility-hidden-rooms | diagnosed | 2026-12-01 | v3.0 |
| todos | 2026-10-14-janus-skills-default-view-authoring.md | (presence-only) | 2026-12-01 | v3.0 |
| uat_gaps | 02/02-UAT.md | passed (archived v1.0) | 2026-12-01 | v3.0 |
| uat_gaps | 03/03-UAT.md | diagnosed (archived v1.0) | 2026-12-01 | v3.0 |
| uat_gaps | 14/14-UAT.md | passed (archived v1.0) | 2026-12-01 | v3.0 |
| uat_gaps | 16/16-HUMAN-UAT.md | partial (archived v1.0) | 2026-12-01 | v3.0 |
| uat_gaps | 17/17-HUMAN-UAT.md | partial (archived v1.0) | 2026-12-01 | v3.0 |
| uat_gaps | 18/18-UAT.md | testing (archived v1.0) | 2026-12-01 | v3.0 |
| verification_gaps | 09/09-VERIFICATION.md | human_needed (archived v1.0) | 2026-12-01 | v3.0 |
| verification_gaps | 16/16-VERIFICATION.md | human_needed (archived v1.0) | 2026-12-01 | v3.0 |
| verification_gaps | 17/17-VERIFICATION.md | human_needed (archived v1.0) | 2026-12-01 | v3.0 |
| verification_gaps | 18/18-VERIFICATION.md | human_needed (archived v1.0) | 2026-12-01 | v3.0 |

Items acknowledged and deferred at v2.0 milestone close on 2026-06-12 (all pre-date v2.0 scope):

| Category | Item | Status |
|----------|------|--------|
| debug | custom-token-not-placeable | investigating (stale, 2026-02-16) |
| debug | token-drag-preview-too-large | diagnosed (stale, 2026-02-16) |
| debug | token-labels-gm-console | investigating (stale, 2026-02-16) |
| debug | token-popup-missing-controls | investigating (stale, 2026-02-16) |
| debug | token-visibility-hidden-rooms | diagnosed (stale, 2026-02-16) |
| uat | Phase 02 02-UAT.md | passed, 0 pending (status-field noise) |
| uat | Phase 03 03-UAT.md | diagnosed, 0 pending (status-field noise) |
| uat | Phase 14 14-UAT.md | passed, 0 pending (status-field noise) |
| uat | Phase 16 16-HUMAN-UAT.md | partial — 2 pending scenarios (v1.0) |
| uat | Phase 17 17-HUMAN-UAT.md | partial — 2 pending scenarios (v1.0) |
| uat | Phase 18 18-UAT.md | testing, 0 pending (status-field noise) |
| verification | Phase 09 09-VERIFICATION.md | human_needed (v1.0) |
| verification | Phase 16 16-VERIFICATION.md | human_needed (v1.0) |
| verification | Phase 17 17-VERIFICATION.md | human_needed (v1.0) |
| verification | Phase 18 18-VERIFICATION.md | human_needed (v1.0) |
| todo | 2026-03-26-replace-charon-view-with-overlay-tool-on-standby-view | pending (ui) |
| todo | 2026-03-26-show-docs-and-npc-portraits-on-standby-view | pending (ui) |

## Session Continuity

**Resume file:** None

Last session: 2026-12-25T18:55:22.676Z
Stopped at: Phase 43 complete, ready to plan Phase 44

Next step: continue Phase 43 execution (phase 40 and 39 verify-work browser items and the phase 42 gap re-verify also remain open)

## Performance Metrics

| Phase | Plan | Duration | Notes |
|-------|------|----------|-------|
| Phase 24 P03 | 128 | 3 tasks | 2 files |
| Phase 24 P05 | 3min | 3 tasks | 4 files |
| Phase 27-mcp-image-upload P01 | 2min | 2 tasks | 7 files |
| Phase 28.1 P01 | 12min | 2 tasks | 2 files |
| Phase 28.1 P02 | interactive | 11 UAT tests | all pass |
| Phase 28.1 P03 | 15min | 3 tasks | 3 VERIFICATION files |
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 31 P01 | ~15min | 2 tasks | 10 files |
| Phase 31 P02 | ~20min | 3 tasks | 11 files |
| Phase 31 P03 | ~60min (Task 1) + human verification | 2 tasks | 1 files |
| Phase 32 P01 | 12min | 2 tasks | 3 files |
| Phase 32 P02 | ~7min | 2 tasks | 3 files |
| Phase 32 P03 | ~15min | 2 tasks | 3 files |
| Phase 33 P01 | ~15min | 2 tasks | 7 files |
| Phase 34 P02 | 15 min | 3 tasks | 14 files |
| Phase 34 P03 | 6 min | 2 tasks | 6 files |
| Phase 34 P04 | 8 min | 2 tasks | 8 files |
| Phase 34 P05 | 3 min | 3 tasks | 11 files |
| Phase 34 P06 | 12 min | 2 tasks | 5 files |
| Phase 34 P07 | 4 min | 2 tasks | 4 files |
| Phase 35 P01 | 8 min | 2 tasks | 9 files |
| Phase 35 P02 | 6 min | 2 tasks | 4 files |
| Phase 35 P03 | 5 min | 2 tasks | 3 files |
| Phase 35 P04 | 6 min | 2 tasks | 2 files |
| Phase 35 P05 | 6 min | 2 tasks | 2 files |
| Phase 35 P06 | 5 min | 3 tasks | 7 files |
| Phase 35 P07 | 10 min | 2 tasks | 4 files |
| Phase 35 P08 | 14 min | 2 tasks | 5 files |
| Phase 35 P09 | 16 min | 2 tasks | 4 files |
| Phase 35 P10 | 14min | 2 tasks | 4 files |
| Phase 35 P13 | 4min | 2 tasks | 9 files |
| Phase 35 P11 | 40min | 2 tasks | 7 files |
| Phase 35 P12 | 35min | 2 tasks | 7 files |
| Phase 36 P02 | 4 min | 2 tasks | 3 files |
| Phase 36 P03 | 15 min | 3 tasks | 8 files |
| Phase 36 P05 | 5 min | 3 tasks | 9 files |
| Phase 36 P04 | 12 min | 2 tasks | 7 files |
| Phase 36 P06 | 6 min | 3 tasks | 7 files |
| Phase 36 P07 | 12 min | 3 tasks | 3 files |
| Phase 36 P10 | 7 min | 2 tasks | 4 files |
| Phase 36 P08 | 4 min | 2 tasks | 6 files |
| Phase 36 P09 | 9 min | 2 tasks | 4 files |
| Phase 36 P11 | 15 min | 3 tasks | 10 files |
| Phase 36 P13 | 25 min | 3 tasks | 7 files |
| Phase 36 P12 | 70 min | 3 tasks | 11 files |
| Phase 36 P14 | 35 min | 2 tasks | 8 files |
| Phase 36 P15 | 25 min | 2 tasks | 5 files |
| Phase 36 P19 | 4 min | 2 tasks | 6 files |
| Phase 36 P16 | 6 min | 2 tasks | 7 files |
| Phase 36 P17 | 5 min | 2 tasks | 7 files |
| Phase 36 P18 | 12 min | 3 tasks | 3 files |
| Phase 37 P01 | 25 min | 2 tasks | 8 files |
| Phase 37 P02 | 12 min | 2 tasks | 8 files |
| Phase 37 P03 | 15 min | 3 tasks | 2 files |
| Phase 37 P04 | 35 min | 3 tasks | 2 files |
| Phase 37 P10 | 20min | 3 tasks | 4 files |
| Phase 37 P05 | 40 min | 3 tasks | 3 files |
| Phase 37 P06 | 25 min | 3 tasks | 12 files |
| Phase 37 P07 | 30 min | 3 tasks | 9 files |
| Phase 37 P08 | 8 min | 2 tasks | 7 files |
| Phase 37 P09 | 12 min | 2 tasks | 9 files |
| Phase 37 P13 | 8 min | 2 tasks | 4 files |
| Phase 37 P11 | 15 min | 3 tasks | 6 files |
| Phase 37 P12 | 3 min | 3 tasks | 2 files |
| Phase 37 P14 | 8min | 2 tasks | 2 files |
| Phase 38 P01 | 15min | 2 tasks | 6 files |
| Phase 38 P02 | 4 min | 3 tasks | 5 files |
| Phase 38 P03 | 4 min | 2 tasks | 7 files |
| Phase 38 P04 | 4 min | 3 tasks | 8 files |
| Phase 38 P05 | 7 min | 2 tasks | 8 files |
| Phase 38 P06 | 4 min | 3 tasks | 9 files |
| Phase 38 P07 | 9 min | 3 tasks | 8 files |
| Phase 38 P08 | 6 min | 2 tasks | 5 files |
| Phase 38 P09 | 5 min | 2 tasks | 5 files |
| Phase 38 P10 | 13 min | 3 tasks | 10 files |
| Phase 38 P11 | 8 min | 3 tasks | 9 files |
| Phase 38 P12 | 8 min | 2 tasks | 9 files |
| Phase 38 P13 | 9 min | 2 tasks | 6 files |
| Phase 38 P14 | 6 min | 2 tasks | 8 files |
| Phase 38 P15 | 3 min | 3 tasks | 9 files |
| Phase 38 P16 | 4 min | 2 tasks | 5 files |
| Phase 39 P16 | 25 min | 3 tasks | 6 files |
| Phase 39 P17 | 11min | 4 tasks | 18 files |
| Phase 40 P01 | 5 min | 2 tasks | 6 files |
| Phase 40 P02 | 3 min | 3 tasks | 8 files |
| Phase 40 P03 | 2 min | 3 tasks | 7 files |
| Phase 40 P04 | 6 min | 3 tasks | 6 files |
| Phase 40 P05 | 6 min | 3 tasks | 8 files |
| Phase 40 P06 | 11 min | 3 tasks | 13 files |
| Phase 40 P07 | 4 min | 3 tasks | 10 files |
| Phase 40 P08 | 10 min | 3 tasks | 14 files |
| Phase 40 P09 | 8 min | 3 tasks | 11 files |
| Phase 40 P10 | 14 min | 3 tasks | 12 files |
| Phase 40 P11 | 14 min | 3 tasks | 20 files |
| Phase 40 P12 | 30 min | 3 tasks | 14 files |
| Phase 40 P13 | 13 min | 3 tasks | 5 files |
| Phase 41 P01 | 15 min | 3 tasks | 5 files |
| Phase 41 P02 | 10 min | 3 tasks | 11 files |
| Phase 41 P03 | 15 min | 3 tasks | 8 files |
| Phase 41 P04 | 35 min | 3 tasks | 11 files |
| Phase 41 P05 | 10 min | 2 tasks | 2 files |
| Phase 41 P06 | 10 min | 2 tasks | 8 files |
| Phase 41 P07 | 55 min | 3 tasks | 9 files |
| Phase 41 P08 | 12 min | 3 tasks | 4 files |
| Phase 42 P01 | 15 min | 2 tasks | 8 files |
| Phase 42 P02 | 7 min | 3 tasks | 9 files |
| Phase 42 P03 | 4 min | 2 tasks | 9 files |
| Phase 42 P04 | 6 min | 2 tasks | 7 files |
| Phase 42 P05 | 6 min | 3 tasks | 7 files |
| Phase 42 P12 | 12 min | 1 tasks | 4 files |
| Phase 42 P07 | 8 min | 2 tasks | 9 files |
| Phase 42 P08 | 11 min | 3 tasks | 12 files |
| Phase 42 P09 | 9 min | 2 tasks | 9 files |
| Phase 42 P10 | 7 min | 2 tasks | 6 files |
| Phase 42 P13 | 20min | 2 tasks | 4 files |
| Phase 42 P14 | 15min | 2 tasks | 2 files |
| Phase 42 P15 | 25min | 2 tasks | 4 files |
| Phase 42 P16 | 12min | 3 tasks | 4 files |
| Phase 43 P01 | 30 min | 3 tasks | 5 files |
| Phase 43 P03 | 30min | 3 tasks | 5 files |
| Phase 43 P11 | 15 min | 2 tasks | 4 files |
| Phase 43 P02 | 6min | 3 tasks | 2 files |
| Phase 43 P04 | 30min | 3 tasks | 4 files |
| Phase 43 P05 | 5 min | 2 tasks | 5 files |
| Phase 43 P07 | 11min | 3 tasks | 8 files |
| Phase 43 P14 | 25min | 3 tasks | 4 files |
| Phase 43 P06 | 10min | 3 tasks | 4 files |
| Phase 43 P08 | 40min | 3 tasks | 7 files |
| Phase 43 P12 | 70min | 3 tasks | 8 files |
| Phase 43 P09 | 45min | 3 tasks | 4 files |
| Phase 43 P13 | 95min | 2 tasks | 5 files |
| Phase 43 P10 | 110min | 3 tasks | 15 files |
| Phase 43 P15 | 20min | 2 tasks | 7 files |
| Phase 43 P16 | 12min | 2 tasks | 3 files |

## Operator Next Steps


- Discuss and plan the first v4.0 phase: /gsd-discuss-phase 37, then /gsd-plan-phase 37


## Decisions

- [Phase ?]: Per-deck hulls are add-alongside (polygon/polygons both valid, no migration); hullNormalizer never throws — drops malformed polygons with a warning
- [Phase ?]: detailNormalizer is deliberately not reveal-aware; interior details gain reveal gating structurally by mounting inside the room's existing SVG reveal group (D-12/D-13)
- [Phase ?]: Phase 31 plan 03 Task 1 confirmed the backend thin-passthrough assumption with zero source changes (Django regression suite, 6 tests); Task 2's human-verify checkpoint was approved 2026-08-04, closing Phase 31
- [Phase 31]: Task 2 checkpoint approved via iterative screenshot review (3 of 8 how-to-verify sub-items directly confirmed: HULL-02, DET-01, DET-03) followed by a final unqualified "approved" covering the remaining sub-items on trust. See 31-03-SUMMARY.md Checkpoint Status for full traceability.
- [Phase 32]: 32-01: D-05/D-06 circle detection implemented; non-circular ellipses rejected (never approximated); all_areas ordered_ids also needed the polygon-key guard beyond what the plan named
- [Phase 32]: 32-02: HULL-03 satisfied via shared `_extract_hull_layer()`/`_write_hull_block()` for both root and per-deck Hull sublayers (multi-deck-only scoping, Pitfall 4); the plan's assumed regression-test fixture content did not match reality (both ship_template*.svg Hull layers hold only a placeholder `<rect>`, no `<path>`) — corrected via source-grounding, test adjusted to true pre-refactor behavior plus an added controlled-fixture test proving the compact-form case
- [Phase 32]: 32-03: DET-02 satisfied via `_extract_details_layer()` — closed/open read from the raw d string directly (never `parse_path_d()`'s return value, per Pattern 4/Pitfall 3); room association reuses `_find_room_at()` unchanged; circle details reuse Plan 01's circle-shape helpers. Phase-gate: full 19-test suite green, both fixture SVGs re-converted with zero output drift — Phase 32 (all 3 plans) complete.
- [Phase 33]: 33-01: isoProjection uses fixed tilt:30/rotation:45 constants (true 30-degree isometric, not 26.565-degree dimetric); circleTransform's matrix field names mirror SVG matrix(a,b,c,d,e,f) order; added vectorEffect=non-scaling-stroke on circle-as-ellipse strokes to prevent stroke-width inflation from the scaling transform
- [Phase 34]: 34-02: default_view keys are default_view/projection/rotation_offset (rotation_offset avoids collision with per-deck rotation)
- [Phase 34]: 34-02: authored default view applies only when encounter_view_location_slug differs from the requested slug (BRIDGE/STANDBY clear location_slug, so it cannot detect a return)
- [Phase 34]: 34-03: authored deck rotation folded into iso azimuth (45 + offset + authored); screenRotationFor('iso') is 0; top-down keeps authored rotation as outer screen rotate
- [Phase 34]: 34-03: offset-only changes fade, projection/location changes (alone or with offset) cut; planTransition returns restore (fadeIn only, no snap/reset) when displayed orientation already equals the latest request
- [Phase 34]: 34-04: mapRotation now holds the residual screen rotation (screenRotationFor), keeping rotViewBox math and inverse-rotate call sites unchanged
- [Phase 34]: 34-04: renderer local mode is structurally server-free (private useState, explicit branch, no service import); GM EncounterView passes broadcast mode with onRotate only until 34-05
- [Phase 34]: 34-05: Only the GM tactical map passes viewControl mode 'broadcast'; player terminal, side panel and all thumbnails mirror viewOrientation read-only; editor preview uses mode 'local' with no service import
- [Phase 34]: 34-06: rotate buttons flank projection toggle with 18px glyph style (ROTATE_BUTTON_STYLE); CONTEXT D-02 amended at GM request (G-34-5)
- [Phase 34]: 34-07: GM encounter map renders from a slug-bound unit (useLocationMapBundle); previous map frozen in its own view until the new map+manifest arrive; mutating controls withheld during the freeze (endpoints take no slug)
- [Phase 35]: 35-01: ghost room dropped only when visibility is explicitly False (D-18); D-22 collision drop is location-wide server-side while the colliding_room_ids wire list is scoped to ids authored on sent decks; adjacent_decks emitted for encounter locations only (D-21)
- [Phase 35]: 35-02: Demeter deck_b ids renamed with _b suffix and campaign ship levels swapped (lower_deck 1, main_deck 2); live icarium data rename is a manual follow-up covered by D-22 collision drop
- [Phase 35]: 35-03: ghost room dim (0.25) lives on a per-room wrapper group; a player ghost room renders iff isRoomVisible (D-18), malformed ghost rooms are dropped and reported with console.error
- [Phase 35]: 35-04: planStackTween shift taken from first layer shared by prev and next; 0 when none shared
- [Phase 35]: 35-05: planDeckSwitch checks iso before restore; restore is top-down only, and an unknown deck id on either side is a cut
- [Phase 35]: 35-06: GM stack active deck id comes from bundle.mapData.deck_id (committed with the map), never activeView; GM colliding-id set is location-wide and carried on DeckStackInput.collidingRoomIds; D-21 keeps BRIDGE ship maps single-deck
- [Phase 35]: 35-07: deck swap resets pan/zoom only when the orientation changes; iso deck switch sets the displayed deck id in the request's commit with no wrapper timeline
- [Phase 35]: 35-07: old deck map/tokens held in useDisplayedDeckContent ref (written only when not lagging) during the top-down fade
- [Phase 35]: 35-08: Active stack-layer wrapper keyed by displayed deck id (survives projection toggles); GSAP sole writer of wrapper y/opacity, 35-01 React-owned ghost transform/opacity stub removed
- [Phase 35]: 35-08: useDeckStackMotion clears transform/opacity only on the enabled-to-disabled edge; ghost layers sharing the active key are dropped to avoid duplicate React keys
- [Phase 35]: 35-09: in iso the active layer wrapper is keyed by the requested deck id so every wrapper persists across a deck switch — The displayed deck id lags the request by one layout pass; keying by it remounted the incoming ghost wrapper and lost its live GSAP values
- [Phase 35]: 35-09: the stack slide tweens use lazy: false — GSAP otherwise defers fromTo start values to the next ticker tick, flashing entering layers at opacity 1
- [Phase 35]: D-21 (locked, user-approved 2026-10-26): stack runs on GM tactical map and player encounter terminal only; BRIDGE ship maps stay single-deck — Overrides the UI-SPEC mount-table rows for the BridgeView thumbnail and GM side panel
- [Phase 35]: D-22 (interim safeguard): colliding room ids dropped from every ghost layer, including the transient exiting ghost, on GM and player paths — Deliberate exception to D-18; inert once ids are unique (D-19 plus manual icarium rename)
- [Phase 35]: 35-10: dropCollidingRooms returns non-array-rooms decks unchanged (WR-04 closed); TokenLayer unmount releases tokenTouchActive only when a drag is in progress
- [Phase 35]: 35-13: D-17 amended for the additive location_data.map.deck_hulls field only (hull outline, unit_size, rotation of every deck, never rooms); emitted only when adjacent_decks is
- [Phase 35]: 35-11: stack step = exact tallest vertical slice of the full-location union hull plus one cell (hull, then room outlines, then fixed 90); computed from displayed projection/offset so it changes only at the orientation snap
- [Phase 35]: 35-12: svg box vertical margin from union hull bounds and full-location deck count (never the active deck), capped at 12x band; width and fit scale unchanged (D-05, D-09)
- [Phase 35]: 35-12: usePanZoom origin is one stable object overwritten in a layout effect; hook not edited
- [Phase 36]: 36-02: validate_shafts checks are independent; a shaft is drawable only when none of the five shaft-level checks hits (an icon issue concerns an ignored POI, not the shaft)
- [Phase 36]: 36-02: shaft ids sort by code point and level ties keep input order; the TypeScript mirror (36-05) must match the golden vectors in core/tests/fixtures/shaft_vectors.json
- [Phase 36]: 36-02: log_shaft_issues dedupes on reprs of (source, version, code, shaft, decks), bounded by _WARNED_MAX, values passed as percent-r logging arguments
- [Phase 36]: 36-03: revealed-stops gate - ghost stops are sent only for shafts valid among the revealed stops (validate_shafts over revealed_decks), so a hidden stop of any authoring shape changes no byte of the player response
- [Phase 36]: 36-03: shaft_continuations is a revealed-only sorted [{shaft, direction}] next to adjacent_decks; window membership reuses select_adjacent_decks; one golden file (24 cases, audience both|server) pins it for Python and the TypeScript GM derivation
- [Phase 36]: 36-03: all-decks listing decks[].poi carries every drawable stop with its room (fog-free, colliding rooms dropped); accepted exposure extends AR-35-01 (T-36-07) and shaft keys on api_encounter_map_data (T-36-21), pinned unfiltered by test G7
- [Phase 36]: 36-05: validateShafts returns shafts on a null-prototype record and groups with a Map, so shaft ids such as __proto__ are ordinary ids; read it with Object.entries
- [Phase 36]: 36-04: loader shaft validation runs over the whole location (no fog) and is wrapped so it never blocks a deckplan load; add_poi rejects any present non-string or blank shaft
- [Phase 36]: 36-06: a shaft stop whose room is present but not a string is dropped (fail closed); a player drops hidden-room stops, the GM keeps them at x0.3 (SHAFT_DIM_FACTOR); colliding-room stops survive only on the current non-exiting active layer
- [Phase 36]: 36-06: ShaftLayerInput carries slot (required); the active layer is slot 0 and not exiting; buildShaftModel validates in-window stops with validateShafts and returns the empty model on any failure
- [Phase 36]: 36-07: all three deckplan skills define shaft, default_view and rotation inline (synced schema copy lacks shaft until push); stub skills carry a conditional shaft step (13b / 9b) since a one-deck stub holds no shaft
- [Phase 36]: 36-10: clip column virtual end copies the real end's cx/cy/halfW/halfH; exiting layers are told apart by exiting, not slot, for the clip window and the full flag
- [Phase 36]: 36-08: shafts ride the deck-stack timeline through one proxy tween on the existing slide timeline and a single imperative ShaftLayerHandle.apply; the useDeckStackMotion header now states the per-frame onFrame exception (no React state, only during a slide)
- [Phase 36]: 36-09: gmShaftContinuations mirrors the server continuation rule (level-order index window, plain string sort) and is held to the 16 shared golden both cases
- [Phase 36]: 36-11: encounter_visibility_owner_slug is the explicit owner of the flat room visibility map; the room-visibility POST clears it (fail closed); threats_open set to 11 pending audit of 30 declared threats
- [Phase 36]: 36-13: shaft column is a solid iso prism shared by active and ghost ends; activeness drives emphasis only, no vertex shift
- [Phase 36]: 36-13: shaft footprint size capped at 20 cells per side, unusable sizes fall back to 1 by 1, size never changes validation
- [Phase 36]: 36-12: a shaft with one revealed stop is sent whole to players, hidden ends as {shaft, icon, position} only (D-13 amendment); current_deck stays strict and the hidden active-deck ends travel in location_data.map.hidden_shaft_stops
- [Phase 36]: 36-12: every stop sent to a player is assembled by _allowlisted_stop from GHOST_POI_KEYS (review IN-02 fixed on both halves)
- [Phase 36]: 36-14: shaft size usable only when w and h are finite non-boolean numbers in (0, 20]; unusable sizes draw 1 by 1 and never block loading; loader passes the authored shafts mapping through, consumers normalise
- [Phase 36]: 36-15: hidden shaft ends feed the shaft model only (never a POI); a hidden_shaft_stops entry with a room key is dropped; shaft_sizes sanitised on a prototype-free object via sanitizeShaftSizes
- [Phase 36]: 36-19: a shafts block of None is no block (no issue); any other non-mapping is one invalid-shaft-size with shaft null; an empty mapping is silent
- [Phase 36]: 36-19: invalid-shaft-size and shaft-entry-without-stops are independent checks per id (one id can get both, size first); both carry decks []
- [Phase 36]: 36-19: shaft_size_vectors.json (36 cases, hand-written expectations, max_cells 20) is the shared golden file for the TS mirror in 36-17; shaft_vectors.json untouched
- [Phase 36]: 36-16: GM shaft sizes ride the committed location bundle (LocationMapBundle.shaftSizes), sanitised in buildGmDeckStack by the shared sanitizeShaftSizes; nothing fetched separately
- [Phase 36]: 36-17: Map/class-instance shafts block read via own enumerable entries; only undefined/null mean no block; unreadable block (throwing Proxy) is one invalid-shaft-size with null shaft; entries read per-entry so one throwing getter never hides others
- [Phase 36]: 36-18: janus-skills deckplan skills define the shafts: block inline (not via the unsynced resources/schema-encounters.md) and copy the root block verbatim on any whole-file write; three local unpushed janus-skills commits
- [Phase 37]: door_structure_fault marker is set before logging in load_deckplan so a log or stat failure cannot leave a faulty deckplan unmarked
- [Phase 37]: Door position validity is numeric non-bool x, y, angle only (no finiteness check), matching the shared vectors and TS mirror
- [Phase 37]: door_snapshot compare checks unpinned ids against legacy derived ids only under --require-new-ids; default needs non-empty id (exit 0 on unchanged data)
- [Phase 37]: 37-03: SnapResult carries decimals so the converter formats written x and y at the precision whose on-wall guarantee was proven
- [Phase 37]: 37-04: door_convert writes x/y at SnapResult.decimals and verify_conversion re-measures the written text against the wall (1e-4); pin then convert equals all; convert stage refuses id-less doors
- [Phase 37]: 37-04: line-level verification is a layout comparison (lines outside door entries byte-identical, comments inside entries unchanged) instead of a difflib diff
- [Phase 37]: svg_to_map emits only fixed-position doors with ids <first room>_door_N (one counter per room across decks); unplaced_door_N when no room
- [Phase 37]: convert_doors migrates door state for stages pin and all only; --check fails while files or door state are pending
- [Phase 37]: convert_doors writes door state before files so a re-run finishes an interrupted conversion
- [Phase 37]: 37-06: cronus committed as-is, then ids pinned, then along doors converted, as three separate commits with oracle compare (0 mismatches) after each; schema doc edits ride in the pin and convert commits
- [Phase 37]: 37-07: structural door check lives once in safe_write_yaml (validate_doors keyword, bypassed only by convert_doors pin stage); refusal is HTTP 400 {error, door_errors} on PUT, PATCH, list-append and map-edit; no geometry check in Python (D-12)
- [Phase 37]: 37-07: map-edit addresses doors by explicit id only; _derive_door_id removed, id-less doors not addressable (D-03)
- [Phase 37]: 37-08: findOverlaps returns every overlapping pair; strict normalizeDoors throws the first, normalizeDoorsLenient drops the later door per pair in list order
- [Phase 37]: 37-08: AuthoredDoor is one interface with required id; AuthoredDoorRel, AuthoredDoorPos and isAuthoredDoorPos removed
- [Phase 37]: 37-09: a fault on any deck refuses every deck of the deckplan; a marker-only GM sees a fixed pointer to the editor, never door names (D-08, D-09)
- [Phase 37]: 37-09: dropped geometry/overlap doors reach the GM via a GM-only door-drop-warning line on the live map and a row in the editor strip (D-11)
- [Phase 37]: 37-13: exporter drops the later of two overlapping doors via normalizeDoorsLenient (shared with the 2D renderer); structural door errors exit 1 with no output
- [Phase 37]: 37-11: door pitfalls P8-P10 live at the end of the schema doc Door Fields section and are pinned by SchemaDocDoorTests; janus-skills SKILL.md edits committed locally (not pushed)
- [Phase 37]: 37-12: cronus and demeter model.glb rebuilt via tools/blender/ship.sh (no --render) so hologram door status keys match the explicit deckplan ids
- [Phase 37]: 37-14: Author docs teach only fixed-position doors with explicit ship-unique ids; relational key mentioned only as refused
- [Phase 38]: 38-01: grid_center is two finite floats computed server-side over every room and hull vertex (hull holes excluded), None on malformed deckplan
- [Phase 38]: 38-01: dev_3d payload field reads settings.JANUS_DEV_3D at call time; JANUS_DEV_3D is on only for the exact env value 'True'; encounter_hologram untouched until Phase 47
- [Phase 38]: 38-02: Deck rotation: all decks share one rotation in {0,90,180,270}; mixed or invalid is a structural error stamped as bare rotation_structure_fault on every deck (separate from door_structure_fault); bool, NaN, strings rejected; no save is refused
- [Phase 38]: Plan 38-03: fault gate applies to every viewer kind (zero nodes plus fault marker on a stamped flag); fog data rides SceneInput.roomVisibility and Viewer is only {kind}
- [Phase 38]: 38-04: model.yaml read through contained safe_load (data dir, regular file, 256 KB); player model_settings accents filtered by is_room_hidden; GM listing unfiltered with doors
- [Phase 38]: Plan 05: the local rotation check reads deckHulls when present else the ghost decks, takes the displayed deck's id and rotation from mapData, and the shared deckplanFaultDetails helper puts door lines before rotation lines for every surface
- [Phase 38]: HologramCanvas gets an overlay prop so the glb loading line stays inside the error boundary — The plan's prop list had no DOM slot; children mount inside the R3F Canvas
- [Phase 38]: Generated hologram memoised on content (model key, rotation, shallow visibility and door status) — The model object is rebuilt on every poll and a Canvas children re-render rebuilds the bloom EffectComposer pass
- [Phase 38]: A throwing scene model build in the player EncounterView falls back to the 2D map — The build runs in render outside the canvas error boundary
- [Phase 38]: 38-07: shape outlines validate numbers finite and within 10000 cells with non-zero ring area, skipping a bad shape with one warning naming the room; roomOutlines takes {id, geometry}; hull shells rise to the next distinct level and the hull merge is wrapped so it never throws
- [Phase 38]: 38-08: doorBarPlacement rotationY is -angle radians and rejects non-finite floorY too; rotation sign proved by 90/270 goldens against topDownProjection with reversed-sign negative control; contract.ts unchanged
- [Phase 38]: 38-09: editor stamps rotation_structure_fault from the whole parsed document through one withFaults composition (door then rotation); strip heading is fixed ROTATION WARNING with no count
- [Phase 38]: Plan 10: SceneInput holds decks, sharedHull and hullDecks; the fault gate reads stamped flags and runs the 2D rotation and door checks over every known deck
- [Phase 38]: Plan 10: a player's door userData.rooms lists revealed room ids only; plate is revealed rooms only (D-16)
- [Phase 38]: Plan 10: D-09's ~290 and ~320 are draw calls (2 per room or door node); real GM node counts are 143 (demeter) and 167 (cronus)
- [Phase 38]: Plan 11: Ship3DView runs the fault gate before the glb branch; a live roomVisibility prop overrides the payload's, and the GM model never rebuilds for visibility or door status while a player model rebuilds only when the revealed room set changes
- [Phase 38]: Plan 12: show3D is true only for the exact boolean dev flag plus a glb url or a deck with a room; both displays call it, the GM 3D HOLO toggle is removed and encounter_hologram is ignored by the client until Phase 47
- [Phase 38]: Plan 12: the GM scene input is null until the shown bundle is current, so one location's ship is never drawn for another; the player path uses playerSceneInput only
- [Phase 38]: 38-13: removed unused JanusType and USERDATA_KEYS from ship3d/scene/contract.ts rather than wiring them; nothing reads them
- [Phase 38]: 38-13: blank 3D display for a deckplan with decks but no usable grid_center (dev switch on) left as an open item for the verifier; plan forbade new behaviour
- [Phase 38]: Plan 14: show3D requires hasCentre and drawable; a glb map needs neither, a fault counts as drawable, and a deck map with no centre or an empty player model stays on the 2D map
- [Phase 38]: [38-15] A non-finite deck rotation travels as the string NaN, Infinity or -Infinity (never null or 0), so every client still refuses the deckplan
- [Phase 38]: 38-16: room accent joins the model key (nodeGeometryKeyPart); fault gate fails closed via failClosed, GM detail lines stay fail-soft
- [Phase 39]: 39-16: ship-deck POIs follow the owner rule (withheld while the map belongs to the campaign ship or its owner is unknown; kept while it belongs to another location, accepted risk T-39-38); ship-deck vents follow encounter_vents_visible alone, like the active deck; AR-39-01, T-39-38, T-39-39 user-approved 2026-12-07
- [Phase 39]: 39-17: room picking is analytic (camera ray to slab plane to grid, smallest overlapping floor area wins); the room write path is gated on roomsAllowed = isGM and a callback at five layers; no server or schema change
- [Phase 40]: GM role for token endpoints is an authenticated user with is_staff, not bare authentication (T-40-45, AR-40-02)
- [Phase 40]: Non-string token_id answers 404 in move-token; missing token 404 precedes 403 and 409 checks
- [Phase 40]: 40-02: a room is hidden only when roomVisibility[room_id] === false; empty room_id or missing key is visible; non-array token status counts as no status
- [Phase 40]: 40-02: PANICKED glyph teal #7ab8b8 is a local constant (COLORS.tealBright is #5a7a7a); amber stays player-disc only
- [Phase 40]: 40-03: a ground point on the exact edge between two cells floors to the higher cell index; a non-finite point is no-ground
- [Phase 40]: 40-03: drag starts at Euclidean distance >= 5 CSS px; a release while pending is a tap with no time limit
- [Phase 40]: 40-04: a player's shaft POIs in a hidden room or with no room id are removed before validateShafts, so a hidden neighbouring stop decides neither shaft validity nor stub direction
- [Phase 40]: 40-04: stub teal #7ab8b8 is a local constant (COLORS.tealBright is #5a7a7a); a dimmed GM stub is dimmed through per-instance and per-vertex colour, the marker shader uses per-point alpha
- [Phase 40]: 40-05: deckCrossfade shares easeInOutCubic from rotationTween; pose key janus.ship3d.pose.<slug> with exact-key JSON {v:1, wire, pose}; shaft stub marker shader has no uOpacity so applyFade cannot fade it (flag for plan 12)
- [Phase 40]: 40-06: a player's token content holds every non-hidden-status token and the fog sets only the fade target (0 hidden room), the GM 0.22 dim travels in the target; a room toggle never rebuilds content
- [Phase 40]: 40-06: token image urls pass only as a single-slash same-origin path (no //, /\, control chars, schemes), eight distinct per deck; glyph points are drawn analytically in the shader, PANICKED ring is 1 px (WebGL line width)
- [Phase 40]: 40-07: overlay sets canEdit for the token card only when both onTokenStatusToggle and onTokenRemove are supplied; TokenCard also needs the callback per control (no half-editable card)
- [Phase 40]: 40-07: TokenCard takes an optional viewport prop (default window) because placeFloating needs it; the component owns the 3 s remove-confirm timer, the card model stays clock-free
- [Phase 40]: 40-08: the token drag lock is a synchronous store; CameraRig sets controls.enabled from the lock's own notification (not React state) so camera-controls is off before it reads the press
- [Phase 40]: 40-08: a drop on a token's own cell is a refusal (no onMove, ghost slides home); the hub compares the surface onMove by identity, so surfaces must pass a stable callback
- [Phase 40]: 40-09: token move handlers capture the previous position from a ref and revert on failure; a successful 3D placement disarms, a failed one keeps the token armed; the player surface is built as {tokens,onMove} only
- [Phase 40]: 40-10: placement is on only for isGM with an armed token and onPlace; the layer disarms right after onPlace (a server refusal does not keep the token armed, flagged for plan 13)
- [Phase 40]: 40-10: initial letters are DOM labels (drei Html) shown at 24 CSS px or more, fading with the disc alpha read from a ref kept by TokenSceneLayer
- [Phase 40]: 40-11: a neighbouring deck's room-less shaft stop counts for a player (the wire sends ghost stops as geometry only); stubs are tappable only for a GM viewer with a jump callback and a known target other than the drawn deck
- [Phase 40]: 40-11: the hub draws shaft stubs only when the input's activeDeckId equals the drawn deck, and keys the input by content so a poll never rebuilds the canvas
- [Phase 40]: 40-12: a deck switch keeps the camera (sharedKey is mode|yaw); the outgoing deck is a snapshot of the viewer's own previous render, dropped on fade end (max two decks); a change of location is a cut; stub markers carry uOpacity so they fade with their deck
- [Phase 40]: 40-13: PARITY rows 37, 38, 42 done; 33-36, 39-41 pending until browser checks recorded; row 34 also pending for the unresolved plan 09 vs 10 disarm-on-refusal conflict
- [Phase 40]: 40-13: TokenDragLayer slide-home test driven by a fake clock (test-only) so the full suite gate is deterministic
- [Phase 41]: 41-01: ship model_settings cached apart from the ship deck and merged per request after the fog (D-08)
- [Phase 41]: 41-01: no room filtering on ship maps; only accents of fog-hidden rooms are removed under the owner rule
- [Phase 41]: 41-02: ContextGuard releases the WebGL context in a layout-effect cleanup (synchronous with the Canvas removal); a refused lease stays refused until the surface re-enables
- [Phase 41]: 41-03: star-map predicates key off each map's own transition state, so the outgoing map stays mounted for its fade and at most two star maps exist at once
- [Phase 41]: 41-03: kept hidden/paused on activeTab !== 'map' for player star maps (120 ms tab-exit window), removed all inactive-mode hides
- [Phase 41]: Plan 04: ShipMapSurface is the single 2D/3D switch (strict dev3d === true); shared pose for S1/S2 is the wire orientation; shipSceneInput forces roomVisibility {} (D-08)
- [Phase 41]: Plan 04: failures (lost context, fallback-2d render error, 3D throw) go through one fail(): one warn, lease released, 2D map until next mount
- [Phase 41]: 41-05: S1 reset token is location_slug plus current_deck_id (U+001F joined), so a poll never snaps the camera; S1 passes no gm field and no roomVisibility (read-only, every room shown)
- [Phase 41]: 41-06: STATUS map resetToken uses the server current_deck_id plus ship location_slug (not local deck-nav state); tap guard is 10 px / 300 ms with a one-shot click suppression cleared by next pointer down, consumption and 500 ms age
- [Phase 41]: Plan 07: Map Preview panel appended to ENCOUNTER_TOOLS; MapPreviewCard fill prop keeps the EncounterPanel 2D card natural-size while the tool rail uses the sized 4:3 box; preview token surface omits armed/place/disarm (D-09b)
- [Phase 41]: Plan 41-08: no production change needed; page budget pinned by surfaceBudget and shipSurfaceDrawBudget tests (measured 15, 24, 48 of 150); parity rows 43 to 47 stay pending until the device UAT passes
- [Phase 42]: 42-01: editor passes dev3d true via EDITOR_SCENE_DEV3D; client computes ship centre (computeGridCentre) pinned to server by shared golden vectors; EDITOR_SURFACE_BEHAVIOUR is passive with no localMode
- [Phase 42]: A2: cell membership point is the cell centre (+0.5) for both YAML builders and the 3D verdict; POI positions stay integer cells
- [Phase 42]: UI-3: door step along a wall is 0.5 cell; end clamp wins over the snap
- [Phase 42]: Door slides along its wall run direction; angle is never edited; wall resolved once at press time
- [Phase 42]: buildDoorPositionEdit patches only x and y scalar ranges and drops edits equal to the old numeric value
- [Phase 42]: D-09: panOnly is its own behaviour flag, not localMode (localMode adds the ORBIT VIEW button); SceneLayers declares editor but destructures it in plan 04
- [Phase 42]: 42-04 A15: editor room-label pick proxies come from the labels that are drawn (greedy overlap rule); a culled label is unpickable
- [Phase 42]: 42-04 UI-9: door/POI under 5 px is a pick (no time limit), 5 px+ a drag; room label within 10 px a pick; bare floor within 10 px and under 300 ms is floor-add inside a room / clear outside; held floor press is dead
- [Phase 42]: A7 confirmed from code and pinned by 0/90/270 degree goldens (null-root negative controls): verdicts take deck-space ground from groundPointAt and never unrotate
- [Phase 42]: D03-route: planPoiMove always calls buildPoiRoomMoveEdit; same-room and no-room result deep-equals [buildPositionEdit(...)] (pinned)
- [Phase 42]: Plans and verdicts refuse a non-finite cell or position (builders do not); a POI with no position key gets no plan (B8)
- [Phase 42]: Ghost hold is a pure machine with injected times; release comes from the parse signal, 1000 ms is only a backstop; parse signal is an imperative stable store
- [Phase 42]: [42-12] Editor overlay is gmOverlayInput(mapData) memoised on mapData plus content key; A16 confirmed (deckToMapData flatten sets room)
- [Phase 42]: 42-07: last-good ref holds the last chosen input; a clean zero-room deck shows the 2D fallback and is not resurrected as stale 3D
- [Phase 42]: 42-07: fileKey (open file path) is scene3d.mapId; EDITOR_CAPTION '3D PREVIEW' (no DEV suffix) rides the memoised editor option into EncounterOverlayUi
- [Phase 42]: 42-08: a POI drop on its own cell, a throwing handler or an absent onPoiDrop is a refusal (ghost slides home); the held ghost is re-projected each frame from the written grid point and released two frames after a newer parse signal
- [Phase 42]: 42-09: A floor press's cell is read where the press began and only a canvas-targeted press is a scene press; the highlight's parse revision is recorded by the layer from the store subscription; element-gone is judged from anchor props, not projection
- [Phase 42]: 42-09: Escape cancels a drag only, otherwise clears the highlight unless the target is editable (input, textarea, select, contenteditable); the highlight also clears on deck change and unmount
- [Phase 42]: 42-10: a door is draggable only when doorWallOf yields a wall and onDoorDrop exists; the wall is read once at press and held; the wall-run marker is dashed only for a refusal verdict (a drag passing over the door's own place stays solid); the ghost slides home to the door, not the press point
- [Phase 42]: 42-13: buildPositionEdit returns TextEdit[] of x/y scalar patches via shared _positionScalarPatches; own-cell drop writes no edit
- [Phase 42]: [42-14] Room-level POI add refuses rooms that cannot take a block line (no deck-level fallback); item dash at the room's poi key column
- [Phase 42]: 42-15: a refused cross-room re-parent returns the position-only edit; the bare poi key line is removed only for a sole item directly under a comment-free key
- [Phase 42]: 42-16: flow-list POI delete takes the item span plus one adjoining same-line comma (after, else before, else sole); otherwise refused to position-only
- [Phase 43]: janus_id scheme: deck:<d>, room:<r>:rect:<i>|polygon|circle, door:<d>, hull:shared|deck:<d>:<i>, hull holes add :hole:<j>, prop:<name>; colon in a part raises IdError
- [Phase 43]: Shape inverse is fit-or-polygon: a reshape keeps its kind when it fits (rect, chamfered rect, circle) else becomes a polygon aligned to the old outline; only impossible outlines are refused
- [Phase 43]: [43-03] Geometry fingerprint canonical form frozen by core/tests/fixtures/ship_fingerprint_vectors.json (geometry-only subset, 3-decimal strings, sorted keys, sha256); changing it is a Phase 44 contract change
- [Phase 43]: [43-03] Public glb extras allowlist per janus_type with exactly one ship root whose node rotation equals the minus-degrees Y quaternion; validators import core.deck_rotation, core.door_contract, core.door_geometry
- [Phase 43]: 43-11: REFUSAL_EXIT stays 3 (spike observed sys.exit(3) under --python-exit-code 1 exits 3); a flag after --python is ignored, so blender_cmd fixes the flag order
- [Phase 43]: 43-02: hull_profile refusals name deck, room, side, y range and deficit; only derived widths are widened, authored z/forced widths/flat panels are reported; engines: is one list with kind and nacelles: is refused
- [Phase 43]: [43-04] A hole-loop count change is refused by the splicer (vertex edits inside loops work); whole-loop insert/delete belongs with plan 14 key insertion
- [Phase 43]: [43-04] Splicer reads values from composed nodes with SafeLoader.construct_object and verifies every result (ids, other values, safe_load data minus owned paths, comments) before returning
- [Phase 43]: [43-04] cronus deckplan uses YAML anchors/aliases (A4d false); splicer refuses it, logged in deferred-items.md for a de-alias decision
- [Phase 43]: [43-05] engines is the single engine list with a required kind (cylinder or pod); nacelles removed from data, schema, server docstring and tests
- [Phase 43]: 43-07: a master that already exists is refused on import; re-import by identity is plan 12
- [Phase 43]: 43-07: builders take a Ctx first; Phase 38 parity test now reads CIRCLE_SEGS from shapes.py and slab constants from ship_builders.py
- [Phase 43]: [43-14] Splicer verification compares key order outside the geometry; a conversion refuses rect or circle entries that carry keys a polygon cannot carry
- [Phase 43]: [43-14] Only chamfer, width and angle may be inserted into a mapping; holes go after the polygon pair; removing every hole deletes the holes key and keeps its comments
- [Phase 43]: [43-06] A room that changes kind is reported in stage.json changed under its new id (room:<id>:polygon); renamed carries the old ids for the master
- [Phase 43]: [43-06] stage.json is written for an unchanged export too, because commit must still replace the master and glb when the YAML is unchanged (A15)
- [Phase 43]: [43-06] commit order is YAML, ship.blend1 backup, ship.blend, model.glb via temp sibling plus os.replace; a refusal leaves any earlier stage dir, so commit runs only after a stage that exited 0
- [Phase 43]: 43-08: a profile hull replaces both the lofted default hull and the deck-only hull modules; plan_hull solves the profile and parses engines before anything is built so a refusal saves nothing
- [Phase 43]: [43-12] Hull conflict is three-way: reported only when the YAML hull polygon was edited and differs from the Blender object; a Blender-only hull edit is kept silently
- [Phase 43]: [43-12] master_ops swap_mesh and convert_room take a Ctx first; plan 09 builds it as Ctx(grid_center, holo_lib.materials())
- [Phase 43]: [43-12] A moved grid centre shifts every root or deck child and unparented object, kept rooms and doors included; a changed root rotation re-registers unparented objects
- [Phase 43]: [43-09] ship.sh export keeps import, check and build as exit-2 messages until plan 43-13
- [Phase 43]: [43-09] A prop whose parent is not exported is reparented to the root in memory only (A32 generalised); the exported master keeps it unparented
- [Phase 43]: [43-09] Export writes the new master and glb to <work>/<slug>.new.* outside the stage directory and removes them after commit
- [Phase 43]: 43-13: ship.sh check skips the export-side dry run, with a message, when the import preview has pending creates, updates or removes (stage refuses a YAML newer than the master)
- [Phase 43]: 43-13: scene_fixture keeps all authored doors by default; place_doors=True ports the real lenient door normalizer and is proven equal to Node
- [Phase 43]: Doors the app drops stay in the YAML, are skipped by the importer and recorded on the master root (janus_dropped_doors); export excuses only those door ids from missing in the scene
- [Phase 43]: cronus YAML aliases written out as literal rects (fingerprint unchanged) because the splicer refuses anchors
- [Phase 43]: 43-15: Node authoring tests gated on node_modules via shared node_gate.py; CI installs deps and sets JANUS_REQUIRE_NODE=1 so a lost install fails loudly; workflow gets timeouts and read-only token
- [Phase 43]: 43-16: a failing host step of ship.sh prints every line with the run directory as <run> and a log pointer; WR-03, WR-04, IN-01..03 deferred in 43-REVIEW-DISPOSITION.md

### Blockers

None.
