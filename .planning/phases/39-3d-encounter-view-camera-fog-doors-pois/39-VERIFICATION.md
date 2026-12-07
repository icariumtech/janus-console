---
phase: 39-3d-encounter-view-camera-fog-doors-pois
verified: 2026-12-07T14:20:00Z
status: gaps_found
score: 3/5 roadmap success criteria verified in code (SC2 gap; SC5 needs a device)
covered_files: [".planning/PARITY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-01-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-01-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-02-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-02-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-03-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-03-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-04-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-04-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-05-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-05-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-06-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-06-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-07-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-07-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-08-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-08-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-09-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-09-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-10-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-10-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-11-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-11-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-12-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-12-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-13-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-13-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-14-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-14-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-15-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-15-SUMMARY.md","core/encounter_utils.py","core/payload_builder.py","core/tests/test_payload_builder.py","core/views/encounter.py","src/components/domain/encounter/renderer/overlayButtonStyles.ts","src/components/domain/hologram/HologramCanvas.tsx","src/components/domain/ship3d/EncounterHologram.tsx","src/components/domain/ship3d/EncounterOverlays.tsx","src/components/domain/ship3d/EncounterScene.tsx","src/components/domain/ship3d/camera/CameraRig.tsx","src/components/domain/ship3d/camera/DegradeMonitor.tsx","src/components/domain/ship3d/camera/cameraModes.ts","src/components/domain/ship3d/camera/degradeLadder.ts","src/components/domain/ship3d/camera/floatingPlacement.ts","src/components/domain/ship3d/camera/gestures.ts","src/components/domain/ship3d/camera/labelOverlap.ts","src/components/domain/ship3d/camera/rotationTween.ts","src/components/domain/ship3d/camera/useTwistGesture.ts","src/components/domain/ship3d/camera/yawDriver.ts","src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts","src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts","src/components/domain/ship3d/scene/__tests__/helpers/deckplanFixture.ts","src/components/domain/ship3d/scene/activeDeck.ts","src/components/domain/ship3d/scene/buildEncounterContent.ts","src/components/domain/ship3d/scene/drawBudget.ts","src/components/domain/ship3d/scene/generate/details.ts","src/components/domain/ship3d/scene/generate/doorIcons.ts","src/components/domain/ship3d/scene/generate/vents.ts","src/components/domain/ship3d/scene/generate/walls.ts","src/components/domain/ship3d/scene/iconTextures.ts","src/components/domain/ship3d/scene/nodeGeometryCache.ts","src/components/domain/ship3d/scene/overlayContent.ts","src/components/domain/ship3d/scene/overlayInput.ts","src/components/domain/ship3d/scene/overlayModel.ts","src/components/domain/ship3d/scene/revealState.ts","src/components/domain/ship3d/scene/sceneController.ts","src/components/domain/ship3d/surfaceChoice.ts","src/components/domain/ship3d/ui/AnchorTracker.tsx","src/components/domain/ship3d/ui/DoorMenu.tsx","src/components/domain/ship3d/ui/EncounterOverlayUi.tsx","src/components/domain/ship3d/ui/PoiCard.tsx","src/components/domain/ship3d/ui/RoomLabelLayer.tsx","src/components/domain/ship3d/ui/ScenePicker.tsx","src/components/domain/ship3d/ui/ViewControls.tsx","src/components/domain/ship3d/ui/labelAnchors.ts","src/components/domain/ship3d/ui/selectionStore.ts","src/components/gm/views/EncounterView.tsx"]
covered_digest: "v4:sha256:0dd674f054b82e2d25790bdecf068f6c009cf0884a54945f8e1780789db9fde8"
behavior_unverified: 3
overrides_applied: 0
gaps:
  - truth: "Players never see hidden rooms: a player payload never carries name, status or description of a POI in a hidden room, in the flat current_deck.poi list or in any room-level poi list (D-R4, VIEW-03; 39-02 truth 1)"
    status: failed
    reason: "The active-view payload carries ship_deck_data and ship_deck_all_decks to every display, and withhold_ship_deck_shaft_pois only removes shaft-bearing POIs from them. Plain room POIs of hidden rooms, and any vents, ride unfiltered. Verified by building a real payload from data/campaign/ship: the ENGINEERING room POI (id poi_1782688504836) was present in ship_deck_data and ship_deck_all_decks with engineering hidden, and with an empty visibility map. Core test ShipDeckShaftFogTests.test_revealed_stops_and_plain_pois_are_kept_unchanged (test H3, Phase 36 'D-17 untouched') pins this behaviour, so it was never reconciled with Phase 39 D-R4."
    artifacts:
      - path: "core/encounter_shafts.py"
        issue: "withhold_ship_deck_shaft_pois (lines 259-282) applies withhold_hidden_shaft_pois only; no room-level POI or vent withholding on ship_deck_data.current_deck or ship_deck_all_decks"
      - path: "core/payload_builder.py"
        issue: "build() merges the unfiltered ship_deck fields into every response (lines 165-170); _load_ship_deck (lines 104-111) emits raw room POIs"
      - path: "core/tests/test_payload_builder.py"
        issue: "ShipDeckShaftFogTests.test_revealed_stops_and_plain_pois_are_kept_unchanged asserts the hidden-room plain POI is kept in ship_deck_data and ship_deck_all_decks"
    missing:
      - "Apply the room-level POI and vent withholding (or a viewer-safe projection) to ship_deck_data.current_deck and every ship_deck_all_decks deck, honouring the owner rule already used for shaft stops"
      - "Or record an explicit user acceptance of this exposure as a named accepted risk and amend D-R4 and test H3 to match; this is a user decision, see Decisions Required"
      - "Add a payload test that fails while a hidden-room POI label appears anywhere in the built payload"
