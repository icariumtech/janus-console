---
status: testing
phase: 41-map-surfaces-on-3d
source: [41-VERIFICATION.md, 41-DEVICE-CHECK.md]
started: 2026-12-16T20:20:18Z
updated: 2026-12-17T01:00:00Z
---

## Current Test

number: 7
name: Console shows no too-many-contexts warning (confirms assumption A2)
expected: |
  No WebGL too-many-contexts warning after sustained cycling; guard cleanup precedes R3F teardown
awaiting: user response

## Tests

### 1. iPad GM console: SHIP VIEW and MAP MIRROR cycling
expected: No blank or lost canvas across cycles and reloads; a surface that cannot get a context shows its 2D map; no too-many-contexts warning in the console
result: pass
note: "No blanking. Per switch the console logs 'ship3d: unknown POI icon "marker"; drawing the fallback marker', 'THREE.WebGLRenderer: Context Lost.' and 'WebGL: INVALID_OPERATION: loseContext: context already lost'. The latter two are the expected teardown (review IN-03, redundant forceContextLoss); the POI icon warning is cosmetic: 'marker' is not a registered icon name."


### 2. iPad GM console: Player View card (replaces the Map Preview panel)
expected: ENCOUNTER view shows a floating PLAYER VIEW card at the lower left, its left edge lined up with the map caption. The rotate, orbit/top-down and vents buttons are at the bottom centre; no 'add a token' text; no RESET VIEW in the card. It matches the player screen exactly: same deck, rotation, zoom and pan, revealed rooms, doors, vents and tokens, and it follows GM and player changes (pinch or drag on /terminal/ and the card follows). It is view-only. The tactical map never blanks; no context warning
result: pass

### 3. iPad player console: BRIDGE / STATUS / MAP tab cycling, star-map back-navigation focus
expected: Only the active star map is mounted; back navigation (system to galaxy, orbit to system) refocuses the camera; no blank canvas
result: pass

### 4. iPad player STATUS tab: gestures and panel legibility
expected: Drag/pinch on the 3D backdrop does not trigger panel clicks or page scroll; panels remain legible and tappable over the live map
result: pass

### 5. Phone GM console cycling (GM console only; /terminal/ is not tested at phone size)
expected: No blank or lost canvas; 2D fallback where no context is available
result: skipped
reason: "Not required: neither /terminal/ nor /gmconsole/ is tested at phone size (user, 2026-12-17)"

### 6. Set Ship Location camera snap
expected: Camera snaps on location or deck change and not on routine polls
result: pass

### 7. Console shows no too-many-contexts warning (confirms assumption A2)
expected: No WebGL too-many-contexts warning after sustained cycling; guard cleanup precedes R3F teardown
result: [pending]

## Summary

total: 7
passed: 5
issues: 0
pending: 1
skipped: 1
blocked: 0

## Gaps
