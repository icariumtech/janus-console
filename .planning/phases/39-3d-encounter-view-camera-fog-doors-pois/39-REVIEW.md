---
phase: 39-3d-encounter-view-camera-fog-doors-pois
reviewed: 2026-12-08T00:00:00Z
depth: standard
files_reviewed: 11
files_reviewed_list:
  - src/components/domain/ship3d/EncounterHologram.tsx
  - src/components/domain/ship3d/Ship3DView.tsx
  - src/components/domain/ship3d/ui/ChamferEdges.tsx
  - src/components/domain/ship3d/ui/DoorMenu.tsx
  - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
  - src/components/domain/ship3d/ui/PoiCard.tsx
  - src/components/domain/ship3d/ui/RoomCard.tsx
  - src/components/domain/ship3d/ui/ScenePicker.tsx
  - src/components/domain/ship3d/ui/roomPick.ts
  - src/components/domain/ship3d/ui/selectionStore.ts
  - src/components/gm/views/EncounterView.tsx
findings:
  critical: 0
  warning: 2
  info: 3
  total: 5
status: issues_found
---

# Phase 39 (plan 39-17): Code Review Report

**Reviewed:** 2026-12-08
**Depth:** standard
**Files Reviewed:** 11 (tests skimmed for obvious problems only)
**Status:** issues_found

## Summary

Reviewed `git diff f88879f..HEAD` for the GM room select-then-confirm work. The stated invariants hold.

- **Player write path:** none. `roomsAllowed = isGM && onRoomToggle !== undefined` gates the picker data, the store, the card anchors, the overlay props and the card itself. `RoomCard` renders nothing without `onToggle`. `selectionStore.select` ignores a room selection unless `roomsAllowed`.
- **Priority and gestures:** door and POI picks win. Room picking goes through `isTap` plus the second-pointer `gesturePress` mark.
- **Mutation gate:** `onRoomToggle` comes from `mapMutationProps`, so the `bundleIsCurrent` gate is respected.
- **Toggle argument:** `onRoomToggle(id, vis === false)` is correctly the negation of the revealed state.
- **Pick maths:** `groundPointAt` is sound. It unprojects the near and far points, moves them into root space, and checks `t` in [0, 1].
- **Authored text:** the room name renders as a React text child. There is no HTML injection path.
- **Test files:** no `.only`, `.skip` or `console.log` in the added tests.
- **Necessity:** `necessity-review.md` was not loaded for this pass, so no necessity assessment was made and `necessity:` is omitted.

No blockers. There are two behavioural warnings: a card that can vanish the instant it opens, and a right-click guard that does not work for the event order on Windows.

## Warnings

### WR-01: Room card anchors at the room's label point, so selecting a large room can close the card immediately

**File:** `src/components/domain/ship3d/ui/roomPick.ts:169-182`, `src/components/domain/ship3d/EncounterHologram.tsx:129-132` and `:166-173`, `src/components/domain/ship3d/ui/EncounterOverlayUi.tsx:150-153`
**Issue:** The tap can land anywhere on a room's floor, but the card anchor is the room's label point (`roomLabelGrid`, the bounding-box centre for rect rooms).

- The overlay runs `if (anchorGone) store.select(null)` and `AnchorTracker` marks an anchor not visible when its projection is outside the canvas.
- When the GM is zoomed in or panned on a large room (cargo bay, hangar), the room floor under the cursor is on screen but the label point is not.
- The pick then selects the room, the anchor reports `visible: false`, and the selection is cleared on the next frame. From the GM's side the click does nothing.
- Such a room can only be selected once its centre is on screen. The same applies to an orbit view where the label point is behind a wall or off-screen.
- The pick already has the tap point (`ScenePick.screen`), which is guaranteed on screen. It is unused for the room kind.
- The summary mentions only the concave-room label-outside-floor case, not this one.

**Fix:** Anchor the room card at the tap's ground point, not at the label point. For example, carry the picked ground point in the selection (or a side channel on the store) and have `TrackedSelection` track a position built from it. At minimum, fall back to the tap's screen point when the label anchor projects off-screen, and skip the `anchorGone` auto-close for the first frame of a fresh room selection. Add a test with a large room whose centre projects outside the canvas.

### WR-02: Right-click movement guard is a no-op when contextmenu fires after pointerup, so a right-drag pan can open the room card

