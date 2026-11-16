---
phase: 35-stacked-deck-view-with-animated-transitions
verified: 2026-11-16T00:31:48Z
status: human_needed
score: 25/26 must-haves verified (1 flagged for human review, 0 failed)
covered_files: [".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-10-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-10-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-11-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-11-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-12-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-12-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-13-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-13-SUMMARY.md", "codemaps/backend.md", "core/encounter_utils.py", "core/payload_builder.py", "core/tests/test_deckplan_data.py", "core/tests/test_deckplan_passthrough.py", "core/tests/test_payload_builder.py", "core/views/encounter.py", "data/campaign/ship/deckplan.yaml", "data/ships/demeter/deckplan.yaml", "docs/schemas/schema-encounters.md", "src/components/domain/encounter/EncounterMapDisplay.tsx", "src/components/domain/encounter/EncounterMapRenderer.tsx", "src/components/domain/encounter/TokenLayer.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx", "src/components/domain/encounter/__tests__/viewTransition.test.ts", "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts", "src/components/domain/encounter/geometry/deckStack.ts", "src/components/domain/encounter/renderer/GhostDeckLayer.tsx", "src/components/domain/encounter/useDeckStackMotion.ts", "src/components/domain/encounter/useDisplayedDeckContent.ts", "src/components/domain/encounter/useOrientationTransition.ts", "src/components/domain/encounter/viewTransition.ts", "src/components/gm/MapPreview.tsx", "src/components/gm/views/EncounterView.tsx", "src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx", "src/components/gm/views/__tests__/gmDeckStack.test.ts", "src/components/gm/views/gmDeckStack.ts", "src/services/encounterApi.ts", "src/types/encounterMap.ts"]
covered_digest: "v3:sha256:2ac50ed89dd16892dcc47c2f2815fd889ec470d33f16b984c45985891115f32b"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 19/20
  gaps_closed:
    - "G-35-1 step (UAT test 2, major): the stack step is now the exact tallest vertical slice of the union of every deck's projected hull plus one grid cell (computeStackSpacing in geometry/deckStack.ts, fed to useDeckStackMotion by EncounterMapRenderer.tsx). Closed in code and tests; UAT test 2 still reads 'issue' until the human re-run confirms it."
    - "G-35-1 svg box (UAT test 4 clipping risk): the viewBox and CSS box grow vertically only as far as a plus or minus 2 stack needs, capped at 12x the active band (stackMarginMultiplier). Fit scale, centre, RESET VIEW and wheel-zoom origin are unchanged. Closed in code and tests; clipping confirmation is the UAT test 4 re-run."
    - "G-35-1 data leg: location_data.map.deck_hulls on the player payload (every deck, hull outline only, no rooms) and deckHulls on both the player and GM mounts. Closed in backend and frontend tests."
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "UAT test 1: iso deck switch slide on the GM map and the player terminal"
    expected: "One 0.7 s slide. The old active deck moves to its ghost slot and fades to about 0.5; the new deck settles into the active slot at full opacity; the camera does not pan. The step is now much larger (about 1494 SVG units on Demeter, 419 on the campaign ship, at offset 0), so travel distance is the first thing to judge."
    why_human: "Direction, timing and feel of the GSAP slide cannot be judged in jsdom."
  - test: "UAT test 2 re-run: non-overlapping spacing on Demeter and the campaign ship (G-35-1)"
    expected: "No ghost slab overlaps the slab one slot away at any of the four iso offsets. +/-1 stays readable at 0.5 and +/-2 at 0.25 with the wider spacing. On a pass, record test 2 as passed in 35-UAT.md and close G-35-1."
    why_human: "Visual overlap and readability on real ship art cannot be settled by grep or by the closed-form tests."
  - test: "UAT test 3: phone frame rate during the 700 ms slide with the taller svg box"
    expected: "Smooth on a phone, including iOS Safari. The taller box applies only to locations with three or more decks; Demeter, the campaign ship and the patrol gunboat keep the 4x box."
    why_human: "Device performance cannot be measured here."
  - test: "UAT test 4 re-run: a plus or minus 2 stack is not clipped by the svg element"
    expected: "Ghost decks are not cut off inside the map container at real ship sizes; any clipping happens only at the container edge. Only the synthetic three-deck fixture exercises growth, so a real three-deck location is the real check."
    why_human: "Depends on rendered geometry and the container size."
  - test: "UAT test 5: top-down deck switch fade (D-12)"
    expected: "Fade out about 0.2 s, swap at opacity 0, fade in about 0.2 s, no flash of the old deck."
    why_human: "Visual feel."
  - test: "UAT test 6: prefers-reduced-motion honoured in the OS setting, both projections"
    expected: "Deck switch is an instant cut in iso and top-down."
    why_human: "The tests mock matchMedia; the real browser setting must be confirmed."
  - test: "UAT test 7: hidden-room ghost read on a +/-1 deck (D-07)"
    expected: "The GM sees hidden ghost rooms dimmed; the effective opacity of about 0.125 is readable."
    why_human: "Readability is a judgement."
  - test: "UAT test 8: live campaign data rename and level swap on icarium (D-19 / D-20, outside the repo)"
    expected: "On /opt/stacks/janus/data: ships/demeter/deckplan.yaml deck_b ids renamed with the _b suffix (vac_suits_b, reactor_b, corridor_2_b, corridor_3_b, corridor_4_b, with door references); campaign/ship/deckplan.yaml lower_deck level 1 and main_deck level 2. Until done, the D-22 collision drop is the only protection on the live data."
    why_human: "The live data directory is not in this repo."
  - test: "Judgment-tier prohibition (35-01 D-17), row 19: the 35-06 additive rotation, unit_size and hull fields on api_encounter_all_decks"
    expected: "Decide whether these additive fields are acceptable under the prohibition 'MUST NOT change how ... the public encounter-map endpoints are built or filtered in this phase (D-17)'. Non-authoritative judge verdict: no hidden geometry is added and the room filter is unchanged, so the intent holds, but the literal wording is contradicted."
    why_human: "Judgment-tier prohibition, flagged for human review; cannot be settled by grep."
  - test: "WR-01 (carried, security): unauthenticated api_encounter_map_data and api_encounter_all_decks"
    expected: "Decide whether to accept the D-17 deferral or add @login_required now. Both views still lack the decorator (core/views/encounter.py L397 and L467, re-confirmed this run) and serve hidden-room geometry to anyone. No backlog phase exists to receive the deferral."
    why_human: "Security scope decision the user deferred under D-17."
