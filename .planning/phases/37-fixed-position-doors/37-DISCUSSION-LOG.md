# Phase 37: Fixed-Position Doors - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-01
**Phase:** 37-fixed-position-doors
**Areas discussed:** Door id naming, BROKEN status, How strict rejection is, Conversion & icarium rollout

---

## Pending todo cross-reference

| Option | Description | Selected |
|--------|-------------|----------|
| Leave it deferred | default_view/rotation is not about doors | ✓ |
| Fold it in | Same three skill files | |

## Door id naming

| Option | Description | Selected |
|--------|-------------|----------|
| Readable `<room>_door_N` | Matches somnus/patrol_gunboat/campaign ship | ✓ |
| Pin derived `a__b__index` | Zero state drift, ugly forever | |
| Room-pair id, suffix if needed | New convention | |

| Live state keyed by old ids | | |
|---|---|---|
| Migrate keys | Rewrite encounter_door_status keys | ✓ |
| Accept a reset | GM re-sets state | |

| Id required? | | |
|---|---|---|
| Required, rejected like along; delete deriveId | | ✓ |
| Required on save, derived on load | | |

| Uniqueness | | |
|---|---|---|
| Whole ship/location | | ✓ |
| Per deck | | |

**Notes:** Numbering details and svg_to_map naming left to Claude.

---

## BROKEN status

| Option | Description | Selected |
|--------|-------------|----------|
| Remove everywhere | 5 statuses; runtime/TS/Blender already omit it | ✓ |
| Valid everywhere | 6 statuses | |

| Old BROKEN in a file | | |
|---|---|---|
| Reject naming door; converter rewrites to DAMAGED | | ✓ |
| Silently map to DAMAGED | | |

| Source of truth | | |
|---|---|---|
| Python constant + TS mirror + parity test | | ✓ |
| Shared JSON | | |
| You decide | | |

---

## How strict rejection is

| On load with an invalid door | | |
|---|---|---|
| Render map, drop door, warn GM | | |
| Whole map refuses to render | | ✓ |

| Where GM sees errors (multi) | | |
|---|---|---|
| GM console map preview / editor | | ✓ |
| Server log | | |
| MCP read warnings | | |

| Save-time checks | | |
|---|---|---|
| Structure on server, geometry in editor | | ✓ |
| Structure + geometry everywhere | | |

| Player display on refused map | | |
|---|---|---|
| In-character fault screen | | ✓ |
| Same detailed error as GM | | |

| Strictness scope | | |
|---|---|---|
| Structural strict, geometry lenient | | ✓ |
| Everything strict | | |

---

## Conversion & icarium rollout

| Converter form | | |
|---|---|---|
| Django management command (`convert_doors --dry-run`) | | ✓ |
| tools/ script + separate key migration | | |
| MCP tool | | |

| Edit style | | |
|---|---|---|
| Surgical text patch | | ✓ |
| Load and re-dump | | |

| Rounding | | |
|---|---|---|
| Snap 0.25 if still on wall, else 3 decimals | | ✓ |
| Exact 3 decimals | | |

| Who runs on icarium | | |
|---|---|---|
| Instructions only (runbook) | | ✓ |
| Executor over ssh | | |

| Cronus (untracked) | | |
|---|---|---|
| Commit as-is, then convert | | ✓ |
| Leave it out | | |

| Deploy gap | | |
|---|---|---|
| Runbook order is enough | | ✓ |
| Auto-convert on container start | | |
| Two deploys | | |

---

## Claude's Discretion

- Per-room id counter details; exterior door naming
- svg_to_map single-edge → midpoint position
- TS validator location and warning plumbing
- Fault-screen wording
- Blender status-list sharing mechanism (import vs copy)

## Deferred Ideas

- janus-skills default_view/rotation authoring todo (reviewed, not folded)
