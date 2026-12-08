---
status: testing
phase: 39-3d-encounter-view-camera-fog-doors-pois
source: [39-VERIFICATION.md]
started: 2026-12-08T22:27:24Z
updated: 2026-12-08T22:27:24Z
---

## Current Test

number: 1
name: Switch the GM camera between top-down and orbit several times, then reset the view
expected: |
  Projection changes each time, the rest pose resets, the canvas keeps drawing with bloom intact
awaiting: user response

## Tests

### 1. Switch the GM camera between top-down and orbit several times on the player display and the GM console, then reset the view
expected: Projection changes each time, the rest pose resets, the canvas keeps drawing with bloom intact
result: [pending]

### 2. Reveal then hide a room on a player display and watch the vanishing room frame by frame
expected: No one-frame flicker; the room is removed only when its fall ends
result: [pending]

### 3. On a device, swap the camera mode and confirm bloom still renders
expected: Bloom visible after the swap; degrades only through DPR then bloom
result: [pending]

### 4. On a mid-range touch device, pan, zoom and twist the encounter view with one and two fingers, and read the labels
expected: Smooth frame rate, no page scroll or zoom, labels readable (touch and frame rate only; phone-size checks out of scope)
result: [pending]

### 5. Decide whether hidden-room identifiers on the wire are acceptable (Warning W-1)
expected: Either accept and record as an accepted risk, or ask for room-level withholding with a plan
result: [pending]

### 6. Decide PARITY rows 17, 18, 19, 20 and 21 (pending-user-decision)
expected: Accept or reject each 3D-versus-2D difference; the Phase 47 gate cannot pass until each is decided
result: [pending]

## Summary

total: 6
passed: 0
issues: 0
pending: 6
skipped: 0
blocked: 0

## Gaps
