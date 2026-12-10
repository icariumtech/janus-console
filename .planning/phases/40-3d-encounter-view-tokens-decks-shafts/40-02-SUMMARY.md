---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 02
subsystem: ui
tags: [tokens, fog, glyphs, vitest, tdd, encounter]
requires:
  - phase: 40-01
    provides: server token guard (independent; no code dependency)
provides:
  - "encounter/tokenConstants.ts: TOKEN_COLORS, TOKEN_STATUS_OPTIONS shared by 2D and 3D"
  - "ship3d/tokens/tokenVisibility.ts: tokenVisibleTo, visibleTokens, tokenContentKey, Viewer, TokenEntry"
  - "ship3d/tokens/tokenGlyphs.ts: GLYPH_SPECS, glyphsFor, tokenInitial, shouldShowInitial, INITIAL_MIN_DISC_PX, STUNNED_COLOUR"
affects: [40-06, 40-07, 40-08]
plan_head_before: bd7b9cd0c7e11e5fe1f0d764397fe4f079d7ff67
plan_head_after: f37cf444d3ef51b39a339c8a9acdb5d0510e1151
actuals:
  tokens: 9000
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "Headless pure modules (no React, no three, no clock) for token rules, consumed later by scene layers"
    - "Content key as sorted JSON-tuple rows so an identical SSE push never rebuilds the canvas"
key-files:
  created:
    - src/components/domain/encounter/tokenConstants.ts
    - src/components/domain/encounter/__tests__/tokenConstants.test.ts
    - src/components/domain/ship3d/tokens/tokenVisibility.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenVisibility.test.ts
    - src/components/domain/ship3d/tokens/tokenGlyphs.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenGlyphs.test.ts
  modified:
    - src/components/domain/encounter/Token.tsx
    - src/components/domain/encounter/TokenPopup.tsx
key-decisions:
  - "A room is hidden only when roomVisibility[room_id] === false; empty room_id or missing key is visible (matches 2D filteredTokens and server is_room_hidden)"
  - "Non-array status is read as no status everywhere (T-40-07)"
  - "PANICKED teal #7ab8b8 is a local named constant, not COLORS.tealBright (which is #5a7a7a)"
requirements-completed: [TOKN-08, TOKN-09]
coverage:
  - id: D1
    description: "2D Token.tsx and TokenPopup.tsx import one shared colour table and status list, rendering unchanged"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/encounter/__tests__/tokenConstants.test.ts"
        status: pass
      - kind: command
        ref: "pnpm vitest run src/components/domain/encounter (999 tests) && pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D2
    description: "Token fog and dim rule (player fog, hidden status, GM dim 0.22) and the stable memo key"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenVisibility.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Four status glyphs with distinct shapes and slots, teal panicked, 24 px initial-letter rule"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenGlyphs.test.ts"
        status: pass
    human_judgment: false
duration: 3min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 02: Token foundations Summary

**Three pure token modules for the 3D layers: shared colour and status constants now read by the 2D token code, the player-fog and GM-dim rule with an order-independent memo key, and a four-shape status glyph table with the 24 px initial-letter rule.**

## Performance

- **Duration:** 3 min (2026-12-10T03:07Z to 03:10Z)
- **Tasks:** 3
- **Files:** 8 (6 created, 2 modified)

## Accomplishments

- `tokenConstants.ts`: `TOKEN_COLORS` and `TOKEN_STATUS_OPTIONS`; `Token.tsx` (private `GLOW_COLORS` removed) and `TokenPopup.tsx` (private `STATUS_OPTIONS` removed) import them, 2D markup untouched.
- `tokenVisibility.ts`: `tokenVisibleTo`, `visibleTokens` (sorted by id), `tokenContentKey` (JSON tuple per token, statuses sorted, excludes the visibility map).
- `tokenGlyphs.ts`: frozen `GLYPH_SPECS` (dot / cross / ring / bolt in top-right / centre / rim / top-left), `glyphsFor`, `tokenInitial`, `shouldShowInitial`.

## TDD Gate Compliance

RED evidence, all three tasks: `pnpm vitest run <test file>` reported `Error: Failed to resolve import "../<module>" ... Does the file exist?`, "Tests no tests", Test Files 1 failed. Per the plan an import error counts as the planned RED (module absent). Semantic assessment: the test files were discovered and failed only because the module under test did not exist, no fixture fault.

- Task 1: RED e655933 (`tokenConstants`), GREEN 8ac3b5c
- Task 2: RED b142824 (21 tests), GREEN 4fa3cff
- Task 3: RED 1cd7c04 (14 tests), GREEN f37cf44
- No REFACTOR commits (none needed).

## Task Commits

1. e655933 `test(40-02): add failing token constants test`
2. 8ac3b5c `feat(40-02): share token colours and status list between 2D and 3D`
3. b142824 `test(40-02): add failing token visibility tests`
4. 4fa3cff `feat(40-02): add token fog and memo key rules`
5. 1cd7c04 `test(40-02): add failing token glyph tests`
6. f37cf44 `feat(40-02): add token status glyph table`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Spec mismatch] COLORS.tealBright is not #7ab8b8**
- **Found during:** Task 3
- **Issue:** The plan said to take the teal from `COLORS.tealBright` as `#7ab8b8`, but `mapColors.ts` holds `tealBright: '#5a7a7a'`. The plan's own test and UI-SPEC require `#7ab8b8` for PANICKED.
- **Fix:** `COLORS.hazard` (#8b5555, matches) is imported for wounded and dead; PANICKED uses a local named constant `PANICKED_TEAL = '#7ab8b8'` with a comment. The stunned colour is the exported `STUNNED_COLOUR`.
- **Files modified:** src/components/domain/ship3d/tokens/tokenGlyphs.ts
- **Commit:** f37cf44

**Total deviations:** 1 auto-fixed (Rule 1). **Impact:** none on behaviour; the specified colour is used.

## Verification

- `pnpm vitest run src/components/domain/ship3d/tokens src/components/domain/encounter`: 36 files, 1034 tests pass.
- `pnpm run typecheck`: exit 0.
- Acceptance greps: `GLOW_COLORS` count 0 in Token.tsx; `tokenConstants` count 1 in each of Token.tsx and TokenPopup.tsx; no react/three import and no `performance.now`/`Date.now` in tokenVisibility.ts; `HIDDEN_ROOM_DIM` present (3); no `8b7355` in tokenGlyphs.ts; `GLYPH_SPECS` present.

## Notes for downstream plans

- `PANICKED` ring has `sizePx: 0`: its size is the disc rim, set by the scene layer; only `lineWidthPx` and `dashPx` apply.
- `tokenContentKey` omits the room visibility map; the hub must compare that separately.

## Known Stubs

None.

## Threat Flags

None.

## Issues Encountered

None.

## Self-Check: PASSED
