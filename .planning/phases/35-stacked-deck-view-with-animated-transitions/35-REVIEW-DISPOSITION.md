---
phase: 35
review: 35-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: fixed
    title: "The `bundleIsCurrent` deck gate can freeze the GM map permanently and disable the deck selector"
  - id: WR-02
    severity: warning
    disposition: fixed
    title: "`build_deck_hulls` forwards unvalidated `level`, `unit_size` and `rotation` values to players"
  - id: IN-01
    severity: info
    disposition: open
    title: "The room-outline fallback step depends on the active deck and on fog state, unlike the hull stage"
  - id: IN-02
    severity: info
    disposition: open
    title: "`normalizeHull` is re-run (with `console.warn`) per deck on every spacing recompute"
open: 2
total: 4
recorded: 2026-11-16T18:49:02.510Z
---

# Phase 35: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | fixed | 35-REVIEW-FIX.md |
| WR-02 | warning | fixed | 35-REVIEW-FIX.md |
| IN-01 | info | open | - |
| IN-02 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row — the id is taken — and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
