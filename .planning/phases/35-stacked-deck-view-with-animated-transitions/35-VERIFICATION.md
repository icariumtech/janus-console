---
phase: 35-stacked-deck-view-with-animated-transitions
verified: 2026-10-30T14:00:26Z
status: human_needed
score: 19/20 must-haves verified (1 flagged for human review, 0 failed)
covered_files: [".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-10-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-10-SUMMARY.md", "core/encounter_utils.py", "core/payload_builder.py", "core/tests/test_deckplan_data.py", "core/tests/test_deckplan_passthrough.py", "core/tests/test_payload_builder.py", "core/views/encounter.py", "data/campaign/ship/deckplan.yaml", "data/ships/demeter/deckplan.yaml", "docs/schemas/schema-encounters.md", "src/components/domain/encounter/EncounterMapDisplay.tsx", "src/components/domain/encounter/EncounterMapRenderer.tsx", "src/components/domain/encounter/TokenLayer.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx", "src/components/domain/encounter/__tests__/viewTransition.test.ts", "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts", "src/components/domain/encounter/geometry/deckStack.ts", "src/components/domain/encounter/renderer/GhostDeckLayer.tsx", "src/components/domain/encounter/useDeckStackMotion.ts", "src/components/domain/encounter/useDisplayedDeckContent.ts", "src/components/domain/encounter/useOrientationTransition.ts", "src/components/domain/encounter/viewTransition.ts", "src/components/gm/MapPreview.tsx", "src/components/gm/views/EncounterView.tsx", "src/components/gm/views/__tests__/gmDeckStack.test.ts", "src/components/gm/views/gmDeckStack.ts", "src/services/encounterApi.ts", "src/types/encounterMap.ts"]
covered_digest: "v3:sha256:0cc0a0763730ab328d20ff0ec9fea992d103619b3eb7fc9a7dc95b807f70345b"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 17/20
  gaps_closed:
    - "Truth 18 (review WR-04, BLOCKER): dropCollidingRooms returns a deck whose rooms is not an array unchanged (EncounterMapRenderer.tsx L220-223, commit 244614d). Test 4c (GM mount, player mount, plus a no-shared-id control) passes."
    - "Row 20 (drag cancel on deck switch, previously PRESENT_BEHAVIOR_UNVERIFIED): EncounterMapRenderer.dragCancel.test.tsx (5 named tests, iso and top-down, token and POI) passes; TokenLayer unmount releases tokenTouchActive during a drag (commit 82ba533)."
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Iso deck switch slide, GM map and player terminal"
    expected: "The stack slides as one 0.7 s motion: old active deck moves to its ghost slot and fades to about 0.5, new deck settles into the active slot and fades to opaque, camera does not pan"
    why_human: "Timing, direction and feel of the GSAP slide cannot be judged in jsdom"
  - test: "Ghost opacity ramp and spacing on real ship geometry"
    expected: "+/-1 ghost clearly visible at 0.5, +/-2 fainter at 0.25, layers evenly spaced (STACK_STEP_UNITS = 3 grid units); acceptable on Demeter and the campaign ship"
    why_human: "D-02 values and the vertical gap are explicitly UAT-tuned, not test-asserted"
  - test: "Phone frame rate during the 700 ms slide (D-16)"
    expected: "Smooth slide on a phone, including iOS Safari with GSAP writing y and opacity on SVG groups; no visible stutter"
    why_human: "Device performance cannot be measured here; no mobile branch exists by design, so UAT is the only check"
  - test: "Four-times SVG margin and clipping of a +/-1 stack (D-05)"
    expected: "Ghost decks are not cut off inside the map container at real ship sizes; any clipping is at the container edge only"
    why_human: "Depends on rendered geometry and container size"
  - test: "Top-down deck switch fade (D-12)"
    expected: "Fade out about 0.2 s, swap at opacity 0, fade in about 0.2 s, no flash of the old deck"
    why_human: "Visual feel"
  - test: "prefers-reduced-motion honoured in the OS setting (both projections)"
    expected: "Deck switch is an instant cut in iso and top-down"
    why_human: "Tests mock matchMedia; real browser setting should be confirmed"
  - test: "Hidden-room ghost read on a +/-1 deck (D-07)"
    expected: "GM sees hidden ghost rooms dimmed; effective opacity about 0.125 is readable"
    why_human: "Accepted in 35-03 SUMMARY as UAT item"
  - test: "Live campaign data rename and level swap (D-19 / D-20 manual follow-up, outside the repo)"
    expected: "On icarium at /opt/stacks/janus/data: ships/demeter/deckplan.yaml deck_b ids renamed with _b suffix (vac_suits_b, reactor_b, corridor_2_b, corridor_3_b, corridor_4_b, with door references); campaign/ship/deckplan.yaml lower_deck level 1, main_deck level 2. Until done, the D-22 collision drop is the only protection on the live data"
    why_human: "Live data directory is not in this repo. Not verifiable from the codebase"
  - test: "Judgment-tier prohibition flag: public endpoint build change (35-01 D-17 prohibition)"
    expected: "Decide whether the additive rotation, unit_size and hull fields on api_encounter_all_decks (35-06) are acceptable under the 35-01 prohibition 'MUST NOT change how ... the public encounter-map endpoints are built or filtered in this phase (D-17)'. Non-authoritative judge verdict: no hidden geometry added and the filter is unchanged, so the intent holds, but the literal wording is contradicted"
    why_human: "unverified-prohibition, human review recommended. Judgment-tier, cannot be settled by grep"
  - test: "WR-01 pre-existing unauthenticated endpoints (D-17 deferral)"
    expected: "Decide whether to accept the D-17 deferral or add @login_required to api_encounter_all_decks and api_encounter_map_data now. Both views serve full hidden-room geometry with no auth (core/views/encounter.py ~L397 and ~L467). No backlog phase exists in ROADMAP.md to receive the deferral"
    why_human: "Security scope decision already deferred by the user in D-17; the deferral has no scheduled home"
