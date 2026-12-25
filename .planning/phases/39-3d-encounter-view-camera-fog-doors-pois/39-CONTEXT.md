# Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs) - Context

**Gathered:** 2026-12-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Players and the GM see the active deck of an encounter in 3D (top-down or orbit, rotated in 90° steps) with rooms revealing and hiding, door status, vents, POIs and blueprint linework, kept in sync over SSE, behind the Phase 38 dev switch. **Player display first, then the GM tactical map.**

Requirements: VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-08, DET-04.

Not in this phase: tokens, deck switching, ghost decks, shafts, reconnect restore (Phase 40); BRIDGE/STATUS/preview surfaces (41); editor (42); glb merging (44); deleting 2D (47).

Carried from Phase 38 (locked): dev-only switch, 2D stays default in live play (D-07, D-15); one scene node per room/door/deck floor (D-09); whole ship rotates as one (D-01); rotation faults and door faults refuse to render (D-02, D-12, D-17); `default_view.rotation_offset` ignored in 3D until Phase 47 (D-19); fog is client-side, AR-35-01 extends to 3D.

</domain>

<decisions>
## Implementation Decisions

### Camera and sync
- **D-01:** The GM's top-down/orbit choice reaches player displays through the **existing `encounter_projection` wire field** and its SSE sync (no new field). Researcher/planner must read how `encounter_projection` values are used today (`core/encounter_state.py`, `toViewOrientation`) and map them to 3D top-down vs orbit; if the mapping cannot be expressed without ambiguity, adding a field is the fallback and must update the schema docs. The 90° rotation step likewise uses the existing rotation wire fields. — **Reversibility:** reversible.
- **D-02:** **Players may orbit/zoom/pan locally** for a look around. A GM change of camera mode or a 90° step **snaps every display back to the shared view**.
- **D-03:** The 90° rotation step **swings smoothly (~0.5 s, eased)**; users with reduced-motion get an instant cut.
- **D-04 (touch and mouse gestures):** One finger orbits (in top-down mode one finger pans instead, since there is nothing to orbit). Two fingers: slide to pan, pinch to zoom, twist to rotate. Mouse: left-drag orbit, right-drag pan, wheel zoom. **Orbit, rotate, zoom and pan must all be available.** `touch-action: none` on the canvas only.

### Reveal, fog and GM dimming
- **D-05:** A revealed room **grows up from the floor** (walls rise out of the deck); hiding is the reverse. Order and timing reuse `scheduleReveal.ts` (y-ascending cascade, existing delays and duration). Reduced-motion: instant.
- **D-06:** The GM sees hidden rooms as a **dim ghost** (faint but readable). Players get **no node at all** for hidden rooms (D-09 of Phase 38 stays; fog is never a material toggle on player models).
- **D-07:** Blueprint detail linework (DET-04) is **flat lines on the floor, same style and colours as 2D (thin amber/teal)**, revealed and hidden together with its room.

### Doors
- **D-08:** Door status shows as **colour plus a small floating icon** (lock, crack, etc.) so it reads at a distance and for colour-blind players. Colours follow the 2D status colours; statuses come from the single shared list (Phase 37 D-05..D-07).
- **D-09:** The GM changes status by **tapping a door and choosing from a small menu**, as in 2D. Players see the change live over the existing door-status SSE path. Touch targets at least 44 px.

