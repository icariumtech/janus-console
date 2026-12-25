---
status: complete
phase: 38-scene-contract-and-3d-generation
source: [38-VERIFICATION.md]
started: 2026-12-04T05:52:07Z
updated: 2026-12-06T20:30:17.218Z
---

## Current Test

[testing complete]

## Tests

### 1. Gap 1 on a real display — deck with rooms but no grid centre falls back to 2D
expected: With JANUS_DEV_3D=True, run pnpm run build, restart the server and hard refresh. On a deckplan deck with rooms and no grid centre, the 2D map draws on both the player display and the GM tactical map. No WebGL canvas mounts and no blank pane appears. Restore the deckplan afterwards.
result: pass

### 2. Gap 2 on a real display — rotation: .nan shows the fault screen
expected: Use an uncommitted copy of a deckplan with rotation .nan on one deck, with JANUS_DEV_3D on and off. The player sees DECKPLAN DATA CORRUPT with fixed text only. The GM sees the line "<deck id>: rotation NaN" with the closing line. The browser console shows no JSON parse error, and the update is not dropped. Restore the deckplan afterwards.
result: pass

### 3. WR-04 repaint — an accents-only change recolours the room
expected: With JANUS_DEV_3D=True, on a map without model.glb that has a room accent, change only the accent in model settings and refresh. The room colour changes and the room geometry does not.
result: pass

### 4. Carried-forward 3D checks (stacked decks, hull, doors, rotation, dev switch, live updates, phone fit)
expected: Stacked decks, stepped hull shells with caps, door bars and hidden rooms on campaign/ship and base_alpha (player and GM). Rotation orientation at 90 on 3D matches the 2D map. Two decks with different rotations give the fault screens on 2D and 3D, the exact GM lines and the editor ROTATION WARNING row. Dev switch off and on for a map with model.glb (DEV caption) and one without. Live hide-room and lock-door updates across two displays. Phone-sized fit (dropped 2026-12-06: the terminal is never tested on a phone). Plan 06's HOLO toggle check is obsolete; use the glb path on the player display under the dev switch instead.
result: pass
progress: |
  4a pass (stacked decks, stepped hull with caps, doors, hidden rooms; uat_hull fixture). 4b pass (uat_rot90). 4c pass (uat_rotmix).
  4e pass: live hide-room and lock-door updates reach both displays. Observation: in the 3D view the GM cannot yet show/hide individual rooms or open/close doors (3D is view-only for now).
  4f not required: the /terminal/ player display is never tested on a phone (project decision 2026-12-06).
  4g pass (glb path on the player display under the dev switch).
  4d pass: dev switch on shows 3D PREVIEW (DEV) caption top-left on both cronus (glb) and base_alpha (generated); off shows 2D on both. (Caption appears on both paths, not glb only.)

## Summary

total: 4
passed: 4
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

## Deferred Follow-Ups

- test: 4
  idea: "3D view should let the GM show/hide individual rooms and open/close doors; today only the 2D view can."
  deferred_at: 2026-12-06
