---
phase: 35-stacked-deck-view-with-animated-transitions
verified: 2026-11-16T20:11:47Z
status: passed
score: 25/25 must-haves verified (1 via override, UAT test 9; 0 failed; 0 behavior-unverified)
covered_files: [".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-01-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-02-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-03-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-04-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-05-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-06-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-07-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-08-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-09-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-10-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-10-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-11-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-11-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-12-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-12-SUMMARY.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-13-PLAN.md", ".planning/phases/35-stacked-deck-view-with-animated-transitions/35-13-SUMMARY.md", "codemaps/backend.md", "core/encounter_utils.py", "core/payload_builder.py", "core/tests/test_deckplan_data.py", "core/tests/test_deckplan_passthrough.py", "core/tests/test_payload_builder.py", "core/views/encounter.py", "data/campaign/ship/deckplan.yaml", "data/ships/demeter/deckplan.yaml", "docs/schemas/schema-encounters.md", "src/components/domain/encounter/EncounterMapDisplay.tsx", "src/components/domain/encounter/EncounterMapRenderer.tsx", "src/components/domain/encounter/TokenLayer.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.deckSwitch.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.dragCancel.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackLayers.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackMotion.test.tsx", "src/components/domain/encounter/__tests__/EncounterMapRenderer.stackSpacing.test.tsx", "src/components/domain/encounter/__tests__/viewTransition.test.ts", "src/components/domain/encounter/geometry/__tests__/deckStack.test.ts", "src/components/domain/encounter/geometry/deckStack.ts", "src/components/domain/encounter/renderer/GhostDeckLayer.tsx", "src/components/domain/encounter/useDeckStackMotion.ts", "src/components/domain/encounter/useDisplayedDeckContent.ts", "src/components/domain/encounter/useOrientationTransition.ts", "src/components/domain/encounter/viewTransition.ts", "src/components/gm/MapPreview.tsx", "src/components/gm/views/EncounterView.tsx", "src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx", "src/components/gm/views/__tests__/gmDeckStack.test.ts", "src/components/gm/views/gmDeckStack.ts", "src/components/gm/views/useLocationMapBundle.ts", "src/services/encounterApi.ts", "src/types/encounterMap.ts"]
covered_digest: "v3:sha256:7bc0c56fd773067acfb3a462fc3ff1ac52872ed6320492066db1f27bd2f2630e"
behavior_unverified: 0
overrides_applied: 1
overrides:
  - must_have: "MUST NOT change how current_deck, ship_deck_all_decks or the public encounter-map endpoints are built or filtered in this phase (D-17)"
    reason: "Additive rotation, unit_size and hull fields on api_encounter_all_decks (35-06), and the deck_hulls player field (35-13, user decision 2026-11-15). No hidden-room geometry is added and the room filter is unchanged. The literal wording is contradicted; the intent holds. Accepted in UAT test 9."
    accepted_by: "gjohnson (35-UAT.md test 9, result pass)"
    accepted_at: "2026-11-16T20:05:21Z"
re_verification:
  previous_status: human_needed
  previous_score: 25/26
  gaps_closed:
    - "G-35-1 stack step (UAT test 2): no-overlap step from the union hull plus one cell (35-11). UAT test 2 re-run passed on 2026-11-16."
    - "G-35-1 svg box (UAT test 4): viewBox grows only for a plus or minus 2 stack on locations with three or more decks (35-12). UAT test 4 passed."
    - "G-35-1 data leg: deck_hulls on the player payload, every deck, hull only, never rooms (35-13)."
    - "Review WR-02 (build_deck_hulls passed unvalidated level, unit_size and rotation to players): fixed in c073be5. DeckHullsPayloadTests (23 tests) pass."
    - "Review WR-01 (bundleIsCurrent deck gate could freeze the GM map and disable the deck selector): fixed in b9132b7. Named EncounterView.locationChange tests pass."
  gaps_remaining: []
  regressions: []
---