---

# Phase 35: Stacked Deck View with Animated Transitions - Verification Report (re-verification 2)

**Phase Goal:** In iso view, show the location's other decks stacked above and below the selected deck as semi-transparent layers, and animate deck switches.
**Verified:** 2026-11-16T00:31:48Z
**Status:** human_needed
**Re-verification:** Yes, after gap-closure plans 35-13 (data leg), 35-11 (step) and 35-12 (svg box) closed UAT gap G-35-1. Previous report: human_needed, 19/20 (2026-10-30T14:00:26Z).

## Goal Achievement

The phase goal holds in the codebase. The stack, the ghost layers, the deck-switch slide and the top-down fade are all present and wired on both the GM and player mounts, and the full suites are green. G-35-1 (UAT test 2: ghost slabs overlapped the active deck) is closed in code. Its remaining step is the human UAT re-run. No truth is FAILED. The report is `human_needed` because the human-check list is non-empty: visual confirmation of the new spacing and the svg box, the carried device, prohibition and security items, and the review warnings below.

### Verification commands run in this pass (once each)

| Check | Command | Result |
| ----- | ------- | ------ |
| Full frontend suite | `pnpm exec vitest run` | 27 files, 642 tests passed (exit 0) |
| Typecheck | `pnpm run typecheck` | exit 0 |
| Production build | `pnpm run build` | exit 0 |
| Django core | `.venv/bin/python manage.py test core` | 232 tests, exit 0 (3 skipped, pre-existing) |
| Probe scripts | `find scripts -path '*/tests/probe-*.sh'` | none exist; no PLAN or SUMMARY declares one. Not applicable. |
| Debt-marker gate | grep TBD, FIXME, XXX, TODO, HACK, PLACEHOLDER over every code file changed since 3889208 | no marker found |
| Fingerprint | `gsd-tools query verification.fingerprint` over the 34 phase implementation files | 60 covered files, digest copied above |

### Observable Truths

