---
phase: 43-blender-authoring-pipeline
plan: 02
subsystem: tools/blender
tags: [python, blender, hull, containment, engines, unittest, tdd]

requires:
  - phase: 43-blender-authoring-pipeline
    provides: "plan 01 shapes.py (rect_loop, circle_loop, clean_loop) and plan 03 ship_validate.py (slug_ok)"
provides:
  - "tools/blender/hull_profile.py: floors_from_deckplan, need_at, need_detail, fits, grow, solve_profile, HullTooSmall, ProfileError, parse_engines, check_ship_dir, main"
  - "tools/blender/tests/test_hull_profile.py: 73 stdlib unittest cases that run under plain python3 with no Blender"
  - "CLI: python3 tools/blender/hull_profile.py check <slug> [--ship-dir DIR] (exit 0 fits, 1 too small, 2 bad input)"
affects: [43-05, 43-07, 43-08]

actuals:
  tokens: 14600
  tasks: 3
  commits: 6

plan_head_before: 0cb236c0c4ea3c1334143c4f4843f7007db76449
plan_head_after: 133dbe49d7da8579b7ae1c7eb13b875f1d4dfb28

tech-stack:
  added: []
  patterns:
    - "Pure stdlib solver in grid coordinates with no bpy import; yaml is imported only inside the file reader, so the module loads in Blender's Python"
    - "Derive what may be derived, refuse the rest: only a derived half width is ever widened; authored z, forced widths and flat panels are reported with the value that would fit"
    - "Errors are collected per failing thing (a side of a station, a panel) with the worst shortfall and the y range, then sorted by y into one HullTooSmall"

key-files:
  created:
    - tools/blender/hull_profile.py
    - tools/blender/tests/test_hull_profile.py
  modified: []

key-decisions:
  - "A Floor is a NamedTuple (z_top, edges, deck, room), one per room, so a refusal can name the deck and room that asked for the value; the plan's (z_top, edges) pair is the first two fields"
  - "A panel touching a station that already has an error is not re-checked, so one defect gives one line instead of a cascade"
  - "A flat panel with either end forced is an error even when the unforced end could widen (A9a, as planned)"
  - "The width search keeps the prototype's 0.1 step but is bounded at 2000 steps instead of 200, so a profile that used to build keeps its numbers and the loop still ends"
  - "A hull whose first or last station lies inside the floors' y extent is refused (the prototype's sample loops silently ignored y outside the stations)"
  - "Unknown engine fields are refused (a typo such as nozle_y would otherwise silently drop the glow); names are 1 to 64 of A-Z a-z 0-9 _ -, unique"

patterns-established:
  - "Refusal text states a requirement ('must reach', 'needs half width') and never a repair verb: a person edits the profile or the deck, the tool does not"

requirements-completed: [GEN-03]

duration: ~6 min
completed: 2026-12-24
status: complete

coverage:
  - id: D1
    description: "A too-small hull_profile is refused with deck, room, side, y range and deficit to 3 decimals, and nothing is built"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_hull_profile.py (TracerRefusalTests, RefusalShapeTests, PanelTests)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Unforced widths are derived with the prototype arithmetic (8-sided chamfered section, margin 1.0, headroom 2.6, step 0.5; 6.8 for a 10 m room)"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_hull_profile.py (TracerFitTests, DerivationTests, FloorTests)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Authored z, forced widths and flat panels never grow silently; the error carries the value that would fit"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_hull_profile.py (ForcedWidthTests, PanelTests, RefusalShapeTests.test_authored_z_is_never_changed)"
        status: pass
    human_judgment: false
  - id: D4
    description: "engines: is the one list (kind cylinder or pod) and the legacy nacelles: key is refused with migration advice"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_hull_profile.py (EnginesTests, EnginesCliTests)"
        status: pass
    human_judgment: false
  - id: D5
    description: "The same pure solver runs as a plain-Python CLI check with exit codes 0, 1 and 2, and imports without bpy or yaml"
    requirement: GEN-03
    verification:
      - kind: unit
        ref: "tools/blender/tests/test_hull_profile.py (ImportTests, TracerCliTests, EnginesCliTests)"
        status: pass
    human_judgment: false
---

# Phase 43 Plan 02: Hull containment solver and engines parser Summary

**A pure-Python hull_profile solver that derives unforced station widths with the prototype's own arithmetic and refuses everything else with a quantified message (deck, room, side, y range, deficit), a unified `engines:` parser that refuses the legacy `nacelles:` key, and a `check <slug>` command with exit codes 0, 1 and 2.**

