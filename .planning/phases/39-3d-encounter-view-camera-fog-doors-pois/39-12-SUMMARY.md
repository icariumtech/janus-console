---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 12
subsystem: ui
tags: [react-three-fiber, composition, selection-store, memoisation, fog-of-war, vitest, encounter-view]
requires:
  - phase: 39-3d-encounter-view-camera-fog-doors-pois
    provides: "CameraRig and phoneBudget (01, 08), EncounterScene (09), EncounterOverlays (10), PoiCard, DoorMenu, ViewControls (11), ScenePicker and RoomLabelLayer (14), selection store, AnchorTracker, EncounterOverlayUi, show3DEncounter and buildableOf (15), playerOverlayInput (04)"
provides:
  - "EncounterHologram: the composed player 3D encounter display (ship3d/EncounterHologram.tsx)"
  - "Ship3DView encounter branch routed to EncounterHologram; EncounterSurface extended with overlay, ventsVisible, mapIdentity and the four optional GM callbacks"
  - "Player EncounterView on show3DEncounter with the wire orientation, active deck, vents flag and a current_deck overlay input"
affects: [39-13, phase-40, phase-47]
actuals:
  tokens: 17000
  tasks: 2
  commits: 4
plan_head_before: b9506a07304f423d65c3bb9a37c68a45e2c76ae8
plan_head_after: 6d00474293a077c4e35430bfc20a94c15520fae3
commits: 4
tech-stack:
  added: []
  patterns:
    - "Everything that changes with a tap lives outside the Canvas children: a selection store feeds the DOM overlay and one small leaf tracker, and the POI and door lookups reach the overlay UI through an external store"
    - "EncounterCanvasContent is a separately memoised subtree with its own content comparator, independent of who owns the Canvas"
    - "A control, a door anchor for the picker and the door selection itself exist only when the surface carries onDoorStatusChange (one boolean, three gates)"
key-files:
  created:
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx
  modified:
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
    - src/components/domain/encounter/EncounterView.tsx
    - src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx
key-decisions:
  - "The lookups (drawn POI anchors, door anchors) are an external store read with useSyncExternalStore by the DOM overlay host and by two canvas leaves, so a POI rebuild or a tap never re-renders EncounterCanvasContent"
  - "One flag, doorsAllowed = (onDoorStatusChange supplied), drives the selection store, the picker's allowDoorPick and the door anchors handed to the picker (an empty list on the player surface), so a door is not even a pick candidate"
  - "emptyState for a player means no room node in the narrowed model (not no node at all), so a hull-only model with nothing revealed still shows NO SCHEMATIC REVEALED; a model with zero nodes qualifies as the plan requires"
  - "Ship3DView keeps the encounter surface for a deck that has rooms and a usable centre even when the model holds no node; a deck with no rooms, or no centre, still renders nothing (the safety net)"
  - "The EncounterSurface gained an optional mapIdentity (the player EncounterView passes the location slug) so the reveal hook's map-switch guard is not tied to model.key, which changes on every reveal and would suppress the animation"
  - "No hold was added for the known one-render lag of the reveal hook: holding the old model would draw a hidden room with no running entry, which the fog rule forbids"
patterns-established:
  - "Mocked-canvas composition test: each R3F child is mocked to record its props in a hoisted object, so a render count of the scene mock proves the memo rule"