deferred: []
behavior_unverified_items:
  - truth: "The orthographic top-down to perspective orbit CameraControls swap keeps the view live (VIEW-01)"
    test: "On the player display and the GM console, switch top-down to orbit and back several times"
    expected: "The view changes projection, the rest pose resets, and the canvas keeps drawing with bloom intact"
    why_human: "The state transition lives in CameraControls and the WebGL context; no test exercises the live swap (PARITY row 31, 39-01 SUMMARY records the result as unrecorded)"
  - truth: "A revealed room's walls rise without a flicker and a hidden room's fall removes it cleanly (VIEW-03)"
    test: "Reveal then hide a room on a player display, watching for a one-frame flicker of the vanishing room"
    expected: "No flicker; the room is removed only when its fall ends"
    why_human: "Frame-level timing and the 2D one-render lag cannot be shown in jsdom (PARITY row 3)"
  - truth: "Bloom survives the camera swap (VIEW-08, D-13)"
    test: "Swap the camera mode on a device, then confirm bloom still renders"
    expected: "Bloom is visible after the swap and degrades only through the DPR then bloom ladder"
    why_human: "Requires a running WebGL context on a real device"
decisions:
  - id: D-1
    severity: BLOCKER
    summary: "Ship-deck room POI exposure (gap above) needs either a fix or an explicit user acceptance before Phase 39 closes"
  - id: D-2
    severity: WARNING
    summary: "Public api_encounter_map_data (unauthenticated) returns hidden-room POIs and vents while hidden"
    detail: "core/views/encounter.py api_encounter_map_data (lines 417-490) returns current_deck with {**deck}, so vents are included unconditionally and hidden-room POIs are not withheld. The hidden-room POI exposure is a user-approved accepted risk (T-36-21 under AR-35-01, 2026-11-23, pinned by test G7). The vents-while-hidden exposure is covered only by the planner's T-39-06 acceptance in 39-02-PLAN, which the user did not approve, and it conflicts with D-R1 ('Players never receive vent geometry while hidden'). The GM console consumes this endpoint (gm/views/EncounterView bundle.mapData) for dim vent ghosts, so a simple withholding would break the GM view. A fix needs login gating or a viewer-aware variant."
  - id: D-3
    severity: WARNING
    summary: "PARITY rows 17 to 21 are pending-user-decision"
    detail: "Rows 17 (Shift-drag yaw), 20 (exterior-door fallback) and 21 (legend and level indicator) are the three the plans named. Rows 18 (room walls) and 19 (doors and POIs switch instantly) are also pending-user-decision and were not named in the plans. The Phase 47 gate cannot pass until the user decides each one."