Rows 1-20 are carried forward from the 2026-10-30 report. The full suite is green, and the gap-closure commits touch none of their production paths except where noted in row 10. Rows G1-G6 are the must-haves that 35-11, 35-12 and 35-13 added.

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | SC1: iso shows decks above and below the active deck stacked and semi-transparent (D-01..D-04) | VERIFIED | Server `select_adjacent_decks` and `build_adjacent_decks` (core/encounter_utils.py); client `stackLayers`, `ghostOpacity` 1/0.5/0.25 (geometry/deckStack.ts). Step now comes from G1. |
| 2 | SC2: deck switch animates the stack, old slides to ghost opacity, new fades to opaque (D-09..D-11) | VERIFIED | `useDeckStackMotion.ts` single 0.7 s `deck-stack-slide` timeline, now driven by `stackSpacing.stepY`. stackMotion tests pass. Feel is a human item (UAT test 1). |
| 3 | SC3: only the active deck takes pointer input; ghosts inert (D-15) | VERIFIED | `GhostDeckLayer.tsx` root `pointerEvents="none"`, `aria-hidden`; ghostDecks suite. GhostDeckLayer untouched by gap closure. |
| 4 | Top-down shows the active deck alone; deck switch is a quick fade (D-12, D-21) | VERIFIED | `ghostLayers` empty unless iso; `planDeckSwitch` returns fade for top-down. Test W7 confirms top-down ignores the stack. |
| 5 | D-01 window: two below, two above, level order, gaps still give neighbours, unknown active gives none | VERIFIED | `select_adjacent_decks` (encounter_utils.py); AdjacentDecksPayloadTests pass. |
| 6 | D-06 / D-18: player ghosts never carry a room whose visibility is explicitly False | VERIFIED | `is_room_hidden` and `ghost_room` drop in `build_adjacent_decks`; client `roomVisibility[id] !== false`. Write-side weakness recorded as REV-carried WR-02 (fog predicate). |
| 7 | D-08: ghost payload is an allowlist by explicit key copying | VERIFIED (key level) | `ghost_room`, `ghost_hull` copy by key; nested allowlist tests pass. Element validation is carried WR-03. |
| 8 | D-22: colliding room ids dropped from every ghost on player, GM and exiting-ghost paths | VERIFIED | `colliding_room_ids`, `wire_colliding_room_ids`, `buildGmDeckStack` collidingRoomIds, `dropCollidingRooms` on `exitingLayers`. |
| 9 | D-03 / D-04: ghost draws only the merged hull, room floors and walls | VERIFIED | `GhostDeckLayer.tsx` `mergeHulls` plus floors and walls only; ghostDecks suite. |
| 10 | D-05: fit-to-view and RESET VIEW frame the active deck only | VERIFIED (amended) | AMENDED by G-35-1 (UAT test 4). The original wording "ghosts never change viewBox" no longer holds in full: on locations with three or more decks the viewBox and box grow vertically when a plus or minus 2 stack needs more than 4x. Fit scale, centre, RESET VIEW (W1, W5) and the pan origin (W4) are unchanged, and Demeter, the campaign ship and the gunboat keep the 4x box (W8). This is an intentional, documented amendment (UI-SPEC G-35-1 bullet), not a regression. |
| 11 | D-09 / D-10 / D-13: iso slide is one 0.7 s timeline from live values; leaving layers unmount at completion; reduced motion, rotation, projection and location changes settle | VERIFIED | `useDeckStackMotion.ts`. stackMotion Tests 1-4, 7-12 pass with the new step values. R6 (stackSpacing test file) confirms a running slide is finalized at the new step at the snap. |
| 12 | D-13 Phase 34 rules: projection and location changes cut; deck switch keeps projection and rotation | VERIFIED | `classifyChange`, `planTransition`, `orientationOf` unchanged; `planDeckSwitch` cut for projection or location change. |
| 13 | D-11: GM map and player terminal compute identical plans and run the same hook and renderer | VERIFIED | `planDeckSwitch` takes no viewer argument; `useDeckStackMotion` called from the shared `EncounterMapRenderer`. |
| 14 | D-16: same behaviour on every device; no device branch; `GhostDeckLayer` is memo; no per-frame React state | VERIFIED (code) | `stackSpacing` is a `useMemo` over displayed values, recomputed only when decks, hulls, projection or offset change. No device branch. Phone frame rate is human item 3. |
| 15 | D-14 / D-19 / D-20: no schema field added; repo room ids unique; campaign ship levels swapped | VERIFIED (repo) | `core/tests/test_deckplan_data.py` passes; `docs/schemas/schema-encounters.md` unchanged since 3889208 (`git diff` empty). Live icarium data is human item 8. |
| 16 | D-17 scope: `current_deck`, `ship_deck_all_decks` and the active-view stream are not changed or re-filtered | VERIFIED | `git diff 3889208 HEAD -- core/views/encounter.py core/views/active_view.py` is empty, so no gap-closure commit touched the public endpoints. Pre-existing exposure is carried WR-01 (human item 10). |
| 17 | D-21: BRIDGE ship maps and the StatusSection thumbnail stay single-deck in iso | VERIFIED | `deckStack=` appears only at EncounterView.tsx and the MapPreview grid branch (unchanged). |
| 18 | UI error row: a ghost deck with rooms missing is skipped without throwing (WR-04 fixed) | VERIFIED | `dropCollidingRooms` guard and `sanitiseRooms` in GhostDeckLayer; stackMotion Test 4c passes. |
| 19 | D-17 prohibition (35-01): public encounter-map endpoints not built or filtered differently in this phase | FLAGGED (human review) | Unchanged from 2026-10-30. 35-06 added rotation, unit_size and hull to `api_encounter_all_decks` (core/views/encounter.py L505-507). No hidden geometry added; room filter unchanged; literal wording contradicted. Human item 9. |
| 20 | Race row: a deck change during a token or POI drag cancels the drag | VERIFIED | `EncounterMapRenderer.dragCancel.test.tsx` five named tests pass; TokenLayer unmount releases the touch lock (carried). |
| G1 | G-35-1 step: in iso no part of a stacked deck overlaps the deck one slot away. The step is the tallest vertical slice of the union of every deck's projected hull plus one cell, under the displayed projection and offset | VERIFIED | `verticalClearance` (deckStack.ts L104) measures exactly at every vertex column. `computeStackSpacing` (L249) takes the hull union from `deckHulls` (or the decks held), projects each merged hull with its own unit_size and rotation, adds the largest unit as one-cell margin. The renderer memo (EncounterMapRenderer.tsx L438-463) feeds `useDeckStackMotion` (`stepY`, L469). The fixed 3-cell step survives only as last resort (L263-265, L288). Behaviour tests: unit cases for convex, L, U, C, multi-part, vertical-edge and spike shapes; renderer S1, S1b, S1c (six decks, identical for every active deck), S2, S3, S3b, R1-R8 (room fallback, fog, collision, rotation snap, slide finalized at the snap, four offsets). Verifier geometry check (see below): drawn geometry including rooms adds no vertical span beyond the hull outline on Demeter, the campaign ship and the gunboat at all four iso offsets, so the one-cell margin is never consumed by rooms. Visual confirmation is human item 2. |
| G2 | G-35-1 step identical whichever deck is active, GM and player mounts, any deck count | VERIFIED | Hull stage reads the full-location list (`deckHulls`): GM via `buildGmDeckStack` (gmDeckStack.ts, every unique deck of the listing), player via `deckStackFromPayload` (EncounterMapDisplay.tsx L120-121) from `location_data.map.deck_hulls`. S1c shows six decks give the same step for all six active decks. Room-outline safety net is documented as window-dependent for hull-less locations only (see REV-IN-01 and the Boundary note). |
| G3 | G-35-1 svg box covers the plus or minus 2 stack; unchanged where 4x suffices; fit and RESET on the active deck; pan origin in sync | VERIFIED | `stackMarginMultiplier` (deckStack.ts L327) and `marginY` (EncounterMapRenderer.tsx L552-562): growth only when ghosts are drawn in iso, bounds from the union hull, deck count from `deckHulls`, capped at 12x. `panOrigin` written in a layout effect (L565-568) and passed to `usePanZoom`; the hook is not edited. Tests W1-W8 and ghostDecks (ii) pass, including W8 on the real Demeter, campaign-ship and gunboat geometry at all four offsets. Clipping confirmation is human item 4. |
| G4 | G-35-1 data leg: `deck_hulls` carries every deck's id, level, unit_size, rotation and allowlisted hull, never rooms, and is present exactly when `adjacent_decks` is | VERIFIED | `build_deck_hulls` (core/encounter_utils.py L247-280) is emitted only inside `if adjacent:` (core/payload_builder.py L183-189). DeckHullsPayloadTests cover coverage of every deck including the active deck and out-of-window decks, no hidden-room id, name, door, POI or geometry, planted unknown keys stripped, existing fields unchanged, and T-35-22 malformed-input safety. Django core 232 tests pass. Value-level validation is REV-WR-02 (warning). |
| G5 | G-35-1 GM listing supplies hull data for every deck and both mounts pass the same kind of list; no rendering change in the data leg | VERIFIED | `buildGmDeckStack` sets `deckHulls: decks.map(toDeckHullEntry)` (gmDeckStack.ts). `toDeckHullEntry` (deckStack.ts L352) copies exactly the five keys and is shared by both paths. `deckStackFromPayload` copies `deck_hulls` with entries filtered (L390-395). The object passes unchanged through EncounterView, MapPreview and EncounterMapDisplay into the renderer. |
| G6 | G-35-1 documents: UI-SPEC and VALIDATION state the new rule, the D-17 amendment for `deck_hulls` and the known limits; CLAUDE.md Schema Sync respected | VERIFIED | 35-UI-SPEC.md L40 (UAT amendment and known limits), L63 (ghost step), L157 (vertical placement), L173 (`deck_hulls` payload field), L279 (discretion 3), L283 (paint order). 35-VALIDATION.md G-35-1 rows L58-61 and manual UAT row L86. `codemaps/backend.md` updated with `build_deck_hulls`. `docs/schemas` unchanged since 3889208, which is consistent with the Schema Sync table having no payload-builder row. |

