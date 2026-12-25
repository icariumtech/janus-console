---
phase: 42-editor-preview-on-3d
reviewed: 2026-12-21T19:55:57Z
depth: quick
files_reviewed: 24
files_reviewed_list:
  - src/components/domain/encounter/doors/doorNormalizer.ts
  - src/components/domain/encounter/doors/doorWall.ts
  - src/components/domain/encounter/geometry/roomMembership.ts
  - src/components/domain/ship3d/EncounterHologram.tsx
  - src/components/domain/ship3d/Ship3DView.tsx
  - src/components/domain/ship3d/ShipMapSurface.tsx
  - src/components/domain/ship3d/camera/CameraRig.tsx
  - src/components/domain/ship3d/camera/cameraModes.ts
  - src/components/domain/ship3d/editor/EditorInteractionLayer.tsx
  - src/components/domain/ship3d/editor/editorDrag.ts
  - src/components/domain/ship3d/editor/editorOptions.ts
  - src/components/domain/ship3d/editor/editorSignals.ts
  - src/components/domain/ship3d/scene/gridCentre.ts
  - src/components/domain/ship3d/scene/overlayContent.ts
  - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
  - src/components/domain/ship3d/ui/RoomLabelLayer.tsx
  - src/components/domain/ship3d/ui/editorPick.ts
  - src/components/domain/ship3d/ui/roomPick.ts
  - src/components/gm/views/FileEditorView.tsx
  - src/components/gm/views/deckplan/DeckplanPreviewPane.tsx
  - src/components/gm/views/deckplan/deckplanEditorActions.ts
  - src/components/gm/views/deckplan/deckplanYamlEdits.ts
  - src/components/gm/views/deckplan/editorOverlayInput.ts
  - src/components/gm/views/deckplan/editorSceneInput.ts
findings:
  critical: 4
  warning: 2
  info: 4
  total: 10
status: issues_found
---

# Phase 42: Code Review Report

**Reviewed:** 2026-12-21T19:55:57Z
**Depth:** quick
**Files Reviewed:** 24
**Status:** issues_found

## Narrative Findings (AI reviewer)

### Summary

Scope: the 24 source files listed in the config. Full bodies were read for 16 of them (the editor, pick, drag, signal and option modules, the deckplan YAML builders and action plans, the preview pane, and the door-wall and room-membership helpers). The rest were reviewed through their changed hunks in the phase diff (`EncounterHologram.tsx`, `Ship3DView.tsx`, `ShipMapSurface.tsx`, `CameraRig.tsx`, `cameraModes.ts`, `overlayContent.ts`, `EncounterOverlayUi.tsx`, `RoomLabelLayer.tsx`, `FileEditorView.tsx`).

Quick-depth pattern scans (secrets, dangerous calls, debug artifacts, empty catches, commented-out code, `any` and ts-ignore) returned nothing actionable across all 24 files.

The YAML text-edit builders were exercised, not just read. The real `deckplanYamlEdits.ts` and `deckplanEditorActions.ts` were bundled into a scratch directory outside the repo, the edits were applied to hand-written buffers, and each result was parsed with the repo's `yaml` package. The common click-to-add paths parse cleanly: a POI added inside a room whose `rects` key is last, and a POI added outside every room on a deck. Four blockers come from the cross-room move and the room-level add paths, and one of them silently deletes a whole room. The Monaco `executeEdits` application itself was not run.

The pointer and drag-lock machinery in `EditorInteractionLayer.tsx` holds up on the paths read. Every press exit goes through `endSession`, which releases capture and unlocks the camera, and unmount goes through `cancel('unmount')`. No leak was found there. The timing finding in `DeckplanPreviewPane.tsx` was traced from code, not reproduced in a browser. The vitest suite, the typecheck and a browser pass were not run.

### Critical Issues

#### CR-01: Cross-room POI move rebuilds the POI from raw parsed values, corrupting quoting and dropping authored keys

