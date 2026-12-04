---
status: testing
phase: 38-scene-contract-and-3d-generation
source: [38-VERIFICATION.md]
started: 2026-12-04T05:52:07Z
updated: 2026-12-04T05:52:07Z
---

## Current Test

number: 1
name: Gap 1 on a real display — deck with rooms but no grid centre falls back to 2D
expected: |
  With JANUS_DEV_3D=True, run pnpm run build, restart the server and hard refresh (Ctrl+Shift+R). Open a location whose deckplan has a deck with rooms and no grid centre (no model_settings grid_center, no model.glb). The 2D map draws on both the player display and the GM tactical map. No WebGL canvas mounts and no blank pane appears. Restore the deckplan afterwards.
awaiting: user response

## Tests

### 1. Gap 1 on a real display — deck with rooms but no grid centre falls back to 2D
expected: With JANUS_DEV_3D=True, run pnpm run build, restart the server and hard refresh. On a deckplan deck with rooms and no grid centre, the 2D map draws on both the player display and the GM tactical map. No WebGL canvas mounts and no blank pane appears. Restore the deckplan afterwards.
result: [pending]

### 2. Gap 2 on a real display — rotation: .nan shows the fault screen
expected: Use an uncommitted copy of a deckplan with rotation .nan on one deck, with JANUS_DEV_3D on and off. The player sees DECKPLAN DATA CORRUPT with fixed text only. The GM sees the line "<deck id>: rotation NaN" with the closing line. The browser console shows no JSON parse error, and the update is not dropped. Restore the deckplan afterwards.
result: [pending]

### 3. WR-04 repaint — an accents-only change recolours the room
expected: With JANUS_DEV_3D=True, on a map without model.glb that has a room accent, change only the accent in model settings and refresh. The room colour changes and the room geometry does not.
result: [pending]

### 4. Carried-forward 3D checks (stacked decks, hull, doors, rotation, dev switch, live updates, phone fit)
expected: Stacked decks, stepped hull shells with caps, door bars and hidden rooms on campaign/ship and base_alpha (player and GM). Rotation orientation at 90 on 3D matches the 2D map. Two decks with different rotations give the fault screens on 2D and 3D, the exact GM lines and the editor ROTATION WARNING row. Dev switch off and on for a map with model.glb (DEV caption) and one without. Live hide-room and lock-door updates across two displays. Phone-sized fit. Plan 06's HOLO toggle check is obsolete; use the glb path on the player display under the dev switch instead.
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