**Score:** 25/26 truths verified (row 19 flagged for human review; 0 failed; 0 behavior-unverified).

Behavior-dependent truths (state transition, cancellation, ordering) each have a named passing test: slide finalized at the snap (R6, row 11), wheel-zoom origin in sync (W4, G3), drag cancel on deck switch (row 20), rapid switching (carried deckSwitch and stackMotion tests). None is accepted on presence alone.

### Verifier geometry check (independent of the test suite)

The step's correctness rests on one claim: the drawn geometry of every ghost (hull plus room outlines) must not extend in screen-vertical span beyond the hull outline that sets the step. The verifier re-derived this outside the test suite, using the real YAML and the same iso projection (tilt 30, rotation 45 plus offset plus authored rotation, unit from each deck), with scripts at `/tmp/claude-1000/-home-gjohnson-src-janus-console/b61fe0d7-1bc7-4df6-819f-b3ce14a1d79e/scratchpad/clearance.py` and `/tmp/claude-1000/-home-gjohnson-src-janus-console/b61fe0d7-1bc7-4df6-819f-b3ce14a1d79e/scratchpad/clearance_90.py` (and its 180 and 270 siblings).

| Ship | Offset | Hull-only clearance | Full clearance (hull plus rooms) | Excess | One-cell margin | Result |
| ---- | ------ | ------------------- | -------------------------------- | ------ | --------------- | ------ |
| Demeter | 0, 180 | 1463.7 | 1463.7 | 0.0 | 30 | covered |
| Demeter | 90, 270 | 1463.7 | 1463.7 | 0.0 | 30 | covered |
| Campaign ship | all four | 388.9 | 388.9 | 0.0 | 30 | covered |
| Patrol gunboat | 0, 180 | 485.3 | 485.3 | 0.0 | 30 | covered |
| Patrol gunboat | 90, 270 | 403.1 | 403.1 | 0.0 | 30 | covered |

