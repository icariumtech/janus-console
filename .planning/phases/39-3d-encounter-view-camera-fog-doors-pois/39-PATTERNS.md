# Phase 39: 3D Encounter View (Camera, Fog, Doors, POIs) - Pattern Map

**Mapped:** 2026-12-06
**Files analyzed:** 19 (new and modified, from CONTEXT.md and RESEARCH.md)
**Analogs found:** 15 / 19

Only tracked source paths are named here (checked with `git ls-files`). No `.gsd` mirror paths are used.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/components/domain/ship3d/scene/generate/walls.ts` (new) | utility (geometry builder) | transform | `src/components/domain/ship3d/scene/generate/rooms.ts` | role-match |
| `src/components/domain/ship3d/scene/generate/details.ts` (new) | utility (geometry builder) | transform | `src/components/domain/ship3d/scene/generate/rooms.ts` (outline `LineSegments`) | role-match |
| `src/components/domain/ship3d/scene/generate/vents.ts` (new) | utility (geometry builder) | transform | `src/components/domain/ship3d/scene/generate/rooms.ts` | role-match |
| `src/components/domain/ship3d/scene/overlayContent.ts` (new, plan 10) | utility (merged details, vents, POI decals, door icon sprites) | transform | `src/components/domain/ship3d/scene/generate/buildParts.ts` (`lines()` helper) | role-match |
| `src/components/domain/ship3d/scene/iconTextures.ts` (new, plan 10) | utility (icon rasterising, allow-listed icon lookup) | transform | `src/components/domain/encounter/EncounterIcons.ts` (icon source) | partial |
| `src/components/domain/ship3d/scene/generate/doorIcons.ts` (new) | utility (status table) | transform | `src/components/domain/hologram/hologramStyle.ts` (`styleFor`) | role-match |
| `src/components/domain/ship3d/camera/cameraModes.ts` (new) | config (pure) | request-response | `src/components/domain/encounter/geometry/viewOrientation.ts` | role-match |
| `src/components/domain/ship3d/camera/rotationTween.ts` (new) | utility (pure tween) | event-driven | `src/components/domain/encounter/animation/scheduleReveal.ts` | partial |
| `src/components/domain/ship3d/camera/gestures.ts` (new) | utility (pure) | event-driven | none in ship3d; tap rule is new | no analog |
| `src/components/domain/ship3d/camera/labelOverlap.ts` (new) | utility (pure) | transform | none | no analog |
| `src/components/domain/ship3d/camera/floatingPlacement.ts` (new, plan 06) | utility (pure clamp and flip for the POI card and door menu) | transform | none | no analog |
| `src/components/domain/ship3d/scene/drawBudget.ts` (new, plan 07) | utility (three.js traversal, draw-call count) | batch | `src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts` | role-match |
| `src/components/domain/ship3d/camera/degradeLadder.ts` (new) | utility (pure) | event-driven | none | no analog |
| `src/components/domain/ship3d/EncounterScene.tsx` (new) | component (R3F children) | request-response | `src/components/domain/ship3d/GeneratedShip.tsx` | exact |
| `src/components/domain/ship3d/scene/buildSceneModel.ts` (additive export of `nodeGeometryKeyPart` only, plan 07; details, vents and POIs live in `scene/overlayModel.ts`, plan 04) | service (pure model builder) | transform | itself | exact |
| `src/components/domain/ship3d/scene/generate/buildParts.ts` (reuse for plates and hull, no change; plan 07 adds `scene/buildEncounterContent.ts` for the merged path) | service (part builder) | transform | itself | exact |
| `src/components/domain/ship3d/GeneratedShip.tsx` (modify) | component | request-response | itself | exact |
| `src/components/domain/hologram/HologramCanvas.tsx` (modify) | component (Canvas shell) | request-response | itself | exact |
| `src/components/domain/encounter/animation/scheduleReveal.ts` (reuse, no change) | utility (pure) | transform | itself | exact |
| `src/components/domain/encounter/renderer/DoorsLayer.tsx` (behaviour reference) | component | event-driven | itself | role-match |
| `core/payload_builder.py` (modify, D-R4) | service | request-response | `withhold_hidden_shaft_pois` in the same file | exact |
| `core/encounter_utils.py` (reference, `normalize_deck_poi`) | utility | transform | itself | exact |
| `docs/schemas/schema-encounters.md` (modify, plan 02: vent toggle, hidden-room POI withholding, 3D default_view rule; no new wire field) | docs | n/a | n/a | n/a |
| `.planning/PARITY.md` (new, D-15) | docs | n/a | none | no analog |

## Pattern Assignments

### `src/components/domain/ship3d/EncounterScene.tsx` (component, request-response)

**Analog:** `src/components/domain/ship3d/GeneratedShip.tsx`

The new scene is R3F children with no Canvas ownership (Phase 41 constraint). Copy the memoise-on-key build and the in-place style update.

**Imports and header** (`GeneratedShip.tsx` lines 14-21):
```typescript
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Bounds } from '@react-three/drei';
import { COLORS } from '../encounter/renderer/mapColors';
import { shipRootRotationY } from './scene/contract';
import type { SceneModel } from './scene/buildSceneModel';
import { applyNodeStyles, assembleRoot, buildParts, disposeParts } from './scene/generate/buildParts';
```

**Build once per content key, update style in place** (`GeneratedShip.tsx` lines 34-46):
```typescript
const { root, parts, box } = useMemo(() => {
  const built = buildParts(model);
  return { parts: built, ...assembleRoot(built) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [model.key]);

useEffect(() => () => disposeParts(parts), [parts]);

useEffect(() => {
  applyNodeStyles(parts, { roomVisibility, doorStatus, currentDeckId, isGM });
}, [parts, roomVisibility, doorStatus, currentDeckId, isGM]);
```

**Rotation root** (`GeneratedShip.tsx` lines 48, 63-67). Replace `<Bounds>` on the encounter path (Pitfall 4). Drive yaw from a ref in `useFrame` instead:
```typescript
const rotationY = shipRootRotationY(model.rotationDeg);
// <group rotation-y={rotationY}><primitive object={root} /></group>
```

### `src/components/domain/ship3d/scene/generate/walls.ts` (utility, transform)

**Analog:** `src/components/domain/ship3d/scene/generate/rooms.ts`

Follow its header convention and geometry helpers. Walls are side-only quads from ring edges, with no caps. Use unit height and grow with `scale.y` (Pattern 3, Pitfall 3). Do not reuse `extrudeOutlines` for walls, because it emits caps too.

**Header and imports** (`rooms.ts` lines 1-11):
```typescript
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { roomWallEdges } from '@/components/domain/encounter/geometry/roomGeometry';
import { ROOM_T, type Centre } from '../contract';
import type { SceneRoomNode } from '../buildSceneModel';
import { extrudeOutlines, ringSegmentPositions, roomOutlines, roomShapeParts } from './shapes';
```

**Slab entry point to mirror** (`rooms.ts` lines 15-19):
```typescript
export function roomSlabGeometry(node: SceneRoomNode, centre: Centre): BufferGeometry {
  const outlines = roomOutlines(node);
  if (outlines.length === 0) return new BufferGeometry();
  return extrudeOutlines(outlines, centre, ROOM_T, node.floorY);
}
```

**Edge source** (`rooms.ts` `mergeCollinear`, lines 27-60): reuse `roomWallEdges` and `mergeCollinear`. Export `mergeCollinear` if needed rather than copying it.

### `src/components/domain/ship3d/scene/generate/details.ts` and `vents.ts` (utility, transform)

**Analog:** `rooms.ts` outline path and `buildParts.ts` `lines()` helper.

Detail and vent linework are flat `LineSegments`, not `LineBasicMaterial` per node. Use one merged `LineSegments` each, as in Pattern M1. Style constants come from `mapColors.ts` (`COLORS.detail`, `COLORS.vent`, `COLORS.ventHidden`), never hex literals (Pitfall 15).

**Line helper to copy** (`buildParts.ts` lines 55-61):
```typescript
function lines(geometry: THREE.BufferGeometry, material: THREE.LineBasicMaterial, userData: HoloExtras): THREE.LineSegments {
  // (see buildParts.ts for the full body; reuse, do not duplicate)
}
```
Read `buildParts.ts` lines 55-61 for the body before writing the merged variant.

Detail gating: a `room` present means reveal-gated; absent means always visible (`detailNormalizer.ts`, reuse, do not copy).

### `src/components/domain/ship3d/scene/generate/doorIcons.ts` (utility, transform)

**Analog:** `src/components/domain/hologram/hologramStyle.ts`

Colour comes from `styleFor` (single source). The icon table is keyed on `DOOR_STATUSES` (`scene/contract.ts` line 14 re-exports it from `@/types/encounterMap`). Test for parity with `core/door_contract.py` line 28.

**Status rule to reuse** (`hologramStyle.ts` lines 60, 63-66):
```typescript
export const DOOR_ALERT_STATUSES: ReadonlySet<DoorStatus> = new Set<DoorStatus>(['LOCKED', 'SEALED', 'DAMAGED']);
export function styleFor(extras: HoloExtras, doorStatus: DoorStatusState = {}): HoloStyle | null {
```

**Warning:** `DOOR_ALERT_STATUSES` includes LOCKED, so it renders hazard today. D-08 and D-R5 require amber. Change it in the style table and record the change in the parity row (Pitfall 13). Do not hand-write a second colour table.

### `src/components/domain/ship3d/scene/overlayContent.ts` and `scene/iconTextures.ts` (utility, transform; plan 10)

**Analog:** `src/components/domain/encounter/EncounterIcons.ts` (icon source, not a 3D analog). The originally suggested single `generate/poiDecals.ts` is split in plan 10: `scene/iconTextures.ts` rasterises and caches icons through an own-property allow list, and `scene/overlayContent.ts` merges details, vents, POI decals and door icon sprites.

Icons are raw SVG strings with `currentColor` (`EncounterIcons.ts` lines 14-37, `ENCOUNTER_ICONS`). Rasterise through an `Image` and a canvas to a `CanvasTexture`, one `InstancedMesh` per icon type. Colours per UI spec. Reuse `ENCOUNTER_ICONS`; do not redraw SVGs.

### `src/components/domain/ship3d/camera/cameraModes.ts` (config, pure)

**Analog:** `src/components/domain/encounter/geometry/viewOrientation.ts`

Use the same type-union style. Projection values come from the wire (`encounter_projection`), and `normalizeProjection` already gates them.

**Pattern to copy** (`viewOrientation.ts` lines 23-25, 54-59, 64-74):
```typescript
export type ViewProjection = 'top-down' | 'iso';
export type RotationOffset = 0 | 90 | 180 | 270;
export type RotateDelta = 90 | -90;

export function normalizeProjection(value: unknown): ViewProjection { /* ... */ }
export function normalizeRotationOffset(value: unknown): RotationOffset { /* ... */ }
export function toViewOrientation(projection: unknown, rotationOffset: unknown): ViewOrientation { /* ... */ }
export function stepRotationOffset(offset: RotationOffset, delta: RotateDelta): RotationOffset { /* wraps mod 360 */ }
```
Map `top-down` to ortho and `iso` to perspective. Keep the `CameraControls` props as module-level constants (Pattern 1, drei re-applies props each render).

### `src/components/domain/ship3d/camera/rotationTween.ts` (utility, pure)

**Analog:** `src/components/domain/encounter/animation/scheduleReveal.ts`

Keep the same pure, options-object style. Do not use `stepRotationOffset` directly for the tween. It wraps and would swing the long way (Pitfall 6). Keep an unwrapped accumulator and apply `shipRootRotationY` to it.

**Sign pin** (`scene/contract.ts` lines 59-61):
```typescript
export function shipRootRotationY(degrees: number): number {
  return (-degrees * Math.PI) / 180;
}
```
Extend `rotationGolden.test.ts` for offsets 90 and 270 on the composed total (Pitfall 7).

### `src/components/domain/encounter/animation/scheduleReveal.ts` (reuse, no change)

**Use for:** D-05 cascade timing. Do not write a new cascade.

**Signature and defaults** (lines 40-42, 82-90):
```typescript
export const DEFAULT_BASE_DELAY_MS = 50;
export const DEFAULT_STAGGER_MS = 75;
export const DEFAULT_ANIMATION_DURATION_MS = 400;

export function scheduleReveal(
  prev: RoomVisibilityState | undefined,
  curr: RoomVisibilityState | undefined,
  rooms: GridRoom[],
  mapIdentity: string,
  prevMapIdentity: string | undefined,
  opts?: ScheduleRevealOpts,
): RevealStep[] {
```
Call it, then tween each room 0 to 1 over `DEFAULT_ANIMATION_DURATION_MS` from `now + step.delayMs`. GM stays instant (`enabled = !isGM`, as `useRoomRevealAnimations.ts` does, Pitfall 21).

### `src/components/domain/hologram/HologramCanvas.tsx` (modify)

**Analog:** itself. Add props with the current values as defaults (Pitfall 11, D-14(b) of Phase 38).

**Current shell to extend** (lines 82-99):
```tsx
<Canvas
  dpr={[1, 2]}
  camera={{ position: [-70, 55, 70], fov: 35, near: 0.1, far: 5000 }}
  gl={{ antialias: true, alpha: false }}
>
  <color attach="background" args={['#000000']} />
  {children}
  <OrbitControls
    makeDefault
    autoRotate={autoRotate}
    autoRotateSpeed={0.35}
    enablePan={false}
    enableDamping
    maxPolarAngle={Math.PI * 0.49}
  />
  <PostProcessing enabled={bloom} bloom={BLOOM} />
</Canvas>
```
Add `dpr`, `frameloop` (default `always`), a `cameraRig` slot (default `OrbitControls`), and `bloom` already exists for the degradation ladder. Keep `BLOOM` as a stable module constant (its comment explains why).

**Memoisation rule** (lines 27-30 doc comment): callers memoise the element that renders the shell, otherwise EffectComposer rebuilds on every poll.

### `src/components/domain/encounter/renderer/DoorsLayer.tsx` (behaviour reference, D-09)

**Analog:** itself. Mirror the gate and handler binding.

**Gate pattern** (lines 22-27, 71-75):
```typescript
/** Pre-gated by the caller (e.g. `isGM && onDoorStatusChange ? handleDoorClick : undefined`) —
 *  DoorsLayer just binds it per-door; it does not re-derive the gate itself. */
onDoorContextMenu?: (e: React.MouseEvent, door: Door) => void;
onDoorClick?: (doorId: string) => void;

const contextMenuHandler = onDoorContextMenu
  ? (e: React.MouseEvent) => onDoorContextMenu(e, door)
  : undefined;
const clickHandler = onDoorClick
  ? (e: React.MouseEvent) => { e.stopPropagation(); onDoorClick(door.id); }
  : undefined;
```
Mouse: right-click opens the menu (2D parity, Pitfall 18). Touch: tap opens the same menu. Both call one handler. Touch targets at least 44 px (D-09).

**Player visibility rule** (line 51): `playerDoorVisible(door, roomVisibility)` from `encounter/doors/doorVisibility.ts`. Reuse it as the parity reference (Pitfall 14).

### `core/payload_builder.py` (modify, D-R4, VIEW-03)

**Analog:** `withhold_hidden_shaft_pois` in the same file, used at lines 230-234.

**Current call site to extend** (lines 230-234):
```python
visibility = state.get('encounter_room_visibility') or {}
map_dict = {
    'is_multi_deck': True,
    'manifest': wire_non_finite(manifest),
    # Phase 36 D-13, T-36-18: shaft-bearing POIs of hidden rooms never reach a player here
    # (not relaxed by the 2026-11-24 amendment; their geometry rides in `hidden_shaft_stops`).
    'current_deck': wire_non_finite(
        withhold_hidden_shaft_pois(normalize_deck_poi(current_deck), visibility)
    ),
    'current_deck_id': current_deck_id,
}
```
Add a sibling helper (for example `withhold_hidden_room_pois`) that drops `name`, `status` and `description` for every POI whose `room` is hidden, and wrap the same call. Add a payload test in `core/tests/test_payload_builder.py`. The flattening that sets these fields is `normalize_deck_poi` in `core/encounter_utils.py` (lines 29-40 docstring, 76-86 body).

### `src/components/domain/ship3d/scene/drawBudget.ts` (utility, three.js traversal; plan 07)

**Analog:** `src/components/domain/ship3d/scene/__tests__/nodeCount.test.ts`

Use the same node-counting style in a Vitest test. Vitest config picks up `src/**/__tests__/**/*.test.{ts,tsx}`. Pure modules are tested without WebGL.

### `src/components/domain/ship3d/scene/buildSceneModel.ts` (additive export only)

**Analog:** itself. Do not fork it and do not add node kinds: plan 07 only exports `nodeGeometryKeyPart`, and details, vents and POIs are handled by the separate overlay builder in `scene/overlayModel.ts` (plan 04), which applies the same viewer rule.

**Node kinds** (line 111):
```typescript
export type SceneNode = SceneRoomNode | SceneDoorNode | SceneDeckPlateNode | SceneHullNode;
```
The overlay builder route of Pattern 5 was taken (plan 04), not new node kinds. Keep `rotationDeg` out of `geometryKey`, which is built in `finish` (Pitfall 1). Player rule to preserve, at around line 235: `if (player && !revealed) continue;`.

### `src/components/domain/ship3d/scene/generate/buildParts.ts` (reuse, no change)

**Analog:** itself. The merged-mesh path (Pattern M1) lives in the new `scene/buildEncounterContent.ts` (plan 07), which reuses `buildParts` and `applyNodeStyles` for deck plates and the hull shell. The GM path keeps hidden rooms as ghost buckets, never animated (Pitfall 16).

**Visibility and dim pattern** (lines 160-172):
```typescript
export function applyNodeStyles(parts: GeneratedPart[], ctx: StyleContext): void {
  const { roomVisibility, doorStatus, currentDeckId = '', isGM = false } = ctx;
  for (const p of parts) {
    const revealed = isRevealed(p.extras, roomVisibility);
    const visible = revealed || isGM;
    p.mesh.visible = visible;
    if (p.outline) p.outline.visible = visible;
    const otherDeck = !!currentDeckId && !!p.extras.deck_id && p.extras.deck_id !== currentDeckId;
    const dim = nodeDim({ revealed, otherDeck });
```
Use `nodeDim`, `HIDDEN_ROOM_DIM` and `OTHER_DECK_DIM` from `hologramStyle.ts`. Do not add a dim table.

## Shared Patterns

### Visibility and dim rule
**Source:** `src/components/domain/hologram/hologramStyle.ts` (`isRevealed` line 113, `roomsOf` line 103, `nodeDim` line 55, `HIDDEN_ROOM_DIM` line 47, `OTHER_DECK_DIM` line 49)
**Apply to:** all 3D node, POI, door and detail gating
Use the existing functions. Do not write a second predicate.

### Model build and rotation
**Source:** `src/components/domain/ship3d/scene/contract.ts` (`shipRootRotationY` line 59, `gridToWorld` line 46, `ROOM_T` line 22, `FLOOR_T` line 20, `DOOR_H` line 24, `DOOR_T` line 25, `CIRCLE_SEGMENTS` line 27)
**Apply to:** every geometry builder and the rotation tween. Pin signs with the Phase 38 goldens.

### Reveal timing
**Source:** `src/components/domain/encounter/animation/scheduleReveal.ts` (defaults lines 40-42)
**Apply to:** the room grow-up tween and the door, POI and vent reveal timing (D-05). Reduced motion: `prefersReducedMotion()` from `src/components/domain/encounter/useOrientationTransition.ts` lines 35-41 gives an instant cut.

### Colours and icons
**Source:** `src/components/domain/encounter/renderer/mapColors.ts` (`COLORS.detail`, `COLORS.vent`, `COLORS.ventHidden`) and `src/components/domain/encounter/EncounterIcons.ts` (`ENCOUNTER_ICONS`)
**Apply to:** all 3D linework, icons and POI decals. No hex literals (Pitfall 15).

### Door status list
**Source:** `src/types/encounterMap.ts` (`DOOR_STATUSES`, re-exported by `scene/contract.ts` line 14)
**Apply to:** `doorIcons.ts` and any door status UI. Single list (Phase 37 D-05..D-07).

### Schema sync
**Source:** `CLAUDE.md` "Schema Sync" table
**Apply to:** any wire change, including the vent reveal state (D-R1) and the POI withholding (D-R4). Update `docs/schemas/schema-encounters.md` in the same change. Do not edit `janus-skills/resources/` directly.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/components/domain/ship3d/camera/gestures.ts` | utility | event-driven | No tap or gesture rule exists on the 3D path. Use the UI spec rule: tap is pointer-up within 10 CSS px and under 300 ms. |
| `src/components/domain/ship3d/camera/labelOverlap.ts` | utility | transform | No label collision code exists. Use a greedy y-ascending rule (UI spec). |
| `src/components/domain/ship3d/camera/floatingPlacement.ts` | utility | transform | No card placement code exists. Pure clamp and flip with a 16 px margin (plan 06); see the Pattern 6 deviation below. |
| `src/components/domain/ship3d/camera/degradeLadder.ts` | utility | event-driven | No frame-time ladder exists. Pattern 8 in RESEARCH.md: DPR 1.5 then 1.0, then bloom off, after 33 ms for 3 s, never stepping back up. |
| `.planning/PARITY.md` | docs | n/a | New running checklist (D-15). Create it in this phase. |

## Open Decisions Affecting Patterns (all RESOLVED 2026-12-07)

These were open in RESEARCH.md "Decisions Needed Before Planning" (A to G). All are resolved:
- **A (vents):** RESOLVED by D-R1: vents are a GM-toggled layer using the existing `encounter_vents_visible` state; no `room:` field and no new wire field. Affects `vents.ts` (plan 03, no gating inside) and `overlayModel.ts` (plan 04).
- **B (`default_view`):** RESOLVED by D-R2: honour the wire values in 3D. Affects the camera and rotation read path (plans 01 and 05).
- **C (active deck only):** RESOLVED by D-R3. Affects `scene/activeDeck.ts` (plan 01).
- **D (hidden POI text):** RESOLVED by D-R4. Affects `core/payload_builder.py` and `core/encounter_utils.py` (plan 02).
- **E (font):** RESOLVED by D-R5: Cascadia Code.
- **F (LOCKED colour):** RESOLVED by D-R5 and D-08: amber. Affects `hologramStyle.ts` (plan 04).
- **G (card chrome):** RESOLVED by user approval (2026-12-07): bespoke chrome for the POI card and door menu, an approved exception to the CLAUDE.md `DashboardPanel`/`CompactPanel` rule, because the cards need 16 px and 14 px text and `CompactPanel` text is 11 to 13 px. Recorded in plan 11 and PARITY.md.

## Deviations from RESEARCH (recorded 2026-12-07)

**RESEARCH Pattern 6 (drei `Html` per overlay with `calculatePosition`) is not followed for the POI card and door menu.** The plans use DOM overlays positioned from a projected screen anchor instead (`projectToScreen` in plan 14). Reason: opening or closing a card must not re-render the Canvas children, because that rebuilds the EffectComposer bloom pass (see the `HologramCanvas` memoisation comment). So selection lives in an external store (plan 15), `AnchorTracker` projects the selected anchor each frame, `EncounterOverlayUi` renders the card and menu as plain DOM in the `HologramCanvas` overlay slot, and `placeFloating` (plan 06) clamps and flips. The fixed-CSS-size property Pattern 6 wanted is kept (the card is DOM in CSS px). Room labels do use one fullscreen drei `Html` layer with imperative updates (plan 14).

**RESEARCH Pattern 7 invisible pick-proxy meshes are not used.** Picking is nearest projected anchor within 22 CSS px (`pickNearest`, plan 06; `ScenePicker`, plan 14), which gives a 44 CSS px target with no draw call and no raycast.

## Plan file map (new files not named above)

| Plan | New files |
|------|-----------|
| 01 | `scene/activeDeck.ts`, `camera/cameraModes.ts`, `camera/CameraRig.tsx` |
| 03 | `scene/__tests__/helpers/deckplanFixture.ts` (shared real-deckplan loader for plans 03, 07, 10) |
| 04 | `scene/overlayInput.ts`, `scene/overlayModel.ts`, `scene/generate/doorIcons.ts` |
| 05 | `scene/revealState.ts`, `camera/rotationTween.ts`, `camera/degradeLadder.ts` |
| 06 | `camera/gestures.ts`, `camera/labelOverlap.ts`, `camera/floatingPlacement.ts` |
| 07 | `scene/nodeGeometryCache.ts`, `scene/generate/mergeParts.ts`, `scene/buildEncounterContent.ts`, `scene/drawBudget.ts` |
| 08 | `hologram/useCoarsePointer.ts`, `camera/DegradeMonitor.tsx`, `camera/useTwistGesture.ts` |
| 09 | `scene/sceneController.ts`, `camera/yawDriver.ts`, `EncounterScene.tsx` |
| 10 | `scene/iconTextures.ts`, `scene/overlayContent.ts`, `EncounterOverlays.tsx` |
| 11 | `ui/PoiCard.tsx`, `ui/DoorMenu.tsx`, `ui/ViewControls.tsx`, `encounter/renderer/overlayButtonStyles.ts` (shared with the 2D renderer) |
| 14 | `ui/ScenePicker.tsx`, `ui/RoomLabelLayer.tsx`, `ui/labelAnchors.ts` |
| 15 | `ui/selectionStore.ts`, `ui/AnchorTracker.tsx`, `ui/EncounterOverlayUi.tsx` |
| 12 | `EncounterHologram.tsx` |

## Metadata

**Analog search scope:** `src/components/domain/ship3d/`, `src/components/domain/hologram/`, `src/components/domain/encounter/` (animation, geometry, renderer), `core/payload_builder.py`, `core/encounter_utils.py`
**Files scanned:** about 25 (targeted reads and greps; no full reads of files over 2,000 lines)
**Pattern extraction date:** 2026-12-06