# Phase 35: Stacked Deck View with Animated Transitions - Verification Report (re-verification 3)

**Phase Goal:** In iso view, show the location's other decks stacked above and below the selected deck as semi-transparent layers, and animate deck switches.
**Verified:** 2026-11-16T20:11:47Z
**Status:** passed
**Re-verification:** Yes. The previous `35-VERIFICATION.md` (2026-11-16T00:31:48Z, human_needed, 25/26) predates the review-fix commits c073be5 (WR-02) and b9132b7 (WR-01), and predates the UAT close-out (35-UAT.md, status complete). This report re-derives every check from the current code.

## Goal Achievement

The phase goal holds in the codebase. In iso, the location's neighbouring decks (up to two below and two above the active deck, by level order) are drawn as inert ghost layers at opacities 0.5 and 0.25, stacked on a vertical step that is computed from the geometry so no ghost overlaps the deck one slot away. A deck switch in iso is one 0.7 s GSAP timeline that slides the stack from live values; top-down shows the active deck alone and switches by fade. Both the GM map and the player terminal run the same planner, hook and renderer.

No truth is FAILED and none is PRESENT_BEHAVIOR_UNVERIFIED. Every human check raised by the plans, the review and the UAT has a recorded disposition (see Human Verification below). The two review warnings (WR-01, WR-02) are fixed and tested. The two review info items (IN-01, IN-02) remain open and are non-blocking. Status is `passed`.

### Verification Commands Run in This Pass

| Check | Command or method | Result |
| ----- | ----------------- | ------ |
| Declared artifacts, all 13 plans | `gsd-tools query verify.artifacts` per PLAN | 45 declared, 45 pass (exists, substantive, pattern) |
| Key links, all 13 plans | `gsd-tools query verify.key-links` per PLAN | 28 declared, 28 verified |
| Targeted named vitest cases (behavior truths) | `pnpm exec vitest run` on the stackMotion, stackSpacing, dragCancel and locationChange files, with `-t` on named cases | 18 passed, 0 failed (slide Test 1 and Test 3 reduced motion, Test 4b collision filter, Test 8 rotation snap, Test 12 rapid switches, S1c identical step, R6 finalized at snap, W1 viewBox, W4 wheel-zoom origin, drag cancel on iso deck switch, GM deck-switch refetch / failed refetch / server fallback) |
| Targeted Django named tests (WR-02) | `manage.py test core.tests.test_payload_builder.DeckHullsPayloadTests` | 23 tests OK (includes `test_non_numeric_level_unit_size_and_rotation_fall_back_to_defaults`) |
| Full suites | Not re-run by the verifier | Reported by the orchestrator as just run: vitest 27 files / 644 passed; `manage.py test core` 233 OK (3 skipped, pre-existing) |
| Decision coverage gate | `gsd-tools query check.decision-coverage-verify` against 35-CONTEXT.md | 22 of 22 decisions honored, non-blocking |
| Test-quality audit | Skip and todo markers, circular-writer scan, assertion-strength sample | No skipped or todo tests in phase test files. No circular fixture writers. Value-level assertions dominate (toBeCloseTo, toEqual, toBe). The one raw match was a substring false positive (`switchAndExit(`). |
| Debt-marker gate | grep TBD, FIXME, XXX, TODO, HACK, PLACEHOLDER over the 35 phase code files | No marker found |
| Stub scan | Null and empty-return patterns in new production code | Only legitimate guards (for example `if (!hull) return null`). No stub. |
| Probe execution (Step 7c) | `find scripts -path '*/tests/probe-*.sh'` and PLAN/SUMMARY declarations | 0 probe scripts exist and none is declared. Not applicable. |
| Fingerprint | `gsd-tools query verification.fingerprint` over the 35 phase implementation files | 61 covered files (35 implementation plus 26 phase PLAN and SUMMARY auto-added), digest above |

