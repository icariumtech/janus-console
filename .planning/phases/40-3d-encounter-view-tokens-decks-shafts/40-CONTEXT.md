# Phase 40: 3D Encounter View (Tokens, Decks, Shafts) - Context

**Gathered:** 2026-12-09
**Status:** Ready for planning

<domain>
## Phase Boundary

The 3D encounter view gains tokens (GM places, selects and drags them; players see moves live), a deck switch, shaft markers, and reconnect restore. **Only the selected deck is ever drawn: there are no ghost decks** (user decision this phase; amends VIEW-07 and ROADMAP success criterion 3, see D-10).

Requirements: VIEW-06, VIEW-07, VIEW-09, TOKN-08, TOKN-09 (VIEW-06 and VIEW-07 reworded, see D-10 and D-12).

Not in this phase: BRIDGE/STATUS/preview surfaces (41); editor (42); glb merging (44); deleting 2D (47).

Carried from Phase 39 (locked): active deck only (D-R3), D-02 local player orbit that snaps to the shared view on a GM camera/rotation change, D-04 gestures, floating in-world card for POIs (D-11), 44 px touch targets, phone budget ~150 draw calls / DPR cap 1.5 / `frameloop="demand"`, fog is client-side and players never get nodes for hidden rooms, `/terminal/` is never phone-tested (D-R6), dev-only 3D switch until Phase 47.

</domain>

<decisions>
## Implementation Decisions

### Token interaction (TOKN-08)
- **D-01:** The GM **drags** a token to move it (matches 2D). A ground-plane raycast against the **active deck floor** resolves the cell and **snaps to the grid cell**; a target-cell marker shows while dragging; release commits through the existing `move-token` API. **Camera controls are disabled for the whole drag.** Pick proxy is at least 44 px. — **Reversibility:** reversible.
- **D-02:** The same drag works in **top-down and orbit** (one code path, no top-down-only restriction).
- **D-03:** A drop must land on a **cell inside a room** (any room, including hidden ghost rooms for the GM, so monsters can be pre-placed). The drop resolves the room and sends `room_id` as 2D does; a drop outside every room **snaps the token back**. Players have no write path.
- **D-04:** A **new token is placed from the existing token palette**: the GM picks a token in the palette, then taps/clicks a cell in 3D (ground-plane raycast, snap to cell) as the 2D flow does. No palette-drag into the canvas.
- **D-05:** Players see each move live over the existing SSE token events. A drag in progress is cancelled by a view change, mirroring 2D `viewKey`/`shouldCancelDrag` behaviour.

