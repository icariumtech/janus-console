# Phase 35: Stacked Deck View with Animated Transitions - Research

**Researched:** 2026-10-21
**Domain:** Django SSE payload + React 19 SVG encounter renderer (iso projection) + GSAP deck-switch animation
**Confidence:** HIGH for codebase facts (read this session); MEDIUM for GSAP-on-SVG-`<g>` behavior (needs UAT on a phone)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

## Implementation Decisions

### Ghost deck appearance
- **D-01:** Stack depth: show **up to 2 decks above and up to 2 below** the active deck in `level` order (only decks that exist; current ships have at most 2 decks).
- **D-02:** Opacity **falls off with distance**: the ±1 deck is clearly visible as a faded layer and ±2 is fainter. Exact values are Claude's discretion and get tuned in UAT. The active deck stays fully opaque.
- **D-03:** A ghost deck renders **room floors and walls plus its hull** only. **No** doors, POIs, tokens, labels, vents or detail markers on ghosts.
- **D-04:** **Hull on every deck**: each ghost deck draws its own faded copy of the shared location hull, plus any deck-specific hull parts, so the ship reads as stacked slabs.
- **D-05:** Fit-to-view and RESET VIEW **frame the active deck only**, the same as today. Ghost decks may extend past the edges.

### Fog-of-war on ghost decks
- **D-06:** **Player terminal:** ghost decks show **revealed rooms only**, the same rule as the active deck. Hidden rooms never render on a ghost, so stacking cannot leak the layout. The faded hull (D-04) still shows.
- **D-07:** **GM map:** ghost decks treat hidden rooms **the same way as the active GM deck** (hidden rooms dimmed as today), at ghost opacity.
- **D-08:** This requires sending the data for adjacent decks (±2) to clients. Today the player payload has only `current_deck`. Hidden-room geometry must **not** be sent to players: filter server-side or send only what the D-06 rule allows. The exact payload shape is for research and planning.

