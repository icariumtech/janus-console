---
phase: 42-editor-preview-on-3d
plan: 06
subsystem: ui
tags: [deckplan-editor, ship3d, picking, device-gate, checkpoint]
status: complete

requires:
  - phase: 42-editor-preview-on-3d
    provides: "plan 04 gesture probe and pick constants; plan 12 editor overlay (POI decals)"
provides:
  - "Recorded outcome of the picking prototype gate; EDITOR_PROXY_HALF_PX and EDITOR_TAP_MAX_MOVE_PX stay as built"
affects: [42-07, 42-08, 42-09, 42-10, 42-11]

requirements-completed: []

coverage:
  - id: D1
    description: "Picking gate on the GM laptop (mouse and trackpad) and the GM console's secondary touch screen: an element drag never pans, a pan never picks, a tap or click picks the intended element"
    requirement: EDIT-07
    verification:
      - kind: manual
        ref: "device check with ?editorProbe=1 on cronus (doors, rooms), patrol_gunboat and demeter (POIs)"
        status: pass
    human_judgment: true
---

# Phase 42 Plan 06: Touch-picking prototype gate Summary

Human device gate, recorded from the user's reports. No constant changed and no file was edited by this plan.

## Outcome

gate: approved

## Devices and results

- Devices: the GM laptop with mouse and trackpad, and the GM console's secondary touch screen.
- First run (cronus, deck B opened first): every pan, zoom, door, room-label, floor-add, clear and element-drag check passed with the mouse and trackpad, and with a finger for pan, element-drag and pinch. Cronus has no POIs, so POI picking was not exercised.
- Findings from the first run, none of them blocking:
  - Pinch zoom works but stops short of full zoom and does not feel natural when the two fingers move at different rates. This is the shared 3D camera control, not a picking constant; left alone.
  - Doors draw small at the default zoom but pick correctly through the 44 px proxy.
  - A floor tap with a finger read PRESS floor then DEAD (a press of 300 ms or more, or jitter over 10 px, is DEAD by design). The user does not plan to edit with touch, so the tap constants are not tuned.
  - POI decals did not render in the editor at all (patrol_gunboat, demeter). Cause: the editor passed no overlay. Closed by gap plan 42-12.
- Second run (after 42-12): POI decals render and POI pick, press-and-drag and the door-beside-POI case all pass with the mouse and the touch screen.
- Miss count on dense corners: no misses reported.
- Constants: unchanged (`EDITOR_PROXY_HALF_PX`, `EDITOR_TAP_MAX_MOVE_PX`; `DRAG_THRESHOLD_PX` is the Phase 40 value).

## Notes for later plans

- The editor is used mostly with keyboard and mouse or trackpad; touch is a secondary input, so plan 11's touch-only step is a confirmation, not a tuning pass.
- A door-size or contrast bump belongs with plan 10's door ghost bar if wanted; not required by the gate.
