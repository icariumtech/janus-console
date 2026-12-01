# Phase 36: Ladder and Elevator Shafts in Stacked Deck View - Context

**Gathered:** 2026-11-21
**Status:** Ready for planning

<domain>
## Phase Boundary

In the **iso stacked-deck view** (Phase 35), draw vertical **shaft columns** between decks
wherever ladder or elevator POIs are linked by an explicit `shaft:` id, in the style of an
exploded deck poster. The server normalizes POIs onto the ghost decks it sends (typed
`GhostDeck.poi`, with no hidden-room POI leak on the player path). A dedicated `ShaftLayer`
renders shafts in both directions, including on top of the active deck. Shaft semantics are
documented in `docs/schemas/schema-encounters.md`. Shaft data problems are reported by a repo
regression test, a server loader warning, and the deckplan map editor. The folded todo teaches
janus-skills to author `default_view`, deck `rotation` and the new `shaft:` field.

Not in this phase: clickable shafts or tooltips, top-down shaft markers, depth-correct
occlusion, shafts on the BRIDGE ship maps (Phase 35 D-21 keeps those single-deck), and fixing
the pre-existing player exposure on other endpoints (Phase 35 D-17).

Reference prototype: branch `scratch/35-ghost-depth-proto`, commit `41d7548` (throwaway; it
matches by icon + position, which this phase replaces with an explicit id).

</domain>

<decisions>
## Implementation Decisions

### Shaft matching (data model)
- **D-01:** Shafts are linked by an **explicit, optional POI field `shaft: <id>`** (e.g.
  `shaft: main_ladder`). POIs on different decks of a location that share the same `shaft`
  id form one shaft. There is no icon + position auto-matching (the prototype approach is
  dropped). — **Reversibility:** costly — this is a new published deckplan schema field, so
  the schema doc, the janus-skills sync, the editor and any authored data all depend on it.
- **D-02:** `shaft:` counts only on POIs whose icon is a **ladder or elevator** variant
  (`ladder`, `ladder top`, `ladder bottom`, `elevator`, `elevator to top`,
  `elevator to bottom`). **The icon sets the kind** (ladder vs elevator). On any other icon,
  `shaft:` is ignored and flagged (D-15). If one shaft id mixes ladder and elevator icons,
  that is flagged too. The top/bottom icon variants do not restrict direction.
- **D-03:** **Alignment: skip + warn.** If any stop of a shaft is more than **~1 grid cell**
  from the others, the shaft does not draw, and the problem is flagged (D-15). The exact
  tolerance is Claude's discretion (prototype used `SHAFT_MATCH_CELLS = 1`).
- **D-04:** **Pass-through.** A shaft id on decks 1 and 3 but not on deck 2 is one continuous
  column from deck 1 to deck 3, passing deck 2. Stops are the decks that carry the id, in
  `level` order. A shaft with only one stop draws nothing and is flagged.

### Which segments draw
- **D-05:** Draw **every shaft segment within the visible stack** (active deck plus up to ±2,
  Phase 35 D-01), including ghost↔ghost spans. Segments with an end on the **active deck
  draw at full strength**. Ghost↔ghost segments draw **faint, at ghost-level opacity**.
- **D-06:** The `ShaftLayer` renders **on top of the active deck's rooms**, in both
  directions (up and down), so columns are always fully visible. There is no depth-correct
  occlusion or masking.
- **D-07:** A shaft reaching past the drawn window is **clipped at the outermost drawn deck**:
  no stub and no hint of further decks.
  - **Amendment (user-approved 2026-11-21, 36-UI-SPEC Open Decision 2):** "no hint of further
    decks" is relaxed to option (a). The server sends a per-shaft continuation signal
    (`shaft_continuations`, computed from revealed stops only), and a shaft that continues past
    the window is drawn up to the plane of the outermost drawn deck, ending flat with no cap,
    no fade and no stub. The signal reveals only that a revealed stop exists further on, never
    where or on which deck. The decision ID is unchanged.
- **D-08:** **Shafts are inert** (like ghost decks, Phase 35 D-15): no hover, tooltip or
  click. The active deck's ladder/elevator POI keeps its existing icon and popup.

