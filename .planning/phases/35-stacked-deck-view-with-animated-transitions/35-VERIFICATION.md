---
phase: 35-stacked-deck-view-with-animated-transitions
verified: 2026-10-29T19:44:14Z
status: gaps_found
score: 17/20 must-haves verified (1 failed, 1 flagged for human review, 1 present but behavior-unverified)
covered_files: [".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-SUMMARY.md", "core/encounter_utils.py", "core/payload_builder.py", "core/tests/test_deckplan_data.py", "core/tests/test_deckplan_passthrough.py", "core/tests/test_payload_builder.py", "core/views/encounter.py", "data/campaign/ship/deckplan.yaml", "data/ships/demeter/deckplan.yaml", "docs/schemas/schema-encounters.md", "src/components/domain/encounter/EncounterMapDisplay.tsx", "src/components/domain/encounter/EncounterMapRenderer.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx", "src/components/domain/encounter/__tests__/viewTransition.test.ts", "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts", "src/components/domain/encounter/geometry/deckStack.ts", "src/components/domain/encounter/renderer/GhostDeckLayer.tsx", "src/components/domain/encounter/useDeckStackMotion.ts", "src/components/domain/encounter/useDisplayedDeckContent.ts", "src/components/domain/encounter/useOrientationTransition.ts", "src/components/domain/encounter/viewTransition.ts", "src/components/gm/MapPreview.tsx", "src/components/gm/views/EncounterView.tsx", "src/components/gm/views/__tests__/gmDeckStack.test.ts", "src/components/gm/views/gmDeckStack.ts", "src/services/encounterApi.ts", "src/types/encounterMap.ts"]
covered_digest: "v3:sha256:f264ed639d5aec27494912966172d2b8c11ba5a5a02ba01862cb3b6d0030248e"
behavior_unverified: 1
overrides_applied: 0
gaps:
  - truth: "A ghost deck with missing rooms is skipped without throwing; the rest of the stack and the active deck still render (35-03 UI considerations (error)), including the transient exiting ghost of a deck slide (35-09 / D-22)"
    status: failed
    reason: "dropCollidingRooms (EncounterMapRenderer.tsx ~L217-221) calls deck.rooms.filter with no array guard. The GM listing passes a deck's non-array rooms through unchanged (gmDeckStack.ts buildGmDeckStack keepsAll branch), and the server emits null for an authored empty `rooms:` key (d.get('rooms', [])). When collidingRoomIds is non-empty and such a deck leaves the +/-2 window during a slide, the exitingLayers useMemo throws during render and the GM tactical map unmounts. Mounted ghosts are protected by GhostDeckLayer.sanitiseRooms; the exit path is not, and no test covers non-array rooms on an exiting layer. The phase goal path (valid data) is not affected; the defect is narrow (needs an authored stub deck, a collision, 3+ decks and a slide)."
    artifacts:
      - path: "src/components/domain/encounter/EncounterMapRenderer.tsx"
        issue: "dropCollidingRooms filters deck.rooms without Array.isArray guard (review WR-04)"
      - path: "src/components/gm/views/gmDeckStack.ts"
        issue: "buildGmDeckStack passes non-array rooms through to the ghost deck"
    missing:
      - "Guard dropCollidingRooms: return deck unchanged when !Array.isArray(deck.rooms)"
      - "Add a stackMotion test: exiting GM ghost with rooms null and a non-empty colliding set renders without throwing"
deferred: []
behavior_unverified_items:
  - truth: "Dragging a token or POI and switching deck cancels the in-progress drag (35-05 / 35-07 race, drag row)"
    test: "On the GM map, start dragging a token or POI, then switch to another deck (iso and top-down) while still holding the drag"
    expected: "The drag is cancelled and the item returns to its pre-drag cell; no token or POI is left attached to the wrong deck"
    why_human: "Only the pure buildViewKey/shouldCancelDrag functions are unit-tested. The TokenLayer and PoiLayer cancellation on a deck-only key change is not exercised by any renderer-level test, so it is present and wired but its runtime behavior is unproven"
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
**Verified:** 2026-10-29T19:44:14Z
**Status:** gaps_found
**Re-verification:** No (initial verification; no prior VERIFICATION.md)

