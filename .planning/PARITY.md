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
| 1 | Top-down and iso projection toggle (`EncounterMapRenderer`) | Top-down (ortho) and orbit (perspective) | Iso becomes orbit; wire value unchanged Proven by `camera/__tests__/cameraModes.test.ts` and `scene/__tests__/encounterTracer.test.ts` (mode from the wire value), `Ship3DView.test.tsx`, and for the GM button `ui/__tests__/EncounterOverlayUi.gm.test.tsx` (top-down gives iso, iso gives top-down) and `gm/views/__tests__/EncounterView.dev3d.test.tsx` (onProjectionChange reaches setProjection). | Phase 39 | done |
| 2 | Clockwise and counter-clockwise rotate buttons | 90 degree yaw, 0.5 s eased, same direction | None Proven by `camera/__tests__/rotationTween.test.ts` (0.5 s shortest path), `scene/__tests__/rotationGolden.test.ts` (composed yaw equals the 2D projection), `EncounterOverlayUi.gm.test.tsx` (-90 and 90) and `EncounterView.dev3d.test.tsx` (onRotate reaches rotateView). | Phase 39 | done |
| 3 | Room reveal cascade (`scheduleReveal.ts`) | Wall rise, same timing | Rise animation instead of CSS Logic proven by `scene/__tests__/revealState.test.ts` and `sceneController.test.ts`. Left pending: the one-render lag of the 2D reveal hook (39-09 and 39-12 SUMMARY) cannot be shown in jsdom and a one-frame flicker of a vanishing room needs the browser check; also the merge-strategy hitch check (39-13 SUMMARY). | Phase 39 | pending |
| 4 | Hidden room dimmed for GM | Ghost at 0.22 | None Proven by `scene/__tests__/buildEncounterContent.test.ts` (GM ghost buckets at 0.22, never animated), `overlayModel.test.ts` and `ship3d/__tests__/EncounterHologram.gm.test.tsx` (GM ghosts through the real overlay model). | Phase 39 | done |
| 5 | Blueprint detail linework (`DetailsLayer`) | Flat 1px lines, same colour | Stroke 1px, not 1.25px Proven by `scene/__tests__/details.test.ts` and `overlayContent.test.ts`. | Phase 39 | done |
| 6 | Door status symbols (`DoorSymbol`) | Same colours, icon per status | Icons added for colour-blind legibility (D-08) Proven by `scene/__tests__/doorIcons.test.ts` (five distinct glyphs) and `overlayContent.test.ts` (one Points object per status). | Phase 39 | done |
| 7 | Door status popup (`DoorStatusPopup`) | Same five statuses, 44px rows | Rows are 44px; 2D rows are about 22px Proven by `ui/__tests__/DoorMenu.test.tsx` and `EncounterOverlayUi.gm.test.tsx` (five 44 px rows, a row sends the status once and closes the menu). | Phase 39 | done |
| 8 | POI icons and popup (`PoiLayer`, `PoiInfoPopup`) | Flat decals, floating card | Card text 14px; 2D popup text is 10 to 11px Proven by `ui/__tests__/PoiCard.test.tsx`, `EncounterOverlayUi.test.tsx` and `overlayContent.test.ts`. | Phase 39 | done |
| 9 | Vents (`mapData.vents`, `VentTogglePopup`) | Flat lines, GM-toggled layer (D-R1) | VENTS button replaces the 2D right-click popup The button replaces the right-click popup, accepted as row 15 (D-R1). Proven by `overlayModel.test.ts` (vents ghost while hidden, solid when shown), `EncounterOverlayUi.gm.test.tsx` (VENTS sends the negated value) and `EncounterView.dev3d.test.tsx` (onVentsToggle reaches setVentsVisible). | Phase 39 | done |
| 10 | Room labels | Screen-space labels, overlap rule | Labels 12px minimum Proven by `camera/__tests__/labelOverlap.test.ts`, `ui/__tests__/RoomLabelLayer.test.tsx` and `labelAnchors.test.ts`. | Phase 39 | done |
| 11 | RESET VIEW overlay | Shown only when local pose differs | Shown on player displays too Proven by `camera/__tests__/useTwistGesture.test.tsx` and the rig tests of 39-08, and `EncounterOverlayUi.test.tsx` (RESET VIEW is the only button on a player surface). | Phase 39 | done |
| 12 | Overlay buttons | 44px hit area, 18px glyph | Hit area enlarged for touch Proven by `ui/__tests__/ViewControls.test.tsx` (44 px minimum, 18 px glyph). | Phase 39 | done |
| 13 | LOCKED door is amber in 2D | LOCKED door is amber in 3D | Changes the Phase 38 style table where LOCKED was hazard (D-R5, D-08) Proven by `hologramStyle.test.ts` and `buildParts.test.ts` (39-04). Also changes the glb hologram through the shared style table, see row 29. | Phase 39 | done |
| 14 | Stacked decks visible in the Phase 38 view | Active deck only in the encounter view | Phase 38 stacked-deck view is not carried over (D-R3, user decision 2026-12-06) The GM console draws the active deck only too, proven by `gm/views/__tests__/EncounterView.dev3d.test.tsx` (the surface receives the displayed deck and a zero-room active deck keeps the 2D map). Ghost decks return in Phase 40, see row 30. | Phase 39 | deviation-accepted |
| 15 | Vents revealed through a right-click popup | Vents are a GM-toggled layer on the existing `encounter_vents_visible` state | VENTS button replaces the right-click popup; the GM clicks to show or hide vents (D-R1) Plan 13 proves the GM button path: `EncounterOverlayUi.gm.test.tsx` and `EncounterView.dev3d.test.tsx`; the player payload carries no vents while hidden, see row 26. | Phase 39 | deviation-accepted |
| 16 | GM door menu opens on right-click only | GM door menu opens on tap or right-click | Tap added for touch (Pitfall 18, D-09) Proven by `ui/__tests__/ScenePicker.test.tsx` (tap and contextmenu pick a door only when allowed) and `EncounterOverlayUi.gm.test.tsx`. | Phase 39 | done |
| 17 | Mouse and touch pan and rotate (2D) | Shift + left-drag yaw; left-drag pans in top-down | No Shift + left-drag yaw (camera-controls 3.1.2 has no Shift binding); in top-down left-drag yaws (D-04 literal text), right-drag pans Gesture table in `camera/__tests__/cameraControls.actions.test.ts`. The user must accept or reject this before the Phase 47 gate. | Phase 39 | pending-user-decision |
| 18 | Room outlines drawn per room | Continuous room walls | Doorways are marked by the door bar and icon, not cut into the wall. Recorded by 39-03 and 39-07 as Claude's discretion, but 39-CONTEXT lists no decision for it, so it is waiting for the user. | Phase 39 | pending-user-decision |
| 19 | Doors, POIs, vents and detail lines follow their room | Same, switched with the room | Only floor and walls animate; doors, POIs, vents and detail lines switch on and off with their room instantly (39-07, 39-10). No locked decision covers this, so it is waiting for the user. | Phase 39 | pending-user-decision |
| 20 | `DoorsLayer` exterior-door spatial fallback | Not reproduced in 3D | Exterior doors without a room match are not placed by position (Pitfall 14) Exterior doors are not placed by position (39-07 `buildEncounterContent.test.ts` covers the room-match path). The user must accept or reject this before the Phase 47 gate. | Phase 39 | pending-user-decision |
| 21 | Level indicator and legend panel | Not carried into the 3D view | Panel is omitted from the 3D encounter view The user must accept or reject this before the Phase 47 gate. | Phase 39 | pending-user-decision |
| 22 | 2D text in the global stack | All 3D text in Cascadia Code | Font differs from 2D text (D-R5) D-R5 and the CLAUDE.md font rule. Proven by the font family assertions in `PoiCard.test.tsx`, `DoorMenu.test.tsx` and `EncounterOverlayUi.test.tsx`. | Phase 39 | deviation-accepted |
| 23 | 2D popups use the shared panel chrome | POI card and door menu use bespoke chrome (12 px chamfer, 16 and 14 px text) | Exception to the CLAUDE.md `DashboardPanel` or `CompactPanel` rule because `CompactPanel` text is 11 to 13 px; approved 2026-12-07 | Phase 39 | deviation-accepted |
| 24 | Players see POIs of hidden rooms only when the room is revealed (client side) | Hidden-room POIs are withheld by the server for players | Server-side withholding in `current_deck.poi` and `rooms[].poi` (D-R4, plan 39-02) Proven by `core/tests/test_payload_builder.py` `HiddenRoomPoiAndVentFogTests` (39-02), including its mutation check. The ship-deck fields (`ship_deck_data.current_deck`, `ship_deck_all_decks`) are covered the same way by plan 39-16 (gap G-1), proven by `ShipDeckRoomPoiFogTracerTests` and `ShipDeckHiddenRoomFogTests`. | Phase 39 | done |
| 25 | Room labels have no overlap rule in 2D | Screen-space labels placed y-ascending, a label that would overlap a kept one is hidden | Overlapping labels are hidden in 3D (39-06, 39-14). Proven by `camera/__tests__/labelOverlap.test.ts` and `RoomLabelLayer.test.tsx`. | Phase 39 | done |
| 26 | Players never see vents while the GM has them hidden (client side) | Hidden vents are withheld by the server for players (D-R1) | Server-side withholding of `vents` unless `encounter_vents_visible` is true (39-02). Proven by `HiddenRoomPoiAndVentFogTests` and `overlayModel.test.ts`. Ship-deck vents follow `encounter_vents_visible` alone, exactly like the active deck (plan 39-16, `ShipDeckHiddenRoomFogTests`). | Phase 39 | done |
| 27 | A player with nothing revealed sees an empty map | Empty canvas plus the NO SCHEMATIC REVEALED state | The Phase 38 rule changes: a deck with rooms keeps the 3D surface when nothing is revealed (39-12, 39-15). Proven by `EncounterHologram.test.tsx`, `Ship3DView.test.tsx`, `ui/__tests__/EncounterOverlayUi.test.tsx` and the player `EncounterView.dev3d.test.tsx`. | Phase 39 | done |
| 28 | The 2D map draws a deck with no rooms | A GM deck with zero rooms keeps the 2D path and the 3D canvas is not mounted | UI-SPEC Open Item 17 default, accepted by the user on 2026-12-07. Proven by `gm/views/__tests__/EncounterView.dev3d.test.tsx`. | Phase 39 | deviation-accepted |
| 29 | LOCKED door is amber in the 2D map | The glb hologram and the generated ship both draw LOCKED amber | The shared style table changes, so the Phase 38 glb hologram turns LOCKED amber too (D-08, D-R5). Proven by `hologramStyle.test.ts` and `buildParts.test.ts` (39-04). | Phase 39 | deviation-accepted |
| 30 | Stacked decks (Phase 38 view) | Ghost decks above and below the active deck | Not built in Phase 39; the stacked all-decks view returns as ghost decks in Phase 40 (D-R3). | Phase 40 | pending-later-phase |
| 31 | A single camera in 2D | Top-down orthographic and perspective orbit share one CameraControls rig keyed on mode | The orthographic to perspective CameraControls swap was never verified in a real browser: 39-01 SUMMARY records the result as unrecorded, with the fallback of remounting the rig with `key={mode}`. Needs the browser check in 39-13 SUMMARY. | Phase 39 | pending |

