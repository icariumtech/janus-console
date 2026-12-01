---
phase: 36
review: 36-REVIEW.md
titles: json
findings:
  - id: WR-03
    severity: warning
    disposition: open
    title: "Nothing tests that slide frames reach the `below` shaft part"
  - id: IN-05
    severity: info
    disposition: open
    title: "The `SHAFT_BELOW_KEY` doc comment split the `ACTIVE_LAYER_KEY` doc comment from its constant"
  - id: IN-06
    severity: info
    disposition: open
    title: "Edge and back-edge paths are only checked for a leading `M`"
  - id: IN-07
    severity: info
    disposition: open
    title: "The shade face hardcodes `#000` and `HIDDEN_COLUMN` is a shared mutable object"
  - id: IN-08
    severity: info
    disposition: open
    title: "Every slide frame computes the whole shaft frame twice"
  - id: WR-01
    severity: warning
    disposition: open
    title: "`toggle_room` is a non-atomic read-modify-write that can pair one location's map with another location's owner"
  - id: WR-02
    severity: warning
    disposition: open
    title: "The room-visibility POST stores any JSON value as the visibility map"
  - id: IN-01
    severity: info
    disposition: open
    title: "The POST clears the owner even when the posted map is for the current location, so the owner rule is moot after \"show all\" or \"hide all\""
  - id: IN-02
    severity: info
    disposition: open
    title: "Validity counts a stop in a non-string `room` that the ghost wire drops"
  - id: IN-03
    severity: info
    disposition: open
    title: "Three near-identical shaft-size normalisation loops on the client"
  - id: IN-04
    severity: info
    disposition: open
    title: "In the schema doc, the P7 paragraph precedes P6"
open: 11
total: 11
recorded: 2026-11-30T15:11:07.691Z
---

# Phase 36: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-03 | warning | open | - |
| IN-05 | info | open | - |
| IN-06 | info | open | - |
| IN-07 | info | open | - |
| IN-08 | info | open | - |
| WR-01 | warning | open | - (not in the current review) |
| WR-02 | warning | open | - (not in the current review) |
| IN-01 | info | open | - (not in the current review) |
| IN-02 | info | open | - (not in the current review) |
| IN-03 | info | open | - (not in the current review) |
| IN-04 | info | open | - (not in the current review) |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
Set `deferred` by hand and put the reason in the Source cell; both are preserved. A `|` in the reason is kept as prose and escaped on the next run.
Re-running the gate keeps every row it can. A row the current review no longer reports is kept and its Source cell flagged, so a finding does not leave this record silently. ONE exception: when a finding id is REUSED by a different finding, the earlier decision cannot keep a row — the id is taken — and it is dropped. A RECORDED decision (anything but `open`) is named on the console when that happens; a row still at `open` is replaced silently, because `open` records no decision to lose.
