# Phase 40: 3D Encounter View (Tokens, Decks, Shafts) - Pattern Map

**Mapped:** 2026-12-09
**Files analyzed:** 24 (12 new, 12 modified)
**Analogs found:** 21 / 24

All analog paths below were checked with `git ls-files` and are git-tracked source. No gitignored mirror paths are named.

Line numbers come from `grep -n` and targeted `sed` reads of each file. Re-check them before editing, since the Phase 39 files may have moved.

## File Classification

### New files (from RESEARCH.md "Recommended Project Structure")

| New File | Role | Data Flow | Closest Analog | Match Quality |
|----------|------|-----------|----------------|---------------|
| `src/components/domain/ship3d/tokens/tokenPick.ts` | utility (pure) | request-response | `src/components/domain/ship3d/camera/gestures.ts` (`pickNearest`, `PICK_RADIUS_PX`) | exact |
| `src/components/domain/ship3d/tokens/tokenDrag.ts` | utility (pure state machine) | event-driven | `src/components/domain/encounter/TokenLayer.tsx` (lines 96, 200-215) and `camera/gestures.ts` (`isTap`) | role-match |
| `src/components/domain/ship3d/tokens/tokenDrop.ts` | utility (pure) | transform | `TokenLayer.tsx` `findRoomAtCell` (146-150), `isCellOccupied` (177), drop rules (262-283); `ui/roomPick.ts` `roomAtGrid` (140) | exact (rules) |
| `src/components/domain/ship3d/tokens/tokenVisibility.ts` | utility (pure) | transform | `TokenLayer.tsx` `filteredTokens` (139-144, inline rule); `hologramStyle.ts` `HIDDEN_ROOM_DIM` | role-match |
| `src/components/domain/ship3d/tokens/tokenGlyphs.ts` | utility (pure) | transform | `src/components/domain/encounter/TokenStatusOverlay.tsx` | role-match |
| `src/components/domain/ship3d/tokens/tokenContent.ts` | component (scene builder) | transform | `src/components/domain/ship3d/scene/overlayContent.ts` (POI `InstancedMesh` per icon/ghost, header lines 7-12) | exact |
| `src/components/domain/ship3d/tokens/tokenCard.ts` | utility (pure model) | request-response | `src/components/domain/encounter/TokenPopup.tsx` (`STATUS_OPTIONS`, lines 36-41) | role-match |
| `src/components/domain/ship3d/scene/shaftStubs.ts` | utility (pure) | transform | `src/components/domain/encounter/geometry/shaftRules.ts` (`shaftKind` 130, `validateShafts` 389) and `ShaftLayer.tsx` (`KIND_COLOR` 48-51) | role-match |
| `src/components/domain/ship3d/scene/deckCrossfade.ts` | utility (pure timing) | event-driven | `src/components/domain/ship3d/camera/rotationTween.ts` (`createYawTween` 47, `sampleYawTween` 52, `easeInOutCubic` 28) | exact |
| `src/components/domain/ship3d/camera/poseStore.ts` | utility (pure codec, injected storage) | CRUD | No `sessionStorage` use exists in `src/` (grep confirmed). Closest structure: `camera/rotationTween.ts` pure module style | no direct analog |
| `src/components/domain/ship3d/ui/TokenCard.tsx` | component (DOM card) | request-response | `src/components/domain/ship3d/ui/PoiCard.tsx` | exact |
| `src/components/domain/ship3d/tokens/TokenLayer.tsx` (R3F) | component (scene layer) | event-driven | `src/components/domain/ship3d/scene/overlayContent.ts` + `src/components/domain/encounter/renderer/ShaftLayer.tsx` | role-match |

Note: the research proposes placing the R3F token layer under `tokens/`. The `TokenLayer.tsx` name collides with the 2D file of the same name, so the planner may prefer `ship3d/tokens/TokenSceneLayer.tsx`.

### Modified files

