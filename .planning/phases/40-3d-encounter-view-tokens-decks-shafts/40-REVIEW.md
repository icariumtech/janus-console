---
phase: 40-3d-encounter-view-tokens-decks-shafts
reviewed: 2026-12-09T00:00:00Z
depth: standard
files_reviewed: 50
files_reviewed_list:
  - core/token_guard.py
  - core/views/encounter.py
  - core/views/helpers.py
  - src/components/domain/ship3d/EncounterHologram.tsx
  - src/components/domain/ship3d/Ship3DView.tsx
  - src/components/domain/ship3d/camera/CameraRig.tsx
  - src/components/domain/ship3d/camera/dragLock.ts
  - src/components/domain/ship3d/camera/poseStore.ts
  - src/components/domain/ship3d/camera/rotationTween.ts
  - src/components/domain/ship3d/camera/usePoseRestore.ts
  - src/components/domain/ship3d/scene/DeckFadeDriver.tsx
  - src/components/domain/ship3d/scene/ShaftStubLayer.tsx
  - src/components/domain/ship3d/scene/deckCrossfade.ts
  - src/components/domain/ship3d/scene/fadeMaterials.ts
  - src/components/domain/ship3d/scene/overlayContent.ts
  - src/components/domain/ship3d/scene/shaftAnchors.ts
  - src/components/domain/ship3d/scene/shaftInput.ts
  - src/components/domain/ship3d/scene/shaftStubContent.ts
  - src/components/domain/ship3d/scene/shaftStubs.ts
  - src/components/domain/ship3d/scene/useDeckFade.ts
  - src/components/domain/ship3d/tokens/TokenDragLayer.tsx
  - src/components/domain/ship3d/tokens/TokenInitialLayer.tsx
  - src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx
  - src/components/domain/ship3d/tokens/TokenSceneLayer.tsx
  - src/components/domain/ship3d/tokens/tokenCard.ts
  - src/components/domain/ship3d/tokens/tokenContent.ts
  - src/components/domain/ship3d/tokens/tokenDrag.ts
  - src/components/domain/ship3d/tokens/tokenDrop.ts
  - src/components/domain/ship3d/tokens/tokenFade.ts
  - src/components/domain/ship3d/tokens/tokenGlyphContent.ts
  - src/components/domain/ship3d/tokens/tokenGlyphs.ts
  - src/components/domain/ship3d/tokens/tokenImages.ts
  - src/components/domain/ship3d/tokens/tokenPlacement.ts
  - src/components/domain/ship3d/tokens/tokenScreenSize.ts
  - src/components/domain/ship3d/tokens/tokenSurface.ts
  - src/components/domain/ship3d/tokens/tokenVisibility.ts
  - src/components/domain/ship3d/ui/EncounterOverlayUi.tsx
  - src/components/domain/ship3d/ui/ScenePicker.tsx
  - src/components/domain/ship3d/ui/TokenCard.tsx
  - src/components/domain/ship3d/ui/ViewControls.tsx
  - src/components/domain/ship3d/ui/selectionStore.ts
  - src/components/domain/encounter/EncounterView.tsx
  - src/components/domain/encounter/Token.tsx
  - src/components/domain/encounter/TokenPopup.tsx
  - src/components/domain/encounter/tokenConstants.ts
  - src/components/domain/encounter/tokenMoveState.ts
  - src/components/gm/TokenPalette.tsx
  - src/components/gm/panels/TokenPalettePanel.tsx
  - src/components/gm/views/EncounterView.tsx
  - src/entries/SharedConsole.tsx
  - core/encounter_state.py
  - core/encounter_utils.py
findings:
  critical: 0
  warning: 5
  info: 4
  total: 9
  necessity: 1
status: issues_found
---

# Phase 40: Code Review Report

**Reviewed:** 2026-12-09
**Depth:** standard
**Files Reviewed:** 50 (the 48 scoped source files plus `core/encounter_state.py` and `core/encounter_utils.py`, read as callees)
**Status:** issues_found

## Summary

