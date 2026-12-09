---
status: complete
phase: 39-3d-encounter-view-camera-fog-doors-pois
source: [39-VERIFICATION.md]
started: 2026-12-08T22:27:24Z
updated: 2026-12-09T17:19:47.580Z
---

## Current Test

[testing complete]

## Tests

### 1. Switch the GM camera between top-down and orbit several times on the player display and the GM console, then reset the view
expected: Projection changes each time, the rest pose resets, the canvas keeps drawing with bloom intact
result: pass

### 2. Reveal then hide a room on a player display and watch the vanishing room frame by frame
expected: No one-frame flicker; the room is removed only when its fall ends
result: pass

### 3. On a device, swap the camera mode and confirm bloom still renders
expected: Bloom visible after the swap; degrades only through DPR then bloom
result: pass

### 4. On a mid-range touch device, pan, zoom and twist the encounter view with one and two fingers, and read the labels
expected: Smooth frame rate, no page scroll or zoom, labels readable (touch and frame rate only; phone-size checks out of scope)
result: pass

### 5. Decide whether hidden-room identifiers on the wire are acceptable (Warning W-1)
expected: Either accept and record as an accepted risk, or ask for room-level withholding with a plan
result: pass
note: Accepted risk — hidden room id/name remain on the wire (W-1)

### 6. Decide PARITY rows 17, 18, 19, 20 and 21 (pending-user-decision)
expected: Accept or reject each 3D-versus-2D difference; the Phase 47 gate cannot pass until each is decided
result: issue
reported: "19: when hiding the room I would like the POIs and doors to hide after the wall animation is done, so when the floor disappears. 21: not sure what you mean ... player terminal no longer shows deck level in 2D or 3D, GM console deck dropdown is always visible, which is fine. Otherwise everything else passes (17, 18, 20 accepted)."
severity: minor

### 7. Run the 39-18 browser check on the Morrigan (hide retention)
expected: Build, hard refresh (Ctrl+Shift+R), dev 3D on, /terminal/ beside the GM console. Hide a room with a door and a POI; hide two neighbouring rooms in a cascade including the door between them; hide a room whose door joins a room that stays revealed; repeat with reduced motion; toggle VENTS. Doors, POIs and detail lines leave in the same frame as the floor; a shared door leaves with the later room; vents never flicker and follow the VENTS toggle only (confirm the W-5 narrowing: vents are not room-gated). A blink at the very start of a hide is the known row 3 lag; report it.
result: [pending]

## Summary

total: 7
passed: 5
issues: 1
pending: 1
skipped: 0
blocked: 0

## Gaps
- gap_id: G-39-6
  truth: "On hide, a room's doors, POIs, vents and detail lines stay visible until the wall/floor fall animation ends, then switch off (PARITY row 19)"
  status: failed
  reason: "User reported: when hiding the room I would like the POI and doors to hide after the wall animation is done, so when the floor disappears"
  severity: minor
  test: 6
  root_cause: "sceneController retains the hiding room's PREVIOUS floor/wall node for the 400 ms fall (revealState.ts, D-06), but EncounterOverlays.tsx builds doors/POIs/vents/detail lines from the CURRENT overlay model only (overlayModel.ts); a hidden room is absent from the player payload (fog), so its overlays vanish on the first frame instead of at the end of the fall"
  artifacts:
    - path: "src/components/domain/ship3d/EncounterOverlays.tsx"
      issue: "overlays rebuilt from current model, no retention for hiding rooms"
    - path: "src/components/domain/ship3d/scene/overlayModel.ts"
      issue: "no notion of hiding-room retention"
    - path: "src/components/domain/ship3d/scene/revealState.ts"
      issue: "hidingRoomIds already gives the retention window to reuse"
  missing:
    - "Retain the previous overlays (doors, POIs, vents, detail lines) of a room while it is in hidingRoomIds, and drop them when its fall ends (not one frame longer, T-39-12)"
    - "Player fog contract preserved: retained items come only from the previous already-seen model, never from new wire data"
    - "Update PARITY row 19 to done/deviation-resolved"
  debug_session: ""
  user_confirmed: "2026-12-09: row 21 accepted; vents left unchanged (not room-gated, D-R1) — plan covers doors, POIs and detail lines"
