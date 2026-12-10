---
phase: 40-3d-encounter-view-tokens-decks-shafts
plan: 06
subsystem: ui
tags: [tokens, three, r3f, instancing, fade, glyphs, vitest, tdd, encounter]
requires:
  - phase: 40
    provides: "40-02 visibleTokens/tokenVisibleTo/tokenContentKey/GLYPH_SPECS; 40-03 TokenSurface, cellCentreWorld; 40-05 easeInOutCubic, applyFade"
provides:
  - "ship3d/tokens/tokenContent.ts: buildTokenContent, hasCell, DISC_RADIUS, DISC_LIFT, RIM_RADIUS, TokenContent"
  - "ship3d/tokens/TokenSceneLayer.tsx: TokenSceneLayer({tokens, centre, floorY, viewer, roomVisibility})"
  - "ship3d/tokens/tokenFade.ts: createTokenFade, TOKEN_FADE_MS"
  - "ship3d/tokens/tokenGlyphContent.ts: buildGlyphContent, GlyphContent"
  - "ship3d/tokens/tokenImages.ts: isSafeTokenImageUrl, pickImageGroups, MAX_TOKEN_IMAGES, createImageCache"
  - "EncounterHologramProps.tokens and EncounterSurface.tokens (TokenSurface), reaching the canvas as a content-keyed stable TokenState"
affects: [40-07, 40-08, 40-09, 40-10, 40-12, 40-13]
plan_head_before: 321bc7546474644b1fa27657a9ebb3abf9f44953
plan_head_after: dbf45cf80d701655d3bdf4e9092d2c447a3b66fc
actuals:
  tokens: 37800
  tasks: 3
  commits: 7
tech-stack:
  added: []
  patterns:
    - "Content-keyed stable value (tokenContentKey) is the only token input of the memoised canvas subtree, so an identical SSE payload never rebuilds the bloom pass"
    - "Fog decides a per-token TARGET alpha (1, 0, or the 0.22 GM dim); a tween (tokenFade) moves toward it and writes straight to GPU buffers from useFrame, never React state"
    - "One ShaderMaterial family with a uOpacity uniform and a per-instance or per-vertex alpha attribute, so applyFade fades the whole layer and keeps the per-token alpha"
    - "Injected loader and disposer on the image cache, so the url rule, the cap and the lifecycle are tested without WebGL"
key-files:
  created:
    - src/components/domain/ship3d/tokens/tokenContent.ts
    - src/components/domain/ship3d/tokens/TokenSceneLayer.tsx
    - src/components/domain/ship3d/tokens/tokenFade.ts
    - src/components/domain/ship3d/tokens/tokenGlyphContent.ts
    - src/components/domain/ship3d/tokens/tokenImages.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenContent.test.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenFade.test.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenGlyphContent.test.ts
    - src/components/domain/ship3d/tokens/__tests__/tokenImages.test.ts
  modified:
    - src/components/domain/ship3d/EncounterHologram.tsx
    - src/components/domain/ship3d/Ship3DView.tsx
    - src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx
    - src/components/domain/ship3d/__tests__/Ship3DView.test.tsx
key-decisions:
  - "A player surface builds content from every token that is not status hidden and lets the fog set only the fade target (0 for a hidden room), so a hidden room fades its tokens out over 400 ms and a room toggle never rebuilds content"
  - "The GM dim (0.22) is carried in the fade target, not baked in the entry, so a GM room toggle fades too and the layer entries always carry dim 1; buildTokenContent still honours an entry dim for other callers"
  - "Status glyphs are drawn analytically in the Points fragment shader (dot, X, bolt) instead of canvas textures; no canvas, no icon library, testable in jsdom"
  - "An image token is drawn only in its image InstancedMesh (circular crop), not under a type disc; its rim stays in the type colour"
  - "Texture cache evicts and disposes a texture the moment its url is no longer wanted, and a load that finishes after its url was dropped is disposed at once"
