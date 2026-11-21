# Phase 35: Stacked Deck View with Animated Transitions - Context

**Gathered:** 2026-10-21
**Status:** Ready for planning

<domain>
## Phase Boundary

In **iso view**, the encounter map shows the location's other decks stacked above and below
the active deck as faded "ghost" layers, and a deck switch animates the stack so the new deck
slides into the active position. Top-down view still renders only the active deck (gaining
only a quick fade on deck switch). Only the active deck is interactive. This applies to every
mount of the encounter map that mirrors the GM-broadcast view: GM tactical map, player
terminal, and thumbnails. The deckplan editor preview has a private local view.

Not in this phase: new deck-switching controls, clickable ghost decks, schema changes for deck
alignment, janus-skills authoring updates.

</domain>

<decisions>
## Implementation Decisions

### Ghost deck appearance
- **D-01:** Stack depth: show **up to 2 decks above and up to 2 below** the active deck, in
  `level` order (only decks that exist; current ships have at most 2 decks).
- **D-02:** Opacity **falls off with distance**: the ±1 deck is clearly visible as a faded
  layer and ±2 is fainter. Exact values are Claude's discretion and get tuned in UAT. The active
  deck stays fully opaque.
- **D-03:** A ghost deck renders **room floors and walls plus its hull** only. **No** doors,
  POIs, tokens, labels, vents or detail markers on ghosts.
- **D-04:** **Hull on every deck**: each ghost deck draws its own faded copy of the shared
  location hull, plus any deck-specific hull parts, so the ship reads as stacked slabs.
- **D-05:** Fit-to-view and RESET VIEW **frame the active deck only**, the same as today. Ghost
  decks may extend past the edges.

### Fog-of-war on ghost decks
- **D-06:** **Player terminal:** ghost decks show **revealed rooms only**, the same rule as the
  active deck. Hidden rooms never render on a ghost, so stacking cannot leak the layout. The
  faded hull (D-04) still shows.
- **D-07:** **GM map:** ghost decks treat hidden rooms **the same way as the active GM deck**
  (hidden rooms dimmed as today), at ghost opacity.
- **D-08:** This requires sending the data for adjacent decks (±2) to clients. Today the player
  payload has only `current_deck`. Hidden-room geometry must **not** be sent to players: filter
  server-side or send only what the D-06 rule allows. The exact payload shape is for research
  and planning.

### Deck-switch animation
- **D-09:** **Iso: the whole stack slides** vertically so the new deck lands in the active
  position. The old active deck slides away and fades down to ghost opacity while the new deck
  fades up to fully opaque. The camera does not pan.
- **D-10:** Duration about **700ms**, using GSAP (the project's animation library; the Phase 34
  `useOrientationTransition` pattern).
- **D-11:** **Players see the same animation** as the GM. The GM map mirrors players (Phase 34
  D-01).
- **D-12:** **Top-down deck switch: quick fade** (fade out → swap deck → fade in), matching the
  Phase 34 rotation fade (150–250ms). Today it is an instant cut.
- **D-13:** Carried forward from Phase 34:
  - `prefers-reduced-motion` turns the animation into a cut.
  - Rapid repeated switches settle on the final deck with no stuck opacity.
  - Projection and rotation changes keep their Phase 34 behavior (rotation fades the map; a
    projection or location change cuts) and now apply to the whole stack.
  - A deck switch keeps projection and rotation (Phase 34 D-10).

### Alignment, interaction & performance
- **D-14:** Decks stack on the **shared location grid as drawn**. **No schema change**: no
  per-deck offset or elevation field. Misaligned decks are fixed in the drawing.
- **D-15:** **Ghost decks are inert.** Only the active deck receives pointer input (rooms,
  doors, tokens, POIs, hit-testing). Deck switching stays on the existing level and deck
  controls.
- **D-16:** **Same behavior on every device.** There is no reduced mobile mode; UAT checks
  smoothness on a phone. Add a fallback only if it is actually slow.

### Post-research decisions (2026-10-21, resolving 35-RESEARCH.md open questions)
- **D-17 (Q1):** D-08's no-leak rule applies to **the new ghost-deck data only**. Phase 35
  filters what it adds for players: the adjacent-deck payload. The existing exposure stays as
  it is and is deferred to the backlog: full `current_deck` on the active-view stream,
  `ship_deck_all_decks`, and the public `/api/encounter-map/<slug>/` and `/all-decks/`
  endpoints.
