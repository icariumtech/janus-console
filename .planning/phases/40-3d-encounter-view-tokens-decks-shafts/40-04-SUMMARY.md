---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 04
subsystem: ui
tags: [shafts, three, vitest, tdd, encounter, fog]
requires:
  - phase: 36
    provides: shaftRules.ts validateShafts, shaftKind, sanitizeShaftSizes (reused, not re-derived)
provides:
  - "ship3d/scene/shaftStubs.ts: ShaftStub, ShaftStubInput, deriveShaftStubs, stubLabel, STUB_NAME_MAX_CHARS, StubDirection"
  - "ship3d/scene/shaftStubContent.ts: buildShaftStubContent, ShaftStubContent, SHAFT_STUB_COLOUR, STUB_HEIGHT, STUB_MARKER_CSS_PX"
  - "ship3d/scene/overlayContent.ts: isShaftStopPoi, POI decal and pick anchor skipped for shaft stops"
affects: [40-11]
plan_head_before: d5e9595e152670fe49c838721f9a2a68c8558f64
plan_head_after: 352393c243dcc94328cca24f86b3928d05de3904
actuals:
  tokens: 11000
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "Stub derivation reads only report.shafts of validateShafts; the player's hidden or room-less shaft entries are removed before the rules run"
    - "Three merged objects (InstancedMesh, LineSegments, Points with a flip attribute) give a fixed 3-draw-call budget for any stub count"
key-files:
  created:
    - src/components/domain/ship3d/scene/shaftStubs.ts
    - src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts
    - src/components/domain/ship3d/scene/shaftStubContent.ts
    - src/components/domain/ship3d/scene/__tests__/shaftStubContent.test.ts
  modified:
    - src/components/domain/ship3d/scene/overlayContent.ts
    - src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts
key-decisions:
  - "A player's shaft POIs in a hidden room or with no room id are removed before validateShafts, so a hidden neighbouring stop decides neither validity nor direction (fail closed, T-40-11)"
  - "Stub teal #7ab8b8 is a local exported constant (SHAFT_STUB_COLOUR); COLORS.tealBright in mapColors is #5a7a7a, not the UI-SPEC value (same finding as 40-02); fill uses COLORS.hullFill #142020"
  - "A dimmed GM stub is dimmed through per-instance and per-vertex colour (one object cannot carry per-instance opacity); the marker shader uses a per-point alpha"
requirements-completed: [VIEW-06]
coverage:
  - id: D1
    description: "Fog-aware stub set: direction from neighbour or continuation, one stub per shaft and direction, player drops hidden and room-less stops, GM dims hidden ones to 0.22, label and title rule, name only for known decks"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts"
        status: pass
      - kind: command
        ref: "pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D2
    description: "Stub content in at most 3 draw calls for any count: solid up columns, plain and dashed edges, flipped chevron markers, ghost dim, dispose"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/shaftStubContent.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Shaft stop POIs draw no decal and give no pick anchor on the 3D path; other POIs unchanged"
    requirement: VIEW-06
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayContent.test.ts"
        status: pass
    human_judgment: false
  - id: D4
    description: "Stub chevron legibility and dashed-versus-solid readability on a real canvas at 16 CSS px"
    requirement: VIEW-06
    human_judgment: true
    rationale: "Visual quality of the shader chevron and dashed edges is not asserted by any test; plan 11 mounts the stubs and the phase UAT judges them"
duration: 6 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 04: Shaft stubs Summary

**Shaft stubs for the active deck: a fog-aware derivation built on the existing shaft rules, a three-draw-call three.js builder (solid up columns, dashed down columns, flip-in-shader chevrons), and suppression of the duplicate shaft POI decal.**

## Performance

- **Duration:** 6 min (about 03:13Z to 03:19Z on 2026-12-10)
- **Tasks:** 3
- **Files:** 4 created, 2 modified

## Accomplishments

- `shaftStubs.ts`: `deriveShaftStubs` calls `validateShafts` and reads only `report.shafts` (kind, grouping, alignment, size). Direction is the nearest stop of the shaft above or below the active deck's level, or a `shaft_continuations` entry (no target, UP or DOWN label). One stub per (shaft, direction), sorted by shaft then direction. `stubLabel` cuts at the first ` - `, uppercases, keeps 11 characters plus an ellipsis over 12. A name is used only when it is an own entry of `deckNames`.
- Fog: the input type has no field for the server's hidden shaft ends. A player's shaft entries in a hidden room, or with no room id, are removed before the rules run; the GM keeps every stop and gets `dim` 0.22 for a hidden room. The 2D skip-when-no-room gap is not copied.
- `shaftStubContent.ts`: `buildShaftStubContent({stubs, centre, floorY, dpr?})` returns `{group, drawCalls, setDpr, dispose}`. One `InstancedMesh` (unit box scaled per stub, fill `#142020` at 0.6) for up columns, one `LineSegments` for all column edges (12 plain edges for up, dashed segments of 0.1 with 0.1 gaps for down), one `Points` with a `ShaderMaterial` (16 CSS px times dpr, `aDir` flips the chevron for down). An empty set adds no object; a down-only set has no fill. Fifty mixed stubs are 3 calls. Nothing is pickable.
- `overlayContent.ts`: `isShaftStopPoi` (non-empty string shaft id on a ladder or elevator icon, via `shaftKind`) filters the POI list before decals are grouped, so no decal and no anchor remain for a shaft stop. A ladder icon with no shaft id keeps its decal.

