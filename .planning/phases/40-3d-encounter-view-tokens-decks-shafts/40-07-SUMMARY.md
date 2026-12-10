---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 07
subsystem: ui
tags: [tokens, dom-card, selection-store, placement, vitest, tdd, encounter]
requires:
  - phase: 40
    provides: "40-02 TOKEN_STATUS_OPTIONS/TOKEN_COLORS/GLYPH_SPECS; 40-03 placementHint, EMPTY_DECK_LINE, ArmedToken; 40-06 the token scene layer"
provides:
  - "ship3d/tokens/tokenCard.ts: buildCardModel, pressRemove, REMOVE_CONFIRM_MS, CardModel"
  - "ship3d/ui/selectionStore.ts: Selection.kind 'token' behind the tokensAllowed option (fail closed)"
  - "ship3d/ui/TokenCard.tsx: TokenCard({model, anchor, viewport?, onToggleStatus?, onRemove?, onClose})"
  - "EncounterOverlayUi props tokenLookup, onTokenStatusToggle, onTokenRemove, placement, emptyLine; ViewControls prop onCancelPlace"
affects: [40-08, 40-09, 40-10, 40-12, 40-13]
plan_head_before: f7747a85ad67e7b390f61f7ca71b6643c8808f5f
plan_head_after: cdb0f2a01dfac3aec0ffc07f20a4ae057c9f17d4
actuals:
  tokens: 13200
  tasks: 3
  commits: 6
tech-stack:
  added: []
  patterns:
    - "Card model is pure and clock-free; the component owns the 3 s confirm timer, so the model never needs a ticking now"
    - "Controls need both the model field and the callback (defence in depth): a read-only model or a missing callback renders no button"
    - "Placement hint and empty-state line share one bottom-centre slot; the armed hint replaces the empty line"
key-files:
  created:
    - src/components/domain/ship3d/tokens/tokenCard.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenCard.test.ts
    - src/components/domain/ship3d/ui/TokenCard.tsx
    - src/components/domain/ship3d/ui/__tests__/TokenCard.test.tsx
  modified:
    - src/components/domain/ship3d/ui/selectionStore.ts
    - src/components/domain/ship3d/ui/__tests__/selectionStore.test.ts
    - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
    - src/components/domain/ship3d/ui/ViewControls.tsx
    - src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx
    - src/components/domain/ship3d/ui/__tests__/ViewControls.test.tsx
key-decisions:
  - "TokenCard takes an optional viewport prop (defaulting to the window) beside the plan's listed props, because placeFloating needs a viewport size; the overlay passes its measured container size"
  - "The overlay sets canEdit only when BOTH onTokenStatusToggle and onTokenRemove are supplied, so one callback alone gives a read-only card, never a half-editable one"
  - "The card holds the remove armed time in component state and overrides the label from the model; buildCardModel still accepts removeArmedAtMs so the rule stays testable as pure code"
requirements-completed: []
coverage:
  - id: D1
    description: "Token card model: name (type as fallback), uppercase type, one line per active status or NO STATUS, four ordered status rows and a remove row for an editable viewer, none for a read-only viewer; two-tap remove rule with a 3 s window"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenCard.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Token selection kind accepted only with tokensAllowed (fail closed), replaces an open POI selection, door and room gates unchanged"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/selectionStore.test.ts#token selection"
        status: pass
    human_judgment: false
  - id: D3
    description: "Floating DOM token card: placeFloating clamp and flip, 260 px, 40 percent max height with inner scroll, chamfered type-colour border, 16 px name and 14 px body, 44 px rows, name as React text only, closes on Escape and when the anchor leaves the viewport; GM status toggles and CONFIRM REMOVE; a player card has no control"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/TokenCard.test.tsx"
        status: pass
    human_judgment: false
  - id: D4
    description: "Overlay mounts the card from a lookup (read-only unless both callbacks), closes it when the token leaves the payload, shows the armed hint, a 44 px CANCEL PLACE after VENTS and the GM empty-state line, and is unchanged without the new props"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/EncounterOverlayUi.test.tsx"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/ui/__tests__/ViewControls.test.tsx"
        status: pass
      - kind: command
        ref: "pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D5
    description: "The card reads well on a real canvas next to a real token: anchoring, flip near edges, the status shape glyphs in Cascadia Code, and the touch feel of the two-tap remove"
    requirement: TOKN-09
    human_judgment: true
    rationale: "jsdom has no layout or fonts; sizes are asserted from inline styles, the visual read and glyph coverage are judged in the plan 13 human check once plan 10 wires the card"
