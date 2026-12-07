---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 07
subsystem: ui
tags: [three, geometry-merge, draw-calls, fog-of-war, vitest, tdd]

requires:
  - phase: 39 plan 01
    provides: narrowToActiveDeck (active deck input for the budget test)
  - phase: 39 plan 03
    provides: roomWallGeometry, wallBaseY, wallHeightFor, deckplanFixture helper
  - phase: 39 plan 04
    provides: LOCKED doors amber in styleFor
  - phase: 39 plan 05
    provides: revealState vocabulary (pending reveal, pending hide, retained hiding rooms)
provides:
  - buildEncounterContent, EncounterContent, TransientRoom, DoorAnchor (scene/buildEncounterContent.ts)
  - createNodeGeometryCache, NodeGeometryCache (scene/nodeGeometryCache.ts)
  - mergeBucket, mergeSegmentPositions (scene/generate/mergeParts.ts)
  - countDrawCalls, countContentDrawCalls, DRAW_CALL_BUDGET (scene/drawBudget.ts)
  - nodeGeometryKeyPart exported from buildSceneModel.ts (the only change to that file)
affects: [39-09, 39-10, 39-12, 39-13]

tech-stack:
  added: []
  patterns:
    - "Merge strategy M1: one mesh per style bucket for settled content, own meshes only for rooms mid-animation"
    - "Lazy, memoised per-node geometry cache keyed by geometryKey over (node key part, centre, wall height)"
    - "Fog decided before the merge: a hidden room has no geometry in any bucket (T-39-15)"

key-files:
  created:
    - src/components/domain/ship3d/scene/buildEncounterContent.ts
    - src/components/domain/ship3d/scene/nodeGeometryCache.ts
    - src/components/domain/ship3d/scene/generate/mergeParts.ts
    - src/components/domain/ship3d/scene/drawBudget.ts
    - src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts
    - src/components/domain/ship3d/scene/__tests__/nodeGeometryCache.test.ts
    - src/components/domain/ship3d/scene/__tests__/mergeParts.test.ts
    - src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts
  modified:
    - src/components/domain/ship3d/scene/buildSceneModel.ts

key-decisions:
  - "Merge strategy M1 fits the 150 budget with a wide margin: demeter deck_a (55 rooms, 59 doors) measures 13 draw calls, 31 with six rooms animating; the M2 fallback is not needed on this evidence"
  - "DoorAnchor.position is the door bar centre (gridToWorld X and Z, Y = floorY + DOOR_H / 2), the same point doorBarPlacement uses, so icon and picker agree with the drawn bar; plan 10 lifts the icon by DOOR_H / 2 + 0.2 from it"
  - "A room whose hide has finished (hiding at progress 0) is never drawn, even if passed in; only a hide with progress exactly 1 stays settled. This keeps fog closed if a caller passes a finished entry"
  - "A player room flagged revealed false is skipped even if it reaches model.nodes (defence in depth; the model already filters)"
  - "Merged buckets carry userData { janus_bucket, ghost } so tests and tooling can tell slab, outline, wall, door and ghost buckets apart"
  - "Plate and hull parts are returned beside the root, not inside it; the controller (plan 09) mounts both"

patterns-established:
  - "Scaffold-then-test RED: signature-only module throwing 'not implemented' (or returning 0), so every RED fails on an assertion, never on a missing import"

requirements-completed: [VIEW-03, VIEW-08]

duration: 25min
completed: 2026-12-07
status: complete
commits: 6
plan_head_before: ec44fae4b7d9c45cef43c5d6bb22c5df1bf69381
plan_head_after: c27d162700a7b7ffce966b3b8f8052f9ef930e74
actuals:
  tokens: 21000
  tasks: 3
  commits: 6

