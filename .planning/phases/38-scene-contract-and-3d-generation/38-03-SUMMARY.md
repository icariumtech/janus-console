---
phase: 38-scene-contract-and-3d-generation
plan: 03
subsystem: ui
tags: [typescript, three, scene-contract, vitest, tracer, tdd, fog-of-war, fail-closed]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 01 committed base_alpha payload fixture and server grid_center
provides:
  - src/components/domain/ship3d/scene/contract.ts (grid-to-world, deck floor height, layer constants, deck spacing resolver, node vocabulary, re-exported door statuses)
  - sceneInput.ts (SceneInput types and the player adapter that reads grid_center, accents and the loader-stamped fault flags from current_deck)
  - buildSceneModel.ts (pure viewer-aware model with fog omission, GM flagging, fail-closed fault and null-centre handling, content key)
  - geometryKey.ts (canonical JSON plus cyrb53, no Web Crypto)
  - generate/rooms.ts (roomSlabGeometry and roomOutlineSegments for rect-composed rooms)
affects: [38-07 shape, plate and hull generators, 38-08 door bars and goldens, 38-10 viewer-aware model and adapters, 38-11 generated-ship renderer]

actuals:
  tokens: 10400
  tasks: 2
  commits: 4

plan_head_before: f43897b9ed5e222d4b936c68a752a09660bbf355
plan_head_after: 4b87460f84e7462c7a1cf02e9452c636c2f85324

tech-stack:
  added: []
  patterns:
    - "Pure scene layer with no WebGL: model and generators are tested headless against the committed server fixture"
    - "Fail-closed fault gate read from the deck the viewer holds, so a one-deck payload cannot fail open"
    - "Explicit line segments for outlines (merged collinear unit edges), never EdgesGeometry"
    - "Content key from canonical sorted-key JSON and a 53-bit string hash, with a source scan forbidding Web Crypto"

key-files:
  created:
    - src/components/domain/ship3d/scene/contract.ts
    - src/components/domain/ship3d/scene/sceneInput.ts
    - src/components/domain/ship3d/scene/buildSceneModel.ts
    - src/components/domain/ship3d/scene/geometryKey.ts
    - src/components/domain/ship3d/scene/generate/rooms.ts
    - src/components/domain/ship3d/scene/__tests__/tracer.test.ts
    - src/components/domain/ship3d/scene/__tests__/geometryKey.test.ts
  modified: []

key-decisions:
  - "Room visibility is read from map.room_visibility into SceneInput.roomVisibility; Viewer is only {kind: 'player' | 'gm'}, so the fog rule is the existing isRevealed rule and the adapter, not the viewer, owns the data"
  - "The fault gate applies to every viewer kind, not just players: a stamped flag always yields zero nodes plus a fault marker (fail closed); plan 10 adds the local checks and GM detail lines"
  - "A null deck_spacing is not 'absent': only undefined is silent, every other bad value warns once and falls back to 3.2"
  - "Door nodes carry status as a field (colour input) but it is excluded from the model key along with revealed, so fog or a status change never rebuilds geometry"
  - "roomOutlineSegments merges collinear unit edges into maximal segments (4 for a plain rect) and draws a chamfered rect from its own polygon edges"

patterns-established:
  - "Model nodes carry the glb userData vocabulary (janus_type, room_id, door_id, rooms, door_type, accent, deck_id) so styleFor, roomsOf and isRevealed work unchanged"
  - "Slab recipe: shape local y = -(world Z), ExtrudeGeometry depth ROOM_T, rotateX(-90 degrees), translate to floorY"

requirements-completed: [GEN-01, GEN-02]

coverage:
  - id: D1
    description: "Scene contract: grid to world, deck floor height, layer constants, deck spacing resolver, ship-root rotation sign, door statuses re-exported from the one TypeScript list"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/tracer.test.ts#contract transforms, resolveDeckSpacing"
        status: pass
    human_judgment: false
  - id: D2
    description: "Viewer-aware scene model from the committed base_alpha payload: 5 rooms and 5 doors, player fog omission, GM flagged nodes, accent only on its own room, geometry-only room nodes"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/tracer.test.ts#player scene model from the base_alpha payload"
        status: pass
    human_judgment: false
  - id: D3
    description: "Fail-closed fault flags (rotation, door) from current_deck give zero nodes and a fault marker with no deck_hulls; null grid_center or missing model_settings gives zero nodes and no fault"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/tracer.test.ts#fail-closed fault flags and missing centre"
        status: pass
    human_judgment: false
  - id: D4
    description: "geometryKey is order-independent, sensitive to a 1e-9 change, stable across parses, at most 14 hex characters, and no ship3d source line calls the Web Crypto digest"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/geometryKey.test.ts"
        status: pass
    human_judgment: false
  - id: D5
    description: "Room slab at the grid bounds minus the ship centre (command_center X -9.5 to -3.5, Z -6 to -2, Y 0 to 0.12), two-rect and chamfered footprints, outline segments with the shared edge removed"
    requirement: "GEN-01"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/tracer.test.ts#room slab geometry, room outline segments"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 03: Client scene contract and model tracer Summary

**Pure client scene layer (contract, player adapter, viewer-aware model, cyrb53 content key, room slab and outline geometry) driven end to end from the committed base_alpha server fixture, headless, with a fail-closed structural-fault gate.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-03T17:37:55Z
- **Completed:** 2026-12-03T17:42:02Z
- **Tasks:** 2 (1 tracer, 1 auto, both TDD)
- **Files modified:** 7 (all created)

## Accomplishments

