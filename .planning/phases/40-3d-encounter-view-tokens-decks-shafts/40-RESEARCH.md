# Phase 40: 3D Encounter View (Tokens, Decks, Shafts) - Research

**Researched:** 2026-12-09
**Domain:** Browser 3D (React Three Fiber, three.js) encounter surface on top of the Phase 39 `ship3d` view, with Django encounter state behind it
**Confidence:** HIGH for in-repo facts (read this session); MEDIUM for library-behaviour claims (three.js and camera-controls docs fetched, not run); the decisions in the conflicts section need user confirmation before the plans lock

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Token interaction (TOKN-08)**
- **D-01:** The GM **drags** a token to move it (matches 2D). A ground-plane raycast against the **active deck floor** resolves the cell and **snaps to the grid cell**; a target-cell marker shows while dragging; release commits through the existing `move-token` API. **Camera controls are disabled for the whole drag.** Pick proxy is at least 44 px. — **Reversibility:** reversible.
- **D-02:** The same drag works in **top-down and orbit** (one code path, no top-down-only restriction).
- **D-03:** A drop must land on a **cell inside a room** (any room, including hidden ghost rooms for the GM, so monsters can be pre-placed). The drop resolves the room and sends `room_id` as 2D does; a drop outside every room **snaps the token back**. Players have no write path.
- **D-04:** A **new token is placed from the existing token palette**: the GM picks a token in the palette, then taps/clicks a cell in 3D (ground-plane raycast, snap to cell) as the 2D flow does. No palette-drag into the canvas.
- **D-05:** Players see each move live over the existing SSE token events. A drag in progress is cancelled by a view change, mirroring 2D `viewKey`/`shouldCancelDrag` behaviour.

