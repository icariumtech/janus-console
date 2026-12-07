---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 04
subsystem: ui
tags: [typescript, vitest, fog-of-war, overlays, door-icons, hologram]

requires:
  - phase: 38-generated-ship-scene
    provides: scene/contract.ts DOOR_STATUSES re-export, geometryKey, hologramStyle styleFor, detailNormalizer partitionDetails
provides:
  - EncounterOverlayInput plus playerOverlayInput, gmOverlayInput and overlayContentKey (sanitised, copied overlay input for the active deck)
  - buildOverlayModel (viewer-aware POIs, detail groups and vents with GM ghost flags)
  - DOOR_ICON_SPECS, doorIconSpec and IconOp (five distinct door glyphs keyed on DOOR_STATUSES)
  - LOCKED doors drawn amber in styleFor (hologram and generated scene)
affects: [39-07, 39-09, 39-10, 39-11, 39-12, 39-13, 39-15]

actuals:
  tokens: 9500
  tasks: 3
  commits: 7
plan_head_before: 923035f88ee5e496c48f40c75b384e3f384a0afc
plan_head_after: 14554157604196bd1b1a5daf9f3b990959129e81

tech-stack:
  added: []
  patterns:
    - "Overlay fog is decided in one pure module (overlayModel); scene components only draw what it returns"
    - "Icon table built by iterating DOOR_STATUSES; Record<DoorStatus,...> makes a new status a typecheck error"
    - "Payload text kept only when typeof string, never stringified (T-39-10)"

key-files:
  created:
    - src/components/domain/ship3d/scene/overlayInput.ts
    - src/components/domain/ship3d/scene/overlayModel.ts
    - src/components/domain/ship3d/scene/generate/doorIcons.ts
    - src/components/domain/ship3d/scene/__tests__/overlayInput.test.ts
    - src/components/domain/ship3d/scene/__tests__/overlayModel.test.ts
    - src/components/domain/ship3d/scene/__tests__/doorIcons.test.ts
  modified:
    - src/components/domain/hologram/hologramStyle.ts
    - src/components/domain/hologram/__tests__/hologramStyle.test.ts
    - src/components/domain/ship3d/scene/__tests__/buildParts.test.ts

key-decisions:
  - "LOCKED doors are amber (COLORS.amber, fill 0.35, edge 2.4); DOOR_ALERT_STATUSES is now SEALED and DAMAGED only (D-08, D-R5)"
  - "An empty exterior group or empty room group is not emitted; vents is null when the deck has none"
  - "With presentRoomIds a player's item set follows set membership only, so a POI in a room unknown to the deck is absent there but present under the plain roomVisibility rule (2D parity)"
  - "Door icon table keys are unquoted Record keys plus iteration over DOOR_STATUSES; the five words are never retyped as a list"

patterns-established:
  - "Mutation check recorded per fog rule: remove the player branch, the named test goes red"

requirements-completed: [VIEW-03, VIEW-04, VIEW-05, DET-04]

coverage:
  - id: D1
    description: "Player and GM overlay inputs are typed, sanitised copies with a stable content key"
    requirement: DET-04
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayInput.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Overlay model gives each viewer exactly its POIs, interior details and vents, with GM ghost flags"
    requirement: VIEW-05
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/overlayModel.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Door icon table keyed on DOOR_STATUSES, five distinct shapes, equals the Python status list"
    requirement: VIEW-04
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/doorIcons.test.ts"
        status: pass
    human_judgment: false
  - id: D4
    description: "LOCKED doors draw amber; SEALED and DAMAGED stay hazard"
    requirement: VIEW-04
    verification:
      - kind: unit
        ref: "src/components/domain/hologram/__tests__/hologramStyle.test.ts#turns a locked door amber"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/scene/__tests__/buildParts.test.ts#colours a locked door amber"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-07
status: complete
---

# Phase 39 Plan 04: Overlay Fog Model and Door Icon Table Summary

**Pure, tested overlay layer for the 3D encounter view: a sanitised EncounterOverlayInput, a viewer-aware buildOverlayModel that decides POI, detail-line and vent fog in one place, a five-glyph door icon table keyed on DOOR_STATUSES, and LOCKED doors turned amber.**