## Goal Achievement

The goal is achieved on every exercised path: iso ghost decks render stacked in level order, a deck switch runs one GSAP slide, ghosts are inert, top-down shows only the active deck, and the server and GM data paths are fog-filtered and collision-filtered. One must-have is FAILED on a narrow crash path (truth 18), so the phase is not clear to pass.

### Observable Truths

Roadmap success criteria (SC1-SC3) and PLAN must-haves are merged. Decision IDs D-01..D-22 from 35-CONTEXT.md are accounted for in the rows below.

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | SC1: in iso, decks above and below the active deck render stacked in vertical order, semi-transparent (D-01, D-02, D-03, D-04) | VERIFIED | Server: `select_adjacent_decks` (core/encounter_utils.py ~L144-158, index-based over level-sorted decks, radius 2), `build_adjacent_decks` (~L198-240), emitted in `_add_encounter_location` (core/payload_builder.py ~L180-182). Client: `stackLayers`, `ghostOpacity` 1/0.5/0.25 and `slotOffsetY` with `STACK_Y_DIRECTION = -1` (geometry/deckStack.ts) so higher level draws higher; ghost layers mounted only when `displayed.projection === 'iso'` (EncounterMapRenderer.tsx ~L336-352). Suites `EncounterMapRenderer.ghostDecks` (28) and `deckStack.test.ts` pass. Visual quality is in human items. |
| 2 | SC2: selecting a different deck animates the stack; old deck slides and fades to ghost opacity, new deck fades to opaque (D-09, D-10, D-11) | VERIFIED | `planStackTween` (deckStack.ts) moves every layer from live or rest values to new rest values, 0.7 s, `power2.inOut`. `useDeckStackMotion.ts` runs one `gsap.timeline({ id: 'deck-stack-slide' })` and writes only y and opacity via `gsap.fromTo` on registered refs with `lazy: false`. Request decided by `planDeckSwitch` returning `stack` for iso (viewTransition.ts ~L140-144). Tests `stackMotion` Test 1 and Test 2 pass (asserting the 0.7 s timeline and from/to values). Feel is a human item. |
| 3 | SC3: only the active deck receives pointer input; ghost decks are inert (D-15, D-03) | VERIFIED | `GhostDeckLayer.tsx` root `<g data-ghost-deck pointerEvents="none" aria-hidden="true">` (~L196-203); no handlers, focusable elements, `id=` attributes or pointer-events values beneath it (grep). Renderer `ghostDecks` test asserts pointer-down, pointer-up and context-menu on ghost floors and walls reach no room handler, for GM and player. `stackLayers` interactivity test passes. |
| 4 | Top-down shows the active deck alone; deck switch there is a quick fade, not a cut (D-12, D-21 projection rule) | VERIFIED | `ghostLayers` returns `[]` unless projection is iso (EncounterMapRenderer.tsx ~L336-342); `planDeckSwitch` returns `fade` (fadeOut 0.2 s, swapDeck, fadeIn 0.2 s) for top-down (viewTransition.ts ~L156-163) and `useOrientationTransition.runSteps` executes it. `deckSwitch` test "top-down: fades out, keeps the old deck on screen, swaps at opacity 0, fades in" passes; `stackMotion` Test 6 passes. |
| 5 | D-01 window: at most 2 below and 2 above, level order, gaps still give neighbours, unknown active id gives none | VERIFIED | `select_adjacent_decks` (encounter_utils.py) and `stackLayers` (deckStack.ts). Django `AdjacentDecksPayloadTests` (test_neighbours_follow_level_order_not_input_order, test_unknown_active_id_yields_no_neighbours, test_gaps_in_level_numbers_still_give_two_below_and_two_above) and deckStack pin tests pass (69 Django tests re-run, OK). |
| 6 | D-06 / D-18: player ghosts never carry a room whose visibility is explicitly False; missing key or True stays (no leak through the new channel) | VERIFIED | `is_room_hidden` = `visibility.get(room_id) is False` (encounter_utils.py ~L85-93); `ghost_room` dropped in `build_adjacent_decks`. Test `test_hidden_rooms_are_dropped_and_missing_keys_stay_visible` passes. Client predicate `roomVisibility[id] !== false` (EncounterMapRenderer.tsx ~L582-585). Write-side weakness recorded as WR-02 (warning). |
| 7 | D-08: ghost payload is an allowlist by explicit key copying, never a spread of the authored dict; ghost fields are id, name, level, rotation, unit_size, rooms, hull only when authored | VERIFIED (key level) | `build_adjacent_decks` builds each entry from explicit keys (encounter_utils.py ~L219-240); `ghost_room` copies only allowlisted keys (`GHOST_ROOM_KEYS` plus rect and circle key lists). Tests `test_ghost_payload_is_an_allowlist` and `test_nested_allowlist_strips_unknown_keys_at_every_depth` pass. Element-level validation of `polygon`/`holes` contents is missing (review WR-03, warning). |
| 8 | D-22: room ids present on more than one deck are dropped from every ghost on the player path, the GM path, and the transient exiting ghost; the player wire list is scoped to sent decks (D-08, D-17) | VERIFIED | Server: `colliding_room_ids` and `build_adjacent_decks` (encounter_utils.py ~L121-141, ~L198-240); `wire_colliding_room_ids` (~L243-270) emitted as `colliding_room_ids` (payload_builder.py ~L184-187). GM: `collidingRoomIds` and `buildGmDeckStack` (gm/views/gmDeckStack.ts). Exiting ghost: `dropCollidingRooms` on `exitingLayers` (EncounterMapRenderer.tsx ~L424-433). Tests: Django collision tests (~L395-514), gmDeckStack suite, `stackMotion` Test 4b for both GM and player mounts. All pass. |
| 9 | D-03 / D-04: a ghost draws only the merged hull (shared manifest hull plus its own), room floors and walls; no doors, POIs, tokens, labels, vents or details | VERIFIED | `GhostDeckLayer.tsx` (mergeHulls at ~L78; renders floors and walls and hull only, no text or door or POI code paths). `ghostDecks` suite asserts structure. |
| 10 | D-05: fit-to-view and RESET VIEW frame the active deck only; ghosts never change viewBox or pan/zoom origin | VERIFIED | `view.bbox(mapData.rooms, effectiveHull, ...)` uses only the active deck (EncounterMapRenderer.tsx ~L478); ghosts are not passed into the bbox. `ghostDecks` framing guard test (viewBox identical with and without `deckStack`) passes. `stackMotion` Test 5 (reset button survives slide) passes. |
| 11 | D-09 / D-10 / D-13: iso slide runs as one 0.7 s timeline from LIVE values on a new request; entering layers fade in, leaving layers slide out and fade and are unmounted at completion; reduced motion, rotation, projection and location changes settle | VERIFIED | `useDeckStackMotion.ts` (`decideStack`, live `gsap.getProperty` read, `settle()` on cut and reduced motion, kill on unmount). Tests: stackMotion Tests 1, 2, 3, 4, 7, 8, 9, 10, 11, 12 and deckSwitch rapid-switching and restore tests all pass. Behavior-dependent (state transition and cancellation invariants) and exercised by named tests, so VERIFIED. |
| 12 | D-13 Phase 34 rules intact: projection and location changes cut; deck switch keeps projection and rotation; pan/zoom not reset on deck-only change | VERIFIED | `classifyChange`, `planTransition` and `orientationOf` unchanged in signature (viewTransition.ts); `planDeckSwitch` cut for projection or location change (L131-139); `snapToLatest('ifOrientationChanged')` (useOrientationTransition.ts). Tests `deckSwitch` "location change cuts immediately" and "deck switch keeps pan/zoom" pass. |
| 13 | D-11: GM map and player terminal compute identical plans and run the same hook and renderer; only the `deckStack` prop differs per viewer | VERIFIED | `planDeckSwitch` takes no viewer argument (viewTransition.ts ~L124); `useDeckStackMotion` is called from the shared `EncounterMapRenderer`; the two mounts differ only in `deckStack` source (`deckStackFromPayload` in EncounterMapDisplay.tsx ~L120-121, `buildGmDeckStack` in EncounterView.tsx ~L141). |
| 14 | D-16: same behavior on every device; no device or viewport branch; ghost layer is `React.memo`; no per-frame React state | VERIFIED (code) | Only `prefersReducedMotion()` (matchMedia for the reduced-motion preference) is read in the motion path; no `isMobile`, `innerWidth` or `userAgent` tokens in the diff. `GhostDeckLayer` is `memo`. No `onUpdate` callback in the tween path. Frame rate on a phone is a human item. |
| 15 | D-14 / D-19 / D-20: no schema field added; repo room ids unique across decks; campaign ship lower_deck is level 1 and main_deck level 2 with default kept | VERIFIED | `git diff main...HEAD -- data` shows only room-id renames (including door refs on deck_b), the level swap, and no new YAML keys. `core/tests/test_deckplan_data.py` (repo-wide unique ids, references resolve, level order) passes. `docs/schemas/schema-encounters.md` carries P4 and P5 with no field-shape change. |
| 16 | D-17 scope: `current_deck`, `ship_deck_all_decks` and the active-view stream are not changed or re-filtered in this phase | VERIFIED | `_load_ship_deck` untouched; `current_deck` built as before (payload_builder.py ~L174-175). Only additive changes to `api_encounter_all_decks` (rotation, unit_size, hull). Pre-existing exposure left as deferred (see row 19 and WR-01). |
| 17 | D-21: BRIDGE ship maps and the player StatusSection thumbnail stay single-deck in iso; the deckplan editor preview and the legacy MapPreview branch receive no stack | VERIFIED | `deckStack={` appears only at EncounterView.tsx ~L489 and MapPreview.tsx ~L260 (grid branch). The BridgeView and deckplan preview pass none. Server emits `adjacent_decks` only inside `_add_encounter_location`; `ship_deck_*` maps have no such key, so `deckStackFromPayload` returns undefined. |
| 18 | UI considerations (error): a ghost deck with rooms missing is skipped without throwing; the rest of the stack and the active deck still render, including an exiting ghost during a slide | FAILED (BLOCKER) | `dropCollidingRooms` (EncounterMapRenderer.tsx ~L217-221) calls `deck.rooms.filter` unguarded. With a GM ghost whose `rooms` is null and a non-empty colliding set, the exit path throws during render. Mounted ghosts are protected only by `GhostDeckLayer.sanitiseRooms`. No test covers it. Review WR-04 reproduced by reading the code path; not reproduced by running a test. |
| 19 | D-17 prohibition (35-01): the public encounter-map endpoints are not built or filtered differently in this phase | FLAGGED (human review) | 35-06 changed `api_encounter_all_decks` to add `rotation`, `unit_size` and `hull` (core/views/encounter.py ~L500-511). The additions carry no hidden geometry and the room filter is unchanged, so the intent of D-17 holds. The literal prohibition wording is contradicted. Routed to human review (see human_verification). |
| 20 | Race row (35-05 / 35-07): a deck change during a token or POI drag cancels the drag | PRESENT_BEHAVIOR_UNVERIFIED | `buildViewKey` includes `deckId` (viewTransition.ts ~L175-177), unit-tested. `shouldCancelDrag` is called from TokenLayer.tsx and PoiLayer.tsx. The cancellation itself is not exercised by any renderer-level test. Routed to human verification and counted in `behavior_unverified`. |