**File:** `src/components/domain/ship3d/ui/ScenePicker.tsx:150-157` and `:170-182`
**Issue:** `onUp` deletes the pending down sample for the released button (`downByButton.delete(button)`) before it returns for `button !== 0`. `onContextMenu` then reads `downByButton.get(2) ?? downByButton.get(0)`.

- On platforms where `contextmenu` fires on release, after `pointerup` (the Windows order the file's own comment cites), that entry is already gone.
- `down` is then `undefined`, so `if (down && !isTap(...)) return;` is skipped and the "right-drag does not pick" guard (Pitfall 18) never applies.
- The ScenePicker tests dispatch `pointerdown` then `contextmenu` with no `pointerup` in between, so they cannot catch this.
- It was already a latent problem for doors. This plan widens it: a right-drag camera pan on Windows previously opened a door menu only if it ended near a door. It now selects, and opens a card for, whatever room is under the release point, which is almost always one.
- The project is developed under WSL, so a Windows browser is the likely test environment.

**Fix:** Keep the right-button sample until the contextmenu path has consumed it. For example, in `onUp` do not delete the button-2 entry (delete it in `onContextMenu` and on the next `onDown`), or stash the last released right-button sample with a short expiry. Add a test that dispatches `pointerdown(button 2)`, `pointermove`/`pointerup` 40 px away, then `contextmenu`, and expects no pick.

## Info

### IN-01: Pick plane is a single floor Y, but card anchors honour a per-room floor

**File:** `src/components/domain/ship3d/EncounterHologram.tsx:125-132`, `src/components/domain/ship3d/ui/roomPick.ts:24-29`
**Issue:** `roomPick.groundY` is `sceneFloorY(model) + ROOM_T`, taken from the first room or deck-plate node. `roomAnchors` and the labels use `floorOf.get(roomId) ?? floorY`, which allows a different floor per room. If a drawn model ever holds rooms at more than one floorY (stacked decks in the GM listing), the card anchors sit on the correct slab but the pick intersects only the first deck's plane. A tap on a room at another height then picks the wrong room or none, and the hit point is parallax-shifted in orbit. This is correct today if the active deck is always a single floor.
**Fix:** Either document and assert in `roomPick` that all pickable rooms share one floor, or resolve per-floor planes (try each distinct floorY, nearest to the camera first).

### IN-02: `roomAnchors` is not as defensive as `roomAtGrid` and runs during render

**File:** `src/components/domain/ship3d/ui/roomPick.ts:169-182`
**Issue:** `roomAtGrid` and `footprintOf` guard malformed rooms (non-finite numbers, non-array fields). `roomAnchors` calls `roomLabelGrid` unguarded, in a `useMemo` during render. `roomLabelGrid` does `Math.min(...rects.map(r => r.x))`, which throws on a `null` rect entry and returns NaN for non-finite values. A bad YAML room would then throw out of `SceneLayers` (taking the 3D surface down) or yield a NaN anchor that never projects, so the card silently never shows for that room. The file header says "Nothing here throws".
**Fix:** Skip rooms where `footprintOf(room)` is null, and wrap `roomLabelGrid` in a try/finite check:

```ts
const f = footprintOf(room);
if (!f) continue;
const grid = roomLabelGrid(room);
if (!Number.isFinite(grid.gx) || !Number.isFinite(grid.gy)) continue;
```

### IN-03: Repeated hard-coded chrome colours and a dialog with no accessible name

**File:** `src/components/domain/ship3d/ui/RoomCard.tsx:46-68` and `:115-139`, `src/components/domain/ship3d/ui/DoorMenu.tsx:106`, `src/components/domain/ship3d/ui/ChamferEdges.tsx`
**Issue:**
- `#4a6b6b`, `#7ab8b8` and `#0f1515` are repeated as literals across `RoomCard`, `DoorMenu` and the `ChamferEdges` call sites, with the border colour passed in separately from the `border` style. They can drift, so the chamfer line and the border can end up different colours.
- `RoomCard` has `role="dialog"` with no `aria-label` or `aria-labelledby`.
- `ChamferEdges` adds two `<svg>` children to the `role="menu"` DoorMenu. They are `aria-hidden`, so this is harmless to screen readers, but it does add non-`menuitem` children to a menu.

**Fix:** Export the shared colours and a `FLOATING_BORDER_COLOR` from `floatingChrome.ts` and use them in all three. Add `aria-label={name || roomId}` (or `aria-labelledby` pointing at `data-room-name`) to the room dialog.

---

_Reviewed: 2026-12-08_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