## Performance

- **Duration:** about 6 min of execution (plus worktree setup)
- **Started:** 2026-12-07T18:43:13Z
- **Completed:** 2026-12-07T18:49:26Z
- **Tasks:** 3 (all TDD, RED then GREEN each)
- **Files modified:** 9 (6 created, 3 modified)

## Accomplishments

- `playerOverlayInput` / `gmOverlayInput` share one extractor. POI name, status, description and shaft are carried only when `typeof === 'string'`; a non-string is dropped, never stringified (T-39-10). All lists are deep copies; no visibility logic lives here (`grep -c roomVisibility` is 0).
- `buildOverlayModel` is the fog contract for the overlays: players get POIs and interior details of present rooms only (exterior details always), vents only while `ventsVisible`; the GM gets everything with `ghost` flags for hidden rooms and for vents while the layer is off. Dangling-room details go through `partitionDetails` (dropped for players, exterior plus one warning for the GM).
- `DOOR_ICON_SPECS` has five distinct shapes (chevrons, bar, padlock, hatched-box, crack) in a 64 by 64 box, colours from `COLORS` and `styleFor`; no new hex literals. `doorIconSpec` falls back to CLOSED for unknown input.
- LOCKED left `DOOR_ALERT_STATUSES` and now returns `COLORS.amber` (fill 0.35, edge 2.4).

## Task Commits

1. **Task 1: EncounterOverlayInput and extractors**
   - RED `ba6f121` (test), test fix `05d9501` (test), GREEN `3d94479` (feat)
2. **Task 2: Viewer-aware overlay model**
   - RED `3f4dfe0` (test), GREEN `9281b42` (feat)
3. **Task 3: Door icon table and amber LOCKED**
   - RED `596b8af` (test), GREEN `1455415` (feat)

**Plan metadata:** the docs commit carrying this SUMMARY follows `1455415`.

## TDD Gate Compliance

RED then GREEN present for each of the three tasks. RED evidence for each was validated with `gsd-tools check tdd-red-evidence` (TAP reporter, `RED_EVIDENCE_OK`):

- **Task 1 RED:** target `overlayContentKey > changes when a POI name, a vent point, a detail entry or the deck id changes` failed on its assertion because the signature-only stub returned `''` for every input (10 of 11 tests red). Semantic assessment: the target executed and failed on the planned assertion, not on an import or fixture fault. A first run without the stub failed at import resolution; that was INVALID_RED and was not used. The test file was also adjusted to avoid multi-line vitest diffs that break the TAP parser.
- **Task 2 RED:** target `POIs > player: a hidden-room POI is absent, ...` failed (expected `p-bridge,p-unknown`, stub returned empty); 8 of 12 tests red. Semantic assessment: intended assertion failure against a types-only stub.
- **Task 3 RED:** target `styleFor > turns a locked door amber with the alert fill and edge weight` failed with `expected '#8b5555' to be '#8b7355'`; 6 tests red across hologramStyle, buildParts and doorIcons. Semantic assessment: the old LOCKED-is-hazard rule failed the new amber assertion, exactly the planned change.

The Task 1 correction commit (`05d9501`) is a `test(...)` commit: one RED expectation wrongly listed a vent whose `points` was not an array as kept; the plan says it is dropped.

### Mutation checks (acceptance for Task 2 and the LOCKED guard)

Each player-side rule was removed in turn from `overlayModel.ts` / `hologramStyle.ts`, the suite run, and the file restored byte-identical:

| Mutation | Result |
|---|---|
| Player POI room gate removed (Test 1) | 3 tests red (hidden-room POI, non-string room, presentRoomIds) |
| Player interior-detail gate removed (Test 3) | 2 tests red (detail lines player, presentRoomIds) |
| Player vents gate removed (Test 6) | 2 tests red (null while hidden, leaked list withheld) |
| LOCKED branch removed from styleFor | 2 tests red (hologramStyle amber test, buildParts locked-door test) |

## Verification

