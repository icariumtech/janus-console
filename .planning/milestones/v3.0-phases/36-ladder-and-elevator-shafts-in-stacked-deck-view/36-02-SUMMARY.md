---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 02
subsystem: encounter-map
tags: [django, python, tdd, golden-vectors, shafts, validation, logging]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-01 tracer: shaft_kind, ghost_shaft_pois, attach_ghost_shaft_pois, normalize_deck_poi carrying `shaft`"
provides:
  - "validate_shafts(decks): the one pure rule set for kinds, stops, alignment, pass-through and the seven issue codes"
  - "SHAFT_ALIGN_TOLERANCE_CELLS = 1.0, ISSUE_ORDER (seven codes, canonical order), ISSUE_LOG_MESSAGES"
  - "log_shaft_issues(source, version, issues) and reset_shaft_warnings(): once per issue per file version, injection-safe, bounded"
  - "core/tests/fixtures/shaft_vectors.json: 28 golden vectors shared with the TypeScript mirror (36-05)"
  - "ghost stop position hardening: rebuilt from finite x and y only"
affects: [36-03, 36-04, 36-05, 36-07]

actuals:
  tokens: 19000
  tasks: 2
  commits: 4

tech-stack:
  added: []
  patterns:
    - "golden JSON vectors as the single source of expected rule results for two languages"
    - "log helpers pass authored values as logging arguments with percent-r, with a bounded dedupe set keyed on reprs"

key-files:
  created:
    - core/tests/fixtures/shaft_vectors.json
    - core/tests/test_encounter_shafts.py
  modified:
    - core/encounter_shafts.py

key-decisions:
  - "validate_shafts is fog-free and pure: GM-facing callers pass the whole location, the player wire (36-03) passes only the revealed view"
  - "Checks are independent: one shaft can report several issues (for example misaligned and mixed-kinds); a shaft is drawable only when none of the five shaft-level checks hits (the icon issue concerns an ignored POI, not the shaft)"
  - "Ghost stop and `_coord` keep the authored number as is (an int stays an int), so the 36-01 wire shape is byte-identical for valid data"
  - "Log templates take a single mapping argument (`%(shaft)r`) so every code, including invalid-shaft-id which has no shaft, shares one call shape; the dedupe key holds reprs so a malformed issue cannot be unhashable"

patterns-established:
  - "Rule module imports nothing from the web framework; a bare interpreter can import core.encounter_shafts (verified with python -I)"
  - "Issue sort: shaft id by code point (None first), then ISSUE_ORDER index, then deck id list; stable sort, identical issues listed once"

requirements-completed: [D-01, D-02, D-03, D-04, D-15]

coverage:
  - id: D1
    description: "validate_shafts groups stops by the explicit id, derives kind from the icon alone, checks pairwise Euclidean alignment within 1.0 cell inclusive, orders stops by level with pass-through, and reports the seven issue codes in canonical order (D-01 to D-04, D-15)"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftVectorTests.test_vectors (28 golden vectors)"
        status: pass
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftEdgeTests"
        status: pass
    human_judgment: false
  - id: D2
    description: "Position resolution: a falsy room-level position falls back to the room centre (rects, circle, polygon, origin); a present but unusable position, and a top-level entry without one, is unresolved and never falls back"
    requirement: "D-03"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftVectorTests.test_vectors (centre-*, empty-position-falls-back-to-centre, unresolved-position-top-level, bool-and-string-position-rejected)"
        status: pass
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#ShaftEdgeTests.test_falsy_room_level_positions_fall_back_to_the_room_centre"
        status: pass
    human_judgment: false
  - id: D3
    description: "log_shaft_issues warns once per distinct issue per file version, cannot be used to inject a log line, and keeps its dedupe set bounded (T-36-03, T-36-04)"
    requirement: "D-15"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#LogShaftIssuesTests (L1-L5 and malformed input)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Ghost stops carry exactly {shaft, icon, position} with position rebuilt from finite x and y; collisions, kind filter and the empty-key rule are pinned (D-13, D-22, T-36-05)"
    requirement: "D-13"
    verification:
      - kind: unit
        ref: "core/tests/test_encounter_shafts.py#GhostStopHardeningTests (L6-L9)"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-11-23
status: complete
plan_head_before: 1af59bb9657dac31f9dbb0ef48264edbe48d087a
plan_head_after: b43bb6400ae7e462a9e6b82e956ae2416daa8248
commits: 4
---

# Phase 36 Plan 02: Shaft Rule Set Summary

