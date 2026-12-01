---
phase: 35-stacked-deck-view-with-animated-transitions
plan: 06
subsystem: ui
tags: [django, react, encounter-map, iso, ghost-decks, gm-console, tdd]
requires:
  - phase: 35-stacked-deck-view-with-animated-transitions
    provides: "DeckStackInput / GhostDeck / GhostRoom types, renderer deckStack prop and GhostDeckLayer (35-01)"
provides:
  - "api_encounter_all_decks deck entries carry rotation (default 0), unit_size (default 40) and hull (authored or null)"
  - "buildGmDeckStack / activeDeckIdOf / collidingRoomIds: pure GM builder from bundle.allDecks to the renderer's deckStack, with the D-22 colliding-id drop"
  - "MapPreview optional deckStack prop (grid branch only) and the GM EncounterView deckStack memo keyed on the committed bundle"
affects: [35-07, 35-08, 35-09]
status: complete
commits: 5
plan_head_before: 53d010943095d329781e91bf1685a86f96465a4c
plan_head_after: 4bdf3b6511a36f865f3d43fd6e08d29bdf50fff2
actuals:
  tokens: 3900
  tasks: 3
  commits: 5
tech-stack:
  added: []
  patterns:
    - "GM stack derived by a pure builder over data the bundle already holds; no new fetch or state"
    - "Active deck id read from the displayed map (committed with the bundle) so slides start only after the new geometry is on screen"
key-files:
  created:
    - src/components/gm/views/gmDeckStack.ts
    - src/components/gm/views/__tests__/gmDeckStack.test.ts
  modified:
    - core/views/encounter.py
    - core/tests/test_deckplan_passthrough.py
    - src/services/encounterApi.ts
    - src/components/gm/MapPreview.tsx
    - src/components/gm/views/EncounterView.tsx
key-decisions:
  - "Active deck id comes from bundle.mapData.deck_id, never activeView.encounter_deck_id"
  - "D-22 GM collision set is location-wide and carried on DeckStackInput.collidingRoomIds (omitted when empty)"
  - "D-21: only the GM tactical map and the player encounter terminal stack; BRIDGE ship maps stay single-deck"
requirements-completed: [D-07, D-08, D-11, D-21, D-22]
coverage:
  - id: D1
    description: "All-decks endpoint returns rotation, unit_size and hull per deck with defaults 0 / 40 / null; existing keys and level order unchanged"
    requirement: "D-07, D-08"
    verification:
      - kind: unit
        ref: "core/tests/test_deckplan_passthrough.py#ApiEncounterAllDecksPassthroughTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "buildGmDeckStack turns the committed all-decks listing into the renderer's deckStack: hidden rooms kept (D-07), colliding ids dropped from ghosts only (D-22), location-wide set carried on the stack, undefined when no stack applies"
    requirement: "D-07, D-11, D-22"
    verification:
      - kind: unit
        ref: "src/components/gm/views/__tests__/gmDeckStack.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "GM EncounterView passes deckStack from the committed bundle through MapPreview to the renderer; G-34-6 location-change guarantees still hold"
    requirement: "D-11, D-21"
    verification:
      - kind: integration
        ref: "src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "The GM sees the same stack the players see on real hardware (ghost placement, dimmed hidden rooms)"
    verification: []
    human_judgment: true
    rationale: "Visual parity of the GM and player stacks is judged in UAT; the slide animation itself lands in 35-08 and 35-09"
duration: 5min
completed: 2026-10-29
---

# Phase 35 Plan 06: GM Deck Stack Summary

**The GM tactical map now receives a deckStack built from the already-loaded all-decks listing (hidden rooms kept, colliding room ids dropped from ghosts, location-wide colliding set carried for the exiting ghost), keyed to the displayed map's own deck id so a slide can only start once the new deck's geometry is committed.**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-10-29T19:03Z
- **Completed:** 2026-10-29T19:08Z
- **Tasks:** 3 (Tasks 1 and 2 TDD)
- **Files modified:** 7 (2 created, 5 modified)

## Accomplishments

