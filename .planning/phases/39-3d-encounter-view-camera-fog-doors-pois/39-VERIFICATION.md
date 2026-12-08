---
phase: 39-3d-encounter-view-camera-fog-doors-pois
verified: 2026-12-08T22:26:10Z
status: human_needed
score: 3/5 roadmap success criteria verified in code (SC1 and SC5 routed to human; 39-17 browser check approved by the user)
covered_files: [".planning/PARITY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-01-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-01-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-02-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-02-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-03-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-03-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-04-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-04-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-05-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-05-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-06-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-06-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-07-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-07-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-08-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-08-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-09-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-09-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-10-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-10-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-11-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-11-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-12-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-12-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-13-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-13-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-14-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-14-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-15-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-15-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-16-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-16-SUMMARY.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-17-PLAN.md",".planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-17-SUMMARY.md","core/encounter_shafts.py","core/encounter_state.py","core/encounter_utils.py","core/payload_builder.py","core/tests/test_deckplan_passthrough.py","core/tests/test_payload_builder.py","core/views/encounter.py","docs/schemas/schema-encounters.md","src/components/domain/ship3d/EncounterHologram.tsx","src/components/domain/ship3d/Ship3DView.tsx","src/components/domain/ship3d/camera/CameraRig.tsx","src/components/domain/ship3d/camera/cameraModes.ts","src/components/domain/ship3d/scene/overlayModel.ts","src/components/domain/ship3d/ui/AnchorTracker.tsx","src/components/domain/ship3d/ui/DoorMenu.tsx","src/components/domain/ship3d/ui/EncounterOverlayUi.tsx","src/components/domain/ship3d/ui/PoiCard.tsx","src/components/domain/ship3d/ui/RoomCard.tsx","src/components/domain/ship3d/ui/ScenePicker.tsx","src/components/domain/ship3d/ui/roomPick.ts","src/components/domain/ship3d/ui/selectionStore.ts","src/components/gm/views/EncounterView.tsx"]
covered_digest: "v4:sha256:2429568d22f3742a49a2990c2cd6d673e519525c31f98669948f84ee5f9a5608"
re_verification:
  previous_status: gaps_found
  previous_score: 3/5 roadmap success criteria verified in code (SC2 gap; SC5 needs a device)
  gaps_closed:
    - "G-1: hidden-room POIs and hidden-room vents withheld from ship_deck_data.current_deck and every ship_deck_all_decks deck (plan 39-16, commits 1a7acb6 and 0d2157a)"
    - "WR-01: room card anchored at the label point, which could sit off screen on a large room (fixed in d22062c, card anchors at the tapped floor point)"
    - "WR-02: right-click guard lost its down sample when contextmenu fired after pointerup (fixed in d22062c, sample kept until contextmenu reads it)"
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
    expected: "No flicker; the room is removed only when its fall ends"
    why_human: "Frame-level timing cannot be shown in jsdom (PARITY row 3). The user's 39-17 approval covered that the reveal animation plays on the player display, not the no-flicker claim"
  - truth: "Bloom survives the camera swap (VIEW-08, D-13)"
    test: "Swap the camera mode on a device, then confirm bloom still renders"
    expected: "Bloom is visible after the swap and degrades only through the DPR then bloom ladder"
    why_human: "Requires a running WebGL context; no test exercises the swap with bloom"
coincidental_reliance_items: []
advisory:
  - finding: "Review IN-01: pick plane is one floor Y (roomPick.groundY from the first node) while card anchors honour a per-room floor; a tap on a room at another height could pick the wrong room if a model ever holds rooms at more than one floor"
    category: other
    reason: "Info-level finding from 39-REVIEW.md; not fixed by d22062c. Correct for the single active deck the encounter view draws today"
    evidence_status: "none provided"
  - finding: "Review IN-02: roomAnchors calls roomLabelGrid without the footprintOf guard used by roomAtGrid, so a malformed room can throw or yield NaN during render, against the file's 'nothing here throws' contract"
    category: other
    reason: "Info-level finding from 39-REVIEW.md; not fixed by d22062c"
    evidence_status: "none provided"
  - finding: "Review IN-03: RoomCard has role=dialog with no accessible name, and the chrome colours are repeated literals across RoomCard, DoorMenu and ChamferEdges"
    category: other
    reason: "Info-level finding from 39-REVIEW.md; not fixed by d22062c"
    evidence_status: "none provided"
