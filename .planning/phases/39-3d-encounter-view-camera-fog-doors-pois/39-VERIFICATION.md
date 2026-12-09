---
phase: 39-3d-encounter-view-camera-fog-doors-pois
verified: 2026-12-09T18:06:22Z
status: human_needed
score: 3/5 roadmap success criteria verified in code (SC1 and SC5 routed to human); plan 39-18 truths 7/7 verified in code and tests (G-39-6 closed for doors, POIs and detail lines)
covered_files: [".planning/PARITY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-01-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-01-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-02-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-02-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-03-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-03-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-04-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-04-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-05-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-05-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-06-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-06-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-07-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-07-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-08-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-08-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-09-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-09-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-10-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-10-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-11-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-11-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-12-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-12-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-13-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-13-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-14-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-14-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-15-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-15-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-16-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-16-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-17-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-17-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-18-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-18-SUMMARY.md","core/encounter_shafts.py","core/encounter_state.py","core/encounter_utils.py","core/payload_builder.py","core/tests/test_deckplan_passthrough.py","core/tests/test_payload_builder.py","core/views/encounter.py","docs/schemas/schema-encounters.md","src/components/domain/ship3d/EncounterHologram.tsx","src/components/domain/ship3d/EncounterOverlays.tsx","src/components/domain/ship3d/Ship3DView.tsx","src/components/domain/ship3d/__tests__/hideOverlays.tracer.test.tsx","src/components/domain/ship3d/camera/CameraRig.tsx","src/components/domain/ship3d/camera/cameraModes.ts","src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts","src/components/domain/ship3d/scene/__tests__/overlayModel.test.ts","src/components/domain/ship3d/scene/__tests__/sceneController.test.ts","src/components/domain/ship3d/scene/buildEncounterContent.ts","src/components/domain/ship3d/scene/overlayModel.ts","src/components/domain/ship3d/scene/sceneController.ts","src/components/domain/ship3d/ui/AnchorTracker.tsx","src/components/domain/ship3d/ui/DoorMenu.tsx","src/components/domain/ship3d/ui/EncounterOverlayUi.tsx","src/components/domain/ship3d/ui/PoiCard.tsx","src/components/domain/ship3d/ui/RoomCard.tsx","src/components/domain/ship3d/ui/ScenePicker.tsx","src/components/domain/ship3d/ui/roomPick.ts","src/components/domain/ship3d/ui/selectionStore.ts","src/components/gm/views/EncounterView.tsx"]
covered_digest: "v4:sha256:0c84d114f9479b4a254edf9f496434458ff8178aa07829ab2dd25e5164a8db9c"
re_verification:
  previous_status: human_needed
  previous_score: 3/5 roadmap success criteria verified in code (SC1 and SC5 routed to human)
  gaps_closed:
    - "G-39-6 (39-UAT test 6, PARITY row 19): a hiding room keeps its doors, POIs and detail lines until its fall ends, then they switch off in the frame the room leaves the drawn set. Closed in code and tests by plan 39-18 (commits 3119323, e8f1088, 04e9813, f108387). Vents are closed by plan narrowing, not by a code change (see W-5)"
    - "PARITY rows 17, 18, 20 and 21: user decisions of 2026-12-09 recorded; row 19 marked done. The prior human item 'decide PARITY rows 17 to 21' is resolved"
  gaps_remaining: []
  regressions: []
behavior_unverified: 3
overrides_applied: 0
behavior_unverified_items:
  - truth: "The orthographic top-down to perspective orbit CameraControls swap keeps the view live (VIEW-01, SC1)"
    test: "On the player display and the GM console, switch top-down to orbit and back several times"
    expected: "The view changes projection, the rest pose resets, and the canvas keeps drawing with bloom intact"
    why_human: "The state transition lives in CameraControls and the WebGL context; cameraModes.test.ts proves the mode mapping only, and PARITY row 31 is still pending"
  - truth: "A revealed room's walls rise without a flicker and a hidden room's fall removes it cleanly (VIEW-03)"
    test: "Reveal then hide a room on a player display, watching for a one-frame flicker of the vanishing room"
    expected: "No flicker; the room and its doors, POIs and detail lines are removed only when the fall ends"
    why_human: "Frame-level timing cannot be shown in jsdom (PARITY row 3). The tracer proves the tick at which items leave the drawn set, not what the rendered frame shows; the 39-17 approval covered the reveal animation playing, not the no-flicker claim"
  - truth: "Bloom survives the camera swap (VIEW-08, D-13)"
    test: "Swap the camera mode on a device, then confirm bloom still renders"
    expected: "Bloom is visible after the swap and degrades only through the DPR then bloom ladder"
    why_human: "Requires a running WebGL context; no test exercises the swap with bloom"
