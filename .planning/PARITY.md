# 2D to 3D Parity Checklist

A running record of every behaviour the 2D tactical encounter map has and how the 3D encounter view matches it or deliberately differs. Phase 39 seeds it; phases 40 to 42 add rows for their own surfaces. Phase 47 uses it as the gate before the 2D encounter renderer is deleted (D-15).

## Status key

- pending: not built yet, or built but not yet proven by a named test or SUMMARY finding.
- done: built and proven by a named test or SUMMARY finding.
- deviation-accepted: 3D differs from 2D and the user decided it; the row cites the decision id or approval date.
- pending-user-decision: 3D differs from 2D and the user has not accepted it yet. An executor never changes this status; only the user does.
- pending-later-phase: owned by phases 40 to 42.

## Phase 47 gate

The gate passes only when no row is `pending`, `pending-user-decision` or `pending-later-phase`.

## Rows

| # | 2D behaviour (source) | 3D requirement | Intentional difference | Owner | Status |
|---|----------------------|----------------|------------------------|-------|--------|
| 1 | Top-down and iso projection toggle (`EncounterMapRenderer`) | Top-down (ortho) and orbit (perspective) | Iso becomes orbit; wire value unchanged | Phase 39 | pending |
| 2 | Clockwise and counter-clockwise rotate buttons | 90 degree yaw, 0.5 s eased, same direction | None | Phase 39 | pending |
| 3 | Room reveal cascade (`scheduleReveal.ts`) | Wall rise, same timing | Rise animation instead of CSS | Phase 39 | pending |
| 4 | Hidden room dimmed for GM | Ghost at 0.22 | None | Phase 39 | pending |
| 5 | Blueprint detail linework (`DetailsLayer`) | Flat 1px lines, same colour | Stroke 1px, not 1.25px | Phase 39 | pending |
| 6 | Door status symbols (`DoorSymbol`) | Same colours, icon per status | Icons added for colour-blind legibility (D-08) | Phase 39 | pending |
| 7 | Door status popup (`DoorStatusPopup`) | Same five statuses, 44px rows | Rows are 44px; 2D rows are about 22px | Phase 39 | pending |
| 8 | POI icons and popup (`PoiLayer`, `PoiInfoPopup`) | Flat decals, floating card | Card text 14px; 2D popup text is 10 to 11px | Phase 39 | pending |
| 9 | Vents (`mapData.vents`, `VentTogglePopup`) | Flat lines, GM-toggled layer (D-R1) | VENTS button replaces the 2D right-click popup | Phase 39 | pending |
| 10 | Room labels | Screen-space labels, overlap rule | Labels 12px minimum | Phase 39 | pending |
| 11 | RESET VIEW overlay | Shown only when local pose differs | Shown on player displays too | Phase 39 | pending |
| 12 | Overlay buttons | 44px hit area, 18px glyph | Hit area enlarged for touch | Phase 39 | pending |
| 13 | LOCKED door is amber in 2D | LOCKED door is amber in 3D | Changes the Phase 38 style table where LOCKED was hazard (D-R5, D-08) | Phase 39 | pending |
| 14 | Stacked decks visible in the Phase 38 view | Active deck only in the encounter view | Phase 38 stacked-deck view is not carried over (D-R3, user decision 2026-12-06) | Phase 39 | deviation-accepted |
| 15 | Vents revealed through a right-click popup | Vents are a GM-toggled layer on the existing `encounter_vents_visible` state | VENTS button replaces the right-click popup; the GM clicks to show or hide vents (D-R1) | Phase 39 | deviation-accepted |
| 16 | GM door menu opens on right-click only | GM door menu opens on tap or right-click | Tap added for touch (Pitfall 18, D-09) | Phase 39 | pending |
| 17 | Mouse and touch pan and rotate (2D) | Shift + left-drag yaw; left-drag pans in top-down | No Shift + left-drag yaw (camera-controls 3.1.2 has no Shift binding); in top-down left-drag yaws (D-04 literal text), right-drag pans | Phase 39 | pending-user-decision |
| 18 | Room outlines drawn per room | Continuous room walls | Doorways are marked by the door bar and icon, not cut into the wall (Claude's discretion) | Phase 39 | pending |
| 19 | Doors, POIs, vents and detail lines follow their room | Same, switched with the room | Only floor and walls animate; the rest switch on and off with the room (Claude's discretion) | Phase 39 | pending |
| 20 | `DoorsLayer` exterior-door spatial fallback | Not reproduced in 3D | Exterior doors without a room match are not placed by position (Pitfall 14) | Phase 39 | pending-user-decision |
| 21 | Level indicator and legend panel | Not carried into the 3D view | Panel is omitted from the 3D encounter view | Phase 39 | pending-user-decision |
| 22 | 2D text in the global stack | All 3D text in Cascadia Code | Font differs from 2D text (D-R5) | Phase 39 | pending |
| 23 | 2D popups use the shared panel chrome | POI card and door menu use bespoke chrome (12 px chamfer, 16 and 14 px text) | Exception to the CLAUDE.md `DashboardPanel` or `CompactPanel` rule because `CompactPanel` text is 11 to 13 px; approved 2026-12-07 | Phase 39 | deviation-accepted |
| 24 | Players see POIs of hidden rooms only when the room is revealed (client side) | Hidden-room POIs are withheld by the server for players | Server-side withholding in `current_deck.poi` and `rooms[].poi` (D-R4, plan 39-02) | Phase 39 | pending |