**One pure `validate_shafts` function now decides what a shaft is, its kind, its level-ordered stops and all seven issue codes, pinned by 28 golden JSON vectors the TypeScript mirror will also read, plus an injection-safe, bounded once-per-version log helper.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-11-23T21:27:31Z
- **Completed:** 2026-11-23T21:32:00Z
- **Tasks:** 2 (each RED then GREEN)
- **Files modified:** 3 (2 created, 1 modified)
- **Verification:** `manage.py test core.tests.test_encounter_shafts core.tests.test_payload_builder core.tests.test_deckplan_passthrough` 109 tests OK; full `manage.py test core` 276 tests OK (3 skipped, pre-existing); `data/test_stub.md` removed afterwards.

## Accomplishments

- `validate_shafts(decks)` returns `{'issues': [...], 'shafts': {id: {'kind', 'stops'}}}`; it never raises, never mutates, and applies no fog.
- `core/tests/fixtures/shaft_vectors.json` holds 28 cases (the 26 required plus two extra pins); the Python runner compares issues exactly and shafts reduced to kind plus `deck, x, y, icon`.
- `log_shaft_issues` logs one WARNING per distinct issue per file version through `ISSUE_LOG_MESSAGES`; a crafted shaft id, deck id or icon cannot add a log line.
- `ghost_shaft_pois` rebuilds `position` from the finite numbers x and y only and drops a stop with a NaN, infinity, boolean, string or missing coordinate.
- The module still imports with a bare interpreter (`python -I`, no Django set up) and the word "django" does not appear in it.

## Task Commits

1. **Task 1: golden vectors and validate_shafts** - RED `7095af5` (test), GREEN `51db7d6` (feat)
2. **Task 2: log_shaft_issues and ghost pins** - RED `42820aa` (test), GREEN `b43bb64` (feat)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `7095af5` test(36-02) | `51db7d6` feat(36-02) | `RED_EVIDENCE_OK` (unittest format) for `ShaftVectorTests.test_vectors`. Semantic assessment: the stub `validate_shafts` returned an empty report, so 12 of 16 tests failed on assertions about expected issues or shafts (or on a lookup into the empty stub result); the 4 passing tests were the constant, file-completeness and trivial-input checks. No import error, no zero-test run. |
| 2 | `42820aa` test(36-02) | `b43bb64` feat(36-02) | `RED_EVIDENCE_OK` for `LogShaftIssuesTests.test_one_warning_names_the_source_shaft_and_decks_and_says_not_drawn`: `assertLogs` failed with "no logs of level WARNING" against the do-nothing stub. Seven log tests failed on planned assertions. L6-L9 are pin tests and were green on arrival, by design (see below). |

No REFACTOR commit was needed (no duplicated helper). RED records live under `.gsd/tdd-evidence/36-02/` (self-ignoring, not committed).

## Files Created/Modified

- `core/encounter_shafts.py` - `_coord`, `validate_shafts` and its helpers, `SHAFT_ALIGN_TOLERANCE_CELLS`, `ISSUE_ORDER`, `ISSUE_LOG_MESSAGES`, `log_shaft_issues`, `reset_shaft_warnings`, hardened `ghost_shaft_pois`, updated module docstring
- `core/tests/fixtures/shaft_vectors.json` - 28 golden vectors
- `core/tests/test_encounter_shafts.py` - `ShaftVectorTests`, `ShaftEdgeTests`, `LogShaftIssuesTests`, `GhostStopHardeningTests`

## Vector case names for 36-05

`two-deck-ladder-ok`, `centre-fallback-rects`, `centre-order-rects-before-polygon`, `centre-circle`, `centre-polygon`, `empty-position-falls-back-to-centre`, `pass-through-three-decks`, `tolerance-boundary-inclusive`, `tolerance-exceeded`, `tolerance-euclidean-not-chebyshev`, `single-stop`, `mixed-kinds`, `ladder-variants-one-kind`, `elevator-variants-one-kind`, `icon-not-ladder`, `icon-prefix-is-not-a-match`, `room-id-elevator-is-not-an-icon`, `duplicate-stop-on-deck`, `invalid-shaft-id`, `unresolved-position-top-level`, `bool-and-string-position-rejected`, `level-order-not-list-order`, `two-shafts-independent`, `top-level-poi-with-explicit-position-valid`, `no-shaft-no-noise`, `shaft-id-is-case-sensitive`, `mixed-kinds-and-misaligned-both-reported`, `issue-sort-null-shaft-first`.

File shape: `{"version": 1, "tolerance": 1.0, "cases": [{"name", "decks", "expect": {"issues", "shafts"}, "note"?}]}`. Parity points the TypeScript mirror must match (each is pinned by a vector or an edge test):