| Modified File | Role | Data Flow | Closest Analog (self or sibling) | Match Quality |
|---------------|------|-----------|----------------------------------|---------------|
| `src/components/domain/ship3d/EncounterHologram.tsx` | component (canvas root) | request-response | self; `sameHologram` (420) and `sameCanvasContent` (303-322) | self |
| `src/components/domain/ship3d/camera/CameraRig.tsx` | component (camera) | event-driven | self; `useLayoutEffect` on `sharedKey` (158-163) | self |
| `src/components/domain/ship3d/scene/EncounterScene.tsx` (or `EncounterOverlays.tsx`) | component (scene) | transform | `overlayContent.ts` and `sceneController.ts` | role-match |
| `src/components/domain/ship3d/ui/selectionStore.ts` | store | event-driven | self; `Selection.kind` union (line 13) and `roomsAllowed` gate (line 65) | self |
| `src/components/domain/ship3d/ui/ScenePicker.tsx` | component (picker) | event-driven | self; `targetsFor({doors, pois})` | self |
| `src/components/domain/ship3d/ui/EncounterOverlayUi.tsx` (or equivalent) | component (DOM overlay) | request-response | `PoiCard.tsx` mount | role-match |
| `src/components/gm/views/EncounterView.tsx` | component (GM view) | request-response | self; `handleDeckSelect` (202-215) and `mapMutationProps` (450-472) | self |
| `src/components/gm/panels/TokenPalettePanel.tsx` / `src/components/domain/encounter/TokenPalette.tsx` | component | event-driven | `TokenPalette.tsx` `handleTemplateClick` (113-115) | self |
| `src/entries/SharedConsole.tsx` | component (player wiring) | event-driven | self; `onTokenMove={handleTokenMove}` | self |
| `.planning/PARITY.md`, `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md` | docs | n/a | UI-SPEC "Parity Checklist Seed" and the existing row format | self |
| `docs/schemas/schema-encounters.md` | docs | n/a | Only if a wire field changes (none planned) | n/a |

---

## Pattern Assignments

### `ship3d/tokens/tokenPick.ts` (utility, request-response)

**Analog:** `src/components/domain/ship3d/camera/gestures.ts`

**Constants and pick rule** (lines 14-18, 55):
```ts
export const TAP_MAX_MOVE_PX = 10;
export const TAP_MAX_MS = 300;
export const PICK_RADIUS_PX = 22;
// pickNearest<T extends PickTarget>(...) at line 55: nearest target within radius, zero draw calls
```
Use `pickNearest` as-is with a token-specific radius. The token proxy must be at least 44 CSS px, which means a radius of 22 px (the existing constant) yields a 44 px diameter. Do not fork the function.

### `ship3d/tokens/tokenDrag.ts` (utility, event-driven)

**Analog:** `src/components/domain/encounter/TokenLayer.tsx` (2D behaviour reference) and `camera/gestures.ts` (`isTap`, line 34)

**Drag threshold and cancel rule** (2D, lines 96, 200-215):
```ts
// TokenLayer.tsx:96
const DRAG_THRESHOLD = 5;
// TokenLayer.tsx:200
if (shouldCancelDrag(prev, next, !!(pendingDrag.current || isDraggingRef.current))) {
// TokenLayer.tsx:215
if (dist >= DRAG_THRESHOLD) {
```
Copy the 5 px threshold and the `shouldCancelDrag` call (`viewTransition.ts:180-186`). Make the state machine pure: `pending -> dragging -> commit | cancel`. Time is a parameter, not a clock. Follow the `isTap(down, up)` shape from `gestures.ts:34`.

### `ship3d/tokens/tokenDrop.ts` (utility, transform)

**Analog:** `TokenLayer.tsx` drop rules (lines 146-150, 177, 262-283) and `ui/roomPick.ts`.

**Cell-centre containment** (2D, lines 146-150):
```ts
const findRoomAtCell = (gridX: number, gridY: number): RoomData | GridRoom | null => {
  if (!mapRoomsRef.current) return null;
  // Cell center for circle/polygon containment tests
  const px = gridX + 0.5;
  const py = gridY + 0.5;
```

**Drop verdict order** (2D, lines 266-283): occupied, then no room, then hidden room for non-GM, then commit:
```ts
const occupied = isCellOccupied(gridX, gridY, tokenId ?? undefined);
if (occupied) { console.warn('Cannot move token: cell is occupied'); stopDrag(); return; }
const room = findRoomAtCell(gridX, gridY);
if (!room) { console.warn('Cannot move token: not inside a room'); stopDrag(); return; }
if (!isGMRef.current && roomVisibilityRef.current && roomVisibilityRef.current[room.id] === false) { ... return; }
onTokenMoveRef.current(tokenId, gridX, gridY, room.id);
```

**3D adaptation (D-16 applies):** the 3D version uses `groundPointAt` (from `ui/roomPick.ts:40`) and `roomAtGrid` (`ui/roomPick.ts:140`), so the 2D `findRoomAtCell` is not copied. Keep the same verdict order. Players (D-16) may drop only into revealed rooms, so the hidden-room check applies to them. The GM may drop into hidden rooms (D-03).