---

# Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs) Verification Report

**Phase Goal:** Players and the GM see the active deck of an encounter in 3D (top-down or orbit, rotated in 90-degree steps) with rooms revealing and hiding, door status, vents, POIs and blueprint linework, kept in sync over SSE, behind a feature flag. The player display comes first, then the GM tactical map.
**Verified:** 2026-12-07T14:20:00Z
**Status:** gaps_found
**Re-verification:** No (initial verification; no prior VERIFICATION.md)

## Goal Achievement

### Roadmap Success Criteria

| # | Success criterion | Status | Evidence |
|---|-------------------|--------|----------|
| SC1 | GM switches top-down and orbit, rotates in 90-degree steps, every player display follows | VERIFIED (code); browser item | `cameraModeFor` maps wire `encounter_projection` to `top-down` or `orbit` (cameraModes.ts:49-51). Rotation is the existing `api_encounter_rotate_view` broadcast and the yaw driver tweens to `encounter_rotation_offset`. Ortho-to-perspective swap is a browser item (behavior_unverified 1). |
| SC2 | Reveal shows rooms plus blueprint linework with existing timing; players never see hidden rooms; GM sees them dimmed | FAILED (gap) | Reveal and hide use `revealState.ts` (400 ms, 75 ms stagger, shared with `scheduleReveal`); GM ghosts at HIDDEN_ROOM_DIM 0.22; detail linework room-gated in `overlayModel.ts`. The player current_deck withholding is correct (verified by a real payload build). The ship-deck fields still carry hidden-room POI text to players (gap G-1). |
| SC3 | Door status shown on every door; GM changes it from 3D; players see the change | VERIFIED (code) | Door icons from `DOOR_STATUSES` (doorIcons.ts, plan 10). `DoorMenu` renders nothing without `onSelect` (DoorMenu.tsx:76). GM path uses the existing set-door-status call, `api_encounter_set_door_status` (`@login_required`). Player `EncounterView` passes no door callback (encounter prop has no `onDoorStatusChange`). |
| SC4 | POIs in revealed rooms with popup; vents GM-toggled, players see them only while revealed | VERIFIED (code), with WARNING D-2 | `overlayModel.ts`: player POIs filtered by `presentRoomIds` or visibility; vents only when `ventsVisible`. Server `withhold_hidden_vents` gates `current_deck.vents` on `encounter_vents_visible` (payload_builder.py:235-241). The public `api_encounter_map_data` endpoint is outside this gate (D-2). |
| SC5 | Phone or tablet touch pan and zoom, readable labels, smooth on a mid-range phone | NEEDS HUMAN | Code evidence: `touch-action: none` on the canvas element only (HologramCanvas.tsx:96); DPR cap 1.5 on coarse pointers (HologramCanvas.tsx:89, 119-120); demand frame loop; degrade ladder; draw-call budget test on demeter deck_a with a floor (drawBudget.test.ts:101-110). Phone-size checks are out of scope per CLAUDE.md and the user's instruction; touch smoothness is a device item below. |

**Score:** 3 of 5 success criteria verified in code, 1 failed (SC2 via G-1), 1 needs a device (SC5). Browser items are listed below.

### Must-Have Truths (plan frontmatter, all 15 plans)

Plan-level truths were checked against the code and the named tests. The sets below group the results; no truth was accepted on SUMMARY evidence alone.