### Token look, status, popup, fog (TOKN-08, TOKN-09)
- **D-06:** A token is a **flat disc lying on the floor** (same idea as 2D, using the existing token images/colours). Status indicators are drawn on or beside the disc. Legibility at a shallow orbit angle is a known weakness of this choice; planner must keep the disc readable (size, outline, status icons that don't vanish edge-on) and add a parity-checklist note.
- **D-07:** Tapping a token opens a **floating in-world card** next to it, using the Phase 39 POI-card technique (clamped inside the viewport, 14 px+ text, readable at phone size, Cascadia Code). The GM card carries the edit controls the 2D `TokenPopup` has; players get a read-only card. Status indicators mirror `TokenStatusOverlay` and use icons for colour-blind legibility as doors do (39 D-08).
- **D-08:** Players see tokens **only in revealed rooms**; a token fades with its room's reveal/hide (same client-side fog as 2D, no new payload field). The GM sees every token.

### Deck switch (VIEW-07)
- **D-09:** The GM switches decks with the existing deck control; the switch is a **crossfade of old deck to new deck (~0.4 s)** with the camera pose preserved. **Reduced-motion gets an instant cut.** At most two decks exist in the scene during the fade (budget). Player displays follow the switch over the existing wire field (`encounter_deck_id`). — **Reversibility:** reversible.
- **D-10:** **No ghost decks.** The 3D encounter view draws only the selected deck. This amends VIEW-07 ("other decks are shown as ghosts") and ROADMAP success criterion 3; update REQUIREMENTS.md, ROADMAP.md and PARITY.md rows 14 and 30 (mark row 30 `deviation-accepted`, user decision 2026-12-09, no ghosts). D-21 from v3.0 (stack only on encounter surfaces) becomes moot for 3D. The v3.0 payload fields `adjacent_decks`, `deck_hulls` stay in the payload for the 2D path; the 3D path need not consume them for ghosts.

### Shafts (VIEW-06)
- **D-11:** Each ladder/elevator on the active deck is shown as a **stub column rising/dropping from its room with an up/down marker and the target deck's name** (e.g. `DECK B`). Not full columns between stacked decks, since no other deck is drawn. The GM can tap a shaft marker to jump to its target deck (uses the D-09 switch); players cannot.
- **D-12:** A player sees only the shafts the **existing fog-aware payload** reveals (`shaft_continuations`, `hidden_shaft_stops`, `shaftRules.ts` and the shared golden vectors decide this; the planner must read them and reuse, not re-derive). A shaft whose room is hidden has no node for players. VIEW-06 is reworded from "columns between decks" to "shaft markers on the active deck".

### Reconnect restore (VIEW-09)
- **D-13:** A reloaded or reconnected player display returns to the same **deck, camera mode, 90° rotation and reveal state from the server wire fields**, matching every other display.
- **D-14:** The display **also restores the player's own local camera pose** (orbit/zoom/pan) on reload, persisted in `sessionStorage` per location. A **GM camera-mode change or 90° step still snaps to the shared view and overwrites the saved pose** (Phase 39 D-02 wins over the stored pose). Planner decides the storage key and staleness rule (e.g. discard if the wire mode/rotation/deck changed since save).

### Budget and parity
- **D-15:** Re-check the Phase 39 phone budget with tokens, status indicators, shaft markers and the two-deck crossfade loaded. Token discs should be instanced or merged so they don't add a draw call each. Add PARITY.md rows for tokens, deck switch, shafts and reconnect in this phase, and a "glb ship parity" line for each behaviour (Phase 44 gate).

### Post-research decisions (user, 2026-12-09, during plan-phase)
These resolve conflicts that `40-RESEARCH.md` found. Where one contradicts an earlier decision, it amends that decision. (D-21 is skipped to avoid a clash with v3.0 D-21.)
- **D-16 (amends D-03 "Players have no write path", D-05):** **Players can drag their own `player`-type tokens** in 3D, as they can in 2D (`TokenLayer.tsx:326`, `SharedConsole` passes `onTokenMove`). The drag uses the same drop rules as the GM drag (D-01/D-03). Players **cannot** place, remove, change status of, or drag non-player tokens, and a player can drop only into a room the player can see, never a hidden room. The GM-only path stays GM-only for everything else. Add a PARITY row stating parity with 2D. — **Reversibility:** reversible.
- **D-17 (confirms D-12, resolves the UI-SPEC conflict):** A shaft stop in a room the player hasn't revealed gets **no stub for players**, even though `hidden_shaft_stops` is in the payload and the 2D map draws it today (its fog gate in `shaftGeometry.ts` only runs when `stop.room` is set). Record the 2D divergence in PARITY.md. The UI-SPEC line feeding hidden shaft ends into the player stub set is superseded for players.
- **D-18 (resolves UI-SPEC Open Item 8):** A GM tap on a shaft stub **broadcasts**: it goes through the same deck-switch call as the deck dropdown, so every player display follows.
- **D-19:** On a deck switch the camera **keeps its current pose** (no re-frame to the new deck's bounds). RESET VIEW re-frames on demand. Implementing D-09 requires removing `deckId` from `sharedKey` (`EncounterHologram.tsx`), because `CameraRig` snaps on any `sharedKey` change.
- **D-20 (planner default, not asked):** Drops and placements onto an **occupied cell are refused** (snap back), as 2D does (`TokenLayer.tsx:266-271`, `MapPreview.tsx:435`).
- **D-22 (planner default, not asked):** Token status `hidden`: the GM sees the token dimmed (opacity 0.22); players get no node for it.
- **D-23 (planner default, not asked):** On the 3D path, the fallback POI decal for ladder/elevator POIs is suppressed; the shaft stub is the only shaft marker.

### Claude's Discretion
- Token disc size, outline, colours and icon art within the hologram style.
- Exact crossfade easing, the shaft stub height, marker art, and the card's attachment technique (drei `Html` or equivalent, as in Phase 39).
- How the target-cell marker and the snap-back animation look.
- Storage key and staleness rule for the saved camera pose (D-14).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/ROADMAP.md` §"Phase 40" (goal, success criteria, Reuses, Notes; criterion 3 and VIEW-06/07 are amended by D-10 and D-12)
- `.planning/REQUIREMENTS.md` — VIEW-06, VIEW-07, VIEW-09, TOKN-08, TOKN-09 (reword per D-10 and D-12)
- `.planning/PARITY.md` — rows 14 and 30 (ghost decks), glb ship parity checklist; add rows for this phase
- `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-CONTEXT.md` — D-01..D-15, D-R1..D-R6 carried forward
- `.planning/phases/39-3d-encounter-view-camera-fog-doors-pois/39-UI-SPEC.md` — floating card, label and touch-target specs to reuse
- `.planning/phases/38-scene-contract-and-3d-generation/38-CONTEXT.md` — scene contract, one node per room/door, rotation rule
- `.planning/milestones/v3.0-phases/35-stacked-deck-view-with-animated-transitions/35-CONTEXT.md` and `36-ladder-and-elevator-shafts-in-stacked-deck-view/` — shaft rules and D-21 history
- `docs/schemas/schema-encounters.md` — update if any wire or schema field changes (Schema Sync)

### Code
- `src/components/domain/encounter/TokenLayer.tsx`, `Token.tsx`, `TokenPopup.tsx`, `TokenStatusOverlay.tsx` — 2D drag, snap, popup and status behaviour to mirror
- `src/components/domain/encounter/renderer/ShaftLayer.tsx`, `GhostDeckLayer.tsx`, `useDeckStackMotion.ts`, `viewTransition.ts` — 2D shaft/ghost logic and drag-cancel rule
- `src/components/domain/ship3d/EncounterHologram.tsx`, `EncounterScene.tsx`, `EncounterOverlays.tsx`, `scene/sceneController.ts`, `scene/activeDeck.ts`, `scene/overlayModel.ts`, `ui/` (picker, cards, ViewControls) — the Phase 39 3D view this phase extends
- `src/components/gm/EncounterPanel.tsx`, `src/components/gm/views/EncounterView.tsx`, `src/components/gm/panels/TokenPalettePanel.tsx`, `src/entries/SharedConsole.tsx` — GM controls, palette, player wiring
- `core/encounter_state.py`, `core/payload_builder.py`, `core/views.py` (`api_encounter_place_token`, `move_token`, `update_token_status`) — token and deck wire state, SSE events
- `shaftRules.ts` and its shared golden vectors — fog-aware shaft rules (locate via grep under `src/`)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- 2D `TokenLayer` drag logic (ref-mirrored drag state, `screenToSVG`, `getGridCellViaView`, `pointInPolygon`, `shouldCancelDrag`): the behaviour reference; the 3D version needs a raycast equivalent.
- `TokenPopup` / `TokenStatusOverlay`: content and status list for the 3D card.
- Phase 39 floating POI card, `ScenePicker`, selection store, `sceneController`: pick and card infrastructure.
- Move-token/place-token/update-status APIs and `encounter_tokens_by_location` keyed by deck: unchanged.

### Established Patterns
- Pure modules tested in Vitest without WebGL; tracer tests through the real controller.
- Players never get nodes for hidden rooms; GM sees ghosts.
- Memoize on content to avoid `EffectComposer` rebuilds on polling re-renders.
- Module-level `tokenTouchActive` flag in 2D keeps touch drags from panning the map; 3D equivalent is disabling camera controls.

### Integration Points
- `HologramCanvas` camera controls need a "drag in progress" lock.
- `EncounterOverlays` / scene model gain a tokens layer and a shafts layer.
- `EncounterView` (GM) wires palette placement, deck dropdown and token callbacks; `SharedConsole` wires player follow and the saved camera pose.

</code_context>

<specifics>
## Specific Ideas

- The user does not want other decks visible in 3D at all: "Just show the currently selected deck."
- Token placement, popup and fog should feel like 2D, only drawn in the 3D scene.
- Reconnect should feel seamless: restore the player's own look-around too.

</specifics>

<deferred>
## Deferred Ideas

- Ghost or stacked decks in 3D (removed from scope by the user); revisit only as its own phase if wanted later.
- Upright/billboarded token standees or 3D pawns: considered, flat disc chosen; revisit if orbit legibility fails UAT.

### Reviewed Todos (not folded)
- "Teach janus-skills to author deckplan default_view and deck rotation" (`2026-10-14-janus-skills-default-view-authoring.md`): matched on keywords only; belongs to Phase 47 (`default_view`) / janus-skills work.

</deferred>

---

*Phase: 40-3D Encounter View (Tokens, Decks, Shafts)*
*Context gathered: 2026-12-09*