coincidental_reliance_items: []
advisory:
  - finding: "Prior-review IN-01: pick plane is one floor Y (roomPick.groundY from the first node) while card anchors honour a per-room floor; a tap on a room at another height could pick the wrong room if a model ever holds rooms at more than one floor"
    category: other
    reason: "Info-level finding from the 2026-12-08 review. The current 39-REVIEW.md covers only the 39-18 files and does not restate it, so it is carried forward unverified. Correct for the single active deck the encounter view draws today"
    evidence_status: "none provided"
  - finding: "Prior-review IN-02: roomAnchors calls roomLabelGrid without the footprintOf guard used by roomAtGrid, so a malformed room can throw or yield NaN during render, against the file's 'nothing here throws' contract"
    category: other
    reason: "Info-level finding carried forward from the 2026-12-08 review; not restated in the 39-18 review"
    evidence_status: "none provided"
  - finding: "Prior-review IN-03: RoomCard has role=dialog with no accessible name, and the chrome colours are repeated literals across RoomCard, DoorMenu and ChamferEdges"
    category: other
    reason: "Info-level finding carried forward from the 2026-12-08 review; not restated in the 39-18 review"
    evidence_status: "none provided"
human_verification:
  - test: "Run the 39-18 browser check on the Morrigan: pnpm run build, hard refresh (Ctrl+Shift+R), dev 3D on, /terminal/ beside the GM console. Hide a room that has a door and a POI; hide two neighbouring rooms in a cascade including the door between them; hide a room whose door joins a room that stays revealed; repeat with reduced motion; toggle VENTS"
    expected: "Doors, POIs and detail lines leave in the same frame as the floor; a shared door leaves with the later room; vents never flicker and follow the VENTS toggle only. A blink of floor and items together at the very start of a hide is the known row 3 lag and should be reported"
    why_human: "Real-browser frame behaviour and the GM-facing result of the 39-18 Task 3 check, which is still open. The vents part also needs the user's confirmation of the narrowing (W-5)"
  - test: "Switch the GM camera between top-down and orbit several times on the player display and the GM console, then reset the view"
    expected: "Projection changes each time, the rest pose resets, the canvas keeps drawing with bloom intact"
    why_human: "CameraControls state transition and WebGL context; no test exercises the live swap"
  - test: "Reveal then hide a room on a player display and watch the vanishing room frame by frame"
    expected: "No one-frame flicker; the room is removed only when its fall ends"
    why_human: "Frame timing cannot be shown in jsdom (PARITY row 3)"
  - test: "On a device, swap the camera mode and confirm bloom still renders"
    expected: "Bloom visible after the swap; degrades only through DPR then bloom"
    why_human: "Requires a running WebGL context on a device"
  - test: "On a mid-range touch device, pan, zoom and twist the encounter view with one and two fingers, and read the labels"
    expected: "Smooth frame rate, no page scroll or zoom, labels readable. Phone-size checks are out of scope per CLAUDE.md; this is touch and frame-rate behaviour only"
    why_human: "Device frame timing and touch gestures"
  - test: "Decide whether hidden-room identifiers on the wire are acceptable (see W-1)"
    expected: "Either accept and record as an accepted risk, or ask for room-level withholding on current_deck.rooms and ship_deck_* fields with a plan"
    why_human: "Design decision, not a browser check"
---

# Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs) Verification Report

**Phase Goal:** Players and the GM see the active deck of an encounter in 3D (top-down or orbit, rotated in 90-degree steps) with rooms revealing and hiding, door status, vents, POIs and blueprint linework, kept in sync over SSE, behind a feature flag. The player display comes first, then the GM tactical map.
**Verified:** 2026-12-09T18:06:22Z
**Status:** human_needed
**Re-verification:** Yes, after plan 39-18 (gap G-39-6). The prior report (2026-12-08) was human_needed with a stale covered_digest because `overlayModel.ts` changed in 39-18.

