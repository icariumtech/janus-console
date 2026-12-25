---
status: testing
phase: 43-blender-authoring-pipeline
source: [43-VERIFICATION.md]
started: 2026-12-25T19:04:05Z
updated: 2026-12-25T19:40:02Z
---

## Current Test

number: 2
name: First real GitHub Actions run of the docker-publish workflow
expected: |
  backend-test installs Node deps under Node 22, the Blender authoring tests are green with no node_modules skip, and build-and-push is no longer blocked on main.
awaiting: user response

## Tests

### 1. GUI hand-edit loop on a rotated ship (BLND-01)
expected: See 43-VERIFICATION.md "Human Verification Required" item 1 (import somnus copy, hand-edit in Blender GUI, re-import, export, read report and YAML diff).
result: pass

### 2. First real GitHub Actions run of the docker-publish workflow
expected: backend-test installs Node deps under Node 22, the Blender authoring tests are green with no node_modules skip, and build-and-push is no longer blocked on main.
result: [pending]

## Summary

total: 2
passed: 1
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