requirements-completed: [TOKN-08, TOKN-09]
coverage:
  - id: D1
    description: "A token on a cell is an instanced flat disc (radius 0.45, 0.02 above the slab, cell centre, type colour) reached from the Ship3DView encounter.tokens prop through a content-keyed stable TokenState"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenContent.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/EncounterHologram.test.tsx#the token layer"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/__tests__/Ship3DView.test.tsx#forwards the surface tokens"
        status: pass
    human_judgment: false
  - id: D2
    description: "Fog and fade: a hidden-room token fades out over 400 ms (cut under reduced motion), first sight snaps, the GM sees hidden-room and hidden-status tokens at 0.22, a player gets no node for status hidden"
    requirement: TOKN-08
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenFade.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenContent.test.ts#per-instance alpha and the layer uniform"
        status: pass
    human_judgment: false
  - id: D3
    description: "Status glyphs in fixed slots (dot top-right, X centred at 0.7, bolt top-left, dashed teal ring on the rim), screen-sized, one draw call per status; images same-origin only, eight distinct at most; whole layer within 20 draw calls"
    requirement: TOKN-09
    verification:
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenGlyphContent.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenImages.test.ts"
        status: pass
      - kind: unit
        ref: "src/components/domain/ship3d/tokens/__tests__/tokenContent.test.ts#the whole token layer stays within the 20 draw-call budget"
        status: pass
      - kind: command
        ref: "pnpm run typecheck"
        status: pass
    human_judgment: false
  - id: D4
    description: "The shaders compile and the tokens, glyphs, rim and fade look right on a real WebGL canvas for GM and player, and a status reads at a shallow orbit angle (jsdom has no WebGL)"
    requirement: TOKN-09
    human_judgment: true
    rationale: "Geometry, buffers, alpha writes and draw-call counts are asserted headless; the GLSL and the visual read are judged on a real canvas in the plan 13 human check"
duration: 11 min
completed: 2026-12-10
status: complete
---

# Phase 40 Plan 06: Tokens in the 3D Encounter View Summary

**Tokens draw in the 3D encounter view as instanced flat discs with a shared rim, status glyphs and capped same-origin images, fading over 400 ms with their room, in at most 17 draw calls however many tokens there are.**

## Performance

- **Duration:** 11 min (2026-12-10T03:22Z to 03:33Z)
- **Tasks:** 3 (tracer, then two `tdd="true"` expansions: RED test commit then GREEN feature commit each)
- **Files:** 13 (9 created, 4 modified)

## Accomplishments