### Shaft look
- **D-09:** **Translucent column + caps** (prototype style). The column is a soft filled band
  (~30% opacity) about the width of the POI footprint, with solid iso **diamond caps** where
  it meets each stop deck. Exact widths and opacities are tuned in UAT.
  - **Amendment (user-approved 2026-11-21, 36-UI-SPEC Open Decision 1):** the cap at a stop on
    the **active** deck is an outline diamond, not a solid one, so a solid cap never hides the
    active ladder or elevator icon that D-08 keeps. Caps on ghost decks stay solid, as written.
    The decision ID is unchanged.
- **D-10:** **Colour by kind:** ladders **amber** (`COLORS.amberBright`), elevators **teal**
  (`COLORS.tealBright`). The two kinds share the same shape.
- **D-11:** **Ghost-deck ends show the cap only.** Ghost decks still show no POI icons, so
  Phase 35 D-03 holds. Only the active deck shows the real POI icon.
- **D-12:** **Pass-through decks get no marker.** The column is unbroken, with caps only at
  real stops.

### Fog, motion and mounts
- **D-13:** **Player fog: drop hidden stops server-side.** A shaft stop in a hidden room
  (visibility explicitly `false`, the Phase 35 D-18 rule) is **never sent** to players
  (D-08 no-leak, Phase 35). The shaft draws only between revealed stops. With fewer than 2
  revealed stops (in the sent window), nothing draws. The GM sees every stop. Ghost-deck
  POIs are sent typed and allowlisted (`GhostDeck.poi`), and only shaft-relevant fields go
  to players. — **Reversibility:** costly — this extends the player wire payload contract
  built in Phase 35.
  - **Clarification (plan revision 2026-11-21, no change to the decision):** "never sent to
    players" is read literally on the map payload. It covers the active deck as well as ghost
    decks: a shaft-bearing POI in a hidden room is withheld from the player's
    `location_data.map` `current_deck` (both the flattened `poi` list and the room-level `poi`
    list) and from every ghost deck, by the server. Other hidden-room POIs on `current_deck`
    stay under the Phase 35 D-17 deferral and are not touched. Whether a shaft draws for a
    player is decided from the revealed stops only, so a hidden stop (aligned or not,
    duplicated or positionless) cannot change the player payload. The GM-facing validation,
    the loader warning and the repo test still see every stop.
  - **Amendment under D-13 (user-approved 2026-11-22, plan revision round 2 owner rule, kept
    in round 3):** the same withholding also covers the `ship_deck_data.current_deck` and
    `ship_deck_all_decks` fields that every payload carries (what is sent, not what a view
    draws), but the flat `encounter_room_visibility` map is applied to those ship-deck fields
    only when the map's owner is the campaign ship's slug, or when its owner cannot be
    established (fail closed). The map has no location key, `api_switch_view` replaces it with
    the room ids of the newly selected encounter location, and 14 room ids are shared between
    repo deckplans (among them `bridge` and `corridor_3`), so a hidden flag belongs to the
    other location's room, not to the players' own ship. When another location owns the map,
    nothing is withheld from the ship-deck fields. Stated consequences, both accepted:
    1. Morrigan shaft stops that sit on room ids shared with another location are sent to
       players in the ship-deck fields during encounters at that other location, whatever that
       location hides.
    2. While a ship room is hidden during an encounter ON the ship, a ladder or elevator POI
       carrying `shaft` in that room is absent from the BRIDGE ship data until the room is
       revealed. POIs without `shaft` are unchanged.
    `location_data.map` fields (`current_deck`, `adjacent_decks`) keep the literal rule above
    and take no owner exception. The decision ID is unchanged.
  - **Clarification (gap closure 36-11, no change to the decision):** the owner of the flat
    map is now the explicit state key `encounter_visibility_owner_slug`, written by the view
    switch that replaces the map. The room-visibility POST (`set_room_visibility`) replaces
    the map without naming a location, so it clears the owner, and after one the ship-deck
    fields follow the posted map (owner unknown, fail closed) until the next location switch
    names an owner, which is stricter than accepted consequence 1 and never looser.
  - **Amendment under D-13 (user-approved 2026-11-23, public GM read paths):** the two
    unauthenticated encounter endpoints, `api_encounter_map_data` (single-deck map) and
    `api_encounter_all_decks` (all-decks listing), keep returning hidden-room shaft stops
    (with `shaft`, position and, on the listing, `room`). The GM tactical map needs them to dim
    hidden stops. This exposure is accepted under the Phase 35 D-17 deferral (threats T-36-07,
    T-36-21; test G7 pins the endpoint as unfiltered). D-13's "never sent to players" applies
    to the player SSE payload. Closing both public endpoints stays the deferred D-17 backlog item.
  - **Amendment under D-13 (user-approved 2026-11-24, post-execution UAT, gap closure):** the
    player view matches the GM view. If **at least one** of a shaft's stops is in a revealed
    room, the **whole shaft** is drawn for players: every stop, including stops in hidden rooms
    (user option A, not "only segments touching a revealed stop"). A shaft with no revealed
    stop draws nothing and sends nothing, as before. Validity (alignment, kinds, duplicates) is
    then judged over all the shaft's stops, the way the GM sees it. Colliding-room stops (D-22)
    are still dropped. A hidden-end stop sends only `shaft`, `icon` and `position`, never `room`,
    `label` or any other POI field. On the active deck it adds no POI icon and no popup. Only
    the shaft geometry shows it. A player is not dimmed: the hidden end draws like any other
    stop, **with its diamond cap**. The user will judge the cap in UAT and may drop it later.
    Accepted disclosure: players learn that a revealed shaft reaches a deck, and where. The
    hidden room itself stays fogged. This replaces the earlier "draws only between revealed
    stops / fewer than 2 revealed → nothing" rule for players. It also relaxes the
    `revealed_decks` gate used by the ghost stops and `shaft_continuations`.
    **Wire for the active deck (user-approved 2026-11-28, gap-closure planning):** the
    `current_deck` withholding is **not** relaxed. Shaft-bearing POIs of hidden rooms stay out
    of `location_data.map.current_deck`. The hidden active-deck ends travel instead in a new key
    `location_data.map.hidden_shaft_stops` (`[{shaft, icon, position}]`, only for shafts that
    are drawn, absent when empty). This is stricter than relaxing `current_deck`, and the
    client cannot draw a POI icon or popup for a hidden room by accident. Update T-36-01,
    T-36-06, T-36-18 and T-36-19 in 36-SECURITY.md to match. The ship-deck owner rule (WR-01, T-36-20) is a separate fix and still applies.