## Summary

Gap G-39-6 (39-UAT test 6) is closed in code and tests for doors, POIs and detail lines. A hiding room now keeps those items drawn for the whole of its fall and they leave in the frame the room leaves the drawn set. The tracer test (`hideOverlays.tracer.test.tsx`, 3 tests) runs through the real scene controller and the real `EncounterOverlays` and proves the mid-fall and after-fall states. The retention store (`createOverlayRetention`) draws only from the previous already-built model, applies to the player viewer only, and clears on a deck change. Under reduced motion the controller puts no room in the hiding set, so nothing is retained. No wire, server, schema or draw-call change was made; the 39-18 commits touch no `core/` or `docs/schemas/` file.

No must-have is FAILED, no artifact is missing or a stub, no key link is unwired, and there are no unreferenced debt markers. Status is `human_needed` because the live camera swap, the reveal flicker check, bloom after a swap, device touch behaviour, the W-1 design decision and the new 39-18 real-browser check are still open. The 39-17 browser check remains approved by the user (2026-12-08).

Two points are raised for the user: the vents part of G-39-6 was closed by plan narrowing rather than by a change (W-5), and the render-phase bookkeeping in the retention store (W-6) is an open review warning.

## Goal Achievement

### Roadmap Success Criteria

| # | Success criterion | Status | Evidence |
|---|-------------------|--------|----------|
| SC1 | GM switches top-down and orbit, rotates in 90-degree steps, every player display follows | PRESENT_BEHAVIOR_UNVERIFIED | Mode mapping: `cameraModeFor` (`camera/cameraModes.ts`), tested by `cameraModes.test.ts`. GM toggle: `EncounterView.tsx` `handleProjectionChange` to `encounterApi.setProjection`. Player follow: `encounter_projection` in `payload_builder.py`. Rotation: `api_encounter_rotate_view` to `encounter_state.rotate_view` (plus or minus 90 only), GM `handleRotate(90 | -90)`, tween tests. The live ortho-to-perspective CameraControls swap is not exercised by any test (behavior item 1). |
| SC2 | Reveal shows rooms plus blueprint linework with existing timing; players never see hidden rooms; GM sees them dimmed | VERIFIED (rendered model and POI/vent wire fog); W-1 on wire identifiers | Reveal timing: `revealState.ts` (unchanged by 39-18). GM ghosts at 0.22 (`HIDDEN_ROOM_DIM`). Player models hold no node for a hidden room, except during its fall (39-18 retains the previous node for the fall only). Ship-deck fog: `withhold_ship_deck_fog` (`core/encounter_shafts.py`) over `ship_deck_data.current_deck` and every `ship_deck_all_decks` deck. See W-1 for hidden room `id` and `name` on the wire. |
| SC3 | Door status shown on every door; GM changes it from 3D; players see the change | VERIFIED (code) | Icons from `DOOR_STATUSES` (`doorIcons.ts`). `DoorMenu` renders nothing without `onSelect`. GM path: `EncounterView.tsx` passes `onDoorStatusChange` from the mutation-gated `mapMutationProps` to `api_encounter_set_door_status` (`@login_required`). Player surface passes no door callback. 39-18 keeps the status icon with its door during the fall. |
| SC4 | POIs in revealed rooms with popup; vents GM-toggled, players see them only while revealed | VERIFIED (code), with accepted risk AR-39-01 | `overlayModel.ts`: player POIs and vents only in revealed rooms (plus, from 39-18, POIs of a room that is mid-fall). Vents only when `ventsVisible`. Server: `withhold_hidden_vents` on `encounter_vents_visible is True`. POI popup: `PoiCard`. Public unauthenticated `api_encounter_map_data` still returns vents while hidden, recorded as AR-39-01. |
| SC5 | Phone or tablet touch pan and zoom, readable labels, smooth on a mid-range phone | UNCERTAIN (device) | Code: `touch-action: none` on the canvas only, DPR cap 1.5 on coarse pointers, demand frame loop, degrade ladder, draw-budget test (`drawBudget.test.ts`). Device smoothness and touch feel need a device. Phone-size checks are out of scope per CLAUDE.md. |

