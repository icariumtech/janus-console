---
status: testing
phase: 41-map-surfaces-on-3d
source: [41-VERIFICATION.md, 41-DEVICE-CHECK.md]
started: 2026-12-16T20:20:18Z
updated: 2026-12-16T20:20:18Z
---

## Current Test

number: 1
name: iPad GM console: SHIP VIEW and MAP MIRROR cycling
expected: |
  No blank or lost canvas across cycles and reloads; a surface that cannot get a context shows its 2D map; no too-many-contexts warning in the console
awaiting: user response

## Tests

### 1. iPad GM console: SHIP VIEW and MAP MIRROR cycling
expected: No blank or lost canvas across cycles and reloads; a surface that cannot get a context shows its 2D map; no too-many-contexts warning in the console
result: [pending]

### 2. iPad GM console: Map Preview open/close cycling
expected: Single live canvas in the Map Preview panel opens and closes without blanking; no context warning
result: [pending]

### 3. iPad player console: BRIDGE / STATUS / MAP tab cycling, star-map back-navigation focus
expected: Only the active star map is mounted; back navigation (system to galaxy, orbit to system) refocuses the camera; no blank canvas
result: [pending]

### 4. iPad player STATUS tab: gestures and panel legibility
expected: Drag/pinch on the 3D backdrop does not trigger panel clicks or page scroll; panels remain legible and tappable over the live map
result: [pending]

### 5. Phone GM console cycling (GM console only; /terminal/ is not tested at phone size)
expected: No blank or lost canvas; 2D fallback where no context is available
result: [pending]

### 6. Set Ship Location camera snap
expected: Camera snaps on location or deck change and not on routine polls
result: [pending]

### 7. Console shows no too-many-contexts warning (confirms assumption A2)
expected: No WebGL too-many-contexts warning after sustained cycling; guard cleanup precedes R3F teardown
result: [pending]

## Summary

total: 7
passed: 0
issues: 0
pending: 7
skipped: 0
blocked: 0

## Gaps