---

# Phase 35: Stacked Deck View with Animated Transitions - Verification Report

**Phase Goal:** In iso view, show the location's other decks stacked above and below the selected deck as semi-transparent layers, and animate deck switches.
**Verified:** 2026-10-30T14:00:26Z
**Status:** human_needed
**Re-verification:** Yes, after gap closure plan 35-10 (previous: gaps_found, 17/20, 2026-10-29T19:44:14Z)

## Goal Achievement

The previous BLOCKER (truth 18, WR-04) is closed in code and by a passing regression test. The previous behavior-unverified row (20, drag cancel on deck switch) is now proven by named renderer-level tests. No truth is FAILED. The remaining status is `human_needed` for the same reasons as before: slide feel, device performance, real-geometry tuning, one judgment-tier prohibition (row 19), and the WR-01 security deferral. None of these can be settled from the codebase.

### Observable Truths

Roadmap success criteria (SC1-SC3) and PLAN must-haves are merged. Decision IDs D-01..D-22 from 35-CONTEXT.md are accounted for in the rows below. Rows 1-17 are carried forward from the 2026-10-29 verification; the regression re-run is recorded under Behavioral Spot-Checks.

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | SC1: in iso, decks above and below the active deck render stacked in vertical order, semi-transparent (D-01, D-02, D-03, D-04) | VERIFIED | Server `select_adjacent_decks` and `build_adjacent_decks` (core/encounter_utils.py), emitted in `_add_encounter_location` (core/payload_builder.py). Client `stackLayers`, `ghostOpacity` 1/0.5/0.25 and `slotOffsetY` (geometry/deckStack.ts). Ghost layers mounted only for iso (EncounterMapRenderer.tsx ~L1073-1090). Suites green on re-run. |
| 2 | SC2: selecting a different deck animates the stack; old deck slides and fades to ghost opacity, new deck fades to opaque (D-09, D-10, D-11) | VERIFIED | `planStackTween` (deckStack.ts), `useDeckStackMotion.ts` single `deck-stack-slide` timeline, 0.7 s `power2.inOut`. stackMotion Tests 1-2 pass on re-run. Feel is a human item. |
| 3 | SC3: only the active deck receives pointer input; ghost decks are inert (D-15, D-03) | VERIFIED | `GhostDeckLayer.tsx` root `<g data-ghost-deck pointerEvents="none" aria-hidden="true">`; ghostDecks suite asserts no pointer, context-menu or focus reaches a ghost. |
| 4 | Top-down shows the active deck alone; deck switch there is a quick fade, not a cut (D-12, D-21 projection rule) | VERIFIED | `ghostLayers` empty unless iso; `planDeckSwitch` returns `fade` for top-down (viewTransition.ts). deckSwitch and stackMotion Test 6 pass on re-run. |
| 5 | D-01 window: at most 2 below and 2 above, level order, gaps still give neighbours, unknown active id gives none | VERIFIED | `select_adjacent_decks` (encounter_utils.py); Django `AdjacentDecksPayloadTests` and deckStack pin tests pass. |
| 6 | D-06 / D-18: player ghosts never carry a room whose visibility is explicitly False; missing key or True stays | VERIFIED | `is_room_hidden` (encounter_utils.py) and `ghost_room` drop in `build_adjacent_decks`; client predicate `roomVisibility[id] !== false`. Write-side weakness recorded as WR-02 (warning, unchanged). |
| 7 | D-08: ghost payload is an allowlist by explicit key copying, never a spread of the authored dict | VERIFIED (key level) | `build_adjacent_decks` builds entries from explicit keys; `test_ghost_payload_is_an_allowlist` and `test_nested_allowlist_strips_unknown_keys_at_every_depth` pass. Element-level validation of polygon/holes is WR-03 (warning, unchanged). |
| 8 | D-22: room ids present on more than one deck are dropped from every ghost on the player path, the GM path, and the transient exiting ghost | VERIFIED | Server `colliding_room_ids` and `wire_colliding_room_ids`; GM `collidingRoomIds` and `buildGmDeckStack`; exiting ghost via `dropCollidingRooms` on `exitingLayers` (EncounterMapRenderer.tsx L429-446). Collision tests and stackMotion Test 4b pass. |
| 9 | D-03 / D-04: a ghost draws only the merged hull, room floors and walls; no doors, POIs, tokens, labels, vents or details | VERIFIED | `GhostDeckLayer.tsx` (mergeHulls, floors, walls, hull only). ghostDecks suite asserts structure. |
| 10 | D-05: fit-to-view and RESET VIEW frame the active deck only; ghosts never change viewBox or pan/zoom origin | VERIFIED | `view.bbox` uses only the active deck; ghostDecks framing guard and stackMotion Test 5 pass. |
| 11 | D-09 / D-10 / D-13: iso slide runs as one 0.7 s timeline from live values on a new request; leaving layers unmount at completion; reduced motion, rotation, projection and location changes settle | VERIFIED | `useDeckStackMotion.ts` (`decideStack`, live `gsap.getProperty` read, `settle()`, kill on unmount). stackMotion Tests 1-4, 7-12 and deckSwitch restore and rapid-switch tests pass on re-run. |
| 12 | D-13 Phase 34 rules intact: projection and location changes cut; deck switch keeps projection and rotation; pan/zoom not reset on deck-only change | VERIFIED | `classifyChange`, `planTransition`, `orientationOf` unchanged in signature; `planDeckSwitch` cut for projection or location change; deckSwitch "keeps pan/zoom" passes. |
| 13 | D-11: GM map and player terminal compute identical plans and run the same hook and renderer; only the `deckStack` prop source differs | VERIFIED | `planDeckSwitch` takes no viewer argument; `useDeckStackMotion` is called from the shared `EncounterMapRenderer`. |
| 14 | D-16: same behavior on every device; no device or viewport branch; ghost layer is `React.memo`; no per-frame React state | VERIFIED (code) | Only `prefersReducedMotion()` read in the motion path; `GhostDeckLayer` is `memo`. The 35-10 diff adds no device branch. Phone frame rate is a human item. |
| 15 | D-14 / D-19 / D-20: no schema field added; repo room ids unique across decks; campaign ship lower_deck is level 1 and main_deck level 2 | VERIFIED (repo) | `core/tests/test_deckplan_data.py` passes; `docs/schemas/schema-encounters.md` carries P4 and P5. Live icarium data is a human follow-up. |
| 16 | D-17 scope: `current_deck`, `ship_deck_all_decks` and the active-view stream are not changed or re-filtered in this phase | VERIFIED | `_load_ship_deck` untouched; `current_deck` built as before. Only additive changes to `api_encounter_all_decks`. Pre-existing exposure is WR-01. |
| 17 | D-21: BRIDGE ship maps and the player StatusSection thumbnail stay single-deck in iso; the deckplan editor preview and the legacy MapPreview branch receive no stack | VERIFIED | `deckStack=` appears only at EncounterView.tsx (~L489) and MapPreview.tsx grid branch. |
| 18 | UI considerations (error): a ghost deck with rooms missing is skipped without throwing; the rest of the stack and the active deck still render, including an exiting ghost during a slide | VERIFIED | Previously FAILED (WR-04). Now: `dropCollidingRooms` (EncounterMapRenderer.tsx L220-223) returns the deck unchanged when `!Array.isArray(deck.rooms)`. The exit path (L429-446) passes that deck to `GhostDeckLayer` (L1084), whose `sanitiseRooms` (GhostDeckLayer.tsx L58-62) draws zero rooms and reports once to console.error. stackMotion Test 4c (GM mount, player mount, and no-shared-id control) passes; the RED commit a17c751 records the pre-fix failure (`Cannot read properties of null (reading 'filter')`). |
| 19 | D-17 prohibition (35-01): the public encounter-map endpoints are not built or filtered differently in this phase | FLAGGED (human review) | Unchanged from 2026-10-29. 35-06 added `rotation`, `unit_size` and `hull` to `api_encounter_all_decks` (core/views/encounter.py). No hidden geometry is added and the room filter is unchanged, but the literal prohibition wording is contradicted. Routed to human_verification (judgment-tier, cannot be settled by grep). |
| 20 | Race row (35-05 / 35-07): a deck change during a token or POI drag cancels the drag | VERIFIED | Previously PRESENT_BEHAVIOR_UNVERIFIED. Now: `EncounterMapRenderer.dragCancel.test.tsx` runs five named tests (token iso, token top-down, token iso with an empty new deck for the lock release, POI iso, POI top-down). Each asserts the ghost drag is gone, the item is back at its cell, the release moves nothing, and `tokenTouchActive` is false. Test file passes on re-run. |