**Score:** 3 of 5 roadmap success criteria verified in code. SC1 is routed to human (live swap). SC5 needs a device.

### Plan 39-18 Truths (G-39-6)

| # | Truth (abridged) | Status | Evidence |
|---|------------------|--------|----------|
| 1 | Doors, POIs and detail lines of a hiding room stay drawn during the fall and switch off in the frame the room leaves the drawn set | VERIFIED | `hideOverlays.tracer.test.tsx` Test 2 (mid-fall: door `dv`, POIs `p-a,p-vault`, detail group `vault` present) and Test 3 (after fall: all three gone, other room stays). Tracer passed in this run. |
| 2 | A door keeps its bar and status anchor until its last room has fallen; a door of a still-revealed room is not retained twice | VERIFIED | `sceneController.ts` retained-door offer (lines ~270-276, `lastDoors`), `buildEncounterContent.ts` `retainedDoors` guard (lines ~306-311: door skipped if already a model door id, and only drawn when one of its rooms is a retained room drawn in the same build). Tests: `buildEncounterContent.test.ts` (36 passed), `sceneController.test.ts` (20 passed). |
| 3 | Fog contract: retained items come from the previous built model only; player viewer only; same deck; GM and reduced motion retain nothing | VERIFIED | `overlayModel.ts` `createOverlayRetention.apply`: GM branch clears the store and returns base; deck-id check; items only for rooms in `drawnHiddenRoomIds`. Reduced motion: `sceneController.ts` line 229 sets `entries` to `NO_ENTRIES` when not animating, so `hidingRoomIds` is empty and nothing is retained. `overlayModel.test.ts` (18 passed). |
| 4 | Vents are not room-gated and are unaffected by a hide | VERIFIED (code); see W-5 | `apply` always returns `base.vents`. `overlayModel.test.ts` Test E. |
| 5 | A retained item that has left never returns | VERIFIED | `apply` stores only its own result, which includes a retained item only while its room is in `hiding`; an item whose room has left the drawn set is not in `hiding` and is not carried forward. Tracer Test 3 and `overlayModel.test.ts`. |
| 6 | Draw-call budget untouched; no server, wire, payload or YAML change; `core/` and `docs/schemas/` untouched | VERIFIED | `git log 7d6dab8..HEAD -- core docs` shows no 39-18 commit touching those paths. Retained doors join the existing door bucket. Full-suite result (2216 passed) reported by the user. |
| 7 | PARITY row 19 done with the 2026-12-09 decision; rows 17, 18, 20, 21 left as found | VERIFIED | `PARITY.md` row 19 `done`. The `f108387` diff changes row 19; rows 17, 18, 20 and 21 are not in its diff and read `deviation-accepted (User accepted 2026-12-09)`. |

**Plan-level result:** 7 of 7 verified.

### Gap Closure Checks

| Item | Prior state | Current state | Evidence |
|------|-------------|---------------|----------|
| G-1 ship-deck room POI leak (prior report) | FAILED (BLOCKER) | CLOSED (unchanged by 39-18) | `withhold_player_deck_fog` shared by both paths; `core.tests.test_payload_builder` passed in the prior verification (123 tests) |
| G-39-6 doors, POIs and detail lines (UAT test 6) | failed (39-UAT.md) | CLOSED in code and tests; browser check open | 39-18 truths 1 to 3 and 5 (VERIFIED). Browser check is human item 1 |
| G-39-6 vents (UAT `missing` list) | failed | CLOSED by narrowing, not by a change | Plan 39-18 proves vents are not room-gated (D-R1) and leave the model unchanged on hide. See W-5 |
| WR-01 room card anchored at label point (prior review) | FIXED in d22062c | Still FIXED | `selectionStore.ts` stores the tapped ground point |
| WR-02 right-click guard after pointerup (prior review) | FIXED in d22062c | Still FIXED | `ScenePicker.tsx` `onUp` returns for `button !== 0` |

### Requirements Coverage

