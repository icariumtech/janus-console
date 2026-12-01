# Feature Research: v4.0 3D Ships & Encounters

**Domain:** GM-driven tabletop encounter maps (Mothership RPG, theater-of-mind with tactical maps) moving from 2D/isometric SVG to 3D
**Researched:** 2026-12-01
**Confidence:** MEDIUM overall. HIGH for anything grounded in the existing JANUS codebase and milestone spec. LOW for reference-product behaviour (see Sources).

## Scope and Framing

Only features new to v4.0 are covered. The existing 2D/iso encounter renderer (rooms, doors, vents, POIs, tokens, reveal cascade, stacked ghost decks, shafts, deckplan editor) is the **parity baseline**: anything it already does is table stakes for the 3D version, and removing the 2D renderer means every one of those behaviours must come back in 3D.

Three framing rules come from the project, and they drive most classifications below:

1. **GM drives, players watch.** Players are read-only on a shared display or phone. Player-controlled movement and free camera control are out of scope unless explicitly added.
2. **Theater-of-mind, not a VTT.** Tokens are sparse, there is no grid-movement economy, and no line-of-sight simulation. Features that only pay off in a combat-heavy VTT are anti-features here.
3. **Fog is a data problem before it is a rendering problem.** In 3D, hidden geometry that reaches a player's browser is visible to that player, whatever is drawn. This is the single most important finding for the roadmap (see Cross-Cutting Finding below).

## Reference Products (what the GM has seen)

| Product | What it does (as far as verified) | Relevance |
|---------|-----------------------------------|-----------|
| Atlas (maps.adi.sc) | Star Citizen community deck-map site for multi-deck ships. **Could not read the site content.** The GM's description (per-deck GLBs, selected-deck ghosting, markers) is taken as the stated reference, not as a verified fact. | Primary UX reference the GM named. Treat its specifics as unconfirmed. |
| Foundry VTT 3D Canvas (third-party: Levels 3D Preview / 3D Canvas) | Turns maps into 3D with stand-up tokens and lighting. Foundry core v14 added multi-level scenes and Shared/Individual/Disabled fog modes. Official release notes do **not** mention the 3D Canvas. | Shows stand-up tokens and fog modes exist. Fog-plus-3D-plus-Levels support is unverified. |
| TaleSpire | 3D tabletop with per-mini line of sight. Developer logs describe the fog/LOS prototype as "janky" and "not suitable for real play" (older posts). Camera tilt and first/third-person modes come from unofficial plugins. | Evidence that per-token LOS in 3D is expensive and fragile. Supports anti-feature status. |
| Owlbear Rodeo | 2D VTT. Per-player reveal exists only through a community extension. | Reference for simple token and fog UX. Not a 3D model. |
| Mothership / Alien RPG deck maps | Mostly 2D VTT deck maps (Lazarus ship catalog, Ghost Ship maps, Mothership Map Viewer for Foundry). Alien RPG 2e ships have labelled A-deck and B-deck maps (press). | Confirms printed/2D deck plans are the norm; 3D is the differentiator. |

## Feature Landscape

Complexity key: **LOW** = a few days, mostly reuse; **MED** = a focused phase's worth of work; **HIGH** = architectural or new subsystem.

