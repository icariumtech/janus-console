---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 18
subsystem: janus-skills-deckplan-skills
tags: [janus-skills, shafts, shaft-size, schema-sync, gap-closure, docs]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "validate_shafts(decks, shafts) with size on drawable shafts (36-19); the shafts: block format and Shaft sizes subsection of schema-encounters.md (36-14)"
provides:
  - "janus-import-deckplan keeps the root shafts: block verbatim on append, teaches bigger shafts inline, validated 3 by 2 cargo_lift example"
  - "janus-add-ship step 13b: Bigger shafts passage, whole-file verbatim rule, validated 4 by 3 vehicle_lift example"
  - "janus-player-ship step 9b: Bigger shafts passage, whole-file verbatim rule, validated 3 by 2 cargo_lift example"
affects: []
actuals:
  tokens: 1760
  tasks: 3
  commits: 3
plan_head_before: 7bd713d97b2a3c173453928ea8725bdeaaad1c58
plan_head_after: cd9519101187abd33a95a7566fb90bcbadbdedc6
tech-stack:
  added: []
  patterns:
    - "Skill worked examples are executable: a one-line validator check parses every fenced yaml block with shafts: and decks: and runs core.encounter_shafts.validate_shafts on it"
key-files:
  created: []
  modified:
    - ../janus-skills/skills/janus-import-deckplan/SKILL.md
    - ../janus-skills/skills/janus-add-ship/SKILL.md
    - ../janus-skills/skills/janus-player-ship/SKILL.md
key-decisions:
  - "The Bigger shafts passage defines the block inline in each skill instead of pointing at the synced resources/schema-encounters.md, which does not carry the block until the console change is pushed and the sync runs (36-07 decision carried over)"
  - "The three janus-skills commits stay local and unpushed; resources/schema-*.md is untouched"
requirements-completed: [D-23]
coverage:
  - id: D1
    description: "janus-import-deckplan copies an existing root shafts: block unchanged on append, writes one only on request in create mode, teaches bigger shafts and confirms sized shafts in Step 10"
    requirement: "D-23"
    verification:
      - kind: other
        ref: "validate_shafts one-liner on ../janus-skills/skills/janus-import-deckplan/SKILL.md (ok, cargo_lift 3x2); grep -c 'shafts:' = 5"
        status: pass
    human_judgment: true
    rationale: "The validator proves the worked example is accepted; whether the prose steers a skill run to preserve the block can only be judged by reading it or running the skill"
  - id: D2
    description: "janus-add-ship step 13b teaches bigger shafts and states the whole-file verbatim rule (shafts: block and default_view; the step 13 stub never carries one)"
    requirement: "D-23"
    verification:
      - kind: other
        ref: "validate_shafts one-liner on ../janus-skills/skills/janus-add-ship/SKILL.md (ok, vehicle_lift 4x3); one removed line in the commit diff"
        status: pass
    human_judgment: true
    rationale: "Prose guidance for an LLM skill; the example is machine-checked, the rule wording is not"
  - id: D3
    description: "janus-player-ship step 9b teaches bigger shafts and states the whole-file verbatim rule"
    requirement: "D-23"
    verification:
      - kind: other
        ref: "validate_shafts one-liner on ../janus-skills/skills/janus-player-ship/SKILL.md (ok, cargo_lift 3x2); one removed line in the commit diff"
        status: pass
    human_judgment: true
    rationale: "Prose guidance for an LLM skill; the example is machine-checked, the rule wording is not"
duration: 12min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 18: janus-skills deckplan skills and shaft sizes Summary

**The three janus-skills deckplan skills now preserve the root `shafts:` block verbatim on any whole-file write and teach bigger shafts, each with a worked example that the console's own `validate_shafts` accepts.**

## Performance

- **Duration:** about 12 min
- **Completed:** 2026-11-29T23:41Z
- **Tasks:** 3
- **Files modified:** 3 (all in the janus-skills repository)

## Accomplishments

- `janus-import-deckplan`: the Step 8 append-mode rule copies any existing root `shafts:` block unchanged next to `default_view` (never modify, reorder or drop an entry); create mode writes the block only when the user asks for a bigger shaft; Step 9b gains the inline "Bigger shafts (optional)" passage and a complete two-deck example (`cargo_lift`, `size: { w: 3, h: 2 }`); Step 10 reports shafts given a size.
- `janus-add-ship` (step 13b) and `janus-player-ship` (step 9b): the same passage, the verbatim rule for any whole-file rewrite (root `shafts:` block and `default_view` included, the stub never carries a `shafts:` block), and an example (`vehicle_lift` 4 by 3, and `cargo_lift` 3 by 2 with `elevator to top` / `elevator to bottom` stops); the step 14 / step 10 reminder line gains a clause about the root block.
- The edit_map_element limit is stated in each skill: it edits one room, so the root block is added or changed by `read_file` then `write_file` of the whole file.

## Task Commits

All in `/home/gjohnson/src/janus-skills` on `main`, local only, not pushed:

1. **Task 1: janus-import-deckplan** - `98a83b7` (feat)
2. **Task 2: janus-add-ship** - `f106be7` (feat)
3. **Task 3: janus-player-ship** - `cd95191` (feat)

Base marker (janus-skills HEAD when the plan started): `7bd713d97b2a3c173453928ea8725bdeaaad1c58`.

**Plan metadata:** the janus-console docs commit following this file (SUMMARY, STATE, ROADMAP).

## Validator outputs

- import-deckplan: `ok [{'cargo_lift': {'w': 3, 'h': 2}}]`
- add-ship: `ok [{'vehicle_lift': {'w': 4, 'h': 3}}]`
- player-ship: `ok [{'cargo_lift': {'w': 3, 'h': 2}}]`

Plan-level verification: `git status --short` clean in janus-skills; files changed under `resources/` since the base: 0; files changed in total since the base: 3.

## Files Created/Modified

- `../janus-skills/skills/janus-import-deckplan/SKILL.md` - append rule, create-mode sentence, Bigger shafts passage and example, Step 10 line
- `../janus-skills/skills/janus-add-ship/SKILL.md` - step 13b passage, verbatim rule and example, step 14 reminder clause
- `../janus-skills/skills/janus-player-ship/SKILL.md` - step 9b passage, verbatim rule and example, step 10 reminder clause

## Decisions Made

- The passage defines the block inline rather than pointing at `resources/schema-encounters.md` (not yet synced with the block).
- Placement: the passage sits after the existing shaft bullets and before the existing ladder example, which stays untouched; each stub-skill commit removes exactly one line (the reminder line, extended by a clause).

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None. The plan's precondition held (clean tree, `git pull --ff-only` already up to date).

## User Setup Required

None. Publishing is left to the user: the janus-skills repository now has six unpushed commits (the three earlier from 36-07 and these three); the console's schema sync into `resources/` runs from the console push.

## Known Stubs

None.

## Threat Flags

None.

## Next Phase Readiness

This is the last plan of phase 36 (all 19 plans summarized); the phase awaits verification.

## Self-Check: PASSED

- Commits `98a83b7`, `f106be7`, `cd95191` exist in `/home/gjohnson/src/janus-skills` on `main`.
- All three SKILL.md files exist and the validator one-liners exit 0.
- No file under `resources/` changed; nothing pushed.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-29*