**Token look, status, popup, fog (TOKN-08, TOKN-09)**
- **D-06:** A token is a **flat disc lying on the floor** (same idea as 2D, using the existing token images/colours). Status indicators are drawn on or beside the disc. Legibility at a shallow orbit angle is a known weakness of this choice; planner must keep the disc readable (size, outline, status icons that don't vanish edge-on) and add a parity-checklist note.
- **D-07:** Tapping a token opens a **floating in-world card** next to it, using the Phase 39 POI-card technique (clamped inside the viewport, 14 px+ text, readable at phone size, Cascadia Code). The GM card carries the edit controls the 2D `TokenPopup` has; players get a read-only card. Status indicators mirror `TokenStatusOverlay` and use icons for colour-blind legibility as doors do (39 D-08).
- **D-08:** Players see tokens **only in revealed rooms**; a token fades with its room's reveal/hide (same client-side fog as 2D, no new payload field). The GM sees every token.

**Deck switch (VIEW-07)**
- **D-09:** The GM switches decks with the existing deck control; the switch is a **crossfade of old deck to new deck (~0.4 s)** with the camera pose preserved. **Reduced-motion gets an instant cut.** At most two decks exist in the scene during the fade (budget). Player displays follow the switch over the existing wire field (`encounter_deck_id`). — **Reversibility:** reversible.
- **D-10:** **No ghost decks.** The 3D encounter view draws only the selected deck. This amends VIEW-07 ("other decks are shown as ghosts") and ROADMAP success criterion 3; update REQUIREMENTS.md, ROADMAP.md and PARITY.md rows 14 and 30 (mark row 30 `deviation-accepted`, user decision 2026-12-09, no ghosts). D-21 from v3.0 (stack only on encounter surfaces) becomes moot for 3D. The v3.0 payload fields `adjacent_decks`, `deck_hulls` stay in the payload for the 2D path; the 3D path need not consume them for ghosts.

**Shafts (VIEW-06)**
- **D-11:** Each ladder/elevator on the active deck is shown as a **stub column rising/dropping from its room with an up/down marker and the target deck's name** (e.g. `DECK B`). Not full columns between stacked decks, since no other deck is drawn. The GM can tap a shaft marker to jump to its target deck (uses the D-09 switch); players cannot.
- **D-12:** A player sees only the shafts the **existing fog-aware payload** reveals (`shaft_continuations`, `hidden_shaft_stops`, `shaftRules.ts` and the shared golden vectors decide this; the planner must read them and reuse, not re-derive). A shaft whose room is hidden has no node for players. VIEW-06 is reworded from "columns between decks" to "shaft markers on the active deck".

**Reconnect restore (VIEW-09)**
- **D-13:** A reloaded or reconnected player display returns to the same **deck, camera mode, 90° rotation and reveal state from the server wire fields**, matching every other display.
- **D-14:** The display **also restores the player's own local camera pose** (orbit/zoom/pan) on reload, persisted in `sessionStorage` per location. A **GM camera-mode change or 90° step still snaps to the shared view and overwrites the saved pose** (Phase 39 D-02 wins over the stored pose). Planner decides the storage key and staleness rule (e.g. discard if the wire mode/rotation/deck changed since save).

**Budget and parity**
- **D-15:** Re-check the Phase 39 phone budget with tokens, status indicators, shaft markers and the two-deck crossfade loaded. Token discs should be instanced or merged so they don't add a draw call each. Add PARITY.md rows for tokens, deck switch, shafts and reconnect in this phase, and a "glb ship parity" line for each behaviour (Phase 44 gate).

### Claude's Discretion
- Token disc size, outline, colours and icon art within the hologram style.
- Exact crossfade easing, the shaft stub height, marker art, and the card's attachment technique (drei `Html` or equivalent, as in Phase 39).
- How the target-cell marker and the snap-back animation look.
- Storage key and staleness rule for the saved camera pose (D-14).

### Deferred Ideas (OUT OF SCOPE)
- Ghost or stacked decks in 3D (removed from scope by the user); revisit only as its own phase if wanted later.
- Upright/billboarded token standees or 3D pawns: considered, flat disc chosen; revisit if orbit legibility fails UAT.

**Reviewed, not folded:** "Teach janus-skills to author deckplan default_view and deck rotation" (`2026-10-14-janus-skills-default-view-authoring.md`) belongs to Phase 47 / janus-skills work.

**Out of this phase (CONTEXT):** BRIDGE/STATUS/preview surfaces (41); editor (42); glb merging (44); deleting 2D (47).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VIEW-06 | Ladder/elevator shafts shown as markers on the active deck (reworded by D-11, D-12 from "3D columns between decks") | Shaft stub derivation from active-deck POIs (`overlay.poi[].shaft`, `icon`) plus the fog gate in `shaftGeometry.ts` `cleanLayers`; continuation and hidden-end wire fields; see Shafts and Conflicts 1 |
| VIEW-07 | GM switches decks; player displays follow. Ghosts removed by D-10 (reworded) | Crossfade of the selected deck only; `EncounterHologram` `sharedKey` change required (Conflicts 2); `encounter_deck_id` already on the wire |
| VIEW-09 | Reconnecting player display returns to the same deck, camera mode and reveal state | Wire fields already reach the 3D surface (`encounter_deck_id`, `encounter_projection`, `encounter_rotation_offset`, `encounter_room_visibility`); new work is the `sessionStorage` local pose (D-14) |
| TOKN-08 | GM places, selects and moves tokens in 3D; players see moves live | Ground-plane raycast (`groundPointAt`), room containment (`roomAtGrid`), mutation gate, existing `move-token` / `place-token` APIs, SSE full-payload push |
| TOKN-09 | Token status indicators and token popup work in 3D | `TokenStatusOverlay` status set and slots, `TokenPopup` controls, `PoiCard` / `AnchorTracker` / `placeFloating` card technique |
</phase_requirements>

## Summary

The Phase 39 3D encounter view already draws only the active deck (`activeDeck.ts` header: "the encounter view draws the active deck only (Phase 39 D-R3; ghost decks are Phase 40)"). D-10 (no ghosts) therefore costs no 3D code. The Phase 40 code work is four pieces: (1) a GM token layer with drag, room-only drop, palette placement, a token card and status glyphs; (2) a 400 ms crossfade between two single-deck contents; (3) shaft stubs on the active deck; (4) a `sessionStorage` local-pose store plus the camera-snap fix that lets a deck switch keep the camera. Most of the building blocks already exist and should be reused: `groundPointAt` and `roomAtGrid` in `roomPick.ts`, `ScenePicker` screen-space picking with `PICK_RADIUS_PX`, `createSelectionStore` with its role gates, `AnchorTracker` and `placeFloating` for the card, `buildShaftModel`'s fog gate, `validateShafts` and `shaftKind` in `shaftRules.ts`, and the `TokenPopup` / `TokenStatusOverlay` content.

The research found several places where the locked documents disagree with the code or with each other. They are listed first because the planner must resolve them before writing tasks. The most consequential are: a deck switch currently snaps the camera (the `sharedKey` includes `deckId`), the 2D client shows hidden-room shaft ends to players, which conflicts with CONTEXT D-12, the 2D client lets players drag player tokens while the 3D spec is GM-only, and the server move endpoint does no room, occupancy or permission checks at all.

**Primary recommendation:** Build the token layer as pure modules (pick, drag state, drop rule, visibility, glyph table, card model) tested in Vitest, with a thin R3F layer that uses one `InstancedMesh` per token type and per status. Build the crossfade as a pure timing module driving two `createSceneController` instances. Fix `sharedKey` to exclude `deckId`. Do not use per-room opacity on merged geometry; the token fade with its room is the one place where the design needs a deliberate per-bucket or shader decision (see Pitfall 2).

## Conflicts and Gaps to Resolve Before Planning

These need a decision. The planner should not silently pick one. Each has a recommended default; items marked **user** need confirmation.

### 1. Hidden-room shaft ends for players (user)
- **Locked CONTEXT D-12:** "A shaft whose room is hidden has no node for players."
- **Approved UI-SPEC (Shafts, Interaction):** "Continuations (`shaft_continuations`) and hidden shaft ends (`hidden_shaft_stops`) feed the stub set as the existing fog-aware payload reveals them."
- **Code:** the server sends `hidden_shaft_stops` deliberately (`core/encounter_shafts.py` `hidden_active_shaft_stops`: "the hidden-room ends of drawn shafts as geometry only (D-13)"). The 2D client passes them to the shaft model with no `room` key, so the fog gate is skipped (`shaftGeometry.ts:297-303` only checks fog when `stop.room !== undefined`). Players therefore see hidden-room shaft ends in 2D today.
- **Recommendation:** follow the locked D-12 for the 3D player stub set (stubs only for stops whose room is revealed; ignore `hidden_shaft_stops` on the player path). Record the 2D divergence as a PARITY row. Ask the user to confirm, because it changes what a player sees versus 2D.

### 2. A deck switch snaps the camera today (must fix)
- **Locked D-09:** "with the camera pose preserved". UI-SPEC Camera: "A deck switch does not tween the camera and does not reset the shared pose."
- **Code:** `EncounterHologram.tsx:527` passes `sharedKey={`${mode}|${yawDeg}|${deckId}`}`, and `CameraRig.tsx:158-163` runs `applyRestPoseRef.current(false)` whenever `sharedKey` changes. So every deck switch snaps every display (GM and player) to the rest pose. This is Phase 39 behaviour that D-09 changes.
- **Recommendation:** drop `deckId` from `sharedKey` (`${mode}|${yawDeg}`). Decide whether the rest pose should re-frame to the new deck's extent without a tween (the extent memo at `EncounterHologram.tsx` already recomputes from `model.key`). The CameraRig header comment and the `cameraModes` tests need updating to match.

### 3. Player token drag exists in 2D (user)
- **Locked CONTEXT D-03:** "Players have no write path." UI-SPEC: "Who: the GM only."
- **Code:** `SharedConsole.tsx` passes `onTokenMove={handleTokenMove}` to the player `EncounterView` (`isGM={false}`), and `TokenLayer.tsx:326` sets `const isTokenDraggable = (token: TokenData) => canDrag && (isGM || token.type === 'player');`. So a 2D player can drag `player`-type tokens today.
- **Recommendation:** the 3D surface is GM-only as locked (the player 3D mount passes no token callbacks). Add a PARITY row for the 2D player-drag divergence. Confirm with the user that the 2D player drag is not wanted to carry over.

### 4. Occupied-cell rule is missing from the spec
- **Code:** 2D refuses a drop on an occupied cell. `TokenLayer.tsx:266-271` (`isCellOccupied` then `console.warn('Cannot move token: cell is occupied')`). 2D placement does the same in `MapPreview.tsx` `handleDrop` (message at `MapPreview.tsx:435`, grep-confirmed).
- **Neither CONTEXT nor UI-SPEC mention it.** Snap-back on occupied cells would be required for parity.
- **Recommendation:** add the occupancy rule to the drop and placement rules (same snap-back as outside-room). Tokens may share no cell. Treat as a default needing confirmation.

### 5. The server accepts any move, so "server refuses" is mostly unreachable
- **Code:** `core/views/encounter.py:236-257` (`api_encounter_move_token`): validates only that `token_id`, `x`, `y` exist and are integers, then calls `enc.move_token(...)` with the server's own `encounter_deck_id`. `room_id` is not validated against the map, occupancy is not checked, and there is no identity check. Errors are 400 and 404 only.
- **UI-SPEC** backstop: "If the server refuses, the disc snaps back." Only a network or 404 error produces that, and the 2D GM handler does not revert on error. `src/components/gm/views/EncounterView.tsx:321-336` keeps the optimistic position and only logs.
- **Recommendation:** the 3D move handler must revert the optimistic position on any error (do not copy the 2D handler). Do not add server validation in this phase unless the user asks; note it as a known gap.

### 6. Document drift to fix in this phase (Schema Sync and planning docs)
- `REQUIREMENTS.md` still reads VIEW-06 "3D columns between decks" and VIEW-07 "other decks are shown as ghosts". Both need the D-10 and D-12 rewording. VIEW-09 needs no rewording; D-13 and D-14 add scope (the local pose) without changing its text.
- `ROADMAP.md` success criterion 3 (ghosts) needs the same amendment.
- `PARITY.md` row 30 is `pending-later-phase`; UI-SPEC and CONTEXT say `deviation-accepted`. Row 14 stays. New rows 33-41 are seeded in UI-SPEC.
- `docs/schemas/schema-encounters.md` needs no change if no wire field changes. Adding a deck id to `move-token` (see Pitfall 7) would be a wire change and must update that schema (CLAUDE.md Schema Sync).

### 7. Citations in UI-SPEC that do not match the code
- UI-SPEC cites `TokenLayer.isTokenVisible`. **No such function exists** (grep count 0). The visibility rule is inline in `TokenLayer.tsx:139-144` (`filteredTokens`). The planner should cite the inline rule.
- CONTEXT says `shaftRules.ts` "decides" fog. **It does not.** `shaftRules.ts` is the fog-free validator (`validateShafts`, its header: "The function is fog-free: callers decide which decks and stops to pass"). The fog gate is in `shaftGeometry.ts` `cleanLayers` and in the server builders (`core/encounter_shafts.py`). Reuse `validateShafts` for kind and grouping, and reuse the room-visibility rule for fog. The shared golden files (`core/tests/fixtures/shaft_vectors.json`, `shaft_size_vectors.json`, `shaft_continuation_vectors.json`) cover the validator, not the 3D stub set.
- CONTEXT and UI-SPEC both say the card uses "drei `Html` or equivalent, as in Phase 39". Phase 39 cards use the DOM path (`AnchorTracker` writes screen points to `selectionStore`; `EncounterOverlayUi` renders `PoiCard`). Only `RoomLabelLayer.tsx:21` imports drei `Html`. Recommended: the DOM path (PoiCard pattern), which costs no per-token DOM nodes in the canvas.

### 8. Shaft wire fields only ship when there are adjacent decks
- **Code:** `core/payload_builder.py:251-270`: `shaft_continuations`, `hidden_shaft_stops`, `shaft_sizes` and `deck_hulls` are all set inside `if adjacent:`, where `adjacent` is `build_adjacent_decks(...)` plus ghost shaft POIs. A single-deck location, or one whose neighbours are all hidden, sends none of them. The stub logic must work from `current_deck` POIs alone and treat the other fields as optional.
- `ADJACENT_DECK_RADIUS = 2` (`core/encounter_utils.py:14`, verbatim). Player target names are therefore visible within two levels of the active deck, and `UP`/`DOWN` beyond that. This matches UI-SPEC's name rule.

### 9. Shaft-icon POIs are already drawn as POI decals in 3D
- `ENCOUNTER_ICONS` has no `ladder` or `elevator` entry (grep found none in `src/components/domain/encounter/EncounterIcons.ts`). `iconTextures.ts` therefore returns the fallback marker for shaft POIs in 3D (`overlayContent.ts:163` calls `icons.poi(item.poi.icon)`). In 2D the same POIs are drawn through `PoiLayer` with the type icon fallback (`PoiLayer.tsx:194-195`).
- **Decide:** keep the shaft POI decal beside the new stub (2D parity), or suppress it on the 3D path. Recommended: suppress the fallback-marker decal for shaft POIs and keep the stub as the one shaft marker, documenting the divergence in PARITY. Confirm.

### 10. Palette selection is internal state
- Arming placement (D-04) needs the armed token. `TokenPalette.tsx` keeps `selectedTemplate` in local state (`handleTemplateClick` at line 113-115 sets it), and the 2D flow uses HTML5 drag data (`setData('application/json', ...)` at line 147). The 3D arming needs a lifted selection (callback from `TokenPalette` to the GM `EncounterView`), and the palette must be mounted when the 3D view is on screen. The planner must confirm the palette's mount location relative to the 3D map (`src/components/gm/EncounterPanel.tsx:453` mounts it).

### 11. The `hidden` token status
- `TokenStatus` includes `'hidden'` (`src/types/encounterMap.ts`, quoted below). 2D `Token.tsx:90` applies a hidden class (`const isHidden = data.status.includes('hidden');`). UI-SPEC's four-status table and `STATUS_OPTIONS` omit it. Decide: render nothing for `hidden` (GM dims it, players never see it), or ignore it. Recommended: GM sees the token at 0.22 and players get no node, matching a hidden room. Confirm.

### 12. Drag lock must cover the twist gesture
- `useTwistGesture` is called with `enabled: true` hard-coded (`CameraRig.tsx:78`, grep-confirmed) and attaches its own listeners. A camera-controls `enabled = false` alone does not stop it. Gate it with the drag lock.
- camera-controls documents `enabled` as "Whether or not the controls are enabled." with no statement of which inputs it covers. Its touch table lists `NONE` for `touches.two` and `touches.three` but not `touches.one`. Verify one-finger drag lock in a real browser (see Validation); fall back to `disconnect()` if needed. (Source: camera-controls README, fetched this session.)

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Token state (positions, status, room) | API / Backend (active-view state store) | Browser (optimistic local copy) | `encounter_tokens` lives in the active-view store and is pushed whole on every change; the client copy is for display and drag |
| Token move, place, remove, status APIs | API / Backend | — | Existing endpoints in `core/views/encounter.py`; the server does no room or occupancy check (Conflict 5) |
| Drag, snap, drop rule (room containment, occupancy) | Browser | — | Ground-plane raycast and grid snap are client geometry (`roomPick.ts`) |
| Fog for tokens (players) | Browser | — | Client-side, same as 2D (`AR-35-01`); the server still sends all tokens of the deck |
| Shaft stub set (fog-aware) | Browser | API / Backend (wire fields) | The server sends `hidden_shaft_stops`, continuations and names; the stub derivation is client geometry |
| Deck switch timing (crossfade) | Browser | API / Backend (`encounter_deck_id`) | The server owns the active deck; the crossfade is a pure client timing module |
| Local camera pose persistence | Browser (`sessionStorage`) | — | Per tab, per location, never sent to the server |
| Camera rest pose and GM snap | Browser | API / Backend (`encounter_projection`, `encounter_rotation_offset`) | Wire values decide the mode and yaw; the camera rig applies them |

## Standard Stack

No new packages are needed. Everything is already a dependency. The Package Legitimacy Audit is therefore not required for this phase (see that section).

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| three | 0.182.0 | Scene graph, `InstancedMesh`, raycast math | Installed (`pnpm ls three`) |
| @react-three/fiber | 9.5.0 | R3F canvas, `useFrame`, `useThree` | Installed (`pnpm ls`); used throughout `ship3d` |
| @react-three/drei | 10.7.7 | `OrbitControls` (fallback), `Html` (labels only) | Installed; `RoomLabelLayer.tsx:21` is the only `Html` user |
| camera-controls | transitive (via drei `CameraRig`) | Camera rig (`CameraControlsImpl`) | `CameraRig.tsx` replaces `OrbitControls`; version not checked |
| vitest | 2.1.9 | Unit tests (jsdom) | Installed; `vitest.config.ts` includes `src/**/__tests__/**/*.test.{ts,tsx}` |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| antd | 6.1.x (per UI-SPEC) | GM console controls and `message` | GM deck dropdown, palette and error toasts |
| Django | 5.2.7 | Encounter APIs and state | Verified by `.venv/bin/python -c "import django"` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Per-token `InstancedMesh` per type with per-instance colour | One mesh per token (simpler) | Breaks D-15 draw budget at 20+ tokens; rejected |
| Per-instance opacity for token fade | Custom shader attribute | three.js documents only per-instance matrix and colour (CITED below); a shader is needed for per-token alpha |
| drei `Html` for the token card | DOM card via `AnchorTracker` (Phase 39 POI pattern) | `Html` adds a DOM node per anchor; the DOM card path is already built and tested |

**Installation:** none.

**Version verification:** versions above were read with `pnpm ls --depth 0` and `node -p` on this checkout (2026-12-09), not from a registry.

## Package Legitimacy Audit

No external package is installed or recommended by this phase. Every library used is already in `package.json` and resolved in the local `node_modules`. No `checkpoint:human-verify` install gate is required.

## Architecture Patterns

### System Architecture Diagram

```
Player SSE payload / GM bundle
  encounter_deck_id, encounter_projection, encounter_rotation_offset,
  encounter_room_visibility, encounter_door_status, encounter_tokens (active deck only),
  location_data.map.{current_deck, adjacent_decks, shaft_continuations, hidden_shaft_stops}
        |
        v
  EncounterView (player: domain/encounter/EncounterView.tsx; GM: gm/views/EncounterView.tsx)
        |  - player: sceneInput = playerSceneInput(locationData)   (no GM data, T-38-23)
        |  - GM: latched shownMapInputs (mutation gate, T-34-28)
        v
  Ship3DView --> narrowToActiveDeck --> buildSceneModel (active deck, viewer-aware)
        |
        v
  EncounterHologram  (memo on content; sameHologram)
        |-- CameraRig (wire mode + yaw; sharedKey must exclude deckId; drag lock; twist gate)
        |-- EncounterScene (yaw group)
        |     |-- deck content: createSceneController x2 during a crossfade (NEW crossfade driver)
        |     |-- SceneLayers
        |           |-- EncounterOverlays (details, vents, POI decals)
        |           |-- TOKEN LAYER (NEW: InstancedMesh per type + per status, target marker, ghost disc)
        |           |-- SHAFT STUB LAYER (NEW: column + marker per stub)
        |           |-- ScenePicker (screen-space: token > door > poi > shaft > room)
        |           |-- RoomLabelLayer, AnchorTracker
        |-- DOM overlay (EncounterOverlayUi: PoiCard, token card (NEW), DoorMenu, ViewControls, hints)
        v
  Callbacks GM-only (move, place, remove, status, shaft jump) -> existing encounterApi -> Django
```

### Recommended Project Structure (new files, suggested)
```
src/components/domain/ship3d/
├── tokens/
│   ├── tokenPick.ts          # pure: pick radius >= 44 CSS px, token pick priority
│   ├── tokenDrag.ts          # pure: pending/dragging/commit/cancel state machine (5 px threshold)
│   ├── tokenDrop.ts          # pure: cell snap, room at cell centre, occupancy, drop verdict
│   ├── tokenVisibility.ts    # pure: player fog (room revealed; empty room_id visible), GM dim 0.22
│   ├── tokenGlyphs.ts        # pure: status -> glyph spec (shape, slot, colour, size in CSS px)
│   ├── tokenContent.ts       # builds InstancedMesh per type / per status; draw-call count
│   └── tokenCard.ts          # pure: card model (name, type, statuses, GM controls, remove two-tap)
├── scene/
│   ├── shaftStubs.ts         # pure: stub set from active-deck POIs + fog + continuations; direction; label
│   └── deckCrossfade.ts      # pure: 400 ms cubic in/out, two-deck cap, switch-during-fade, reduced motion
└── camera/
    └── poseStore.ts          # pure: sessionStorage codec, four-value match, malformed discard
```

### Pattern 1: Pure module, thin R3F glue (existing house style)
**What:** every behaviour lives in a headless module with no React and no clock; time is a parameter.
**When to use:** all new logic here. `yawDriver.ts`, `rotationTween.ts`, `sceneController.ts` (`tick(nowMs)`), `roomPick.ts`, `gestures.ts` all follow it.
**Example (existing, `ship3d/camera/gestures.ts:34`):** `export function isTap(down: PointerSample, up: PointerSample): boolean` is the template for the drag-threshold function.

### Pattern 2: Picking is analytic, not a ray test (budget-neutral)
**What:** `ScenePicker` projects anchors to screen, takes the nearest within `PICK_RADIUS_PX`, and reports only on a `pointerup` that passes `isTap`. Rooms are picked by a ground point (`groundPointAt`).
**Use for tokens:** add token anchors to `ScenePicker`'s target list (kind `'token'`) so tokens get a 44 px proxy with no mesh. For drag, `ScenePicker` reports nothing on move, so drag needs its own pointer handling in `tokenDrag.ts` (pointerdown on a token proxy, then move, then up).
**Pick priority (UI-SPEC Open Item 6):** token, door, POI, shaft stub, room. `ScenePicker.tsx` currently builds `targetsFor({doors, pois})` and room fallback; keep the same nearest-first logic.

### Pattern 3: Instanced discs and glyphs (POI decal precedent)
**What:** `overlayContent.ts` builds "POIs are one InstancedMesh per (icon texture, ghost) with a per-instance type colour" (file header). Copy that for tokens: one `InstancedMesh` per token type (up to 4), per status glyph (up to 4), one rim `LineSegments`, one target-cell marker, and one ghost disc for the drag or placement preview. Per-instance colour uses `setColorAt` (CITED: three.js InstancedMesh docs, `instanceColor` and `setColorAt`).

### Pattern 4: Memo on content, lookups through stores
**What:** `EncounterHologram` is memoised with `sameHologram`, and `EncounterCanvasContent` with `sameCanvasContent` (`EncounterHologram.tsx:303-322`, `416-438`). Anything that changes on a tap or a poll lives in a store, not in Canvas props (file header, "Memoisation rule (Phase 38)").
**For tokens:** tokens change on every SSE push (the whole active-view payload is pushed on every `sync_state`), so the token list must enter the canvas through a content key (like `overlayContentKey`) or an external store. Passing a new token object as a Canvas prop breaks the memo and rebuilds the bloom pass.

### Pattern 5: Selection store gates (defence in depth)
**What:** `createSelectionStore({ doorsAllowed, roomsAllowed })` refuses selections the viewer may not make (`selectionStore.ts:65`), and `EncounterHologram` passes `allowDoorPick` and `allowRoomPick` on top (`EncounterHologram.tsx:468`).
**For tokens:** add `tokensAllowed` (GM only) to the same options and gate `kind: 'token'` the same way. Add `'token'` and `'shaft'` to the `Selection` kind union (`selectionStore.ts:12-13`, currently `'poi' | 'door' | 'room'`).

### Anti-Patterns to Avoid
- **Per-room opacity on merged room geometry:** settled rooms are merged into one mesh per style bucket (`buildEncounterContent.ts` header: "every SETTLED room slab, outline, wall and door bar is merged into one mesh per style bucket"). A single room cannot be faded in place.
- **Re-deriving fog for shafts:** the fog gate is `cleanLayers` in `shaftGeometry.ts`; the server builders own the payload set. Reuse both.
- **Copying the 2D optimistic move without a revert:** see Conflict 5.
- **A second deck-switch code path:** the GM's `handleDeckSelect` (`gm/views/EncounterView.tsx:202-215`) already calls `encounterApi.switchLevel(deck.level, deck.id)`. Shaft-stub taps must use the same call.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Screen point to floor cell | A new raycast or matrix path | `groundPointAt(screen, camera, size, root, groundY)` in `ui/roomPick.ts` | Already handles the orthographic and perspective cameras, the yaw group, and non-finite input |
| Cell to room | A new containment test | `roomAtGrid(rooms, gx, gy)` in `ui/roomPick.ts` | Smallest-area wins; same polygon, circle and rect logic as the room pick |
| Tap versus drag | A new timer or distance rule | `isTap` and `TAP_MAX_MOVE_PX` / `TAP_MAX_MS` in `camera/gestures.ts`; a separate 5 px drag threshold (2D `DRAG_THRESHOLD`) | Camera tap rule must stay as is for rooms and doors (UI-SPEC Open Item 7) |
| Nearest-in-radius picking | A new proxy mesh | `pickNearest` and `PICK_RADIUS_PX` in `camera/gestures.ts` | Zero draw calls, 44 px target |
| Card placement and clamp | A new layout | `placeFloating`, `anchorVisible`, `VIEWPORT_MARGIN_PX`, `ANCHOR_OFFSET_PX` in `camera/floatingPlacement.ts` | Phase 39 POI card rule (16 px margin, flip) |
| Card anchoring to a 3D point | drei `Html` per token | `AnchorTracker` plus the selection store | No DOM node per token in the canvas |
| Shaft kind and grouping | A new validator | `validateShafts` and `shaftKind` in `geometry/shaftRules.ts` | Canonical mirror of `core/encounter_shafts.py`; golden vectors pin it |
| Shaft footprint | A new size parser | `normalizeShaftSize` / `normalizeShaftSizes` in `shaftRules.ts` | Golden vectors cover it (`shaft_size_vectors.json`) |
| Ease curve for the crossfade | A new curve | `easeInOutCubic` in `camera/rotationTween.ts:28` (module-private; export it) | UI-SPEC wants the same curve as the 90-degree yaw; do not duplicate |
| Two-deck render path | A second scene system | `createSceneController` instances (one per deck) under `EncounterScene` | Controller already owns partition, dispose and geometry cache |
| Local pose storage | An ad hoc store | A pure codec module with an injected storage object | `sessionStorage` is not used anywhere in `src/` today (grep); keep it testable |
| Status glyph art | An icon library | Drawn sprites or `InstancedMesh` shapes (UI-SPEC: no icon library) | Shape carries the meaning |

**Key insight:** the 2D token logic is the behaviour reference, but its geometry (SVG coordinates, `getGridCellViaView`, `screenToSVG`) does not transfer. Only the rules transfer: 5 px threshold, room containment at the cell centre (`findRoomAtCell` uses `px = gridX + 0.5`, `TokenLayer.tsx:149-150`), occupancy, GM bypass of room visibility on drop (`TokenLayer.tsx:280`), and cancel on view change (`shouldCancelDrag`, `viewTransition.ts:180-186`).

## Runtime State Inventory

Not applicable. Phase 40 is a feature phase, not a rename, refactor or migration. The only persisted state it adds is the browser `sessionStorage` pose (client-side, per tab).

## Common Pitfalls

### Pitfall 1: A deck switch snaps the camera (Conflict 2)
**What goes wrong:** the crossfade keeps the pose but the rig snaps to rest anyway.
**Why it happens:** `sharedKey` includes `deckId` (`EncounterHologram.tsx:527`), and `CameraRig` snaps on any `sharedKey` change (`CameraRig.tsx:158-163`).
**How to avoid:** remove `deckId` from `sharedKey`. Add a test that a deck-only change leaves the controls' position unchanged.
**Warning signs:** the camera jumps to the top-down rest pose on every GM deck change.

### Pitfall 2: Per-token fade with a room cannot use material opacity
**What goes wrong:** tokens inside merged geometry, or one `InstancedMesh` per type, cannot fade one room's tokens without fading all of them.
**Why it happens:** rooms are merged per style bucket (`buildEncounterContent.ts`), and three.js documents only per-instance matrix and colour for `InstancedMesh` (CITED: https://threejs.org/docs/pages/InstancedMesh.html, fetched this session).
**Options (planner decides):**
- (a) One `InstancedMesh` per (type, room): many draw calls. Only acceptable if the room count with tokens stays small; breaks D-15 for a large deck. Not recommended.
- (b) Per-instance alpha via a custom shader attribute on the disc material (`onBeforeCompile` or a `ShaderMaterial`), one `InstancedMesh` per type. One extra material. Recommended.
- (c) Fade the whole token layer on the room's reveal by scaling the disc to zero, not by alpha. Simplest; visually different from the 400 ms fade the UI-SPEC specifies.
**Warning signs:** a token pops in or out at the end of a 400 ms reveal, or a hidden room's tokens remain visible for a GM at full opacity.

### Pitfall 3: Baked dim in per-build materials
**What goes wrong:** a crossfade that overwrites `material.opacity` loses the 0.22 GM ghost dim.
**Why it happens:** materials are created per build with the dim baked in: `createHoloMaterial(style.color, style.fill * dim)` (`buildEncounterContent.ts:213-215`), and overlay ghosts use `opacity: ghost ? HIDDEN_ROOM_DIM : 1` (`overlayContent.ts:178`).
**How to avoid:** store each material's base opacity in `userData` at build time and set `material.opacity = base * fade`.

### Pitfall 4: Two controllers and the geometry cache
**What goes wrong:** sharing one `NodeGeometryCache` between the outgoing and incoming controllers lets one rebuild prune the other's geometry (`sceneController.ts:209`, `cache.prune(live)` keeps only the controller's own live keys).
**How to avoid:** give each controller its own cache (the default: `options.cache ?? createNodeGeometryCache()`). Accept the duplicate geometry for at most two decks.

### Pitfall 5: The memo and the token stream
**What goes wrong:** every SSE push re-renders the canvas children and rebuilds the bloom pass.
**Why it happens:** `sameCanvasContent` compares only model, overlay key, visibility, door status and a few flags (`EncounterHologram.tsx:303-322`). A new token object is not in that list, so it must be added as a content key or moved to a store.
**How to avoid:** a `tokenContentKey(tokens, viewer)` string in the memo, with a test that an identical token payload does not change the key.

### Pitfall 6: Outgoing deck tokens during a crossfade
**What goes wrong:** the outgoing deck's discs show the incoming deck's tokens, or vanish at the start of the fade.
**Why it happens:** the payload carries only the current deck's tokens (`core/payload_builder.py:135-137`, `get_tokens_for_location(slug, encounter_deck_id)`). When `encounter_deck_id` changes, the old deck's token list is gone from the wire.
**How to avoid:** snapshot the token map of the outgoing deck at the moment the deck id changes, and keep that snapshot for the fade (the planner decides where the snapshot lives). The GM's latched `shownMapInputs` (`gm/views/EncounterView.tsx:445`) holds the old bundle's tokens only while the bundle is not current, which is a different trigger.

### Pitfall 7: A token move hits the server's deck, not the displayed one
**What goes wrong:** a drag on the old deck during a switch moves the token id on the new deck, or returns 404.
**Why it happens:** `api_encounter_move_token` reads `encounter_deck_id` from server state and takes no deck argument (`core/views/encounter.py:255-257`).
**How to avoid:** route every token callback through the existing mutation gate (`mapMutationProps`, `gm/views/EncounterView.tsx:450-472`), which withholds callbacks until the shown bundle is current. Do not add a deck id to the API in this phase (it would be a wire change and a Schema Sync update) unless the user asks.

### Pitfall 8: The crossfade must not run on first paint or reconnect
**What goes wrong:** a player reload animates a fade from nothing.
**How to avoid:** start a crossfade only on a change of `deckId` after the first mount, and record the mount deck id.

### Pitfall 9: A deck switch must cancel a drag and close the card
**Already handled:** `EncounterHologram.tsx:475-477` clears the selection on a deck change. The token drag state must also reset on `deckId`, `mode` or `yaw` change (`shouldCancelDrag` rule).

### Pitfall 10: Shaft stub derivation with a single stop and no neighbours
**What goes wrong:** a shaft with one stop on the active deck and no neighbour gets no stub, or a stub with no direction.
**How to avoid:** a stub needs a direction. Derive it from (a) a neighbouring stop of the same shaft on a higher or lower level, or (b) a `shaft_continuations` entry for that shaft (direction given, position from the active deck's stop). Emit at most one stub per (shaft, direction) on the active deck. Test: zero, one, many, and a shaft with both directions.

### Pitfall 11: Continuations carry no position
**What goes wrong:** a continuation entry is treated as a stop.
**Why it happens:** `shaft_continuations` returns only `{shaft, direction}` (`core/encounter_shafts.py:688-725`, docstring: "`[{'shaft', 'direction'}]`"). The stub position must come from the active deck's own stop for that shaft.

### Pitfall 12: The drop cell convention
**What goes wrong:** a drop one cell off resolves the wrong room.
**How to avoid:** convert ship-root ground coordinates to grid coordinates as `x = wx + centre.cx`, `y = wz + centre.cy` (inverse of `gridToWorld`, verified below), take the cell index as `Math.floor`, and test containment at the cell centre (`+ 0.5`), as `findRoomAtCell` does. The floor convention is ASSUMED until `getGridCellViaView` is read by the planner.

### Pitfall 13: Non-finite or malformed stored pose
**How to avoid:** the codec must reject anything that is not a finite number in the expected shape, and any JSON parse error, and must discard the entry (UI-SPEC: "Malformed entry: a parse failure discards the entry and shows the shared pose").

### Pitfall 14: Amber reserved
The player token disc is amber (`#8b7355`, the existing `GLOW_COLORS.player`). UI-SPEC adds it to the accent-reserved list (Open Item 2). Shafts and PANICKED use teal. Do not introduce any other amber on the floor.

## Code Examples

Verified in-repo values are quoted verbatim, as the provenance rule requires. Signatures marked `[ASSUMED]` are proposals, not existing code.

### Existing drag and tap constants (2D reference)
```ts
// src/components/domain/encounter/TokenLayer.tsx:96 (verbatim)
  const DRAG_THRESHOLD = 5;
```
```ts
// src/components/domain/ship3d/camera/gestures.ts:14,16,18 (verbatim)
export const TAP_MAX_MOVE_PX = 10;
export const TAP_MAX_MS = 300;
export const PICK_RADIUS_PX = 22;
```

### Ground point to grid cell to room (composition of existing helpers)
```ts
// [ASSUMED] composition; groundPointAt and roomAtGrid exist in ui/roomPick.ts
// groundY = floorY + ROOM_T  (RoomPickInput.groundY: "Ship-root Y of the room slab top (deck floor Y plus ROOM_T)")
const p = groundPointAt(screen, camera, size, root, floorY + ROOM_T); // ship-root {x, z}
if (!p) return null;
const gx = p.x + centre.cx;            // inverse of gridToWorld
const gy = p.z + centre.cy;
const cellX = Math.floor(gx), cellY = Math.floor(gy);
const roomId = roomAtGrid(rooms, cellX + 0.5, cellY + 0.5); // cell centre, as TokenLayer.findRoomAtCell
// roomId === null -> snap back (no commit); occupied cell -> snap back (Conflict 4)
```

### The verbatim contract used above
```ts
// src/components/domain/ship3d/scene/contract.ts:22 (verbatim)
export const ROOM_T = 0.12;
// src/components/domain/ship3d/scene/contract.ts:46-47 (verbatim)
export function gridToWorld(x: number, y: number, centre: Centre): [number, number] {
  return [x - centre.cx, y - centre.cy];
```

### Shaft kind type (verbatim)
```ts
// src/components/domain/encounter/geometry/shaftRules.ts:33 (verbatim)
export type ShaftKind = 'ladder' | 'elevator';
```

### Token and status types (verbatim)
```ts
// src/types/encounterMap.ts:7-8 (verbatim)
export type TokenType = 'player' | 'npc' | 'creature' | 'object';
export type TokenStatus = 'wounded' | 'dead' | 'panicked' | 'stunned' | 'hidden';
```

### Token colours (verbatim)
```ts
// src/components/domain/encounter/Token.tsx:25-30 (verbatim)
const GLOW_COLORS = {
  player: '#8b7355',    // amber
  npc: '#4a6b6b',       // teal
  creature: '#6b4a4a',  // burgundy
  object: '#5a5a5a',    // gray
};
```

### Dim and budget constants (verbatim)
```ts
// src/components/domain/hologram/hologramStyle.ts:47 (verbatim)
export const HIDDEN_ROOM_DIM = 0.22;
// src/components/domain/ship3d/scene/drawBudget.ts:13 (verbatim)
export const DRAW_CALL_BUDGET = 150;
// core/encounter_utils.py:14 (verbatim)
ADJACENT_DECK_RADIUS = 2
```

### Shaft colours (verbatim, 2D reference)
```ts
// src/components/domain/encounter/renderer/ShaftLayer.tsx:48-51 (verbatim)
const KIND_COLOR: Record<ShaftKind, string> = {
  ladder: COLORS.amberBright,
  elevator: COLORS.tealBright,
};
```

### The camera snap that must change (verbatim)
```tsx
// src/components/domain/ship3d/EncounterHologram.tsx:527 (verbatim)
          sharedKey={`${mode}|${yawDeg}|${deckId}`}
// src/components/domain/ship3d/camera/CameraRig.tsx:158-163 (verbatim)
  useLayoutEffect(() => {
    if (!controlsRef.current) return;
    applyRestPoseRef.current(false);
    report(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedKey]);
```

### The server-side fog gate that the 2D shaft model applies (verbatim)
```ts
// src/components/domain/encounter/geometry/shaftGeometry.ts:297-303 (verbatim)
      let dim = false;
      if (stop.room !== undefined) {
        if (!isActiveLayer && collidingRoomIds?.has(stop.room)) continue;
        if (isRoomVisible && !isRoomVisible(stop.room)) {
          if (isGM !== true) continue;
          dim = true;
        }
      }
```

### The wire guard that hides shaft fields without neighbours (verbatim)
```python
# core/payload_builder.py:251-252 (verbatim)
            if adjacent:
                map_dict['adjacent_decks'] = adjacent
```

### The server move handler (verbatim, no room, occupancy or identity check)
```python
# core/views/encounter.py:236-238 (verbatim)
@csrf_exempt
@post_json
def api_encounter_move_token(request, data):
```

### Two-deck crossfade skeleton [ASSUMED]
```ts
// [ASSUMED] proposed API; easing to be exported from rotationTween.ts (easeInOutCubic is private there)
export function crossfadeOpacity(elapsedMs: number, durationMs = 400): { out: number; in: number; done: boolean } {
  const t = Math.min(1, Math.max(0, elapsedMs / durationMs));
  const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // cubic in/out
  return { out: 1 - e, in: e, done: t >= 1 };
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| 2D ghost decks above and below, 0.7 s slide (`useDeckStackMotion`) | 3D: active deck only, 400 ms crossfade (CONTEXT D-09, D-10) | Phase 40 decision, 2026-12-09 | Stack and slide code stays for 2D until Phase 47 |
| Shaft columns between stacked decks (2D `ShaftLayer`) | 3D: stub on the active deck with target name or UP/DOWN | Phase 40 D-11, D-12 | Shaft columns between decks are not drawn in 3D |
| Full 2D token popup with immediate REMOVE | 3D card: REMOVE TOKEN then CONFIRM REMOVE (two taps, 3 s revert) | UI-SPEC Open Item 5 (pending confirmation) | Deliberate departure, needs parity note |

**Deprecated/outdated (for this phase):**
- `EncounterSurface` in `Ship3DView.tsx` has no token or shaft fields; these must be added (token list, token callbacks, the crossfade inputs).
- `UI-SPEC` Open Items 1 and 2 are marked resolved or pending inconsistently with CONTEXT (see Conflicts 1 and 3).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The 2D grid cell index convention is `Math.floor` of the continuous grid coordinate | Pitfall 12, Code Examples | A drop lands one cell off; the room test uses the wrong cell |
| A2 | camera-controls `enabled = false` may not block one-finger touch drag (docs silent; touch table has no `NONE` for `touches.one`) | Conflict 12 | Camera moves during a token drag on touch |
| A3 | Players seeing hidden-room shaft ends in 2D is intended behaviour (D-13 amendment) rather than an oversight | Conflict 1 | The player stub set differs from the user's intent |
| A4 | Token drop and placement should also refuse occupied cells (2D parity) | Conflict 4 | Two tokens on one cell in 3D only |
| A5 | `hidden` token status should be GM-dimmed and player-invisible | Conflict 11 | A GM-hidden token shows to players, or is missing for the GM |
| A6 | Shaft POI decals should be suppressed on the 3D path | Conflict 9 | Duplicate or fallback-marker artwork beside the stub |
| A7 | A two-controller crossfade fits the 150 draw-call budget at a two-deck peak | Validation, Performance | Budget exceeded on a large deck; needs the demeter or cronus measurement |
| A8 | The client copy of tokens is the only source for the outgoing deck during a fade (Pitfall 6) | Common Pitfalls | Wrong tokens shown during the fade |
| A9 | `camera-controls` is a transitive dependency (not checked in `package.json`) | Standard Stack | Version statement wrong; no code impact |

**If this table is empty:** not applicable; A1-A9 need confirmation or a check before the plans lock. A1, A2 and A7 can be checked in code or in a browser during execution.

## Open Questions (RESOLVED)

All nine were resolved on 2026-12-09, after this research was written. Where a CONTEXT decision differs from the recommendation above, the decision wins.

1. **Hidden-room shaft ends for players (Conflict 1).** RESOLVED by CONTEXT D-17 (user): players get no stub for a stop in an unrevealed room; the 2D divergence is recorded in PARITY.md.
2. **Frame on deck switch (Conflict 2).** RESOLVED by CONTEXT D-19 (user), overriding the re-frame recommendation: the camera keeps its current pose on a deck switch; RESET VIEW re-frames on demand.
3. **Player token drag (Conflict 3).** RESOLVED by CONTEXT D-16 (user), overriding the GM-only recommendation: players can drag their own `player`-type tokens, as in 2D; the server enforces this (plan 40-01, GM = authenticated and `is_staff`).
4. **Occupancy (Conflict 4).** RESOLVED by CONTEXT D-20: drops and placements onto an occupied cell are refused (server 409, plan 40-01; client snap back, plan 40-03).
5. **Shaft POI decals (Conflict 9).** RESOLVED by CONTEXT D-23: the fallback decal is suppressed on the 3D path.
6. **Hidden status (Conflict 11).** RESOLVED by CONTEXT D-22: the GM sees the token dimmed at 0.22; players get no node.
7. **Stub tap broadcast (UI-SPEC Open Item 8).** RESOLVED by CONTEXT D-18 (user): a GM stub tap goes through `handleDeckSelect` and every player display follows.
8. **Live pose versus reload (UI-SPEC Open Item 9).** RESOLVED by CONTEXT D-14 and D-19: a deck switch keeps the live local pose (D-19); a reload restores the stored pose only when location, projection, rotation and deck all still match (D-14 staleness rule, plan 40-05 `poseStore`).
9. **Palette mount (Conflict 10).** RESOLVED by plan 40-09 Task 2: the existing GM slide-out `TokenPalettePanel` mounts `TokenPalette` alongside the 3D map, with arming lifted into the GM encounter view (`armedTemplate`, `onArmTemplate`); the slide-out closes on arming so the map is visible.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Vitest, typecheck, build | Yes | v24.19.0 | — |
| pnpm | `pnpm vitest run`, `pnpm run typecheck`, `pnpm run build` | Yes | `/home/gjohnson/.npm-global/bin/pnpm` | — |
| node_modules | All frontend commands | Yes | three 0.182.0, R3F 9.5.0, drei 10.7.7, vitest 2.1.9 | — |
| Python venv | Django tests | Yes | `.venv/bin/python`, Django 5.2.7 | — |
| Google Chrome | Real-browser checks (drag, orbit, crossfade, reload) | Yes | `/usr/bin/google-chrome` | Playwright chromium cache also present (`~/.cache/ms-playwright`: chromium-1140, chromium-1234) |
| Playwright | Scripted browser checks | Playwright cache present; `playwright` binary not checked on PATH | — | Manual check on the GM device (UI-SPEC) |
| Context7 MCP | Library doc lookup | Not in this session's tool list | — | WebFetch of official docs (used for three.js and camera-controls) |
| GSD `gsd-tools` seam | `research-plan` query | Present at `/home/gjohnson/.claude/gsd-core/bin/gsd-tools.cjs` | — | Its `research-plan` items required Context7, which was unavailable; fell back to official docs |
| `JANUS_DEV_3D` flag | 3D surfaces are dev-gated (`dev_3d` in payload) | Config-dependent | — | Set it for browser checks; not verified in this session |

**Missing dependencies with no fallback:** none.

**Missing dependencies with fallback:** Context7 (WebFetch fallback used).

**Operational precondition (project memory):** `runserver` serves the unhashed Vite build. After any frontend change, run `pnpm run build` and hard-refresh (Ctrl+Shift+R) before a browser check.

## Validation Architecture

> Nyquist validation is enabled (no `nyquist_validation: false` seen in the phase config; the Phase 39 VALIDATION file used the same pattern).

### Test Framework
| Property | Value |
|----------|-------|
| Framework (frontend) | Vitest 2.1.9, jsdom environment (`vitest.config.ts`), include `src/**/__tests__/**/*.test.{ts,tsx}` |
| Framework (backend) | Django test runner (`manage.py test`), Django 5.2.7 |
| Config file | `vitest.config.ts`; Django settings via `SECRET_KEY` env |
| Quick run (frontend) | `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter/geometry` |
| Quick run (backend) | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_shafts core.tests.test_encounter_state core.tests.test_payload_builder` |
| Full suite | `pnpm vitest run && pnpm run typecheck && SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core` |
| Optional | `pnpm run deadcode` (knip) before the phase gate |

**Baseline measured this session:**
- `pnpm vitest run` on four targeted files (`drawBudget`, `shaftRules`, `roomPick`, `selectionStore`): 4 files, 184 tests passed, 1.5 s.
- Django `core.tests.test_encounter_shafts core.tests.test_encounter_state core.tests.test_payload_builder`: 240 tests OK.
- The full Vitest and Django baselines were not run this session. Phase 39 recorded 1623 Vitest tests; re-measure before the phase gate.

### Phase Requirements to Test Map

| Req ID | Behaviour | Test Type | Automated Command | File Exists? |
|--------|-----------|-----------|-------------------|--------------|
| TOKN-08 | Pick proxy at least 44 CSS px at every zoom | unit | `pnpm vitest run src/components/domain/ship3d/tokens/__tests__/tokenPick.test.ts` | ❌ Wave 0 |
| TOKN-08 | Drag starts at 5 CSS px; sub-threshold release is a tap | unit | `pnpm vitest run src/components/domain/ship3d/tokens/__tests__/tokenDrag.test.ts` | ❌ Wave 0 |
| TOKN-08 | Drop: inside a room (hidden included for GM) commits; outside any room or on an occupied cell snaps back, no commit | unit | `pnpm vitest run src/components/domain/ship3d/tokens/__tests__/tokenDrop.test.ts` | ❌ Wave 0 (uses `roomPick` containment, `ui/__tests__/roomPick.test.ts` exists) |
| TOKN-08 | Cancel on view change (mode, yaw, deck), Escape, pointer cancel; no commit | unit | `pnpm vitest run src/components/domain/ship3d/tokens/__tests__/tokenDrag.test.ts` | ❌ Wave 0 |
| TOKN-08 | Camera drag lock: controls disabled for the drag, twist gesture ignored | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/useTwistGesture.test.tsx src/components/domain/ship3d/camera/__tests__/cameraControls.actions.test.ts` | ✅ extend |
| TOKN-08 | Placement: armed palette, tap room cell calls place with room id, disarms after one; CANCEL PLACE | unit | `pnpm vitest run src/components/domain/ship3d/tokens/__tests__/tokenPlacement.test.ts` | ❌ Wave 0 |
| TOKN-08 | Optimistic move reverts on any error | unit | `pnpm vitest run src/components/gm/views/__tests__/EncounterView.locationChange.test.tsx` | ✅ extend (new case) |
| TOKN-08 | Player surface gets no token callbacks; no drag, no placement | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx src/components/domain/ship3d/__tests__/EncounterHologram.gm.test.tsx` | ✅ extend |
| TOKN-08 | Move, place, remove and status update persist and return the tokens | integration | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_state` | ✅ exists (no new HTTP-level test planned) |
| TOKN-08 | Tokens: one `InstancedMesh` per type and per status; token draw calls within the budget | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts` | ✅ extend |
| TOKN-09 | Four statuses map to four distinct shapes and fixed slots (WOUNDED top-right, STUNNED top-left, DEAD centred, PANICKED dashed rim) | unit | `pnpm vitest run src/components/domain/ship3d/tokens/__tests__/tokenGlyphs.test.ts` | ❌ Wave 0 |
| TOKN-09 | Card content: name 16 px, type and status 14 px or larger; GM status rows toggle; REMOVE two-tap with 3 s revert; player read-only | unit (component) | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/TokenCard.test.tsx` | ❌ Wave 0 (template: `ui/__tests__/PoiCard.test.tsx`) |
| TOKN-09 | Card placement clamps inside the viewport, 16 px margin | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/floatingPlacement.test.ts` | ✅ exists |
| VIEW-06 | Stub set: stops on the active deck only; direction from neighbouring level or continuation; zero, one, many, both directions | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts` | ❌ Wave 0 |
| VIEW-06 | Player: stops in hidden rooms excluded (Conflict 1 default); name only when target in `adjacent_decks`; else UP or DOWN | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts` | ❌ Wave 0 |
| VIEW-06 | Name rule: cut at ` - `, uppercase, 12 characters with ellipsis; full name in the title | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts` | ❌ Wave 0 |
| VIEW-06 | GM stub tap jumps through the deck switch call (same path as the dropdown) | unit | `pnpm vitest run src/components/domain/ship3d/ui/__tests__/selectionStore.test.ts` | ✅ extend |
| VIEW-06 | Server shaft fields unchanged (regression) | integration | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_encounter_shafts core.tests.test_payload_builder` | ✅ exists |
| VIEW-07 | Crossfade 400 ms, cubic in/out, both decks on the same frame; at most two decks; switch during fade ends the old fade at once; reduced motion cut; no fade on first paint | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/deckCrossfade.test.ts` | ❌ Wave 0 |
| VIEW-07 | A deck-only change does not change `sharedKey` (no camera snap) | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/cameraModes.test.ts` | ✅ extend |
| VIEW-07 | Only the selected deck is drawn (no ghost nodes); node count stays within the active deck | unit | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts src/components/domain/ship3d/scene/__tests__/encounterTracer.test.ts` | ✅ extend |
| VIEW-07 | Player follows `encounter_deck_id` through `Ship3DView` `activeDeckId` | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/Ship3DView.test.tsx` | ✅ extend |
| VIEW-09 | Pose codec: stored only with the four wire values (location slug, projection, rotation, deck id); restored only on a full match; malformed or non-finite entry discarded; RESET VIEW clears; GM mode or 90-degree change overwrites | unit | `pnpm vitest run src/components/domain/ship3d/camera/__tests__/poseStore.test.ts` | ❌ Wave 0 |
| VIEW-09 | Wire restore of deck, projection, rotation and visibility on the player payload | integration | `SECRET_KEY=ci-test-secret-key .venv/bin/python manage.py test core.tests.test_payload_builder core.tests.test_encounter_view_state` | ✅ exists |
| VIEW-09 | Reload restores deck, mode, rotation, reveal and local pose | manual (browser) | Build, then hard-refresh player display, see Manual checks | — |
| All | Draw calls for tokens, status glyphs, shaft stubs and two-deck peak stay at or under 150 on the largest test deckplan | unit (fixture) + device | `pnpm vitest run src/components/domain/ship3d/scene/__tests__/drawBudget.test.ts` | ✅ extend with a demeter or cronus fixture |
| All | A token change does not rebuild canvas children (memo key) | unit | `pnpm vitest run src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx` | ✅ extend |
| All | Type safety across the new surface | typecheck | `pnpm run typecheck` | ✅ |

### Sampling Rate
- **Per task commit:** the quick run command for the touched directory.
- **Per wave merge:** `pnpm vitest run src/components/domain/ship3d src/components/domain/encounter` plus the Django quick run when the backend changed.
- **Phase gate:** full suite green (both commands), plus `pnpm run build`, before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `src/components/domain/ship3d/tokens/__tests__/tokenPick.test.ts`, `tokenDrag.test.ts`, `tokenDrop.test.ts`, `tokenPlacement.test.ts`, `tokenGlyphs.test.ts`: cover TOKN-08 and TOKN-09 pure rules
- [ ] `src/components/domain/ship3d/ui/__tests__/TokenCard.test.tsx`: card content and controls (template `PoiCard.test.tsx`)
- [ ] `src/components/domain/ship3d/scene/__tests__/shaftStubs.test.ts`: VIEW-06 stub set, name rule, fog
- [ ] `src/components/domain/ship3d/scene/__tests__/deckCrossfade.test.ts`: VIEW-07 timing
- [ ] `src/components/domain/ship3d/camera/__tests__/poseStore.test.ts`: VIEW-09 codec and staleness
- [ ] Fixture for the draw-call peak with tokens, stubs and a two-deck fade: reuse `scene/__tests__/helpers/deckplanFixture.ts`, or add a demeter or cronus fixture (UI-SPEC names `demeter deck_a` or `cronus`; not located in this session)
- [ ] Framework install: none needed

### Manual and Real-Browser Checks (not unit-testable)
Run after `pnpm run build` and a hard refresh. Do not run phone-size checks on `/terminal/` (project rule).
- Drag a token on the GM display with a touch device and a mouse: the camera stays still during the drag, and the disc follows the cell snap (UI-SPEC Verification Notes). Confirms Conflict 12.
- Orbit legibility of flat discs near the 80-degree polar limit (UI-SPEC Open Item 15). Decides whether the deferred standee path is needed.
- Crossfade smoothness on a mid-range phone (UI-SPEC). Frame rate is a device check, not a unit check.
- Reconnect a player display mid-session: deck, mode, rotation, reveal and local pose restored (VIEW-09).
- iOS WebGL on the touch GM device with tokens loaded (Phase 39 ROADMAP note).

## Security Domain

Required: `security_enforcement` is not set to false in this project's config (absent means enabled).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No change | Trusted-network model (`AR-35-01`, REQUIREMENTS "Uploads keep the current trusted-network model"); not in scope |
| V3 Session Management | Partial | `sessionStorage` pose is per tab and holds only numbers and a slug; no tokens or credentials |
| V4 Access Control | Yes (existing gap) | The move, place, remove and status endpoints (`core/views/encounter.py:236-325`) have no auth check. GM-only writes are enforced in the UI only (`mapMutationProps`, `sameCanvasContent`, the player mount passing no callbacks). Pre-existing; this phase must not claim a server control it does not add |
| V5 Input Validation | Yes | Token `name` and `image_url` are authored or user strings. Render names through React (escaped DOM, UI-SPEC's card is DOM). Load token textures only from the existing `token-images` endpoint or same-origin paths; reject other schemes. Pose codec validates every field |
| V6 Cryptography | No | None introduced |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Hidden-room tokens reach player browsers in the payload | Information disclosure | Accepted risk `AR-35-01` (client-side fog). The spec's "no node" guarantee is a rendering rule, not data protection; `encounter_tokens` is sent unfiltered for the deck (`core/payload_builder.py:135-137`). Say so in the PARITY row |
| Hidden-room shaft ends reach players (2D already does) | Information disclosure | Conflict 1: follow D-12 on the 3D path; record the 2D divergence |
| Unauthenticated move, place or remove | Tampering | Pre-existing; out of scope for this phase unless the user asks (Conflict 5) |
| Malformed or hostile `sessionStorage` value | Tampering / DoS | Codec rejects non-finite or wrong-shape values and discards them (Pitfall 13) |
| Many tokens or many distinct token images | DoS (GPU) | Cap distinct token textures at 8 per deck (UI-SPEC Open Item 10); instanced discs |
| Crafted shaft POI or continuation data | Tampering (layout) | Reuse the validators (`validateShafts`, `normalizeShaftSize`) and the sanitising pattern in `deckStack.ts` (drop entries with a `room` key) |

## Sources

### Primary (HIGH confidence, read this session)
- `.planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-CONTEXT.md` (read in full)
- `.planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-UI-SPEC.md` (read in full)
- `.planning/phases/40-3d-encounter-view-tokens-decks-shafts/40-DISCUSSION-LOG.md` (audit trail only)
- `.planning/REQUIREMENTS.md` (read in full)
- `src/components/domain/ship3d/EncounterHologram.tsx` (read in full)
- `src/components/domain/ship3d/EncounterScene.tsx` (read in full)
- `src/components/domain/ship3d/scene/sceneController.ts` (read in full)
- `src/components/domain/ship3d/Ship3DView.tsx` (read in full)
- `src/components/domain/ship3d/scene/activeDeck.ts` (read in full)
- `src/components/domain/encounter/TokenLayer.tsx` (read in full)
- `src/components/domain/encounter/Token.tsx`, `TokenPopup.tsx`, `TokenStatusOverlay.tsx` (targeted reads and grep)
- `src/components/domain/encounter/geometry/shaftRules.ts` (header and grep), `shaftGeometry.ts` (targeted reads)
- `src/components/domain/ship3d/ui/roomPick.ts`, `selectionStore.ts`, `ScenePicker.tsx`, `AnchorTracker.tsx` (targeted reads)
- `src/components/domain/ship3d/camera/gestures.ts`, `CameraRig.tsx` (targeted reads)
- `src/components/domain/ship3d/scene/contract.ts` (targeted reads)
- `src/components/gm/views/EncounterView.tsx`, `src/components/gm/MapPreview.tsx` (targeted reads)
- `src/entries/SharedConsole.tsx` (grep and targeted reads), `src/components/domain/encounter/EncounterView.tsx` (targeted reads)
- `core/views/encounter.py`, `core/payload_builder.py`, `core/encounter_state.py` (targeted reads); `core/views/active_view.py:34-38` (`sync_state` broadcasts the enriched payload to every SSE client)
- `core/encounter_utils.py:14`, `core/encounter_shafts.py` (`shaft_continuations`, `hidden_active_shaft_stops`, docstrings)
- `.planning/PARITY.md` rows 14 and 30 (grep)

### Secondary (MEDIUM confidence, official docs fetched this session)
- [CITED: https://threejs.org/docs/pages/InstancedMesh.html] per-instance data is `instanceMatrix` and `instanceColor` (`setColorAt`); no per-instance opacity is documented
- [CITED: https://github.com/yomotsu/camera-controls] `enabled` boolean "Whether or not the controls are enabled."; `disconnect()` disables drag control; `ACTION.NONE` listed for `touches.two` and `touches.three`; `controlstart` and `controlend` events

### Tertiary (LOW confidence, marked ASSUMED)
- Grid cell floor convention (A1)
- Suggested function names and module paths in this document (proposals, not existing code)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH for versions (`pnpm ls`); no new packages.
- Architecture: HIGH for the in-repo seams (read this session); MEDIUM for the crossfade and per-token fade design (Pitfalls 2 and 4), which need a prototype.
- Pitfalls: HIGH for the code-verified ones (1, 3, 4, 5, 6, 7, 8); MEDIUM for 2 and 10 (design options).
- Conflicts: HIGH that they exist (quoted both sides); the resolution needs the user.

**Project Constraints (from CLAUDE.md):**
- Schema Sync: when changing `core/models.py`, `core/data_loader.py`, `data/campaign/**`, `data/galaxy/**`, `data/ships/**`, encounter map or POI fields, or the JANUS context shape, update the matching file under `docs/schemas/` in the same commit. Never edit `janus-skills/resources/schema-*.md`. This phase changes no wire field if Pitfall 7 is avoided; if one changes, update `docs/schemas/schema-encounters.md`.
- Players are read-only (no modifying without GM approval). The 3D player surface has no write path.
- Mobile: `/terminal/` is never tested on a phone. Skip phone-size checks in UAT and verification; the draw-call budget (150) is a unit check, which is not a phone-size check.
- UI: Teal `#4a6b6b` (structure), Amber `#8b7355` (actions), chamfer 12 px, Cascadia Code, `@/` import alias. Use `DashboardPanel` or `CompactPanel` for GM console panels (the 3D card is a floating card, not a panel).
- Python: Ruff. TypeScript: `pnpm run typecheck`.
- Memory note: frontend fixes need `pnpm run build` and a hard refresh before browser checks.

**Research date:** 2026-12-09
**Valid until:** 2027-01-08 for the code facts (30 days); re-read the cited files if the Phase 39 branch moves.