Requirement IDs declared in the PLAN frontmatter of plans 39-01 to 39-18 were checked against `.planning/REQUIREMENTS.md`. The Phase 39 traceability rows are exactly VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-08 and DET-04. Every declared ID is in that set, and every ID in that set is declared by at least one plan. No ORPHANED IDs.

| Requirement | Declared in (PLAN frontmatter) | REQUIREMENTS.md | Status here | Evidence |
|-------------|--------------------------------|-----------------|-------------|----------|
| VIEW-01 | 39-01, 08, 11, 12, 13, 15 | Pending | PRESENT_BEHAVIOR_UNVERIFIED | Mapping, wire and GM toggle present and tested. The live swap needs a browser (behavior item 1). Left unchecked. |
| VIEW-02 | 39-01, 05, 08, 09, 11, 12, 13, 15 | Pending | SATISFIED (code and tests) | `rotate_view` plus or minus 90 with server-side step; GM buttons; player follows `encounter_rotation_offset`; tween tests. Left unchecked: this verifier does not edit REQUIREMENTS.md. |
| VIEW-03 | 39-02, 03, 04, 05, 07, 09, 12, 13, 15, 16, 17, 18 | Complete | SATISFIED, W-1 | Rendered model holds no hidden room outside its fall; POIs and vents withheld on both deck paths; GM ghosts at 0.22; GM select-then-confirm; 39-18 holds doors, POIs and detail lines through the fall. W-1 for wire identifiers. |
| VIEW-04 | 39-04, 10, 11, 12, 13, 14, 15, 18 | Pending | SATISFIED (code and tests) | Door icons from `DOOR_STATUSES`; `DoorMenu` GM-only; `set-door-status` endpoint; 39-18 keeps the door icon with its door during the fall. Left unchecked. |
| VIEW-05 | 39-02, 03, 04, 06, 10, 11, 12, 13, 14, 15, 16, 18 | Complete | SATISFIED, AR-39-01 | POIs in revealed rooms (and through the fall); vents follow `encounter_vents_visible`; public endpoint exception recorded as AR-39-01. |
| VIEW-08 | 39-05, 06, 07, 08, 11, 12, 13, 14 | Pending | UNCERTAIN (device) | Code evidence for touch and draw budget. Device smoothness and bloom after a swap need a device. Left unchecked. |
| DET-04 | 39-03, 04, 09, 10, 12, 13, 18 | Pending | SATISFIED (code and tests) | Detail linework flat and room-gated; 39-18 keeps detail groups through the fall (PARITY row 19 done). Left unchecked. |

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `EncounterOverlays.tsx` | `overlayModel.ts` | `createOverlayRetention().apply` in the model memo (`retention.apply(base, {viewer, deckId, drawnRoomIds, roomVisibility})`) | WIRED | `EncounterOverlays.tsx` lines ~76-90 |
| `sceneController.ts` | `buildEncounterContent.ts` | `tick` offers `retainedDoors` to the build option | WIRED | `sceneController.ts` lines ~270-304 to `rebuild(..., retainedDoors)`; builder lines ~306-311 |
| `sceneController.ts` | `EncounterOverlays.tsx` | Door anchors (retained doors included) reach the doors prop through the scene context | WIRED | Tracer Test 2 asserts `controller.doors()` and the built overlay doors |
| `payload_builder.build()` | `withhold_ship_deck_fog` | `response.update` (ship-deck merge) | WIRED | `payload_builder.py` (unchanged by 39-18) |
| GM `EncounterView` | `api_encounter_set_door_status` | `handleDoorStatusChange` via `mapMutationProps` | WIRED | `EncounterView.tsx`, `core/urls.py` |
| GM `EncounterView` | `api_encounter_rotate_view` | `handleRotate` via `viewControl` | WIRED | `EncounterView.tsx`, `core/urls.py` |
| `ScenePicker` room pick | `selectionStore` | `onPick` with `kind: 'room'` | WIRED | `selectionStore.ts` ignores room selections unless `roomsAllowed` |

## Data-Flow Trace (Level 4)