| Plan | Scope | Result |
|------|-------|--------|
| 39-01 | Tracer: projection and rotation through the mode-keyed rig, active deck only | VERIFIED. `narrowToActiveDeck`, `cameraModeFor`, `restPoseFor`, `CameraRig` exist and are wired (Ship3DView `cameraRig` prop). Ortho swap is a browser item. |
| 39-02 | Server withholding of hidden-room POIs and vents; schema docs; PARITY seed | PARTIAL. The `current_deck` withholding and the vent gate are VERIFIED (Python payload tests green, 146 OK). Truth 1 as written ("any room-level poi list") FAILS for the ship-deck fields (G-1). Schema doc updated (`docs/schemas/schema-encounters.md` mentions `encounter_vents_visible`, hidden-room POI withholding). PARITY seed exists. |
| 39-03 | Geometry builders: walls, detail linework and fills, vent polylines | VERIFIED. `walls.ts`, `details.ts`, `vents.ts` exist and have test coverage; non-finite input is skipped with a warning. |
| 39-04 | Overlay input, viewer-aware overlay model, door icon table, LOCKED amber | VERIFIED. `overlayModel.ts` implements the player and GM rules (see SC2 and SC4); `doorIcons.ts` keyed on `DOOR_STATUSES`; POI strings are carried as strings only. |
| 39-05 | Pure motion state: reveal progress, shortest-path yaw tween, degrade ladder | VERIFIED. `revealState.ts`, `rotationTween.ts`, `degradeLadder.ts` with named tests (rotationTween, degradeLadder, revealState, all green). Shortest path and quality order are covered by tests. |
| 39-06 | Pure interaction maths: tap, pick, twist, label overlap, floating placement | VERIFIED. `gestures.ts` (`PICK_RADIUS_PX = 22`, tap constants), `labelOverlap.ts`, `floatingPlacement.ts` with named tests. |
| 39-07 | Merged geometry content, node cache, 150 draw-call budget on demeter deck_a | VERIFIED. `buildEncounterContent.ts`, `nodeGeometryCache.ts`, `drawBudget.ts` exist; `drawBudget.test.ts` asserts `<= DRAW_CALL_BUDGET` and a non-vacuous floor. |
| 39-08 | Phone profile: demand loop, DPR cap, canvas-only touch-action, twist, degrade monitor | VERIFIED in code. `HologramCanvas.tsx` has `phoneBudget` and `touch-action` on the canvas element; `useTwistGesture.ts`, `DegradeMonitor.tsx` wired through `CameraRig`. Device behaviour is a human item. |
| 39-09 | Scene controller, yaw driver, EncounterScene | VERIFIED. `sceneController.ts` and `yawDriver.ts` wired into `EncounterScene.tsx`, which uses `useRoomRevealAnimations`. Named tests green. |
| 39-10 | Overlay meshes: details, vents, POI decals, door icon sprites | VERIFIED. `overlayContent.ts`, `iconTextures.ts`, `EncounterOverlays.tsx`; zero-door and unknown-icon cases covered by tests. |
| 39-11 | DOM UI: POI card, door menu, view controls, shared overlay button styles | VERIFIED. `PoiCard.tsx`, `DoorMenu.tsx` (rows from `DOOR_STATUSES`), `ViewControls.tsx`; `overlayButtonStyles.ts` imported by both the 2D renderer and ViewControls. |
| 39-12 | Player 3D encounter display composed behind the `encounter` prop | VERIFIED for composition and the no-write-path rule (see Requirements). Truth 3 (player has no door write path) VERIFIED. The ship-deck leak affects the data the player display receives (G-1). |
| 39-13 | GM console wiring, GM tests, PARITY finalised | PARTIAL. GM wiring VERIFIED (`gmOverlayInput(currentDeckMapData)`, `bundleIsCurrent` withholding of mutation callbacks, `set-vents-visible` and `set-door-status` existing endpoints). PARITY rows 3 and 31 remain `pending` because they need a browser (human items). Rows 17 to 21 are `pending-user-decision` (D-3). Device truths are backstops, listed below. |
| 39-14 | Screen-space picker, label anchors, single DOM label layer | VERIFIED. `ScenePicker.tsx` with `allowDoorPick`, `pickNearest`, 22 px radius; `RoomLabelLayer.tsx` imperative. Player picker never reports a door (`doorsAllowed` from `onDoorStatusChange`). |
| 39-15 | Selection store, anchor tracker, DOM overlay UI, surface rule | VERIFIED. `selectionStore.ts`, `AnchorTracker.tsx`, `EncounterOverlayUi.tsx`, `surfaceChoice.ts` (`show3DEncounter` additive; `show3D` unchanged). Empty state present. |