- `api_encounter_all_decks` adds `rotation` (0), `unit_size` (40) and `hull` (authored or `None`) to every deck entry; `DeckWithRooms` knows the optional fields. Rooms stay complete, the level sort and `manifest`, `room_visibility`, `current_deck_id` are unchanged.
- `gmDeckStack.ts`: `activeDeckIdOf` (non-empty string `deck_id` only), `collidingRoomIds` (ids on more than one deck, each id counted once per deck) and `buildGmDeckStack` (dedupes by id, ignores id-less entries, returns undefined for a missing or unknown active id or fewer than two decks, reuses the same `rooms` array for ghosts with no colliding id).
- `MapPreview` forwards an optional `deckStack` to the grid-branch `EncounterMapRenderer` only; `EncounterView` builds it in a `useMemo` over the committed bundle (`buildGmDeckStack(bundle.allDecks, activeDeckIdOf(bundle.mapData))`). `useLocationMapBundle` is untouched.

## Task Commits

1. **Task 1 RED:** `f1d0728` test(35-06) failing all-decks rotation/unit_size/hull tests
2. **Task 1 GREEN:** `ef9c80a` feat(35-06) all-decks endpoint returns rotation, unit_size and hull
3. **Task 2 RED:** `d449fb7` test(35-06) failing buildGmDeckStack tests (with an inert stub module)
4. **Task 2 GREEN:** `4ee3fe3` feat(35-06) implement buildGmDeckStack with D-22 colliding-id drop
5. **Task 3:** `4bdf3b6` feat(35-06) feed deckStack to the GM tactical map

## TDD Gate Compliance

RED evidence was validated with `gsd-tools check tdd-red-evidence` (`RED_EVIDENCE_OK`) before each GREEN. No REFACTOR commit was needed.

- Task 1 RED: unittest target `ApiEncounterAllDecksPassthroughTests.test_authored_rotation_unit_size_and_hull_are_forwarded` failed with `KeyError: 'rotation'` and `test_unauthored_deck_gets_defaults` likewise (2 failed, 1 passed). Semantic assessment: both targets ran and failed on the planned missing key; the third test is the plan's guard (existing keys and level order) and was green on arrival as designed.
- Task 2 RED: vitest (tap-flat) 9 of 13 failed. The RED commit includes an inert stub `gmDeckStack.ts` (returns undefined / empty Set) so the targets fail on assertions instead of a module-load failure, which the classifier would reject. Validated target: "drops the shared id from every ghost ..." (run with `-t` so the report holds single-line errors; a full-file run with multi-line assertion diffs was rejected by the TAP adapter as malformed). Semantic assessment: the target ran and failed because the stub returns no stack (`TypeError` reading `decks`), i.e. the planned behavior is absent. Tests for the undefined cases, memo safety and tolerance were green on arrival against the stub; they are guards that stay meaningful once the real builder exists.

## Mount decisions

D-21 (user-approved 2026-10-26) is a **locked decision**, not an open question for the user to confirm. It overrides the UI-SPEC mount-table rows for the BridgeView thumbnail and the GM side panel.

| Mount | Stacks? | Reason |
|-------|---------|--------|
| GM tactical map (`gm/views/EncounterView.tsx` via `MapPreview`) | Yes (this plan) | Encounter map; GM and players mirror each other (D-11) |
| Player encounter terminal (`EncounterMapDisplay`, 35-01) | Yes | Encounter map fed by `location_data.map.adjacent_decks` |
| GM Bridge ship panel (`gm/views/BridgeView.tsx`) | No | Party's own ship via the `ship_deck_*` path, not the GM-broadcast encounter location; keeps following projection and rotation, single-deck in iso |
| Player `StatusSection` thumbnail | No | Same: `ship_deck_*` path, single-deck in iso |
| Deckplan editor preview (`MapPreview` local mode, `DeckplanPreviewPane`) | No | Private local view (Phase 34 D-17); passes no `deckStack` |
| `src/components/gm/EncounterPanel.tsx` | No | Not mounted anywhere; out of scope |

`grep deckStack` over `gm/views/BridgeView.tsx`, `domain/dashboard/BridgeView.tsx` and `StatusSection.tsx` finds nothing, and none of them was edited.

## D-22 GM-side collision drop