### Observable Truths

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | SC1: in iso, decks above and below the active deck render stacked in vertical order and semi-transparent | VERIFIED | `ghostLayers` in EncounterMapRenderer is built only when `displayed.projection === 'iso'`. `stackLayers` (geometry/deckStack.ts) keeps slots within `STACK_RADIUS = 2`. `ghostOpacity` gives 1, 0.5, 0.25. Drawn by `GhostDeckLayer`. UAT test 2 passed. |
| 2 | SC2: a deck switch animates the stack; the old deck slides to its ghost slot and fades to about 0.5, the new deck fades to opaque | VERIFIED | `planDeckSwitch` returns `stack` for iso (viewTransition.ts). `useDeckStackMotion` runs one `deck-stack-slide` timeline, 0.7 s `power2.inOut`, from live `gsap.getProperty` values. `planStackTween` moves each layer from its live or rest value to its new slot. Named tests Test 1, S2 and R6 pass. UAT tests 1 and 5 passed. |
| 3 | SC3: only the active deck takes pointer input; top-down shows the active deck alone | VERIFIED | `GhostDeckLayer` root is `<g data-ghost-deck pointerEvents="none" aria-hidden="true">` with no handlers and no id. `ghostLayers` is empty outside iso, so top-down draws only the active layer (W7). |
| 4 | D-01: neighbours are index-based over the deckplan sorted by level, up to 2 below and 2 above; gaps still give neighbours; an unknown active id gives none | VERIFIED | `select_adjacent_decks` (core/encounter_utils.py) sorts by level, slices `radius` each side, returns `[]` for an unknown active id. The client `stackLayers` mirrors it. |
| 5 | D-06 / D-18: a ghost room is dropped exactly when visibility is explicitly False; the client predicate is `roomVisibility[id] !== false` | VERIFIED | `is_room_hidden` is `visibility.get(room_id) is False`, applied in `build_adjacent_decks`. The renderer `isRoomVisible` uses `!== false`. Both agree, so a fresh empty map shows ghosts fully. |
| 6 | D-22: room ids shared across decks are dropped from every ghost on the player path, the GM path and the exiting ghost | VERIFIED | `colliding_room_ids` runs over the whole deck list inside `build_adjacent_decks`. `wire_colliding_room_ids` sends the sent-deck-scoped list. GM `collidingRoomIds` in gmDeckStack.ts. `dropCollidingRooms` is applied to `exitingLayers` in the renderer. Named test 4b (shared room dropped from the exiting ghost, GM and player mounts) passes. |
| 7 | D-08: ghost data is an allowlist built by explicit key copy, never a dict spread | VERIFIED | `ghost_room` copies `id`, `rects`, `circle`, `polygon`, `holes` key by key. `ghost_hull` copies only list-valued allowlisted keys. Unknown authored keys are not forwarded. |
| 8 | D-03 / D-04: a ghost draws only the merged hull, room floors and room walls | VERIFIED | `GhostDeckLayer` renders the `mergeHulls` path, floors and walls. It has no doors, POI, tokens, labels, vents or text. |
| 9 | D-15: each ghost root is inert (pointer-events none, aria-hidden, no handlers, no focusable child, no DOM id) | VERIFIED | Root attributes in `GhostDeckLayer.tsx`. No event handler or id is set anywhere in the component. |
| 10 | D-21: the stack applies to encounter maps only; `_load_ship_deck` carries no `adjacent_decks` | VERIFIED | `adjacent_decks`, `deck_hulls` and `colliding_room_ids` are emitted only inside `_add_encounter_location` (core/payload_builder.py). `_load_ship_deck` is untouched. `deckStackFromPayload` returns undefined without `adjacent_decks`. |
| 11 | D-05: fit and RESET VIEW frame the active deck; the svg box covers a plus or minus 2 stack | VERIFIED | `stackMarginMultiplier` grows `marginY` only in iso with no screen rotation. Growth is capped at 12x. Fit scale, centre, RESET VIEW (W5) and the pan origin (W4) are unchanged. Tests W1-W8 pass. UAT test 4 passed. |
| 12 | D-09 / D-10 / D-13: the slide is one timeline from live values; leaving layers unmount on completion; reduced motion, rotation, projection and location changes settle | VERIFIED | `useDeckStackMotion` settles via `settle()` on any non-stack decision. Named tests Test 3 (reduced motion cut), R6 (slide finalized at the orientation snap) and Test 12 (rapid switches) pass. |
| 13 | D-12: top-down deck switch is fade-out, swap, fade-in; reduced motion cuts | VERIFIED | `planDeckSwitch` returns `fade` (fadeOut, swapDeck, fadeIn) for top-down and `cut` under reduced motion. UAT tests 5 and 6 passed. |
| 14 | D-11: GM map and player terminal compute identical plans and run the same hook and renderer | VERIFIED | `planDeckSwitch` takes no viewer argument. `useDeckStackMotion` and `GhostDeckLayer` are used by the shared `EncounterMapRenderer` on both mounts. |
| 15 | D-16: same behaviour on every device; no device branch; no per-frame React state | VERIFIED (code) | No device or viewport branch in the stack path. The slide is GSAP-owned. The phone frame-rate check (UAT test 3) was skipped by the developer as not applicable. That disposition is recorded, so it is not an outstanding item. |
| 16 | D-17 prohibition (35-01): the public encounter-map endpoints are not built or filtered differently in this phase | PASSED (override) | `api_encounter_all_decks` gained additive `rotation`, `unit_size` and `hull` (35-06). `deck_hulls` on the player payload is additive (35-13, user decision 2026-11-15). The room filter is unchanged and no hidden geometry is added. Literal wording is contradicted. Accepted by the developer in UAT test 9. Recorded as an override above. |
| 17 | D-19 / D-20: repo room ids are unique across decks; the campaign ship levels are swapped | VERIFIED (repo) | Demeter deck_b ids renamed with the `_b` suffix, with door references updated (diff vs fed1cf7). Campaign `lower_deck` is level 1 and `main_deck` is level 2. The live icarium data is outside the repo; the follow-up is in ROADMAP backlog 999.1 (UAT test 8). The D-22 drop protects the live data until then. |
| 18 | D-07: GM sees hidden ghost rooms dimmed, the same 0.25 value as RoomsLayer | VERIFIED | `GhostDeckLayer` applies `GM_HIDDEN_ROOM_OPACITY = 0.25` when `isGM` and the room is hidden. UAT test 7 passed. |
| 19 | G-35-1 step: in iso no part of a stacked deck overlaps the deck one slot away | VERIFIED | `verticalClearance` takes the exact tallest vertical slice of the projected outline union, measured at every vertex column. `computeStackSpacing` returns that clearance plus the largest unit as the one-cell margin. A shift at least the full slice span cannot overlap, so the step is sufficient. Unit and renderer tests pass. UAT test 2 re-run passed. |
| 20 | G-35-1: the step is identical for every active deck, both mounts, any deck count | VERIFIED (hull stage); see WARNING IN-01 | The hull stage reads `deck_hulls` (player) or every GM deck (`buildGmDeckStack`), so it does not depend on the active deck. Named test S1c (six decks, identical step for all six active decks) passes. The room-outline fallback is window-dependent. It applies only to a location with no hull at all; no repo location is affected (see Anti-Patterns). |
| 21 | G-35-1 data leg: `deck_hulls` carries every deck's id, level, unit_size, rotation and allowlisted hull, never rooms, and is emitted only when `adjacent_decks` is | VERIFIED | `build_deck_hulls` never reads `rooms`, copies the hull through `ghost_hull`, and is called only under `if adjacent:`. WR-02 coercion (`_finite_number`) is present. DeckHullsPayloadTests (23) pass. |
| 22 | WR-01: the GM deck gate cannot freeze the map or disable the selector | VERIFIED | `deckMapSettled` is derived during render from the `{slug, deck}` key. A refetch failure calls `onError` and marks the key settled. `bundleIsCurrent` is `bundle.slug === locationSlug && !(deckMismatch && !deckMapSettled)`. Named tests (refetch only the deck map, failed refetch reopens the gate, server fallback does not freeze) pass. |
| 23 | Row 20 / G-35-20: a deck-only change cancels an in-progress token or POI drag | VERIFIED | `buildViewKey` includes the deck id. The drag-cancel test (iso ghost token goes, token returns to its cell, release moves nothing, touch lock released) passes. |
| 24 | Truth 18 / G-35-18: a ghost deck with missing rooms is skipped without throwing, including the exiting ghost | VERIFIED | `sanitiseRooms` in `GhostDeckLayer` drops non-list rooms and reports once. `dropCollidingRooms` guards non-array rooms. Test 4c (null-rooms exiting ghost) is in the full vitest run, which passed. |
| 25 | Race rows: rapid switches, a location change mid-slide and an unmount mid-slide end in a clean rest state | VERIFIED | Named Test 12 (three quick switches settle on the initial layout) passes. Tests 7-11 are in the full stackMotion file, which passed in the full run. |

