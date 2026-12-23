---
status: testing
phase: 42-editor-preview-on-3d
source: [42-VERIFICATION.md]
started: 2026-12-23T22:16:45Z
updated: 2026-12-23T22:16:45Z
---

## Current Test

number: 1
name: Cross-room drop and floor tap in the browser, with Ctrl+Z
expected: |
  The dragged POI appears under the target room's poi list with its label, description and comments intact, and only its position changed. The floor-tap item lands under the poi key. Each Ctrl+Z restores the previous buffer exactly. The 3D preview and the parse agree after each step.
awaiting: user response

## Tests

### 1. Cross-room drop and floor tap in the browser, with Ctrl+Z
expected: The dragged POI appears under the target room's poi list with its label, description and comments intact, and only its position changed. The floor-tap item lands under the poi key. Each Ctrl+Z restores the previous buffer exactly. The 3D preview and the parse agree after each step.
result: [pending]

### 2. Decide the flow-style target room case
expected: A recorded decision: accept the position-only fallback (POI stays in its old room at the new coordinates), refuse the drop (no edit, ghost slides home), or support flow-style target rooms.
result: [pending]

### 3. Decide whether a flow-style room left as poi: [] accepts a later add or drop
expected: A recorded decision: accept the silent refusal, or extend the flow-list insertion.
result: [pending]

### 4. Deck-tab crossfade pose (42-11, PARITY row 53)
expected: The crossfade pose is confirmed on the device before PARITY row 53 is flipped.
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