Cell convention (RESEARCH Pitfall 12, ASSUMED until verified): `x = p.x + centre.cx`, `y = p.z + centre.cy`, cell is `Math.floor`, test at `+ 0.5`. The inverse of `gridToWorld` (`scene/contract.ts:46-47`, `return [x - centre.cx, y - centre.cy];`).

### `ship3d/tokens/tokenVisibility.ts` (utility, transform)

**Analog:** `TokenLayer.tsx` `filteredTokens` (lines 139-144). The rule is inline there, not a named function. UI-SPEC's reference to `TokenLayer.isTokenVisible` is wrong (grep count 0).

**Rule to mirror:** a token with an empty `room_id` is visible to players (2D parity, UI-SPEC Open Item 16). A token in a room with `roomVisibility[id] === false` is hidden for players. GM sees all, with `HIDDEN_ROOM_DIM` (0.22, `src/components/domain/hologram/hologramStyle.ts:47`) for hidden rooms and `status: hidden` (D-22).

### `ship3d/tokens/tokenGlyphs.ts` (utility, transform)

**Analog:** `src/components/domain/encounter/TokenStatusOverlay.tsx`. Read it to copy the status set and slot positions (WOUNDED top-right, STUNNED top-left, DEAD centred, PANICKED ring). The status colours and shapes are specified in UI-SPEC "Token status colours and glyphs" (Color table). Do not reuse the 2D amber PANICKED colour (UI-SPEC Open Item 4).

**Type source:**
```ts
// src/types/encounterMap.ts:7-8 (verbatim)
export type TokenType = 'player' | 'npc' | 'creature' | 'object';
export type TokenStatus = 'wounded' | 'dead' | 'panicked' | 'stunned' | 'hidden';
```

**Colour source** (`src/components/domain/encounter/Token.tsx:25-30`):
```ts
const GLOW_COLORS = {
  player: '#8b7355',
  npc: '#4a6b6b',
  creature: '#6b4a4a',
  object: '#5a5a5a',
};
```
Import the values rather than re-typing them. `GLOW_COLORS` is module-private in `Token.tsx`, so either export it or move it to a shared module.

### `ship3d/tokens/tokenContent.ts` (scene builder, transform)

**Analog:** `src/components/domain/ship3d/scene/overlayContent.ts`

**Pattern to copy** (file header lines 7-12, and `register` helper line 101):
```ts
// overlayContent.ts header:
// "Merging: details and vents are one LineSegments per (colour class, ghost); filled details are one Mesh per
//  ghost; POIs are one InstancedMesh per (icon texture, ghost) with a per-instance type colour; door icons are one
//  Points per (status, ghost) so there are at most ten of them."
function register<T extends THREE.Object3D>(object: T, kind: string, ghost: boolean, extra: Record<string, unknown> = {}): T {
```
One `InstancedMesh` per token type (at most 4), per status glyph (at most 4), one `LineSegments` for rims, plus 1 for the target marker and 1 for the drag ghost. This is the D-15 budget (UI-SPEC "Token draw calls": 20 at cap). Per-instance colour via `setColorAt`.

Fade with the room (RESEARCH Pitfall 2): use option (b), a per-instance alpha through a shader attribute on the disc material. Store base opacity in `userData` (Pitfall 3, `buildEncounterContent.ts:213-215`).

### `ship3d/tokens/tokenCard.ts` (utility, request-response)

**Analog:** `src/components/domain/encounter/TokenPopup.tsx`

**Status list to copy** (lines 36-41):
```ts
const STATUS_OPTIONS: { status: TokenStatus; label: string }[] = [
  { status: 'wounded', label: 'WOUNDED' },
  { status: 'dead', label: 'DEAD' },
  { status: 'panicked', label: 'PANICKED' },
  { status: 'stunned', label: 'STUNNED' },
];
```
Move this to a shared module so the 2D popup and the 3D card use one list (the 2D popup renders it at line 132). The 3D card adds the two-tap REMOVE state (UI-SPEC Open Item 5): `REMOVE TOKEN`, then `CONFIRM REMOVE`, reverting after 3 s. Keep the timer in the caller and pass in `nowMs`.

### `ship3d/tokens/TokenCard.tsx` (DOM card component)

**Analog:** `src/components/domain/ship3d/ui/PoiCard.tsx`

