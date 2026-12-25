---
status: complete
phase: 37-fixed-position-doors
source: [37-VERIFICATION.md]
started: 2026-12-02T00:00:00Z
updated: 2026-12-02T23:05:49.313Z
---

## Current Test

[testing complete]

## Tests

### 1. GM map and player display, one converted ship at a time (cronus, somnus, campaign ship, base_alpha, patrol_gunboat, demeter)
expected: Every door sits where it did before the conversion and shows the same state (compare with core/tests/fixtures/doors/before_snapshots.json). The only expected difference is demeter's corridor_2_b door, which was never drawn before this phase. Run `pnpm run build`, start the server, hard refresh (Ctrl+Shift+R); repeat in /terminal/ as a player.
result: pass

### 2. Hologram door status on cronus and demeter after the glb rebuild
expected: Door status colours (LOCKED, SEALED, DAMAGED) apply to the same doors as before.
result: pass

### 3. Fault path in the GM deckplan editor (type an along line into a door entry, then save)
expected: The preview shows the door warning strip; the save is refused with HTTP 400 naming the door and the file on disk is unchanged; the GM sees the detailed error; the player display shows only DECKPLAN DATA CORRUPT // SCHEMATIC UNAVAILABLE with no ids, room or deck names.
result: pass

### 4. GM-only dropped-door notice on the live GM encounter map for demeter
expected: The notice lists the corridor_2_b door as not drawn with its reason, and no player display shows it.
result: pass

### 5. Decision: demeter door corridor_2_b_door_0 (both rooms corridor_2_b, at 14.5,66; pre-existing, never drawn)
expected: Either fix the data in a follow-up or accept the GM warning as the permanent state.
result: pass
note: "User answered pass; recorded as accepting the GM warning as the permanent state (no follow-up fix)."

### 6. Decision: stale `along` teaching in DATA_DIRECTORY_GUIDE.md (lines 388-412) and root CONTEXT.md (line 57)
expected: Those author-facing docs describe only fixed-position doors with explicit ids (fix now, or defer explicitly).
result: issue
reported: "fix"
severity: minor

### 7. icarium rollout by an operator following docs/runbooks/convert-doors.md
expected: Backup first, deploy, --dry-run, stop app and mcp, real conversion, --check, restart; live door state keys migrate. Not performed in this phase.
result: skipped
reason: "Deferred follow-up: Lets deffer Test 7 and 8 to a new phase.  These are hard to test until I have the new skills deployed"

### 8. Publish janus-skills commit 8550e29 and merge the console branch
expected: The schema sync workflow refreshes janus-skills/resources/schema-encounters.md (currently still shows along: 0.5).
result: skipped
reason: "Deferred follow-up: Lets deffer Test 7 and 8 to a new phase.  These are hard to test until I have the new skills deployed"

### 9. Review the flagged prohibition: plans 37-06, 37-11 and 37-12 say this phase must not change live icarium data
expected: A human confirms that the runbook (text for a person to run later, backup first) meets the prohibition as written, or records an accepted exception.
result: pass

## Summary

total: 9
passed: 6
issues: 1
pending: 0
skipped: 2
blocked: 0

## Gaps

- gap_id: G-37-6
  truth: "Author-facing docs (DATA_DIRECTORY_GUIDE.md door section ~lines 380-412, root CONTEXT.md line 57) describe only fixed-position doors with explicit ids; nothing teaches `along` or derived ids"
  status: resolved
  resolved_by: 37-14-PLAN.md
  resolved_at: 2026-12-02
  reason: "User reported: fix (chose to fix stale along teaching in this phase rather than defer)"
  severity: minor
  test: 6
  root_cause: "No Phase 37 plan included DATA_DIRECTORY_GUIDE.md or root CONTEXT.md in its file list (flagged as SC5 warning in 37-VERIFICATION.md), so the pre-phase door teaching survived: the guide presents B-rel `along` as the preferred form, says ids are optional and derived as ${roomA}__${roomB}__index, and its checklist still accepts `along`; CONTEXT.md's glossary says YAML places doors by `along: 0..1`."
  artifacts:
    - path: "DATA_DIRECTORY_GUIDE.md"
      issue: "Door section (~lines 380-412) teaches `along` (B-rel) as preferred, optional derived ids; checklist line 834 accepts `along` (B-rel) or `position` (B-pos)"
    - path: "CONTEXT.md"
      issue: "Line 57 domain glossary says door placement is `along: 0..1`, not (x, y, angle) in YAML"
  missing:
    - "Rewrite the DATA_DIRECTORY_GUIDE.md doors block to the single fixed-position form: required unique `id`, `rooms`, `position {x, y, angle}`, optional width/type, status from OPEN|CLOSED|LOCKED|SEALED|DAMAGED; state that `along` is refused on save/load and point to docs/runbooks/convert-doors.md for legacy files; align with docs/schemas/schema-encounters.md"
    - "Fix the DATA_DIRECTORY_GUIDE.md checklist line (~834) to require explicit id and a position on a shared edge, no `along`"
    - "Rewrite CONTEXT.md line 57 to say YAML stores each door's explicit id and fixed (x, y, angle); `along` is no longer accepted"
    - "Verification: grep -n along DATA_DIRECTORY_GUIDE.md CONTEXT.md returns only the 'along is refused' / legacy-conversion mention"
  debug_session: ""

## Deferred Follow-Ups

- test: 7
  idea: "Lets deffer Test 7 and 8 to a new phase.  These are hard to test until I have the new skills deployed"
  deferred_at: 2026-12-02
- test: 8
  idea: "Lets deffer Test 7 and 8 to a new phase.  These are hard to test until I have the new skills deployed"
  deferred_at: 2026-12-02