human_verification:
  - test: "Switch the GM camera between top-down and orbit several times on the player display and the GM console, then reset the view"
    expected: "Projection changes each time, the rest pose resets, the canvas keeps drawing with bloom intact"
    why_human: "CameraControls state transition and WebGL context; no test exercises the live swap"
  - test: "Reveal then hide a room on a player display and watch the vanishing room frame by frame"
    expected: "No one-frame flicker; the room is removed only when its fall ends"
    why_human: "Frame timing cannot be shown in jsdom"
  - test: "On a device, swap the camera mode and confirm bloom still renders"
    expected: "Bloom visible after the swap; degrades only through DPR then bloom"
    why_human: "Requires a running WebGL context on a device"
  - test: "On a mid-range touch device, pan, zoom and twist the encounter view with one and two fingers, and read the labels"
    expected: "Smooth frame rate, no page scroll or zoom, labels readable. Phone-size checks are out of scope per CLAUDE.md; this is touch and frame-rate behaviour only"
    why_human: "Device frame timing and touch gestures"
  - test: "Decide whether hidden-room identifiers on the wire are acceptable (see Warning W-1)"
    expected: "Either accept and record as an accepted risk, or ask for room-level withholding on current_deck.rooms and ship_deck_* fields with a plan"
    why_human: "Design decision, not a browser check"
  - test: "Decide PARITY rows 17, 18, 19, 20 and 21 (pending-user-decision)"
    expected: "Accept or reject each 3D-versus-2D difference, and change the status cell only in response to the user's decision"
    why_human: "User decision; the Phase 47 gate cannot pass until each is decided"
---

# Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs) Verification Report

**Phase Goal:** Players and the GM see the active deck of an encounter in 3D (top-down or orbit, rotated in 90-degree steps) with rooms revealing and hiding, door status, vents, POIs and blueprint linework, kept in sync over SSE, behind a feature flag. The player display comes first, then the GM tactical map.
**Verified:** 2026-12-08T22:26:10Z
**Status:** human_needed
**Re-verification:** Yes, after gap closure (plans 39-16 and 39-17, and review fixes d22062c)

## Summary

The blocker from the previous verification (G-1, hidden-room POIs and vents on the ship-deck fields) is closed in code and by test. The GM room select-then-confirm work (39-17) is in place with the two review warnings fixed. No must-have is FAILED, no artifact is missing or a stub, and no key link is unwired. Status is `human_needed` because the live camera swap, the reveal flicker check, the bloom-after-swap check, device touch behaviour, and PARITY rows 17 to 21 need a human decision or a browser/device run. The user reported the 39-17 real-browser check as approved on 2026-12-08; that approval is carried forward below.

One design finding is raised for decision (W-1): hidden-room identifiers and names are on the wire in the encounter and ship-deck payloads. This is consistent with the Phase 36 and 39 plan contracts, but it is weaker than a literal reading of VIEW-03 ("players never see hidden rooms"). Under a strict reading it would be a BLOCKER; it is reported as a WARNING pending the user's decision.

## Goal Achievement

### Roadmap Success Criteria