- `contract.ts` owns `gridToWorld` (X = x - cx, Z = y - cy), `deckFloorY`, `shipRootRotationY` (negated degrees), the layer thicknesses (`FLOOR_T` 0.08, `ROOM_T` 0.12, `DOOR_H` 0.3, `DOOR_T` 0.35), `CIRCLE_SEGMENTS` 48, the node vocabulary, and `resolveDeckSpacing` (3.2 silently for undefined, 3.2 plus exactly one warn for 0, negative, NaN, Infinity, boolean, string). The door-status list is a re-export of `DOOR_STATUSES`, never a copy.
- `playerSceneInput` reads `model_settings` (`grid_center`, `deck_spacing`, `accents`), `manifest` levels and hull, `map.room_visibility`, and the loader-stamped `rotation_structure_fault` and `door_structure_fault` from `current_deck`. `buildSceneModel` returns zero nodes with a fault marker on either flag (no `deck_hulls` needed), zero nodes with `fault: null` on a null centre, and otherwise 5 room and 5 door nodes for base_alpha.
- Player view drops a hidden room and a door whose rooms are all hidden (T-38-02); the GM view keeps them with `revealed: false`. Room nodes carry geometry fields only, and the accent appears only on that room's node; the raw accents mapping never enters the model.
- `roomSlabGeometry` puts the command_center slab at X -9.5 to -3.5, Z -6 to -2, Y 0 to 0.12; `roomOutlineSegments` returns 4 segments for a plain rect and removes the edge shared by touching rects.

## Task Commits

1. **Task 1 (tracer) RED:** `14d52c9` test(38-03): add failing tracer test for base_alpha scene model
2. **Task 1 (tracer) GREEN:** `b1e6784` feat(38-03): build viewer-aware scene model from the base_alpha payload
3. **Task 2 RED:** `3a3abcb` test(38-03): add failing room slab and outline tests, geometryKey properties
4. **Task 2 GREEN:** `4b87460` feat(38-03): room slab and outline geometry for rect rooms

No REFACTOR commits were needed.

## TDD Gate Compliance

- **Task 1 RED:** stubs for contract, input, model and key were committed with the test so it fails on assertions, not on import. Target `has one room node per room and one door node per drawn door` failed with the stub model's zero nodes (expected 5). `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` using a `tap-flat` report of the single target run (`-t`), because vitest's multi-line `actual:` blocks from array and object diffs make a whole-file TAP report unparsable. Semantic assessment: the target ran and failed on the planned assertion for the intended reason (no implementation).
- **Task 1 GREEN:** 22 tests pass; typecheck exits 0. **Tracer gate:** auto mode active, the tracer `<verify>` was re-run end to end after the GREEN commit and passed; expansion was not blocked.
- **Task 2 RED:** stub `generate/rooms.ts` returned an empty geometry. Target `room slab geometry > puts the command_center slab at the grid bounds minus the ship centre` failed on the bounding box (min.x was Infinity); `RED_EVIDENCE_OK`. The geometryKey property tests passed immediately because Task 1 already implemented the key, as the plan anticipated.
- **Task 2 GREEN:** 37 tests across the two files pass; full suite 1160 tests pass; typecheck exits 0.

## Files Created/Modified

- `src/components/domain/ship3d/scene/contract.ts` - constants, transforms, vocabulary, deck spacing resolver
- `src/components/domain/ship3d/scene/sceneInput.ts` - SceneInput types, Viewer, and the player adapter with fault flags
- `src/components/domain/ship3d/scene/buildSceneModel.ts` - viewer-aware pure model and node types
- `src/components/domain/ship3d/scene/geometryKey.ts` - canonical JSON plus cyrb53 content key
- `src/components/domain/ship3d/scene/generate/rooms.ts` - slab and outline geometry for rect rooms
- `src/components/domain/ship3d/scene/__tests__/tracer.test.ts` - end-to-end tracer over the committed fixture (28 tests)
- `src/components/domain/ship3d/scene/__tests__/geometryKey.test.ts` - key properties and the Web Crypto source scan (9 tests)

## Decisions Made

See `key-decisions` above. Seams the later plans extend: `SceneInput.hull` is read but unused until plan 07; `rotationDeg` is the deck's finite rotation or 0 until plan 10 swaps in the shared validated rotation; `roomSlabGeometry` and `roomOutlineSegments` return an empty geometry for rooms with no rects until plan 07 adds polygon, hole and circle shapes.

## Deviations from Plan

None - plan executed exactly as written. Small choices inside the plan's latitude: the RED stubs (so tests fail on assertions), the `tap-flat` single-target evidence run, and `SceneInput.roomVisibility` plus a minimal `Viewer = {kind}` for the fog data path (the plan names `Viewer` and the `isRevealed` rule without fixing where the visibility map lives).

## Issues Encountered

- Vitest's TAP output for failures with multi-line `actual` diffs is rejected by the RED classifier as non-TAP data. Resolved by running only the target test with `tap-flat` and by keeping the target assertions scalar.
- `.venv/bin/ruff` is not installed, so ruff was skipped; this plan changes TypeScript only.

## Known Stubs

None. The only stubs were the temporary RED stubs, all replaced in the GREEN commits.

## Threat Flags

None. The plan's `<threat_model>` items are mitigated: T-38-02 (hidden rooms and doors omitted for players, asserted by the node-set test), T-38-25 (fault flags read from `current_deck`, zero nodes plus marker, asserted with no `deck_hulls`), T-38-SC (no package installed).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Ready for plan 04 (model_settings payload and schema doc) and the later client plans (07, 08, 10, 11), which extend the model and generators without changing their signatures.
- Note for plan 10: the TypeScript `GridEncounterMapData` type does not yet declare `rotation_structure_fault`; `playerSceneInput` reads it from the untyped payload.

## Self-Check: PASSED

All 7 created files exist; commits 14d52c9, b1e6784, 3a3abcb and 4b87460 are ancestors of HEAD.

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
