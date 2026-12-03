---
phase: 38-scene-contract-and-3d-generation
plan: 05
subsystem: ui
tags: [typescript, react, deckplan, rotation, structural-fault, golden-vectors, tdd, vitest]

requires:
  - phase: 38-scene-contract-and-3d-generation
    provides: plan 02 deck_rotation_vectors.json golden cases and the loader-stamped rotation_structure_fault
  - phase: 37-door-contract
    provides: DeckplanFaultScreen, the EncounterMapRenderer refusal wrapper, door_structure_fault
provides:
  - deckRotation.ts, the one TypeScript definition of a valid and a mixed deck rotation (VALID_ROTATIONS, normalizedRotation, rotationFaultKind, rotationFaultLines, ANOTHER_DECK_ROTATION_LINE)
  - deckplanFault.ts, the shared module holding ANOTHER_DECK_FAULT_LINE and deckplanFaultDetails (door part first, then rotation part) for the 2D map and the 3D surface
  - 2D live-map refusal of a mixed or invalid rotation through the Phase 37 wrapper, with a fixed player screen and the exact GM vector lines
  - rotation_structure_fault on GridEncounterMapData
  - the approved rotation copy recorded in the UI-SPEC Copywriting table
affects: [38-09 editor rotation warning row, 38-10 viewer-aware model fault gate, 38-11 Ship3DView, 38-12 surfaces, 47 default_view rotation_offset]

actuals:
  tokens: 8600
  tasks: 2
  commits: 4

plan_head_before: ef362aa8edcb9ba81146d67748ac89b218d05909
plan_head_after: 4c07b5178bdc05e08816b5932cad84576a818667

tech-stack:
  added: []
  patterns:
    - "Pure TypeScript mirror of a Python rule, pinned by one shared golden JSON file read through readFileSync and process.cwd()"
    - "One shared helper composes fault detail lines for every surface, so copy is single-sourced (door part first, rotation part second)"
    - "Wrapper-level whole-deckplan refusal gated by a loader-stamped bare boolean plus a local check of the decks the viewer holds"

key-files:
  created:
    - src/components/domain/ship3d/scene/deckRotation.ts
    - src/components/domain/ship3d/scene/__tests__/deckRotation.test.ts
    - src/components/domain/encounter/deckplanFault.ts
    - src/components/domain/encounter/__tests__/deckplanFault.test.ts
    - src/components/domain/encounter/__tests__/EncounterMapRenderer.rotationRefusal.test.tsx
  modified:
    - src/components/domain/encounter/EncounterMapRenderer.tsx
    - src/types/encounterMap.ts
    - .planning/phases/38-scene-contract-and-3d-generation/38-UI-SPEC.md

key-decisions:
  - "The local rotation check reads deckHulls when present (full-location list), else the ghost decks, and takes the displayed deck's id and rotation from the map data; the displayed deck sits at its own id's position, else is inserted by level, else appended"
  - "GM lines write a string rotation verbatim and any other value as compact JSON (NaN and infinity as their String form), the same convention as the Python vectors; a deck whose id is not a string lists with an empty id"
  - "normalizedRotation rejects booleans explicitly and folds -0 to 0, mirroring the Python rule"
  - "The rotation flag reaches the wrapper with no new copy site: the loader-stamped flag rides the deck object that already becomes mapData, so no extra grep site needed a change; DeckplanPreviewPane (editor preview) is plan 09's scope"

patterns-established:
  - "deckplanFaultDetails({doorMessages, doorFlag, rotationLines, rotationFlag}): messages win over a flag; door part always first"

requirements-completed: [GEN-02]

