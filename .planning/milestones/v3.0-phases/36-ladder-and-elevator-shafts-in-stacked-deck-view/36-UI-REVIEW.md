# Phase 36 — UI Review

**Audited:** 2026-11-23
**Baseline:** 36-UI-SPEC.md (approved 2026-11-21; Open Decisions 1-8 confirmed by user)
**Screenshots:** not captured (no dev server on localhost:3000, 5173 or 8080; code-only audit)
**Interaction captures:** off (`interaction_capture: false`)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 4/4 | All seven warning row templates and the `SHAFT WARNINGS (N)` header match UI-SPEC word for word; no generic labels in changed files |
| 2. Visuals | 3/4 | Shaft geometry and inert layer match G1-G14 in code, but no rendered evidence exists for column legibility over active-deck tokens and icons (G9, Open Decision 4) |
| 3. Color | 3/4 | Warning header `#4a7070` on `#0d1616` computes to about 3.4:1 for 11px text, below AA 4.5:1; accepted by the spec checker but still a real miss |
| 4. Typography | 4/4 | Phase adds 11px and 12px sizes and 400/600 weights only, exactly as declared; the one 13px size in `DeckplanPreviewPane.tsx:221` predates this phase |
| 5. Spacing | 3/4 | Marker uses `marginTop: 5`, an off-scale value; UI-SPEC states all spacing is a multiple of 4 and declares no exception for it |
| 6. Experience Design | 3/4 | Shafts are inert, cut on reduced motion, replan on rapid switches and withhold hidden stops server-side; phone frame-rate, pan/zoom retention and the rest of the UAT list are deferred and unverified |

**Overall: 20/24**

No pillar scored 1 and no BLOCKER was identified from code evidence. The score is conditioned on code-only evidence: nothing in this phase has been rendered or driven in a browser (see Verification Gap below).

---

## Top 3 Priority Fixes

1. **Editor warning header fails AA contrast** — 11px `#4a7070` text on `#0d1616` is about 3.4:1 (needs 4.5:1), so the `SHAFT WARNINGS (N)` label is hard to read on the GM's pane — fix: change `ShaftWarningStrip.tsx:43` to `#5a9b9b` (about 5.8:1, the existing `--color-teal-bright` token), then ask the user to lift the accepted flag in UI-SPEC Checker Sign-Off and Discretion 18.
2. **Off-scale marker offset breaks the declared spacing scale** — `marginTop: 5` at `ShaftWarningStrip.tsx:63` is not a multiple of 4, and UI-SPEC says "All spacing values are multiples of 4" — fix: use `marginTop: 4` (1px optical offset) or centre the marker with a flex wrapper of 18px line height, then record the change in UI-SPEC.
3. **Warning header scrolls away when the strip overflows** — the 24px `SHAFT WARNINGS (N)` header sits inside the `maxHeight: 96` scroll container (`ShaftWarningStrip.tsx:22-47`), so with several rows the count and label leave the view; the spec's "header row 24px high" implies a fixed header — fix: add `position: 'sticky', top: 0, background: '#0d1616'` to the header div and keep the list scrolling beneath it.

Verification gap (not a code fix, but required before ship): the deferred human checks in the plan summaries (36-01 Task 2, 36-05 Task 3, 36-08 Task 2, 36-10 and 36-09 checkpoints) have not been run. Run them on the Morrigan deckplan (`main_ladder`, `main_elevator`) after rebuild and hard refresh: column over the active deck's POI and token (G9 / Open Decision 4), colour-only ladder vs elevator on ghost decks at 375px (Open Decision 7), phone frame rate during a 0.7s slide (backstop), and pan/zoom retention when the warning strip appears and disappears.

---

## Detailed Findings

### Pillar 1: Copywriting (4/4)

- Warning row templates in `src/components/gm/views/deckplan/shaftWarnings.ts:28-42` match the UI-SPEC "Row copy by code" table exactly for all seven codes.
- Header `SHAFT WARNINGS (${rows.length})` at `ShaftWarningStrip.tsx:46` matches the Label copy.
- Clean state renders nothing (`ShaftWarningStrip.tsx:19`), which matches the "no all-clear message" rule.
- Authored ids and icon names reach the DOM only as React text children (`ShaftWarningStrip.tsx:74`), satisfying T-36-11.
- Generic-label grep (`Submit`, `Click Here`, `OK`, `Cancel`, `No data`, `went wrong`, `try again`) over all non-test files changed in this phase returned no hits.
- Minor: `shaftWarnings.ts:42` has a fallback row string that no code path should reach. It is harmless.