- `pnpm vitest run src/components/domain`: 56 files, 1429 tests, all pass (includes Phase 38 suites and the updated LOCKED assertions).
- `pnpm run typecheck`: exit 0.
- Acceptance greps: `roomVisibility` in overlayInput.ts is 0; `partitionDetails` in overlayModel.ts is 1 import plus use; `'LOCKED'` in hologramStyle.ts is 1; `DOOR_STATUSES` in doorIcons.ts is 4; `'OPEN'` in doorIcons.ts is 0.
- Test counts: overlayInput 11, overlayModel 12, doorIcons 5.

## Decisions Made

- Empty groups are not emitted (no empty exterior group, no group for a room without entries); `vents` is `null` when the deck has no vents. Consumers iterate groups, so this only removes dead entries.
- Under `presentRoomIds` a player's items follow set membership strictly, so a POI whose room is unknown to the deck is absent there, while under the plain `roomVisibility` rule it is present (2D parity). The plan specifies both rules; plan 07/10 should pass `presentRoomIds` only when it has the full set of drawn rooms.
- The icon table uses `Record<DoorStatus, Glyph>` with unquoted keys plus iteration over `DOOR_STATUSES`, so the five words are never retyped as a list and a new status fails typecheck.

## For PARITY.md (recorded per plan)

LOCKED doors now draw amber (`COLORS.amber`, fill 0.35, edge 2.4) everywhere `styleFor` is used. That includes the generated scene and the glb hologram, so both change together. This supersedes the Phase 38 rule that LOCKED, SEALED and DAMAGED were all hazard (D-08, D-R5). Phase 38 tests that pinned the old rule (`hologramStyle.test.ts` hazard test and `DOOR_ALERT_STATUSES` set test, `buildParts.test.ts` locked-door colour) were updated; every other assertion in those tests is unchanged. `PARITY.md` itself was not in this plan's files and was not edited.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Worktree base and node_modules**
- **Found during:** startup
- **Issue:** the worktree HEAD (`68289cc`) was an ancestor of the expected base and had no commits of its own, so `.planning/phases/39-...` did not exist. `node_modules` was also absent in the worktree.
- **Fix:** `git reset --hard 923035f` as the dispatch instructions allow for a worktree with no commits of its own; symlinked the main checkout's `node_modules` (gitignored, not committed) so vitest and tsc run.
- **Verification:** HEAD equals the expected base; all test runs above use that setup.

**2. [Rule 1 - Bug in own RED test] Vent filter expectation**
- **Found during:** Task 1 GREEN
- **Issue:** RED expected `v1,v2` but a vent with non-array `points` must be dropped.
- **Fix:** corrected the expectation to `v1` in its own `test(39-04)` commit `05d9501`.

No scope changes beyond the plan. Architectural decisions (Rule 4): none.

## Issues Encountered

- The `gsd-tools check tdd-red-evidence` TAP parser rejects vitest output containing multi-line `expected:` blocks (object and array diffs), reporting INVALID_RED `invalid_record`. Worked around by asserting string-joined values (`join(',')` with `toBe`) in the RED-target tests; recorded so later plans in this phase can do the same.
- zsh does not word-split an unquoted `$FILES` variable, which briefly produced an empty TAP report; passing explicit paths fixed it.

## Known Stubs

None. The RED-phase stubs in `overlayInput.ts`, `overlayModel.ts` and `doorIcons.ts` were fully replaced in GREEN.

## Threat Flags

None. No new endpoints, auth paths or trust-boundary schema changes; this plan adds pure client-side modules covered by T-39-09, T-39-10 and T-39-11.

## Next Phase Readiness

Plans 07, 09, 10, 11, 12, 13 and 15 can consume `EncounterOverlayInput`, `buildOverlayModel` and `DOOR_ICON_SPECS` without re-deciding any visibility rule. Rendering overlay text must stay as React text children (enforced in plans 11, 14, 15). STATE.md and ROADMAP.md were deliberately not touched (orchestrator-owned).

## Self-Check: PASSED

- Files exist: overlayInput.ts, overlayModel.ts, generate/doorIcons.ts, the three new test files, and the three modified files.
- Commits exist and are ancestors of HEAD: ba6f121, 05d9501, 3d94479, 3f4dfe0, 9281b42, 596b8af, 1455415.

---
*Phase: 39-3d-encounter-view-camera-fog-doors-pois*
*Completed: 2026-12-07*
