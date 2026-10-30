---
phase: 35
review: 35-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: open
    title: "`api_encounter_all_decks` (and `api_encounter_map_data`) serve unfiltered hidden-room geometry with no authentication"
  - id: WR-02
    severity: warning
    disposition: open
    title: "The fog predicate fails open for any non-`False` falsy visibility value"
  - id: WR-03
    severity: warning
    disposition: open
    title: "The \"allowlist at every nesting depth\" claim is false for `polygon` and `holes`"
  - id: WR-04
    severity: warning
    disposition: fixed
    title: "`dropCollidingRooms` throws on a non-array `rooms`, which would crash the map render"
  - id: WR-05
    severity: warning
    disposition: open
    title: "A rotation change and a deck change in the same request leave the iso active wrapper keyed to one deck but drawing the other"
  - id: IN-01
    severity: info
    disposition: open
    title: "Level default mismatch between ghost selection and the emitted level"
  - id: IN-02
    severity: info
    disposition: open
    title: "New player payload fields are undocumented"
  - id: IN-03
    severity: info
    disposition: open
    title: "Impure render in `useDeckStackMotion`; a deck id of `'active'` collides with the fallback key"
  - id: IN-04
    severity: info
    disposition: open
    title: "Ghost data for the GM is a one-shot snapshot of the all-decks listing"
open: 8
fixed: 1
---

# Phase 35 — Code Review Disposition

All findings recorded as **open** at execute-phase time (advisory gate; nothing triaged yet).


**Update 2026-10-30:** WR-04 fixed by gap-closure plan 35-10 (commit 244614d, regression test a17c751).