- **D-09 amendment (user-approved 2026-11-24, post-execution UAT, gap closure): the column
  fills into the floor.** The column is drawn as a solid iso prism through the stop cells,
  replacing UI-SPEC G2 and G3. Its vertical sides run to the cell diamond's left and right
  corners. At the lower stop, its outline follows that diamond's two lower edges to the
  bottom corner. At the upper stop, it follows the upper diamond's two upper edges to the top
  corner. So the column fills the whole floor cell at each end, instead of stopping at the
  active diamond's top corner or a ghost diamond's centre. The user accepts that the
  translucent fill covers the active stop's POI icon. Clicks still pass through (D-08), and
  the active outline cap still draws on top. The same shape applies to active and ghost ends
  (consistency default, since the user did not ask for a difference), and to clip columns at
  their real end. It must still stretch and move with the deck planes during the slide (D-14).
- **D-14:** **Shafts ride the stack** during the ~700ms iso deck-switch slide (Phase 35 D-09).
  Columns stretch and move with the deck planes they connect, and their full/faint emphasis
  cross-fades as the active deck changes. `prefers-reduced-motion` gives a cut, and rapid
  switches settle cleanly (Phase 35 D-13). **Top-down view shows no shafts**; this is an
  iso-only feature.
- **D-15:** **Shaft data problems are reported in three places:**
  1. A **repo regression test** over every repo deckplan, like the Phase 35 unique-room-id
     check.
  2. A **server-side loader warning** in the Django log, for live data.
  3. A **warning in the deckplan map editor** (Phase 29, `src/components/gm/views/deckplan/`)
     when a shaft POI is placed, moved or edited.

  The problems are: misaligned stops (D-03), `shaft:` on a non-ladder/elevator icon (D-02),
  mixed kinds (D-02), and a single-stop shaft (D-04).
- **D-16:** **Mounts.** Shafts appear wherever the Phase 35 stack appears: the GM tactical
  map and the player encounter terminal. The BRIDGE ship maps stay single-deck (Phase 35
  D-21).
