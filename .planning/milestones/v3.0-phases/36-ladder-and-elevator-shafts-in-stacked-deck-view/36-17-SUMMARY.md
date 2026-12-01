---
phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
plan: 17
subsystem: deckplan-editor-shaft-warnings
tags: [typescript, shafts, shaft-size, validation, golden-vectors, editor-strip, gap-closure, tdd]
requires:
  - phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view
    provides: "normalizeShaftSize, SHAFT_SIZE_MAX_CELLS, DEFAULT_SHAFT_SIZE (36-13); validate_shafts shafts block, nine issue codes, shaft_size_vectors.json (36-19)"
provides:
  - "validateShafts(decks, shafts?) in TypeScript: size on every drawable shaft, invalid-shaft-size and shaft-entry-without-stops, nine-code ISSUE_ORDER"
  - "normalizeShaftSizes(block): prototype-free record of the usable entries"
  - "Editor strip rows for the two new codes, fed by shaftReportFromDoc passing the parsed shafts block"
  - "Golden parity test over core/tests/fixtures/shaft_size_vectors.json (36 cases)"
affects: [36-18]
actuals:
  tokens: 7900
  tasks: 2
  commits: 5
plan_head_before: 3acfef5e32a9c89bc5e3f190867acb44d220be26
plan_head_after: a4fcf5f5fc2e586376cdcf09d5f510beba0f8fa2
tech-stack:
  added: []
  patterns:
    - "One golden JSON file holds the Python rule set and its TypeScript mirror to identical issues and sizes"
    - "Per-entry isolation of hostile input: a throwing getter makes one entry unusable, never the whole block"
key-files:
  created: []
  modified:
    - src/components/domain/encounter/geometry/shaftRules.ts
    - src/components/gm/views/deckplan/shaftWarnings.ts
    - src/components/gm/views/deckplan/useDeckplanModel.ts
    - src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts
    - src/components/gm/views/deckplan/__tests__/shaftWarnings.test.ts
    - src/components/gm/views/deckplan/__tests__/useDeckplanModel.test.ts
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.shaftWarnings.test.tsx
key-decisions:
  - "A Map or class instance given as the shafts block is read through its own enumerable entries like any object (a Map has none, so it adds no issue); only undefined or null mean no block, and an array or primitive is one invalid-shaft-size with shaft null"
  - "A block that cannot be read at all (a Proxy whose traps throw) is one invalid-shaft-size with shaft null and the report still lists every drawable shaft at 1 by 1"
  - "The block is read per entry through one helper (entrySize), so a getter that throws for one entry never hides the other entries' issues or sizes"
requirements-completed: [D-23, D-15]
coverage:
  - id: G1
    description: "validateShafts(decks, shafts?) gives the same issues and sizes as the Python rule set on all 36 shared size vectors, the no-block cases included"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts#Test E2"
        status: pass
    human_judgment: false
  - id: G2
    description: "An unusable size and an entry with no stops show one row each in the editor strip from the last good parse, without remounting the map; a usable size shows none; a hostile id stays text"
    requirement: "D-15"
    verification:
      - kind: integration
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.shaftWarnings.test.tsx#Test E1"
        status: pass
    human_judgment: false
  - id: G3
    description: "Hostile and prototype-like input (NaN, Infinity, throwing getters, Proxy, cyclic entries, __proto__ ids) never throws, never mutates and yields prototype-free results"
    requirement: "D-23"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/geometry/__tests__/shaftRules.test.ts#Test E4"
        status: pass
    human_judgment: false
  - id: G4
    description: "Row copy for the three texts and shaftReportFromDoc over a parsed block, a null document, shafts null and a list"
    requirement: "D-15"
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/shaftWarnings.test.ts#Test E3 and useDeckplanModel.test.ts#Test E5"
        status: pass
    human_judgment: false
  - id: G5
    description: "Live editing: a shafts: entry added in the Monaco file editor draws the footprint on the GM tactical map and a bad size shows a SHAFT WARNINGS row within about a second without resetting pan and zoom"
    requirement: "D-15"
    verification: []
    human_judgment: true
    rationale: "The Monaco-to-preview debounce, the live GM map reload and the visual proportion of the footprint cannot be asserted from jsdom (the plan's backstop truth); deferred to UAT"
duration: 5min
completed: 2026-11-29
status: complete
---

# Phase 36 Plan 17: Editor shaft size warnings Summary

**`validateShafts(decks, shafts?)` now mirrors the Python `shafts:` block rules in TypeScript (size on every drawable shaft, `invalid-shaft-size`, `shaft-entry-without-stops`), is held to Python by the 36 shared golden vectors, and the deckplan editor strip shows both new warnings through `shaftReportFromDoc`.**

## Performance

- **Duration:** about 5 min (2026-11-29T23:34Z to 23:39Z)
- **Tasks:** 2
- **Files modified:** 7 (none created)

## Accomplishments

- `shaftRules.ts`: `ShaftIssueCode` and `ISSUE_ORDER` have nine codes (the new two last); `normalizeShaftSizes(block)` returns the usable entries on a `Object.create(null)` record (own enumerable keys, non-empty string key, plain-object entry, `normalizeShaftSize` on its `size`); `ValidShaft.size` is filled for every drawable shaft (the entry, else a copy of `DEFAULT_SHAFT_SIZE`) with or without a block; `validateShafts` takes the optional block and follows `_block_issues` of `core/encounter_shafts.py`. `compareIssues`, the dedupe key and the outer try and catch are unchanged. Header comment updated.
- `shaftWarnings.ts`: row copy for `invalid-shaft-size` (with an id, and with a null id) and `shaft-entry-without-stops`, ids interpolated into plain strings only.
- `useDeckplanModel.ts`: `DeckplanDoc.shafts?: unknown` and `shaftReportFromDoc` passes `doc?.shafts`.
- Tests: E2 (golden parity, 36 cases plus the name pin and the cap), E4 (13 TypeScript-only edge tests), E3 (row copy), E5 (`shaftReportFromDoc`), E1 (strip end to end, plus a hostile-id case).

