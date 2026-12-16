---
phase: 41-map-surfaces-on-3d
review: 41-REVIEW.md
---

# Code review disposition — phase 41

| ID | Severity | Disposition | Note |
|----|----------|-------------|------|
| WR-01 | Warning | open | webglcontextlost is treated as permanent; no restore listener. Check on device (41-DEVICE-CHECK Check 7). |
| WR-02 | Warning | open | Refused WebGL lease is sticky until the surface re-enables (by design per 41-02 notes). |
| IN-01 | Info | open | Pre-existing debug console.log and unguarded fetch in SharedConsole.tsx. |
| IN-02 | Info | open | `d: any` on door data carried over from old MapPreview. |
| IN-03 | Info | open | forceContextLoss in effect cleanup; latent without StrictMode. |