Rooms do stick out of their hull outlines in a few places (a containment check found room corners outside the merged hull on Demeter deck_a, the campaign ship and the gunboat), but never beyond the vertical extent of the hull at any column, so the hull-only step covers the drawn ghost. This was checked numerically, not in a browser, so the visual confirmation stays with human item 2.

### Requirement IDs (PLAN frontmatter cross-reference)

REQUIREMENTS.md has no Phase 35 rows, and ROADMAP.md lists "Requirements: TBD" for the phase. The requirement set is therefore the CONTEXT decision IDs D-01..D-22 (35-CONTEXT.md), plus the UAT gap G-35-1 (35-UAT.md). Every ID declared in any PLAN's `requirements:` frontmatter is accounted for below. None is ORPHANED (no ID in REQUIREMENTS.md maps to this phase without a plan).

| Decision | Source Plan(s) | Status | Evidence |
| -------- | -------------- | ------ | -------- |
| D-01 | 01, 04 | SATISFIED | Rows 1, 5 |
| D-02 | 04, 08, 11 | SATISFIED | Row 1; ghost opacity unchanged by 35-11 |
| D-03 | 01 | SATISFIED | Row 9 |
| D-04 | 01, 11 | SATISFIED | Row 9; hull union on every deck (G1) |
| D-05 | 03, 12 | SATISFIED (amended) | Rows 10, G3: fit, centre and RESET on the active deck; viewBox grows only for stacks beyond 4x |
| D-06 | 01, 03, 11, 13 | SATISFIED | Rows 6, G4; hidden rooms never move the player step (G1) |
| D-07 | 03, 06 | SATISFIED | GM dimming; human item 7 |
| D-08 | 01, 06, 11, 13 | SATISFIED | Rows 7, G4; `deck_hulls` carries no room data |
| D-09 | 04, 05, 07, 08, 09, 11, 12 | SATISFIED | Rows 2, 11; step changes only at the snap (R5, R6); box does not change on deck switch (W6) |
| D-10 | 04, 05, 09 | SATISFIED | 0.7 s `power2.inOut` asserted |
| D-11 | 04, 05, 06, 07, 09 | SATISFIED | Row 13 |
| D-12 | 05, 07 | SATISFIED | Row 4; human item 5 |
| D-13 | 03, 04, 05, 07, 08, 09, 10, 11 | SATISFIED | Rows 11, 12, 20; R5 and R6 for the step |
| D-14 | 02, 11, 12 | SATISFIED | Row 15; no schema change. `deck_hulls` is a payload field, not a schema field |
| D-15 | 01, 03, 08 | SATISFIED | Row 3 |
| D-16 | 03, 08, 09, 12 | SATISFIED (code); phone performance is human | Row 14; human item 3 |
| D-17 | 01, 06, 09, 13 | SATISFIED (scope held); prohibition wording flagged; amended for `deck_hulls` only | Rows 16, 19; human items 9 and 10. The 35-13 amendment is the user's 2026-11-15 decision and is recorded in 35-UAT.md |
| D-18 | 01, 03 | SATISFIED | Row 6 |
| D-19 | 02 | SATISFIED in repo; live data is a human follow-up | Row 15; human item 8 |
| D-20 | 02 | SATISFIED in repo; live data is a human follow-up | Row 15; human item 8 |
| D-21 | 01, 06, 09 | SATISFIED | Row 17 |
| D-22 | 01, 06, 09, 10, 11 | SATISFIED on player, GM and exiting-ghost paths | Rows 8, 18; R3 collision rule applies to the room safety net |
| G-35-1 | 11, 12, 13 | SATISFIED in code; UAT re-run pending | G1, G2, G3, G4, G5, G6; human items 1-4 |
| G-35-18 | 10 | WARNING (traceability) | Defined only in 35-10-PLAN.md and 35-10-SUMMARY.md; not in REQUIREMENTS.md, ROADMAP.md or 35-CONTEXT.md. Carried from 2026-10-30 |
| G-35-20 | 10 | WARNING (traceability) | As G-35-18. Carried from 2026-10-30 |

