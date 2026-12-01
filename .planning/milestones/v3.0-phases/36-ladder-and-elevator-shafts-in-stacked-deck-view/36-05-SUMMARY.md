---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 05
subsystem: deckplan-editor
tags: [typescript, react, tdd, golden-vectors, shafts, validation, editor-warnings]

requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "36-02 validate_shafts (canonical rules) and core/tests/fixtures/shaft_vectors.json (28 golden vectors)"
provides:
  - "geometry/shaftRules.ts: validateShafts, shaftKind, ISSUE_ORDER, SHAFT_ALIGN_TOLERANCE_CELLS and the rule types, held to the golden vectors"
  - "useDeckplanModel.ts: exported normalizeClientPoi (carries shaft, server centre order, Python-truthiness position rule) and shaftReportFromDoc(doc)"
  - "deckplan/shaftWarnings.ts: shaftWarningRows(issues, deckNames) with the UI-SPEC row copy"
  - "deckplan/ShaftWarningStrip.tsx and its placement in DeckplanPreviewPane: location-wide shaft warnings from the last good parse"
affects: [36-06, 36-09, 36-10]

actuals:
  tokens: 10724
  tasks: 3
  commits: 6

tech-stack:
  added: []
  patterns:
    - "TypeScript mirror of a canonical Python rule set, proved equal by reading the shared golden JSON through Node fs"
    - "Rule results keyed by author-chosen ids use a null-prototype record and Map grouping, so ids such as __proto__ or constructor stay ordinary ids"

key-files:
  created:
    - src/components/domain/encounter/geometry/shaftRules.ts
    - src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts
    - src/components/gm/views/deckplan/shaftWarnings.ts
    - src/components/gm/views/deckplan/ShaftWarningStrip.tsx
    - src/components/gm/views/deckplan/__tests__/shaftWarnings.test.ts
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.shaftWarnings.test.tsx
  modified:
    - src/components/gm/views/deckplan/useDeckplanModel.ts
    - src/components/gm/views/deckplan/__tests__/useDeckplanModel.test.ts
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx

key-decisions:
  - "validateShafts.shafts is a null-prototype record and stop grouping uses a Map, so a shaft id of __proto__ or constructor is an ordinary id (T-36-12); consumers still read it with Object.entries or plain indexing"
  - "shaftWarningRows resolves deck names with an own-property check, so a deck id like constructor shows as its id instead of an inherited function"
  - "The strip header and rows are static text children; the strip is a sibling placed before the map container in the same position on every render, so MapPreview is never remounted"

patterns-established:
  - "Editor-side shaft check = normalizeClientPoi (flatten and give the room centre) then validateShafts, so the editor, renderer and server agree on every authored case"

requirements-completed: [D-01, D-02, D-03, D-04, D-15]

coverage:
  - id: D1
    description: "validateShafts returns exactly what validate_shafts returns for every golden vector (same issues in the same order, same drawable shafts and stops), never throws and never mutates input"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts#Test V1 (28 vectors), V3, V4, V5, V6"
        status: pass
    human_judgment: false
  - id: D2
    description: "Editor POI normaliser carries shaft only when authored and follows the server position rule: rects, circle, polygon, zero centre order and Python-truthiness emptiness"
    requirement: "D-03"
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/useDeckplanModel.test.ts#Tests N1-N5"
        status: pass
    human_judgment: false
  - id: D3
    description: "Kind from the exact six icon names, alignment, level ordering and issue codes behave as in the Python rule set; shaftReportFromDoc reports a location's issues"
    requirement: "D-02"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts#Test V2, V7"
        status: pass
    human_judgment: false
  - id: D4
    description: "The deckplan preview shows a SHAFT WARNINGS (N) strip with the UI-SPEC copy for every shaft problem, keeps it across a syntax error, clears it on a fix, renders ids as text only, has no live region or controls, and does not remount the map"
    requirement: "D-15"
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/shaftWarnings.test.ts#W1-W8 and DeckplanPreviewPane.shaftWarnings.test.tsx#P1-P6"
        status: pass
    human_judgment: false
  - id: D5
    description: "In the real app the debounce, the Monaco-to-preview wiring and the unchanged pan and zoom behave as specified"
    requirement: "D-15"
    verification: []
    human_judgment: true
    rationale: "Interactive behaviour (Monaco edit, debounce, retained pan and zoom) that vitest with a stubbed MapPreview cannot exercise; task 3 human-check is deferred to end-of-phase verification (human_verify_mode end-of-phase)."