- `buildGmDeckStack` drops from every ghost deck's rooms any id that appears on more than one deck of the all-decks listing (`collidingRoomIds`). This is the user-approved **interim safeguard** and mirrors the player-path drop in 35-01, so GM and player ghosts match. It is **inert once ids are unique** (D-19 in the repo, plus the manual icarium rename): the set is empty, ghosts keep the same `rooms` reference and the stack has no `collidingRoomIds` key.
- The active deck is never filtered; hidden rooms are otherwise kept (D-07), and no other room filtering exists on the GM path.
- The built stack carries the same set as `DeckStackInput.collidingRoomIds` (omitted when empty) so 35-09 can filter the transient exiting ghost on both paths.
- **Location-wide by recorded choice:** the GM set is computed over the whole listing (tested with two colliding decks far outside the active deck's +/-2 window), because the GM is not a no-leak audience. The player wire list from 35-01 is instead scoped to ids authored on the decks its payload sends (a D-08 / D-17 no-leak measure). In-window ghosts are dropped identically on both paths; the sets can differ only for an exiting previous-active deck whose collision partners are all outside the new window.

## GM data path notes (D-22 clarified, UI loading)

- No new fetch, effect or state: ghosts come from `bundle.allDecks`, which `useLocationMapBundle` already loads and commits with the map.
- The memo is keyed on the committed bundle and the active id is `bundle.mapData.deck_id`, so it changes only when the new deck's map has been fetched and committed, not when the level POST returns or the SSE echo arrives.

## Decisions Made

- Reading the active deck id from the displayed map rather than `activeView.encounter_deck_id` (plan-specified; guarantees the slide starts after the geometry is on screen).
- The RED stub for Task 2 (deviation from "fails on the missing module", see below).

## Deviations from Plan

### Auto-fixed Issues

**1. [Test shape] Inert stub module in the Task 2 RED commit**
- **Found during:** Task 2 RED
- **Issue:** The plan says to confirm the test file fails on the missing module. A load failure is INVALID_RED under the #3770 contract and cannot authorize GREEN.
- **Fix:** Committed the tests together with a stub `gmDeckStack.ts` exporting the three functions with trivial bodies, then replaced it with the real implementation in the GREEN commit.
- **Files modified:** src/components/gm/views/gmDeckStack.ts
- **Commit:** d449fb7 (RED), 4ee3fe3 (GREEN)

**Total deviations:** 1 (test shape only). **Impact:** none on behavior or scope.

Schema Sync: the all-decks response shape is an HTTP API payload, not a YAML file shape, and no file under `docs/schemas/` or `codemaps/` documents the endpoint, so no schema file needed updating.

## Issues Encountered

None.

## Known Stubs

None. (The RED stub was replaced in the GREEN commit.)

## Threat Flags

None. T-35-10 (new `rotation`, `unit_size`, `hull` fields on the public all-decks endpoint) is accepted: decorative geometry already present in the same response's rooms and in the public manifest hull; the endpoint's public reachability is the pre-existing D-17 risk recorded in the 35-01 SUMMARY. No packages were installed (T-35-SC).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- The GM and player renderers now receive the same `deckStack` shape (including `collidingRoomIds`), ready for the deck-switch plumbing (35-07) and keyed layers and slide (35-08, 35-09).
- Remaining human check: visual parity of the GM stack on real hardware (D4 above).

## Self-Check: PASSED

- Files: src/components/gm/views/gmDeckStack.ts, src/components/gm/views/__tests__/gmDeckStack.test.ts, core/views/encounter.py, core/tests/test_deckplan_passthrough.py, src/services/encounterApi.ts, src/components/gm/MapPreview.tsx, src/components/gm/views/EncounterView.tsx all present.
- Commits f1d0728, ef9c80a, d449fb7, 4ee3fe3, 4bdf3b6 are ancestors of HEAD.
- Acceptance criteria re-run: Django passthrough module OK (9 tests); gmDeckStack 13 tests pass; EncounterView.locationChange 15 tests pass; `pnpm exec vitest run src/components/gm` 68 pass; `pnpm run typecheck` clean; greps for the endpoint fields, the `buildGmDeckStack(bundle.allDecks, activeDeckIdOf(bundle.mapData))` call and `deckStack={deckStack}` match; no `deckStack` in the three BRIDGE files; Task 3 commit lists only MapPreview.tsx and EncounterView.tsx.

---
*Phase: 35-stacked-deck-view-with-animated-transitions*
*Completed: 2026-10-29*