coverage:
  - id: D1
    description: "Settled rooms, outlines, walls and door bars merge to one mesh per style bucket, independent of room count"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts#merge count (Test 1)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Demeter deck_a and the largest cronus deck draw within 150 calls, with a floor so a builder that draws nothing cannot pass"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts#demeter deck_a (the largest real deck)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts#cronus (the largest deck)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A hidden room has no geometry in any player bucket; a retained hiding room is held only while its entry runs"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts#fog, player (Test 3, T-39-15)"
        status: pass
    human_judgment: false
  - id: D4
    description: "GM draws hidden rooms as ghost buckets at HIDDEN_ROOM_DIM and never animates or retains"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts#fog, GM (Test 4)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Only mid-animation rooms are their own meshes; pending reveal not drawn, pending hide settled"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts#animation (Test 5)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts#TransientRoom.setProgress (Test 6)"
        status: pass
    human_judgment: false
  - id: D6
    description: "Node geometry is built once and reused; a door status change moves between buckets with no room geometry rebuilt"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/nodeGeometryCache.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts#door status rebuild (Test 9)"
        status: pass
    human_judgment: false
  - id: D7
    description: "Content disposal releases every merged geometry and material once and never the cache-owned geometry"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts#dispose on the real deck"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts#dispose"
        status: pass
    human_judgment: false
---

# Phase 39 Plan 07: Merged Encounter Content and the Draw-Call Budget Summary

**A pure three.js builder merges every settled room slab, outline, wall and door bar into one mesh per style bucket, keeps only animating rooms as their own meshes, reuses per-node geometry through a cache, and a test holds the real demeter deck_a (55 rooms, 59 doors) to 13 draw calls against a budget of 150.**

## Performance

- **Duration:** about 25 min
- **Tasks:** 3 (each RED then GREEN), 6 commits
- **Files:** 8 created, 1 modified (one word)

## Accomplishments

- **Cache and merge helper (task 1).** `createNodeGeometryCache` memoises slab, outline, baked wall, local wall and the already-placed door bar per `geometryKey` over `{ nodeGeometryKeyPart, centre, wallHeight }`; slots are lazy, `prune(liveKeys)` and `dispose()` release each geometry once, and a released entry builds nothing further so a stale reference cannot leak. `mergeBucket` normalises copies (non-indexed, common attributes only, no groups), skips empty inputs, and always returns a new geometry. `nodeGeometryKeyPart` is now exported; that is the whole diff to `buildSceneModel.ts`.
- **Builder (task 2).** `buildEncounterContent` buckets by resolved `styleFor` tuple (colour, fill, edge, dim). Fog is applied before any geometry is merged (player: model rooms plus retained rooms only while their entry runs; GM: ghost buckets at 0.22, never animated). Doors bucket by status colour and report a `DoorAnchor` each. Plates and hull go through the unchanged Phase 38 `buildParts` and `applyNodeStyles`.
- **Budget (task 3).** `countDrawCalls` mirrors three's submission (visible chain, vertices, material-array groups). Measured on real data:

| Deck | Viewer | Rooms | Doors | Buckets | Draw calls |
| ---- | ------ | ----- | ----- | ------- | ---------- |
| demeter deck_a | GM | 55 | 59 | 5 | 13 |
| demeter deck_a | player, all revealed | 55 | 59 | 5 | 13 |
| demeter deck_a | player, 6 rooms animating | 55 | 59 | 5 | 31 |
| cronus largest (25 rooms, 31 doors) | GM and player | 25 | 31 | 9 | 21 |

  The budget is 150 and the headroom is large, so plan 10 has about 120 calls for overlays and M2 (per-vertex room index) is not warranted by this evidence. The plan 13 touch-device hitch check remains the only M2 trigger.

## Task Commits

1. **Task 1 RED** `687d0e2` test: cache and merge tests on throwing scaffolds (24 failing)
2. **Task 1 GREEN** `97cb3dd` feat: cache, merge helper, `nodeGeometryKeyPart` export
3. **Task 2 RED** `a9833b4` test: builder tests on a throwing scaffold (30 failing)
4. **Task 2 GREEN** `af3f7fb` feat: `buildEncounterContent`
5. **Task 3 RED** `d08f450` test: budget tests on a counter scaffold returning 0 (8 failing)
6. **Task 3 GREEN** `c27d162` feat: `drawBudget`