**Score:** 25/25 truths resolved: 24 VERIFIED, 1 PASSED (override, UAT test 9). 0 FAILED. 0 PRESENT_BEHAVIOR_UNVERIFIED.

The behaviour-dependent truths (2, 12, 22, 23, 25) each have a named test that passed in this pass or in the full run. None rests on presence alone.

### Required Artifacts

All 45 artifacts declared across the 13 plans pass the existence, substance and pattern checks. Representative wiring:

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| core/encounter_utils.py | build_adjacent_decks, build_deck_hulls, wire_colliding_room_ids | VERIFIED | Substantive. Imported by core/payload_builder.py. |
| core/payload_builder.py | adjacent_decks, deck_hulls, colliding_room_ids emitted | VERIFIED | Inside `_add_encounter_location` (lines 179-196). |
| src/components/domain/encounter/geometry/deckStack.ts | verticalClearance, computeStackSpacing, planStackTween, deckStackFromPayload | VERIFIED | Imported by the renderer, the motion hook and EncounterMapDisplay. |
| src/components/domain/encounter/renderer/GhostDeckLayer.tsx | inert ghost layer | VERIFIED | Rendered per stack layer in EncounterMapRenderer. |
| src/components/domain/encounter/useDeckStackMotion.ts | single deck-stack-slide timeline | VERIFIED | Called by the renderer with `stepY` from `computeStackSpacing`. |
| src/components/gm/views/useLocationMapBundle.ts | deckMapSettled | VERIFIED | Consumed by EncounterView `bundleIsCurrent`. |

