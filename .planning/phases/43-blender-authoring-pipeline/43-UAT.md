---
status: testing
phase: 43-blender-authoring-pipeline
source: [43-VERIFICATION.md]
started: 2026-12-25T19:04:05Z
updated: 2026-12-25T19:04:05Z
---

## Current Test

number: 1
name: GUI hand-edit loop on a rotated ship (BLND-01, roadmap success criterion 1)
expected: |
  Ship root is rotated and rooms are not baked; re-import lists the hand-moved room by janus_id and resets it; hull edits and the prop survive re-import; export writes model.glb with the edited hull and prop (no rooms/doors); the stretched room appears in deckplan.yaml as a polygon room with comments kept; a second export prints no YAML change.
awaiting: user response

## Tests

### 1. GUI hand-edit loop on a rotated ship (BLND-01)
expected: See 43-VERIFICATION.md "Human Verification Required" item 1 (import somnus copy, hand-edit in Blender GUI, re-import, export, read report and YAML diff).
result: [pending]

### 2. First real GitHub Actions run of the docker-publish workflow
expected: backend-test installs Node deps under Node 22, the Blender authoring tests are green with no node_modules skip, and build-and-push is no longer blocked on main.
result: [pending]

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