## Task Commits

1. **Task 1 RED** - `6f46f68` test(36-17): E2, E1, nine-code order
2. **Task 1 GREEN** - `c7fe5f9` feat(36-17): rules mirror, row copy, `shaftReportFromDoc`
3. **Task 2 tests** - `043eeb6` test(36-17): E4, E3, E5, hostile id in the strip
4. **Task 2 fix** - `1ef36cb` fix(36-17): per-entry isolation of a throwing getter
5. **Task 2 test fix** - `a4fcf5f` test(36-17): own `constructor` shaft read through its descriptor (typecheck)

Base marker (`gsd-36-17-base`, Step 0): `3acfef5e32a9c89bc5e3f190867acb44d220be26` (deleted after this SUMMARY was written). Diff of `core/tests/fixtures` against it: 0 files. Existing lines of `shaftRules.test.ts` removed against it: 1 (the V6 ISSUE_ORDER test name).

## TDD Gate Compliance

- **Task 1 (tracer):** RED `6f46f68` failed on the planned assertions: 36 golden size cases (`validateShafts` ignored the second argument, so no size, no new issues), the nine-code order test and Test E1 (no strip row); 37 failures in total, none from import, syntax or fixture faults (the JSON, imports and harness loaded and ran). The assertion text was inspected by hand against the planned behaviour; the tdd-red-evidence classifier was not run. GREEN `c7fe5f9`: the two target files then passed except one failure that was a defect in the new test (the harness built its expected sizes on a plain object, so the `__proto__` id set a prototype instead of a key); fixed with `Object.fromEntries` in the same commit. Tracer gate: automated-only verify re-run (editor folder 29 files, 878 tests, and typecheck) passes, "Tracer verified end-to-end - expanding".
- **Task 2:** pin tests as the plan anticipated. **Green on arrival: all of E3 (4 tests) and E5 (9 tests), the extra hostile-id strip test, and every E4 test but one.** The one red on arrival was E4 "a getter that throws for the entry or its size": a throwing entry getter threw outside the per-entry guard, so the block collapsed to one `invalid-shaft-size` with a null shaft instead of one for that id. Fixed in `shaftRules.ts` (`1ef36cb`) by reading each entry inside its own try, never weakening the test.
- No REFACTOR commit was needed.

## Verification

- `pnpm exec vitest run`: 34 files, 999 tests pass. `pnpm run typecheck`: exit 0. `pnpm run build`: built.
- Acceptance greps: `shaft_size_vectors` in the test 1+, `shaft-entry-without-stops` in `shaftRules.ts` 5, `invalid-shaft-size` in `shaftWarnings.ts` 1, `doc?.shafts` 1, `Test E[345]` markers 11 across the three files.
- Human check (rebuild, edit the campaign ship `deckplan.yaml` in the file editor, watch the strip and the GM map): deferred to UAT.

## Decisions Made

See `key-decisions`. The size rule, block rule and row copy follow the plan's truths exactly.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A throwing entry getter collapsed the whole block**
- **Found during:** Task 2 (E4 pin)
- **Issue:** `blockIssues` read `shafts[id]` outside the per-entry guard, so one hostile entry replaced every per-id issue with a single null-shaft issue (and `normalizeShaftSizes` dropped the sizes of the entries after it).
- **Fix:** `entrySize(block, id)` reads the entry inside its own try and returns null, so only that entry is unusable.
- **Files modified:** `src/components/domain/encounter/geometry/shaftRules.ts`
- **Commit:** `1ef36cb`

**2. [Rule 1 - Bug] Type error in a new test**
- **Found during:** Task 2 (typecheck after the tests were committed; my first typecheck gate was piped through `tail` and masked the exit code)
- **Issue:** `report.shafts.constructor.size` resolved to `Function`.
- **Fix:** read the own `constructor` property through `Object.getOwnPropertyDescriptor`.
- **Commit:** `a4fcf5f` (the intermediate commits `043eeb6` and `1ef36cb` do not typecheck on their own; HEAD does)

**Total deviations:** 2 auto-fixed (2 Rule 1). **Impact:** none on the delivered behaviour.

Small additions inside scope: a hostile-id strip test in the pane file (T-36-39) and two extra E4 tests (every drawable shaft gets its own default object, a Map block).

## Issues Encountered

None open. `data/test_stub.md` is an untracked file that is not part of this plan and was never staged.

## Known Stubs

None.

## Threat Flags

None. No new endpoint, auth path or file access. T-36-39 is covered by Tests E3 and E1 (rows are React text only), T-36-40 by Tests E2 and E4.

## Next Phase Readiness

36-18 owns the janus-skills text that teaches authors the `shafts:` block. The editor side of D-15 item 3 is complete; the live Monaco behaviour awaits UAT.

## Self-Check: PASSED

- Files: the four source files and four test files above exist and are committed.
- Commits `6f46f68`, `c7fe5f9`, `043eeb6`, `1ef36cb`, `a4fcf5f` are ancestors of HEAD; `commits: 5` measured from the ledger.
