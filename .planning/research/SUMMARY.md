# Project Research Summary

**Project:** Mothership GM Terminal (janus)
**Milestone:** v4.0 3D Ships & Encounters
**Domain:** GM-driven tabletop encounter maps, moving from 2D/iso SVG to React Three Fiber, plus a Blender authoring pipeline with YAML write-back
**Researched:** 2026-12-01
**Confidence:** MEDIUM overall. HIGH for codebase facts and installed-library behaviour; MEDIUM-LOW for Blender exporter behaviour and reference products.

## Executive Summary

v4.0 replaces the 2D/iso SVG encounter renderer with one 3D renderer on the already-installed React Three Fiber stack (three 0.182, drei 10.7.7, R3F 9.5). No new npm or pip dependency is required in the app. The work is integration: a pure scene layer shared by a browser geometry generator (from `deckplan.yaml`), a Blender-built `model.glb` used for appearance only, and the existing payload, fog and SSE plumbing. The recommended pattern is "split authority": anything game logic references (rooms, doors, POIs, shafts, tokens, visibility) comes from YAML/payload and is generated in the browser; the glb contributes hull shape, engines, outlines and props. The 2D renderer stays working until 3D reaches parity and is deleted last.

The most important finding is that fog is a data problem. The server sends every room of the active deck to players (`core/payload_builder.py`), and `/data/<path>` serves any `.glb` with no login (verified). Hiding geometry client-side leaves it readable in devtools or from a static URL. A fog and geometry-delivery policy must be decided before generation or 3D fog work. Research disagrees on how strict this should be (see Conflicts).

Main technical risks: WebGL context exhaustion once every surface is 3D (one shared Canvas, or strict mount/unmount); Blender write-back corrupting or racing YAML (needs stable ids, comment-preserving patches, conflict hash); door-id drift when `along` doors are converted (explicit `id:` first, golden snapshots); Blender portability. Door simplification lands first because generator, write-back and door drag all depend on fixed positions.

## Key Findings

### Recommended Stack
No new packages in the app. three `ShapeGeometry`/`ShapeUtils` (bundled earcut) handles rooms with holes; `mergeGeometries` batches floors per deck; drei `CameraControls` drives an orthographic top-down camera and a perspective orbit camera; drei `Instances` renders props and tokens; drei `Html` renders labels (troika `Text` only for deck lettering, with a self-hosted `.ttf`/`.woff`). Picking is `Raycaster` plus plane intersection at deck Z, with `CameraControls` disabled during drags. Keep three and drei pinned; do not adopt drei 11 alpha. Blender runs headless from the executable (`blender -b --factory-startup --python-exit-code 1`), stdlib-only Python; `pip install bpy` is rejected. A host Python driver (PyYAML) reads YAML and hands Blender a JSON scene file. Binary upload uses multipart `request.FILES`, streamed with `os.replace`, with a size cap and magic-byte checks (`glTF`, `BLENDER`). No mesh compression for v4.0 (gzip is ~86–88% smaller; Draco/meshopt decoders cost more than they save). Add Django `GZipMiddleware` and verify with `curl --compressed -I`.

### Expected Features
**Must have (parity with 2D):** top-down orthographic view, clamped orbit, iso preset, GM-broadcast camera state (maps onto existing `encounter_projection` and rotation fields; wire names unchanged); token select, move (ground-plane raycast, snap-to-cell), status; instant token placement (no tween); reveal cascade (`scheduleReveal`), door states, vents, POI popups, room names, POI icons on revealed rooms only; deck selector, ±2 ghosted decks (non-interactive), top-down upper-deck clip, 0.7 s deck switch, shafts as 3D columns; scatter props for revealed rooms only, instanced; phone framing and touch (`touch-action: none` on canvas only), geometry-based lines, pick proxies ≥44 px; players read-only and synced over SSE, reconnect restores camera/deck/reveal.

**Should have:** exploded-view slider (reuses hull-derived stack step), section/cutaway, console glow from YAML state, GM-only hidden-room overlay, scanline/dissolve reveal, label fade and deck name labels.

**Defer:** stand-up figure tokens; focus-on-room camera tween (needs GM decision; conflicts with CRT cut rule); per-room wall cutaway; adaptive quality tiers; player-local look-around.

**Do not build:** player-controlled tokens or camera broadcast; free-fly camera; auto-rotate; per-token LOS; client-side-only fog; procedural auto-furnishing; per-prop DOM labels; exploded view by default; multiple unmanaged WebGL contexts.

