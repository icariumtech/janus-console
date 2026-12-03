---
phase: 38-scene-contract-and-3d-generation
plan: 10
subsystem: ui
tags: [typescript, scene-model, fault-gate, fog-of-war, hull-shell, deck-plate, vitest, tdd]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 03 tracer model and fail-closed flag branch, plan 04 model_settings payload, plan 05 rotation rule and shared fault copy, plan 07 hull, plate and shape generators
provides:
  - sceneFault.ts (sceneFault and sceneFaultDetails, the 3D fault gate over stamped flags plus the 2D rotation and door checks)
  - buildSceneModel.ts completed (deck plates, hull shells, stack height, shared rotation, fault gate, key over every geometry field)
  - sceneInput.ts (SceneInput with decks, sharedHull and hullDecks; playerSceneInput over ghosts and deck_hulls; gmSceneInput over the all-decks listing)
  - typed doors on DeckWithRooms and model_settings on AllDecksResponse
  - D-16 amendment in the UI-SPEC (Deck plate line and E5 row)
affects: [38-11 generated-ship renderer, 38-12 surfaces and GM toggle removal, 38-13 phase gate and codemaps, 39 phone budget merge]

actuals:
  tokens: 18300
  tasks: 3
  commits: 6

plan_head_before: a18368c92135d029f3ee034709e1057dc4290510
plan_head_after: 076f7bd9d581b9dbe87d161f8679c8569ff4a78d

tech-stack:
  added: []
  patterns:
    - "One fault gate for every 3D path: stamped flags on the decks held OR the same local rotation and door checks as 2D over every known deck"
    - "Player model omits hidden geometry everywhere: no room node, no door node, no plate outline, no hidden id in a door's rooms value"
    - "Stack levels always come from the location-wide manifest list so player and GM stacks align"

key-files:
  created:
    - src/components/domain/ship3d/scene/sceneFault.ts
    - src/components/domain/ship3d/scene/__tests__/sceneFault.test.ts
    - src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts
    - src/components/domain/ship3d/scene/__tests__/sceneInput.test.ts
    - src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts
  modified:
    - src/components/domain/ship3d/scene/buildSceneModel.ts
    - src/components/domain/ship3d/scene/sceneInput.ts
    - src/components/domain/ship3d/scene/__tests__/tracer.test.ts
    - src/services/encounterApi.ts
    - .planning/phases/38-scene-contract-and-3d-generation/38-UI-SPEC.md

key-decisions:
  - "SceneInput holds decks: SceneDeckInput[] (current deck, then adjacent ghosts) plus hullDecks and sharedHull, replacing the plan 03 single deck and hull fields, so the fault gate sees every deck of the location"
  - "The known-deck list for the rotation check follows the 2D wrapper: the hull list (whole location) first, a held deck's own rotation wins, extra held decks are inserted by level, de-duplicated by string id"
  - "A player's door userData.rooms lists only revealed room ids, so a door shared with a hidden room never names it; the GM keeps the full list. Door ids are authored and pass through unchanged"
  - "A deck plate is one node per deck whose outlines are the concatenated roomOutlines of revealed rooms (player) or all rooms (GM); a deck with no outline has no plate (D-16)"
  - "stackHeight is 0 for a model with zero nodes from a fault, null centre or no decks; otherwise (maxLevel - lowestLevel + 1) * deckSpacing from the level list"
  - "gmSceneInput also accepts the listing's room_visibility so a GM model flags hidden rooms with revealed false"
  - "D-09's about 290 and about 320 are draw calls (two per room or door node), not node counts: real GM node counts are 143 (demeter) and 167 (cronus), pinned in the test, with the draw-call estimate asserted in the 270 to 330 band"

patterns-established:
  - "Node vocabulary extended: deck_floor and hull nodes carry outlines (grid-space rings), hull also y0 and y1; both are revealed true because they never carry fog"
  - "Model key covers geometry-defining fields, centre, spacing, rotation and stack height, never revealed or door status"