**Header and chrome** (lines 1-12, 16-25):
```tsx
/**
 * PoiCard - floating POI card over the 3D encounter canvas (Phase 39 plan 11, D-11, VIEW-05).
 * ... bespoke chrome (12 px chamfer by clip-path, 1 px border, own background) ...
 * Authored strings (name, status, description) are rendered as React text children only (T-39-23).
 * The card closes on Escape and when its anchor leaves the viewport (D-11).
 */
import { anchorVisible, placeFloating, type Point, type Size } from '../camera/floatingPlacement';
import { ChamferEdges } from './ChamferEdges';
import { CHAMFER_CLIP_PATH, FLOATING_FONT_FAMILY, useMeasuredSize } from './floatingChrome';
export const POI_CARD_WIDTH_PX = 260;
export const POI_CARD_MAX_HEIGHT_RATIO = 0.4;
```
Copy the width, max height ratio, measure, `placeFloating`, `anchorVisible`, Escape and off-viewport close. Do not use drei `Html` per token (RESEARCH Conflict 13). Text: 16 px heading, 14 px body (UI-SPEC Typography). Placement constants: `VIEWPORT_MARGIN_PX = 16`, `ANCHOR_OFFSET_PX = 16` (`camera/floatingPlacement.ts:12,14`).

### `ship3d/scene/shaftStubs.ts` (utility, transform)

**Analog:** `src/components/domain/encounter/geometry/shaftRules.ts` (kind and grouping) and `ShaftLayer.tsx` (colours)

**Kind** (`shaftRules.ts:98-99,130`):
```ts
export const LADDER_ICONS: readonly string[] = ['ladder', 'ladder top', 'ladder bottom'];
export const ELEVATOR_ICONS: readonly string[] = ['elevator', 'elevator to top', 'elevator to bottom'];
export function shaftKind(icon: unknown): ShaftKind | null { ... }   // line 130
```
**Footprint** (`shaftRules.ts:114,146`): `DEFAULT_SHAFT_SIZE = {w:1,h:1}` and `normalizeShaftSize(raw)`.

**Validator** (`shaftRules.ts:389`): `validateShafts(decks, shafts?)`. It is fog-free. The caller decides which decks and stops to pass (file header). Use it for kind and grouping only.

**Fog gate** (2D, `shaftGeometry.ts:297-303`). Reuse the rule for player stubs (D-12, D-17):
```ts
if (stop.room !== undefined) {
  if (!isActiveLayer && collidingRoomIds?.has(stop.room)) continue;
  if (isRoomVisible && !isRoomVisible(stop.room)) {
    if (isGM !== true) continue;
    dim = true;
  }
}
```
Per D-17, players skip `hidden_shaft_stops` entirely. The 2D bug (no `room` key means no gate) must not be copied.

**Colour** (`ShaftLayer.tsx:48-51`, 2D only): `ladder: COLORS.amberBright, elevator: COLORS.tealBright`. The 3D stub uses teal only (UI-SPEC Colour; amber is reserved).

### `ship3d/scene/deckCrossfade.ts` (utility, event-driven)

**Analog:** `src/components/domain/ship3d/camera/rotationTween.ts`

**Pattern** (lines 17, 28-30, 47, 52):
```ts
export const ROTATE_DURATION_MS = 500;
/** Symmetric ease in/out: exactly 0.5 at the midpoint. */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
export function createYawTween(deg: number): YawTween { ... }
export function sampleYawTween(tween: YawTween, nowMs: number): { deg: number; done: boolean } { ... }
```
**Action:** export `easeInOutCubic` (it is private today) and reuse it. Do not duplicate the curve (RESEARCH "Don't Hand-Roll"). Add `createCrossfade(durationMs = 400)` and `sampleCrossfade(c, nowMs)` returning `{ out, in, done }`. Switch-during-fade and reduced-motion handling go here as pure functions.

Two controllers are needed during the fade. Each needs its own geometry cache: `options.cache ?? createNodeGeometryCache()` (`scene/sceneController.ts`, RESEARCH Pitfall 4).

### `ship3d/camera/poseStore.ts` (utility, CRUD)

**Analog:** None in `src/` (`sessionStorage` is unused, grep confirmed). Follow the pure-module style of `rotationTween.ts`. Inject the storage object so tests run without a DOM.

**Rules:** key is per location slug. Stored values are the pose plus four wire values: `slug`, `projection`, `rotation_offset`, `deck_id` (UI-SPEC Reconnect). Apply only on all-four match. Parse failure or non-finite value discards the entry (RESEARCH Pitfall 13). Clear on RESET VIEW and on any GM mode or 90-degree change.