### Architecture Approach
A single scene contract (`scene/contract.ts`) defines node types, `userData` keys, grid-to-world transform (`[x - cx, y - cy]`; deck floor `Y = (level - lowest) * deckSpacing`, default 3.2) and the door-status enum. The generator (`scene/generate/*`: floors, rooms, walls, doors, hull) and the glb adapter (`glbAdapter.ts`, replacing `ShipHologram`'s extras walking) both emit contract nodes; `merge.ts` combines them and flags stale models. Pure modules (`buildSceneModel`, `resolveHit`, `geometryKey`) are unit-tested without WebGL. Tokens, POIs, vents and door status are payload-driven overlays, never in the glb. Shafts are children of the ship root. Deck switching becomes camera focus plus opacity crossfade, replacing the GSAP slide. Write-back is a comment-preserving patch of value nodes only, limited to an allowlist (`rooms[].rects/polygon/circle/holes`, `doors[].position/width`, `hull`); `name`, `type`, `poi`, `vents`, `details`, `shafts`, `default_view`, and comments are never touched. Upload `POST /api/gm/upload-ship-model/<slug>/` checks the glb stamp against the canonical geometry fingerprint (422 on mismatch), `base_sha` guards the deckplan write (409), and `.blend` is never served from `/data/`.

Retired last: `EncounterMapRenderer`, `geometry/gridProjection.ts`, `mapView.ts`, `shaftGeometry.ts`, `useDeckStackMotion.ts`, `GhostDeckLayer`, `RoomsLayer`, `ShaftLayer`, `usePanZoom`, `svgCoordinates.ts`. Kept: `roomGeometry.ts`, `shaftRules.ts`, `doorVisibility.ts`, `scheduleReveal.ts`, `hullNormalizer.ts`, `polygon2d.ts`, `deckplanYamlEdits.ts` builders.

**Major components:**
1. Scene contract + `buildSceneModel` (pure): one definition of transform, node vocabulary, enums.
2. Generator + `glbAdapter` + `merge`: rooms and doors always from YAML; hull/props/outlines from glb when present.
3. `EncounterScene3D` + `CameraRig` + `DeckGroup` + layers, behind a renderer switch (`encounter_renderer`, mirroring `encounter_hologram`).
4. Picking (`resolveHit`, `pickPlane`) + `buildDoorPositionEdit`: grid-space hit resolution; edits stay in existing Monaco-agnostic builders.
5. Blender toolkit (`export_ship.py`, `build_ship.py`, writeback, golden fixtures) and server verification (`ship_fingerprint.py`, `glb_header.py`, `ship_model.py`).
6. Distribution: esbuild scene-spec bundle in CI, sync into janus-skills, installer, `/janus-build-ship` skill.

### Critical Pitfalls
1. **Hidden-room geometry reaches players.** Leak tests exclude `current_deck`. Fix: write the fog policy first, filter per viewer server-side with allowlist keys, remove the test exemption, add a scene-graph test.
2. **Public `model.glb` leaks spoilers and extras.** `serve_data_file` serves `.glb` without login; `export_extras=True`. Fix: explicit extras allowlist; keep interactive data out of the glb; test the glb JSON chunk.
3. **Door ids derived from list position.** `deriveId` falls back to `a__b__index`; status keyed by it. Relative doors: cronus 82 of 92, campaign ship 12, somnus 14, patrol_gunboat 6, base_alpha 3. Fix: explicit `id:` on every door first; convert with before/after snapshots of `{x, y, width, rooms}`; validator rejects `along`. Count implicit 0.5 doors too.
4. **Bulk YAML rewrite destroys comments and key order.** Fix: line-level or CST patches; semantic round-trip test.
5. **Write-back moves or overwrites geometry; races the editor.** Fix: stable `janus_id` (never names); world-space transforms, 3-decimal quantization; YAML fingerprint conflict check; atomic temp file plus `os.replace`.
6. **mtime staleness; silent Blender failures.** `model_url` uses `?v=<mtime>`; `ship.sh` lacks `--python-exit-code 1`. Fix: content-hash stamp verified server-side; fail on non-zero exit.
7. **Multiple WebGL contexts exhaust mobile browsers.** Fix: one shared Canvas (drei `View`) or one Canvas per visible surface with `loseContext()` on unmount; never hide with `display:none`. Decide before migration.
8. **Upload endpoints unauthenticated, CSRF-exempt, unbounded.** `api_gm_upload_image` uses `uploaded.read()`; no `DATA_UPLOAD_MAX*`/`FILE_UPLOAD_MAX*` settings. Fix: stream, cap, magic bytes, reject external URIs; auth decision is open (see Conflicts).
9. **`serve_data_file` string-prefix containment.** A sibling `data-backup/` passes. Fix: `Path.is_relative_to` before glb is served. Existing bug, but on the new serving path, so in scope.
10. **Transparency sorting, draw calls, phone fill rate.** Fix: explicit `renderOrder`; ~150 draw-call budget (LOW, measure); DPR cap 1.5 on coarse pointers; no bloom on player views; `frameloop="demand"`.

## Implications for Roadmap

Suggested phases follow the architecture wave order with PITFALLS gates as entry criteria.

### Phase 1: Decisions, fixtures and gates
**Rationale:** Fog policy, WebGL architecture, upload auth, door-status enum and fingerprint spec gate later work.
**Delivers:** written fog/geometry-delivery policy; WebGL context architecture; single door-status enum (BROKEN decision); fingerprint spec and golden fixtures for `somnus`, `cronus`, `demeter`, `patrol_gunboat`; profile-hull scope decision.
**Avoids:** Pitfalls 1, 2, 9, 11, 22.

### Phase 2: Fixed-position doors
**Rationale:** Generator doors, write-back door fields and door drag are undefined while `along` exists.
**Delivers:** explicit `id:` on every door (own commit); `along` converted surgically with before/after snapshots; `doorValidator` (fixed only, shared-edge check); `svg_to_map.py` emits fixed positions (Inkscape path stays supported); schema, MCP docs and janus-skills text updated.
**Avoids:** Pitfalls 3, 4.

### Phase 3: Pure scene layer
**Rationale:** Rules are tested headless before any WebGL work.
**Delivers:** `contract.ts`, `buildSceneModel`, `merge`, `resolveHit`, `gridToWorld`/`deckFloorY`, `geometryKey`, polygon winding normalisation, circle tessellation constant, area golden tests per shape kind.
**Avoids:** Pitfalls 19, 21.

### Phase 4: Generator, procedural hull, glb adapter
**Rationale:** Generated 3D is the baseline for every plain deckplan. The user chose the in-app profile hull, so the `hull_from_profile` TypeScript port moves into v4.0.
**Delivers:** `generate/floors`, `rooms`, `walls`, `doors`, procedural `hull` loft with validation; `glbAdapter`; golden test against glb extras; standalone test scene.
**Avoids:** Pitfalls 13, 20, 21, 22.

### Phase 5: 3D encounter view (player first, then GM), behind flag
**Rationale:** Largest surface; must reach parity before the hologram can replace the 2D map for players.
**Delivers:** `EncounterScene3D`, `CameraRig` (ortho top-down, clamped orbit, azimuth steps), `DeckGroup` with `renderOrder` layers, fog via reveal uniforms, door states, POIs, vents, tokens, shafts as ship-root columns, deck focus plus crossfade (reduced-motion cut), GM controls via existing popups, screen-space hit targets, touch gestures.
**Avoids:** Pitfalls 1, 12, 15, 16, 17.

### Phase 6: Surface migration and parity gate
**Rationale:** All surfaces move to 3D in v4.0; parity must be proven before 2D deletion.
**Delivers:** BRIDGE map, ship STATUS tab, GM map preview (`MapPreview` as thin wrapper; legacy SVG branch removed), editor preview with POI drag in top-down and door drag (`buildDoorPositionEdit`); `EncounterMapDisplay` as single facade. ARCH section 3 parity checklist ported to tests and verified on device.
**Avoids:** Pitfalls 11, 14, 18.

### Phase 7: Blender identity, stamp, write-back, server verification
**Rationale:** Blender track runs in parallel with Phases 3–5 after Phase 2; joins at distribution.
**Delivers:** keyed re-import (props and hand-shaped hull preserved via `janus_hull_master`); `prop` nodes with `room_id`; deck transform inverted on export (P1); `geometry.json` emitter; geometry stamp in glb; `BROKEN` accepted; comment-preserving write-back restricted to allowlisted keys; YAML-fingerprint conflict check; `ship_fingerprint.py`, `glb_header.py`; loader `model_status` and `model_settings` (reads `model.yaml`); `model:` default to `model.glb`; `--python-exit-code 1`; log capture.
**Avoids:** Pitfalls 5, 6, 7, 8, 22.

### Phase 8: Upload, concurrency and serving
**Delivers:** `upload-ship-model` (multipart, streamed, size caps, magic bytes, external-URI rejection, 409 on `base_sha`, 422 on stamp mismatch); `ship-blend` GET (GM-only, attachment); `If-Match` on `PUT /api/gm/data/<path>`; `Path.is_relative_to` fix in `serve_data_file`; `GZipMiddleware`; `nosniff`; reverse-proxy body-limit check; `_announce_data_changed`.
**Avoids:** Pitfalls 9, 10; ARCH P5/P6.

### Phase 9: Scatter props
**Delivers:** prop prototypes in glb; `props: [{type, pos, room_id, deck_id}]` in YAML via write-back (Path B); room-gated `Instances`; Blender scatter tool; per-kind materials; 512 px texture cap.
**Avoids:** Pitfall 23.

### Phase 10: Distribution through janus-skills
**Delivers:** esbuild scene-spec bundle (not Vite SSR; generated, not committed); sync job paths and rsync; `janus-skills/blender/` with provenance file; `install.sh`/`install.ps1` (ASCII-only); `janus-build-ship` skill; `along` guidance removed from three skill files; Blender OS detection (`BLENDER` env, PATH, per-OS locations, WSL detection); version gate; self-test fixture.
**Avoids:** Pitfall 8.

### Phase 11: Retire the 2D renderer
**Delivers:** deletion of ARCH section 3 "DELETE" modules; renderer switch replaces `encounter_hologram` toggle (then removed); `usePanZoom`, `svgCoordinates`, legacy branches, obsolete tests.
**Avoids:** Pitfall 18.

### Phase Ordering Rationale
- Door simplification (Phase 2) is the first dependency: generator, write-back and door drag all need fixed positions and explicit ids.
- Gates (Phase 1) precede any code touching fog, glb serving, uploads or WebGL contexts.
- Pure layer (Phase 3) precedes WebGL; CI stays headless.
- Blender track (7–8) runs parallel to 4–6 and joins at Phase 10.
- 2D deletion is last, so earlier phases revert independently.

### Research Flags
Needs deeper research during planning:
- **Phase 1:** fog/geometry-delivery policy is a GM decision, not just research.
- **Phase 4:** TypeScript port of `hull_from_profile` is new v4.0 scope; validation rules and glob parity with Blender need a spike.
- **Phase 5:** CameraControls camera-prop swap between ortho and perspective is unverified (fallback: key on projection mode). iOS context limits unknown; device test required.
- **Phase 6:** editor preview picking and POI/door drag in top-down; prototype on touch hardware.
- **Phase 7:** Blender exporter behaviour (extras, linked-duplicate instancing, `EXT_mesh_gpu_instancing`, `--python-exit-code`, Blender 5.x Python version) is MEDIUM-LOW; needs a test export.
- **Phase 8:** reverse proxy body limit on icarium unknown.
- **Phase 10:** installer and sync on non-WSL machines; Blender detection on macOS/Linux untested.

Standard patterns (skip research-phase): Phase 2 (surgical patching exists in repo), Phase 3 (three ShapeGeometry/earcut verified in installed source), serving/auth parts of Phase 8 (Django multipart and `FileResponse` standard), Phase 11 (parity-gated deletion).

## Conflicts With User Decisions and Between Research Files (flagged, not silently resolved)

1. **Profile hull in the browser vs ARCH D12.** ARCH defers the TypeScript port of `hull_from_profile`; the user chose the in-app profile hull for v4.0. Followed the user: port is in Phase 4. Cost: Pitfall 20 validation and Blender glob parity become v4.0 scope. `hull_from_profile.py` remains authoritative for the `.blend` path.
2. **Public glb and active-deck payload (fog stance).** ARCH D1 recommends accepting them as an extension of AR-35-01. FEATURES and PITFALLS call it a HIGH leak and want a per-viewer server filter before generation work. The user has not decided. Gate for Phase 1. This is new-feature scope (the glb is a new default artifact), not v3.0 debt.
3. **Upload authentication.** ARCH follows the trust-network model; PITFALLS 9 rates no-auth HIGH and recommends a per-campaign token. Intrinsic to the new upload feature, so in v4.0 scope. Decide in Phase 1.
4. **Write-back mechanism.** STACK: host Python plus fenced text splice (no Node on GM machine). ARCH: Node `writeback.mjs` using the `yaml` CST, shared with the editor. Both avoid `yaml.dump`. Choose in Phase 7; the choice determines whether GM machines need Node.
5. **Prop storage.** ARCH puts `prop` nodes with `room_id` inside the glb (leaks room membership through the public file). STACK Path B keeps positions in YAML and prototypes in glb. Followed STACK Path B.
6. **Deck switch.** PROJECT.md treats the 0.7 s GSAP slide as validated behaviour and says deck slides are "the only map tweens." ARCH D2 proposes camera focus plus crossfade. Confirm with the GM before Phase 5.
7. **Picking.** FEATURES/PITFALLS want screen-space hits with ≥44 px proxies; ARCH uses plane raycast plus grid math. Compatible (plane raycast for position, screen-space for hit). Token interaction model is decided in phase discussion, per the user.
8. **GM view of hidden rooms.** Dimmed geometry or outlines? Verify current 2D behaviour before choosing.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH (frontend) / MEDIUM-LOW (Blender) | Frontend APIs read from installed packages. Blender exporter instancing/extras, `--python-exit-code` and Blender 5.3 Python not verified by test export. |
| Features | MEDIUM | Parity baseline HIGH (PROJECT.md, renderer layout). Reference products (Atlas, Foundry, TaleSpire) LOW. |
| Architecture | HIGH (codebase) / MEDIUM (three/glTF) | Facts F1–F13 verified by path. ExtrudeGeometry and GLB layout from fetched summaries (LOW tier). |
| Pitfalls | HIGH (codebase) / MEDIUM (platform) | Leak, door-id, `serve_data_file`, upload findings verified in code. Context caps, draw-call budgets, iOS limits LOW. |

**Overall confidence:** MEDIUM. Codebase-facing decisions (fixed doors, scene contract, fingerprint, upload checks) are well grounded. Fog policy, Blender exporter behaviour and phone budgets need decisions or prototypes.

### Gaps to Address
- **Fog and geometry-delivery policy:** unresolved between ARCH and FEATURES/PITFALLS. GM decision in Phase 1.
- **Upload auth:** trust-network vs per-campaign token. Decide in Phase 1.
- **Blender exporter behaviour:** extras allowlist, linked-duplicate instancing, `EXT_mesh_gpu_instancing`, `--python-exit-code` on GM's build, Blender 5.x Python version (release dates conflicted). Test-export spike in Phase 7.
- **Reverse proxy body limit on icarium:** check `client_max_body_size` before Phase 8.
- **Two data copies (ARCH D6):** dev `data/` vs server volume; define write-back target and git refresh. `ship.blend` storage (D5): recommended server-side, gitignored; confirm.
- **Deck rotation (F4, D4):** Blender ignores `rotation`; define once in contract; confirm whether hull rotates with a deck.
- **Details linework (D3):** not in v4.0 target list; keep as gated lines or drop before Phase 5.
- **Door status BROKEN (F8):** pick one enum in Phase 1.
- **Device budgets:** draw calls (~150), DPR cap, iOS context limit, label count all LOW; measure on iPad and mid-range Android in Phases 5–6.
- **Stale-model UI:** GM-facing warning placement undesigned; include in Phase 7.
- **v3.0 debt (out of scope as standalone):** AR-35-01 endpoint auth and the `startswith` containment bug are v3.0 debt, but the new glb and upload paths inherit them, so they are handled in Phases 1 and 8 as new-feature scope.

## Sources

**Primary (HIGH):** repo code read directly (`core/payload_builder.py`, `core/views/campaign.py` `serve_data_file`/`_ALLOWED_MODEL_TYPES`, `core/views/gm_data_uploads.py`, `core/views/gm_data_files.py`, `core/views/gm_data_mapedit.py`, `core/data_loader.py`, `core/encounter_state.py`, `core/tests/test_payload_builder.py`, `doorNormalizer.ts`, `tools/blender/ship.sh`, `export_ship.py`, `holo_lib.py`, `deckplan_to_json.mjs`, `docs/schemas/schema-encounters.md`, `data/ships/*/deckplan.yaml`, `config/settings.py`); orchestrator-verified facts (`/data/` no login; `a__b__index` door ids; `along` counts; csrf_exempt upload endpoints); installed three 0.182.0, drei 10.7.7, camera-controls 3.1.2, troika-three-text 0.52.4; Django 5.2 settings reference.

**Secondary (MEDIUM):** Blender glTF exporter manual (4.4, 5.1 snippets); Blender Manual Scripting & Security (`-Y`/`--disable-autoexec`); Blender 4.4 and 5.1 release notes; three.js r182 ExtrudeGeometry and GLTFLoader source summaries; Khronos glTF 2.0 GLB layout; WebKit Bugzilla 218305, 156689, 195325, 218949; Apple Developer Forums 741327.

**Tertiary (LOW, validate):** Atlas, Foundry 3D Canvas, TaleSpire, Owlbear Rodeo references; drei `Html` performance threads; ~150 draw-call rule of thumb; WCAG 2.2 target sizes (24 px / 44 px).

---
*Research completed: 2026-12-01*
*Ready for roadmap: yes, after Phase 1 gate decisions (fog policy, upload auth, WebGL architecture, door-status enum, profile-hull scope) are recorded.*