The authorization core holds up. `is_gm_request` requires authenticated plus `is_staff`. `gm_only` sits under `csrf_exempt` on place, remove, status and clear. The move endpoint judges a non-GM by token type and live room visibility. `is_room_hidden` matches the client predicate (`=== false`). The client fog rule keeps hidden-room and `hidden`-status tokens out of the picker anchors. The picker anchors come from `visibleTokens`, and the card lookup re-applies `tokenVisibleTo`. A player therefore cannot open a card on an unseen token.

The drag lock has one exit path, `endSession`. Unmount, view change, Escape, pointer cancel, a second pointer and a failed capture all reach it. Every three.js builder disposes the geometries and materials it creates. Textures are owned only by the image cache. I found no drag-lock leak, no hidden-token pick leak and no disposal gap in the main paths.

The defects are in the surrounding plumbing:
- Server input validation on the one endpoint anonymous callers can write to is thin.
- The token mutators are non-atomic, so the new occupancy rule can be raced.
- An existing unauthenticated endpoint feeds the new 3D image path with URLs the 3D gate always refuses.
- The optimistic-move bookkeeping in both consoles can still snap back or go stale under overlapping moves.

Known and not re-reported: plan 40-10 disarms after `onPlace` regardless of result, DOM labels do not fade with the crossfade, AR-40-01 and AR-40-02. Token and hidden-room data reaching player payloads (AR-35-01) is also not re-reported. Because of AR-35-01, the DOM initial letters for tokens in hidden rooms are not a new leak.

## Warnings

### WR-01: Token endpoints accept booleans, unbounded ints, non-dict bodies and arbitrary field types

**File:** `core/views/encounter.py:207-226` (place), `core/views/encounter.py:248-257` (move), `core/views/encounter.py:292-300` (remove), `core/views/encounter.py:318-331` (status)
**Issue:** `api_encounter_move_token` is the one write an anonymous caller can reach. Its validation is `isinstance(x, int)`, and `bool` is a subclass of `int`.
- A body of `{"x": true}` passes. It is stored as JSON `true`, and `cell_occupied` compares it as `1`.
- Client-side, `hasCell` (`Number.isInteger(true)` is false) silently drops the token from the 3D view. The 2D renderer draws it at `x + 0.5 = 1.5`.
- A 400-digit integer also passes. It serialises fine and comes back to JS as `Infinity`, so the same drop and a NaN transform follow.
- The bad value is broadcast to every console over SSE. This is distinct from the forged-but-valid coordinates in AR-40-01: this is state corruption, and a player cannot repair it.

Related gaps on the same handlers:
- `post_json` never checks that the parsed body is a dict. A JSON list body makes `data.get(...)` raise `AttributeError`, which is a 500 for an anonymous caller. `set_hologram`, `rotate_view` and `set_projection` already guard this.
- The move path hardened `token_id` against unhashable values (`isinstance(token_id, str)`). `remove` and `status` did not. `enc.remove_token` does `token_id not in tokens`, and a list or dict id raises `TypeError`, which is a 500.
- `place_token` stores `name`, `image_url` and `room_id` of any type or length. The 2D `Token.tsx:74` and `:80` call `data.image_url.trim()` and `data.name.charAt(0)`. A non-string value throws during render for every player display.
- `image_url` is not restricted to the servable `/data/...` path. The 3D layer's `isSafeTokenImageUrl` refuses anything else, but the 2D `<image href>` loads any `https://` URL, so the two views disagree and a GM typo makes player browsers fetch a third-party URL.

**Fix:**
```python
def _is_cell(v):
    return type(v) is int and -10_000 <= v <= 10_000

# in post_json (or each handler): reject non-dict bodies
if not isinstance(data, dict):
    return JsonResponse({'error': 'Request body must be a JSON object'}, status=400)

# place/move
if not _is_cell(x) or not _is_cell(y):
    return JsonResponse({'error': 'x and y must be integers'}, status=400)
# place
if not isinstance(name, str) or not name.strip() or len(name) > 64: ...
if not isinstance(image_url, str) or (image_url and not image_url.startswith('/data/')): ...
if not isinstance(room_id, str): ...
# remove/status: mirror the move handler's isinstance(token_id, str) guard
```

### WR-02: Occupancy and move checks are check-then-act over a non-atomic read-modify-write