### Pillar 2: Visuals (3/4)

What matches the contract:
- `ShaftLayer.tsx:131` root is `<g data-shaft-layer pointerEvents="none" aria-hidden="true">` with no handlers, no focusable children and no `id` attributes. This matches D-08 and the UI-SPEC Interaction Contract.
- Active-stop caps are outline-only: `shaftGeometry.ts:483-500` sets `solidOpacity = (1 - activeness) * ...`, so the solid fill is 0 at the active deck, and the `ShaftLayer.tsx:145-159` outline has `fill="none"`. This keeps the POI icon readable (G3/G4).
- The column starts at the active cell's far vertex (`shaftGeometry.ts:458-459`), not its centre, so the icon is not washed (G3).
- Top-down mount is gated: `EncounterMapRenderer.tsx:1269` mounts `ShaftLayer` only when `displayed.projection === 'iso'`, so top-down shows no shafts (G14).

Findings:
- **WARNING:** Open Decision 4 accepts that a translucent column (0.30 fill, `shaftGeometry.ts:40`) lightens other POI icons and tokens on the active deck that sit on the shaft cell. The spec protects only the active stop's own icon. No rendered evidence exists. Check in UAT.
- **WARNING:** Ghost ladder and elevator are distinguished only by colour (`ShaftLayer.tsx:44-47`, `amberBright` vs `tealBright`). Open Decision 7 accepts this and the shape is identical by D-10. Flagged for transparency, not as a defect against the contract.

### Pillar 3: Color (3/4)

What matches the contract:
- Ladder and elevator use `COLORS.amberBright` and `COLORS.tealBright` from `renderer/mapColors.ts` (`ShaftLayer.tsx:45-46`), not the accent `#c9a050`.
- The `#c9a050` accent is not used in any shaft or strip file (grep returned none).
- Warning text `#7ab8b8` is about 8.2:1 on `#0d1616`, which passes.
- Warning marker `#8b5555` is about 3.1:1 on `#0d1616`, which passes the 3:1 non-text bar, and it is never used for text.
- Strip background and border `#0d1616` / `#1e3333` match `DeckSelector.tsx:38-39` exactly.

Findings:
- **WARNING (contrast):** Header `#4a7070` (`ShaftWarningStrip.tsx:43`) on `#0d1616` computes to about 3.4:1 for 11px text, under the 4.5:1 AA threshold. The UI-SPEC checker accepted this as "inherited from the existing pane header style". Inheriting the style does not make it compliant. Fix: `#5a9b9b` (about 5.8:1).
- **WARNING (token hygiene):** The strip uses raw hex literals (`ShaftWarningStrip.tsx:25-70`) rather than the `--color-*` variables in STYLE_GUIDE. `DeckSelector` does the same, so this matches local practice. Low priority; move both to tokens together if a token pass happens.

### Pillar 4: Typography (4/4)