### Requirements Coverage

| Requirement | Source plans | Description | Status | Evidence |
|-------------|--------------|-------------|--------|----------|
| VIEW-01 | 39-01, 39-12, 39-13 | GM switches camera top-down and orbit; players follow | SATISFIED (code); browser item | `cameraModeFor` (cameraModes.ts:49); wire `encounter_projection`; GM `onProjectionChange` via broadcast. Ortho swap unverified in a browser. |
| VIEW-02 | 39-01, 39-05, 39-09 | GM rotates in 90-degree steps; players follow | SATISFIED | Existing `api_encounter_rotate_view`; `shortestDeltaDeg` and `createYawTween` (rotationTween.ts); `yawDriver.ts` applies to the group; composed yaw is authored rotation plus `encounter_rotation_offset`. |
| VIEW-03 | 39-02, 39-05, 39-09, 39-12, 39-14 | Rooms reveal and hide with existing timing; players never see hidden rooms; GM sees them dimmed | BLOCKED (partial) | Reveal timing and retention verified (revealState.ts; scheduleReveal constants). Dim ghost at 0.22 verified. Player `current_deck` withholding verified. Hidden-room POI text reaches players through `ship_deck_data` and `ship_deck_all_decks` (gap G-1). Hidden room geometry on the wire is accepted under AR-35-01. |
| VIEW-04 | 39-04, 39-10, 39-11, 39-13 | Door status shown; GM changes it from 3D | SATISFIED | `doorIcons.ts` with five distinct glyphs; `DoorMenu` (44 px rows, GM only); GM uses the same set-door-status path as 2D; `api_encounter_set_door_status` is `@login_required`. Icon legibility needs a visual check. |
| VIEW-05 | 39-02, 39-04, 39-10, 39-11, 39-13 | POIs in revealed rooms with popups; vents a GM-toggled layer players see only while revealed | SATISFIED for the live payload; WARNING for the public endpoint (D-2) | `overlayModel.ts` POI and vent rules; `PoiCard`; `withhold_hidden_vents`; VENTS button only with a GM callback. Public `api_encounter_map_data` returns vents while hidden (D-2). |
| VIEW-08 | 39-08, 39-11, 39-12, 39-13 | Touch pan and zoom; readable at phone size; smooth on a mid-range phone | NEEDS HUMAN (device) | `touch-action` on canvas only; DPR cap 1.5 on coarse pointers; demand loop; degrade ladder; draw-call budget test with a floor. Phone-size checks are out of scope per CLAUDE.md. Touch smoothness is a device item. |
| DET-04 | 39-03, 39-04, 39-10 | Blueprint detail linework is flat and revealed with its room | SATISFIED | `details.ts` (`detailLinePositions`, `detailFillPositions`, DETAIL_LIFT); `overlayModel.ts` room-gates interior detail groups and always includes exterior details; `overlayContent.ts` builds them. |

**Orphaned requirements check:** the seven IDs above are the full set mapped to Phase 39 in REQUIREMENTS.md. None is unclaimed.

**Traceability note:** REQUIREMENTS.md still shows all seven IDs as `Pending` (lines 31-42 and 120-128). This verification does not edit REQUIREMENTS.md. The orchestrator should update the traceability table after G-1 is resolved.

### Required Artifacts

All 45 unique artifact paths declared in the 15 plans exist. The smallest is `DegradeMonitor.tsx` at 30 lines, and none is a stub. `gsd-tools query verify.artifacts` returned `all_passed: true` for all 15 plans.