requirements-completed: []

coverage:
  - id: D1
    description: "3D fault gate: stamped rotation or door flag on the held decks, a mixed or invalid rotation over every known deck, and a Phase 37 door structure error each give zero nodes and a fault marker; a one-deck payload cannot fail open; GM lines are the shared 2D copy"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneFault.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts#fault gate"
        status: pass
    human_judgment: false
  - id: D2
    description: "Viewer-aware model: a player model names and draws no hidden room, door, plate outline or hidden id in a door's rooms value; the GM keeps everything flagged revealed false; plate from revealed rooms only and omitted when nothing is revealed"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts#player viewer: nothing hidden is named or drawn (D-16)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts#builds fewer nodes for a player with half the rooms hidden, and never names a hidden room"
        status: pass
    human_judgment: false
  - id: D3
    description: "Stacked decks and hull shells: floor Y from the location-wide level list, shell wall from the deck floor to the next distinct level (top deck by spacing), stackHeight (maxLevel - lowestLevel + 1) * spacing, no hull node for a map with no hull polygons"
    requirement: "GEN-04"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildSceneModel.test.ts#deck stack and hull shells (D-05)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Player and GM adapters: current deck plus ghosts and deck_hulls, one-deck hull from current_deck.hull plus manifest.hull, absent keys build zero nodes, GM listing with doors and model_settings, typed encounterApi fields"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/sceneInput.test.ts"
        status: pass
    human_judgment: false
  - id: D5
    description: "Real-ship node counts measured and pinned: demeter 143 and cronus 167 nodes equal an independent tally of rooms, drawn doors, plates and shells; the D-09 draw-call estimate lands in 270 to 330 for both"
    requirement: "GEN-04"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts"
        status: pass
    human_judgment: false
  - id: D6
    description: "UI-SPEC Deck plate line and E5 row record that a player's plate is the revealed-room footprint and is not drawn when nothing is revealed"
    requirement: "GEN-04"
    verification: []
    human_judgment: true
    rationale: "A copy amendment to a design document; a human reads it in review."

duration: 13min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 10: Viewer-aware scene model, fault gate and input adapters Summary

**Pure scene model completed with a fail-closed 3D fault gate (stamped flags plus the 2D rotation and door checks), per-deck plates and stacked hull shells, a player model that names no hidden room anywhere, and tested player and GM adapters with node counts measured on demeter (143) and cronus (167).**

## Performance

- **Duration:** about 13 min
- **Completed:** 2026-12-03T19:59:58Z
- **Tasks:** 3 (all TDD)
- **Files modified:** 10 (5 created, 5 modified)

## Accomplishments

- `sceneFault` closes the gate on the loader-stamped flags of the decks the viewer holds (so a one-deck player payload with no `deck_hulls` cannot fail open) and on the same rotation rule and Phase 37 door validator the 2D map uses, over every known deck. `sceneFaultDetails` composes the GM lines through the shared `deckplanFaultDetails`, matching the golden rotation vector lines exactly.
- `buildSceneModel` now emits rooms, doors, one `deck_floor` plate per deck and one `hull` shell per hull deck. Decks stack from the location-wide level list; shells rise to the next distinct level; `stackHeight`, `rotationDeg` (the shared validated rotation) and the content key cover the new nodes. A player's plate is the union of revealed rooms only and is absent when nothing on the deck is revealed (D-16).
- `playerSceneInput` reads the current deck, adjacent ghosts (geometry only, no names, no doors), every shell from `deck_hulls`, or `current_deck.hull` plus `manifest.hull` on a one-deck map. `gmSceneInput` reads the all-decks listing (rooms, doors, hulls, `model_settings`, `room_visibility`). `DeckWithRooms.doors` and `AllDecksResponse.model_settings` are typed.
- Real ships: demeter builds 143 GM nodes (70 rooms, 69 drawn doors, 2 plates, 2 shells) and cronus 167 (76, 83, 4, 4); both agree with an independent tally that computes the ship centre with `roomBBoxGrid` over every room and the merged hulls.

