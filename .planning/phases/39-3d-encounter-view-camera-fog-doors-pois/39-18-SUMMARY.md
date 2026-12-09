---
phase: 39-3d-encounter-view-camera-fog-doors-pois
plan: 18
subsystem: ship3d encounter view (player fog, overlays, doors)
tags: [gap-closure, G-39-6, fog, retention, doors, pois, detail-lines]
requires: [39-07, 39-09, 39-10, 39-17]
provides:
  - createOverlayRetention and drawnHiddenRoomIds (scene/overlayModel.ts)
  - retainedDoors option (scene/buildEncounterContent.ts)
  - remembered-door retention (scene/sceneController.ts)
  - retention call in EncounterOverlays.tsx
affects: [Phase 40 overlays on ghost decks, Phase 44 glb checklist, Phase 47 PARITY gate]
tech-stack:
  added: []
  patterns: [reuse the controller's drawn set as the single fall window; previous-model-only retention (fail closed)]
key-files:
  created:
    - src/components/domain/ship3d/__tests__/hideOverlays.tracer.test.tsx
  modified:
    - src/components/domain/ship3d/scene/overlayModel.ts
    - src/components/domain/ship3d/scene/buildEncounterContent.ts
    - src/components/domain/ship3d/scene/sceneController.ts
    - src/components/domain/ship3d/EncounterOverlays.tsx
    - src/components/domain/ship3d/scene/__tests__/overlayModel.test.ts
    - src/components/domain/ship3d/scene/__tests__/buildEncounterContent.test.ts
    - src/components/domain/ship3d/scene/__tests__/sceneController.test.ts
    - .planning/PARITY.md
decisions:
  - "Overlay retention window = drawnRoomIds intersected with roomVisibility[id] === false; no new timing source or prop"
  - "Retained doors are offered by the controller and re-checked by the builder (two independent guards, T-39-48)"
status: complete
duration: about 1 h
completed: 2026-12-09
commits: 4
plan_head_before: 7d6dab8bd256e5807216d679c0e16c740575ae88
plan_head_after: f108387605356fb3efc97d2def67c6959fb7fe68
actuals:
  tokens: 11500
  tasks: 3
  commits: 4
---

# Phase 39 Plan 18: Hide retention for doors, POIs and detail lines Summary

On a player display a room the GM hides now keeps its door bar, door status icon, POIs and detail lines while its floor and walls fall, and all of them switch off in the frame the room leaves the drawn set (the end of its fall), with no wire, server or schema change.

## What was built

- **overlayModel.ts**: `drawnHiddenRoomIds(drawn, roomVisibility)` and `createOverlayRetention()` (`apply(base, scope)`, `reset()`). Items come only from the model the helper last returned (already built under player fog by `buildOverlayModel`); the GM viewer, a deck change and `reset()` clear the store; vents are always the base's.
- **buildEncounterContent.ts**: `retainedDoors` option (player only). A retained door is drawn only while one of its rooms is a retained room drawn in the same build and the door is not already a model door node. It takes the same bucket and anchor path as any door, so no draw call is added.
- **sceneController.ts**: remembers the last door node per id (`lastDoors`), forgets one when it is absent from the model and none of its rooms is remembered, and offers the doors of the currently retained hiding rooms (player, animated only). Their cache keys join the prune set. `inputSignature`, `TickResult`, the public interface and `revealState.ts` are unchanged.
- **EncounterOverlays.tsx**: one retention object in a ref, applied to the viewer-aware model in the existing memo; header comment rewritten.
- **Tests**: end-to-end tracer through the real controller, content builder, overlay model and `EncounterOverlays` (3 tests), plus 6 retention tests in `overlayModel.test.ts`, 6 in `buildEncounterContent.test.ts` and 7 in `sceneController.test.ts`.
- **PARITY.md**: row 19 done with the user decision of 2026-12-09 and the proving tests; one glb checklist line ("A hiding room keeps its doors, POIs and detail lines until its fall ends"). Rows 17, 18, 20 and 21 are byte-identical to the working tree as found (the user's edits were already committed in 7d6dab8; the commit carries only row 19 and the glb line).

## Gap resolution: G-39-6

Resolved for **doors, POIs and detail lines only**. **Vents are unaffected**: they are a GM-toggled layer that is not gated by room (D-R1), a hide never adds, removes or changes them, and `overlayModel` Test E (the vents of the result are the base's vents in every case) proves it. The vents item of G-39-6's `missing` list is closed as "no change needed". The browser check below still covers the VENTS toggle.

## RED evidence (Task 1, tdd_mode)

Command: `pnpm vitest run src/components/domain/ship3d/__tests__/hideOverlays.tracer.test.tsx`, exit code 1, 1 failed and 2 passed. The failing test is Test 2 (mid-fall): `expected [] to deeply equal ['dv']` on `controller.doors()`, i.e. the door anchor is gone mid-fall. Semantic assessment: a genuine RED. It fails on the planned behaviour assertion (door, and with it the POI, vanish on the first frame), not on an import, harness or fixture fault; Tests 1 and 3 (before the hide, after the fall) pass as designed. Committed as 3119323.

## Mutation checks (Task 2)

Task 1's code already satisfied every Task 2 case, so no hardening fix commit was needed; the new cases are regression guards, verified by mutation (each reverted):

1. Controller offers retained doors without the retained-room test: no case went red at first, because the builder's own guard still blocks the door (defence in depth). Added `Test I: only the doors of rooms that are retained now are offered`, which asserts the cache prune live set and the door list; the mutation now turns it red (1 failed).
2. Builder drops the drawn-retained-room test: `retainedDoors ... does not draw the door when none of its rooms is a retained room` red (1 failed).
3. Helper skips the deck id check: Test D red (1 failed).
4. Helper keeps items for a room not in the drawn set (`drawnHiddenRoomIds` reads visibility keys instead of the drawn set): `drawnHiddenRoomIds` test, Tests B, C, D, E and tracer Test 3 red (6 failed).

## Deviations from Plan

**1. [Rule 3 - Blocking] Worktree base and dependencies**
- **Found during:** start. The worktree branch was created from `main` (68289cc, phase 36), without the phase 39 sources, plan file or PARITY.md, and had no `node_modules`.
- **Fix:** fast-forwarded the worktree branch to `feature/3d-ships-and-encounters` (7d6dab8) with `git merge --ff-only` (no rewrite, no new branch), and symlinked the sibling checkout's `node_modules` (git-ignored; no package install). The plan's pinned base 586bf8b is an ancestor of the result.
- **Impact:** the orchestrator should merge `worktree-agent-af2dd85ab24df3a2c` into the feature branch (it fast-forwards from 7d6dab8). Plan 39-18 was read from `/home/gjohnson/src/janus-console-samus`.

**2. [Rule 2 - Test coverage] Added a controller-level guard test** (see mutation 1): not in the plan's list; needed so the controller's own retained-room filter is pinned independently of the builder's guard.

**3. Timeline correction in tests:** the plan quotes tick 1450 as "over"; the hide entry started at tick 1000 and its 400 ms fall ends at 1400, so mid-fall probes use 1350 and 1500 (cascade). No code impact.

## Verification

- `pnpm vitest run src/components/domain/ship3d src/components/gm/views src/components/domain/encounter/__tests__/EncounterView.dev3d.test.tsx`: 70 files, 1171 tests, all passed (ship3d alone: 58 files, 958 tests, up from 936; the drawBudget test is included and green).
- `pnpm run typecheck`: exit 0, no output.
- PARITY gates: no pending-user-decision row other than 21, row 19 done, 32 rows, rows 17, 18 and 20 still "User accepted 2026-12-09", rows 17, 18, 20 and 21 unchanged, glb line present once.
- `git rev-list --count 586bf8b..HEAD -- core docs/schemas` is 0; `revealState.ts` is unchanged versus 586bf8b. No Schema Sync needed.
- Acceptance greps: `createOverlayRetention` present in overlayModel.ts and EncounterOverlays.tsx; `retainedDoors` 2 in the builder and 6 in the controller; both old "only floor(s) and walls animate" comments are gone.

## Human verification item (open)

Real-browser check on the Morrigan (Task 3 `human-check`): `pnpm run build`, hard refresh with Ctrl+Shift+R, dev 3D on, `/terminal/` beside the GM console. Hide a room with a door and POI, hide two neighbouring rooms in a cascade including the door between them, hide a room whose door joins a room that stays revealed, repeat under reduced motion, then toggle VENTS. Expected: items leave in the same frame as the floor, shared doors leave with the later room, vents never flicker. A blink of floor and items together at the very start of a hide is the known reveal-hook lag of PARITY row 3 and should be reported.

## Known Stubs

None.

## Threat Flags

None. No new network endpoint, auth path or schema change; T-39-47 to T-39-49 are mitigated as planned (previous-model-only items, same-deck, player-only, drawn-set bounded, no extra draw call).

## Self-Check: PASSED

- Files found: hideOverlays.tracer.test.tsx, overlayModel.ts, buildEncounterContent.ts, sceneController.ts, EncounterOverlays.tsx, PARITY.md.
- Commits found in HEAD: 3119323 (RED tracer), e8f1088 (fix), 04e9813 (tests), f108387 (PARITY).