### Deck-switch animation
- **D-09:** **Iso: the whole stack slides** vertically so the new deck lands in the active position. The old active deck slides away and fades down to ghost opacity while the new deck fades up to fully opaque. The camera does not pan.
- **D-10:** Duration about **700ms**, using GSAP (the project's animation library; the Phase 34 `useOrientationTransition` pattern).
- **D-11:** **Players see the same animation** as the GM. The GM map mirrors players (Phase 34 D-01).
- **D-12:** **Top-down deck switch: quick fade** (fade out → swap deck → fade in), matching the Phase 34 rotation fade (150–250ms). Today it is an instant cut.
- **D-13:** Carried forward from Phase 34:
  - `prefers-reduced-motion` turns the animation into a cut.
  - Rapid repeated switches settle on the final deck with no stuck opacity.
  - Projection and rotation changes keep their Phase 34 behavior (rotation fades the map; a projection or location change cuts) and now apply to the whole stack.
  - A deck switch keeps projection and rotation (Phase 34 D-10).

### Alignment, interaction & performance
- **D-14:** Decks stack on the **shared location grid as drawn**. **No schema change**: no per-deck offset or elevation field. Misaligned decks are fixed in the drawing.
- **D-15:** **Ghost decks are inert.** Only the active deck receives pointer input (rooms, doors, tokens, POIs, hit-testing). Deck switching stays on the existing level and deck controls.
- **D-16:** **Same behavior on every device.** There is no reduced mobile mode; UAT checks smoothness on a phone. Add a fallback only if it is actually slow.

### Claude's Discretion
- Vertical spacing between stacked decks (screen-space gap in iso), tuned in UAT.
- Exact ghost opacity values for ±1 and ±2 (D-02).
- Whether any fog or visibility rule differs for decks above vs below. Default is symmetric.
- Payload and data-loading shape for adjacent decks (D-08), subject to the no-leak rule.

### Deferred Ideas (OUT OF SCOPE)
- Clicking or tapping a ghost deck to switch to it (GM only). Rejected for this phase; ghosts stay inert.
- Per-deck `stack_offset` / `elevation` schema fields. Not needed now; revisit if a ship's decks don't line up.
- A reduced stack or animation mode for small screens. Revisit only if UAT shows performance problems.
- Reviewed todo, not folded: **Teach janus-skills to author deckplan default_view and deck rotation** (`2026-10-14-janus-skills-default-view-authoring.md`).
</user_constraints>

<phase_requirements>
## Phase Requirements

No REQ-IDs are mapped to Phase 35 (ROADMAP shows "TBD"). The planner should treat **D-01..D-16** as the requirement set. Research support per decision is in the Validation Architecture table.

| ID | Description | Research Support |
|----|-------------|------------------|
| D-01..D-05 | Ghost layers, depth, appearance, hull, framing | Architecture Patterns 2-3; Pitfalls P4, P8, P13 |
| D-06..D-08 | Fog on ghosts, GM dimming, no hidden geometry to players | Architecture Pattern 1; Pitfalls P1-P3; Open Questions Q1-Q2 |
| D-09..D-13 | Stack slide, fade, reduced motion, rapid settle, Phase 34 interaction | Architecture Pattern 4; Pitfalls P6, P9-P11 |
| D-14..D-16 | Shared grid, inert ghosts, mobile performance | Architecture Patterns 2, 4; Pitfalls P4, P7 |
</phase_requirements>

## Summary

Phase 35 has three separable workstreams: (1) server-side selection and fog-filtering of up to four adjacent decks for the player payload, (2) renderer work that draws inert ghost layers inside the existing SVG with a per-level vertical offset, and (3) a deck-switch transition controller in GSAP that mirrors the Phase 34 fade/cut planner. The renderer work is mostly additive. The hard part is data and privacy.

**Four findings change how the plan should be shaped.**

1. **Room visibility is a flat `room_id` map, and two decks in the real data share ids.** `data/ships/demeter/deckplan.yaml` has `vac_suits` on both `deck_b` (line 262) and `deck_a` (line 762), and `reactor` on both (lines 298 and 800). A scripted parse also found `corridor_2`, `corridor_3` and `corridor_4` colliding. Ghost fog rules keyed by room id will show or hide the wrong room on the other deck. This must be decided before the ghost data path is written.

2. **The client's "revealed" rule is actually "not explicitly hidden".** `isRoomVisible` returns `roomVisibility[roomId] !== false`, so a missing key is visible. The server default is `{}`. The server-side ghost filter must use the same rule (hidden iff the value is `false`), or ghosts will disagree with the active deck. CONTEXT's word "revealed" should be read with that meaning.

3. **Hidden-room geometry already reaches players today.** The public SSE stream and the public `get-active-view` endpoint send the full `current_deck` (every room, hidden or not) and, for the campaign ship, `ship_deck_all_decks` (every deck's rooms). Hiding is done in the browser only. The `/api/encounter-map/<slug>/` and `/all-decks/` endpoints are also unauthenticated. D-08 cannot be met by filtering only the new ghost data; the existing channels leak the same geometry. This is a scope decision for the user (Open Question Q1).

4. **The GM listing has no ghost render fields.** The all-decks response carries only `id`, `name`, `level` and `rooms` per deck. Ghosts need each deck's `rotation` (iso azimuth folds it in; `somnus` `main_deck` has `rotation: 90`), `unit_size`, and deck-specific `hull`. The GM bundle must be extended for ghosts, and that extension is GM-only and not leak-sensitive.

**Primary recommendation:** Build a pure, vitest-covered stack model (`stackLayers`, `ghostOpacity`, `planDeckSwitch`) and a server-side `select_adjacent_decks` plus allowlist-based ghost room projection. Render ghosts as one keyed `<g>` per deck inside the existing `<svg>`, with pointer events off and no interactive children. Drive the slide and fade with one GSAP timeline that owns `transform` and `opacity` on the layer groups, and fold deck switching into the same single-owner transition controller that already handles rotation fades. Resolve the room-id collision rule and the scope of the existing leak before writing code.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Choose which ±2 decks are stacked (level order) | API / Backend | Browser / Client (stack model) | Server owns the deck list and the level sort; client re-derives slots for layout so the rule is testable without a server |
| Fog filter for ghost rooms (no hidden geometry to players) | API / Backend | — | Security boundary; the client must never receive hidden geometry it is only hiding |
| Ghost geometry projection (own rotation, unit_size) | Browser / Client | — | Projection seam lives in `geometry/` (`buildProjection`, `isoProjection`) |
| Vertical stack offset and per-distance opacity | Browser / Client | — | Screen-space layout on top of the projection; no schema field (D-14) |
| Inert hit-testing (only active deck interactive) | Browser / Client | — | SVG `pointer-events` and handler attachment in the renderer |
| Deck-switch animation (slide / fade / cut) | Browser / Client | — | GSAP timeline; pure plan in `viewTransition.ts` |
| Public access to map and all-decks endpoints | API / Backend | — | Existing endpoints have no `@login_required`; any change is server-side |
| GM-only extra deck fields (rotation, hull, unit_size) | API / Backend | Browser / Client (GM bundle) | Extend `api_encounter_all_decks` response; GM bundle consumes it |

## Standard Stack

No new libraries are needed. Everything Phase 35 requires is already in the project.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| gsap | ^3.14.2 | Deck-switch slide and fade timeline | Project animation library; `useOrientationTransition` already uses it (D-10). Source: `package.json:37` `"gsap": "^3.14.2",` [VERIFIED: package.json:36-41 read this session] |
| react | ^19.2.3 | Renderer components | `package.json:40` `"react": "^19.2.3",` [VERIFIED: package.json:36-41 read this session] |
| vitest | 2.1.9 (installed) | Frontend unit tests | `pnpm test` = `vitest run` [VERIFIED: `node_modules/.bin/vitest --version` = `vitest/2.1.9 linux-x64 node-v24.19.0`, this session] |
| Django | 5.2.7 | Backend payload and tests | [CITED: CLAUDE.md "Technical Stack"] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| jsdom | ^25.0.1 | Vitest DOM environment | Renderer component tests (existing `EncounterMapRenderer.viewControls.test.tsx` pattern; read that file's imports before writing new tests) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| GSAP timeline on layer `<g>` refs | CSS transitions on `transform`/`opacity` | Rejected by D-10. Would also need a second mechanism for the cut/kill/settle rules that Phase 34 already built in GSAP. |
| GSAP tween on a numeric proxy with `onUpdate` → React `setState` | Per-frame React re-render | Re-renders every room on each frame; poor on phones (D-16). Tween DOM refs directly. |
| Per-deck projection (own rotation) for ghosts | Projecting ghosts with the active deck's view | See Open Question Q4. Own-rotation matches how the deck looks when it becomes active. |

**Installation:** none.

**Version verification:** `gsap` and `react` versions are from `package.json` (read this session). No registry lookup was needed because nothing new is installed. The prompt's `research-plan` seam was not invoked: the `config` flags in `.planning/config.json` are all `false` for external search providers.

## Package Legitimacy Audit

No external packages are recommended by this research. Every library named above is already a dependency. The planner should not add a new one for this phase (for example, a separate "transition" or "pan-zoom" library); if one is proposed, the legitimacy gate must run before it is approved.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| (none new) | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### Pattern 1: Server-side adjacent-deck payload with allowlist fog filter

**What:** Add an `adjacent_decks` list to `location_data.map` (player and GM-broadcast path) and to the `ship_deck_*` path if thumbnails need it. Each entry is a ghost-only projection of a neighbouring deck.

**Selection (D-01):** sort by `level`, find the active index, take up to two on each side. Slots are index-based, not level-difference-based, so a gap in level numbers still produces adjacent decks. [ASSUMED: design sketch; no such function exists yet]

```python
# [ASSUMED] design sketch for core/ (new helper; not existing code)
def select_adjacent_decks(decks, active_deck_id, radius=2):
    ordered = sorted(decks, key=lambda d: d.get('level', 0))
    idx = next((i for i, d in enumerate(ordered) if d['id'] == active_deck_id), None)
    if idx is None:
        return []
    return ordered[max(0, idx - radius):idx] + ordered[idx + 1:idx + 1 + radius]
```

**Fog rule (D-06 / D-08):** mirror the client predicate exactly. The client code reads `return roomVisibility[roomId] !== false;` (`src/components/domain/encounter/EncounterMapRenderer.tsx:446`, read this session). The server equivalent is `visibility.get(room_id) is False`.

**Allowlist, not denylist:** a ghost room should carry only the fields floors, walls and hull need (id, shape/polygon fields, holes). Denylisting `doors`, `poi`, `details`, `vents`, `tokens` would leak any future field that is added to rooms. D-03 also excludes room `details` (DET-01 interior linework), so ghosts must not inherit them.

**Ghost deck fields:** `id`, `name`, `level`, `rotation`, `unit_size`, deck `hull`, and the filtered `rooms`. Do not include `doors`, `poi`, `vents`, `details`, `labels`.

### Pattern 2: Ghost layers inside the existing SVG, one keyed `<g>` per deck

**What:** In `EncounterMapRenderer.tsx`, render each stacked neighbour as `<g key={deckId} data-ghost-deck={deckId} pointerEvents="none">` before the active layer in the same `<svg>`. The active deck keeps the existing `RoomsLayer` path unchanged.

**Why one SVG:** `usePanZoom` receives `contentOrigin` from the oversized svg box (`EncounterMapRenderer.tsx:264-267`). Ghosts inside the same svg share the pan/zoom transform for free and keep `contentOrigin` unchanged (D-05).

**Vertical offset:** apply `translate(0, slot * gap)` in SVG units, where `gap` is derived from the **active** view's `unitSize` (so every stacked slab uses the same spacing even when ghost `unit_size` differs). The per-deck geometry comes from `buildProjection(displayed.projection, displayed.rotationOffset, ghost.unit_size ?? 40, ghost.rotation ?? 0)`. The `?? 40` default mirrors the existing `const unitSize = mapData.unit_size ?? 40;` (`EncounterMapRenderer.tsx`, seen in a sed read this session; the adjacent comment at line 269 reads "default 40 if YAML omits it").

**Iso only:** top-down shows only the active deck (D-05, CONTEXT domain). Ghost layers are not mounted under `displayed.projection === 'top-down'`.

### Pattern 3: Inert ghost layer

Do not reuse `RoomsLayer` unchanged for ghosts. `RoomsLayer` attaches `onPointerDown`, `onPointerUp`, `onContextMenu` to every floor, wall and hit shape, and sets `pointerEvents="all"` on several hit shapes (`renderer/RoomsLayer.tsx`, lines 137-149 and 216-229 pattern). Those explicit `"all"` values override an inherited `pointer-events: none` on a parent `<g>`. Two safe options:

- **Preferred:** a `GhostDeckLayer` component that draws only hull fill/outline (via `hullPathD`, `mergeHulls`), floor polygons and wall edges (via existing `roomGeometry.ts` helpers `roomChamferedPolygon` and `roomWallEdges`) with no handlers and no labels.
- **Alternative:** add a `variant: 'ghost'` prop to `RoomsLayer` that skips hit shapes, labels, handlers and `useRoomRevealAnimations` entries.

Either way, ghosts must mount **no** `DoorsLayer`, `PoiLayer`, `TokenLayer`, `VentTogglePopup` or `DetailsLayer` (D-03, D-15).

### Pattern 4: One transition controller that owns the fade target

**What:** Extend the view snapshot used by `useOrientationTransition` with `deckId`, or add a sibling hook that shares one timeline owner. The current hook's dependency list is `[requested.projection, requested.rotationOffset, requested.locationKey]` (`src/components/domain/encounter/useOrientationTransition.ts:100`, read this session), so a deck change does not trigger it today.

**Plan function (pure, vitest):** add `planDeckSwitch(prev, next, displayed, reducedMotion)` to `viewTransition.ts` returning one of:
- `none`: same deck, projection and offset.
- `cut`: projection or location changed, or reduced motion is on. Kill timeline; `gsap.set` final values; no fade.
- `stack` (iso): one GSAP timeline, duration 0.7 (D-10), tween `y` and `opacity` on every layer `<g>` from its previous slot to its new slot. Entering layers start at opacity 0. Leaving layers tween out, then unmount.
- `fade` (top-down): reuse `FADE_OUT_SECONDS` and `FADE_IN_SECONDS` from `viewTransition.ts` (both `0.2`, read this session at lines 22-23), with the swap at snap time (D-12).

**Displayed deck lags requested deck:** mirror the existing `displayed` vs `requested` split. Update the displayed deck id only when that deck's geometry is present. For the GM this matters because the active deck's full map (doors, POIs, vents) comes from a separate `getMapData` fetch in `useLocationMapBundle` (`src/components/gm/views/useLocationMapBundle.ts:137`, read this session: deps `[locationSlug, enabled, currentDeckId]`). For players, the new deck arrives in the same SSE payload, so there is no lag.

### Pattern 5: Animate DOM refs, not React state

Set `transform` and `opacity` on layer refs from the timeline. React must not set either on those `<g>` elements after mount. This is the same rule `useOrientationTransition` states for the fade target ("GSAP exclusively owns the fade target's inline opacity"). Set the initial slot values in a layout effect keyed on deck ids, and let GSAP own them from then on.

### System Data Flow

```
GM switch-level POST (core/views/encounter.py: api_encounter_switch_level)
  -> encounter_state.switch_level -> sync_state -> broadcaster
  -> SSE /api/active-view/stream/ (public) -> payload_builder.build()
       location_data.map { current_deck, [NEW] adjacent_decks (fog-filtered) }
  -> EncounterMapDisplay (player) -> EncounterMapRenderer
        stackLayers(decks, active) -> [ghost <g> x <=4 (iso only, inert)] + [active RoomsLayer...]
        useStackTransition (single GSAP owner) <- planDeckSwitch(prev, next)

GM: useLocationMapBundle (all-decks + map, slug-bound)
  -> EncounterView -> EncounterMapRenderer (broadcast control)
        ghosts from bundle.allDecks (+ NEW rotation/hull/unit_size fields)
```

### Anti-Patterns to Avoid
- **Per-room opacity for ghosts:** tweening opacity on every room conflicts with the GM dim (0.25) and reveal animation. Put opacity on the deck `<g>` wrapper.
- **Recomputing the svg bbox with ghosts:** `view.bbox(mapData.rooms, ...)` must stay active-deck only (D-05). Including ghosts would change `contentOrigin` and the fit.
- **Second opacity owner on `fadeRef`:** the Phase 34 rotation fade already tweens `encounter-map-renderer__fade`. A top-down deck fade on the same element needs the same single-owner rule, or the two timelines will fight.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Iso vertical offset / azimuth | Own trig for stacked slabs | `isoProjection` / `buildProjection` (`geometry/gridProjection.ts`, `geometry/viewOrientation.ts`) and an SVG `translate` | Keeps true 30° axes (Phase 34 ISO-05) |
| Hull merging for ghosts | New merge function | `mergeHulls(hullProp, deck.hull)` (`hull/hullNormalizer.ts`) | Dedupes by reference, so passing the manifest hull once is safe |
| Visibility predicate (server) | A new rule | Mirror `roomVisibility[roomId] !== false` exactly | Ghosts must agree with the active deck |
| Animation scheduling | `requestAnimationFrame` loop | GSAP timeline (existing dependency) | D-10; avoids RAF competition noted in REQUIREMENTS.md out-of-scope list |
| Pan/zoom | New pan/zoom | `usePanZoom` unchanged | Ghosts ride the same svg transform |
| Room outline geometry | New polygon code | `roomChamferedPolygon`, `roomWallEdges` (`geometry/roomGeometry.ts`) | Same shape rules as the active deck |

**Key insight:** every projection, hull and visibility rule Phase 35 needs already exists as a function. The new code is selection, a payload field, one layer component and one plan function.

## Common Pitfalls

### P1: "Revealed" versus "not hidden" (default-visible)
**What goes wrong:** a server filter written as "include only `visibility.get(id) is True`" hides every room on a fresh campaign, because the default `{}` means visible on the client.
**Why it happens:** `encounter_room_visibility` starts as `{}` (`core/active_view_store.py:30`, read this session), and the client returns visible for missing keys (`EncounterMapRenderer.tsx:446`).
**How to avoid:** use `visibility.get(id) is False` on the server. Add a parity test against a fixture that includes a missing key.
**Warning signs:** ghosts render empty on a fresh session; active deck and ghost disagree.

### P2: Room-id collisions across decks
**What goes wrong:** the flat visibility map cannot tell `vac_suits` on `deck_a` from `vac_suits` on `deck_b`. If the GM reveals one, the other shows on a ghost. This is a leak of hidden geometry (D-06).
**Why it happens:** `toggle_room(room_id)` and `api_encounter_toggle_room` take only a room id (`core/encounter_state.py:36`, `core/views/encounter.py:35-53`). The existing active-deck behavior already conflates the two rooms when the GM switches decks, so this is a pre-existing bug the ghosts make visible.
**Real collisions:** `vac_suits` (`data/ships/demeter/deckplan.yaml` line 262 on `deck_b`, line 762 on `deck_a`, both read this session); `reactor` (lines 298 and 800, read this session). `corridor_2`, `corridor_3` and `corridor_4` also collide per a scripted parse [ASSUMED until Read-confirmed].
**How to avoid:** see Open Question Q2. Minimum safe option for this phase: a ghost room renders only if its id is unique across the location's decks **and** `visibility.get(id) is not False`.
**Warning signs:** a ghost room appears on a deck where the GM has not revealed it.

### P3: Pre-existing hidden-geometry exposure
**What goes wrong:** adding filtered ghost data while `current_deck` and `ship_deck_all_decks` still ship in full gives a false sense of security.
**Evidence:**
- `core/payload_builder.py:174` sends `normalize_deck_poi(current_deck)` (all rooms) inside `location_data.map` (read this session).
- `core/payload_builder.py:73-76` sends every campaign-ship deck in `ship_deck_all_decks` (read this session). The player StatusSection uses it to switch decks (`src/components/domain/dashboard/sections/StatusSection.tsx:107-112`, read this session).
- `api_active_view_stream` and `get_active_view_json` are documented as "Public endpoint - no login required" (`core/views/active_view.py:55-59` and `:84-89`, read this session).
- `api_encounter_map_data` and `api_encounter_all_decks` have no decorator above their `def` lines (`core/views/encounter.py:397` and `:467`; read via sed this session).
- The client hides rooms in `RoomsLayer` by returning null (`renderer/RoomsLayer.tsx:52`, read this session), so the geometry is still in the browser.
**How to avoid:** see Open Question Q1. At minimum, the new ghost payload must be built server-side from the allowlist in Pattern 1. Research recommends filtering `current_deck` the same way, since D-08's intent (no hidden geometry to players) cannot be met otherwise.
**Warning signs:** a player can read hidden room polygons in the SSE JSON in browser devtools.

### P4: Ghost hit-testing leaks through explicit `pointer-events`
**What goes wrong:** `pointer-events: none` on a ghost wrapper does not stop children that set `pointerEvents="all"` or attach handlers.
**Why it happens:** SVG `pointer-events` is inherited but overridden by an explicit value on a child (`RoomsLayer.tsx` sets `pointerEvents="all"` on several hit shapes).
**How to avoid:** Pattern 3 (no hit shapes, no handlers in the ghost layer). Add a vitest assertion that `[data-ghost-deck] [pointer-events="all"]` and `[data-ghost-deck] [onpointerdown]` are absent.
**Warning signs:** clicking a ghost room opens the room context menu or GM toggle.

### P5: React keys and DOM ids across stacked decks
**What goes wrong:** `RoomsLayer` uses `key={room.id}` (`RoomsLayer.tsx` line 125). Two decks in one parent with the same room ids produce React key warnings and, when reconciled, may reuse the wrong DOM node.
**How to avoid:** wrap each deck in its own keyed `<g key={deckId}>`. Keys are scoped per parent, so per-deck `room.id` keys are then safe. Do not add `id` attributes inside ghost layers; `TokenLayer` uses `id={id}` (`TokenLayer.tsx:362`) and `document.querySelector('.encounter-map__token-layer')` (`TokenLayer.tsx:129`), so duplicated DOM ids would also break token code.

### P6: React overwrites GSAP-owned transform or opacity
**What goes wrong:** if the layer `<g>` carries `transform={...}` or `opacity={...}` props, every React re-render resets them mid-tween.
**Why it happens:** React sets attributes on every render where the prop changes.
**How to avoid:** Pattern 5. GSAP writes `transform` on SVG elements through the `transform` attribute [CITED: https://gsap.com/resources/svg/ via search summary]. Do not call `clearProps: 'transform'` on layer groups that React also positions. `clearProps` removes the whole transform attribute. The existing hook clears only `opacity` (`useOrientationTransition.ts:70`, `:93`).

### P7: Pan/zoom state re-renders every layer
**What goes wrong:** `usePanZoom` stores `viewState` in the renderer (`EncounterMapRenderer.tsx:264`). Every pointer move re-renders the renderer, so every `RoomsLayer` and ghost layer re-renders.
**How to avoid:** wrap ghost layers in `React.memo` with stable props (`view` is already memoized via `useMemo` on `projection`, `EncounterMapRenderer.tsx:301-305`; memoize per-ghost `view` and the ghost room list by deck id and projection). Keep the GSAP tween off React state (Pattern 5).
**Performance context (D-16):** real data has at most two decks per ship (demeter: `deck_b` 15 rooms, `deck_a` 55 rooms; patrol gunboat and campaign ship: 9+ rooms per deck). The worst real case is one ghost of about 55 rooms. The "up to 5 decks" in D-16 is a theoretical ceiling.

### P8: SVG box clipping for ghosts that extend past the edge
**What goes wrong:** inline SVG clips to its viewport by default. Ghosts beyond the oversized svg box (`GRID_MARGIN_MULTIPLIER = 4`, `EncounterMapRenderer.tsx:198`, read this session) would be cut off.
**How to avoid:** the 4x margin probably covers ±1 offset at real ship sizes; verify in UAT. Fallback: `overflow="visible"` on the `<svg>`. The container also has `overflow: 'hidden'` (`EncounterMapRenderer.tsx` render block), which still clips at the container edge, which is acceptable per D-05.

### P9: Two timelines fighting over the same opacity target
**What goes wrong:** a rotation fade (`fadeRef`, `useOrientationTransition`) and a top-down deck fade both write `opacity` on the wrapper. The second `tl.to` lands on top of the first and can leave the map at a partial opacity.
**How to avoid:** one controller owns `fadeRef`. Its cut and new-change branches kill the previous timeline (`useOrientationTransition.ts:64`, `timelineRef.current?.kill()`), and it should keep doing so for deck changes.

### P10: Projection or rotation change during a stack tween
**What goes wrong:** the snap (projection or offset change) re-projects every layer while a slide is in flight; the layers jump.
**How to avoid:** a projection, offset or location change kills the stack timeline and sets final values before the new projection is applied, the same way the cut branch does.

### P11: Rapid switching
**What goes wrong:** interrupted tweens leave `opacity` between values (the "stuck opacity" case in D-13).
**How to avoid:** on every new deck change, kill the timeline, then plan from the **displayed** slot positions (read from the refs or from `displayed`), not from the last requested deck. Finish with `gsap.set` to the final slots.

### P12: GM geometry arrives after the switch
**What goes wrong:** GM `currentDeckMapData` is fetched after `encounter_deck_id` changes. A stack tween started on the new slot can animate an empty or old layer.
**How to avoid:** start the active-slot tween when the new active deck's geometry commits (the same commit point `useLocationMapBundle` uses for `setBundle`). Ghost geometry is already in `allDecks`.

### P13: Hull on ghosts
**What goes wrong:** `mergeHulls` dedupes by reference identity (`hull/hullNormalizer.ts`, documented in `EncounterMapRenderer.tsx:231-236`). Copying the manifest hull into a new object per ghost defeats dedupe and double-draws the shared hull.
**How to avoid:** pass the manifest hull object by reference to each ghost, and `mergeHulls(manifestHull, ghost.hull)`.

### P14: Stack direction versus naming
**What goes wrong:** the campaign ship names level 2 "Lower Deck". Equating "higher level" with "higher on screen" puts the lower deck above the main deck.
**Evidence:** `data/campaign/ship/deckplan.yaml` line 168 is `level: 2` for `lower_deck` (read this session). `demeter` `deck_b` is `level: 1` and `deck_a` is `level: 2` (read this session).
**How to avoid:** see Open Question Q3. Make the sign of the slot offset a single constant so it can be flipped after UAT.

### P15: Scope boundary with REQUIREMENTS.md
REQUIREMENTS.md lists "Animated isometric transitions - toggle is a cut, not a tween" as out of scope. That refers to the **projection** toggle. Phase 35 explicitly adds an animated **deck** switch (D-09). The planner should cite D-09 when writing the task so the rule is not read as a conflict.

### P16: Thumbnails use a different payload path
The player status thumbnail (`StatusSection`) and the GM ship panel use `ship_deck_data` and `ship_deck_all_decks` through `EncounterMapDisplay`, not `location_data.map`. A thumbnail that should show stacking needs the adjacent-deck data on that path too. The CONTEXT says thumbnails are in scope, so this is a required task, not a nice-to-have (Open Question Q7).

### P17: Editor preview is local mode
`MapPreview.tsx` mounts `EncounterMapRenderer` in local/editor mode (CONTEXT: "private local view"). Do not wire the stack into the editor preview unless the user says so (Assumption A6).

## Code Examples

Values quoted from code are verbatim from files read this session. Everything else is marked `[ASSUMED]` design.

### Existing: how the renderer decides visibility (verbatim)
```ts
// src/components/domain/encounter/EncounterMapRenderer.tsx:444-447
  const isRoomVisible = useCallback((roomId: string): boolean => {
    if (!roomVisibility) return true;
    return roomVisibility[roomId] !== false;
  }, [roomVisibility]);
```

### Existing: transition dependency list (verbatim)
```ts
// src/components/domain/encounter/useOrientationTransition.ts:100
  }, [requested.projection, requested.rotationOffset, requested.locationKey]);
```

### Existing: fade constants (verbatim)
```ts
// src/components/domain/encounter/viewTransition.ts:22-23
export const FADE_OUT_SECONDS = 0.2;
export const FADE_IN_SECONDS = 0.2;
```

### Existing: all-decks response shape (verbatim)
```python
# core/views/encounter.py:503-505
        'decks': [{'id': d['id'], 'name': d.get('name', d['id']),
                    'level': d.get('level', 1), 'rooms': d.get('rooms', [])}
                   for d in sorted(decks, key=lambda d: d.get('level', 0))],
```
Ghosts need `rotation`, `unit_size` and `hull` added here (GM-only endpoint, but see P3: the endpoint itself is public).

### [ASSUMED] Server visibility predicate (mirrors client)
```python
# [ASSUMED] design sketch for core/ (new helper)
def is_room_hidden(visibility: dict, room_id: str) -> bool:
    # Mirrors EncounterMapRenderer.tsx: hidden only when explicitly False.
    return visibility.get(room_id) is False
```

### [ASSUMED] Stack slot and opacity model (pure TS, vitest target)
```ts
// [ASSUMED] design sketch: src/components/domain/encounter/deckStack.ts
export const STACK_RADIUS = 2; // D-01
export interface StackLayer { deckId: string; slot: number }

export function stackLayers(decks: { id: string; level: number }[], activeId: string): StackLayer[] {
  const ordered = [...decks].sort((a, b) => a.level - b.level);
  const idx = ordered.findIndex((d) => d.id === activeId);
  if (idx < 0) return [];
  return ordered
    .map((d, i) => ({ deckId: d.id, slot: i - idx }))
    .filter((l) => Math.abs(l.slot) <= STACK_RADIUS);
}

// Values are a starting point for UAT tuning (D-02, Claude's discretion).
export function ghostOpacity(distance: number): number {
  if (distance === 0) return 1;
  return distance === 1 ? 0.35 : 0.18;
}
```

### [ASSUMED] Iso-only mount rule
```tsx
// [ASSUMED] design sketch inside EncounterMapRenderer render
{displayed.projection === 'iso' && stack.map((layer) => (
  layer.slot === 0 ? null : <GhostDeckLayer key={layer.deckId} deckId={layer.deckId} /* ... */ />
))}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Deck switch is an instant re-render | Phase 35 adds fade (top-down) and slide (iso) | Phase 35 | New `planDeckSwitch` and deck id in the transition snapshot |
| Player payload carries one deck | Player payload carries up to four neighbours | Phase 35 | Fog filter becomes a server responsibility for ghosts |
| Rotation/projection change is fade or cut | Same rules, now applied to the whole stack | Phase 34 → 35 | Single owner for `fadeRef` and layer transforms |

**Deprecated/outdated:** none found in this scope.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | GSAP can tween `y` and `opacity` on an SVG `<g>` directly and reliably on iOS Safari | Pattern 5, P6 | An older forum thread (pre-GSAP 3) reports iOS glitches combining opacity with x-movement on SVG. If so, wrap each deck in a nested `<g>` for transform and use a second `<g>` for opacity, or animate with a CSS class. Verify in the first UAT. |
| A2 | Ease for the 700ms slide (e.g., `power2.inOut`) | Pattern 4 | Cosmetic; tune in UAT |
| A3 | Higher `level` is drawn higher on screen | Open Question Q3 | Stack appears upside down; flip one constant |
| A4 | Ghosts project with their own `rotation` and `unit_size` | Pattern 2, Q4 | Slabs misalign under iso for decks with different authored rotation (none exist among multi-deck locations in current data; `somnus` has one deck) |
| A5 | Inline SVG clipping is handled by the 4x oversized box for ±1 at real ship sizes | P8 | Ghost clipped at the svg edge; use `overflow="visible"` |
| A6 | The deckplan editor preview (`MapPreview.tsx`) does not get the stack | P17 | Scope creep if the user expects it |
| A7 | Exterior hull details (DET-03, `DetailsLayer` with `exterior` details) are excluded from ghosts, reading D-03 literally | Open Question Q5 | Ghost hulls look plainer than the active hull |
| A8 | A deck switch should not reset pan/zoom (today it does not; D-05 says framing is active-deck only) | Open Question Q8 | UX choice; confirm in UAT |
| A9 | `corridor_3` and `corridor_4` also collide across `deck_b` and `deck_a` in demeter | P2 | A missed collision; confirm by Read before writing the rule |
| A10 | GSAP-driven `opacity` on the `encounter-map-renderer__fade` wrapper does not conflict with a transform on a child `<g>` | P9 | Low; the two properties are on different elements |

**If this table is empty:** not applicable. The items above need user or planner confirmation.

## Open Questions

1. **Q1: How far does the leak fix go in this phase?**
   - What we know: `current_deck`, `ship_deck_all_decks`, and the public stream and endpoints already expose hidden geometry (P3).
   - What's unclear: whether fixing the existing channels is in Phase 35 scope. D-08 says "Hidden-room geometry must not be sent to players".
   - Recommendation: the user decides. Research recommends filtering `current_deck` and the ghost data in the same server pass, and treating `ship_deck_all_decks` and the public endpoints as a separate hardening task if the user wants to keep this phase small. Either way, document the current exposure in the phase summary.

2. **Q2: How are colliding room ids handled?**
   - Option A: key visibility by `deck_id:room_id`. Clean, but changes runtime state shape, GM toggles, persisted state (`core/active_view_store.py:99` writes state with `json.dump`) and needs migration.
   - Option B: rename colliding ids in `demeter` YAML. Data change; resets the revealed state of the five rooms.
   - Option C (minimum for this phase): a ghost room renders only if its id is unique across the location's decks and not explicitly hidden. No state change; ghosts lose the five colliding rooms.
   - Recommendation: Option C now; Option B as a follow-up data fix for demeter; Option A only if the user wants per-deck reveal.

3. **Q3: Which way is "up" in the stack?**
   - What we know: `demeter` `deck_b` is level 1 and `deck_a` is level 2; campaign `lower_deck` is level 2.
   - Recommendation: higher level is above (matches CONTEXT "level order" reading); keep the sign in one constant; confirm with the user before UAT.

4. **Q4: Ghost projection: own rotation or the active deck's?**
   - D-14 says "stack on the shared location grid as drawn". Own rotation makes the ghost look like it will when active, so the slide is coherent. Recommendation: own rotation and unit_size (A4). Only `somnus` has a non-zero `rotation` (`main_deck`, `rotation: 90`, read this session), and it is single-deck, so there is no practical conflict today.

5. **Q5: Exterior hull details on ghosts?**
   - DET-03 says exterior details are always visible. D-03 says no "detail markers" on ghosts. Recommendation: exclude (A7) unless UAT shows the hull reads too plain.

6. **Q6: Does a ghost room that is hidden on the active deck show dimmed on GM ghosts?**
   - D-07 says yes, "as today". Recommendation: yes, at ghost opacity (`roomOpacity` 0.25 for GM hidden rooms times ghost opacity). Confirm the combined value looks right in UAT.

7. **Q7: Which thumbnails must stack?**
   - CONTEXT lists thumbnails in scope. Those thumbnails go through `ship_deck_*` (P16). Confirm whether the campaign-ship status thumbnail should stack, or only the encounter location map.

8. **Q8: Does a deck switch reset pan/zoom?**
   - Today a deck switch does not call `resetView` (the snap is wired to projection/offset/location only). D-05 is about framing, not reset. Recommendation: keep today's behavior (A8).

9. **Q9: Working tree state.**
   - `git status` at session start showed `M data/ships/somnus/deckplan.yaml` and `?? data/test_stub.md`. Neither was created by this research. Do not commit them with Phase 35 work.

## Validation Architecture

> Nyquist validation is enabled (`.planning/config.json`: `"nyquist_validation": true`). Requirement IDs are D-01..D-16.

### Test Framework
| Property | Value |
|----------|-------|
| Framework (frontend) | vitest 2.1.9 + jsdom ^25.0.1 |
| Framework (backend) | Django `TestCase` (`core/tests/`) |
| Config file (frontend) | No vitest config file was opened this session; the test entry is package.json `"test": "vitest run"` (planner: locate the config before Wave 0) |
| Config file (backend) | `manage.py` (no separate config) |
| Quick run command (frontend) | `pnpm exec vitest run src/components/domain/encounter` |
| Quick run command (backend) | `.venv/bin/python manage.py test core.tests.test_payload_builder` |
| Full suite command | `pnpm test && pnpm run typecheck && .venv/bin/python manage.py test core` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| D-01 | ±2 decks by level order, only existing decks | unit (pure) | `pnpm exec vitest run src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` | ❌ Wave 0 |
| D-01 | Server selects adjacent decks | unit | `.venv/bin/python manage.py test core.tests.test_payload_builder` | ✅ file, ❌ new cases (Wave 0) |
| D-02 | Opacity falls off with distance; active = 1 | unit (pure) | same as D-01 frontend file | ❌ Wave 0 |
| D-03 | Ghost contains rooms + walls + hull only; no doors, POIs, tokens, labels, details | component (jsdom) | `pnpm exec vitest run src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` | ❌ Wave 0 |
| D-04 | Each ghost draws shared hull and its own hull | component | same as D-03 | ❌ Wave 0 |
| D-05 | Svg `viewBox` identical with and without ghosts | component | same as D-03 | ❌ Wave 0 |
| D-06 | Player ghost excludes rooms with `visibility[id] is False`; keeps missing-key rooms | unit (Python) | `.venv/bin/python manage.py test core.tests.test_payload_builder` | ❌ Wave 0 |
| D-06 / P2 | Colliding id hidden on one deck does not leak to the other | unit (Python) | same | ❌ Wave 0 |
| D-07 | GM ghost dims hidden rooms at ghost opacity | component | same as D-03 | ❌ Wave 0 |
| D-08 | Ghost payload is allowlisted (no `doors`, `poi`, `details`, `vents`) | unit (Python) | same as D-06 | ❌ Wave 0 |
| D-09 | Iso deck switch plans `stack`, 0.7s | unit (pure) | `pnpm exec vitest run src/components/domain/encounter/__tests__/viewTransition.test.ts` | ✅ file, ❌ new cases |
| D-10 | GSAP timeline duration = 0.7 | unit (GSAP in jsdom) | same as D-09 with fake ticker | ❌ Wave 0 |
| D-11 | Players and GM use the same plan | unit (pure) | same as D-09 | ❌ Wave 0 (weak: same function, not same render) |
| D-12 | Top-down switch plans `fade` with 0.2 out / 0.2 in | unit (pure) | same as D-09 | ✅ file, ❌ new cases |
| D-13 | Reduced motion → `cut` | unit (pure) | same as D-09 | ✅ file, ❌ new cases |
| D-13 | Rapid switch settles on final slots, no stuck opacity | unit (GSAP) | same as D-10 | ❌ Wave 0 |
| D-13 | Projection/rotation change keeps Phase 34 behavior for the stack | unit (pure) | same as D-09 | ✅ file |
| D-14 | No schema change (`docs/schemas/` unchanged except as needed by CLAUDE.md schema sync) | manual / git diff | `git diff --stat -- docs/schemas data/` | — |
| D-15 | Ghost inert: no `pointer-events="all"`, no pointer handlers under `[data-ghost-deck]` | component | same as D-03 | ❌ Wave 0 |
| D-16 | Smooth on a phone | manual UAT | — | manual-only: requires a physical device |

### Sampling Rate
- **Per task commit:** the quick run command for the touched area.
- **Per wave merge:** the full frontend suite and the Python suite for `core.tests.test_payload_builder`.
- **Phase gate:** full suite green, `pnpm run typecheck` green, UAT on phone and desktop for the animation timing and ghost opacity (D-02, D-10, D-16 are tuned in UAT).

### Wave 0 Gaps
- [ ] `src/components/domain/encounter/geometry/__tests__/deckStack.test.ts` — covers D-01, D-02
- [ ] `src/components/domain/encounter/__tests__/EncounterMapRenderer.ghostDecks.test.tsx` — covers D-03, D-04, D-05, D-07, D-15 (follow `EncounterMapRenderer.viewControls.test.tsx`)
- [ ] `src/components/domain/encounter/__tests__/viewTransition.test.ts` — extend for `planDeckSwitch` (D-09, D-12, D-13); file exists
- [ ] `core/tests/test_payload_builder.py` — extend with an adjacent-deck test class using the existing `FakeLoader` (lines 18+); covers D-06, D-08, P1, P2. Use a fixture with a colliding id and a missing visibility key.
- [ ] Optional: a small `GhostDeckLayer` snapshot or DOM-count test to guard P7 (layer count and no re-render on pan)

*(Existing infrastructure covers the framework; no new install needed.)*

## Security Domain

> `security_enforcement` is enabled (absent in config = enabled).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | No auth change in this phase |
| V3 Session Management | no | No session change |
| V4 Access Control | yes | Public map and all-decks endpoints and the public SSE stream have no login gate (see P3). Any hidden-geometry filter must be server-side; decide scope per Q1. |
| V5 Input Validation | minimal | No new user input. `deck_id` is a lookup key in `api_encounter_map_data` (`core/views/encounter.py`) and is matched against the deckplan list, not used as a path. |
| V6 Cryptography | no | None |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Hidden room geometry sent to unauthenticated clients (SSE, `get-active-view`, map-data, all-decks) | Information Disclosure | Server-side allowlist filter for every player-facing payload (Pattern 1); the browser must never be the only filter |
| Ghost data leaking through room-id collisions | Information Disclosure | Option C in Q2 (unique ids only on ghosts) or per-deck keys |
| Ghost click-through modifying GM state | Tampering | Inert ghosts (Pattern 3, D-15); no handlers on ghost layers |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| pnpm | Frontend test, typecheck, build | ✓ | 10.32.0 (`/home/gjohnson/.npm-global/bin/pnpm`) | — |
| Node.js | vitest, Vite | ✓ | v24.19.0 | — |
| vitest | Frontend tests | ✓ | 2.1.9 (`node_modules/.bin/vitest`) | — |
| Python venv | Backend tests | ✓ | Python 3.14.4 (`.venv/bin/python`) | — |
| Django | Backend tests | not probed in this session | — | Use `.venv/bin/python manage.py test` (assumed to work; confirm in Wave 0) |
| Physical phone | D-16 UAT | — (human) | — | Browser devtools mobile emulation for first pass; real device for the sign-off |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** none. Real-device UAT is a human step, not a blocker for planning.

## Sources

### Primary (HIGH confidence; read this session)
- `.planning/phases/35-stacked-deck-view-with-animated-transitions/35-CONTEXT.md` - decisions D-01..D-16
- `.planning/REQUIREMENTS.md` - ISO-04..07 context; "animated isometric transitions" out-of-scope note
- `.planning/STATE.md` - Phase 34 decisions and state
- `core/payload_builder.py` lines 64-76, 166-177 - ship and location payload shapes
- `core/active_view_store.py` lines 26-30 - default state (`encounter_room_visibility: {}`)
- `core/views/active_view.py` - public SSE stream and `get_active_view_json`
- `core/views/encounter.py` lines 500-507 - all-decks response
- `src/components/domain/encounter/EncounterMapRenderer.tsx` lines 197-198, 262-267, 444-447
- `src/components/domain/encounter/renderer/RoomsLayer.tsx` lines 35-53
- `src/components/domain/encounter/useOrientationTransition.ts` lines 98-101
- `src/components/domain/encounter/viewTransition.ts` lines 20-41
- `src/components/gm/views/useLocationMapBundle.ts` (read via sed) - bundle commit and deps
- `src/services/encounterApi.ts` lines 20-35
- `src/components/domain/dashboard/sections/StatusSection.tsx` lines 106-112
- `data/ships/demeter/deckplan.yaml` lines 200-203, 258-263, 296-299, 420-425, 760-763, 798-801
- `data/ships/somnus/deckplan.yaml` lines 42-47
- `data/campaign/ship/deckplan.yaml` lines 166-170
- `package.json` lines 36-41

### Secondary (MEDIUM confidence)
- [GSAP SVG guide](https://gsap.com/resources/svg/) - SVG transforms written via the `transform` attribute; wrapping in `<g>` recommended when inline transforms conflict. Read via search summary, not the page itself.
- GSAP community forum threads on SVG opacity (older, pre-GSAP 3; treated as a risk, Assumption A1).

### Tertiary (LOW confidence - needs UAT)
- Animation timing feel, ghost opacity values, gap spacing: all discretionary (D-02, Claude's Discretion)

### Scripted checks (not Read-confirmed; see Assumptions)
- Collision set across all deckplans (scripted PyYAML parse this session): `corridor_2`, `corridor_3`, `corridor_4`, `reactor`, `vac_suits` for demeter; no collisions in patrol_gunboat, somnus, campaign ship.
- Deck `level`/`rooms` counts: demeter `deck_b` 15 rooms, `deck_a` 55 rooms (scripted parse).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - no new packages; versions read from package.json and the installed vitest binary
- Architecture: HIGH for data flow and renderer seams (read); MEDIUM for GSAP-on-SVG-group behavior (A1)
- Pitfalls: HIGH for P1-P3, P5-P7, P9-P10 (code-grounded); MEDIUM for P8 (clipping depends on browser; verify)
- Privacy findings (P3): HIGH - read directly from payload, stream and endpoint code

**Research date:** 2026-10-21
**Valid until:** 2026-11-20 (30 days; codebase is actively changing in Phase 34-35, so re-check `EncounterMapRenderer.tsx` and `payload_builder.py` at plan time)