coverage:
  - id: D1
    description: "TypeScript rotation rule gives the same kind and the exact same GM lines as Python for every shared golden vector, invalid wins over mixed, malformed decks never throw"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/deckRotation.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Shared deckplanFaultDetails helper composes door then rotation detail lines; the rotation copy never contains the word door"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/deckplanFault.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "The 2D live map refuses mixed or invalid rotations and rotation_structure_fault: players get the fixed screen with no deck id, the GM gets the vector lines or the neighbour-deck rotation line; clean maps render; ids reach the DOM as text only"
    requirement: "GEN-02"
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.rotationRefusal.test.tsx"
        status: pass
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/EncounterMapRenderer.doorRefusal.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "UI-SPEC Copywriting table records the approved rotation copy (invalid heading and closing line, neighbour-deck rotation line, ROTATION WARNING heading, shared door copy on 3D)"
    requirement: "GEN-02"
    verification:
      - kind: other
        ref: "grep of 38-UI-SPEC.md for the four copy strings (each count 1)"
        status: pass
    human_judgment: true
    rationale: "The wording is approved copy a human signed off in the phase discussion (D-18); whether the table reads clearly is a document judgment no test asserts"

duration: 7min
completed: 2026-12-03
status: complete
---

# Phase 38 Plan 05: TypeScript rotation check, shared fault details and 2D refusal Summary

**A pure `deckRotation.ts` that agrees with the Python rule on all 23 shared golden vectors, one `deckplanFault.ts` that composes door-then-rotation GM lines for every surface, and a Phase 37 wrapper branch that refuses mixed or invalid rotations on the live 2D map with a fixed player screen.**

## Performance

- **Duration:** about 7 min
- **Completed:** 2026-12-03
- **Tasks:** 2 (both TDD)
- **Files:** 8 (5 created, 3 modified)
- **Commits:** 4 measured from the plan ledger

## Accomplishments

- `deckRotation.ts` mirrors `core/deck_rotation.py`: `normalizedRotation` (absent or null reads 0; 0/90/180/270 and integral floats pass; booleans, strings, lists, NaN, infinity, 45, -90, 360, 90.5 fail), `rotationFaultKind` (invalid wins over mixed; a lone valid deck is never mixed) and `rotationFaultLines` (heading, one `<id>: rotation <N>` line per deck with no truncation, closing line). `deckRotation.test.ts` reads `core/tests/fixtures/deck_rotation_vectors.json` and runs 57 tests, including a guard that the file has at least 12 cases covering all three kinds.
- `deckplanFault.ts` owns `ANOTHER_DECK_FAULT_LINE` (moved unchanged out of `EncounterMapRenderer.tsx`) and `deckplanFaultDetails`, so plans 10 and 11 reuse the same door copy on the 3D surface (D-17).
- The `EncounterMapRenderer` wrapper now refuses when the door condition holds, or the decks the viewer holds fail the rotation rule, or `rotation_structure_fault` is true. Door lines come first, then rotation lines, for the GM only; players pass `undefined` details.
- `rotation_structure_fault?: boolean` added to `GridEncounterMapData`.
- `38-UI-SPEC.md` Copywriting table: player row renamed to cover a mixed or invalid rotation and a door fault; new rows for the invalid-rotation GM lines, the neighbour-deck rotation line, the `ROTATION WARNING` strip heading and the shared door copy on 3D. No other row changed.

## Task Commits

1. **Task 1 RED:** `549b1c5` test(38-05): failing tests for the TypeScript deck rotation rule (stub module)
2. **Task 1 GREEN:** `d5bc1de` feat(38-05): implement the TypeScript deck rotation rule and record the approved copy
3. **Task 2 RED:** `d730895` test(38-05): failing tests for the shared fault details and the 2D rotation refusal (stub helper, type field)
4. **Task 2 GREEN:** `4c07b51` feat(38-05): refuse a mixed or invalid deck rotation on the 2D live map

No REFACTOR commits were needed.

## TDD Gate Compliance