**Score:** 19/20 truths verified (row 19 flagged for human review; 0 failed; 0 behavior-unverified).

### Regression Check (previously VERIFIED rows 1-17)

The 35-10 production diff is two commits: `244614d` changes only `dropCollidingRooms` (the guard applies only to non-array rooms), and `82ba533` changes only the TokenLayer window-listener cleanup (the release applies only when a drag is pending or active). Neither changes any path a truth above relies on for valid data. Re-run: `pnpm exec vitest run src/components/domain/encounter src/components/gm/views/__tests__/gmDeckStack.test.ts` gives 20 files, 477 tests passed. No previously VERIFIED row regressed.

### Deferred Items

None. Step 9b found no gap addressed by a later phase.

### Advisory (New Scope, Unevidenced)

None. The 35-10 changes introduced no new-scope finding.

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| src/components/domain/encounter/EncounterMapRenderer.tsx | dropCollidingRooms guard; exit path | VERIFIED | Guard at L220-223; exit path at L429-446; ghost draw at ~L1084. |
| src/components/domain/encounter/TokenLayer.tsx | unmount releases touch lock during a drag | VERIFIED | Cleanup at L317 (`if (pendingDrag.current || isDraggingRef.current) tokenTouchActive = false;`). |
| src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx | Test 4c | VERIFIED | Test 4c at L274-335, GM and player mounts plus control. Passes. |
| src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx | renderer-level drag cancel | VERIFIED | 5 tests at L184-260 and beyond. Passes. |
| core/encounter_utils.py, core/payload_builder.py, core/views/encounter.py | server ghost, collision and endpoint data | VERIFIED | Unchanged by 35-10. Rows 1, 5-8, 16 carried forward. |
| geometry/deckStack.ts, renderer/GhostDeckLayer.tsx, useDeckStackMotion.ts, viewTransition.ts | stack model, ghost layer, motion, deck switch | VERIFIED | Unchanged by 35-10. |
| data/campaign/ship/deckplan.yaml, data/ships/demeter/deckplan.yaml | level swap, room-id renames | VERIFIED (repo) | Live icarium data is a human follow-up. |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| EncounterMapRenderer.tsx exitingLayers | dropCollidingRooms | `dropCollidingRooms(item.deck, collidingRoomIds)` (L434) | WIRED | Null-rooms deck now returned unchanged, then drawn via GhostDeckLayer. |
| GhostDeckLayer.tsx | sanitiseRooms | `useMemo(() => sanitiseRooms(deck.rooms))` (L80) | WIRED | Handles null rooms with zero rooms and one report. |
| TokenLayer.tsx unmount | tokenTouchActive (module lock) | effect cleanup L317 | WIRED | Released only while a drag is pending or active. |
| core/payload_builder.py | core/encounter_utils.py | build_adjacent_decks, wire_colliding_room_ids | WIRED | Unchanged. |
| EncounterMapDisplay.tsx | geometry/deckStack.ts | deckStackFromPayload | WIRED | Unchanged. |
| EncounterMapRenderer.tsx | useDeckStackMotion.ts | layers, decks, layerEls, orientation | WIRED | Unchanged. |
| EncounterView.tsx | gmDeckStack.ts | useMemo over bundle | WIRED | Unchanged. |