### Key Link Verification

All 28 key links declared across the 13 plans verify at the pattern level. Manual trace of the critical ones:

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| core/payload_builder.py | core/encounter_utils.py | `build_adjacent_decks`, `build_deck_hulls`, `wire_colliding_room_ids` calls | WIRED | Called from `_add_encounter_location`. |
| EncounterMapDisplay.tsx | geometry/deckStack.ts | `deckStackFromPayload` | WIRED | Line 121. |
| EncounterMapRenderer.tsx | renderer/GhostDeckLayer.tsx | `stackLayersToDraw` map | WIRED | Ghosts painted farthest first, active last. |
| EncounterMapRenderer.tsx | useDeckStackMotion.ts | `stepY: stackSpacing.stepY` | WIRED | Step from `computeStackSpacing`. |
| gmDeckStack.ts | EncounterView / MapPreview | `deckStack=` prop | WIRED | Lines in EncounterView (496) and MapPreview (260). |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Produces Real Data | Status |
| -------- | ---- | ------ | ------------------ | ------ |
| GhostDeckLayer rooms | `adjacent_decks[].rooms` | `build_adjacent_decks` over the authored deckplan | Yes | FLOWING |
| Stack step | `deck_hulls` | `build_deck_hulls` over the authored deckplan | Yes | FLOWING |
| GM ghosts | all-decks endpoint | `loader.load_deckplan` | Yes | FLOWING |