- **Task 1 RED:** 34 of 57 tests failing on assertions against a stub that returns null, empty list and empty string. `gsd check tdd-red-evidence` returned `RED_EVIDENCE_OK` for `ANOTHER_DECK_ROTATION_LINE > is one line about rotation that never says door` (a single-target `tap-flat` run, because a whole-file vitest TAP report with multi-line diffs is rejected as non-TAP data, the same finding as plan 03). Semantic assessment: the target ran and failed on the planned assertion (expected the approved line, got the stub's empty string), not on an import or fixture fault.
- **Task 1 GREEN:** 57 of 57 pass.
- **Task 2 RED:** 16 of 25 new tests failing on assertions. `RED_EVIDENCE_OK` for `rotation_structure_fault with a payload naming one deck: the player sees the fixed text only` (expected the fault screen, the unmodified wrapper rendered the map). Semantic assessment: failed on the planned assertion for the intended reason; the helper stub returned `[]` and the wrapper had no rotation branch.
- **Task 2 GREEN:** all new tests pass; the existing door refusal tests pass unchanged. Full suite after the last commit: 45 files, 1242 tests pass; `pnpm run typecheck` exits 0.

## Acceptance Criteria

- Task 1: `deckRotation.test.ts` 57 tests pass; `ANOTHER_DECK_ROTATION_LINE` count 1; `door error` count 0; the three UI-SPEC copy strings each count 1.
- Task 2: rotationRefusal, doorRefusal and deckplanFault tests pass (2 files for the first and third are new, 25 new tests); `rotation_structure_fault` appears in `EncounterMapRenderer.tsx` and `encounterMap.ts`; `const ANOTHER_DECK_FAULT_LINE` count in `EncounterMapRenderer.tsx` is 0; typecheck exits 0.

## Deviations from Plan

None - plan executed exactly as written. Choices inside the plan's latitude:

- The plan asked to mirror every grep site that carries `door_structure_fault` from the payload deck to the renderer. The grep found only `DeckplanPreviewPane.tsx` (the editor preview, which sets the door flag from a location-wide check and belongs to plan 09's rotation warning work) and `sceneInput.ts` (already reads `rotation_structure_fault`, from plan 03). The payload path needs no change because the loader-stamped flag rides the deck object that becomes `mapData` unchanged, and the rotationRefusal tests prove the wrapper reads it from `mapData`.
- One more case, a map with no deck stack and an invalid rotation, is covered beyond the listed behaviours.

## Issues Encountered

- `.venv/bin/ruff` is not installed; no Python changed in this plan, so there was nothing to lint.
- Vitest whole-file TAP reports are rejected by the RED classifier, so RED evidence used single-target `tap-flat` runs (as in plan 03).

## Known Stubs

None. The RED stubs for `deckRotation.ts` and `deckplanFault.ts` were replaced in the GREEN commits.

## Threat Flags

None. T-38-15 (player information disclosure) is mitigated and tested: players pass `undefined` details and the player DOM contains no deck id, rotation word or fix line. T-38-16 (XSS through deck ids) is mitigated and tested: a markup-like id renders as literal text and creates no `img` element. No package was installed (T-38-SC).

## Next Phase Readiness

Plans 10 and 11 can import `deckplanFaultDetails` and `ANOTHER_DECK_FAULT_LINE` from `src/components/domain/encounter/deckplanFault.ts` and `rotationFaultKind`, `rotationFaultLines` and `ANOTHER_DECK_ROTATION_LINE` from `src/components/domain/ship3d/scene/deckRotation.ts`. Plan 09 still has to set `rotation_structure_fault` in `DeckplanPreviewPane` and add the `ROTATION WARNING` strip row; the copy it needs is in the UI-SPEC.

## Self-Check: PASSED

- FOUND: deckRotation.ts, deckRotation.test.ts, deckplanFault.ts, deckplanFault.test.ts, EncounterMapRenderer.rotationRefusal.test.tsx, EncounterMapRenderer.tsx, encounterMap.ts, 38-UI-SPEC.md
- FOUND commits: 549b1c5, d5bc1de, d730895, 4c07b51
- Verification: `pnpm vitest run` 1242 tests pass; `pnpm run typecheck` exit 0