## glb ship parity (Phase 44 gate)

Ships with a `model.glb` (cronus, somnus, demeter, patrol_gunboat as of 2026-12-08) still use the older glb hologram path, so none of the Phase 39 encounter behaviour applies to them yet. Phase 44 must make a glb ship behave exactly like a generated one, with rooms, doors and fog from the YAML and only the hull, engines and outlines from the glb. This list is a plain checklist, not part of the numbered table above, so it does not change the Phase 47 row counts. Every Phase that adds an encounter behaviour in 3D adds a line here. Phase 44 does not close until each line is proven against a glb fixture by a named test or a recorded browser check.

Baseline recorded 2026-12-08: the YAML of cronus, somnus, demeter and patrol_gunboat was run through the generated scene builder with no model.glb. Every deck built with no fault, drew 11 to 21 draw calls (budget 150), and dropped no door except demeter deck_b `corridor_2_b_door_0` (one warning). So the YAML side of those ships is ready, and the open work is the glb hull.

- [ ] Active deck only, other decks not drawn (Phase 39, VIEW-01)
- [ ] Top-down and orbit camera modes, 90 degree rotation, same rest pose (VIEW-01, VIEW-02)
- [ ] Room reveal rise and hide fall, GM dim ghosts, players get no node for hidden rooms (VIEW-03)
- [ ] The glb hull follows the same reveal and deck rules (no hull showing hidden rooms to players, no whole-ship hull over the active deck)
- [ ] Door icons and the GM door status menu; players have no write path (VIEW-04)
- [ ] POI cards in revealed rooms and the GM vents layer (VIEW-05)
- [ ] GM room select-then-confirm card (plan 39-17) and the player no-write-path rule
- [ ] Phone draw-call budget and the degrade ladder still hold with a glb hull (VIEW-08)
- [ ] Door ids, room ids and fog rules still come from the YAML only; the glb carries no fog data
