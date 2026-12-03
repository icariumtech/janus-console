---
phase: 38-scene-contract-and-3d-generation
plan: 09
subsystem: ui
tags: [react, deckplan, editor, rotation, warning-strip, tdd, vitest]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 05 deckRotation.ts (rotationFaultKind, rotationFaultLines) and the console refusal of rotation_structure_fault
  - phase: 37-door-contract
    provides: DoorWarningStrip and doorWarnings.ts, the pattern this plan copies
provides:
  - rotationWarningRows, a pure function turning a parsed deckplan into zero or one rotation warning row built on the shared rotationFaultLines
  - RotationWarningStrip, the ROTATION WARNING editor row (data-rotation-warnings, aria-label Rotation warnings)
  - DeckplanPreviewPane stamps rotation_structure_fault on the preview map data so the editor preview refuses like the console
affects: [38-13 phase gate, 47 default_view rotation_offset]

actuals:
  tokens: 6200
  tasks: 2
  commits: 4

plan_head_before: ecc2e8f251c01a1d1ef97ec954f9760dca7d8e58
plan_head_after: ce0555a64f9970182d539ca8b08e413cb4dc6b32

tech-stack:
  added: []
  patterns:
    - "A new editor strip is a sibling of the door strip placed before the map, so the map never remounts"
    - "Editor row text is the console GM lines joined with a newline and shown with white-space pre-line, one source of copy"

key-files:
  created:
    - src/components/gm/views/deckplan/rotationWarnings.ts
    - src/components/gm/views/deckplan/RotationWarningStrip.tsx
    - src/components/gm/views/deckplan/__tests__/rotationWarnings.test.ts
    - src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.rotationWarnings.test.tsx
  modified:
    - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx

key-decisions:
  - "The two map-data helpers are applied through one withFaults composition (door first, then rotation) at both existing call sites, instead of two separate calls at each site"
  - "The strip heading is the fixed text ROTATION WARNING with no count, because a deckplan has at most one rotation row"
  - "The editor stamps rotation_structure_fault from the parsed decks of the whole document, so every deck tab refuses, as the console does"

patterns-established:
  - "withRotationFault mirrors withDoorFault: null stays null, a clean document returns the map data unchanged with no key"

requirements-completed: []

coverage:
  - id: D1
    description: "rotationWarningRows gives [] for agreeing or single valid decks and malformed documents, and exactly one row with the shared GM lines for a mixed or invalid rotation"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/rotationWarnings.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "The deckplan editor shows one ROTATION WARNING row for a mixed or invalid document, none for a clean one, marks the preview map data so it refuses, never remounts the map, and renders ids as text only"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.rotationWarnings.test.tsx"
        status: pass
      - kind: unit
        ref: "src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.doorWarnings.test.tsx"
        status: pass
    human_judgment: false
  - id: D3
    description: "The strip looks right in the real editor (placement, line breaks, scroll when a deckplan has many decks) and the preview shows the refusal screen"
    requirement: "GEN-02"
    verification: []
    human_judgment: true
    rationale: "Layout, line-break rendering and the look of the refusal screen in the real editor need a browser; the tests use a stubbed MapPreview"

duration: 5min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 09: Editor rotation warning row Summary

**A pure `rotationWarningRows` over the shared `rotationFaultLines`, a `ROTATION WARNING` strip beside the door strip, and a `rotation_structure_fault` stamp on the editor preview so a mixed or invalid deck rotation is shown and refused while the GM is still editing.**

## Performance

- **Duration:** about 5 min
- **Started:** 2026-12-03T19:45:50Z
- **Completed:** 2026-12-03T19:47:30Z
- **Tasks:** 2 (both TDD)
- **Files:** 5 (4 created, 1 modified)
- **Commits:** 4 measured from the plan ledger

## Accomplishments

- `rotationWarnings.ts`: `rotationWarningRows(doc)` returns `[]` for agreeing or single valid decks and for any document with no decks array or non-object decks, and one row `{key: 'rotation', text}` (the console GM lines joined with a newline, file order, a missing rotation key reads 0) for a mixed or invalid rotation. It never throws.
- `RotationWarningStrip.tsx`: sibling of `DoorWarningStrip` with the same tokens, heading `ROTATION WARNING` (D-18), `data-rotation-warnings`, `aria-label="Rotation warnings"`, `whiteSpace: 'pre-line'` so the lines show one per line; row text is a React text child only (T-38-29).
- `DeckplanPreviewPane.tsx`: `rotationRows` state set beside `setDoorRows`; `withRotationFault` stamps `rotation_structure_fault: true` when `rotationFaultKind` over the parsed decks is non-null; the strip renders directly after the door strip and before the map. No save path is touched (D-02).
- 15 new tests (6 pure, 9 component). The door and shaft preview tests still pass.