duration: 5min
completed: 2026-11-23
status: complete
plan_head_before: 37a9e76208482bc6f666e20aa74f4c27658c7cf4
plan_head_after: 5d45dde8c049c0b281b548a5cdc8b6fb1f541102
commits: 6
---

# Phase 36 Plan 05: Editor Shaft Warnings and Client Rule Mirror Summary

**A TypeScript `validateShafts` that returns exactly what the Python rule set returns for all 28 golden vectors now drives a plain-text `SHAFT WARNINGS (N)` strip in the deckplan preview, fed by an editor POI normaliser that carries `shaft` and follows the server's room-centre and position rules.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-11-23T21:43:10Z
- **Completed:** 2026-11-23T21:48:32Z
- **Tasks:** 3 (each RED then GREEN)
- **Files:** 9 (6 created, 3 modified)
- **Verification:** `pnpm exec vitest run` 31 files, 736 tests pass; `pnpm run typecheck` clean. The deckplan and geometry directories alone: 10 files, 369 tests.

## Accomplishments

- `normalizeClientPoi` is exported, carries `shaft` onto room-level POIs only when authored, picks the room centre in the server's order (rects, circle, polygon, zero) and uses the server's Python-truthiness test for "no position" (null, undefined, false, 0, empty string, empty array, empty object). A present non-empty but unusable position stays as authored so `validateShafts` reports it unresolved.
- `shaftRules.ts` mirrors `core/encounter_shafts.py` step by step and is pure (no React, DOM or GSAP). The parity test reads `core/tests/fixtures/shaft_vectors.json` with Node fs, pins its 28 case names and runs every case through `normalizeClientPoi` then `validateShafts`.
- `shaftReportFromDoc(doc)` flattens each deck through the normaliser and validates the whole location; a null or malformed document gives an empty report.
- `ShaftWarningStrip` sits between the DeckSelector and the map container with the UI-SPEC styling (background `#0d1616`, 1px `#1e3333` bottom border, 24px header, 8 by 8 `#8b5555` marker, 12px `#7ab8b8` text, `overflowWrap: anywhere`, 96px max height with scroll). No live region, button, link or click-to-jump. Rows are recomputed on each good parse; a failed parse leaves them untouched.

## Task Commits

1. **Task 1: editor POI normaliser** - RED `eb3c072` (test), GREEN `7916793` (feat)
2. **Task 2: shaftRules mirror and shaftReportFromDoc** - RED `140db75` (test), GREEN `09995f4` (feat)
3. **Task 3: warning rows and strip** - RED `328af19` (test), GREEN `5d45dde` (feat)

**Plan metadata:** the docs commit that adds this SUMMARY.

## TDD Gate Compliance

| Task | RED commit | GREEN commit | RED evidence |
|------|-----------|--------------|--------------|
| 1 | `eb3c072` test(36-05) | `7916793` feat(36-05) | `RED_EVIDENCE_OK` (TAP) for `Test N1`. Semantic assessment: `normalizeClientPoi` was exported first, so the 8 failures (N1, N3, N4 and five N5 cases) are assertion failures on the planned behaviour (missing `shaft`, polygon-before-rects centre `{11, 11}`, empty object, empty array, empty string, 0 and false returned instead of the centre). The other 27 tests passed. |
| 2 | `140db75` test(36-05) | `09995f4` feat(36-05) | `RED_EVIDENCE_OK` for `Test V1 > two-deck-ladder-ok`. Semantic assessment: the stub `validateShafts` returned an empty report, so 38 tests failed on assertions about expected issues, shafts, kinds, constants and `shaftReportFromDoc`; one test failed on a lookup into the empty stub result (`reading 'stops'`), the same cause. The vector-name and non-throwing checks passed against the stub, by design. |
| 3 | `328af19` test(36-05) | `5d45dde` feat(36-05) | `RED_EVIDENCE_OK` for `Test W1`. Semantic assessment: the stub `shaftWarningRows` returned no rows and the stub strip rendered nothing, so W1-W8 and P1, P3-P6 failed on planned assertions. P2 (clean YAML shows no strip) passed against the stub because no strip also satisfies it; it is a negative pin that stays meaningful once the strip exists. |

No REFACTOR commit was needed. RED records live under `.gsd/tdd-evidence/36-05/` (self-ignoring, not committed).

## Files Created/Modified