- **D-18:** The ghost "revealed" predicate must match the active deck exactly: a room shows
  unless its visibility is explicitly `false`. The client rule is `roomVisibility[id] !== false`;
  the server rule is `visibility.get(id) is False` → excluded.
- **D-19 (Q2):** **Make room ids unique in the Demeter data.** Rename the colliding Demeter
  room ids (`vac_suits`, `reactor`, `corridor_2`, `corridor_3`, `corridor_4` appear on both
  `deck_b` and `deck_a`) so no id repeats across that location's decks. Update every reference
  in the file (doors, details, POIs, vents). The flat `encounter_room_visibility` map is
  unchanged.
  - Saved reveal state for the renamed rooms resets.
  - The live data directory (`/opt/stacks/janus/data` on icarium) needs the same rename. It
    is not in this repo; flag it in the plan and the SUMMARY.
  - Add a regression check that every repo deckplan has room ids unique across its decks.
- **D-20 (Q3):** Stack direction: **higher `level` = higher on screen** (schema: `level: 1` =
  lowest). Fix `data/campaign/ship/deckplan.yaml` by swapping the levels of `main_deck` and
  `lower_deck`, so `lower_deck` is level 1 and sits below. Check that `default: true` and
  `total_decks` stay correct.

### Plan-check decisions (2026-10-26, resolving plan-checker findings)
- **D-21:** The stack applies to the **encounter maps only**: the GM tactical map and the
  player encounter terminal.
  - The BRIDGE ship maps stay **single-deck in iso**: the GM Bridge panel
    (`src/components/gm/views/BridgeView.tsx`, which passes `shipDeckData`) and the player
    StatusSection thumbnail.
  - They render the party's own ship through the `ship_deck_*` path, not the GM-broadcast
    encounter location, and they keep following projection and rotation.
  - This overrides the UI-SPEC mount-table rows for the BridgeView thumbnail and the GM side
    panel. The unmounted `src/components/gm/EncounterPanel.tsx` is out of scope.
- **D-22:** Approved interim safeguard. Any room id that appears on more than one deck of a
  location is **dropped from ghost decks on both the player and the GM path**, so the two
  views match. This is a deliberate, user-approved exception to D-18's exact-match rule. It
  applies only to colliding ids, and it never triggers once ids are unique (D-19 in the repo,
  plus the manual icarium rename).
  - Clarified 2026-10-27 (user): D-22 also covers the **transient exiting ghost**. This is the
    previous active deck, drawn from the displayed map as it slides out of the ±2 window on a
    jump across 3 or more decks.
  - The player payload (server) and the GM bundle each supply the location's
    colliding-room-id set, and the exiting ghost is filtered with it.
  - No ghost layer of any kind is exempt.
  - Scoped 2026-10-29 (user, after plan-check): the **player** wire list names only colliding
    ids that are authored on decks the payload actually sends (the active deck plus ±2), minus
    explicitly hidden rooms, so it never names a room on an unsent deck (D-08).
  - The server-side ghost drop stays location-wide.
  - The GM set stays location-wide; the GM is not a no-leak audience.

### Claude's Discretion
- Ghost decks are projected with their own deck `rotation` and `unit_size` (research Q4,
  recommended).
- Exterior hull details are excluded from ghosts; D-03 "rooms + walls + hull" is read
  strictly (Q5).
- Which thumbnails stack (Q7). The default is every mount that receives the stack data;
  the status thumbnail on the `ship_deck_*` path may stay single-deck if adding the stack
  there is disproportionate. Record the choice in the plan.
- Pan/zoom on deck switch keeps today's behavior (Q8).
- Vertical spacing between stacked decks (screen-space gap in iso), tuned in UAT.
- Exact ghost opacity values for ±1 and ±2 (D-02).
- Whether any fog or visibility rule differs for decks above vs below. Default is symmetric.
- Payload and data-loading shape for adjacent decks (D-08), subject to the no-leak rule.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope and prior decisions
- `.planning/ROADMAP.md` (Phase 35 entry): goal, success criteria and open questions
  (alignment, spacing, fog, mobile), all resolved above.