## TDD Gate Compliance

RED evidence: Tasks 1 and 2 ran `pnpm vitest run <test file>` and reported a failed import of the missing module, "Tests no tests", Test Files 1 failed; this is the planned RED per the plan ("confirm it fails on the missing module"), as in plans 40-02 and 40-03. Task 3 added five cases to an existing file: 4 failed on `isShaftStopPoi is not a function` or on the decal and anchor counts (2 vs 0 etc.), the fifth (a POI with a shaft id but a non-shaft icon, a negative case) and the 23 existing tests passed. Semantic assessment: each failure was on the planned behaviour, no fixture fault. The `type: execute` plan does not use the `tdd-red-evidence` classifier file, so none was written.

- Task 1: RED 6893b10 (25 tests), GREEN 056948d
- Task 2: RED aef25dd (13 tests), GREEN 4878429
- Task 3: RED 675d876 (5 new cases), GREEN 352393c
- No REFACTOR commits (none needed).

## Task Commits

1. 6893b10 `test(40-04): add failing shaft stub tests`
2. 056948d `feat(40-04): derive fog-aware shaft stubs`
3. aef25dd `test(40-04): add failing shaft stub content tests`
4. 4878429 `feat(40-04): build shaft stub content in three draw calls`
5. 675d876 `test(40-04): add failing shaft decal suppression tests`
6. 352393c `feat(40-04): suppress the shaft POI decal on the 3D path`

## Decisions Made

- Player entries are filtered before `validateShafts`, not only after. Filtering only the output would let a hidden neighbouring stop still decide that a shaft is drawable and which way it points; the plan only required the output gate, this is the stricter form.
- Colour: the plan names `COLORS.tealBright` for `#7ab8b8`, but that constant is `#5a7a7a`. The UI-SPEC value `#7ab8b8` is used as the local constant `SHAFT_STUB_COLOUR`; the fill reuses `COLORS.hullFill` (`#142020`). No amber.

## Deviations from Plan

**1. [Rule 3 - Blocker] Shafts block built from `sanitizeShaftSizes`, wrapped as `{id: {size}}`**
- **Found during:** Task 1
- **Issue:** The plan says to build the `shafts` block "exactly as deckStack.ts builds it". `deckStack.ts` builds no block; it only sanitises the wire `{id: {w, h}}` into `shaftSizes`, and the 2D model reads sizes beside `validateShafts`.
- **Fix:** `sanitizeShaftSizes(shaftSizes)` (the shared sanitiser), then each entry wrapped as `{size}`, which is the shape `validateShafts` reads, so the size still comes from `report.shafts` (D-12). The extra block issues are ignored because only `report.shafts` is read.
- **Files modified:** src/components/domain/ship3d/scene/shaftStubs.ts
- **Commit:** 056948d

Small additions beyond the listed exports: `StubDirection`, `ShaftStubInput`, `ShaftStubContent`, `BuildShaftStubArgs`, `STUB_HEIGHT`, `STUB_MARKER_CSS_PX`, `SHAFT_STUB_COLOUR`, an optional `dpr` argument and a `setDpr` method on the builder (the markers are screen-sized, as the door icons are in overlayContent).

**Total deviations:** 1 auto-fixed (Rule 3). **Impact:** none on behaviour or interface.

## Verification

- `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter/geometry`: 72 files, 1592 tests pass. `src/components/domain/ship3d/scene` alone: 33 files, 615 tests (25 + 13 + 5 new).
- `pnpm run typecheck`: exit 0, no output (includes the `@ts-expect-error` proving `hidden_shaft_stops` is not an input).
- Acceptance greps: `validateShafts` in shaftStubs.ts (5); `hidden_shaft_stops`/`hiddenStops` in non-comment lines of shaftStubs.ts (0); `react`/`three` imports in shaftStubs.ts (0); `8b7355` in shaftStubContent.ts (0); `countDrawCalls` in shaftStubContent.ts (2); `isShaftStopPoi` in overlayContent.ts (2).

## Notes for downstream plans

- Plan 11 mounts `buildShaftStubContent(...).group` in ship-root space next to the overlay root and supplies `deckNames`: every deck for the GM, the `adjacent_decks` names only for a player. Labels (`stub.label`), the 44 px hit proxy and the GM jump (`stub.targetDeckId`, `stub.title`) are its job; the builder returns no picking.
- Callers pass decks with flattened `poi` (as `normalizeClientPoi` produces); the wire `hidden_shaft_stops` must NOT be added to them for a player.
- Flagged assumptions held as planned: a shaft with one stop and no neighbour gets no stub even with a continuation; a mid-shaft stop gets two stubs; a lone ladder POI with no shaft id keeps its decal.
- The stub footprint is centred on the stop's own position (as the 2D `buildEnd` does), not snapped to the room.

## Known Stubs

None.

## Threat Flags

None.

## Issues Encountered

None.

## Self-Check: PASSED

Created files present on disk (shaftStubs.ts, shaftStubContent.ts, both test files); commits 6893b10, 056948d, aef25dd, 4878429, 675d876, 352393c are ancestors of HEAD; all acceptance criteria and plan verification commands pass.