- The strip uses 11px/600 uppercase for the header and 12px/400 with line-height 1.5 for rows (`ShaftWarningStrip.tsx:39-70`). This matches the declared Label and Body roles exactly.
- Counted in the changed frontend files: `fontSize` 11 (3 uses), 12 (2 uses), and 13 (one use, in `DeckplanPreviewPane.tsx:221`, which predates this phase and is not part of this phase's diff). Weights 400 and 600 only. The phase introduces no new size or weight.
- The shaft layer carries no text, which is correct under D-03.

### Pillar 5: Spacing (3/4)

What matches the contract:
- Header `height: 24`, `paddingLeft: 16`, row `padding: '4px 16px'`, `gap: 8`, marker `8x8`, `maxHeight: 96` (`ShaftWarningStrip.tsx:24-60`) all match the declared scale and geometry.

Findings:
- **WARNING:** `ShaftWarningStrip.tsx:63` sets `marginTop: 5` on the 8x8 marker. 5px is not on the scale. UI-SPEC lists no exception for it and states "All spacing values are multiples of 4." The optical centring is correct (marker centre 9px against an 18px line box), so the fix is to keep the alignment with a multiple of 4, not to drop the centring.
- No arbitrary Tailwind values (`[Npx]`, `[Nrem]`) were introduced in the changed files.

### Pillar 6: Experience Design (3/4)

What matches the contract:
- Shafts are inert (`pointerEvents="none"` on every node, `ShaftLayer.tsx:131-158`), so taps and drags pass to pan, the active popup and token drag. This matches the Interaction Contract.
- Reduced motion routes through the single settle path (`useDeckStackMotion.ts:20-21`, `:150-157`): timeline killed, rest values written at once.
- Rapid switches replan from displayed values (`useDeckStackMotion.ts:219-228`) and settle on the final frame.
- Player no-leak is enforced server-side: `core/encounter_shafts.py:67` `GHOST_POI_KEYS = ('shaft', 'icon', 'position')` is the allowlist, `core/views/...` and `payload_builder.py:213` withhold hidden-room shaft stops from `current_deck`.
- Loading state: none needed. Shaft data arrives in the same payload as the stack.
- Editor strip: no all-clear copy, no live region, no buttons, no click-to-jump, all as specified.

Findings:
- **WARNING:** The warning strip gives the GM no way to act on a row. Click-to-jump is deferred by design (UI-SPEC Discretion 12), and no `shaft` input field exists in the editor (Open Decision 5). A GM must type `shaft: <id>` in Monaco by hand. This is accepted but is the main usability gap.
- **WARNING:** Header scrolls away with rows when the strip exceeds 96px (see Top 3, fix 3).
- **WARNING (unverified):** The Phase 35 deck-switch performance backstop (phone frame rate during the 0.7s slide with shafts) is not measured. The fallback is to cut the slide, but that is not done.
- **Note (outside visual scope):** The unauthenticated `api_encounter_map_data` and `api_encounter_all_decks` endpoints return hidden-room shaft stops, including `room`, by a user-approved amendment under D-13 (2026-11-23, threats T-36-07 and T-36-21). That is an accepted exposure. It is recorded here for visibility and is not scored.

---

## Verification Gap

Nothing in this phase has been rendered. Pillars 2, 3 and 6 are scored on code and contract alignment only. The following are unverified and should block a ship decision until run:

- Rebuild (`pnpm run build`) and hard refresh, then open the GM tactical map in iso with the Morrigan deckplan (`main_ladder`, `main_elevator`) and check column placement against the active POI and token (G9).
- Deck switch in iso at 375px and 1440px: columns track the planes over 0.7s; emphasis cross-fades; no stutter.
- Toggle top-down and back: shafts unmount and remount cleanly.
- Editor: add a misaligned `shaft:` in Monaco and confirm the strip appears; confirm pan and zoom do not reset when the strip appears or disappears.

---

## Files Audited

- `.planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-UI-SPEC.md`
- `.planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-CONTEXT.md`
- `.planning/phases/36-ladder-and-elevator-shafts-in-stacked-deck-view/36-01-SUMMARY.md` through `36-10-SUMMARY.md` (plans read by summary only; full PLAN files not re-read)
- `STYLE_GUIDE.md`
- `src/components/domain/encounter/renderer/ShaftLayer.tsx`
- `src/components/domain/encounter/geometry/shaftGeometry.ts`
- `src/components/domain/encounter/geometry/shaftRules.ts`
- `src/components/domain/encounter/useDeckStackMotion.ts`
- `src/components/domain/encounter/EncounterMapRenderer.tsx` (mount gate, lines 486-584 and 1269-1270)
- `src/components/gm/views/deckplan/ShaftWarningStrip.tsx`
- `src/components/gm/views/deckplan/shaftWarnings.ts`
- `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (strip mount, lines 195-206)
- `src/components/gm/views/deckplan/DeckSelector.tsx` (colour comparison)
- `core/encounter_shafts.py` (allowlist, lines 67-135)
- `core/payload_builder.py` (lines 152-238, shaft wire and withholding)
- Grep sweeps over the 23 frontend files changed in this phase (copy, font size, arbitrary values, accent use, hex literals)