### 1. Camera Modes

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Top-down tactical mode (pan, zoom, 90° rotation) | This is the mode the GM uses most. The 2D top-down view is the reference for readability. | MED | GM-broadcast top-down/iso toggle, 90° rotation (v3.0 Phase 33–34) | Opinion: orthographic camera for top-down keeps walls and deck stacking aligned exactly, with no perspective distortion. Confirm in planning. |
| Iso preset that reproduces today's 30° iso view | Existing players and GM expect the iso look. Keeping it as a preset avoids losing it when 2D is removed. | LOW | Authored `default_view`, iso rotation | Implement as a fixed-polar orbit preset, not a separate renderer. |
| Free orbit with clamped vertical angle | "3D" without orbit reads as a flat map with a tilt. Clamping the polar angle keeps the camera above the floor. | MED | none | OrbitControls `minPolarAngle`/`maxPolarAngle` and damping (see Sources). Damping needs `update()` each frame. |
| Camera mode switch as a cut | Already decided: projection toggling is a cut (CRT aesthetic). Keep it consistent. | LOW | PROJECT.md out-of-scope: animated projection toggle | Deck-switch slides and rotation fades remain the only tweens. |
| GM-broadcast camera state to players | Players see what the GM points at. Matches the existing projection broadcast. | MED | SSE `activeview` named event; GM-broadcast projection pattern | Send a small state object (mode, azimuth, polar, target, zoom, deck). Not a full scene payload. |
| Reset/"home" view button | Touch users get lost in orbit; a one-tap return to the authored `default_view` is cheap insurance. | LOW | authored `default_view` | GM-side only. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Focus-on-room camera move (fly to a room) | Quick way to show a room during play. | MED | **Conflict to decide:** a tween here is not a projection toggle, but it is a new kind of camera motion in a CRT-cut design. Needs an explicit GM decision. |
| Player-local look-around with "snap back to GM" | Lets players inspect a map on their own phone without changing the shared view. | LOW–MED | Optional. Default off. Must not broadcast. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Free-fly / first-person / WASD camera | "Game-like" feel. | Disorienting on a shared screen, motion-sick on phones, and does not match the top-down mental model of a deck plan. | Top-down + clamped orbit + presets. |
| Auto-rotate / idle spin | Looks cinematic on the standby screen. | Distracting during play, drains phone batteries, and fights the GM's chosen view. | Keep the STANDBY view as-is; no spinning map. |
| Player-driven shared camera | Players want to "look around." | Conflicts with GM broadcast: whoever moves last wins, and the GM loses the framing. | Player-local look-around (above), never broadcast. |

### 2. Tokens (select, move, status) in 3D

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Select a token by click/tap in 3D | Parity with the 2D encounter map. | MED | `TokenLayer.tsx`, `Token.tsx`, `TokenPopup.tsx` | Picking in orbit needs a raycast against token proxies, not the visual mesh. |
| Move a token to a grid cell via ground-plane raycast | GM's main action. | MED | Grid snapping, token state (runtime, not in deckplan) | Ground raycast onto the floor plane, then snap to cell. Orthographic top-down makes this nearly identical to 2D. |
| Tokens instantly positioned (no animated movement) | Consistent with the existing out-of-scope decision. | LOW | PROJECT.md out-of-scope: animated token movement | Do not add tweening here. |
| Token types and status indicators visible in 3D | Existing TokenStatusOverlay and type distinction must survive. | MED | `TokenStatusOverlay.tsx`, `EncounterIcons.ts` | Use icon/billboard or flat disc with ring color; avoid per-token DOM overlays at scale. |
| Tokens never hidden under floor or prop geometry in top-down | Otherwise a token can vanish under a console or the deck above. | MED | deck ghosting, prop layer | Render tokens with depth test relaxed or on a top layer in top-down. |
| Token on a non-active deck is indicated, not silently hidden | Multi-deck maps lose tokens without this. | LOW | `GhostDeckLayer`, existing 2D behaviour (verify in `TokenLayer.tsx`) | Match current 2D behaviour exactly; confirm before planning. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Stand-up 3D figure tokens | Looks like a physical miniature on the table; matches Foundry 3D Canvas. | HIGH | Defer. Sparse tokens make cost modest, but the value over flat discs is low for theater-of-mind. |
| Multi-select and drag-group movement | Moving a squad at once. | LOW | Useful for combat-heavy encounters only. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Player-controlled token movement | Feels interactive. | Breaks the GM-driven model (already out of scope). | GM moves; players watch. |
| Grid movement costs, pathing, range-band rulers | VTT habit. | Mothership is theater-of-mind; there is no movement economy to enforce. | Plain snap-to-cell. Optional measure tool deferred. |
| Per-token line of sight / vision cones in 3D | "Like Foundry." | HIGH complexity, wall-aware, and TaleSpire's own per-mini LOS was called fragile. Not needed for theater-of-mind. | GM-driven room reveal (existing). |