| Artifact | Status | Details |
|----------|--------|---------|
| `core/encounter_utils.py` | VERIFIED | `withhold_hidden_room_pois`, `withhold_hidden_vents` (lines 113-153) |
| `core/payload_builder.py` | VERIFIED (wired) for `current_deck`; GAP for ship-deck fields | lines 234-242 apply both withholdings; lines 104-111, 165-170 do not |
| `core/encounter_shafts.py` | GAP | `withhold_ship_deck_shaft_pois` covers shaft stops only (G-1) |
| `src/components/domain/ship3d/EncounterHologram.tsx` | VERIFIED | Composition; imported by `Ship3DView` |
| `src/components/gm/views/EncounterView.tsx` | VERIFIED | `gmOverlayInput(currentDeckMapData)`; mutation callbacks gated by `bundleIsCurrent` |
| `.planning/PARITY.md` | VERIFIED | 31 rows; statuses as listed in D-3 and the human items |
| All ship3d scene, camera, and ui modules | VERIFIED | Every new production module has at least one production importer (see Key Link Verification) |

### Key Link Verification

`gsd-tools query verify.key-links` returned `all_verified: true` for all 15 plans (total 35 links). Each link was also checked for real import or use.

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| `core/payload_builder.py` | `core/encounter_utils.py` | `withhold_hidden_room_pois`, `withhold_hidden_vents` | WIRED | Called at payload_builder.py:236-241 |
| `Ship3DView.tsx` | `EncounterHologram.tsx` | `encounter` prop | WIRED | Ship3DView.tsx:184-187 pass GM callbacks through; player passes none |
| `EncounterView.tsx` (player) | `overlayInput.ts` | `playerOverlayInput(locationData)` | WIRED | encounter/EncounterView.tsx:223 |
| `gm/views/EncounterView.tsx` | `overlayInput.ts` | `gmOverlayInput(currentDeckMapData)` | WIRED | gm/views/EncounterView.tsx:514 |
| `overlayModel.ts` | `detailNormalizer.ts` | `partitionDetails` | WIRED | Dangling-room fail-safe applied for players |
| `ScenePicker.tsx` | `gestures.ts` | `pickNearest`, `isTap` | WIRED | Player never reports a door pick (`allowDoorPick` false) |
| `EncounterOverlayUi.tsx` | `selectionStore.ts` | `useSyncExternalStore` | WIRED | Overlay re-renders from the store, not from Canvas children |
| `overlayButtonStyles.ts` | 2D renderer and `ViewControls.tsx` | shared constants | WIRED | Both import the same constants |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Produces real data | Status |
|----------|------|--------|--------------------|--------|
| `EncounterView` (player) overlay | `current_deck` POIs and vents | SSE `location_data.map.current_deck` via `withhold_hidden_room_pois` and `withhold_hidden_vents` | Yes, withheld correctly | FLOWING |
| `EncounterView` (player) model | rooms, walls | SSE `current_deck` plus `adjacent_decks` ghosts (allowlisted) | Yes | FLOWING |
| `StatusSection` (BRIDGE STATUS tab) | ship deck rooms | `ship_deck_all_decks` (raw POIs of hidden rooms included) | Yes, but over-exposes (G-1) | FLOWING with exposure |
| GM encounter overlay | details, vents, POIs | `api_encounter_map_data` via the GM bundle | Yes (GM is trusted) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Ship-deck fields withhold a hidden-room POI | Python: build `PayloadBuilder(DataLoader("data")).build({"view_type":"STANDBY","encounter_room_visibility":{"engineering":False}})` and search for `poi_1782688504836` | Found in `ship_deck_data` and `ship_deck_all_decks` | FAIL (G-1) |
| Encounter `current_deck` withholds a hidden-room POI | Python: ENCOUNTER payload on `demeter`; the first room-level POI found in any deck | Covered by `HiddenRoomPoiAndVentFogTests`, which passes; demeter has no room-level POI so the spot check found no target | PASS (by test) |
| Payload and encounter-state suites | `manage.py test core.tests.test_payload_builder core.tests.test_encounter_state` | 146 tests, OK | PASS |
| Phase 39 ship3d, hologram, GM dev3d suites | `pnpm exec vitest run src/components/domain/ship3d src/components/domain/hologram/__tests__/HologramCanvas.phoneBudget.test.tsx src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx` | 57 files, 921 tests, all passed | PASS |
| Draw-call budget on demeter deck_a | Covered by `drawBudget.test.ts` within the vitest run above | Assertions `<= DRAW_CALL_BUDGET` and `>= FLOOR` pass | PASS |