- **D-23 (user-approved 2026-11-24, post-execution UAT, folded into gap closure): shafts
  larger than 1x1.** Example use: a vehicle elevator.
  - **Where the size lives.** An optional **top-level `shafts:` block** in `deckplan.yaml`,
    a sibling of `decks:`. It maps a shaft id to `{size: {w, h}}`, in grid cells. The user
    chose this over a per-stop field. Example:
    ```yaml
    shafts:
      cargo_lift:
        size: {w: 3, h: 2}
    decks:
    - id: cargo_deck
      level: 1
      rooms: [...]   # stop: {icon: elevator, shaft: cargo_lift, position: {x: 15, y: 8}}
    ```
  - **Shape.** Rectangles are allowed: `w` and `h` are independent. `w` runs along grid x,
    `h` along grid y, in each deck's own grid, so deck rotation applies as it does to rooms.
    A shaft with no entry, or with an unusable size, is drawn 1x1, so the size is opt-in and
    every existing deckplan is unchanged. A size needs finite positive numbers, non-boolean,
    with a sane upper cap on cells (planner picks the value, for DoS safety).
  - **Stops and reach are unchanged.** Each stop's `position` is the footprint centre. A shaft
    reaches exactly the decks that carry a stop with its id. D-04 pass-through still applies.
    The alignment tolerance (D-03) still compares stop centres.
  - **Drawing.** The D-09 prism amendment uses the footprint rectangle (projected
    corners) instead of the single cell diamond. That covers the column silhouette, the caps
    and the floor fill at each end.
  - **Validation (D-15).** New warnings: a `shafts:` entry with an unusable size, and a
    `shafts:` entry whose id has no stops. The warnings appear in all three places (repo test,
    loader log, editor strip). Python and TypeScript stay mirrored, and the shared golden
    vectors are extended.
  - **Wire.** The size for each shaft drawn for a player rides in the player payload (sizes
    only for shafts that are sent, no other fields). The GM path gets it from the all-decks
    listing or map bundle.
  - **Schema Sync.** Update `docs/schemas/schema-encounters.md` (the new block, an example and
    pitfalls), the loader, and the janus-skills deckplan skills that write or copy
    `deckplan.yaml`: keep the `shafts:` block verbatim. The campaign ship's existing 1x1
    shafts need no change.

### Claude's Discretion
- Exact misalignment tolerance (D-03), column width, cap size and the full/faint opacity
  values (D-09, D-05). Tune in UAT.
- The exact typed shape of `GhostDeck.poi` and which POI fields are sent to players beyond
  `shaft`, `icon` and `position` (a minimal allowlist is preferred).
- How the GM path gets ghost POIs (the all-decks bundle in `gmDeckStack.ts` /
  `useLocationMapBundle.ts`) versus the player payload.
- Whether shaft computation is a pure geometry module (like `geometry/deckStack.ts`).
  Recommended, so it can be unit-tested.
- How the editor warning is shown (inline, a list, or a badge), and whether the editor gets a
  `shaft` field input on POIs. Some way to set `shaft:` in the editor is expected if the
  editor edits POI fields today.
- Whether any repo deckplan (e.g. Morrigan or Demeter) gets authored shafts for UAT. The
  prototype added test-only ladder/elevator POIs to `data/campaign/ship/deckplan.yaml`.

### Folded Todos
- **Teach janus-skills to author deckplan default_view and deck rotation**
  (`2026-10-14-janus-skills-default-view-authoring.md`, folded 2026-11-21).
  - Originally: `janus-import-deckplan`, `janus-add-ship` and `janus-player-ship` never ask for
    or write `default_view` or deck `rotation`.
  - In this phase: update those skills in `../janus-skills/skills/` to optionally author
    `default_view` and deck `rotation` (per the todo), **and** the new `shaft:` id on
    ladder/elevator POIs that line up across decks.
  - Edit the skills directly. **Never** edit `janus-skills/resources/schema-*.md`; the sync
    workflow overwrites those from `docs/schemas/`.
  - Respect schema pitfall P3. Keep writing `unit_size: 30`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope and prior decisions
- `.planning/ROADMAP.md` (Phase 36 entry): goal, typed `GhostDeck.poi`, no hidden-room POI
  leak, `ShaftLayer`, schema doc.
- `.planning/phases/35-stacked-deck-view-with-animated-transitions/35-CONTEXT.md`: stack
  window (D-01), ghost opacity (D-02), ghosts have no POIs (D-03), player fog + no-leak
  (D-06, D-08, D-17, D-18), slide animation and motion rules (D-09–D-13), inert ghosts
  (D-15), encounter-only mounts (D-21), colliding room ids (D-22).
- `.planning/phases/34-gm-controlled-projection-and-iso-rotation/34-CONTEXT.md`: broadcast
  view ownership, fade/cut rules.
