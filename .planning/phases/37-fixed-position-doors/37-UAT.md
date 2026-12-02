---
status: testing
phase: 37-fixed-position-doors
source: [37-VERIFICATION.md]
started: 2026-12-02T00:00:00Z
updated: 2026-12-02T00:00:00Z
---

## Current Test

number: 1
name: GM map and player display, one converted ship at a time
expected: |
  Every door sits where it did before the conversion and shows the same state. The only expected difference is demeter's corridor_2_b door, which was never drawn before this phase.
awaiting: user response

## Tests

### 1. GM map and player display, one converted ship at a time (cronus, somnus, campaign ship, base_alpha, patrol_gunboat, demeter)
expected: Every door sits where it did before the conversion and shows the same state (compare with core/tests/fixtures/doors/before_snapshots.json). The only expected difference is demeter's corridor_2_b door, which was never drawn before this phase. Run `pnpm run build`, start the server, hard refresh (Ctrl+Shift+R); repeat in /terminal/ as a player.
result: [pending]

### 2. Hologram door status on cronus and demeter after the glb rebuild
expected: Door status colours (LOCKED, SEALED, DAMAGED) apply to the same doors as before.
result: [pending]

### 3. Fault path in the GM deckplan editor (type an along line into a door entry, then save)
expected: The preview shows the door warning strip; the save is refused with HTTP 400 naming the door and the file on disk is unchanged; the GM sees the detailed error; the player display shows only DECKPLAN DATA CORRUPT // SCHEMATIC UNAVAILABLE with no ids, room or deck names.
result: [pending]

### 4. GM-only dropped-door notice on the live GM encounter map for demeter
expected: The notice lists the corridor_2_b door as not drawn with its reason, and no player display shows it.
result: [pending]

### 5. Decision: demeter door corridor_2_b_door_0 (both rooms corridor_2_b, at 14.5,66; pre-existing, never drawn)
expected: Either fix the data in a follow-up or accept the GM warning as the permanent state.
result: [pending]

### 6. Decision: stale `along` teaching in DATA_DIRECTORY_GUIDE.md (lines 388-412) and root CONTEXT.md (line 57)
expected: Those author-facing docs describe only fixed-position doors with explicit ids (fix now, or defer explicitly).
result: [pending]

### 7. icarium rollout by an operator following docs/runbooks/convert-doors.md
expected: Backup first, deploy, --dry-run, stop app and mcp, real conversion, --check, restart; live door state keys migrate. Not performed in this phase.
result: [pending]

### 8. Publish janus-skills commit 8550e29 and merge the console branch
expected: The schema sync workflow refreshes janus-skills/resources/schema-encounters.md (currently still shows along: 0.5).
result: [pending]

## Summary

total: 8
passed: 0
issues: 0
pending: 8
skipped: 0
blocked: 0

## Gaps