**File:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts:489-494` (item builder), `:574-579` (caller spreads the raw parsed POI)
**Issue:** `_buildAddPoiToRoomNodeEdit` builds a new flow map from only five fields and writes the parsed values into the text without escaping or quoting. Verified against the real builders:
- A label containing double quotes (source `label: 'Bob "the" thing'`) is written as `label: "Bob "the" thing"`. The result fails to parse ("Unexpected scalar at node end").
- An id that was quoted in the source (`"p,1"`) is written unquoted. The result parses, but the id silently becomes `p` and a stray key `1` appears.
- `description` and `shaft` are dropped silently. Both are documented POI fields in `docs/schemas/schema-encounters.md` ("POI Fields"). Losing `shaft` also breaks the ladder and elevator column link. `name` is renamed to `label`.
- A POI with no `icon` or `type` gets the defaults written into the buffer.

**Fix:** Re-emit from the whole parsed object instead of a hand-built template, so every authored key survives and every scalar is quoted correctly. For example:
```ts
import { stringify } from 'yaml';
// `raw` is the parsed POI (all keys); only position and id are authored by the edit.
const item = stringify({ ...raw, position: { x: newX, y: newY } }, { collectionStyle: 'flow', lineWidth: 0 }).trim();
const poiItem = `- ${item}`;
```
Replace the template at lines 492-494. Better still, copy the item's source text with `yamlText.slice(range)` and patch only its `position` value, so the authored formatting survives too. Add a round-trip test: parse, move, re-parse, and compare every key except `position`.

#### CR-02: Deleting a multi-line block POI removes only its first line, orphaning the rest

**File:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts:434-437` (`_buildDeletePoiLineEdit`), called from `:474` and from `buildPoiRoomMoveEdit` at `:577`
**Issue:** The delete range is `(startLine, 1) -> (startLine + 1, 1)`, which assumes the POI fits on one line. Block-style POIs are a supported authored form (see the note at `:133-134`). Moving one across rooms leaves `position:`, `x:` and `y:` behind as orphaned lines. Verified: the buffer then fails with "Sequence item without - indicator" and "A block sequence may not be used as an implicit map key". The same happens when a block POI is not the sole item in its list.
**Fix:** Delete through the item's last line, using the end of its CST range, instead of `startLine + 1`. Before deleting, confirm the item occupies its line(s) alone (see CR-03). If it does not, refuse the cross-room move and keep only the position edit. Add a test with a block-style POI that is both the sole item and the first of two.

#### CR-03: Whole-line deletes remove the enclosing room or sibling POIs when they share the POI's line; the room-level add mis-indents flow-style rooms

**File:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts:469-474` (`_buildDeletePoiItemWithCleanup`), `:434-437`; `:519` (room indent taken from the `id` key column)
**Issue:** Both delete branches delete whole lines. In a flow-style room, `- {id: r1, ..., poi: [{id: p1, ...}]}` puts the POI on the room's line. When p1 is the sole item, the branch at `:471` deletes from the `poi:` line through the next line, so the whole of room r1 disappears. Verified: after moving p1 out, the room is gone from the buffer and the result fails to parse. With `poi: [{p1}, {p2}]` on one line, moving p1 also deletes p2. Separately, the room-level add takes its indent from the `id` key's column, which in a flow room is far to the right. The inserted `poi:` line is mis-indented and the buffer fails to parse (verified).
**Fix:** Line-delete only when the item sits alone on its line: the text before its start must be whitespace plus `-`, and the text after its end must be whitespace or a comment. Otherwise either delete the exact character span (the item and one adjoining comma) or refuse the cross-room move. For the add, refuse flow-style rooms, or take the indent from the leading whitespace of the room's own line rather than from the `id` key's column.

#### CR-04: Adding a POI to a room whose `poi:` key is empty inserts a duplicate key

**File:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts:496-498` (checks only for a non-empty list), `:511-529` (absent branch inserts a new `poi:` key)
**Issue:** `_buildAddPoiToRoomNodeEdit` has no empty-key branch. The deck-level `buildAddPoiEdit` does (lines 290-310). When a room's `poi:` key is present with a null value, which happens when hand-typed or left behind by an earlier edit, the room path inserts a second `poi:` key. Verified: "Map keys must be unique", both when the empty key is the last key and when it is mid-room. A click on a floor cell inside that room therefore writes a broken buffer.
**Fix:** Before the absent branch, look up `_findKeyPair(roomNode, 'poi')`. If the key exists, insert the item right after its line, mirroring the deck-level poi-empty branch at lines 290-310.

### Warnings

#### WR-01: Debounced parse captures the deck id from when the timer was armed, so a deck switch within 200 ms is reverted