### Artifacts (three levels, Level 4 where data renders)

| Artifact | Expected | Exists | Substantive | Wired | Data flows | Status |
| -------- | -------- | ------ | ----------- | ----- | ---------- | ------ |
| src/components/domain/encounter/geometry/deckStack.ts | `verticalClearance`, `computeStackSpacing`, `stackMarginMultiplier`, `deckStackFromPayload` deck_hulls copy, `toDeckHullEntry` | yes | yes | yes (imported by renderer, motion hook, GM and player paths) | yes (hull from payload or listing) | VERIFIED |
| src/components/domain/encounter/EncounterMapRenderer.tsx | stackSpacing memo, marginY, panOrigin layout effect | yes | yes | yes | yes (stepY into useDeckStackMotion; marginY into the viewBox and box) | VERIFIED |
| core/encounter_utils.py | `build_deck_hulls`, `DECK_HULL_ENTRY_KEYS` | yes | yes | yes (called from payload_builder) | yes | VERIFIED (see REV-WR-02 for value validation) |
| core/payload_builder.py | `map_dict['deck_hulls']` inside `if adjacent:` | yes | yes | yes | yes (player payload on the active-view path) | VERIFIED |
| src/components/gm/views/gmDeckStack.ts | `buildGmDeckStack` supplies `deckHulls` | yes | yes | yes (EncounterView to MapPreview to renderer) | yes (all-decks listing with hulls) | VERIFIED |
| src/types/encounterMap.ts | `DeckHullEntry`, `deck_hulls`, `deckHulls` | yes | yes | yes | n/a | VERIFIED |
| core/views/encounter.py | unchanged by gap closure | yes | unchanged since 3889208 | n/a | n/a | VERIFIED (no-change check) |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| deckStack.ts `computeStackSpacing` | EncounterMapRenderer.tsx | `stackSpacing.stepY` into `useDeckStackMotion` `stepY` (L469) | WIRED | Step recomputed from displayed projection and offset only |
| deckStack.ts `stackMarginMultiplier` | EncounterMapRenderer.tsx | `marginY` (L552) into viewBox height, svg height and top | WIRED | Growth only in iso with ghosts; width unchanged |
| EncounterMapRenderer.tsx `panOrigin` | usePanZoom | one stable object overwritten in a layout effect (L565) | WIRED | Hook not edited; W4 confirms wheel-zoom anchor |
| EncounterMapDisplay.tsx | deckStack.ts `deckStackFromPayload` | `deck_hulls` copied into `deckHulls` (L121, deckStack.ts L390) | WIRED | No mount change needed |
| gmDeckStack.ts `buildGmDeckStack` | EncounterView.tsx to MapPreview.tsx to renderer | `deckStack` object passed unchanged | WIRED | `deckHulls` survives the hand-off |
| payload_builder.py | encounter_utils.py `build_deck_hulls` | called inside `if adjacent:` (L187) | WIRED | Present exactly when `adjacent_decks` is |
| TokenLayer.tsx unmount | tokenTouchActive | effect cleanup | WIRED | Carried from 35-10 |

