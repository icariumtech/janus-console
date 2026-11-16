---
phase: "35"
audited: "2026-11-15"
baseline: "35-UI-SPEC.md (approved, with G-35-1 amendment), 35-CONTEXT.md, STYLE_GUIDE.md"
screenshots: none (no dev server answered on 3000/5173/8080; code-only audit)
interaction_capture: false
overall_score: 20
---

# Phase 35 — UI Review

Visual pillars are scored from code, computed contrast and the UAT record, not rendered pixels.

## Pillar Scores

| Pillar | Score | Key Finding |
|---|---|---|
| 1. Copywriting | 4/4 | No new copy. Ghosts carry no text, labels or ids (GhostDeckLayer root `pointerEvents="none"`, `aria-hidden`). |
| 2. Visuals | 3/4 | ±1 ghost reads as a faint silhouette rather than D-02 "clearly visible"; at fit-to-view the stack may sit outside the container now that the step is ~one slab height. Unverified without screenshots. |
| 3. Color | 3/4 | Token-compliant (no hex literals, no new accent), but ghost legibility is near zero. |
| 4. Typography | 4/4 | No new text elements, sizes or weights (still 10/11/16/24, weights 400/700). |
| 5. Spacing | 4/4 | No new CSS spacing; svg viewBox/box growth is documented SVG geometry, capped at 12x; real two-deck ships stay at 4x. |
| 6. Experience Design | 2/4 | Motion/visibility unproven at default framing; 9 of 10 UAT items pending; malformed `adjacent_decks` path does not log though the spec says it does. |

**Overall: 20/24.** No pillar scored 1; no task-breaking defect in code. Findings are WARNING-level; UAT items 1–7 must close before ship.

## Top 3 Priority Fixes

1. **Ghost layers near-invisible at the specified tokens.** Effective contrast vs `#0a0a0a`: ghost walls/hull `#142020` at 0.5 → 1.07:1 (at 0.25 → 1.03:1); ghost floors `#0a1010` at 0.5 → 1.015:1; active-deck walls 1.19:1. Contradicts D-02. Product decision: raise ±1 opacity, or add a ghost stroke token (e.g. `COLORS.borderSubtle` `#2a3a3a`) and amend UI-SPEC "no new colors" / Discretion 1–2. Verify on a real capture first (UAT 2).
2. **Stack visibility, clipping and phone performance unverified.** Step = `verticalClearance + one cell` (`geometry/deckStack.ts` ~L249-289). Container is `overflow: hidden` (`EncounterMapRenderer.tsx` ~L1049), so ±1/±2 decks and the slide may be largely off-frame at fit-to-view. Three-deck locations grow the svg box ~4.5x–12x. Capture desktop/tablet/phone on Demeter, campaign ship, morrigan 3-deck fixture; run UAT 3 and 4. Do not change framing (D-05) without a user decision.
3. **Error path does not log.** Spec: missing/malformed `adjacent_decks` → active deck alone, "logged to console only". `deckStackFromPayload` (`geometry/deckStack.ts` L377-379) returns `undefined` silently. Add `console.warn`/`error` for present-but-malformed input (no toast, no copy). Also resolve UAT 9 and UAT 10.

## Detailed Findings

**Copywriting (4/4).** No new string literals in motion/ghost/transition files. Only console output is the developer-facing `console.error` for malformed ghost rooms (`GhostDeckLayer.tsx` L83). Existing CTA labels unchanged.

**Visuals (3/4).** Paint order: ghosts by descending `|slot|`, active deck last (`EncounterMapRenderer.tsx` ~L492-500). Ghost roots inert (`GhostDeckLayer.tsx` ~L199-201). Icon-only buttons carry `aria-label`s (~L1231, 1246, 1262). WARNING: stack may be out of frame at fit-to-view (fix 2); ±1 layer barely registers (fix 1).

**Color (3/4).** Ghost treatment uses only `COLORS.bgRoom`, `COLORS.hullFill`, `WALL_THICKNESS` (`renderer/mapColors.ts`) with wrapper group opacity. WARNING: GM hidden rooms on a ±1 ghost compound to ~0.125 effective (UI-SPEC Discretion 14) → ~1.005:1; confirm with UAT 7.

**Typography (4/4).** No `fontSize`/`fontWeight`/`fontFamily` literals added. Pre-existing (not Phase 35): STYLE_GUIDE names Share Tech Mono; code and UI-SPEC use Cascadia Code.

**Spacing (4/4).** svg margin in SVG user units, documented exception, capped by `STACK_MARGIN_MULTIPLIER_MAX`. Demeter 1.57x, campaign ship 1.94x (within 4x base).

**Experience Design (2/4).** Verified: reduced motion read at call time (`useOrientationTransition.ts` L36-42; `useDeckStackMotion.ts` L116, L163); iso slide is one GSAP timeline, 700ms `power2.inOut`; rapid switches kill and replan (`useDeckStackMotion.ts` L168-174); top-down 200ms out/swap/200ms in via single `fadeRef`; deck switches cancel drags via `buildViewKey`. WARNING: UAT 3–7 unverified; error path silent (fix 3); 35-UAT.md still `status: testing` with test 2 open — needs re-run to close G-35-1.

## Data and Wiring Checks (passed)

- D-20: campaign ship `lower_deck` level 1 < `main_deck` level 2.
- D-19: no duplicate room ids across decks in repo deckplans (icarium live rename, UAT 8, outside repo).
- Mounts: `EncounterMapDisplay.tsx` L119-121 (`deckStackFromPayload`), `EncounterView.tsx` L140-141 (`buildGmDeckStack`).
- Step uses the same hull union for every active deck — unchanged on deck switch (D-09).

## Note outside the pillar scores

Per UAT 9/10 and the D-17 deferral, `current_deck`, `ship_deck_all_decks` and the public `/api/encounter-map/<slug>/` and `/all-decks/` endpoints still send full hidden-room geometry to players. Ghost data is allowlisted and fog-filtered; the active-deck path is not. No backlog phase currently receives the deferral — product/security decision for the user.

## Recommendations

- Priority fixes: 3 (above)
- Minor: tune ±1 ghost opacity/stroke after capture; console log for malformed data; UAT re-run for test 2; pre-existing STYLE_GUIDE font mismatch.