**File:** `core/views/encounter.py:231-233` and `:262-276`, with `core/encounter_state.py:161-178`
**Issue:** The new "Cell is occupied" invariant is enforced by reading the tokens (`get_tokens_for_location`), testing, and then calling `enc.move_token` or `enc.place_token`. Those functions re-read state and write it back through `_sync`, with no lock.
- `core/encounter_state.py` already provides `_sync_fn`, which runs the read-modify-write inside the store lock, and rotation uses it. The token mutators do not.
- Two overlapping moves to the same cell (two players dropping tokens at once) both pass `cell_occupied` and both succeed. The 409 is not a guarantee.
- Two overlapping moves of different tokens can also lose one update. Each copies `tokens_by_loc`, sets its own token, and the second `_sync` overwrites the first.
- The result is stacked tokens that the client drop rule and the server rule both claim cannot exist.

**Fix:** Do the occupancy test inside the atomic update. For example, add `enc.move_token_checked(slug, deck_id, token_id, x, y, room_id)` built on `_sync_fn(lambda state: ...)`. It re-reads the bucket, runs `cell_occupied(tokens, x, y, exclude_id=token_id)`, and raises `ValueError` on conflict or `KeyError` on a missing token. Map those to 409 and 404 in the view. Do the same for `place_token`, `remove_token`, `update_token_status` and `clear_tokens`, which share the lost-update shape.

### WR-03: `api_encounter_token_images` is unauthenticated and lists every NPC and crew name

**File:** `core/views/encounter.py:379-429`
**Issue:** The endpoint is routed at `api/gm/encounter/token-images/`. The client docstring (`encounterApi.getTokenImages`) says "GM only". The view has no `login_required` or `gm_only` decorator, and `MIDDLEWARE` in `config/settings.py` has no authentication gate. Any anonymous caller can fetch the name, role bucket and portrait path of every crew member and NPC, including NPCs the GM has not introduced. Phase 40 added `gm_only` to the four token writes and left this read open. It is `@csrf_exempt` for no reason, since it is a GET.
**Fix:**
```python
@gm_only
def api_encounter_token_images(request):
```
Drop `@csrf_exempt`. The `GET` check inside the view can stay.

### WR-04: Loose portrait files are returned as non-servable relative URLs, so they can never render in 3D

**File:** `core/views/encounter.py:421-426`
**Issue:** Crew and NPC portraits come from YAML as `/data/campaign/images/portraits/x.png`, which is the `serve_data_file` route. The loose-file scan returns `str(img_file.relative_to(loader.data_dir))`, which is `campaign/images/portraits/x.png`, with no leading `/` and no `/data/` prefix.
- The 3D gate (`isSafeTokenImageUrl`, `tokenImages.ts:26-33`) requires a leading `/` and refuses it. Every `creature` token created from a loose file permanently falls back to a plain disc in 3D.
- In 2D and in the palette `<img src>` the relative value resolves against `/gmconsole/` and is broken too.
- This is pre-existing, but Phase 40's new URL gate turns it into a permanent, silent loss of the token image. The palette still shows the image because `TokenImageGallery` renders the same broken URL.

**Fix:**
```python
'url': '/data/' + img_file.relative_to(loader.data_dir).as_posix(),
```
Cover it with a test that every returned `url` starts with `/data/`. Loose files that duplicate an NPC portrait are listed twice (type `npc` and type `creature`); consider skipping files already referenced by a crew or NPC record.

### WR-05: `tokenMoveInFlight` is a boolean, so overlapping moves drop SSE updates and can revert onto stale state

**File:** `src/entries/SharedConsole.tsx:171-192` and `:365-369`; `src/components/gm/views/EncounterView.tsx:203-212` and `:336-351`
**Issue:** Phase 40 makes back-to-back drags routine. The in-flight guard is one boolean that each move sets true and its own `finally` sets false.
- Move A (in flight) and move B start. A's `finally` sets the flag false while B is still pending. An SSE push that carries B's old position now overwrites B's optimistic position (a visible snap-back) until B's response lands.
- The guard works by discarding incoming SSE token payloads. In the GM console the sync effect depends only on `activeView?.encounter_tokens`, so a discarded payload is never replayed when the flag clears.
- On the failure path the code only reverts the dragged token to its pre-move position. A discarded SSE payload (the GM removed another token, another player moved) is lost, and the display stays stale until the next push.
- `previous` is read from `encounterTokensRef.current`, which is updated per render. If two moves of the same token are issued before a re-render, the second captures the first's optimistic position, and its revert lands there instead of the true origin.