The full gate (typecheck, 2145-test vitest, 830-test `manage.py test core`) was reported green by the orchestrator and was not re-run here. The targeted runs above cover the phase's modules.

### Probe Execution

No probe scripts declared for this phase (`scripts/*/tests/probe-*.sh` not referenced). Not applicable.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `core/encounter_shafts.py` | 259-282 | Ship-deck withholding covers shaft POIs only | BLOCKER | Hidden-room POI text reaches players (G-1) |
| `core/views/encounter.py` | 417-490 | Public endpoint returns raw `current_deck` with vents | WARNING | Vents and hidden-room POIs readable without login (D-2) |
| `src/components/domain/ship3d/scene/iconTextures.ts` | 14, 154 | "placeholder" in comments | INFO | Intentional 1x1 fallback texture, not a stub |
| `src/components/domain/ship3d/ui/DoorMenu.tsx` | 76 | `return null` without `onSelect` | INFO | Intentional read-only player rule (T-39-24) |

Debt-marker gate (TBD, FIXME, XXX in phase-modified files): no matches. No unreferenced debt markers, so the gate passes.

Orphan check: every production module created by this phase has at least one production importer. `deckplanFixture.ts` and `encounterTracer.test.ts` are test-only by design.

### Human Verification Required

Browser and device items. The user already knows the first five are not verifiable without a browser; they are listed here as human_needed, not as failures.

### 1. Camera-controls ortho and perspective swap (VIEW-01, PARITY row 31)

**Test:** On a player display and the GM console, switch top-down to orbit and back several times.
**Expected:** The projection changes, the rest pose resets, and the canvas keeps drawing.
**Why human:** The live CameraControls swap needs a running WebGL context; 39-01 SUMMARY records the result as unrecorded.

### 2. Reveal flicker (VIEW-03, PARITY row 3)

**Test:** Reveal and then hide a room on a player display.
**Expected:** No one-frame flicker of the vanishing room; the room is removed only when its fall ends. The 2D one-render lag is also not reproduced.
**Why human:** Frame timing cannot be shown in jsdom.

### 3. Merge M1 vs M2 hitch on touch (VIEW-08)

**Test:** Reveal and hide rooms on a touch device with the merge strategy in each mode.
**Expected:** No visible hitch.
**Why human:** Device frame timing (39-13 SUMMARY).

### 4. GM touch behaviour (VIEW-04, VIEW-05, VIEW-08)

**Test:** On a GM touch device: tap a door to open the status menu and choose a status; tap a POI; two-finger twist; rotate; RESET VIEW; VENTS toggle.
**Expected:** Each control works with touch, and the change appears on the player display.
**Why human:** Touch gestures require a device.

### 5. Bloom survival after camera swap (VIEW-08, D-13)

**Test:** Swap the camera mode on a device and confirm bloom still renders.
**Expected:** Bloom visible after the swap; quality degrades only DPR first, then bloom.
**Why human:** Requires a running WebGL context on a device.

### 6. Fluid frame rate on the GM touch device (39-13 backstop)

**Test:** Hold a fully revealed deck on the GM touch device for several seconds of interaction.
**Expected:** Fluid frame rate; the DPR then bloom degradation is the safety net.
**Why human:** Device measurement, not automated (verification: backstop).

### 7. iOS WebGL context (39-13 backstop, ROADMAP note)

