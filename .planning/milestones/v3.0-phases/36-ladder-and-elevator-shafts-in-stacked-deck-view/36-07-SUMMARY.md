---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 07
subsystem: janus-skills
tags: [skills, deckplan, shafts, default_view, rotation, cross-repo]
status: complete

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-04 shaft field, validate_shafts rule set and schema doc"
provides:
  - "janus-import-deckplan: optional starting view and deck rotation prompts, append-mode verbatim-copy rule, optional Step 9b shaft linking with a validated worked example"
  - "janus-add-ship: optional default_view and rotation in the deckplan stub, conditional step 13b (shafts for multi-deck ships) with a validated worked example"
  - "janus-player-ship: optional default_view and rotation in the deckplan stub, conditional step 9b (shafts for multi-deck ships) with a validated worked example"
affects: [36-10]

requirements-completed: [D-01, D-02, D-03, D-04]

coverage:
  - deliverable: "janus-import-deckplan authors default_view, deck rotation, preserves existing data on append, offers a shaft step"
    human_judgment: false
    verification:
      - kind: command
        ref: "validate_shafts over the worked example in janus-import-deckplan/SKILL.md (ok [['main_ladder']]) plus grep acceptance counts"
        status: pass
  - deliverable: "janus-add-ship optional default_view and rotation in the stub plus conditional shaft step 13b"
    human_judgment: false
    verification:
      - kind: command
        ref: "validate_shafts over the worked example in janus-add-ship/SKILL.md (ok [['main_ladder']]) plus grep acceptance counts"
        status: pass
  - deliverable: "janus-player-ship optional default_view and rotation in the stub plus conditional shaft step 9b"
    human_judgment: false
    verification:
      - kind: command
        ref: "validate_shafts over the worked example in janus-player-ship/SKILL.md (ok [['main_elevator']], kind elevator) plus grep acceptance counts"
        status: pass
  - deliverable: "Skill wording is clear and the interview flow reads correctly to an AI agent"
    human_judgment: true
    rationale: "Instruction quality for an LLM follower is not asserted by any test; only the worked YAML is machine-validated"

duration: 12 min
completed: 2026-11-23

actuals:
  tokens: 6000
  tasks: 3
  commits: 3
plan_head_before: c29b71f3928461ad73c1a3464595c87dacda0054
plan_head_after: 7bd713d97b2a3c173453928ea8725bdeaaad1c58
---

# Phase 36 Plan 07: janus-skills deckplan authoring for default_view, rotation and shafts Summary

**All three deckplan-writing skills can now author a starting view, a deck rotation and (as a live step in the import skill, a conditional step in the two stub skills) shaft-linked ladders and elevators, each with a worked example that passes the console's own `validate_shafts`.**

## Accomplishments

- **janus-import-deckplan** (`e5fac75`): Step 1 gains two optional inputs (starting view; deck `rotation` for a sideways SVG) plus the pitfall P3 sentence. Step 8 writes `rotation:` after `unit_size` only when given, keeps `unit_size` explicit, and writes root `default_view` only when it differs from top-down / 0. The append rule is now explicit: every existing deck is copied verbatim (room-level and deck-level `poi:` lists with any `shaft:` ids, `rotation`, `hull`, `details`, doors) and an existing root `default_view` is kept (R13, T-36-15). New optional Step 9b defines the shaft field inline (six icons, one kind per id, same position within 1 cell, pass-through, single stop draws nothing), adds stops with `edit_map_element(... add_poi=...)`, and carries a two-deck worked example. `edit_map_element` and `find_map_element` added to `allowed-tools`. Step 10 reports the view, rotation and shaft count.
- **janus-add-ship** (`277f1ef`): step 13 asks the two optional follow-ups when the stub is wanted and writes `default_view` / `rotation` only when non-default, with `unit_size: 30` untouched. New step 13b (not renumbering) explains that the one-deck stub cannot hold a shaft, then documents the multi-deck authoring with `find_map_element` and `edit_map_element("ships/<ship-slug>/deckplan.yaml", ...)` and a worked example. Step 14 reminds about two or more decks.
- **janus-player-ship** (`7bd713d`): same changes in step 9 and a new step 9b targeting `campaign/ship/deckplan.yaml`. Its worked example uses `elevator to top` on the lower deck and `elevator to bottom` on the upper one to show the variants do not restrict direction and still form one kind.
- Shaft, `default_view` and `rotation` are defined inline in every new step (user decision 2026-11-23). The remaining `schema-encounters` mentions in the three files are pre-existing lines outside the new steps.

## Verification

- Validator one-liner (Tasks 1 to 3): `ok [['main_ladder']]`, `ok [['main_ladder']]`, `ok [(['main_elevator'], 'elevator')]`. No issues and a drawable shaft in each file.
- Grep acceptance counts: import skill `default_view` 7, `rotation` 11, `shaft` 12, `edit_map_element` 1, `unit_size` 6. add-ship `default_view` 4, `rotation` 8, `shaft` 10, `edit_map_element` 1, `unit_size: 30` 5. player-ship `default_view` 4, `rotation` 7, `shaft` 10, `edit_map_element` 1, `unit_size: 30` 5. All meet the plan thresholds.
- `git -C /home/gjohnson/src/janus-skills status --short` is empty; `git diff --stat HEAD~3 -- resources` prints nothing (no `resources/` change by this plan).

## janus-skills commits (local only, NOT pushed)

| Task | Skill | Commit |
|------|-------|--------|
| 1 | janus-import-deckplan | `e5fac75` |
| 2 | janus-add-ship | `277f1ef` |
| 3 | janus-player-ship | `7bd713d` |

Base before this plan: `c29b71f` (janus-skills `main`, after the precondition `git pull --ff-only`, which fast-forwarded the sync of `resources/schema-encounters.md` from janus-console `92470bd`). janus-console has no code commits from this plan; `commits: 3` counts the janus-skills commits, measured with `git rev-list --count c29b71f..HEAD` in that repo.

## Folded todo

`.planning/todos/pending/2026-10-14-janus-skills-default-view-authoring.md` is completed by this plan (all three listed skills now author `default_view` and deck `rotation`, keep `unit_size: 30`, respect P3, and no `resources/schema-*.md` file was edited). The orchestrator should move it to completed.

## Deviations from Plan

None - plan executed exactly as written. Observation only: the precondition `git pull --ff-only` pulled a schema sync that already carries `default_view`, `rotation` and P3 in `resources/schema-encounters.md` (not `shaft`); the skill text still defines everything inline as the plan decided.

## Known Stubs

None.

## Threat Flags

None. T-36-15 is mitigated: the append rule is explicit and the shaft steps use the single-room `edit_map_element` edit, not a whole-file rewrite. T-36-SC-07: no packages installed.

## Self-Check: PASSED

- Files modified exist: janus-skills `skills/janus-import-deckplan/SKILL.md`, `skills/janus-add-ship/SKILL.md`, `skills/janus-player-ship/SKILL.md`.
- janus-skills commits `e5fac75`, `277f1ef`, `7bd713d` are ancestors of its HEAD; nothing pushed.