### `ship3d/EncounterHologram.tsx` (modified, canvas root)

**Self-analog.** Three changes:

1. **Remove `deckId` from `sharedKey`** (line 527). Current code:
```tsx
sharedKey={`${mode}|${yawDeg}|${deckId}`}
```
Change to `` sharedKey={`${mode}|${yawDeg}`} ``. This is D-19 and RESEARCH Conflict 2. Pitfall 1 requires a test that a deck-only change leaves the controls' position unchanged.

2. **Memo keys** (lines 303-322 `sameCanvasContent`, 420 `sameHologram`). Add a `tokenContentKey(tokens, viewer)` string to the content memo, not the raw token array (Pitfall 5). The existing `deckId` comparison at line 420 stays.

3. **Selection clear on deck change** (lines 475-477) already exists. Extend it so the token drag state also resets on `deckId`, `mode` or `yaw` change (Pitfall 9).

### `ship3d/camera/CameraRig.tsx` (modified)

**Self-analog.** Current code (lines 78, 158-163):
```tsx
useTwistGesture({ controls, element: gl.domElement, enabled: true });   // line 78
useLayoutEffect(() => {
  if (!controlsRef.current) return;
  applyRestPoseRef.current(false);
  report(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [sharedKey]);
```
**Drag lock:** pass a `dragLocked` flag. Gate `enabled` on the controls and gate `useTwistGesture` on the same flag, because `enabled: true` is hard-coded (RESEARCH Conflict 12). Update the header comment at line 9 to match the new `sharedKey` (it currently lists deck as a trigger).

### `ship3d/ui/selectionStore.ts` (modified)

**Self-analog.** Current code (lines 12-13, 55-65):
```ts
export type Selection = {
  kind: 'poi' | 'door' | 'room';
  ...
};
export function createSelectionStore({ doorsAllowed, roomsAllowed = false }: SelectionStoreOptions): SelectionStore {
```
**Action:** add `'token' | 'shaft'` to the kind union. Add `tokensAllowed?: boolean` to `SelectionStoreOptions` and refuse `kind: 'token'` when it is false, following the `roomsAllowed` gate. The GM passes `tokensAllowed: true`. Players do not get a token selection, except for their own `player` token under D-16. Plan the player path explicitly. D-16 allows player drags, but not a read-only card for other tokens beyond the spec.

### `ship3d/ui/ScenePicker.tsx` (modified)

**Self-analog.** Current code builds `targetsFor({doors, pois})` with a room fallback. Add token anchors as kind `'token'` with a 44 px proxy. Priority: token, door, POI, shaft stub, room (UI-SPEC Open Item 6). Use `pickNearest` from `gestures.ts`. Test pattern: `ui/__tests__/ScenePicker.test.tsx`.

### `src/components/gm/views/EncounterView.tsx` (modified)

**Self-analog.** Deck switch (lines 202-215):
```ts
// handleDeckSelect calls encounterApi.switchLevel(deck.level, deck.id)
```
Shaft-stub taps must call this same function (RESEARCH Anti-pattern: "a second deck-switch code path"). Token callbacks go through the existing mutation gate `mapMutationProps` (lines 450-472), which withholds callbacks until the shown bundle is current (Pitfall 7). Token move handler must revert the optimistic position on any error. Do not copy the 2D handler at lines 321-336, which only logs (RESEARCH Conflict 5).

### `src/components/domain/encounter/TokenPalette.tsx` (modified, placement arming)

**Self-analog.** `handleTemplateClick` (lines 113-115) sets `selectedTemplate` in local state. Lift it to a callback so the GM `EncounterView` can arm placement (D-04). The 2D HTML5 drag path (`setData('application/json', ...)`, line 147) stays unchanged for 2D.

### `src/entries/SharedConsole.tsx` (modified, player wiring)

**Self-analog.** `onTokenMove={handleTokenMove}` is passed to the player `EncounterView` (`isGM={false}`). The 3D player mount must pass the move callback only for D-16 `player`-type tokens. Gate by type, not by role alone.

---

## Shared Patterns

### Pure module, thin R3F glue
**Source:** `src/components/domain/ship3d/camera/gestures.ts`, `rotationTween.ts`, `sceneController.ts` (`tick(nowMs)`)
**Apply to:** every new `tokens/*.ts` and `scene/deckCrossfade.ts`, `scene/shaftStubs.ts`, `camera/poseStore.ts`. No React, no clock, no DOM in these files. Tests go under `__tests__/` (`vitest.config.ts` includes `src/**/__tests__/**/*.test.{ts,tsx}`).