### Requirements Coverage

See the Requirement IDs table above. D-01..D-22 and G-35-1 are all accounted for in PLAN frontmatter. No REQUIREMENTS.md row exists to cross-check, so the decision IDs are the requirement set.

### Anti-Patterns Found

Debt-marker gate: no TBD, FIXME, XXX, TODO, HACK or PLACEHOLDER in any code file changed since 3889208. No unreferenced debt marker, so no blocker from that gate. Stub classification: no placeholder data flows to rendering. The new spacing and margin values come from the real hull data.

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| src/components/gm/views/EncounterView.tsx | 417-421, 528 | `bundleIsCurrent` requires `bundleDeckId === currentDeckId` when both are set. A failed deck refetch, or a stale deck id the server falls back from, leaves it false permanently, which disables the deck selector and Show all / Hide all (REV-WR-01) | WARNING | GM map can stay frozen on the previous deck until the location is changed. Not a must-have violation; it is a robustness defect in a path this phase added. Recommend fixing before ship. |
| core/encounter_utils.py | 269-270 (`build_deck_hulls`), and 232-234 (`build_adjacent_decks`, same pattern from 35-01) | `level`, `unit_size` and `rotation` are copied raw from the authored deckplan, so a mapping or a non-number reaches the player channel (REV-WR-02). A YAML date would fail JSON serialisation outside the guarded loop | WARNING | Values are GM-authored, so exposure needs an unusual authored value. The allowlist is key-level only. The same raw copy already exists in `build_adjacent_decks`, so the fix should cover both. |
| core/views/encounter.py | 397, 467 | Two public views without `@login_required` (carried WR-01) | WARNING | Pre-existing; D-17 deferral. Re-confirmed this run. Human item 10. |
| src/components/domain/encounter/EncounterMapRenderer.tsx | ~365-366 | Iso layer key uses the requested deck while content lags during a combined rotation and deck change (carried WR-05) | WARNING | Visible one-off glitch; combined case untested. |
| core/encounter_utils.py | ~76-93 | Fog predicate fails open for non-bool stored visibility values (carried WR-02) | WARNING | Latent. |
| core/encounter_utils.py | ~173-195 | polygon and holes forwarded without element validation (carried WR-03) | WARNING | Latent; current data numeric. |
| src/components/domain/encounter/geometry/deckStack.ts | 249-289 | Room-outline stage (safety net only, no hull anywhere) reads `layerDecks` and the fog predicate, so its step changes on a deck switch and on a reveal. The hull stage does not (REV-IN-01) | INFO | Documented in the UI-SPEC known limits; no shipped location is hull-less. |
| src/components/domain/encounter/geometry/deckStack.ts | 255-260 (hull merge loop) | Manifest hull normalised once per deck per recompute, so one bad manifest polygon logs once per deck (REV-IN-02) | INFO | Console noise only. |
| src/components/domain/encounter/useDeckStackMotion.ts | ~101-115 | Render-phase ref reads; `'active'` key collides with an authored id `active` (carried IN-03) | INFO | Safe today. |
| src/components/gm/views/EncounterView.tsx | ~137-143 | GM ghost data is a one-shot snapshot of allDecks (carried IN-04) | INFO | Deckplan edits not reflected until location reselect. |
| .planning/ROADMAP.md | Phase 35 block | Phase 35 still reads "Status: Not started" and the plan list is ticked; progress table still reads "In Progress" | INFO | Documentation hygiene only. |

Plan deviation recorded in 35-11-SUMMARY (INFO): the test rounding helper `near()` uses 1e-3 rather than the 1e-6 the plan asked for, because `gsap.getProperty` rounds y to four decimals. The step values are not loosened: the closed-form expectations are unchanged, and the difference is inside gsap's own rounding.