- Prototype: `git show 41d7548` on branch `scratch/35-ghost-depth-proto`. See
  `GhostDeckLayer.tsx` (`Shaft`, `shaftsFromPois`, `shaftsFromRooms`, `SHAFT_COLOUR`, the
  column + caps SVG) and `deckStack.ts` (`verticalClearance`). It is a visual reference
  only; its matching approach is superseded by D-01.

### Data format (Schema Sync applies)
- `docs/schemas/schema-encounters.md`: POI icon list (ladder/elevator variants around
  line 252) and deck fields. Add the `shaft:` field, its semantics (D-01–D-04, D-13) and new
  pitfalls in the same commit as the loader/schema change (CLAUDE.md Schema Sync rule).
- `CLAUDE.md` § Schema Sync: the docs/schemas → janus-skills sync rule.

### Folded todo
- `.planning/todos/pending/2026-10-14-janus-skills-default-view-authoring.md`.
- `../janus-skills/skills/janus-import-deckplan/SKILL.md`,
  `../janus-skills/skills/janus-add-ship/SKILL.md`,
  `../janus-skills/skills/janus-player-ship/SKILL.md`.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `core/encounter_utils.py`: `normalize_deck_poi` (backend POI positioning; room-centre
  fallback), `ghost_room` and `ghost_hull` (the ghost allowlist builders). Ghost POI
  normalization belongs here.
- `core/payload_builder.py` (around line 179): the Phase 35 ghost-deck builder for the player
  payload, fog-filtered and allowlisted. Extend it with `poi`, filtered per D-13.
- `src/types/encounterMap.ts`: `GhostDeck` / `GhostRoom` (around line 231). Add typed
  `GhostDeck.poi`.
- `src/components/domain/encounter/renderer/GhostDeckLayer.tsx` and `geometry/deckStack.ts`:
  stack slots, `slotOffsetY`, `ghostOpacity`. The `ShaftLayer` needs the same slot offsets.
- `src/components/domain/encounter/EncounterMapRenderer.tsx`: stack layering and the slide
  timeline (Phase 35 plans 07–09). The `ShaftLayer` mounts above the active deck and must ride
  the same GSAP motion.
- `src/components/gm/views/gmDeckStack.ts` and `useLocationMapBundle.ts`: GM all-decks bundle
  into `deckStack`.
- `src/components/gm/views/deckplan/` (`useDeckplanModel.ts`, `deckplanYamlEdits.ts`,
  `DeckplanPreviewPane.tsx`): the map editor for the D-15 warnings and `shaft:` editing.

### Established Patterns
- Player no-leak: the server filters with the `visibility.get(id) is False` → excluded
  rule; the client mirrors it with `roomVisibility[id] !== false`.
- Repo-wide data integrity tests: `core/tests/test_deckplan_data` (Phase 35 unique room ids).
  Add the shaft checks alongside.
- Verify commands proven in Phase 35:
  - `.venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_deckplan_passthrough`
  - `pnpm exec vitest run src/components/domain/encounter`
  - `pnpm run typecheck`

### Integration Points
- Server: `encounter_utils` → `payload_builder` (player) and the all-decks endpoint
  (`core/views/encounter.py`, GM).
- Client: `deckStack` input → `EncounterMapRenderer` → new `ShaftLayer`.
- Editor: deckplan model → warning surface.
- External: the janus-skills repo (folded todo).

</code_context>

<specifics>
## Specific Ideas

- The look is an "exploded deck poster": stacked slabs joined by coloured trunks.
- Shafts are amber for ladders and teal for elevators, matching the prototype's look.
- Active-deck shafts should read strongly; ghost↔ghost shafts are context only.

</specifics>

<deferred>
## Deferred Ideas

- Shaft tooltips or tap-to-switch-deck. Rejected; shafts stay inert (D-08).
- Up/down badges on shaft POIs in top-down view. Rejected (D-14).
- Depth-correct occlusion of shafts by deck floors. Rejected (D-06).
- Pre-existing player hidden-room exposure on other endpoints (Phase 35 D-17). This is still
  a backlog item. Since 2026-11-23 it also covers hidden-room shaft stops on the public map
  and all-decks endpoints (see the D-13 amendment).

</deferred>

---

*Phase: 36-ladder-and-elevator-shafts-in-stacked-deck-view*
*Context gathered: 2026-11-21*