| # | Success criterion | Status | Evidence |
|---|-------------------|--------|----------|
| SC1 | GM switches top-down and orbit, rotates in 90-degree steps, every player display follows | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Mode mapping: `cameraModeFor` (`camera/cameraModes.ts:49-51`, `iso` to orbit, else top-down), tested by `cameraModes.test.ts:76`. GM toggle: `EncounterView.tsx` `handleProjectionChange` to `encounterApi.setProjection`. Player follow: `encounter_projection` in `payload_builder.py` `build()`. Rotation: `api_encounter_rotate_view` to `encounter_state.rotate_view` (±90 only, `encounter_state.py:93`), GM `handleRotate(90 \| -90)`, `EncounterView.dev3d.test.tsx:472`, tween in `rotationTween.test.ts` (shortest path, mid-turn restart, reduced motion). The live ortho-to-perspective CameraControls swap is not exercised by any test (see behavior item 1). |
| SC2 | Reveal shows rooms plus blueprint linework with existing timing; players never see hidden rooms; GM sees them dimmed | ✓ VERIFIED (rendered model and POI/vent wire fog); ⚠️ W-1 on wire identifiers | Reveal timing: `revealState.ts` (400 ms, 75 ms stagger), tests `revealState.test.ts`. GM ghosts at 0.22 (`HIDDEN_ROOM_DIM`). Player models hold no node for hidden rooms (D-06, 39-05/39-07 tests). Ship-deck G-1 fix: `withhold_ship_deck_fog` (`core/encounter_shafts.py:299-310`) maps `withhold_player_deck_fog` over `ship_deck_data.current_deck` and every `ship_deck_all_decks` deck (`payload_builder.py:161-170`). Wire probe after the fix (engineering hidden, owner the ship): engineering POIs `[]`, vents key absent. Active-deck fog unchanged (`payload_builder.py:235-241`). See W-1 for the hidden room `id` and `name` still on the wire. |
| SC3 | Door status shown on every door; GM changes it from 3D; players see the change | ✓ VERIFIED (code) | Icons from `DOOR_STATUSES` (`doorIcons.ts`). `DoorMenu` renders nothing without `onSelect` (`DoorMenu.tsx:76`). GM path: `EncounterView.tsx:540` passes `onDoorStatusChange` from the mutation-gated `mapMutationProps`, to `api_encounter_set_door_status` (`@login_required`, `core/views/encounter.py:160`). Player surface passes no door callback. Tests: `DoorMenu.test.tsx`, `EncounterOverlayUi.gm.test.tsx`. |
| SC4 | POIs in revealed rooms with popup; vents GM-toggled, players see them only while revealed | ✓ VERIFIED (code), with accepted risk AR-39-01 | `overlayModel.ts` (player POIs and vents only in revealed rooms; vents only when `ventsVisible`). Server: `withhold_hidden_vents` on `encounter_vents_visible is True` for the active deck and the ship-deck fields alike. POI popup: `PoiCard`. Public unauthenticated `api_encounter_map_data` still returns vents while hidden, recorded as AR-39-01 (see Accepted Risks). |
| SC5 | Phone or tablet touch pan and zoom, readable labels, smooth on a mid-range phone | ⚠️ UNCERTAIN (device) | Code: `touch-action: none` on the canvas element only (`HologramCanvas.tsx`), DPR cap 1.5 on coarse pointers, demand frame loop, degrade ladder, demeter deck_a draw-call budget test with a floor (`drawBudget.test.ts`). Device smoothness and touch feel need a device. Phone-size checks are out of scope per CLAUDE.md, so they are not counted here. |

**Score:** 3 of 5 roadmap success criteria verified in code. SC1 is routed to human (live swap). SC5 needs a device.

### Gap closure checks

| Item | Prior state | Current state | Evidence |
|------|-------------|---------------|----------|
| G-1 ship-deck room POI leak | FAILED (BLOCKER) | ✓ CLOSED | `withhold_player_deck_fog` shared by both paths. `ShipDeckRoomPoiFogTracerTests`, `ShipDeckHiddenRoomFogTests`, and the Phase 36 Test H3 (updated to the new contract) pass: `manage.py test core.tests.test_payload_builder` ran 123 tests, OK. |
| G-1 vents on ship-deck fields | Not in prior report, found in 39-16 plan | ✓ CLOSED | Ship-deck vents ride only while `encounter_vents_visible is True` (`ShipDeckHiddenRoomFogTests.test_ship_vents_follow_the_vents_flag_alone`). Wire probe: `vents` key absent with the flag false. |
| WR-01 room card anchored at label point | Open (code review) | ✓ FIXED in d22062c | `selectionStore.ts:16-17` stores the tapped ground point; the card anchors there, not at `roomLabelGrid`. |
| WR-02 right-click guard after pointerup | Open (code review) | ✓ FIXED in d22062c | `ScenePicker.tsx`: `onUp` returns for `button !== 0` before deleting the sample; `onContextMenu` reads and deletes `downByButton.get(2)`. |

### Plan-level truths