Boundary note (not a defect, carried into UI-SPEC known limits): the step is a function of the full-location hull list whenever `deck_hulls` is present. An older server that omits `deck_hulls` falls back to the decks held (window-dependent), which is the documented fallback.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| G-35-1 step, svg box, pan origin, real ships | `pnpm exec vitest run` (full run, once) | includes W1-W8, S0-S3b, R1-R8, ghostDecks (ii), real-ship W8 for patrol gunboat; 642 of 642 passed | PASS |
| Backend deck_hulls and existing payload | `.venv/bin/python manage.py test core` (once) | 232 tests, exit 0 | PASS |
| Typecheck | `pnpm run typecheck` | exit 0 | PASS |
| Production build | `pnpm run build` | exit 0 | PASS |
| Independent overlap check on real geometry | verifier scripts (see Verifier geometry check) | drawn geometry adds no span beyond the hull on all three ships at four offsets | PASS |

### Probe Execution

No probe scripts (`scripts/*/tests/probe-*.sh`) exist or are declared. Not applicable.

### Human Verification Required

Ten items. Items 1-4 are the G-35-1 re-run that flips UAT test 2 and test 4 from `issue` and `pending`. Full detail is in the frontmatter `human_verification` list.

1. UAT test 1: iso deck switch slide, GM map and player terminal. The step is about 1494 SVG units on Demeter and 419 on the campaign ship at offset 0, so judge travel distance.
2. UAT test 2 re-run: no slab overlaps the one a slot away on Demeter and the campaign ship, and +/-1 and +/-2 stay readable with the wider spacing. Close G-35-1 on pass.
3. UAT test 3: phone frame rate with the taller svg box (three-plus-deck locations only).
4. UAT test 4 re-run: no clipping of a +/-2 stack by the svg element at real sizes.
5. UAT test 5: top-down fade (0.2 s out, swap, 0.2 s in).
6. UAT test 6: prefers-reduced-motion in the real OS setting, both projections.
7. UAT test 7: hidden-room ghost read on a +/-1 deck.
8. UAT test 8: live icarium data rename and level swap (outside the repo).
9. Row 19 judgment-tier prohibition on the 35-06 additive endpoint fields.
10. WR-01 security scope decision (two unauthenticated public endpoints, deferred under D-17).

### Warnings to triage (not blocking)

- REV-WR-01 (new, GM map freeze): `bundleIsCurrent` (EncounterView.tsx L417-421) disables the deck selector and the Show all and Hide all buttons when a deck refetch fails or the server falls back from a stale id, and nothing clears it except a location change. Recommended fix: track a `deckLoading` flag in `useLocationMapBundle`, and treat the deck as current once the refetch settles or fails.
- REV-WR-02 (new, payload value validation): `build_deck_hulls` (and the same pattern in `build_adjacent_decks`) forwards `level`, `unit_size` and `rotation` unchecked. Recommended fix: coerce to finite non-bool numbers with defaults, and add a test that plants a mapping `level` and expects 1.
- WR-05 (carried): iso layer key lags during a combined rotation and deck change.
- WR-01 (carried, security): human item 10.
- WR-02 and WR-03 (carried, fog predicate and allowlist element validation): latent with current data.
- G-35-18 and G-35-20 (carried, traceability): define them in REQUIREMENTS.md or the gap-tracking source, or remove them from 35-10.

### Out of scope for this phase (not evaluated)

The working tree also holds `data/ships/somnus/deckplan.yaml` (modified, uncommitted), `data/test_stub.md` (untracked), `.planning/milestone.lock` (untracked) and `.planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/` (untracked, no plans). None is part of phase 35's implementation, and none was assessed.

### Deferred Items

None. Step 9b found no gap addressed by a later phase. Shafts between decks are explicitly Phase 36 (UI-SPEC decision 4), which is a scope boundary, not a deferred G-35-1 gap.

### Gaps Summary

No blocking gaps. No must-have is FAILED. Row 19 is flagged for human judgment as before.

G-35-1 is closed in code and tests: the step (G1, G2), the svg box (G3) and the data leg (G4, G5) all verify, and the documents are updated (G6). The gap is not closed in UAT until the human re-run of tests 2 and 4 passes. The step's correctness on real geometry is confirmed numerically here, and its visual result is the human item.

Phase goal: achieved in code. Human confirmation pending.

---

_Verified: 2026-11-16T00:31:48Z_
_Verifier: Claude (gsd-verifier)_
