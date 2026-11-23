---
gsd_state_version: "1.0"
milestone: v3.0
milestone_name: Better Deckplans
current_phase: 36
current_phase_name: Ladder and Elevator Shafts in Stacked Deck View
current_plan: Not started
status: executing
stopped_at: Phase 35 complete, ready to plan Phase 36
last_updated: "2026-11-23T17:29:45.673Z"
last_activity: 2026-11-16
last_activity_desc: Phase 35 complete, transitioned to Phase 36
state_head: a08c32d90d2ffdf8bfb2cc8dea51748cc2141996
progress:
  total_phases: 8
  completed_phases: 7
  total_plans: 46
  completed_plans: 36
  percent: 78
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-11-16)

**Core value:** Give the GM a single tool that enhances the tabletop experience with atmospheric digital interfaces without interrupting gameplay flow.
**Current focus:** Phase 36 — Ladder and Elevator Shafts in Stacked Deck View

## Current Position

Phase: 36 (Ladder and Elevator Shafts in Stacked Deck View) — READY TO EXECUTE
Current Plan: Not started
Total Plans in Phase: 10
Status: Ready to execute
Last activity: 2026-11-16 — Phase 35 complete, transitioned to Phase 36

## v1.0 Milestone Archive

- `.planning/milestones/v1.0-ROADMAP.md` — full phase details (19 phases, 49 plans)
- `.planning/milestones/v1.0-REQUIREMENTS.md` — 51/51 requirements satisfied
- `.planning/milestones/v1.0-MILESTONE-AUDIT.md` — audit (gaps closed by Phase 20)
- `.planning/MILESTONES.md` — milestone index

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

## Deferred Items

### Phase 35 carry-over (2026-11-16)

- ⚠️ [Phase 35] Live data on icarium: D-20 level swap for campaign/ship/deckplan.yaml not applied/checked (root-only file) — ROADMAP backlog 999.1
- ⚠️ [Phase 35] `api_encounter_map_data` / `api_encounter_all_decks` remain unauthenticated (accepted risk AR-35-01, pre-existing)
- [Phase 35] IN-01: room-outline fallback stack step depends on active deck/fog; docstring claims otherwise (no current location affected)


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

**Resume file:** .planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-UI-SPEC.md

Last session: 2026-11-21T22:44:01.416Z
Stopped at: Phase 35 complete, ready to plan Phase 36
Next step: /gsd-discuss-phase 36 (no CONTEXT.md yet)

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

## Operator Next Steps

- Milestone v3.0 (Better Deckplans) is not yet complete — Phase 34 done; Phase 35 (Stacked Deck View with Animated Transitions) remains. Run /gsd-discuss-phase 35 next.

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

### Blockers

None.