| Plan | Scope | Result |
|------|-------|--------|
| 39-01 | Tracer, mode-keyed rig, active deck only, yaw composition | VERIFIED in code (`narrowToActiveDeck`, `cameraModeFor`, `CameraRig`). The ortho swap is behavior item 1. |
| 39-02 | POI and vent payload fog (active deck) | VERIFIED. Truth 1 (hidden-room POIs in `current_deck`) holds. Ship-deck half is now covered by 39-16. |
| 39-03 | Walls, detail linework, vent polylines, untrusted numbers | VERIFIED in code (geometry tests). |
| 39-04 | Overlay input and model, vents as own layer, DOOR_STATUSES parity | VERIFIED (`overlayModel.test.ts`, `overlayInput.test.ts`, `details.test.ts`). |
| 39-05 | Reveal timing, rotation tween, composed yaw | VERIFIED (`rotationTween.test.ts`; `revealState.test.ts`). |
| 39-06 | Tap versus drag, anchor picking, label overlap, card placement | VERIFIED (`ScenePicker.test.tsx`, `labelAnchors.test.ts`). |
| 39-07 | Merged buckets, draw budget on demeter deck_a, cache | VERIFIED (`drawBudget.test.ts`, `geometryKey.test.ts`). |
| 39-08 | Phone profile: demand loop, DPR cap, canvas-only touch-action, twist, degrade | VERIFIED in code. Device behaviour is SC5. |
| 39-09 | Scene swap, walls rise and fall, no per-frame state | VERIFIED in code. Flicker is behavior item 2. |
| 39-10 | Door icons, POI decals, detail linework | VERIFIED (`doorIcons.test.ts`, `details.test.ts`). |
| 39-11 | Door menu, POI card, bespoke chrome exception | VERIFIED (`DoorMenu.test.tsx`, `PoiCard.test.tsx`). Chrome exception approved 2026-12-07 (PARITY row 23). |
| 39-12 | Player display composition, empty state, corrupt-data guard | VERIFIED in code. |
| 39-13 | GM console wiring, VENTS toggle, rotate and camera buttons, PARITY | VERIFIED for the wiring. PARITY rows 3 and 31 remain pending (behavior items 1 and 2). Rows 17 to 21 are pending-user-decision (W-3). |
| 39-14 | Picking projected anchors, drag never picks, no door pick for players | VERIFIED (`ScenePicker.test.tsx`). |
| 39-15 | External selection store, overlay container pointer-events none | VERIFIED (`selectionStore.test.ts`). |
| 39-16 | Gap G-1: shared ship-deck fog, vents follow flag, accepted risks | VERIFIED. Backend named tests pass; probes confirm the wire result. |
| 39-17 | GM room select-then-confirm in 3D, player has no write path | VERIFIED in code and by tests (`roomToggle.tracer.test.tsx`, `roomPick.test.ts`, `ScenePicker.test.tsx`, `EncounterView.dev3d.test.tsx`). Real-browser check approved by the user (see Carried-Forward Human Outcomes). WR-01 and WR-02 fixed. |

Targeted vitest run for this verification: `src/components/domain/ship3d/ui`, `src/components/domain/ship3d/scene`, and `src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx`: 43 files, 696 tests passed. The full suite (107 files, 2194 tests), typecheck and build are reported by the user as clean; not re-run here.

## Requirements Coverage

Every requirement ID declared in the PLAN frontmatter of plans 39-01 to 39-17 was checked against `.planning/REQUIREMENTS.md` (the Phase 39 traceability rows are exactly these seven IDs; none is orphaned).

| Requirement | Declared in | REQUIREMENTS.md | Status here | Evidence |
|-------------|-------------|-----------------|-------------|----------|
| VIEW-01 | 39-01, 08, 11, 12, 13 | Pending | ⚠️ PRESENT_BEHAVIOR_UNVERIFIED | Mapping, wire, and GM toggle present and tested. Live swap needs a browser (behavior item 1). Left unchecked. |
| VIEW-02 | 39-01, 05, 08, 13 | Pending | ✓ SATISFIED (code and tests) | `rotate_view` ±90 with server-side step; GM buttons call `rotateView`; player follows `encounter_rotation_offset`; tween tests. Left unchecked: REQUIREMENTS.md still shows Pending and this verifier does not edit it. |
| VIEW-03 | 39-02, 03, 05, 07, 09, 16, 17 | Complete | ✓ SATISFIED, W-1 | Rendered player model holds no hidden room; POIs and vents withheld on both deck paths; GM ghosts at 0.22; GM select-then-confirm. W-1 for wire identifiers. |
| VIEW-04 | 39-04, 10, 11, 13, 14 | Pending | ✓ SATISFIED (code and tests) | Door icons from `DOOR_STATUSES`; `DoorMenu` GM-only; `set-door-status` endpoint. Left unchecked. |
| VIEW-05 | 39-02, 03, 04, 10, 11, 13, 15, 16 | Complete | ✓ SATISFIED, AR-39-01 | POIs in revealed rooms; vents follow `encounter_vents_visible`; public endpoint exception recorded as AR-39-01. |
| VIEW-08 | 39-05, 06, 07, 08, 11, 12, 14 | Pending | ⚠️ UNCERTAIN (device) | Code evidence for touch and draw budget. Device smoothness and bloom-after-swap need a device. CLAUDE.md skips phone-size checks in verification. Left unchecked. |
| DET-04 | 39-03, 04, 07, 09, 10, 12, 13 | Pending | ✓ SATISFIED (code and tests) | Detail linework flat and room-gated (`overlayModel.ts`, `details.test.ts`); revealed with its room (instantly, per PARITY row 19). Left unchecked. |