### Requirements Coverage

The PLAN frontmatter declares no REQUIREMENTS.md IDs. The ROADMAP entry reads `Requirements: TBD`, and REQUIREMENTS.md has no Phase 35 traceability rows (verified). The frontmatter IDs are phase-local. Each one resolves to a source:

| ID | Source | Plans | Status | Evidence |
| -- | ------ | ----- | ------ | -------- |
| D-01 to D-22 (22 IDs) | 35-CONTEXT.md `<decisions>` | 01 to 13 | SATISFIED | Decision coverage gate 22 of 22 honored. Each has a truth row above. |
| G-35-1 | 35-UAT.md (test 2, major) | 11, 12, 13 | SATISFIED | Closed in code; UAT tests 2 and 4 re-run passed. |
| G-35-18 | Defined only in 35-10-PLAN.md and 35-10-SUMMARY.md and the earlier verification report | 10 | SATISFIED, traceability WARNING | Substance verified (truth 24). No canonical definition exists. |
| G-35-20 | As G-35-18 | 10 | SATISFIED, traceability WARNING | Substance verified (truth 23). No canonical definition exists. |

No REQUIREMENTS.md v3.0 ID is orphaned to Phase 35. Nothing is mapped to this phase there, so none is unaccounted for.

### Review Findings Disposition (35-REVIEW.md, 35-REVIEW-FIX.md, 35-REVIEW-DISPOSITION.md)

| Finding | Severity | Disposition | Verifier result |
| ------- | -------- | ----------- | --------------- |
| WR-01 bundleIsCurrent gate freezes GM map | warning | fixed (b9132b7) | VERIFIED (truth 22) |
| WR-02 build_deck_hulls unvalidated numerics | warning | fixed (c073be5) | VERIFIED (truth 21) |
| IN-01 room-outline fallback depends on active deck and fog | info (review) | open | WARNING, latent (see below) |
| IN-02 normalizeHull re-run and console.warn per deck | info | open | INFO |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| src/components/domain/encounter/geometry/deckStack.ts (computeStackSpacing), EncounterMapRenderer.tsx (about 436-462) | - | Room-outline fallback reads the +/-2 window and applies fog, so the step changes on a deck switch and on reveal. The docstring says "the result never depends on which deck is active", which is true only for the hull stage. | WARNING (IN-01, latent) | Applies only to a location with no hull at all. Repo check: the only hull-less deckplan is a single-deck location (galaxy base_alpha), which never stacks. Latent, not a current defect. Fix: qualify the docstring or latch the step per location. |
| core/views/encounter.py | 397 (api_encounter_map_data), 467 (api_encounter_all_decks) | No `@login_required`. Full geometry, including hidden rooms, is served without auth. Neighbouring views carry the decorator. | WARNING (accepted risk) | Pre-existing, deferred under D-17. Accepted in UAT test 10 and recorded as AR-35-01 in 35-SECURITY.md. Not tracked in ROADMAP (backlog 999.1 covers only test 8); AR-35-01 points to a backlog item in 35-01-SUMMARY. Recommend a ROADMAP backlog entry. |
| src/components/gm/views/gmDeckStack.ts, EncounterMapRenderer.tsx | - | IN-02: normalizeHull warns once per deck per recompute | INFO | Console noise only. |
| 35-10-PLAN.md | requirements field | G-35-18 and G-35-20 have no canonical definition | WARNING (traceability) | Substance verified. Define them in a gap-tracking source or drop the references. |
| .planning/REQUIREMENTS.md | traceability table | No Phase 35 rows; ROADMAP says `Requirements: TBD` | WARNING (traceability) | Not a goal blocker. Phase 35 claims no v3.0 requirement IDs. |
| data/ships/demeter/deckplan.yaml | 386 | Door `rooms: [corridor_2_b, corridor_2_b]`, a self-referencing door that predates the rename (was `corridor_2, corridor_2`) | INFO | Pre-existing data quirk, renamed consistently. Not a regression. |
| data/ships/somnus/deckplan.yaml | working tree | Uncommitted `default_view` line, outside the phase covered files | INFO | Not evaluated. Not part of phase 35. |