| Artifact | Data | Source | Produces real data | Status |
|----------|------|--------|--------------------|--------|
| Player 3D model | active deck rooms, POIs, vents | `encounter` payload `current_deck` via `withhold_player_deck_fog` | Yes (YAML deckplan via DataLoader) | FLOWING |
| Retained overlays (39-18) | POIs, detail groups of a hiding room | Previous already-built overlay model (no new wire data) | Yes (previous real model) | FLOWING |
| Retained doors (39-18) | door nodes of a hiding room | `sceneController.lastDoors`, last built door nodes | Yes (previous real model) | FLOWING |
| Ship-deck fields | `ship_deck_data`, `ship_deck_all_decks` | `_get_ship_deck()` cache, fogged per request | Yes | FLOWING |

## Anti-Patterns and Debt Markers

- Debt-marker gate (`TBD`, `FIXME`, `XXX`) over the 39-18 implementation files and the tracer: no matches. Passed.
- Review (`39-REVIEW.md`, 2026-12-09, incremental on 39-18 files): 0 critical; WR-01 (warning, open); IN-01 and IN-02 (info, open). Per `39-REVIEW-DISPOSITION.md` all three are open. See W-6.
- Security (`39-SECURITY.md`, status verified): `threats_open: 0`. 59 mitigate rows and 9 accept rows verified or closed.
- Validation (`39-VALIDATION.md`): `status: validated`, `nyquist_compliant: true`.

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| 39-18 tracer: mid-fall retention and after-fall removal through the real controller and overlays | `npx vitest run src/components/domain/ship3d/__tests__/hideOverlays.tracer.test.tsx` | 3 tests passed | PASS |
| 39-18 retention unit tests (overlay model, content builder, controller) | `npx vitest run` on `overlayModel.test.ts`, `buildEncounterContent.test.ts`, `sceneController.test.ts` (with the tracer, 4 files) | 77 tests passed (18 + 36 + 20 + 3) | PASS |
| Full vitest suite, typecheck, Django core | Reported by the user, not re-run here | 2216 vitest passed; Django core 840 OK; typecheck clean | PASS (user report) |

Probe execution: no `scripts/*/tests/probe-*.sh` exists in this repository; Step 7c is not applicable.

## Warnings and Decisions

**W-1 (WARNING, decision requested): hidden-room identifiers ride on the wire.** `withhold_hidden_room_pois` empties a hidden room's `poi` list but keeps the room entry. The active encounter deck and both ship-deck fields still carry every room's `id`, `name` and `polygon`, including hidden rooms (probe: engineering with its name while hidden). The player 3D model draws no node for a hidden room outside its fall (D-06). Nothing in Phase 39 decided server-side room withholding. A strict reading of "players never see hidden rooms" would make this a BLOCKER; it stays a WARNING pending the user's decision. Unchanged by 39-18.

**W-2 (WARNING, accepted risk on record): public `api_encounter_map_data` returns vents and hidden-room POIs while hidden.** Recorded as AR-39-01 (T-39-37), approved by the user on 2026-12-07. Pinned by `ApiEncounterMapDataVentPinTests`. Unchanged.

**W-3 (RESOLVED): PARITY rows 17 to 21.** Row 19 done (39-18). Rows 17, 18, 20 and 21 carry `User accepted 2026-12-09`. The prior human item is closed.

**W-4 (WARNING, device): VIEW-08 and SC5.** Touch and frame-rate behaviour needs a device. Phone-size checks are skipped per CLAUDE.md.

**W-5 (WARNING, user confirmation requested): the vents part of G-39-6 was closed by narrowing.** The UAT truth for G-39-6 says "doors, POIs, vents and detail lines stay visible until the fall ends, then switch off". Plan 39-18 proves vents are a GM-toggled layer not gated by room (D-R1): a hide neither adds, removes nor changes them, so there is no fall to retain. The gap is narrowed to doors, POIs and detail lines and the vents item is closed as "no change needed". This is a plan-level decision in 39-18, not a recorded user decision. The user should confirm it in the 39-18 browser check (human item 1, including the VENTS toggle step).

**W-6 (WARNING, from 39-REVIEW WR-01): retention bookkeeping runs inside `useMemo`.** `EncounterOverlays.tsx` calls `retention.apply` (which mutates the store) during render. This is a render-phase side effect, as the review says. I checked `apply` by reading it: a second call with the same base returns the same items, because POIs are deduplicated by id and detail groups by room id. So the side effect is idempotent and it is not a fog leak, which matches the review's "cosmetic" assessment. The review disposition leaves it open; it is not a blocker.