**File:** `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx:193` (`doParse` takes `currentDeckId`), `:242-250` (the timer closes over `selectedDeckId` from the render that changed `yamlText`; the deps exclude `selectedDeckId`)
**Issue:** If the GM types and then picks another deck within the debounce window, the pending timer fires with the old id. `resolvedId` is then the old deck, so `onDeckSelect` is not called, and `setMapData` and `setSceneInput` switch the preview back to the old deck while the selector shows the new one. The preview stays wrong until the next keystroke or deck switch. Traced from code, not reproduced in a browser.
**Fix:** Read `selectedDeckIdRef.current` inside the timer callback instead of the captured parameter. Move the `selectedDeckIdRef` declaration (currently at `:277-278`) above `doParse`.

#### WR-02: Same-room POI move rewrites the whole `position` map, silently dropping unknown keys, with no finiteness guard in the builder

**File:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts:169-175` (replacement text), reached from `:563` and from `planPoiMove` in `deckplanEditorActions.ts:60-66`
**Issue:** The replacement is `{x: ${newX}, y: ${newY}}` over the whole value node, so any other key under `position` is lost. Verified: `position: {x: 1, y: 1, z: 3}` becomes `{x: 2, y: 2}`. The exported builder also writes raw `${newX}` with no `Number.isFinite` check. `planPoiMove` guards this today, but a NaN would serialize as the text `NaN` for any other caller. The door builder already patches only the x and y scalars (`buildDoorPositionEdit`, `:619-669`), and the POI path should do the same.
**Fix:** Patch only the `x` and `y` value ranges, using a helper shared with `buildDoorPositionEdit`. Also refuse non-finite values inside `buildPositionEdit`.

### Info

#### IN-01: The drag lock is an unowned boolean, and the editor layer unlocks whatever holds it

**File:** `src/components/domain/ship3d/editor/EditorInteractionLayer.tsx:490` (unconditional `unlock()` in `endSession`), `:785` (`lock()`); `src/components/domain/ship3d/camera/dragLock.ts:36-44` (idempotent boolean)
**Issue:** If another owner, such as `TokenDragLayer` (`src/components/domain/ship3d/tokens/TokenDragLayer.tsx:329`), held the lock while this layer's press was live, this layer's `lock()` would be a no-op and its `endSession` would release the other owner's lock. This is latent: the editor pane does not pass `tokens`, so `TokenDragLayer` does not mount on the editor surface.
**Fix:** Give the lock an owner token (`lock(owner)` and `unlock(owner)`), or have `endSession` unlock only when this layer's own `lock()` changed the state.

#### IN-02: Duplicate POI ids can make the position edit and the delete target different entries

**File:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts:97-122` (`_findPoiNode` searches the deck list first), `:387-407` (`_findPoiOwner` searches room lists first), `:409-419` (`_findPlainPoi` searches rooms first)
**Issue:** For an id present both in a room list and in the deck list, a cross-room move can delete one entry and reposition the other. The door builder already refuses duplicates (`matches.length !== 1`, line 645).
**Fix:** Refuse (return `[]`) when the POI id matches more than one entry, and use one lookup order everywhere.

#### IN-03: A door drop is validated against the last good parse's wall but written into the live buffer

**File:** `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx:299-308` (`doorWallOf` reads `lastGoodParsedRef`); `src/components/gm/views/FileEditorView.tsx` (`onDoorMove`, in the phase diff, reads the live model at drop time)
**Issue:** If the rooms change in the buffer during the debounce window, the drop position is computed on the old wall and written into the new text. The door can then land off its wall and be dropped by the normalizer on the next parse. The window is narrow.
**Fix:** In `onDoorMove`, re-resolve the wall from the live text (`parseYamlSafe(liveText)` then `resolveDoorWall`) before planning the edit, or refuse when the live parse differs from the last good one.

#### IN-04: Unused exports in the drag state machine

**File:** `src/components/domain/ship3d/editor/editorDrag.ts:33-41` (`parseEditorDragKey`), `:137` and `:167` (`GhostHold.isHeld`)
**Issue:** Neither has a production caller; at most, tests use them. This is dead surface area.
**Fix:** Remove both, or use them where the logic is needed.

---

_Reviewed: 2026-12-21T19:55:57Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