### Requirements Coverage

Traceability check, Phase 35:

- **REQUIREMENTS.md:** no Phase 35 rows exist in the traceability table, and ROADMAP.md lists "Requirements: TBD" for Phase 35. No REQ-ID maps to this phase, so no ORPHANED requirements.
- **PLAN frontmatter IDs (all 10 plans):** the union covers D-01 through D-22 in full. D-01..D-22 come from 35-CONTEXT.md, not REQUIREMENTS.md. Each is listed with its source plan(s) and verified status in the truth table above (D-17 and D-19/D-20 carry their human items as noted).
- **Gap refs G-35-18 and G-35-20:** declared only in 35-10-PLAN.md frontmatter and 35-10-SUMMARY.md. Their content matches truth 18 (WR-04) and row 20 (drag cancel). Neither ID is defined in 35-CONTEXT.md, 35-REVIEW.md or REQUIREMENTS.md. This is a WARNING-level traceability gap: the IDs resolve only by content match and should be defined in the gap-tracking source.

| Decision | Source Plan(s) | Status | Evidence |
| -------- | -------------- | ------ | -------- |
| D-01 | 01, 04 | SATISFIED | Truth 1, 5 |
| D-02 | 04, 08 | SATISFIED | Truth 1 |
| D-03 | 01 | SATISFIED | Truth 9 |
| D-04 | 01 | SATISFIED | Truth 9 |
| D-05 | 03 | SATISFIED | Truth 10 |
| D-06 | 01, 03 | SATISFIED | Truth 6 |
| D-07 | 03, 06 | SATISFIED | GM dimming; UAT item (human) |
| D-08 | 01, 06 | SATISFIED | Truth 7, 8 |
| D-09 | 04, 05, 07, 08, 09 | SATISFIED | Truth 2, 11 |
| D-10 | 04, 05, 09 | SATISFIED | 0.7 s power2.inOut asserted |
| D-11 | 04, 05, 06, 07, 09 | SATISFIED | Truth 13 |
| D-12 | 05, 07 | SATISFIED | Truth 4 |
| D-13 | 03, 04, 05, 07, 08, 09, 10 | SATISFIED | Truth 11, 12, 20 |
| D-14 | 02 | SATISFIED | Truth 15 |
| D-15 | 01, 03, 08 | SATISFIED | Truth 3 |
| D-16 | 03, 08, 09 | SATISFIED (code); phone performance is human | Truth 14 |
| D-17 | 01, 06, 09 | SATISFIED (scope held); prohibition wording flagged | Truth 16, 19 |
| D-18 | 01, 03 | SATISFIED | Truth 6 |
| D-19 | 02 | SATISFIED in repo; live data is a human follow-up | Truth 15 |
| D-20 | 02 | SATISFIED in repo; live data is a human follow-up | Truth 15 |
| D-21 | 01, 06, 09 | SATISFIED | Truth 17 |
| D-22 | 01, 06, 09, 10 | SATISFIED on player, GM and exiting-ghost paths | Truth 8, 18 |