**Fix:** Replace the boolean with a counter (`inFlight.current += 1` before the call and `-= 1` in `finally`) and skip updates only while it is above zero. On reaching zero, re-apply the latest `activeView.encounter_tokens` (keep it in a ref). Take the revert snapshot from the first outstanding move of that token, or revert to the server's `result.tokens` by refetching.

## Info

### IN-01: Palette template identity ignores `imageUrl`

**File:** `src/components/gm/TokenPalette.tsx:130-132` and `:287`
**Issue:** "Already armed" and "selected" compare only `name` and `type`. Two templates with the same name and type but different images are one template to the palette. This happens with a custom token named like an existing NPC, or with a loose image file that duplicates a portrait (WR-04). Tapping the second one disarms instead of re-arming with its image, and both tiles highlight at once. `tokenPlacement.sameTemplate` and `EncounterHologram.sameArmed` do compare `imageUrl`, so the three comparisons disagree.
**Fix:** Compare the same three fields everywhere, ideally through one exported `sameTemplate` helper.

### IN-02: `refused` placement branch cannot disarm

**Category:** necessity
**File:** `src/components/domain/ship3d/tokens/TokenPlacementLayer.tsx:129`
**Issue:** `if (nextArmed(armed, 'refused') === null) onDisarm();`. In `tokenPlacement.nextArmed`, the `refused` case returns its `armed` argument. Here `armed` is the non-null `props.armed: ArmedToken`, so the result is never `null` and `onDisarm` is unreachable on this path. It is generality without an instantiation: the state machine is called to confirm a result that is fixed by construction. The comment says the token stays armed, which is the actual behaviour.
**Fix:** Delete the line and keep the comment (a refused tap leaves the token armed).

### IN-03: A disposed texture can be handed to a rebuild when more than 8 distinct images are on a deck

**File:** `src/components/domain/ship3d/tokens/TokenSceneLayer.tsx:141-146` and `:150-170`
**Issue:** The `imageKey` effect calls `cache.sync`, which disposes a texture the moment its URL leaves the wanted set. The `images` state that the build effect reads is only refreshed by the following `setImages`. When an entry set change pushes a still-present URL past the 8-image cap, the build effect in the same commit sees the stale `images`, finds `images.has(url)`, and draws that token's disc with the already-disposed texture. The renderer re-uploads it, and since the cache no longer owns it, that GPU texture is never disposed. A second rebuild corrects the picture. The leak is one texture per occurrence, and only above 8 distinct images.
**Fix:** Have `sync` return the dropped URLs and filter `images` through the cache's current `get()` snapshot inside the build effect, rather than the React state copy.

### IN-04: `csrf_exempt` is kept on endpoints that now authenticate with the session cookie

**File:** `core/views/encounter.py:190-193`, `:283-285`, `:309-311`, `:340-342`
**Issue:** These four views were open before. They are now gated on a staff session cookie, so CSRF protection stops being redundant: with `csrf_exempt` a cross-site request that carries the GM's cookie is accepted. Django's default `SameSite=Lax` session cookie blocks this for cross-site POSTs, and `config/settings.py` does not override it, so this is not exploitable today. It becomes exploitable if `SESSION_COOKIE_SAMESITE` is ever relaxed, for example for a cross-origin proxy deployment, which `CSRF_TRUSTED_ORIGINS` hints at.
**Fix:** Keep `csrf_exempt` only on `api_encounter_move_token`, which anonymous players must reach. Send the CSRF token from the GM console (the other `@login_required` endpoints already work this way), or pin `SESSION_COOKIE_SAMESITE = 'Lax'` explicitly in settings with a comment.

---

_Reviewed: 2026-12-09_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
