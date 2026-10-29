---
schema_version: 1
open_count: 1
waived_count: 0
fixed_count: 0
total_count: 1
last_updated: 2026-10-29T18:44:30.111Z
---

# Broken Windows Ledger

> Cross-phase defect register. With `workflow.windows_enforce` enabled, `/gsd-ship` blocks while `open_count > 0`.
> Waive with `gsd-tools windows waive <id> "<reason>"` (reason required).
> Mark fixed with `gsd-tools windows fixed <id>`.

| id | phase | kind | file | line | description | status | reason | recorded_at | resolved_at |
|----|-------|------|------|------|-------------|--------|--------|-------------|-------------|
| 1 | 35 | stub | src/components/domain/encounter/renderer/GhostDeckLayer.tsx |  | Ghost layer transform/opacity are React-owned props on the root until 35-08 hands them to GSAP (intentional tracer stub) | open |  | 2026-10-29T18:44:30.111Z |  |

````json
[
  {
    "id": 1,
    "kind": "stub",
    "phase": "35",
    "file": "src/components/domain/encounter/renderer/GhostDeckLayer.tsx",
    "line": null,
    "description": "Ghost layer transform/opacity are React-owned props on the root until 35-08 hands them to GSAP (intentional tracer stub)",
    "status": "open",
    "reason": "",
    "recorded_at": "2026-10-29T18:44:30.111Z",
    "resolved_at": null,
    "milestone": "v3.0"
  }
]
````