### Anti-Patterns Found

Debt-marker gate: no `TBD`, `FIXME` or `XXX` in the files changed by 35-10 (EncounterMapRenderer.tsx, TokenLayer.tsx, and the two new or changed test files). No `TODO`, `HACK` or placeholder added in the 35-10 production diff. No blocker from that gate. No deferred `<human-check>` blocks exist in any PLAN.md.

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| src/components/domain/encounter/EncounterMapRenderer.tsx | ~365-366 | Iso layer key uses the requested deck while content lags during a combined rotation and deck change (WR-05) | WARNING | Visible one-off glitch; combined case untested. Carried forward. |
| core/views/encounter.py | ~397-512 | Two public views without `@login_required` (WR-01) | WARNING | Pre-existing; D-17 deferral. Human decision. Carried forward. |
| core/encounter_utils.py | ~76-93 | Fog predicate fails open for non-bool stored visibility values (WR-02) | WARNING | Latent. Carried forward. |
| core/encounter_utils.py | ~173-195 | polygon and holes forwarded without element validation (WR-03) | WARNING | Latent; current data numeric. Carried forward. |
| src/components/domain/encounter/useDeckStackMotion.ts | ~101-115 | Render-phase ref reads; `'active'` key collides with an authored id `active` (IN-03) | INFO | Safe today. |
| core/encounter_utils.py | ~152 vs ~228 | Level default 0 for ordering vs 1 for emission (IN-01) | INFO | Hygiene. |
| docs/schemas/schema-encounters.md; codemaps/backend.md | - | New player payload keys undocumented (IN-02) | INFO | Documentation. |
| src/components/gm/views/EncounterView.tsx | ~137-143 | GM ghost data is a one-shot snapshot of allDecks (IN-04) | INFO | Deckplan edits not reflected until location reselect. |
| .planning/ROADMAP.md | 154-156 | Phase 35 still shows `Status: Not started` | INFO | Doc hygiene only. |

