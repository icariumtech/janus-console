---
status: testing
phase: 40-3d-encounter-view-tokens-decks-shafts
source: [40-VERIFICATION.md]
started: 2026-12-09T00:00:00Z
updated: 2026-12-09T00:00:00Z
---

## Current Test

number: 1
name: Token drag with mouse and touch
expected: |
  Camera stays still while dragging a token; disc snaps to the cell; a refused drop slides back (PARITY 33).
awaiting: user response

## Tests

### 1. Token drag with mouse and touch
expected: Camera stays still, disc snaps to cell, refused drop slides back (PARITY 33).
result: [pending]

### 2. Placement round trip on two displays
expected: Arm a palette token, tap a room cell, token appears on GM and player displays. Also decide W6: should a refused placement stay armed? (PARITY 34)
result: [pending]

### 3. Glyphs and discs on a real canvas
expected: Status glyphs and token discs legible incl. font coverage and the 80 degree limit (PARITY 35, 36).
result: [pending]

### 4. Token card legibility
expected: Token card text legible, 44 px rows (PARITY 35).
result: [pending]

### 5. Shaft stubs and GM deck jump
expected: GM tap on a stub switches the deck on every display; labels readable and non-overlapping (PARITY 39).
result: [pending]

### 6. Deck crossfade
expected: Smooth crossfade, camera unmoved, reduced-motion cuts (PARITY 40).
result: [pending]

### 7. Reload and reconnect of a player display
expected: Deck, camera mode and reveal restored (PARITY 41).
result: [pending]

### 8. WebGL and touch on GM console with tokens loaded
expected: Renders and responds on touch (not a /terminal/ phone check).
result: [pending]

### 9. Live SSE round trip
expected: A GM move appears on a second player display without reload.
result: [pending]

### 10. Live deploy check AR-40-02 on icarium
expected: Every GM account has is_staff=True (command in 40-VERIFICATION.md frontmatter / 40-01-SUMMARY.md), otherwise GM token writes return 403.
result: [pending]

## Summary

total: 10
passed: 0
issues: 0
pending: 10
skipped: 0
blocked: 0

## Gaps