**Test:** Open the encounter view on an iOS device and interact.
**Expected:** The context renders without loss.
**Why human:** Device test (verification: backstop).

### 8. Desktop visual check of overlays

**Test:** On a desktop browser, open a POI card and a door menu, and inspect door glyphs and LOCKED amber.
**Expected:** Card and menu render with 16 and 14 px text in Cascadia Code, glyphs are distinct, and the chamfered chrome matches the approved exception.
**Why human:** Visual appearance.

Phone-size checks are excluded per CLAUDE.md (`/terminal/` is never tested on a phone) and the user's instruction.

## Gaps Summary

**G-1 (BLOCKER, SC2 and VIEW-03): ship-deck fields carry hidden-room POI text to every display.**
`core/payload_builder.py` merges `ship_deck_data` and `ship_deck_all_decks` into every active-view payload. `core/encounter_shafts.py` `withhold_ship_deck_shaft_pois` removes only shaft-bearing POIs from them. A real payload build from `data/campaign/ship` with the ENGINEERING room hidden still contains that room's POI id, and the same holds with an empty visibility map. Phase 39 D-R4 says POI name, status and description of hidden rooms are "never sent to players", and plan 39-02 truth 1 says "any room-level poi list". Both are violated. The 39-02 plan deferred the ship-deck fields to Phase 41, but Phase 41's roadmap goal and success criteria do not mention them, so Step 9b does not justify a deferral. Core test H3 (`ShipDeckShaftFogTests.test_revealed_stops_and_plain_pois_are_kept_unchanged`) pins the current behaviour, so the fix also changes a Phase 36 contract. This needs a user decision (D-1).

No other must-have truth failed. The player 3D display, the overlay model, the door write path, the camera mapping, and the GM wiring match their plans.

## Decisions Required

**D-1 (BLOCKER, from G-1).** Choose one:
- (a) Fix: apply room-level POI and vent withholding to `ship_deck_data.current_deck` and every `ship_deck_all_decks` deck, with the same owner rule used for shaft stops. Update test H3 and add a payload test that fails while a hidden-room label appears anywhere in the payload.
- (b) Accept: record a named accepted risk for hidden-room POI text on the ship-deck fields, amend D-R4 and test H3 to match, and mark VIEW-03 as accepted.

**D-2 (WARNING).** The public `api_encounter_map_data` endpoint returns vents while hidden. Hidden-room POI exposure there is a user-approved accepted risk (T-36-21, AR-35-01, 2026-11-23). The vents exposure rests only on the planner's T-39-06 acceptance. Decide whether to accept it or gate the endpoint. A simple withholding would break the GM's dim vent ghosts, which read this endpoint through the GM bundle, so the options are login gating or a viewer-aware variant.

**D-3 (WARNING, before the Phase 47 gate).** PARITY rows 17 to 21 are `pending-user-decision`. The three the plans named are rows 17, 20 and 21. Rows 18 and 19 are also pending and were not named. These do not block Phase 39 closure but block the Phase 47 gate.

## Verification Metadata

**Verification approach:** Goal-backward from the roadmap phase goal and success criteria, with plan must-haves, artifacts, key links, and the seven requirement IDs checked against the code. SUMMARY claims were not accepted without code evidence.
**Automated checks run:** `gsd-tools query verify.artifacts` (15 plans, all passed), `query verify.key-links` (15 plans, all verified), a real payload build (ship and demeter), targeted vitest (57 files, 921 tests), `manage.py test core.tests.test_payload_builder core.tests.test_encounter_state` (146 OK), debt-marker and orphan scans.
**Not run:** full typecheck, full vitest (2145), full `manage.py test core` (830). Reported green by the orchestrator.
**Fingerprint:** `v4:sha256:0dd674f054b82e2d25790bdecf068f6c009cf0884a54945f8e1780789db9fde8` over 78 covered files, from `gsd-tools query verification.fingerprint`.

_Verified: 2026-12-07T14:20:00Z_
_Verifier: Claude (gsd-verifier)_