- `.planning/phases/34-gm-controlled-projection-and-iso-rotation/34-CONTEXT.md`: broadcast
  view ownership (D-01), deck switch keeps view (D-10), fade/cut rules (D-08, D-13), mid-drag
  cancel (D-18), editor local mode (D-04, D-17).
- `.planning/phases/34-gm-controlled-projection-and-iso-rotation/34-UI-SPEC.md`: map overlay
  controls and fade timing.
- `.planning/REQUIREMENTS.md` (ISO-01, ISO-04..06): iso projection and broadcast view
  requirements this phase builds on.

### Data format
- `docs/schemas/schema-encounters.md`: deck entry fields (`level` sort key, `rotation`, deck
  `hull` add-alongside), `default_view`, pitfall P3. No change is expected this phase (D-14).
  If one turns out to be needed, the CLAUDE.md Schema Sync rule applies.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/domain/encounter/EncounterMapRenderer.tsx`: single renderer for all mounts.
  Rooms, walls and hull layers come from `renderer/RoomsLayer.tsx` and `hull/hullNormalizer.ts`.
  Ghost decks can reuse these layers with markers turned off.
- `src/components/domain/encounter/geometry/` (`gridProjection.ts`, `mapView.ts`,
  `viewOrientation.ts`): the iso projection and rotation seam. Stacking is a per-deck vertical
  screen offset on top of it.
- `src/components/domain/encounter/useOrientationTransition.ts` and `viewTransition.ts`: GSAP
  fade/cut planning, reduced-motion and quick-press settling. This is the pattern for the deck
  transition.
- `src/components/gm/views/useLocationMapBundle.ts`: GM map/manifest/all-decks loading bound to
  location slug (Phase 34-07). It already fetches the all-decks listing.

### Established Patterns
- View state is GM-owned in `core/active_view_store.py` and delivered over the active-view/SSE
  path. The active deck is `encounter_deck_id` / `encounter_level`, switched via
  `api/gm/encounter/switch-level/` (`core/views/encounter.py`, `core/encounter_state.py`
  `switch_level`).
- Room reveal is a flat `encounter_room_visibility` map (`room_id → bool`). The researcher
  should check that room ids don't collide across decks before applying it to ghost decks.
- Players receive one deck: `core/payload_builder.py` builds `manifest` + `current_deck` +
  `current_deck_id`.

### Integration Points
- `core/payload_builder.py` (player payload: adjacent-deck data, D-08 no-leak filtering).
- `src/components/domain/encounter/EncounterMapDisplay.tsx` (player multi-deck routing) and
  `src/components/gm/views/EncounterView.tsx` (GM map) pass stack data into the renderer.
- `src/hooks/usePanZoom.ts` (fed the svg's layout origin by the renderer since the Phase 34
  zoom fix): fit and RESET VIEW stay framed on the active deck (D-05). Any stack layout that
  changes the svg box or origin must keep the `contentOrigin` passed to `usePanZoom` in sync.

</code_context>

<specifics>
## Specific Ideas

- The stack should read as physical stacked slabs: each deck with its own faded hull, ghosts
  fading further with distance.
- Motion is "the stack slides", not "the camera moves". The new deck settles into the active
  slot.

</specifics>

<deferred>
## Deferred Ideas

- Clicking or tapping a ghost deck to switch to it (GM only). Rejected for this phase; ghosts
  stay inert.
- Per-deck `stack_offset` / `elevation` schema fields. Not needed now; revisit if a ship's
  decks don't line up.
- A reduced stack or animation mode for small screens. Revisit only if UAT shows performance
  problems.
- **Player hidden-room geometry exposure (pre-existing).** The full `current_deck` on the
  active-view stream, `ship_deck_all_decks`, and the unauthenticated `/api/encounter-map/<slug>/`
  and `/all-decks/` endpoints all send hidden-room geometry to players. Found by 35-RESEARCH;
  deferred by D-17. Belongs in its own backlog phase.

### Reviewed Todos (not folded)
- **Teach janus-skills to author deckplan default_view and deck rotation**
  (`2026-10-14-janus-skills-default-view-authoring.md`). Kept separate: different repo, and a
  small skills edit. It was unblocked by the Phase 34 merge to main on 2026-10-21.

</deferred>

---

*Phase: 35-stacked-deck-view-with-animated-transitions*
*Context gathered: 2026-10-21*