## Mutation checks (recorded as the plan requires)

- **Fog (task 2, Test 3):** adding a hidden room (revealed true) to the player model nodes turned "has no vertex inside the footprint of a room that is not in the model" red (`expected 68 to be +0`). Reverted.
- **Budget (task 3):** making every room and door its own bucket (one mesh per room) turned three demeter tests red (`demeter deck_a GM draw calls 172: expected 172 to be less than or equal to 150`). Reverted.

## TDD Gate Compliance

Each task has a RED commit (tests only, against a scaffold that throws or returns 0, so every failure is on an assertion or a thrown scaffold error, never an import fault) followed by a GREEN commit. No REFACTOR commits. `gsd-tools check tdd-red-evidence` was not run: the plan type is `execute` (not `tdd`) and the earlier plans of this phase found the checker rejects Vitest reporter output with multi-line diffs; the RED evidence here is the semantic check above (24, 30 and 8 failing tests, listed by the run output before each GREEN).

## Decisions Made

See `key-decisions`. Two worth highlighting for downstream plans:

- `DoorAnchor.position` is the bar centre (Y = floorY + DOOR_H / 2). Plan 10 adds `DOOR_H / 2 + 0.2` for the icon, which lands 0.2 above the bar top.
- `EncounterContent.plateParts` and each `TransientRoom.group` are NOT children of `content.root`. The controller (plan 09) must mount root, the transient groups and the plate parts; `countContentDrawCalls` sums all three.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** startup
- **Issue:** HEAD was an ancestor of the expected base with no commits of its own, and `node_modules` was missing.
- **Fix:** `git merge --ff-only ec44fae` (no reset) and a symlink to the main checkout's gitignored `node_modules`. Nothing installed.
- **Committed in:** none (no tracked change)

**2. [Rule 2 - Missing critical] Finished hide never drawn; hidden-flag room skipped for a player**
- **Found during:** task 2 design (fog contract)
- **Issue:** the plan lists "a finished entry means settled", which for a hide entry at progress 0 would draw a room the viewer must no longer see (T-39-15), and a player room flagged `revealed: false` that slipped into `model.nodes` would be merged irrecoverably.
- **Fix:** hiding at progress 0 is not drawn; a player room with `revealed: false` is skipped; a retained room with no animating entry is not drawn. Each is a test.
- **Files modified:** buildEncounterContent.ts
- **Commit:** `af3f7fb`

**3. Plan item not applicable: `mergeSegmentPositions` takes position arrays**
- The builder reads each cached outline's `position.array` (a `Float32Array`) and merges those; this is the signature the plan names, nothing changed. Noted only because the outline geometry itself is not merged through `mergeBucket`.

---

**Total deviations:** 2 auto-fixes (one blocking, one fog hardening), 0 scope changes.

## Issues Encountered

None beyond the above. `pnpm vitest run src/components/domain/ship3d` is 37 files and 684 tests, all passing; `pnpm run typecheck` is clean. The Phase 38 `buildParts`, `buildSceneModel` and `geometryKey` tests are unchanged and pass.

## Known Stubs

None.

## Threat Flags

None. T-39-15 is mitigated and tested (above). T-39-16: one bucket per distinct style tuple, `prune(liveKeys)` available to the controller, and the 150 test on the largest real decks (13 and 21 measured). T-39-SC: no dependency added (`mergeGeometries` ships in the installed three).

## Notes for downstream plans

- Plan 09's controller must call `cache.prune(...)` with `cache.keyOf(node, centre, wallHeight)` for each live node after a rebuild; the cache never prunes on its own.
- Wall fill assumption (room fill times 1.5, capped at 0.6) and "doors switch with their room instantly" are recorded here for plan 13's PARITY entries.
- `knip.json` exists: the new exports are unused until plans 09 and 10 land, so a knip run may flag them in the interim.

## Self-Check: PASSED

All eight created files exist; commits 687d0e2, 97cb3dd, a9833b4, af3f7fb, d08f450 and c27d162 are ancestors of HEAD; `git diff` of `buildSceneModel.ts` against the base is the single `export` keyword.