duration: 4 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 07: Token Card and Placement UI Summary

**A DOM token card with GM status toggles and a two-tap REMOVE TOKEN, a fail-closed token selection kind, and the armed-placement hint, CANCEL PLACE and empty-state line in the overlay UI, all inert until plan 10 feeds them.**

## Performance

- **Duration:** 4 min (2026-12-10T03:34Z to 03:38Z)
- **Tasks:** 3 (each `tdd="true"`: RED test commit then GREEN feature commit)
- **Files:** 10 (4 created, 6 modified)

## Accomplishments

- **Card model (Task 1):** `buildCardModel` returns name (the type when the name is empty), uppercase type, status lines from `TOKEN_STATUS_OPTIONS` order or `NO STATUS` (a non-array status and `hidden` add no line), the border from `TOKEN_COLORS`, and for an editable viewer four rows (WOUNDED, DEAD, PANICKED, STUNNED) coloured from `GLYPH_SPECS` plus a remove row. A viewer who cannot edit gets `rows: null` and `remove: null`. `pressRemove(armedAt, now)` arms on the first press, removes on a second inside `REMOVE_CONFIRM_MS` (3000) and arms again once the window has passed.
- **Token selection kind (Task 1):** `Selection.kind` gains `'token'` and the store takes `tokensAllowed` (default false). A token selection without it is ignored and notifies nobody; with it, a token replaces an open POI selection and clears the anchor. Door and room gates are unchanged.
- **Floating card (Task 2):** `TokenCard` copies the PoiCard technique (placeFloating clamp and flip with the 16 px margin, `useMeasuredSize`, bespoke chamfer chrome), 260 px wide, 40 percent max height with `overflow-y: auto`. The name is a React text child (a markup-looking name renders as literal text). Active status rows fill with their colour and `#0a0a0a` text with a shape character beside the label (dot, cross, ring, bolt) so colour is never the only cue. REMOVE TOKEN becomes a filled `#8b5555` CONFIRM REMOVE on the first press, removes on the second, and reverts after 3 s (timer cleared on unmount). No drei, no raw HTML sink.
- **Overlay (Task 3):** `EncounterOverlayUi` renders `TokenCard` for a token selection from a `tokenLookup`, read-only unless both token callbacks are supplied, closes it when the lookup stops returning the token, and closes it after a confirmed remove. While placement is armed it shows `TAP A ROOM TO PLACE {NAME}` (12 px, 16 px from the bottom) and `ViewControls` shows a 44 px CANCEL PLACE after VENTS with the 24 px gap; Escape also cancels. The empty-state line uses the same slot and is hidden while armed.

## Task Commits

1. **Task 1 RED:** `b053b09` test(40-07): add failing token card model and store tests
2. **Task 1 GREEN:** `9a515d9` feat(40-07): add the token card model and token selection kind
3. **Task 2 RED:** `4fb4508` test(40-07): add failing token card component tests
4. **Task 2 GREEN:** `96bb26e` feat(40-07): add the floating token card
5. **Task 3 RED:** `87c923a` test(40-07): add failing token overlay UI tests
6. **Task 3 GREEN:** `cdb0f2a` feat(40-07): mount the token card, placement hint and empty state

## Verification

