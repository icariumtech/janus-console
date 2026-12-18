---
phase: 41-map-surfaces-on-3d
review: 41-REVIEW.md
---

# Code review disposition — phase 41

| ID | Severity | Disposition | Note |
|----|----------|-------------|------|
| CR-01 | Critical | fixed | `set_player_pose` now skips the write and broadcast for a stale, already-stored or already-clear pose (test added). |
| WR-01 | Warning | fixed | The deck is no longer part of the pose match: a deck switch keeps the player camera (D-19), so the card keeps following. |
| WR-02 | Warning | open | A stored pose is hidden, not cleared, when the view changes; it can resurface when the wire matches again. Advisory. |
| WR-03 | Warning | open | Two reports per gesture; the server now ignores an identical repeat, a mid-ease report can still arrive last. Advisory. |
| WR-04 | Warning | open | Reporting needs sessionStorage (a refused storage disables the mirror only). Advisory. |
| WR-05 | Warning | open | (earlier WR-01) webglcontextlost is treated as permanent. Check on device. |
| WR-06 | Warning | open | (earlier WR-02) Refused WebGL lease is sticky until the surface re-enables (by design per 41-02 notes). |
| IN-01 | Info | open | Pre-existing debug console.log and unguarded fetch in SharedConsole.tsx. |
| IN-02 | Info | open | `d: any` on door data carried over from the old MapPreview. |
| IN-03 | Info | open | forceContextLoss in effect cleanup; latent without StrictMode. |
| IN-04 | Info | open | Loose pose bounds; camera-controls clamping absorbs them. |
| IN-05 | Info | open | `as never` cast on `locationData` in PlayerViewCard (the GM ActiveView types it narrowly). |
| IN-06 | Info | fixed | `applied` can no longer be true for a dropped request: a stale pose returns before the compare. |