**Score:** 17/20 truths verified (1 BLOCKER-failed, 1 flagged prohibition, 1 behavior-unverified).

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| core/encounter_utils.py | build_adjacent_decks, colliding_room_ids, wire_colliding_room_ids, is_room_hidden | VERIFIED | Present, substantive, wired from payload_builder.py. |
| core/payload_builder.py | adjacent_decks and colliding_room_ids in location_data.map | VERIFIED | Emitted only in `_add_encounter_location`. |
| src/types/encounterMap.ts | GhostRoom, GhostDeck, DeckStackInput, MultiDeckMapData fields | VERIFIED | Types present and consumed. |
| geometry/deckStack.ts | Pure stack model: stackLayers, ghostOpacity, planStackTween, restValues, constants | VERIFIED | No React or GSAP import (grep). Tested by deckStack.test.ts. |
| renderer/GhostDeckLayer.tsx | Inert ghost layer | VERIFIED (with FAILED row 18 defect in the exit path, which lives in the renderer) | Structure and inertness correct. |
| EncounterMapRenderer.tsx | Keyed stack wrappers, ghost mount, exit handling, deck-aware layer key | VERIFIED with defect | Row 18 defect at dropCollidingRooms; WR-05 combined rotation and deck case noted under warnings. |
| useDeckStackMotion.ts | GSAP slide, exits, settle | VERIFIED | Single timeline `deck-stack-slide`, no per-frame state. |
| viewTransition.ts | planDeckSwitch, buildViewKey (deck-aware) | VERIFIED | Pure, no GSAP or React import. |
| useOrientationTransition.ts, useDisplayedDeckContent.ts | Deck-aware transition owner and lagging content | VERIFIED | Single fade-target owner preserved. |
| gm/views/gmDeckStack.ts | buildGmDeckStack, collidingRoomIds, activeDeckIdOf | VERIFIED with defect | Non-array rooms pass through (feeds row 18). |
| gm/views/EncounterView.tsx, gm/MapPreview.tsx | deckStack wiring | VERIFIED | Grid branch only. |
| core/views/encounter.py | all-decks adds rotation, unit_size, hull | VERIFIED | Additive; see row 19. |
| data/campaign/ship/deckplan.yaml, data/ships/demeter/deckplan.yaml | Level swap, room-id renames | VERIFIED (repo) | Live icarium data is a human follow-up. |
| core/tests/test_deckplan_data.py | Repo-wide integrity | VERIFIED | Passes. |
| docs/schemas/schema-encounters.md | P4, P5 and level rule | VERIFIED | No YAML shape change. |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| core/payload_builder.py | core/encounter_utils.py | build_adjacent_decks and wire_colliding_room_ids | WIRED | Called from `_add_encounter_location` with encounter_room_visibility. |
| EncounterMapDisplay.tsx | geometry/deckStack.ts | deckStackFromPayload | WIRED | EncounterMapDisplay.tsx ~L120-121, passed to renderer ~L151. |
| EncounterMapRenderer.tsx | renderer/GhostDeckLayer.tsx | ghost layers mapped from stackLayers | WIRED | ~L1073-1090, iso only. |
| EncounterMapRenderer.tsx | useDeckStackMotion.ts | layers, decks, layerEls, orientation | WIRED | ~L407-418. |
| EncounterView.tsx | gmDeckStack.ts | useMemo over bundle | WIRED | EncounterView.tsx ~L139-143. |
| useDeckStackMotion.ts | viewTransition.ts | planDeckSwitch decides stack vs settle | WIRED | `decideStack` in the hook. |
| useOrientationTransition.ts | viewTransition.ts | planTransition and planDeckSwitch | WIRED | Both used. |
| core/payload_builder.py | deckStack.ts | colliding_room_ids to collidingRoomIds | WIRED | `deckStackFromPayload` maps the wire key. |