- **Tracer (Task 1):** `encounter.tokens` on `Ship3DView` reaches `EncounterHologram`, which derives a stable `TokenState` keyed on `tokenContentKey`; only that value enters `EncounterCanvasContent` (compared by identity in `sameCanvasContent`, by content key in `sameHologram`), so an identical SSE payload re-renders nothing in the canvas. `SceneLayers` mounts `TokenSceneLayer` after the overlays inside the yaw group. The tracer verify was re-run end to end in auto mode before expanding.
- **Discs and rim (Task 2):** one `InstancedMesh` per token type (at most 4) over a flat circle of radius 0.45 at `floorY + ROOM_T + 0.02`, colours from `TOKEN_COLORS`; one rim `LineSegments` for every token (radius 0.5, the dark gap of the UI-SPEC). The material is a `ShaderMaterial` with an `instanceAlpha` attribute and a `uOpacity` uniform (plan 05 `applyFade` fades the whole layer and keeps the per-token alpha); a pixel under 0.01 alpha is discarded.
- **Fade (Task 2):** `createTokenFade` takes time as a parameter: first sight snaps (D-13), a changed target eases 400 ms on the shared `easeInOutCubic`, a mid-fade retarget starts from the current alpha, reduced motion cuts, absent ids are dropped. The layer feeds it fog targets (1, 0, or the GM 0.22) and writes alpha from `useFrame`, asking the demand loop for a frame only while a fade runs.
- **Glyphs (Task 3):** one screen-sized `Points` per status with a point shape (dot top-right, X centred at 0.7, bolt top-left), drawn analytically in the fragment shader, plus one dashed teal `LineSegments` ring for PANICKED on the rim radius. At most 4 draw calls; `hidden` and unknown statuses draw nothing; glyph alpha follows the token fade.
- **Images (Task 3):** `isSafeTokenImageUrl` accepts only a single-slash same-origin path (and refuses `//`, `/\`, control characters, schemes, non-strings); `pickImageGroups` keeps the first 8 distinct safe urls in token id order; `createImageCache` loads each url once, never retries a failure, disposes a texture when its url is no longer wanted and ignores a late load. Tokens sharing an image share one `InstancedMesh` (circular crop); everything else keeps the type colour.
- **Budget:** 4 types + 8 images + 1 rim + 4 glyph calls = 17, asserted for 200 tokens (limit 20).

## Task Commits

1. **Task 1 RED:** `02dda01` test(40-06): add failing token content tracer test
2. **Task 1 GREEN:** `0533c04` feat(40-06): draw tokens as instanced discs from the encounter surface
3. **Task 2 RED:** `189e13a` test(40-06): add failing token fade and visual tests
4. **Task 2 GREEN:** `4da103d` feat(40-06): fade tokens with their room and add rims
5. **Task 3 RED:** `0385fc7` test(40-06): add failing glyph and image tests
6. **Task 3 GREEN:** `fa4d954` feat(40-06): draw token status glyphs and images
7. **Budget test:** `dbf45cf` test(40-06): hold the token layer to the draw-call budget

## Verification

- `pnpm vitest run src/components/domain/ship3d`: 72 files, 1181 tests pass (existing hologram and Ship3DView suites stay green).
- Task tests: tokenContent 14, tokenFade 10, tokenGlyphContent 11, tokenImages 14 (all above the plan minimums).
- `pnpm run typecheck`: exit 0.
- Acceptance greps: `TokenSceneLayer` in EncounterHologram 2, `tokens?: TokenSurface` in Ship3DView 1, `tokenContentKey` in EncounterHologram 3, `easeInOutCubic` in tokenFade 2, `uOpacity` and `instanceAlpha` in tokenContent present, `MAX_TOKEN_IMAGES` in tokenImages present, `8b7355` in tokenGlyphContent 0.

## Deviations from Plan

### Auto-fixed / design adjustments

**1. [Rule 1 - Consistency] Tracer draw-call counts changed when the rim arrived**
- **Found during:** Task 2
- **Issue:** The Task 1 tests asserted 1 call for one token and 4 for four types; Task 2 adds the one shared rim, so the counts are 2 and 5.
- **Fix:** Updated those two assertions in the same GREEN commit and added a check that the rim is the only extra call.
- **Commit:** `4da103d`

**2. [Rule 2 - Missing critical] A token with a protocol-folding url must not reach the loader**
- **Found during:** Task 3
- **Issue:** "Starts with a single slash" alone admits `/\host` and `/<tab>/host`, which a browser folds into the protocol-relative `//host` (a foreign-origin request, T-40-18).
- **Fix:** `isSafeTokenImageUrl` also rejects a second slash or backslash right after the first, any control character, a backslash anywhere and a url over 2048 characters (tests cover each spelling).
- **Commit:** `fa4d954`

**3. [Plan interface extension] Glyph content also exposes `setAlphas` and `setDpr`**
- The plan lists `{group, drawCalls, dispose}` but also requires glyphs to share the token fade and keep a constant CSS size; both need a handle. Added `setAlphas(map)` and `setDpr(dpr)`.

**4. [Design] Dim carried in the fade target**
- The plan step says the content is fed `dim` per entry and also that the target is `dim` when visible; doing both would square the dim. The layer builds entries at dim 1 and puts the 0.22 in the target, so a GM room toggle fades and never rebuilds.

## Known Limits

- WebGL draws every line at 1 px, so the PANICKED ring is 1 px, not the 2 CSS px of the 2D overlay; its dashed shape and teal colour carry the meaning.
- The initial letter on an imageless disc is deliberately left to plan 10 (the plan says it needs the on-screen size check).
- A token whose cell lies outside every room is still drawn at its cell, a token with a non-integer or non-finite x or y is skipped, and two tokens on one cell draw on top of each other (the flagged assumptions of the plan).
- No stubs: no hardcoded empty value reaches the UI and no placeholder text was added. The WINDOWS ledger gets no entry.

## Threat Flags

None. The one new network surface (the texture loader) is the plan's own T-40-18, mitigated by `isSafeTokenImageUrl` before any load.

## Next Phase Readiness

- Plans 07 to 10 can pass the same `tokens` surface and mount the card and picks beside `TokenSceneLayer`; the layer takes no callbacks yet (the plan forbids adding any).
- Plan 12 should note `TokenSceneLayer` content is faded by `applyFade` through `uOpacity` (discs, rim and glyphs all have it).
- Plan 13 human check must confirm the GLSL compiles on a real WebGL canvas (no jsdom coverage) and the statuses read at a shallow orbit angle.

## Self-Check: PASSED

All 9 created files exist and commits `02dda01`, `0533c04`, `189e13a`, `4da103d`, `0385fc7`, `fa4d954`, `dbf45cf` are ancestors of HEAD.
