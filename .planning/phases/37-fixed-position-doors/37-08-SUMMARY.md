---
phase: 37-fixed-position-doors
plan: 08
subsystem: frontend-door-contract
tags: [doors, validator, normalizer, typescript, golden-vectors, lenient-geometry]
status: complete

requires:
  - phase: 37-fixed-position-doors
    provides: "core/door_contract.py and core/tests/fixtures/door_structure_vectors.json (37-01), fixed-position repo deckplans (37-06)"
provides:
  - "doorValidator.ts: doorLabel, validateDeckDoors, validateDoorStructure, DoorStructureIssue (mirror of core/door_contract.py, held to the shared 32 golden vectors)"
  - "doorNormalizer.ts reduced to fixed-position doors with required ids; along or id-less doors throw DoorNormalizationError"
  - "normalizeDoorsLenient + DroppedDoor: the one lenient geometry rule (unplaceable door dropped as geometry, later of two overlapping doors dropped as overlap)"
  - "encounterMap.ts: DOOR_STATUSES const, derived DoorStatus, single-form AuthoredDoor with required id, GridEncounterMapData.door_structure_fault"
  - "hologramStyle.ts: exported DOOR_ALERT_STATUSES (LOCKED, SEALED, DAMAGED)"
affects: [37-09, 37-11, 37-13]

requirements-completed: [DOOR-02, DOOR-04]

actuals:
  tokens: 19000
  tasks: 2
  commits: 4
plan_head_before: 60a24843e97ee11b9405f61c98a6377aefc0657a
plan_head_after: 077504b6bf0eae236dfaee406a26ea125f82c3ce
commits: 4

tech-stack:
  added: []
  patterns:
    - "TypeScript rule mirror held to a shared golden JSON file with a REQUIRED_NAMES guard"
    - "Strict and lenient forms share one scan (findOverlaps); the strict form throws on the first pair, the lenient form resolves pairs in list order"

key-files:
  created:
    - src/components/domain/encounter/doors/doorValidator.ts
    - src/components/domain/encounter/doors/__tests__/doorValidator.test.ts
  modified:
    - src/components/domain/encounter/doors/doorNormalizer.ts
    - src/components/domain/encounter/doors/__tests__/doorNormalizer.test.ts
    - src/types/encounterMap.ts
    - src/components/domain/hologram/hologramStyle.ts
    - src/components/domain/hologram/__tests__/hologramStyle.test.ts

key-decisions:
  - "Ids and the explicit-id requirement live in the validator and the normalizer; nothing derives an id any more (D-03)"
  - "findOverlaps returns every overlapping pair as authored index pairs; detectOverlap throws for the first (message and attached entry unchanged), normalizeDoorsLenient resolves pairs by smallest later-door index"
  - "AuthoredDoorPos was folded into AuthoredDoor (one interface); AuthoredDoorRel and isAuthoredDoorPos deleted"
  - "InterDeckConnection.status now accepts all five DoorStatus values (SEALED added)"

requirements: [DOOR-02, DOOR-04]
---

# Phase 37 Plan 08: TypeScript Door Validator and Fixed-Position Normalizer Summary

**A TypeScript mirror of core/door_contract.py that matches all 32 shared golden vectors and the six repo deckplans, a normalizer reduced to fixed-position doors with required ids, and one lenient geometry rule (`normalizeDoorsLenient`) that drops unplaceable doors and the later of two overlapping doors.**

## Accomplishments