### Requirements Coverage

No REQUIREMENTS.md entry maps to Phase 35 (ROADMAP "Requirements: TBD"; REQUIREMENTS.md traceability has no Phase 35 rows), so there are no orphaned requirement IDs. The PLAN `requirements` fields list decision IDs. All of D-01..D-22 appear in at least one plan (35-01 through 35-09) and in 35-CONTEXT.md:

| Decision | Source Plan(s) | Status | Evidence |
| -------- | -------------- | ------ | -------- |
| D-01 | 01, 04 | SATISFIED | Truth 1, 5 |
| D-02 | 04, 08 | SATISFIED | Truth 1 (opacity 1/0.5/0.25) |
| D-03 | 01 | SATISFIED | Truth 9 |
| D-04 | 01 | SATISFIED | Truth 9 |
| D-05 | 03 | SATISFIED | Truth 10 |
| D-06 | 01, 03 | SATISFIED | Truth 6 |
| D-07 | 03, 06 | SATISFIED | GM dimming 0.25 (GhostDeckLayer, same as RoomsLayer) |
| D-08 | 01, 06 | SATISFIED | Truth 7, 8 |
| D-09 | 04, 05, 07, 08, 09 | SATISFIED | Truth 2, 11 |
| D-10 | 04, 05, 09 | SATISFIED | 0.7 s power2.inOut asserted |
| D-11 | 04, 05, 06, 07, 09 | SATISFIED | Truth 13 |
| D-12 | 05, 07 | SATISFIED | Truth 4 |
| D-13 | 03, 04, 05, 07, 08, 09 | SATISFIED | Truth 11, 12 |
| D-14 | 02 | SATISFIED | Truth 15 |
| D-15 | 01, 03, 08 | SATISFIED | Truth 3 |
| D-16 | 03, 08, 09 | SATISFIED (code); phone performance is human | Truth 14 |
| D-17 | 01, 06, 09 | SATISFIED (scope boundary held); prohibition wording flagged | Truth 16, 19 |
| D-18 | 01, 03 | SATISFIED (client and server exact match) | Truth 6 |
| D-19 | 02 | SATISFIED in repo; live data is a human follow-up | Truth 15 |
| D-20 | 02 | SATISFIED in repo; live data is a human follow-up | Truth 15 |
| D-21 | 01, 06, 09 | SATISFIED | Truth 17 |
| D-22 | 01, 06, 09 | SATISFIED on the player, GM and exiting-ghost paths; the exiting-ghost path crashes on non-array rooms | Truth 8, 18 |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| src/components/domain/encounter/EncounterMapRenderer.tsx | ~217-221 | Unguarded `deck.rooms.filter` (WR-04) | BLOCKER | Truth 18 |
| src/components/domain/encounter/EncounterMapRenderer.tsx | ~365-366 | Iso layer key uses the requested deck while content lags during a combined rotation and deck change (WR-05) | WARNING | Visible one-off glitch; combined case untested |
| core/views/encounter.py | ~397-512 | Two public views without `@login_required` (WR-01) | WARNING | Pre-existing; D-17 deferral; see human items |
| core/encounter_utils.py | ~76-93 | Fog predicate fails open for non-bool stored visibility values written by the bulk POST (WR-02) | WARNING | Mirrors the D-18 exact-match decision; write-side not normalized |
| core/encounter_utils.py | ~173-195 | polygon and holes forwarded without element validation; docstring says allowlist applies at every depth (WR-03) | WARNING | Latent; current data numeric |
| src/components/domain/encounter/useDeckStackMotion.ts | ~101-115 | Render-phase ref reads; `'active'` key collides with an authored id `active` (IN-03) | INFO | Safe today |
| core/encounter_utils.py | ~152 vs ~228 | Level default 0 for ordering vs 1 for emission (IN-01) | INFO | Hygiene |
| docs/schemas/schema-encounters.md; codemaps/backend.md | - | New player payload keys undocumented (IN-02) | INFO | Documentation |
| src/components/gm/views/EncounterView.tsx | ~137-143 | GM ghost data is a one-shot snapshot of allDecks (IN-04) | INFO | Edits to deckplans are not reflected until location reselect |
| .planning/ROADMAP.md | 156 | Phase 35 still shows `Status: Not started` although all nine plans are checked | INFO | Doc hygiene only |