### Screen-to-floor and cell containment
**Source:** `src/components/domain/ship3d/ui/roomPick.ts` (`groundPointAt` line 40, `roomAtGrid` line 140)
**Apply to:** `tokenDrop.ts`. Do not write a new raycast.

### Card placement and clamp
**Source:** `src/components/domain/ship3d/camera/floatingPlacement.ts` (`placeFloating` line 49, `anchorVisible` line 89, `VIEWPORT_MARGIN_PX` line 12, `ANCHOR_OFFSET_PX` line 14)
**Apply to:** `TokenCard.tsx` and any floating UI.

### Memoisation on content
**Source:** `src/components/domain/ship3d/EncounterHologram.tsx` (`sameCanvasContent` 303-322, `sameHologram` 420)
**Apply to:** token list entering the canvas. Use a content key string. SSE pushes the whole payload on every change (RESEARCH Pitfall 5).

### Mutation gate for GM writes
**Source:** `src/components/gm/views/EncounterView.tsx` `mapMutationProps` (450-472)
**Apply to:** every token move, place, remove and status callback (Pitfall 7).

### Existing API calls (unchanged)
**Source:** `core/views/encounter.py` `api_encounter_move_token` (236-238), `place_token`, `update_token_status`, and `encounterApi.switchLevel(level, id)` used by `handleDeckSelect`.
**Apply to:** all write paths. No wire change is planned, so `docs/schemas/schema-encounters.md` need not change. Note the server does no room or occupancy check (RESEARCH Conflict 5), so the client rule is the only guard.

### Colour and type constants
**Source:** `src/components/domain/encounter/Token.tsx:25-30` (`GLOW_COLORS`), `src/components/domain/hologram/hologramStyle.ts:47` (`HIDDEN_ROOM_DIM = 0.22`), `src/components/domain/ship3d/scene/drawBudget.ts:13` (`DRAW_CALL_BUDGET = 150`)
**Apply to:** all token and shaft code. Do not hard-code hex values.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `ship3d/camera/poseStore.ts` | utility | CRUD (sessionStorage) | `sessionStorage` is not used anywhere in `src/`. Use RESEARCH "Local pose storage" pattern |
| Shader attribute for per-token alpha (`tokenContent.ts`) | scene material | transform | No per-instance alpha exists in the codebase. Use RESEARCH Pitfall 2 option (b) and `onBeforeCompile` or `ShaderMaterial` |
| Status glyph sprites (`tokenGlyphs.ts`) | scene art | transform | No icon library by design (UI-SPEC). Draw as `InstancedMesh` shapes or sprites |

---

## Open Conflicts Affecting Patterns

These are resolved by the planner, not by this map. Each one changes which analog to copy.

1. **Player shaft ends (D-12, D-17):** copy the fog gate from `shaftGeometry.ts:297-303`, but skip `hidden_shaft_stops` for players. Do not copy the 2D behaviour.
2. **Player token drag (D-16):** `TokenLayer.tsx:326` (`canDrag && (isGM || token.type === 'player')`) is the 2D reference. Players drag `player`-type tokens only.
3. **Hidden token status (D-22):** `TokenPopup` and `Token.tsx:90` (`isHidden`) show it. UI-SPEC's status table omits it. GM sees 0.22, players get no node.
4. **Occupancy (D-20):** `TokenLayer.tsx:266-271` refuses occupied cells. Copy this rule into `tokenDrop.ts`.
5. **Shaft POI decal (D-23):** suppress the fallback decal for shaft POIs on the 3D path (`overlayContent.ts:163`).
6. **UI-SPEC citation errors:** `TokenLayer.isTokenVisible` does not exist (inline rule at 139-144). `shaftRules.ts` does not decide fog.

---

## Metadata

**Analog search scope:** `src/components/domain/encounter/` (TokenLayer, Token, TokenPopup, TokenStatusOverlay, TokenPalette, geometry/shaftRules, renderer/ShaftLayer), `src/components/domain/ship3d/` (EncounterHologram, camera/, scene/, ui/), `src/components/gm/views/EncounterView.tsx`, `src/entries/SharedConsole.tsx`.
**Files scanned:** about 20 source files (targeted reads and greps; no full reads of files over 2,000 lines).
**Git tracking:** all analog paths verified with `git ls-files`.
**Pattern extraction date:** 2026-12-09