## Task Commits

1. **Task 1 RED:** `bb7b9c9` test(38-10): add failing tests for the 3D fault gate
2. **Task 1 GREEN:** `c63da70` feat(38-10): add the 3D fault gate over stamped flags and the 2D checks
3. **Task 2 RED:** `4ec1b6a` test(38-10): add failing tests for the viewer-aware scene model
4. **Task 2 GREEN:** `d19bfb8` feat(38-10): complete the viewer-aware scene model with plates, shells and the fault gate
5. **Task 3 RED:** `c447380` test(38-10): add failing tests for the scene input adapters and real-ship node counts
6. **Task 3 GREEN:** `076f7bd` feat(38-10): add the player and GM scene input adapters and pin real-ship node counts

No REFACTOR commits were needed.

## TDD Gate Compliance

- **Task 1 RED:** stub `sceneFault` returned null. Target `reports a rotation fault from faultFlags.rotation alone` failed on a scalar assertion (`fault?.rotation` undefined instead of true); `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` (tap-flat single-target run; the first attempt with an object `toEqual` was rejected as malformed TAP, so the target assertion was made scalar). Semantic assessment: the target ran and failed on the planned assertion for the intended reason (no implementation).
- **Task 2 RED:** new node types and `stackHeight: 0` stubs on the plan 03 model; 18 of 28 tests failed. Target `has a stack height of one spacing for a single-deck map` failed on the stack height; `RED_EVIDENCE_OK`.
- **Task 3 RED:** stub `gmSceneInput`, plan 03 player adapter. Target `demeter node count stays inside the D-09 estimate` failed with 0 nodes below the floor; `RED_EVIDENCE_OK`.
- **GREEN:** all three GREEN commits pass their tests; after the last one the full suite is 59 files and 1464 tests green, typecheck exits 0 and `pnpm run build` succeeds. Evidence records are under the ignored `.gsd/tdd-evidence/38-10/`.
- **Tracer gate (auto mode):** the plan 03 tracer test was re-run after Task 2 and passes (see the deviation for the two count updates).

## Files Created/Modified

- `src/components/domain/ship3d/scene/sceneFault.ts` - the fault gate and its GM lines
- `src/components/domain/ship3d/scene/buildSceneModel.ts` - plates, shells, stack height, rotation, gate, key
- `src/components/domain/ship3d/scene/sceneInput.ts` - SceneInput shape, `playerSceneInput`, `gmSceneInput`
- `src/services/encounterApi.ts` - typed `doors` and `model_settings` (`ModelSettingsPayload`)
- `.planning/phases/38-scene-contract-and-3d-generation/38-UI-SPEC.md` - D-16 Deck plate line and E5 row
- Tests: `sceneFault.test.ts` (20), `buildSceneModel.test.ts` (28), `sceneInput.test.ts` (20), `nodeCount.test.ts` (10), and two count updates in `tracer.test.ts`

## Decisions Made

See `key-decisions` above. Seams for plan 11: the renderer reads `deck_floor` nodes' `outlines` with `deckPlateGeometry` and `hull` nodes' `outlines`, `y0` and `y1` with `hullShellGeometry`; `model.fault` plus `sceneFaultDetails(input)` is what `Ship3DView` shows; `stackHeight` feeds the Bounds fit.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] D-09's node-count band was a draw-call figure**
- **Found during:** Task 3 (nodeCount test)
- **Issue:** the plan asserts real-ship node counts of 270 to 330. The research behind D-09 counts two draw calls per room or door node (70 rooms and 70 doors, times 2 = 280, plus plates and shells), so the model's node counts are about half: demeter 143, cronus 167. A node-count band of 270 to 330 can never hold.
- **Fix:** pinned the measured node counts (143 and 167, equal to an independent tally) and asserted the D-09 arithmetic as a draw-call estimate (two per room or door node, one per plate or shell): demeter 281 and cronus 326, both inside 270 to 330.
- **Files modified:** `src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts`
- **Committed in:** `076f7bd`

