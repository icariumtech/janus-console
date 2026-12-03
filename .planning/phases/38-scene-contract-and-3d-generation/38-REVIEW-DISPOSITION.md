---
phase: 38
review: 38-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: open
    title: "A map with decks but no usable `grid_center` renders nothing in 3D instead of falling back to 2D (known open item)"
  - id: WR-02
    severity: warning
    disposition: open
    title: "`.nan` or `.inf` deck rotation puts invalid JSON on the player SSE and GM listing wires, so the \"invalid rotation\" fault screen is unreachable"
  - id: WR-03
    severity: warning
    disposition: open
    title: "The fault gate fails open when a validator throws"
  - id: WR-04
    severity: warning
    disposition: open
    title: "Room accent changes do not rebuild or repaint, so accent colours go stale"
  - id: IN-01
    severity: info
    disposition: open
    title: "Console warnings repeat on every poll and several times per build"
  - id: IN-02
    severity: info
    disposition: open
    title: "A ghost deck with no id inherits the active deck id, which can create duplicate hull node ids"
  - id: IN-03
    severity: info
    disposition: open
    title: "The all-decks listing now also exposes `doors` and unfiltered accents to every client"
open: 7
total: 7
recorded: 2026-12-03T20:31:36.815Z
---

# Phase 38: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | open | - |
| WR-02 | warning | open | - |
| WR-03 | warning | open | - |
| WR-04 | warning | open | - |
| IN-01 | info | open | - |
| IN-02 | info | open | - |
| IN-03 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row — the id is taken — and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