requirements-completed: [VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-08, DET-04]
coverage:
  - id: D1
    description: "The encounter branch composes the phone-profile canvas, rig, scene, overlays, picker, labels and DOM overlay UI in one EncounterHologram behind the existing encounter prop"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: the canvas, the rig and the overlay slot (Test 1)"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#renders the encounter hologram instead of the generated ship when `encounter` is set (Test 1)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Opening and closing a POI card, moving the anchor and clearing the selection never re-render the Canvas children (bloom pass not rebuilt); equal props with new object identities do not either"
    requirement: VIEW-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: the canvas children keep their identity (Test 3, Phase 38 memo rule)"
        status: pass
    human_judgment: false
  - id: D3
    description: "A player surface has no door write path: store refuses door selections, picker gets allowDoorPick false and no door anchors, the overlay UI gets none of the four GM callbacks; the player EncounterView never passes one"
    requirement: VIEW-04
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#EncounterHologram: a player surface has no write path (Test 2, T-39-26)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx#passes no GM callback, for a player or for a GM-flagged view (T-39-26)"
        status: pass
    human_judgment: false
  - id: D4
    description: "A player with no revealed room on a deck with rooms gets the empty canvas and the empty state, never a blank screen or the 2D map; a deck with no rooms or no centre keeps its fallback"
    requirement: VIEW-03
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#a player with nothing revealed on the active deck (Test 2, VIEW-03 empty state)"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx#keeps the 3D surface when nothing is revealed and there is no hull: the empty state, not the 2D map"
        status: pass
    human_judgment: false
  - id: D5
    description: "The Phase 38 fault gate (judged on every deck before narrowing), the glb path, the dev-switch-off 2D map and the zero-deck, no-centre and malformed-polygon fallbacks are unchanged"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#judges the fault gate on every deck before narrowing: a flag stamped on the neighbour deck still wins"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx#a malformed room polygon (WR-05)"
        status: pass
    human_judgment: false
  - id: D6
    description: "In a real browser the player display shows camera modes and rotation, floors and walls rising and falling, door icons per status, POI cards, details, vents, labels, the empty state and RESET VIEW"
    requirement: VIEW-01
    verification: []
    human_judgment: true
    rationale: "WebGL, SSE, pointer and touch input, drei Html and CameraControls cannot run in jsdom, and the sandbox had no browser or running Django. The Task 2 human-check was not performed; the steps are listed below."
duration: 40min
completed: 2026-12-07
status: complete
---

# Phase 39 Plan 12: Player 3D encounter composition Summary

**One EncounterHologram now composes the phone-profile canvas, camera rig, scene, overlays, picker, labels and DOM overlay UI behind the encounter prop of Ship3DView, and the player EncounterView switches it on through show3DEncounter, read-only, with the empty state instead of a blank screen or the 2D map.**

## Accomplishments

- `EncounterHologram` (memoised on content, like GeneratedHologram) mounts `HologramCanvas` with `phoneBudget`, a `CameraRig` (mode from the wire projection, extent and floor from the narrowed model, shared key `mode|offset|deck`, `onPoseDiverged` writing the store, a ref kept for RESET VIEW) and the DOM overlay host in the overlay slot.
- The canvas children are one separately memoised `EncounterCanvasContent` that takes only stable props. Inside `EncounterScene`'s render prop it mounts `EncounterOverlays`, `ScenePicker`, `RoomLabelLayer` (anchors from `roomLabelAnchors`, a player's labels limited to the drawn rooms) and a small `TrackedSelection` leaf. The selection store and an anchor-lookup store carry everything that changes with a tap, so the scene mock's render count stays flat across select, anchor-move and clear, and across equal props with new object identities.
- The player surface has no write path: `createSelectionStore({ doorsAllowed })`, the picker's `allowDoorPick` and the door anchors handed to the picker are all driven by whether `onDoorStatusChange` was supplied. The overlay UI receives none of the four GM callbacks, so no door menu, VENTS, rotate or camera button mounts; POI cards, local look-around and RESET VIEW stay.
- `Ship3DView`: fault gate first on the full input, glb branch next (both unchanged), then the encounter branch renders `EncounterHologram` for any deck that has rooms and a centre, including a model with zero nodes (empty state). Resolves the 39-01 known issue (active deck with nothing revealed while another deck has revealed rooms used to draw nothing). The Phase 38 `GeneratedHologram` path and its zero-node `null` are unchanged without `encounter`. The temporary inline hologram from plan 01 is deleted.
- Player `EncounterView`: `narrowToActiveDeck` for the deck count, `buildableOf` for the throw probe, `show3DEncounter` for the choice, `playerOverlayInput(locationData)` for the overlay, plus the wire orientation, active deck, vents flag and map identity. No GM callback, `SharedConsole.tsx` and the 2D branch untouched.

## Task Commits