## Performance

- **Duration:** ~6 min (measured from the first shell call)
- **Completed:** 2026-12-24
- **Tasks:** 3 (1 tracer, 2 auto, all TDD)
- **Files:** 2 created, 0 modified
- **Commits:** 6 (3 RED, 3 GREEN, measured from the plan ledger)

## Accomplishments

- `floors_from_deckplan` returns one `Floor(z_top, edges, deck, room)` per room, from `shapes.rect_loop`, `shapes.circle_loop` (48-gon) or the polygon outer loop (priority polygon, circle, rects, the `deckplan_to_json.mjs` order). Deck z is `(level - lowest) * deck_spacing` with spacing from the model (default 3.2), slab top plus 0.12; two decks at levels 1 and 2 with spacing 3.5 give 3.62. `ignore_rooms` is an fnmatch list.
- `need_at`, `fits` and `grow` are the prototype's math in grid coordinates. A one-deck room 10 m wide yields a derived half width of 6.8, the same value the prototype's 0.1 step search gives.
- `solve_profile` runs the prototype's three stages (own half-span, taper by height from the nearest floored station with a floor of 1.0, flat-panel widening of both unforced ends together) with these differences: nothing authored is mutated, a forced width or authored z that is too small becomes an error with the value that would fit, and two more passes follow: a 0.5 m verification of the finished keys and a check that the first and last station reach the floors' y extent. All errors are collected into one `HullTooSmall` sorted by y.
- `parse_engines` returns normalised `cylinder` (z default 0.9, `nozzle_y` only when given) and `pod` (optional ring, tube default 0.6) dicts; it refuses a missing or unknown kind, a missing or unknown field, non-finite, out-of-range or non-positive numbers, unsafe or duplicate names, more than 64 engines, and the legacy `nacelles:` key with advice to move each entry into `engines:` with `kind: pod`.
- CLI `check <slug> [--ship-dir DIR]`: `slug_ok` before the path is built, `yaml.safe_load` only, 256 KB cap, non-mapping file refused; engines are validated before the hull; a ship with no `hull_profile` prints `OK <slug>: no hull_profile` and exits 0.

## Task Commits

1. Task 1 RED: `3d8db5a` test(43-02): add failing tracer tests for the hull containment solver
2. Task 1 GREEN (tracer): `c2f3848` feat(43-02): add the hull containment tracer and the check command
3. Task 2 RED: `62ee337` test(43-02): add failing tests for the full hull solver
4. Task 2 GREEN: `49529e9` feat(43-02): solve derived widths, taper, flat panels and forced widths, refusing the rest
5. Task 3 RED: `be7681d` test(43-02): add failing tests for the engines parser and legacy nacelles refusal
6. Task 3 GREEN: `133dbe4` feat(43-02): parse one engines list and refuse the legacy nacelles key

The tracer feedback gate ran in auto mode: the tracer `<verify>` was re-run end to end (22 tests, plus the full 197-test folder) and passed before expansion.

## Findings for plan 05

- With the legacy `nacelles:` key removed, solving cronus raises `HullTooSmall` with six lines (`check cronus` exited 1 with them before task 3 added the engines parse; it now exits 2 on `nacelles:` first). The cronus profile does not contain its own floors: the bow bridge needs z_top 9.720 (profile 7.600) and z_bottom 6.120 (6.600) at y 4 to 6.4; vehicle_bay needs z_bottom -0.880 (profile 0.900) at y 47.15 to 67.3; cryo_1 needs z_top 13.220 (profile 12.300) at y 76.75 to 87.15; junction_a2 needs z_top 13.220 (profile 10.900) at y 87.15 to 93.65. The prototype was growing these silently, which is the hidden bad profile the plan expected. Plan 05 edits the stations (or the decks) to the printed values.
- `check cronus` exits 2 now, on the legacy `nacelles:` key, until its entries are moved into `engines:` with `kind: pod`; it then reports the six hull lines above until the stations are edited.
- `check somnus` exits 2 now: its two `engines:` entries have no `kind`. Add `kind: cylinder` (plan 05); the plan's verification line expects this.
- `demeter` and `patrol_gunboat` have no `hull_profile` or engines and exit 0.

## TDD Gate Compliance

RED then GREEN for every task, in commit order (no REFACTOR commit needed).