### POIs and vents
- **D-10:** Vents and POIs are **flat icons lying on the room floor**, same icons as 2D, shown only in revealed rooms.
- **D-11:** Tapping a POI opens a **floating card attached next to the POI in 3D space** (user's choice over the screen-overlay popup). The card must be clamped inside the viewport and readable at phone size; planner/researcher decide the technique (e.g. drei `Html`), but it must not go off-screen or become tiny when zoomed out.

### Phone and touch feel
- **D-12:** Touch devices (phone, tablet, touch TV) are a requirement of this phase's view (VIEW-08). Labels readable at phone size. Budget carried from the roadmap: ~150 draw calls on coarse pointers, DPR cap 1.5, `frameloop="demand"`. Phase 38 left merging to this phase (about 290 to 320 calls today), so geometry merging or instancing is in scope here.
- **D-13:** If a phone struggles, degrade in this order: **lower pixel density first, then turn off the bloom glow**. Layout and content stay identical.

### Sequencing and parity
- **D-14:** **Player display first, then the GM tactical map.** Plans for the player view are verified before GM-only features (door status editing, dimmed hidden rooms) are layered on. Shared parts are built once.
- **D-15:** Start the **2D-to-3D parity checklist** as `.planning/PARITY.md`: one running file, rows added by phases 39-42, used as Phase 47's gate.

### Claude's Discretion
- Exact colours, icon art, ghost opacity, grow-up easing within the hologram style.
- How `CameraControls`/`OrbitControls` handle swapping an orthographic top-down camera and a perspective orbit camera (unverified; roadmap fallback: key the controls on mode).
- How the view component stays independent of who owns the Canvas (Phase 41).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/ROADMAP.md` §"Phase 39" (goal, success criteria, Reuses, Notes)
- `.planning/REQUIREMENTS.md` — VIEW-01..05, VIEW-08, DET-04
- `.planning/phases/38-scene-contract-and-3d-generation/38-CONTEXT.md` — locked D-01..D-19 carried forward above
- `.planning/phases/37-fixed-position-doors/37-CONTEXT.md` — door status list, structural faults

### Code
- `src/components/domain/ship3d/Ship3DView.tsx`, `GeneratedShip.tsx`, `scene/` — the generated 3D ship this phase builds on
- `src/components/domain/hologram/HologramCanvas.tsx` — shared Canvas shell (currently OrbitControls only)
- `src/components/domain/encounter/animation/scheduleReveal.ts`, `useRoomRevealAnimations.ts` — reveal timing
- `src/components/domain/encounter/renderer/DoorsLayer.tsx` — 2D door click/context menu behaviour to mirror
- `src/components/domain/encounter/EncounterMapRenderer.tsx` — 2D POI popup behaviour
- `src/components/gm/EncounterPanel.tsx`, `src/components/gm/views/EncounterView.tsx`, `src/entries/SharedConsole.tsx` — GM controls and player display wiring
- `core/encounter_state.py`, `core/payload_builder.py`, `core/active_view_store.py` — `encounter_projection`, rotation wire fields
- `docs/schemas/schema-encounters.md` — update if any wire/schema field changes (Schema Sync)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `Ship3DView` / `GeneratedShip` with per-room, per-door nodes and fault gate
- `scheduleReveal.ts` (pure cascade), `doorVisibility.ts`, `roomGeometry.ts`
- `DeckplanFaultScreen`, 2D door menu and POI popup as behaviour references

### Established Patterns
- Memoize on content to avoid `EffectComposer` rebuilds on polling re-renders
- Pure modules tested in Vitest without WebGL
- Player models never contain hidden rooms

### Integration Points
- `HologramCanvas` gains camera modes and gesture controls
- GM camera/rotation controls in `EncounterPanel`; player follow in `SharedConsole`

</code_context>

<specifics>
## Specific Ideas

- Rooms should feel like the hologram builds itself (grow up from the floor).
- The user stressed touch: orbit, rotate, zoom and pan must all work by finger.

</specifics>

<deferred>
## Deferred Ideas

- Tokens, deck switching, ghost decks, shafts, reconnect restore: Phase 40.
- Screen-overlay POI popup as an alternative to the floating card: revisit only if the card fails phone legibility in UAT.

</deferred>

---

*Phase: 39-3d-encounter-view-camera-fog-doors-pois*

## Post-Research Decisions (2026-12-06, user-confirmed during plan-phase)

- **D-R1 Vents:** Vents are their own toggleable layer, not tied to room reveal. The GM clicks to show/hide vents. Narrative: players must find a computer terminal to get the vent layout, then the GM reveals it. Planner: check how 2D handles vent visibility; if no wire/state field exists for vent reveal, add one (payload + SSE + GM control) and update docs/schemas/schema-encounters.md. Players never receive vent geometry while hidden.
- **D-R2 default_view:** 3D view honours the wire values (`encounter_rotation_offset`, `encounter_projection`), so an authored `default_view` keeps applying on location change. This amends D-19.
- **D-R3 Deck scope:** Active deck only (roadmap goal + UI-SPEC). Phase 38 stacked-deck view is not carried into the 3D encounter view.
- **D-R4 Hidden POIs:** Extend `core/payload_builder.py` withholding so name/status/description of POIs in hidden rooms are never sent to players (VIEW-03).
- **D-R5 (defaults, not asked):** Cascadia Code for 3D text per CLAUDE.md; LOCKED door colour amber per D-08 (not hazard).
- **D-R6 Phone testing:** /terminal/ player display is never phone-tested; drop phone-fit checks for it. GM console touch behaviour still applies.