- Shaft ids sort by code point, never locale compare (`shaft-id-is-case-sensitive`: `L` before `l`).
- Level ties keep input order (stable sort); a non-finite, boolean or non-numeric `level` counts as 0.
- Position truth: room-level `position` that is falsy (null, `{}`, `[]`, `''`, `0`, `false`) falls back to the room centre (rects mean, else circle, else polygon mean, else origin); a present non-empty position needs a mapping with finite numeric x and y or the stop is `unresolved-position`; a top-level entry has no centre fallback.
- The `icon` field of an `icon-not-ladder-or-elevator` issue is `''` when the authored icon is not a string.
- Independent checks: a shaft can carry several issues; a shaft with an icon issue on an ignored POI is still drawn from its remaining stops.
- Overflowing integers (above float range) are not finite numbers.

## Decisions Made

See `key-decisions` above. The two worth repeating for later plans: issue checks are independent and a shaft is drawable only when none of the five shaft-level checks hits, and authored numbers are kept as authored (no float conversion) so the 36-01 wire shape does not change.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Wider exception set around `normalize_deck_poi`**
- **Found during:** Task 1 (GREEN)
- **Issue:** The plan names `KeyError, TypeError, AttributeError, ValueError`. `normalize_deck_poi` can also raise `IndexError` (a polygon point with fewer than two numbers), `OverflowError` (huge integers in the centre average) and `ZeroDivisionError`, which would break the "never raises" contract.
- **Fix:** `_NORMALISE_ERRORS` adds those three; `_coord` also guards `math.isfinite` against `OverflowError` (a 10**400 coordinate is unresolved, test `huge int`).
- **Files modified:** `core/encounter_shafts.py`
- **Committed in:** `51db7d6`

### Plan-adjacent choices (no rule triggered)

- **L6 green on arrival.** The plan's Task 1 action already included the ghost position rebuild, so test L6 (and the extra dropped-coordinate test) were green when added in Task 2's RED. The Task 2 RED failures are therefore the seven log tests only; the RED evidence names a log test as the target.
- **Two extra vectors** (`mixed-kinds-and-misaligned-both-reported`, `issue-sort-null-shaft-first`) pin the independent-checks and null-first sort rules the plan states in prose; the vector count is 28 against the required 26.
- **Log template call shape.** Templates take one mapping argument with `%(source)s`, `%(shaft)r`, `%(decks)r`, `%(icon)r` instead of positional arguments, so `invalid-shaft-id` (no shaft) and the icon code share one call. Values still travel as logging arguments, never an f-string. The source also has CR and LF replaced by spaces, and an unknown code falls back to a generic template rather than raising.
- **`_coord` keeps the authored number** (an int stays an int) instead of converting to float, which keeps `position` on the wire identical for valid data; the plan's wording "returns a float" is satisfied in the comparison maths (`math.hypot`) either way.
- **No ruff run:** neither `ruff` nor the venv module is installed in this checkout, so only the unit suites and a bare-interpreter import check were run.

**Total deviations:** 1 auto-fixed (Rule 2, wider exception set). **Impact:** none on planned behaviour; it only makes "never raises" true for more malformed authored geometry.

## Issues Encountered

None.

## Known Stubs

None. The RED-phase stubs (empty `validate_shafts`, no-op log helpers) were replaced in the GREEN commits.

## Threat Flags

None. The only new surface is the server log, which is the planned subject of T-36-03 and T-36-04, and the ghost position rebuild is the planned mitigation for T-36-05.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Ready for 36-03 (revealed-stops gate, continuation list, GM listing): `validate_shafts` takes any deck list, so the player wire can pass only the revealed view. 36-04 calls `log_shaft_issues` from the loader and adds the repo test over authored data. 36-05 reads `core/tests/fixtures/shaft_vectors.json` for the TypeScript mirror (parity points listed above). Schema Sync: no YAML shape changed in this plan, so `docs/schemas/` is untouched; 36-04 owns the schema notes for the validation rules.

## Self-Check: PASSED

- Created files exist: `core/tests/fixtures/shaft_vectors.json`, `core/tests/test_encounter_shafts.py`; `core/encounter_shafts.py` modified.
- Commits `7095af5`, `51db7d6`, `42820aa`, `b43bb64` are ancestors of HEAD (`git rev-list --count` from the plan base prints 4).
- Plan acceptance checks pass: one `def validate_shafts`, `SHAFT_ALIGN_TOLERANCE_CELLS` 3 occurrences, `pass-through-three-decks` once in the fixture, `ISSUE_ORDER` 2 occurrences, `def log_shaft_issues` once, `_WARNED_MAX` 3, `logger.warning` 2, `assertNoLogs` present, `django` 0 occurrences in the module, 28 uniquely named vectors, 28 tests in the module.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
