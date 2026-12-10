---
status: complete
phase: 40-3d-encounter-view-tokens-decks-shafts
source: [40-VERIFICATION.md]
started: 2026-12-09T00:00:00Z
updated: 2026-12-10T22:38:15.950Z
---

## Current Test

[testing complete]

## Tests

### 1. Token drag with mouse and touch
expected: Camera stays still, disc snaps to cell, refused drop slides back (PARITY 33).
result: pass

### 2. Placement round trip on two displays
expected: Arm a palette token, tap a room cell, token appears on GM and player displays. Also decide W6: should a refused placement stay armed? (PARITY 34)
result: pass

### 3. Glyphs and discs on a real canvas
expected: Status glyphs and token discs legible incl. font coverage and the 80 degree limit (PARITY 35, 36).
result: pass

### 4. Token card legibility
expected: Token card text legible, 44 px rows (PARITY 35).
result: issue
reported: "There is a white artifact in the lower right corner and for some reason when I go to the bottom or right of the card it kind of highlights a little section (screenshots: token card shows a white square in the bottom-right chamfer corner; a lighter strip appears along the right/bottom edge on hover)"
severity: cosmetic

### 5. Shaft stubs and GM deck jump
expected: GM tap on a stub switches the deck on every display; labels readable and non-overlapping (PARITY 39).
result: pass

### 6. Deck crossfade
expected: Smooth crossfade, camera unmoved, reduced-motion cuts (PARITY 40).
result: pass

### 7. Reload and reconnect of a player display
expected: Deck, camera mode and reveal restored (PARITY 41).
result: pass

### 8. WebGL and touch on GM console with tokens loaded
expected: Renders and responds on touch (not a /terminal/ phone check).
result: pass

### 9. Live SSE round trip
expected: A GM move appears on a second player display without reload.
result: pass

### 10. Live deploy check AR-40-02 on icarium
expected: Every GM account has is_staff=True (command in 40-VERIFICATION.md frontmatter / 40-01-SUMMARY.md), otherwise GM token writes return 403.
result: pass

## Summary

total: 10
passed: 9
issues: 1
pending: 0
skipped: 0
blocked: 0

## Gaps
- gap_id: G-40-4
  truth: "Token card text legible, 44 px rows (PARITY 35), with clean panel chrome"
  status: failed
  reason: "User reported: white artifact in the lower right corner and when going to the bottom or right of the card a small section highlights"
  severity: cosmetic
  test: 4
  root_cause: "TokenCard sets overflowY:'auto' (overflow-x then computes to auto too). The ChamferEdges br/tl SVGs are positioned at right:-1/bottom:-1 (left:-1/top:-1), spilling 1px past the padding box, which counts as scrollable overflow. The browser therefore shows a scrollbar: its white scrollbar corner is the lower-right artifact, and the track/thumb lighting up on hover near the right/bottom edge is the highlighted section. PoiCard/RoomCard do not show it because RoomCard uses overflow:hidden and PoiCard only scrolls when content exceeds max height."
  artifacts:
    - path: "src/components/domain/ship3d/ui/TokenCard.tsx"
      issue: "overflowY:'auto' with no overflowX:'hidden' and no scrollbar styling; clips scrollable overflow created by ChamferEdges"
    - path: "src/components/domain/ship3d/ui/ChamferEdges.tsx"
      issue: "SVGs offset -1px outside the padding box create 1px scrollable overflow in any scroll-container parent"
  missing:
    - "Set overflowX:'hidden' on the TokenCard root (keep overflowY:'auto' for tall cards) and hide or theme the scrollbar (scrollbarWidth:'thin' + teal colour, or none)"
    - "Add a TokenCard test asserting overflowX is hidden"
  debug_session: ""
