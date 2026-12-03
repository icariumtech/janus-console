# Phase 38 — UI Review

**Audited:** 2026-12-03
**Baseline:** 38-UI-SPEC.md (status: approved)
**Screenshots:** not captured (no dev server answered on localhost:3000, 5173 or 8080). Code-only audit; visual pillars are scored from source, not rendering.
**Interaction captures:** off (workflow.ui_interaction_capture is false)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Fault, rotation and hologram copy matches the contract strings verbatim; GM hint is wired only through the shared error boundary |
| 2. Visuals | 2/4 | Cannot be verified without rendering; the 3D surface has no visible empty/status treatment beyond a null return |
| 3. Color | 3/4 | ship3d has zero hardcoded hex values (tokens come from mapColors), but the teal/amber discrepancy with STYLE_GUIDE is still open |
| 4. Typography | 3/4 | Sizes/weights limited to the declared set by reuse; fault heading still lacks the explicit `lineHeight: 1.2` the spec asks for |
| 5. Spacing | 3/4 | No new spacing values introduced per spec; not exhaustively grep-verified in this pass |
| 6. Experience Design | 3/4 | Fail-closed fault paths, null-centre handling and an error boundary with GM hint exist; no accessible name on the canvas, no loading affordance |

**Overall: 17/24**

Scores are code-derived. Pillars 2, 4 and 5 carry the most uncertainty because nothing was rendered.

---

## Top 3 Priority Fixes

1. **Duplicated dev caption constant** — the `3D PREVIEW (DEV)` string is defined in two places (`src/components/gm/views/EncounterView.tsx:68` and `src/components/domain/encounter/EncounterView.tsx:98`), so the accent-reserved caption can drift — export one constant from a shared module and import it in both. Likewise `deckplanFault.ts` and `scene/deckRotation.ts` each keep their own "Another deck ..." copy; move both into the shared fault helper.
2. **Palette discrepancy left open** — the 3D surfaces use `COLORS` (`#4a6b6b` teal, `#8b7355` amber) while `STYLE_GUIDE.md` and `src/styles/variables.css` define `#4a8b8b` and `#c9a050`. The spec defers this, but there is no tracking note in code. Add a comment at `mapColors.ts` referencing the discrepancy, or open a follow-up phase item, so the 60/30/10 split is not silently mismatched with the rest of the console.
3. **Fault heading line height not set** — `DeckplanFaultScreen` heading (16px/600) inherits default line height. UI-SPEC says to set `lineHeight: 1.2` when the component is next touched. Set it now, since this phase reuses that component for the rotation refusal.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

- Verified present verbatim: `Mixed deck rotation: every deck must share one rotation.`, `Invalid deck rotation: use 0, 90, 180 or 270.`, both closing lines, and the "Another deck ... rotation error" line (`src/components/domain/ship3d/scene/deckRotation.ts:19-24`).
- `DECKPLAN DATA CORRUPT` in `DeckplanFaultScreen.tsx:52`; `HOLOGRAM SIGNAL LOST` and the GM hint `Reload this display. If it happens again, the browser console has the error.` in `HologramCanvas.tsx:16,60`, passed as `gmHint` at `ShipHologramView` usage (line 40).
- `ROTATION WARNING` heading in `src/components/gm/views/deckplan/RotationWarningStrip.tsx:45`.
- The GM `3D HOLO` / `2D MAP` toggle is absent from source, as the contract requires.
- Deduction: copy for the rotation "Another deck" line is split across two modules (`deckRotation.ts` and `deckplanFault.ts`) that each hold their own door/rotation text, which contradicts the contract's "one shared helper" intent (D-17) for the rotation path.

### Pillar 2: Visuals (2/4)

- No screenshots were taken, so hierarchy, focal point, and the dimmed-deck treatment could not be checked visually.
- `Ship3DView.tsx:114` returns `null` for an empty model. That satisfies "no empty canvas" but leaves the GM with no visible indication that a 3D map was requested and produced nothing; the contract's 2D caption is the only fallback.
- The `HOLOGRAM SIGNAL LOST` line is the sole error visual on the 3D surface and is centred per the contract; not verified in a render.

### Pillar 3: Color (3/4)

- `grep` for `#[0-9a-fA-F]{6}` in `src/components/domain/ship3d` returns nothing: all 3D colors are token-sourced. Good.
- Accent reservation (amber) is limited to the dev caption and amber-accent rooms per the contract; no misuse found in the ship3d sources reviewed.
- Deduction: the palette discrepancy with STYLE_GUIDE is acknowledged but not resolved or tracked in code (see Top Fix 2).

### Pillar 4: Typography (3/4)

- Contract declares 12, 13 and 16px with weights 400 and 600. Reused components keep those values.
- Deduction: fault heading `lineHeight` not set (contract explicitly requires it on next touch; this phase touches the reuse path).
- Not verified: the full set of font-size declarations inside the new ship3d code (no font styles were observed in the grep of the view and generated-ship components).

### Pillar 5: Spacing (3/4)

- The spec declares no new spacing values for Phase 38, and no arbitrary spacing was observed in the ship3d view/generated-ship components.
- Not exhaustively verified: a full class/inline-style grep across `DeckplanFaultScreen.tsx` and `HologramCanvas.tsx` was not run in this pass, so this score rests on the spec's claims plus a partial check.

### Pillar 6: Experience Design (3/4)

- Strengths: fail-closed fault paths (`buildSceneModel` returns zero nodes with a fault marker on `rotation_structure_fault` or `door_structure_fault`), null-centre handling, `HologramErrorBoundary` keyed on model key with GM-only hint, and synchronous geometry build (no loading state needed, documented in `GeneratedShip.tsx:11`).
- Gap: the canvas has no accessible name or role for the 3D surface, so a screen reader gets no description of the ship view. The GM hint is only shown to GMs as intended, but there is no keyboard path documented for the dev switch.
- Gap: no interaction capture was taken, so hover/selection behaviour for the deck-emphasis prop is code-derived only.

---

## Files Audited

- `.planning/phases/38-scene-contract-and-3d-generation/38-UI-SPEC.md` (partial read: design system, component inventory, spacing, typography, color, copywriting sections)
- `src/components/domain/ship3d/Ship3DView.tsx`
- `src/components/domain/ship3d/GeneratedShip.tsx`
- `src/components/domain/ship3d/surfaceChoice.ts`
- `src/components/domain/ship3d/scene/deckRotation.ts`
- `src/components/domain/ship3d/scene/` (directory listing and grep)
- `src/components/domain/hologram/HologramCanvas.tsx`
- `src/components/domain/encounter/DeckplanFaultScreen.tsx`
- `src/components/domain/encounter/deckplanFault.ts`
- `src/components/gm/views/EncounterView.tsx`
- `src/components/gm/views/deckplan/RotationWarningStrip.tsx`
- `src/components/domain/encounter/EncounterView.tsx`
- `src/entries/SharedConsole.tsx`, `src/types/gmConsole.ts` (dev switch wiring)
- `.planning/ui-reviews/.gitignore` (capture-safety gate run; no captures written)