The WR-04 anti-pattern from the previous report (unguarded `deck.rooms.filter`) is resolved and removed from this table.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| 35-10 named regression tests (Test 4c, drag cancel) | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx` | 2 files, 23 tests passed | PASS |
| Encounter renderer suites and GM deck stack suite (regression) | `pnpm exec vitest run src/components/domain/encounter src/components/gm/views/__tests__/gmDeckStack.test.ts` | 20 files, 477 tests passed | PASS |
| Typecheck | `pnpm run typecheck` | exit 0 | PASS |

Orchestrator evidence (not re-run here): `pnpm run build` exit 0; `pnpm run test` 26 files, 575 tests passed; Django `manage.py test core` 210 tests OK.

### Probe Execution

No probe scripts (`scripts/*/tests/probe-*.sh`) are declared by the phase. Not applicable.

### Human Verification Required

Ten items. All are human decisions or runtime feel checks that the codebase cannot settle. The row 20 drag-cancel item from the previous report is resolved and removed.

1. Iso deck switch slide, GM map and player terminal (0.7 s, direction, no camera pan).
2. Ghost opacity ramp (0.5 and 0.25) and layer spacing on real ship geometry.
3. Phone frame rate during the 700 ms slide, including iOS Safari.
4. Four-times SVG margin and clipping of a +/-1 stack (D-05).
5. Top-down 0.2 s and 0.2 s fade feel (D-12).
6. prefers-reduced-motion in the real OS setting, both projections.
7. Hidden-room ghost read on a +/-1 deck (D-07).
8. Live icarium data rename and level swap (outside the repo; D-19, D-20).
9. Decision on the D-17 prohibition wording for the all-decks endpoint (row 19, judgment-tier, non-authoritative judge verdict: intent holds, literal wording contradicted).
10. Decision on WR-01 (unauthenticated hidden-geometry endpoints): accept the D-17 deferral, or add `@login_required` now. No backlog phase exists to receive the deferral.

### Gaps Summary

No blocking gaps. Truth 18 (WR-04, the previous BLOCKER) is closed by the `Array.isArray` guard in `dropCollidingRooms` and by Test 4c. Row 20 (drag cancel on deck switch) is proven by renderer-level named tests and a TokenLayer unmount fix.

**Warnings to carry (not blocking):**

- WR-05: a rotation change and a deck change in the same request leave the iso active layer keyed to the requested deck for the rotation fade duration. Combined case untested.
- WR-01: pre-existing unauthenticated `api_encounter_all_decks` and `api_encounter_map_data` expose hidden-room geometry. Deferred by D-17. Human decision (item 10).
- WR-02 and WR-03: fog predicate and allowlist element validation are weaker than their docstrings claim. Latent with current data.
- Traceability: gap refs G-35-18 and G-35-20 are not defined in any source artifact outside 35-10.

**Flagged prohibition:** D-17 wording vs the 35-06 additive change to the all-decks endpoint (row 19). Human decision (item 9).

Status is `human_needed` because the Step 8 human-verification list is non-empty, and no truth is FAILED.

---

_Verified: 2026-10-30T14:00:26Z_
_Verifier: Claude (gsd-verifier)_