| Task | RED evidence | Semantic assessment |
|------|--------------|---------------------|
| 1 | `INVALID_RED` by rule: the RED run failed on `ImportError` because `hull_profile.py` did not exist yet (no stub was committed, unlike plan 03). The whole file failed to load, not a planned assertion. The GREEN run passes all 22 tests | Deviation, recorded here rather than papered over. The behaviors were specified in the plan before any code and every planned assertion fails or passes for the stated reason in the GREEN run, but the RED gate for task 1 was not machine-valid |
| 2 | `RED_EVIDENCE_OK`, target `test_hull_profile.DerivationTests.test_station_with_no_floor_tapers_from_the_nearest_floored_one`, 4 failures and 5 errors in 49 tests | Run against the committed RED tree (`62ee337`) after the fact: the task-1 solver left the tapered station at the 1.0 minimum, so the target failed on `1.0 != 3.4`, not on import or fixture |
| 3 | `RED_EVIDENCE_OK`, target `test_hull_profile.EnginesTests.test_legacy_nacelles_key_is_refused_with_migration_advice`, 3 failures and 16 errors in 73 tests | Run against the committed RED tree (`be7681d`): `parse_engines` did not exist, so the target raised `AttributeError` inside the test body, which is a planned-behavior failure and not a load failure |

The task 2 and 3 records were captured after the GREEN commits by running the committed RED trees from `git archive` in a scratch directory (the RED states were verified by eye when committed, but no record was written then). They live under the self-ignoring `.gsd/tdd-evidence/43-02/` and are not committed.

## Deviations from Plan

### Auto-fixed / interpretation choices

**1. [Rule 2 - Missing critical functionality] A hull that stops short of the floors is refused**
- **Found during:** Task 2
- **Issue:** The prototype's sampling loops only cover `y` between the first and last station, so a floor beyond them is never wrapped and the plan's "no hull that pokes through a floor" goal would silently fail there.
- **Fix:** After the verification pass, the first and last station are compared with the floors' y extent; a shortfall is an error `deck D room R: floor reaches y Y, the first station is at y S (short by d)`. No real ship trips it (checked with cronus).
- **Files modified:** `tools/blender/hull_profile.py`, `tools/blender/tests/test_hull_profile.py`
- **Commit:** `49529e9`

**2. [Interpretation] `Floor` is a NamedTuple with deck and room**
- The plan describes `(z_top, edges)` per room; the refusal must name the deck and room, so the tuple carries them as two more fields (`z_top` and `edges` stay first). `need_at` still returns the plain `(half width, z_bottom, z_top)` and `need_detail` returns the attributed `Need`.

**3. [Interpretation] Panels touching a station with an error are not re-checked**
- Otherwise one too-narrow forced station also produces a cascade of panel lines. This matches "one line per failing side per station".

**4. [Interpretation] Unknown engine fields are refused**
- The plan lists the fields and says not to invent new ones; refusing strays turns a typo like `nozle_y` into an error instead of a missing glow. Positions and sizes are bounded to 10 000 m for T-43-03.

**5. [Interpretation] Error y range**
- The must-have asks for the y range, the behavior example shows a single `y`. Each line prints `at y A` when one sample fails and `at y A to B` for a range; the line still contains `hull z_top at y`.

**6. [Interpretation] `check` status text**
- When engines exist the status reads `hull profile fits, 2 engines` (or `no hull_profile, 2 engines`); it still starts `OK <slug>:`.

**7. [Process] TDD gate evidence**
- See the TDD Gate Compliance table: task 1's RED was an import failure with no stub; tasks 2 and 3 were verified afterwards.

`ruff` is not installed here, so lint was not run; the module imports cleanly and every test passes.

## Known Stubs

None.

## Threat Flags

None. `check_ship_dir` only reads (`yaml.safe_load`, 256 KB cap, `slug_ok` before the path is built) and the module writes nothing; T-43-03, T-43-08 and T-43-09 are mitigated and tested (non-finite, over-count and over-range stations, unsafe engine names, oversized and non-mapping files, unsafe slug).

## Verification

- `python3 -m unittest discover -s tools/blender/tests -p "test_hull_profile.py" -v` passes (73 tests).
- `python3 -m unittest discover -s tools/blender/tests -p "test_*.py"` passes (248 tests).
- `python3 -c "import sys; sys.path.insert(0, 'tools/blender'); import hull_profile"` exits 0; a subprocess with `yaml` and `bpy` blocked also imports it.
- `python3 tools/blender/hull_profile.py check no_such_ship` exits 2; `check somnus` exits 2 (engines have no kind yet) and `check cronus` exits 2 (legacy `nacelles:`; six hull lines once that is migrated); `demeter` and `patrol_gunboat` exit 0.

## Self-Check: PASSED