## Task Commits

1. **Task 1 RED:** `b598e9c` test(38-09): failing tests for the editor rotation warning rows (stub returns [])
2. **Task 1 GREEN:** `ebac8bc` feat(38-09): add rotationWarningRows over a parsed deckplan
3. **Task 2 RED:** `c72fc50` test(38-09): failing tests for the rotation warning strip in the editor preview (stub strip, pane unwired)
4. **Task 2 GREEN:** `ce0555a` feat(38-09): show a ROTATION WARNING strip and refuse the map in the deckplan editor

No REFACTOR commits were needed.

## Files Created/Modified

- `src/components/gm/views/deckplan/rotationWarnings.ts` - pure row builder over the shared rotation lines
- `src/components/gm/views/deckplan/RotationWarningStrip.tsx` - the editor strip
- `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` - state, `withRotationFault`/`withFaults`, strip placement
- `src/components/gm/views/deckplan/__tests__/rotationWarnings.test.ts` - 6 tests
- `src/components/gm/views/deckplan/__tests__/DeckplanPreviewPane.rotationWarnings.test.tsx` - 9 tests

## Decisions Made

- One `withFaults` composition (door, then rotation) at both call sites rather than two helper calls each; the behavior the plan asks for is the same.
- Fixed heading text `ROTATION WARNING` with no count, since the whole deckplan yields at most one row.
- The marker is computed from the whole parsed document, so every deck tab refuses together, matching the console wrapper.

## TDD Gate Compliance

- **Task 1 RED:** 4 of 6 tests failing on assertions against a stub returning `[]`. `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` for `Test R3: a single deck of rotation 45 gives one invalid row` (single-target `tap-flat` run, as in plans 03 and 05). Semantic assessment: the target ran and failed on `toHaveLength(1)` for the intended reason, not on an import or fixture fault.
- **Task 1 GREEN:** 6 of 6 pass.
- **Task 2 RED:** 7 of 9 tests failing on assertions (stub strip renders nothing, pane unwired). `RED_EVIDENCE_OK` for `Test P2: mixed rotations show one ROTATION WARNING row ...`. Semantic assessment: failed on the planned strip-text assertion for the intended reason.
- **Task 2 GREEN:** all 9 pass; `pnpm vitest run src/components/gm/views/deckplan src/components/domain/ship3d` passes (18 files, 327 tests); `pnpm run typecheck` exits 0.

## Acceptance Criteria

- Task 1: `rotationWarnings.test.ts` 6 tests pass (needs at least 4); `grep -c rotationFaultLines rotationWarnings.ts` is 2.
- Task 2: deckplan directory tests pass, new component file runs 9 tests; `grep -c RotationWarningStrip DeckplanPreviewPane.tsx` is 2; typecheck exits 0.

## Deviations from Plan

None - plan executed exactly as written. The `withFaults` composition is a choice inside the plan's latitude ("apply both helpers at both existing call sites").

## Issues Encountered

- `.venv/bin/ruff` is not installed; no Python changed in this plan, so there was nothing to lint.
- The editor row text is plain `pre-line` text, so a very long deckplan scrolls inside the strip's 96px max height; checking that in a browser is left to the verifier (D3).

## Known Stubs

None. The RED stubs for `rotationWarnings.ts` and `RotationWarningStrip.tsx` were replaced in the GREEN commits.

## Threat Flags

None. T-38-29 (XSS through deck ids) is mitigated and tested: rows are React text children, and tests render `<b>x</b>` as a deck id and find no `b` element. No package was installed (T-38-SC).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

The editor and the 2D console now agree on rotation faults. GEN-02 is shared with other plans of the phase and is not marked complete here (`requirements.ready-ids` reports it blocked). Plans 10 to 13 are unaffected by this plan's files.

## Self-Check: PASSED

- FOUND: rotationWarnings.ts, RotationWarningStrip.tsx, DeckplanPreviewPane.tsx, rotationWarnings.test.ts, DeckplanPreviewPane.rotationWarnings.test.tsx
- FOUND commits: b598e9c, ebac8bc, c72fc50, ce0555a
- Verification: deckplan and ship3d vitest pass (327 tests); `pnpm run typecheck` exit 0

---
*Phase: 38-scene-contract-and-3d-generation*
*Completed: 2026-12-03*