No debt markers. No stubs.

### Behavioral Spot-Checks (Step 7b)

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Deck-stack slide is one timeline and finalizes at rest | vitest `-t "Test 1: one 0.7"` on stackMotion | Pass | PASS |
| Reduced motion cuts the stack | vitest `-t "Test 3: reduced motion cuts"` | Pass | PASS |
| Identical step for six decks, every active deck | vitest `-t "S1c: six decks"` on stackSpacing | Pass | PASS |
| Slide finalized when the orientation snaps | vitest `-t "R6: a slide running"` | Pass | PASS |
| Wheel-zoom origin in sync with the stack | vitest `-t "W4: a wheel zoom"` | Pass | PASS |
| Deck switch cancels an iso token drag | vitest dragCancel iso case | Pass | PASS |
| GM deck-switch refetch holds and releases the gate | vitest locationChange deck-switch cases (4) | Pass | PASS |
| Non-numeric deck_hulls fields fall back | `manage.py test ...DeckHullsPayloadTests` | 23 OK | PASS |

### Probe Execution

No probe scripts exist and none is declared by any PLAN or SUMMARY. Not applicable.

## Human Verification (resolved in 35-UAT.md)

No human-verification item is outstanding. Each UAT item has a recorded disposition:

| UAT test | Subject | Disposition |
| -------- | ------- | ----------- |
| 1 | Iso deck switch slide on GM and player | pass |
| 2 | Ghost opacity ramp and non-overlapping spacing (G-35-1) | pass (re-run after 35-11, 35-12, 35-13) |
| 3 | Phone frame rate during the 700 ms slide | skipped, not applicable (developer) |
| 4 | Plus or minus 2 stack not clipped by the svg (G-35-1) | pass |
| 5 | Top-down deck switch fade | pass |
| 6 | prefers-reduced-motion honoured in both projections | pass |
| 7 | Hidden-room ghost read on a plus or minus 1 deck | pass |
| 8 | Live icarium data rename and level swap (outside the repo) | deferred to ROADMAP backlog 999.1. Repo-level truths 17 hold; the D-22 drop protects live data until the follow-up is applied. |
| 9 | Judgment-tier prohibition on the public endpoint build (D-17) | pass. Recorded as the override above. |
| 10 | Pre-existing unauthenticated endpoints (D-17 deferral) | pass. Accepted risk AR-35-01. Tracking gap noted in Anti-Patterns. |

## Advisory (New Scope, Unevidenced)

None. This re-verification raised no new-scope finding without deterministic evidence.

## Deferred Items

None against later phases of this milestone. The live-data follow-up (UAT test 8) sits in backlog 999.1, outside the phase sequence. It is recorded as a follow-up above and is not a gap for this phase, because the repo-level truths hold.

## Gaps Summary

No blocking gaps. Phase 35's goal is achieved in the codebase:

- Iso shows the location's neighbouring decks as inert, faded ghost layers stacked on a non-overlapping step (SC1, SC3).
- Iso deck switches run as one 0.7 s slide, and top-down switches fade (SC2).
- Both mounts run the same planner, hook and renderer.
- The G-35-1 gap is closed, and the two review warnings are fixed and tested.

Non-blocking follow-ups:
1. IN-01 (WARNING, latent): qualify the `computeStackSpacing` docstring, or latch the room-fallback step per location.
2. AR-35-01 (WARNING): add a ROADMAP backlog entry for the unauthenticated encounter endpoints (`core/views/encounter.py` 397 and 467), so the accepted deferral is tracked.
3. G-35-18 and G-35-20 (WARNING, traceability): give them a canonical definition or remove the references.
4. IN-02 (INFO): de-duplicate the `normalizeHull` warning.

---

_Verified: 2026-11-16T20:11:47Z_
_Verifier: Claude (gsd-verifier)_