No ORPHANED requirement IDs: the Phase 39 traceability rows in REQUIREMENTS.md are exactly VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-08 and DET-04.

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `payload_builder.build()` | `withhold_ship_deck_fog` | `response.update` (ship-deck merge) | WIRED | `payload_builder.py:169-170` |
| `payload_builder._add_encounter_location` | `withhold_player_deck_fog` | `current_deck` expression | WIRED | `payload_builder.py:236-239` |
| GM `EncounterView` | `api_encounter_set_door_status` | `handleDoorStatusChange` via `mapMutationProps` | WIRED | `EncounterView.tsx:454`, `core/urls.py:82` |
| GM `EncounterView` | `api_encounter_rotate_view` | `handleRotate` via `viewControl` | WIRED | `EncounterView.tsx:238-244`, `core/urls.py:79` |
| GM `EncounterView` | 3D surface room toggle | `onRoomToggle` (`roomsAllowed` gate) | WIRED | `EncounterView.tsx:459, 543`; `EncounterHologram.tsx` `roomsAllowed` |
| `ScenePicker` room pick | `selectionStore` | `onPick` with `kind: 'room'` | WIRED | `ScenePicker.tsx` `roomAt`; `selectionStore.ts:91` ignores room selections unless `roomsAllowed` |

## Data-Flow Trace (Level 4)

| Artifact | Data | Source | Produces real data | Status |
|----------|------|--------|--------------------|--------|
| Player 3D model | active deck rooms, POIs, vents | `encounter` payload `current_deck` via `withhold_player_deck_fog` | Yes (YAML deckplan via DataLoader) | ✓ FLOWING |
| Ship-deck fields | `ship_deck_data`, `ship_deck_all_decks` | `_get_ship_deck()` cache, fogged per request | Yes | ✓ FLOWING |
| GM room card | room name, revealed state | `overlayInput` from the GM deck map the console loaded | Yes | ✓ FLOWING |

## Anti-Patterns and Debt Markers