- `src/components/domain/encounter/geometry/shaftRules.ts` - the rule set and its types
- `src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts` - V1-V7
- `src/components/gm/views/deckplan/useDeckplanModel.ts` - `normalizeClientPoi` export, `isEmptyPosition`, `roomCentre`, `RawPoiEntry.shaft`, `DeckplanDeck.level`, `shaftReportFromDoc`
- `src/components/gm/views/deckplan/__tests__/useDeckplanModel.test.ts` - N1-N5
- `src/components/gm/views/deckplan/shaftWarnings.ts`, `ShaftWarningStrip.tsx`, `DeckplanPreviewPane.tsx` - copy, strip, wiring
- `src/components/gm/views/deckplan/__tests__/shaftWarnings.test.ts`, `DeckplanPreviewPane.shaftWarnings.test.tsx` - W1-W8, P1-P6

## Decisions Made

See `key-decisions`. For 36-06: `validateShafts(...).shafts` is a plain-looking record (null prototype) keyed by shaft id with `{kind, stops}`, where each stop is `{shaft, deck, level, icon, kind, x, y, room}`; read it with `Object.entries`, not `hasOwnProperty` on the object itself.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Own-property deck-name lookup and null-prototype containers**
- **Found during:** Task 3 (and Task 2)
- **Issue:** Shaft ids and deck ids are authored text. A deck id such as `constructor` would resolve to an inherited function when looked up in a plain `deckNames` object, and a shaft id of `__proto__` would be lost as a key of a plain results object (T-36-12 robustness).
- **Fix:** `deckLabel` uses an own-property check; the pane builds `deckNames` on a null-prototype object; `validateShafts` groups with a `Map` and returns `shafts` on a null-prototype record. Tests: the `constructor` case in `shaftWarnings.test.ts` and the `__proto__` case in V4.
- **Files modified:** `shaftWarnings.ts`, `DeckplanPreviewPane.tsx`, `shaftRules.ts`
- **Commits:** `09995f4`, `5d45dde`

### Plan-adjacent choices (no rule triggered)

- **Test N5 title.** The acceptance check expects exactly one line containing `Test N5`, so the cases sit under one `describe('Test N5: position emptiness rule')` instead of repeating the label in each `it.each` title.
- **Extra tests** beyond the plan list: tolerance equality with the golden file, non-finite and boolean level, `__proto__` id, deck-name fallback for key-like ids, non-empty unusable position kept as authored (plain number, non-empty string).
- **RED evidence format.** The Vitest `tap-flat` report embeds multi-line `actual` values in its YAML diagnostic blocks, which the classifier rejects as non-TAP. The record's `output` therefore holds the unmodified TAP result lines with only the `---` to `...` diagnostic blocks removed (the full raw output was kept beside it); the classifier then returned `RED_EVIDENCE_OK` for each target test.
- **Human check deferred.** The task 3 `<human-check>` (edit `shaft: main_ladder` to `main_ladder_x` in Monaco and watch the strip) was not run here: it needs the interactive console, and the repository data has no shaft fixtures. `human_verify_mode` is `end-of-phase`, so it is listed under `D5` of the coverage block for the end-of-phase verification.

**Total deviations:** 1 auto-fixed (Rule 2, hardening for authored key-like ids). **Impact:** none on planned behaviour.

## Issues Encountered

None.

## Known Stubs

None. The RED-phase stubs were replaced in the GREEN commits (`grep "RED stub" src` finds nothing).

## Threat Flags

None. T-36-11 (ids as text only) is covered by W8 and P4 and the absence of any raw-markup API in the new files; T-36-12 (hostile coordinates, non-array poi lists) by V3 and V4; T-36-SC-05: no packages were installed.

## User Setup Required

None.

## Next Phase Readiness

Ready for 36-06 (renderer model): `shaftKind` and `validateShafts` from `shaftRules.ts` replace the tracer's local kind helper and validate the in-window stops. Schema Sync: no YAML shape or loader behaviour changed in this plan, so `docs/schemas/` is untouched (36-04 owns the validation-rule notes).

## Self-Check: PASSED

- Created files exist: `shaftRules.ts`, `shaftRules.test.ts`, `shaftWarnings.ts`, `ShaftWarningStrip.tsx`, `shaftWarnings.test.ts`, `DeckplanPreviewPane.shaftWarnings.test.tsx`.
- Commits `eb3c072`, `7916793`, `140db75`, `09995f4`, `328af19`, `5d45dde` are ancestors of HEAD; `git rev-list --count` from the plan base prints 6.
- Acceptance checks: one `export function normalizeClientPoi`, `isEmptyPosition` 3 occurrences, one `Test N5` line, one `export function validateShafts`, one `export function shaftReportFromDoc`, `shaftReportFromDoc` 2 occurrences in the pane, one `aria-label="Shaft warnings"`, `SHAFT WARNINGS` present, `shaft_vectors.json` read by the test.
- `pnpm exec vitest run` 736 tests pass; `pnpm run typecheck` exits 0.

---
*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Completed: 2026-11-23*