- **Validator (Task 1, tracer):** `doorValidator.ts` is a pure module reporting the five structural faults (`along`, `missing-position`, `missing-id`, `duplicate-id`, `unknown-status`) in deck, door, rule order with the same labels as Python. `validateDeckDoors` serves the renderer (one deck, ids unique within it); `validateDoorStructure` checks ids across all decks. Never throws on null, non-array or malformed input; ids compare by strict equality. The statuses come from `DOOR_STATUSES` in `encounterMap.ts` (no second list).
- **Normalizer (Task 2):** `resolveBRel`, `validateAlongFits`, `deriveId`, `findSharedEdge`, `normalAngleDeg`, `polylinePointAt`, `computeEdgeLen` and the relational branch of overlap detection are gone. `normalizeDoor` throws first for an `along` key and for a missing/blank/non-string id, naming the door by id, else rooms, else `#index`. The position path returns the authored id and keeps every prior geometry check.
- **Lenient rule:** `findOverlaps` (every pair, never throws) backs both `detectOverlap` (strict `normalizeDoors` throws the same error as before) and `normalizeDoorsLenient`, which never throws, returns `doors` in original order and `dropped` sorted by index (reasons `geometry` and `overlap`). An A-B-C chain drops only B.
- **Types:** `DOOR_STATUSES` const array, derived `DoorStatus`, single `AuthoredDoor` with required `id`, optional `GridEncounterMapData.door_structure_fault` (flag only), `InterDeckConnection.status: DoorStatus`.
- **Hologram:** `BROKEN` removed; `DOOR_ALERT_STATUSES` exported as `ReadonlySet<DoorStatus>` of LOCKED, SEALED, DAMAGED.
- **Schema Sync:** judged and recorded in the plan: no docs/schemas change here (37-09 documents render refusal and the lenient rule with the code that introduces them).

## Task Commits

| Task | Commit | Type | Description |
|------|--------|------|-------------|
| 1 RED | cb9bce8 | test | failing golden-vector tests, stub validator, DOOR_STATUSES const |
| 1 GREEN | 370b288 | feat | TypeScript door structure validator |
| 2 RED | 4b61270 | test | failing normalizer rejection, lenient and DOOR_ALERT_STATUSES tests |
| 2 GREEN | 077504b | feat | fixed-position normalizer, lenient form, types, hologram subset |

Tracer gate (auto mode): after Task 1 the `<verify>` command was re-run and passed (54 tests) before Task 2 started.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] DOOR_ALERT_STATUSES test added in a file outside files_modified**
- **Found during:** Task 2
- **Issue:** the plan's behavior list requires `DOOR_ALERT_STATUSES` to hold only LOCKED, SEALED, DAMAGED, but its `files_modified` has no test for `hologramStyle.ts` (the parity test is pinned to 37-13).
- **Fix:** one `describe` block added to the existing `src/components/domain/hologram/__tests__/hologramStyle.test.ts`.
- **Commit:** 4b61270

**2. [Rule 1 - Interpretation] `corridorDoorVisibility.test.ts` left unchanged**
- **Found during:** Task 2
- **Issue:** the plan allowed changing fixtures that rely on `along` or missing ids; its cases read the converted repo deckplans and use no inline fixtures, so no change was needed. It and `migratedMaps.test.ts` pass unmodified.

**Total deviations:** 1 auto-fixed (missing test coverage), 1 no-op. **Impact:** one extra test file touched; no production scope change.

## Issues Encountered

- The TypeScript validator requires finite numbers for `position` values (as the plan specifies); Python's check accepts any int or float including infinities. No shared vector exercises the difference, and YAML-authored data cannot realistically carry it.
- A non-string deck `id` is reported as `deckId: null` in TypeScript (Python reports the raw value). No vector covers it.
- `DoorNormalizationError` logs from `EncounterMapRenderer` tests are pre-existing fixture output (a self-paired room door), not new.

## Verification

- `pnpm run typecheck`: passes (AuthoredDoorRel and isAuthoredDoorPos gone).
- `pnpm vitest run src/components/domain/encounter/doors`: passes (doorValidator 54, doorNormalizer, corridorDoorVisibility 15, migratedMaps 6).
- Full `pnpm vitest run`: 36 files, 1076 tests pass.
- Acceptance: source contains no `deriveId` (asserted by a test); strict overlap tests still throw; lenient tests show the later door dropped, the reversed list dropping the other, and the chain keeping its two outer doors; `doorValidator.ts` has no React import.

## Known Stubs

None. (The RED-commit stub validator was replaced in 370b288.)

## Threat Flags

None. T-37-21 (validator drift) is mitigated by the shared golden vectors with the 20-vector minimum and the REQUIRED_NAMES guard; T-37-SC accepted (no installs, no manifest changes).

## Next Phase Readiness

Ready for 37-09 (renderer and GM preview consume `validateDeckDoors`, `validateDoorStructure`, `normalizeDoorsLenient` and `door_structure_fault`) and 37-13 (cross-language status parity against `DOOR_STATUSES` and `DOOR_ALERT_STATUSES`).

## Self-Check: PASSED