- Debt-marker gate (`TBD`, `FIXME`, `XXX`) over the phase's implementation files: no matches. Passed.
- Review findings from `39-REVIEW.md`: 0 critical, 2 warnings (both fixed in d22062c), 3 info (carried to advisory).

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Hidden-room POI and vent withholding on both deck paths, plus Phase 36 H3 contract | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_deckplan_passthrough.ApiEncounterMapDataVentPinTests` | 123 tests, OK | ✓ PASS |
| Wire probe, ship-deck fields, engineering hidden | Django shell: `build()` with `encounter_room_visibility {'engineering': False}`, ENCOUNTER, ship slug `uscss_morrigan` | engineering POIs `[]`, vents key absent, engineering id still present on the wire | ✓ PASS (confirms W-1 detail) |
| Camera, rotation, picking, overlay, GM wiring | `npx vitest run src/components/domain/ship3d/ui src/components/domain/ship3d/scene src/components/gm/views/__tests__/EncounterView.dev3d.test.tsx` | 43 files, 696 tests, passed | ✓ PASS |

Probe execution: no `scripts/*/tests/probe-*.sh` exists in this repository; Step 7c is not applicable.

## Warnings and Decisions

**W-1 (WARNING, decision requested): hidden-room identifiers ride on the wire.** `withhold_hidden_room_pois` empties a hidden room's `poi` list but keeps the room entry. The active encounter deck and both ship-deck fields therefore still carry every room's `id`, `name` and `polygon`, including hidden rooms, to every viewer (probe: 9 rooms, `engineering` with its name, while hidden). The player 3D model draws no node for a hidden room (D-06), and 39-16 explicitly kept room and deck geometry unchanged so the BRIDGE STATUS map keeps drawing revealed rooms. Nothing in Phase 39 decided server-side room withholding; D-R4 and D-R1 scope the wire fog to POIs and vents. A strict reading of "players never see hidden rooms" would make this a BLOCKER. Decision: accept and record as an accepted risk, or plan room-level withholding on `current_deck.rooms` and `ship_deck_*` with a viewer-safe projection.

**W-2 (WARNING, accepted risk on record): public `api_encounter_map_data` returns vents and hidden-room POIs while hidden.** Recorded as AR-39-01 (T-39-37), approved by the user on 2026-12-07 per `39-16-PLAN.md` and the schema doc. The GM console reads this endpoint for dim vent ghosts, so a fix needs login gating or a viewer-aware variant. The hidden-room POI part is AR-35-01 (T-36-21), approved 2026-11-23. Pinned by `ApiEncounterMapDataVentPinTests`. The exception is not a player display payload, so it is not a blocker; it is listed here so it stays visible.

**W-3 (WARNING, user decision): PARITY rows 17 to 21 are pending-user-decision.** Row 17 (Shift-drag yaw), 18 (room outlines versus continuous walls), 19 (doors, POIs, vents and detail lines switch instantly with their room), 20 (exterior-door spatial fallback), 21 (legend and level indicator). The executor cannot change these. The Phase 47 gate cannot pass until the user decides each one.

**W-4 (WARNING, device): VIEW-08 and SC5.** Touch and frame-rate behaviour needs a device. Phone-size checks are skipped per CLAUDE.md.

## Carried-Forward Human Outcomes

- **39-17 real-browser check (GM room select-then-confirm, Morrigan):** approved by the user on 2026-12-08, after the follow-up fixes (card chrome, tap-point anchor, close-on-view-change, right-drag guard). The approval covers the card appearing over the clicked room, the reveal animation playing on the player display, orbit acceptable near walls, and a pinch never opening a card. The approval was reported in the session and is not written to a repo artifact; record it in the phase UAT or PARITY row 32 if a durable record is wanted.
- The approval does not cover the live ortho-to-orbit swap (behavior item 1), the no-flicker claim (behavior item 2), bloom after a camera swap (behavior item 3), or device touch behaviour (SC5). These stay open.

## Accepted Risks (on record)

| ID | Risk | Approval | Status |
|----|------|----------|--------|
| AR-39-01 (T-39-37) | Public `api_encounter_map_data` returns vents while hidden | User, 2026-12-07 (per 39-16-PLAN.md) | Accepted, pinned, documented |
| T-39-38 | Ship POIs unfogged while the map belongs to another location | User, 2026-12-07 (per 39-16-PLAN.md) | Accepted, documented in schema P11 |
| T-39-39 | GM console BRIDGE tab mirrors the player ship-map fog (`isGM` false) | User, 2026-12-07 (per 39-16-PLAN.md) | Accepted, documented in schema P11 |

## Human Verification Required

### 1. Live top-down to orbit swap

**Test:** On the player display and the GM console, switch between top-down and orbit several times, then press RESET VIEW.
**Expected:** The projection changes each time, the rest pose resets, and the canvas keeps drawing with bloom intact.
**Why human:** CameraControls state transition and WebGL context; no test exercises the live swap.

### 2. Reveal and hide flicker

**Test:** Reveal then hide a room on a player display, watching the vanishing room frame by frame.
**Expected:** No one-frame flicker; the room is removed only when its fall ends.
**Why human:** Frame timing cannot be shown in jsdom. The 39-17 approval covered the reveal animation playing, not this claim.

### 3. Bloom after camera swap

**Test:** On a device, swap the camera mode and confirm bloom still renders.
**Expected:** Bloom visible after the swap; degrades only through DPR then bloom.
**Why human:** Requires a running WebGL context on a device.

### 4. Touch behaviour on a mid-range device

**Test:** Pan, zoom and twist the encounter view with one and two fingers on a mid-range touch device; read the labels.
**Expected:** Smooth frame rate, no page scroll or zoom, labels readable. Phone-size checks are out of scope per CLAUDE.md.
**Why human:** Device frame timing and touch gestures.

### 5. Decide W-1 (hidden room identifiers on the wire)

**Test:** Review the decision in Warnings and Decisions.
**Expected:** Accept and record, or request a plan for room-level withholding.
**Why human:** Design decision.

### 6. Decide PARITY rows 17 to 21

**Test:** Accept or reject each pending-user-decision row.
**Expected:** Status cells change only in response to the user's decision.
**Why human:** User decision; required before the Phase 47 gate.

## Gaps Summary

No gaps block the phase goal. G-1 from the previous verification is closed by 39-16 and proven by the named backend tests and a wire probe. WR-01 and WR-02 are fixed in d22062c and covered by tests. The open items are browser and device checks, the W-1 design decision, and the PARITY user decisions. Status is `human_needed`, not `passed`, because the human items are non-empty.

---

_Verified: 2026-12-08T22:26:10Z_
_Verifier: Claude (gsd-verifier)_