## Carried-Forward Human Outcomes

- The 39-17 real-browser check (GM room select-then-confirm, Morrigan) was approved by the user on 2026-12-08. That approval covers the card over the clicked room, the reveal animation on the player display, orbit acceptable near walls, and a pinch never opening a card.
- The 39-18 real-browser check (Task 3 `human-check`) is OPEN. The user has not reported it approved.
- The 39-17 approval does not cover the live ortho-to-orbit swap (behavior item 1), the no-flicker claim (behavior item 2), bloom after a swap (behavior item 3), or device touch (SC5). These stay open.

## Accepted Risks (on record)

| ID | Risk | Approval | Status |
|----|------|----------|--------|
| AR-39-01 (T-39-37) | Public `api_encounter_map_data` returns vents while hidden | User, 2026-12-07 | Accepted, pinned, documented |
| T-39-38 | Ship POIs unfogged while the map belongs to another location | User, 2026-12-07 | Accepted, documented in schema P11 |
| T-39-39 | GM console BRIDGE tab mirrors the player ship-map fog | User, 2026-12-07 | Accepted, documented in schema P11 |
| T-39-50 | Tapping a retained POI during its fall | Security review (39-SECURITY.md) | Accepted; the card closes when the POI leaves the drawn set |

## Human Verification Required

### 1. 39-18 browser check (G-39-6, open)

**Test:** `pnpm run build`, hard refresh (Ctrl+Shift+R), dev 3D on, `/terminal/` beside the GM console. Hide a room with a door and a POI. Hide two neighbouring rooms in a cascade, including the door between them. Hide a room whose door joins a room that stays revealed. Repeat under reduced motion. Toggle VENTS.
**Expected:** Doors, POIs and detail lines leave in the same frame as the floor; a shared door leaves with the later room; vents never flicker and follow the VENTS toggle only. Report any blink of floor and items together at the start of a hide as the known row 3 lag.
**Why human:** Real-browser frame behaviour. It also confirms the vents narrowing (W-5).

### 2. Live top-down to orbit swap

**Test:** On the player display and the GM console, switch between top-down and orbit several times, then press RESET VIEW.
**Expected:** The projection changes each time, the rest pose resets, and the canvas keeps drawing with bloom intact.
**Why human:** CameraControls state transition and WebGL context; no test exercises the live swap (PARITY row 31).

### 3. Reveal and hide flicker

**Test:** Reveal then hide a room on a player display, watching the vanishing room frame by frame.
**Expected:** No one-frame flicker; the room and its doors, POIs and detail lines are removed only when the fall ends.
**Why human:** Frame timing cannot be shown in jsdom (PARITY row 3). The tracer proves the tick, not the rendered frame.

### 4. Bloom after camera swap

**Test:** On a device, swap the camera mode and confirm bloom still renders.
**Expected:** Bloom visible after the swap; degrades only through DPR then bloom.
**Why human:** Requires a running WebGL context on a device.

### 5. Touch behaviour on a mid-range device

**Test:** Pan, zoom and twist the encounter view with one and two fingers on a mid-range touch device; read the labels.
**Expected:** Smooth frame rate, no page scroll or zoom, labels readable. Phone-size checks are out of scope per CLAUDE.md.
**Why human:** Device frame timing and touch gestures.

### 6. Decide W-1 (hidden room identifiers on the wire)

**Test:** Review W-1.
**Expected:** Accept and record as an accepted risk, or request a plan for room-level withholding on `current_deck.rooms` and `ship_deck_*`.
**Why human:** Design decision.

## Gaps Summary

No gaps block the phase goal. G-39-6 (doors, POIs and detail lines) is closed in code and by the tracer, the unit tests and the full suite the user reports green. The vents part of G-39-6 is closed by narrowing and needs the user's confirmation (W-5). The open items are the 39-18 browser check, the live swap, the reveal flicker, bloom after a swap, device touch, and the W-1 design decision. Status is `human_needed`, not `passed`, because the human items are non-empty.

---

_Verified: 2026-12-09T18:06:22Z_
_Verifier: Claude (gsd-verifier)_
