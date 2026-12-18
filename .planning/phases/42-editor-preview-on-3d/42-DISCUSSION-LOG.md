# Phase 42: Editor Preview on 3D - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-17
**Phase:** 42-Editor Preview on 3D
**Areas discussed:** POI drag and add gestures, Door drag along a wall, Preview surface and camera, Picking and feedback

---

## POI drag and add gestures
| Question | Options | Chosen |
|---|---|---|
| POI drag | Reuse token drag / tap-select then tap target / free drag | Reuse token drag |
| POI add | Tap empty cell / armed ADD POI button / double-tap | Tap empty cell |
| Cross-room drop | Keep buildPoiRoomMoveEdit / position only / you decide | Keep buildPoiRoomMoveEdit |

## Door drag along a wall
| Question | Options | Chosen |
|---|---|---|
| Grab | Drag icon directly / select then handle | Drag icon directly |
| Snap | Grid step / free 3-decimal | Grid step along wall |
| Wall limits | Clamp to segment / allow another wall | Clamp to its wall segment |

## Preview surface and camera
| Question | Options | Chosen |
|---|---|---|
| 3D default | 3D always with 2D fallback / dev switch | 3D always, 2D fallback |
| Camera | Top-down only / plus orbit | Top-down only |
| Faults | Keep refusing / draw with banner | Keep refusing |

## Picking and feedback
| Question | Options | Chosen |
|---|---|---|
| Tap | Jump + highlight / jump only | Jump + highlight |
| Drag feedback | Ghost + marker, slide home / live-move | Ghost + marker, slide home |
| Edit lag | Hold ghost until re-parse / let it jump | Hold ghost |

## Claude's Discretion
Wrapper API, highlight style, door grid step size, callback mapping.

## Deferred Ideas
Door re-homing to another wall; orbit in the editor.