### 3. Fog of War and Room Reveal in 3D

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Unrevealed rooms are **absent from the player payload** | If hidden geometry reaches the browser, players can see it. This is the 3D version of today's fog-aware payload. | HIGH | Player payload filtering (v3.0 shaft and deck-hull work), reveal state | **Critical.** See Cross-Cutting Finding. |
| Room reveal cascade with CRT flicker | Parity with `scheduleReveal` and `useRoomRevealAnimations`. | MED | `animation/scheduleReveal.ts`, `useRoomRevealAnimations.ts` | Reveal in 3D means geometry appears or dissolves in; keep it short and non-tweening for camera. |
| Door states (OPEN/CLOSED/LOCKED/SEALED/DAMAGED) readable in 3D | Parity with `DoorsLayer`/`DoorSymbol`. | MED | `doors/doorVisibility.ts`, fixed-position doors (v4.0 item 1) | Needs fixed door coordinates first. Color plus icon, not color alone. |
| Vents visible with open/closed state | Parity with `VentTogglePopup`. | LOW–MED | `VentTogglePopup.tsx` | Vent markers as small billboards or flat plates. |
| GM sees hidden rooms as dimmed or outlined | GM needs to plan around what players do not see. | LOW–MED | `RoomsLayer`, GM-only reveal state | Verify current 2D GM behaviour and match it. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Scanline/dissolve reveal shader matching the CRT look | Distinctive atmosphere, consistent with the rest of JANUS. | MED | Reuse `POST_PROCESSING.md` budget; keep cheap on phones. |
| Soft fog edge at the boundary of revealed space | Less blocky than hard room cut-outs. | MED | Optional polish. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Hiding unrevealed geometry client-side (opacity, visibility flags, camera clipping) | Easiest to implement. | Any player can read the full scene from devtools or from a static GLB URL. This defeats the point of fog. | Server filters geometry per reveal state; only revealed rooms and props are sent. |
| Per-player independent fog (Foundry-style individual or shared fog) | Foundry v14 added it. | The GM drives reveal; one global reveal set is all this game needs. | Single GM-driven reveal state. |
| Dynamic light/shadow-based fog | Realistic. | HIGH complexity, not theater-of-mind. | Room-level reveal (existing). |