1. **Task 1 RED** `a130815` (test): EncounterHologram scaffold (props only), 18 composition tests, Ship3DView encounter-branch tests
2. **Task 1 GREEN** `8360f11` (feat): EncounterHologram, the Ship3DView encounter branch
3. **Task 2 RED** `d961fc7` (test): EncounterView.dev3d tests (nothing revealed keeps 3D, encounter props, no GM callback)
4. **Task 2 GREEN** `6d00474` (feat): player EncounterView wiring

## TDD Gate Compliance

- **Task 1 RED (`a130815`):** with the props-only scaffold returning null, 18 of 18 EncounterHologram tests fail (TypeErrors reading props off mocks that never rendered, i.e. the component drew nothing) and 7 Ship3DView encounter tests fail on assertions (`expected null not to be null`, `expected undefined to be 'iso'`, and so on). Semantic assessment: every failure is the missing composition, not an import or fixture fault (a first run of the Ship3DView file failed at import resolution of `CameraRig`; I added a temporary CameraRig mock so the RED fails on assertions, and removed it in GREEN). `gsd-tools check tdd-red-evidence` was not run (plan is `type: execute`, and the known TAP limitation applies).
- **Task 2 RED (`d961fc7`):** 4 failures on assertions (`expected  to have a length of 1 but got +0`, `expected 'undefined' to be 'true'`, `expected null to be 'main'`). Manual semantic RED check recorded.
- **Mutation checks (restored byte-identical after each):** `allowDoorPick={doorsAllowed}` replaced by `allowDoorPick` turns red "passes no GM callback anywhere and refuses door picks"; `createSelectionStore({ doorsAllowed: true })` turns red "creates the store with doorsAllowed false"; passing `onDoorStatusChange` from the player EncounterView turns red "passes no GM callback, for a player or for a GM-flagged view" (the plan's GUARD MUTATION).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** startup
- **Issue:** HEAD (68289cc) was an ancestor of the expected base with no commits of its own, and `node_modules` was absent.
- **Fix:** `git merge --ff-only` to the expected base; symlinked the main checkout's gitignored `node_modules`. No tracked change.

**2. [Rule 1 - Bug in the plan's data model] Empty state defined on room nodes, not on all nodes**
- **Found during:** Task 1 design
- **Issue:** the plan says emptyState "when the model has no nodes", but a player model with nothing revealed and a hull shell still holds hull nodes, so the NO SCHEMATIC REVEALED state (UI-SPEC: zero revealed rooms) would not show.
- **Fix:** `emptyState = !isGM && no node of kind 'room'`. A zero-node model still qualifies; tests cover zero nodes and nodes present.
- **Files modified:** `EncounterHologram.tsx`
- **Commit:** 8360f11

**3. [Rule 2 - Missing critical] mapIdentity on the surface**
- **Found during:** Task 1 design
- **Issue:** `EncounterScene` needs a `mapIdentity` that changes only on a map switch. `model.key` changes on every reveal for a player (the model drops hidden rooms), so using it would suppress the reveal animation.
- **Fix:** optional `mapIdentity` on `EncounterSurface` (the player view passes the location slug); the hologram appends the deck id. Not in the plan's interface list.
- **Files modified:** `Ship3DView.tsx`, `EncounterView.tsx`
- **Commit:** 8360f11, 6d00474

**4. [Rule 1 - Test coverage moved] Plan 01 Ship3DView assertions about the inline hologram**
- **Issue:** the plan 01 tests asserted `camera-rig` data attributes and `generated-ship` `data-fit` / `data-yaw` on the temporary inline hologram. That hologram is deleted by this plan and the encounter path no longer uses `GeneratedShip` (`fit` has no meaning there).
- **Fix:** the Ship3DView suite now mocks `EncounterHologram` and asserts what Ship3DView owns: routing, projection, offset, active deck, narrowed model key and rooms, overlay, vents, callbacks, fault gate, glb. The camera mode, shared key and extent assertions moved to `EncounterHologram.test.tsx` (rig mock). The `data-fit` assertion survives only for the non-encounter path. No Phase 38 assertion was removed.

**5. [Plan test change, as instructed] Phase 38 EncounterView tests**
- The test that expected the 2D map for nothing revealed with no hull now expects the 3D surface; the matching flip test is restated as "stays on 3D". The zero-decks, no-centre, stamped-fault-with-no-centre and malformed-polygon fallbacks are unchanged and green.

**Total deviations:** 5, all within the plan's intent. No architectural change.

## Known Risk From 39-09 (reveal hook lag): decision

The 2D reveal hook delivers its entries one render after the visibility change, so a falling room is absent for one pass. I did not add a hold: keeping the old model for a pass would draw a hidden room with no running entry, which the fog rule forbids. In practice the hook's effect runs and re-renders before the next demand frame (the scene's layout effect only queues a requestAnimationFrame), so a flicker is unlikely, but this cannot be proved in jsdom. It is on the human-check list below. If a flicker shows, the fix belongs in `EncounterScene`/`sceneController` (render the retained room from the last-known node store for the lag pass), not in the composition.

## Human browser check (NOT performed; sandbox has no browser or Django)

Build with `pnpm run build` (the build succeeds), hard refresh (Ctrl+Shift+R) the player display `/terminal/` with `JANUS_DEV_3D=True` on a deck-map location, and drive it from the GM console. No phone-size checks (project memory).

1. Camera: GM toggles top-down and orbit and presses rotate: the display switches camera and the ship turns on a 0.5 s ease; a local drag snaps back to the shared pose on the next GM change.
2. Reveal: GM reveals rooms: floors appear and walls rise y-ascending; GM hides one: walls fall and it disappears. Watch the falling room for a one-frame disappearance (the lag risk above).
3. Doors: each status shows a distinct icon; a GM status change updates the icon; LOCKED is amber.
4. POIs: a tap on a POI opens one card, a drag does not, Escape or a tap on empty space closes it, a tap on another POI replaces it; no door menu on any door tap.
5. Details and vents: detail lines appear with their room; vents only after the GM turns them on.
6. Empty state: with every room hidden, NO SCHEMATIC REVEALED and the body line show over the empty canvas, with the dev caption; hiding the last room animates its fall first.
7. RESET VIEW appears after a local orbit and returns the view; no rotate, camera, VENTS buttons on the player display.
8. Labels sit on revealed rooms only; the bloom does not hitch when a card opens or closes.
9. Dev switch off: the 2D map; a glb map: the glb hologram.

## Verification

- `pnpm vitest run src/components` : 100 files, 2078 tests pass; `pnpm vitest run src/components/domain/ship3d` : 53 files, 872 tests pass
- `pnpm run typecheck`: clean; `pnpm run build`: succeeds
- Acceptance greps: `EncounterHologram` in Ship3DView.tsx 3; `phoneBudget` in EncounterHologram.tsx 2; `allowDoorPick` 2; `EncounterCanvasContent` 6; `show3DEncounter` in EncounterView.tsx 2; `playerOverlayInput` 2; `onDoorStatusChange|onVentsToggle` in EncounterView.tsx 0
- Backend tests not run (no backend change)

## Known Stubs

None. The GM callbacks on `EncounterSurface` are optional and unused until plan 13 passes them; that is the documented seam, not a stub.

## Threat Flags

None. No new endpoint, auth path or file access. T-39-26 (no player write path) and T-39-27 (fault gate on the full input, drawn model from the narrowed viewer-aware build, overlay from `current_deck`) are covered by the tests above.

## Notes for plan 13 (GM console)

- Pass `onDoorStatusChange(doorId, status)`, `onVentsToggle(next)`, `onProjectionChange(projection)` and `onRotate(delta)` on the surface, memoised: `EncounterHologram` compares them by identity.
- `gmOverlayInput` goes in `overlay`; pass `mapIdentity` and `ventsVisible` too.
- With the door callback supplied the picker gets the door anchors and `allowDoorPick`, and the store accepts door selections.

## Self-Check: PASSED

- Created and modified files exist: `EncounterHologram.tsx`, `EncounterHologram.test.tsx`, `Ship3DView.tsx`, `Ship3DView.test.tsx`, `EncounterView.tsx`, `EncounterView.dev3d.test.tsx`
- Commits `a130815`, `8360f11`, `d961fc7`, `6d00474` are ancestors of HEAD
- `STATE.md` and `ROADMAP.md` untouched