- `pnpm vitest run src/components/domain/ship3d/ui src/components/domain/ship3d/tokens`: 22 files, 291 tests pass. New tests: tokenCard 9, selectionStore +3, TokenCard 14, EncounterOverlayUi +10, ViewControls +3 (all above the plan minimums).
- `pnpm run typecheck`: exit 0.
- Acceptance greps: `tokensAllowed` in selectionStore 4, `TOKEN_STATUS_OPTIONS` in tokenCard 4, `dangerouslySetInnerHTML` in TokenCard 0, `placeFloating` in TokenCard 3, `@react-three/drei` in TokenCard 0, `CANCEL PLACE` in ViewControls 1, `TokenCard` in EncounterOverlayUi 2.
- RED evidence: each RED run failed on the intended cause (missing module for `tokenCard` and `TokenCard`; assertion failures for the store gate, `CANCEL PLACE`, hint, empty line and token card cases) while all existing tests passed. The format-based `tdd-red-evidence` classifier is for `type: tdd` plans; this plan is `type: execute`, so it was not run.

## Deviations from Plan

### Auto-fixed / design adjustments

**1. [Plan interface extension] `TokenCard` takes an optional `viewport`**
- **Issue:** The plan lists `TokenCard({model, anchor, onToggleStatus?, onRemove?, onClose})`, but `placeFloating` needs the viewport size (the PoiCard takes it as a prop).
- **Fix:** Added optional `viewport?: Size`, defaulting to the window size; the overlay passes its measured container.
- **Commit:** `96bb26e`

**2. [Rule 1 - Bug] Test font-size sweep read NaN on the shape span**
- **Found during:** Task 2
- **Issue:** jsdom does not compute an inherited font size for a span with none set, so the no-text-under-12px sweep read NaN.
- **Fix:** The decorative shape span carries an explicit 14 px size (also pins the floor in real browsers).
- **Commit:** `96bb26e`

**3. [Rule 2 - Defence in depth] Controls need the model field and the callback**
- `TokenCard` renders the status rows only when `model.rows` and `onToggleStatus` are both present, and the remove row only when `model.remove` and `onRemove` are both present; the overlay sets `canEdit` only with both token callbacks. A player surface therefore cannot reach a control through either input (T-40-23).

**Total deviations:** 3 (1 interface extension, 1 bug, 1 hardening). **Impact:** none on scope; plan 10 passes the overlay's new props as described.

## Known Limits

- Nothing mounts these props yet: plan 10 builds the `tokenLookup`, `placement` and `emptyLine` values and creates the store with `tokensAllowed: true`; until then the card, hint and CANCEL PLACE never show.
- The status shape characters (cross, dashed ring, bolt) depend on Cascadia Code or fallback font coverage; the human check in plan 13 should confirm none renders as a box.
- The overlay builds the card model with `removeArmedAtMs: null` and relies on the card's own timer, so `buildCardModel`'s `removeArmedAtMs` input is exercised by tests but not by the overlay.
- No stubs: no hardcoded empty value reaches the UI and no placeholder text was added. The WINDOWS ledger gets no entry.

## Threat Flags

None. The new surfaces are the plan's own T-40-22 (name as text only, tested with markup characters), T-40-23 (no control without both the model field and the callback) and T-40-24 (two-tap remove), all mitigated and tested.

## Next Phase Readiness

- Plan 10 can feed the overlay: `tokenLookup` from the token state, the two token callbacks on the GM surface only, `placement` from the armed template, `emptyLine` from `showEmptyDeckLine`, and `createSelectionStore({ ..., tokensAllowed })`.
- Requirements TOKN-08 and TOKN-09 stay open: sibling plans (08, 09, 10) still deliver picks, drag and the hub wiring.

## Self-Check: PASSED

All 4 created files exist and commits `b053b09`, `9a515d9`, `4fb4508`, `96bb26e`, `87c923a`, `cdb0f2a` are ancestors of HEAD.
