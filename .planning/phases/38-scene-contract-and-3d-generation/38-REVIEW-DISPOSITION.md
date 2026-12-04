---
phase: 38
review: 38-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: fixed
    title: "A map with decks but no usable `grid_center` renders nothing in 3D instead of falling back to 2D (known open item)"
  - id: WR-02
    severity: warning
    disposition: fixed
    title: "`.nan` or `.inf` deck rotation puts invalid JSON on the player SSE and GM listing wires, so the \"invalid rotation\" fault screen is unreachable"
  - id: WR-03
    severity: warning
    disposition: fixed
    title: "The fault gate fails open when a validator throws"
  - id: WR-04
    severity: warning
    disposition: fixed
    title: "Room accent changes do not rebuild or repaint, so accent colours go stale"
  - id: WR-05
    severity: warning
    disposition: fixed
    title: "`drawableOf` runs `buildSceneModel` unguarded in the parent view's render, so malformed geometry takes down the whole encounter view"
  - id: IN-01
    severity: info
    disposition: open
    title: "The model is built twice per render path, so the same warning or error is logged twice"
  - id: IN-02
    severity: info
    disposition: open
    title: "`_has_non_finite` and `_wired` stop at depth 8, so a non-finite float nested deeper would still ship bare"
  - id: IN-03
    severity: info
    disposition: open
    title: "The all-decks listing now also exposes `doors` and unfiltered accents to every client"
open: 3
total: 8
recorded: 2026-12-04T05:00:00.000Z
---

# Phase 38: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | fixed | 38-14 (fb5db22); confirmed resolved by incremental review 2c9793d |
| WR-02 | warning | fixed | 38-15 (e8e20b6, 7871629); confirmed resolved by incremental review 2c9793d |
| WR-03 | warning | fixed | 38-16 (0a0ccbd); confirmed resolved by incremental review 2c9793d |
| WR-04 | warning | fixed | 38-16 (ee6b9f7); confirmed resolved by incremental review 2c9793d |
| WR-05 | warning | fixed | quick 261203-xbm (e4040fb) |
| IN-01 | info | open | - (id reused: earlier IN-01 "console warnings repeat on every poll" was open and is replaced) |
| IN-02 | info | open | - (id reused: earlier IN-02 "ghost deck with no id inherits active deck id" was open and is replaced) |
| IN-03 | info | open | not reported by the current (incremental) review; kept from the first review |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row — the id is taken — and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