**2. [Rule 2 - Missing Critical] A door shared with a hidden room named it**
- **Found during:** Task 2 (player no-leak test)
- **Issue:** the plan 03 model put every room id of a door in `userData.rooms`, so a revealed door between a revealed room and a hidden one carried the hidden room's id in a player model, against T-38-17 and the D-16 truth that no value names a hidden room.
- **Fix:** for a player, `rooms` lists only the revealed ids (visibility is still true, since at least one remains); the GM keeps the full list. Door ids are authored data and pass through unchanged, so a door id that embeds a room id (for example `command_center_door_1`) still reads as authored; this is not filtered.
- **Files modified:** `src/components/domain/ship3d/scene/buildSceneModel.ts`
- **Committed in:** `d19bfb8`

**3. [Rule 1 - Bug] Plan 03 tracer counts include the new plate**
- **Found during:** Task 2
- **Issue:** two tracer assertions expected 10 nodes for base_alpha; the completed model also emits the deck plate, so the total is 11 (5 rooms, 5 doors, 1 plate; the fixture has no hull polygons so no shell).
- **Fix:** updated those two expected totals to 11. Every other tracer assertion is untouched and passes.
- **Files modified:** `src/components/domain/ship3d/scene/__tests__/tracer.test.ts`
- **Committed in:** `d19bfb8`

**4. [Rule 3 - Blocking] The RED commit of Task 3 carried one type error**
- **Found during:** Task 3 (a typecheck failure was not gating the chained commit)
- **Issue:** `c447380` committed `sceneInput.test.ts` with an untyped hull constant, so `tsc` failed on that one commit.
- **Fix:** annotated the constants as `HullDef` in the GREEN commit; typecheck is clean at HEAD and at every other commit.
- **Files modified:** `src/components/domain/ship3d/scene/__tests__/sceneInput.test.ts`
- **Committed in:** `076f7bd`

---

**Total deviations:** 4 auto-fixed (2 bug, 1 missing critical, 1 blocking)
**Impact on plan:** all four were needed for correctness; no scope creep. The first records a plan-text error that later plans and the Phase 39 budget note should read as draw calls.

## Issues Encountered

- Vitest's TAP output for failures with multi-line object diffs is rejected by the RED classifier as malformed; the target assertions used for evidence are scalar.
- `.venv/bin/ruff` is not installed and this plan changes TypeScript only, so ruff was skipped. `jq` is not installed; the `requirements.ready-ids` JSON was read directly.

## Known Stubs

None. The only stubs were the temporary RED stubs, all replaced in the GREEN commits.

## Threat Flags

None. T-38-17 (player model names no hidden room, with the door `rooms` fix above, asserted on the serialized model for synthetic ships and for demeter and cronus with half the rooms hidden), T-38-30 (the gate reads stamped flags and runs the local rotation and door checks, tested for one-deck player payloads with each flag and for a GM listing with mixed rotation and a door error) and T-38-SC (no package installed) are mitigated.

## User Setup Required

None - no external service configuration required.

## Requirements

GEN-01, GEN-02 and GEN-04 are shared with plans 11 to 13 that have no SUMMARY yet, so `requirements.ready-ids` returned none of them as ready and none is marked complete here.

## Next Phase Readiness

- Ready for plan 11 (generated-ship renderer and `Ship3DView`): the model, fault marker, GM detail lines and `stackHeight` are all available headless.
- Note for plan 11 and 13: the on-device fit of the whole stack on screen is a human check; the headless assertion is the stack height only.
- Note for Phase 39: D-09's 290 and 320 are draw calls; the model has 143 and 167 nodes on demeter and cronus.

## Self-Check: PASSED

All 5 created files exist; commits bb7b9c9, c63da70, 4ec1b6a, d19bfb8, c447380 and 076f7bd are ancestors of HEAD.

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