### 4. Multi-Deck Navigation (ghosting, exploded view, cutaway, shafts)

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Deck selector switches the active deck | Required by every multi-deck reference. | LOW | Existing deck selector, `useDisplayedDeckContent.ts` | |
| Active deck emphasised; neighbours ghosted | Atlas-style selected-deck ghosting (per GM's reference). Parity with ±2 ghost decks. | MED | `GhostDeckLayer.tsx`, `ShipHologram` deck dimming | Keep ghosts non-interactive, as today. |
| Upper decks hidden or clipped in top-down | Otherwise the deck above covers the active one. | LOW–MED | Stack spacing, `useDeckStackMotion.ts` | Clip plane at the active deck's top. This is the minimum cutaway. |
| Deck-switch slide (0.7 s) | Parity with the GSAP slide. | LOW | `useDeckStackMotion.ts` | Becomes a vertical translation of the stack. |
| Shafts as 3D vertical geometry linking decks | Parity with ShaftLayer. Hidden shaft ends stay geometry-only (AR-36-04 rule). | MED | `ShaftLayer.tsx`, shaft validators (Python and TS golden vectors) | Real depth testing replaces the 2D layer split, so drop the split hack rather than port it. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Exploded-view slider (vertical separation) | Reads a stacked ship clearly, especially on a phone. | LOW–MED | Hull-derived stack step (v3.0 G-35-1) is already computed. Expose it as a GM slider. |
| Section/cutaway plane through the stack | Look inside lower decks in orbit mode. | MED | Clip plane math shared with top-down clip. |
| Per-deck GLB chunking (one file per deck) | Faster deck switching and smaller loads; Atlas-style. | MED | Blender export (v4.0), needed for fog too (see Cross-Cutting Finding). |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Exploded view as the default | Looks impressive. | Clutters the phone view and hides the deck-to-deck relationship. | Stacked by default; explode on request. |
| Wall/ceiling cutaway per room | Detailed inspection. | HIGH complexity, rarely needed at a table. | Deck clip plus section plane. |
| Ghosting every deck (x-ray through the stack) | "See everything." | Transparent sorting artifacts and visual noise. | Limit ghosts to ±2 (existing). |

### 5. Labels and POI Markers

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Room names legible in top-down | Parity with the 2D map. | MED | Room names in `RoomsLayer` | Use a bounded set of labels (visible room set only). |
| POI icons shown only on revealed rooms | Leaking POI positions is a fog failure. | LOW | Same payload rule as geometry | |
| POI click opens the existing popup | Parity with `PoiInfoPopup`. | MED | `PoiLayer.tsx`, `PoiInfoPopup.tsx` | Raycast to POI proxy, then anchor the popup. |
| Token name labels with an on/off toggle | Helpful at the table, noisy otherwise. | LOW | `Token.tsx` | |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Labels fade with zoom or orbit angle | Declutters orbit views. | LOW–MED | Depends on label budget. |
| Deck name floating above each stack | Quick orientation in multi-deck views. | LOW | |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| One DOM label per room, prop, and vent | Simple to write with drei `Html`. | Forum reports: DOM Html labels degrade badly past roughly 50 elements in Chrome, and very large counts are poor. | Cull to the visible set; use canvas or SDF text for dense sets. |
| Per-frame occlusion on every label | Labels hidden behind walls. | `occlude` recomputes position each frame and is costly. | Label budget plus depth fade, not per-label occlusion. |

### 6. Props and Furniture Density

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Scatter props (chairs, consoles, computers) shown for revealed rooms only | Props reveal layout; they must follow the same fog rule as geometry. | MED | Blender scatter pipeline (v4.0), player payload filter | Props are geometry, so they leak. Same server-side rule. |
| Props do not hide tokens in top-down | Tokens under a console are unreadable. | LOW–MED | Token layer ordering | |
| Repeated props use instancing or merged geometry | Phone GPUs and draw-call budgets. | MED | Blender export | Performance requirement, not a visual feature. |
| Props stay sparse enough to read in top-down | Dense props turn the deck into a texture. | LOW | Authoring guidance in janus-skills | Authoring rule, not code. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Console and screen glow driven by system state | Ties 3D props to existing door/vent/system state. Strong CRT atmosphere. | MED | Derived from YAML state, not per-prop logic. |
| Props hidden from players until their room is revealed | Already in the fog rule above. Listed here because it is a differentiator in practice. | LOW (given payload rule) | | |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Procedural auto-furnishing from room type | Saves authoring. | Uncanny and unauthored. Milestone chose Blender authoring. | Blender props; simple maps stay prop-free. |
| Per-prop click or hover text | Interactive set dressing. | Adds per-prop picking cost and no table value. | Info stays in the existing popups and tabs. |
| 4K PBR textures per deck | Photoreal. | Mobile memory and load time. Clashes with the flat CRT palette. | Flat palette plus emissive accents. |

### 7. Readability on Phones and Tablets

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Player view frames the active deck at phone width | Players use phones at the table. | LOW | Mobile-friendly constraint in PROJECT.md | Authored `default_view` plus fit-to-deck on load. |
| Lines visible on phones | WebGL line width is typically 1 px, so thin lines vanish on high-DPI screens. | MED | Wall and door outlines | Draw walls and outlines as geometry (fat lines or extruded strips), not `gl.LINES`. (Known platform constraint, MEDIUM confidence.) |
| Labels legible at phone size | Players read labels on a small screen. | LOW | Label budget | Rule of thumb for planning: keep DOM labels no smaller than about 12–14 CSS px. (Opinion, not sourced.) |
| Touch orbit conventions | GM tablet use. | LOW | three.js OrbitControls | One finger rotates, two fingers dolly and pan. Set `touch-action: none` on the canvas so the page does not scroll (common practice). |
| Touch targets meet WCAG minimums | Token picking on a tablet. | LOW | Token proxies | WCAG 2.2 SC 2.5.8 minimum 24×24 CSS px; SC 2.5.5 enhanced 44×44 px for primary controls. Use larger pick proxies than visual tokens. |
| No hover-only information | Phones have no hover. | LOW | | |
| Frame-rate budget on phones | Players' devices are the weakest. | MED | Performance constraint in PROJECT.md | Cap `devicePixelRatio`. Keep shadows and heavy post-processing behind a quality toggle (see POST_PROCESSING.md). Set a measured budget on a real phone during planning. |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Adaptive quality tier by device | Keeps phones smooth while desktops get full effects. | MED | Defer until budget is measured. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Tiny icons below 24 px | Dense maps. | Unreadable and fail touch targets. | Zoom in, or cull labels. |
| Shadows and bloom on by default | Looks rich on desktop. | Phone frame-rate loss. | Off on phones. |
| Multiple simultaneous WebGL contexts (one per surface) | Simplest to wire. | "All map surfaces move to 3D" means several canvases; browsers limit concurrent WebGL contexts, and mobile Safari is strict. | One shared renderer, or on-demand rendering (`frameloop="demand"`) for non-active surfaces. |

### 8. GM vs Player Views

#### Table Stakes

| Feature | Why Expected | Complexity | Depends on (existing) | Notes |
|---------|--------------|------------|-----------------------|-------|
| Players are read-only | Already a constraint. | LOW | Existing player views | |
| Players see only revealed geometry, props, POIs, tokens | Core fog rule. | HIGH | Player payload filter | See Cross-Cutting Finding. |
| Player camera follows GM broadcast by default | One shared view at the table. | LOW | GM-broadcast camera (section 1) | |
| SSE sync of deck, camera, reveal, tokens | Existing pattern. | MED | SSE named events (`activeview`, `shipstatus`, `bridge`) | Camera state can ride `activeview` or a new named event. Decide in planning. |
| Reconnect restores current camera, deck, and reveal | Phones sleep and reconnect at the table. | LOW | ActiveView in-memory store | |

#### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| GM-only overlay layer (hidden room outlines, unrevealed POIs, hidden tokens) | GM plans without leaking. | LOW–MED | Same GM/player split as the payload. |
| "Follow GM / free look" toggle on player devices | Players inspect without disturbing the table. | LOW | Same as section 1 optional item. |

#### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Per-player hover stats on 3D tokens | Quick info. | Leaks stats to players and needs hover. | Existing tabs and popups, GM-controlled. |
| Player-facing GM tools in 3D | Convenience. | Violates read-only constraint. | GM console only. |

## Cross-Cutting Finding: Fog Is a Data Problem

The 2D encounter renderer hides rooms by never sending them, or by sending a reveal state the client respects. The 3D version has an extra leak path:

- **Generated 3D (simple maps)** is built in the browser from `deckplan.yaml`. If the player payload includes unrevealed rooms and the client hides them visually, the data is still in the browser.
- **Blender-authored ships** export a single `model.glb`. The prototype has `.glb` serving in production. If that URL is reachable without login, any player can download the full ship, including unrevealed rooms and props. The existing accepted risk AR-35-01 (endpoints serve full geometry without login) becomes more serious in 3D, because full geometry is now the default artifact.

**Implication for the roadmap:** a v4.0 phase must decide the geometry delivery model for players (per-reveal-state geometry from the server, per-room or per-deck GLB chunks gated by reveal, or both) before 3D fog can be called done. Verify the `.glb` route's auth behaviour early. This is a HIGH-complexity item that gates the whole fog and props story, and it should not be left to rendering work.

## Feature Dependencies

```
Fixed-position doors (v4.0 item 1)
    └──required by──> 3D door placement and door status
                          └──required by──> 3D fog (doors gate reveal)

Server-side reveal-filtered geometry (new)
    └──required by──> 3D fog of war
    └──required by──> 3D props shown only for revealed rooms
    └──required by──> POIs/shafts on revealed rooms only

Per-deck or per-room GLB chunking (Blender export, v4.0)
    └──enhances──> deck switching performance
    └──enables──> per-room reveal gating for Blender ships

Hull-derived stack spacing (v3.0, G-35-1)
    └──reused by──> exploded-view slider
    └──reused by──> 3D deck slide

Top-down ortho camera
    └──required by──> token picking reliability
    └──required by──> POI drag in editor preview (3D)

GM-broadcast camera state (new, over SSE)
    └──required by──> player view parity (camera, deck, reveal)

Depth-tested shafts (replaces ShaftLayer split)
    └──depends on──> depth/transparency sort plan for ghost decks

ShipHologram / hologramStyle (prototype)
    └──reused by──> 3D material and deck dimming

Token proxies (larger pick targets)
    └──required by──> touch readability on tablets
```

### Dependency Notes

- **Fixed-position doors before 3D doors:** relative `along` doors need a shared-wall solver, which 3D placement cannot reasonably reuse. Milestone item 1 must land first.
- **Reveal-filtered geometry before 3D fog:** anything else is cosmetic. Do not ship a 3D fog that only hides visually.
- **Chunked GLB before detailed-ship fog:** a single monolithic `model.glb` cannot be partially revealed for players.
- **Depth-tested shafts replace the 2D split:** porting the `ShaftLayer` split into 3D would reintroduce a 2D workaround. Drop it, then verify ghost and shaft sort order.
- **Conflicts to resolve in planning:**
  - Free orbit versus "projection toggle stays a cut": orbit transitions and focus moves must be cut or explicitly decided.
  - Exploded default versus phone readability: keep stacked default.
  - Per-prop DOM labels versus frame budget: use label culling.

## MVP Definition (v4.0 scope recommendation)

### Must ship (table stakes)

- [ ] Top-down ortho and clamped-orbit camera with iso preset, GM-broadcast to players (Section 1)
- [ ] Token select, move, and status in 3D, with larger pick proxies (Section 2)
- [ ] Reveal-filtered player geometry, reveal cascade, door and vent states (Section 3, gated by the geometry delivery decision)
- [ ] Deck selector, ghosting, top-down clip, 0.7 s slide, shafts as 3D geometry (Section 4)
- [ ] Room names, POI icons on revealed rooms, existing popups (Section 5)
- [ ] Scatter props for revealed rooms, instanced, not blocking tokens (Section 6)
- [ ] Phone framing, WebGL-safe lines, touch conventions, single-renderer or on-demand budget (Section 7)
- [ ] Players read-only and synced (Section 8)

### Should ship (cheap differentiators)

- [ ] Exploded-view slider (reuses stack step)
- [ ] Section/cutaway plane
- [ ] Console glow driven by YAML state
- [ ] GM-only overlay for hidden rooms and POIs
- [ ] Scanline/dissolve reveal shader
- [ ] Label fade and deck name labels

### Defer

- [ ] Stand-up 3D figure tokens (HIGH, low value for theater-of-mind)
- [ ] Focus-on-room camera tween (needs GM decision)
- [ ] Per-room wall/ceiling cutaway (HIGH)
- [ ] Adaptive quality tiers (after device budget is measured)
- [ ] Player-local look-around (optional, LOW priority)

### Never (anti-features)

- Player-controlled tokens or camera broadcast, free-fly camera, auto-rotate, per-token LOS/vision, client-side-only fog hiding, procedural auto-furnishing, per-prop DOM labels, default exploded view, multiple unmanaged WebGL contexts.

## Open Questions for the GM

1. **Top-down projection:** orthographic (recommended here for alignment with the 2D reading) or perspective?
2. **Token form:** flat discs with status rings (recommended) or stand-up figures?
3. **Camera transitions:** does the focus-on-room move count as a "cut," or is a short camera move acceptable?
4. **Player cameras:** GM-driven only, or is player-local look-around wanted?
5. **Atlas parity:** which specific Atlas behaviours matter most (ghosting style, per-deck GLBs, markers)? The site could not be verified, so the GM's own examples would help.
6. **GM hidden-room view:** should the GM see unrevealed rooms as dimmed geometry or as outlines? Verify the current 2D behaviour before choosing.

## Confidence by Area

| Area | Confidence | Reason |
|------|------------|--------|
| Parity baseline (existing features) | HIGH | Taken from PROJECT.md and the encounter renderer file layout. |
| Fog data-leak finding | HIGH (reasoning) | Follows from the existing payload model and the `.glb` serving fact. Needs a code check on route auth. |
| Camera and touch conventions | MEDIUM | three.js OrbitControls and WCAG facts are from official pages. |
| Foundry / TaleSpire / Owlbear behaviour | LOW | Forum, dev-blog, and listing evidence; official 3D Canvas and fog docs not found. |
| Atlas behaviour | LOW | Site content not readable. |
| drei label performance | LOW | Forum anecdotes only. Benchmark before committing. |
| Mothership / Alien deck maps | LOW–MEDIUM | Store listings and press. |

## Sources

Confidence tiers below are from the `classify-confidence` seam: `websearch` unverified = LOW; `webfetch` = LOW even when verified. Where a source is an official primary page, that is noted, but the tier stays as the seam assigns it.

- [Atlas maps.adi.sc](https://maps.adi.sc) (site content not readable, LOW), and the [Star Citizen forum announcement](https://robertsspaceindustries.com/spectrum/community/SC/forum/3/thread/i-built-a-thing-star-citizen-ship-maps) (LOW)
- [Foundry VTT v14 Prototype 3 release notes (14.353)](https://foundryvtt.com/releases/14.353), official primary source, LOW per seam. Fog modes (Disabled/Individual/Shared), Levels phase 1, Surface region, Token Movement API. No 3D Canvas mention.
- [Levels 3D Preview (3D Canvas) package](https://foundryvtt.com/packages/levels-3d-preview), third-party, LOW
- [Elevated Vision README](https://github.com/caewok/fvtt-elevated-vision), third-party, LOW
- [Alternative Token Visibility README](https://github.com/dev7355608/fvtt-token-visibility/blob/master/README.md), third-party, LOW
- [TaleSpire Dev Log 186](https://bouncyrock.com/news/articles/talespire-dev-log-186) and [Dev Log 245](https://bouncyrock.com/news/articles/talespire-dev-log-245), developer posts (older), LOW
- [TaleSpire fog-of-war article](https://bouncyrock.com/news/articles/fog-of-war-how-janky-are-thee-let-me-count-the-ways), developer post, LOW
- [Smoke & Spectre (Owlbear Rodeo extension)](https://extensions.owlbear.rodeo/smoke), community extension, LOW
- [three.js OrbitControls documentation](https://threejs.org/docs/pages/OrbitControls.html), official primary, LOW per seam. Touch mapping (one finger rotate, two fingers dolly/pan), damping, polar clamp, screen-space panning.
- [WCAG 2.2 Understanding SC 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), official primary, LOW per seam. 24×24 CSS px minimum; 44×44 px enhanced (2.5.5).
- [drei Html discussions on discourse.threejs.org](https://discourse.threejs.org/t/many-html-elements-from-three-js-fiber-drei-causes-low-framerate-in-chrome/28540), [HTML tag performance thread](https://discourse.threejs.org/t/html-tag-low-performance-react/48917), [drei occlude/distanceFactor thread](https://discourse.threejs.org/t/r3f-react-three-drei-html-distancefactor-scaling-breaks-during-camera-transitions/90429), community evidence, LOW
- [ACM paper on sectioning buildings into stories](https://cacm.acm.org/?p=3164), general reference, LOW
- [Dungeon Scrawl isometric maps guide](https://blog.dungeonscrawl.com/create-isometric-maps-with-dungeon-scrawl/), LOW
- [Lazarus Ship Catalog (itch.io)](https://gm-lazarus.itch.io/ship-catalog) and [Mothership Map Viewer (Foundry)](https://foundryvtt.com/packages/mothership-map-viewer), store listings, LOW
- [Free League ALIEN RPG 2e ship and colony maps (press)](https://www.gamedeveloper.com/press-release/first-look-alien-rpg-second-edition-ship-and-colony-maps), LOW

Project sources (HIGH, in repo): `.planning/PROJECT.md`; `src/components/domain/encounter/renderer/` (RoomsLayer, DoorsLayer, PoiLayer, ShaftLayer, GhostDeckLayer, DetailsLayer, VentTogglePopup); `src/components/domain/encounter/TokenLayer.tsx`, `Token.tsx`, `TokenPopup.tsx`, `TokenStatusOverlay.tsx`; `src/components/domain/encounter/animation/scheduleReveal.ts`, `useRoomRevealAnimations.ts`; `src/components/domain/encounter/doors/doorVisibility.ts`; `src/components/domain/encounter/useDeckStackMotion.ts`, `useDisplayedDeckContent.ts`; `src/components/domain/hologram/ShipHologram.tsx`, `hologramStyle.ts`; `src/components/domain/maps/r3f/shared/POST_PROCESSING.md`.

---
*Feature research for: v4.0 3D Ships & Encounters*
*Researched: 2026-12-01*