Debt-marker gate: no `TBD`, `FIXME`, `XXX`, `TODO`, `HACK` or placeholder markers in any phase-changed file. No blocker from that gate.

### Behavioral Spot-Checks

Targeted runs only (full suites were not re-run here; the orchestrator reported the full regression gate).

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Ghost, stack, slide, deck switch and GM stack renderer suites | `pnpm exec vitest run src/components/domain/encounter src/components/gm/views/__tests__/gmDeckStack.test.ts` | 19 files, 469 tests passed | PASS |
| Deckplan integrity, passthrough, payload builder (adjacent decks, collisions), data loader | `manage.py test core.tests.test_deckplan_data core.tests.test_deckplan_passthrough core.tests.test_payload_builder core.tests.test_data_loader` | 69 tests OK | PASS |
| Duplicate room ids and missing-rooms exit path | Read of exit path only, no test exists | Defect confirmed by code reading | FAIL (row 18) |

### Probe Execution

No probe scripts (`scripts/*/tests/probe-*.sh`) are declared by the phase. Not applicable.

### Human Verification Required

See the `human_verification` frontmatter list. Summary:

1. Slide timing, direction and feel on GM and player (iso).
2. Ghost opacity ramp (0.5 and 0.25) and layer spacing on real ship geometry.
3. Phone frame rate during the 700 ms slide, including iOS Safari.
4. 4x SVG margin and clipping for a +/-1 stack.
5. Top-down 0.2 s and 0.2 s fade feel.
6. prefers-reduced-motion in the real OS setting.
7. Hidden-room ghost reading (D-07).
8. Live icarium data rename and level swap (outside the repo).
9. Drag cancellation on deck switch (behavior-unverified, row 20).
10. Decision on the D-17 prohibition wording for the all-decks endpoint (row 19).
11. Decision on WR-01 (unauthenticated hidden-geometry endpoints): accept the D-17 deferral, or add `@login_required` now. No backlog phase exists to receive the deferral.

### Gaps Summary

**One gap blocks the must-have set.** Truth 18: a ghost deck with non-array `rooms` crashes the GM tactical map render if it exits the +/-2 window during a slide while a colliding id exists. The fix is a one-line guard in `dropCollidingRooms` plus one regression test. This is narrow (needs an authored empty `rooms:` deck, a collision, 3 or more decks, and a slide). The phase goal's three success criteria are met on every verified path, so the gap is a defensive-coding defect, not a missing feature.

**Warnings to carry (not blocking on their own):**

- WR-05: a rotation change and a deck change in the same request leave the iso active layer keyed to the requested deck while the content still shows the old deck, for the rotation fade duration. The combined case has no test.
- WR-01: pre-existing unauthenticated `api_encounter_all_decks` and `api_encounter_map_data` expose hidden-room geometry. Deferred by D-17. Needs a human decision (see human items).
- WR-02 and WR-03: fog predicate and allowlist element validation are weaker than their docstrings claim. Latent with current data.

**Behavior-unverified:** drag cancellation on deck switch (row 20).

**Prohibition flagged:** D-17 wording vs the 35-06 additive change to the all-decks endpoint (row 19).

---

_Verified: 2026-10-29T19:44:14Z_
_Verifier: Claude (gsd-verifier)_
