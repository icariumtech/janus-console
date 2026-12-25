# Pitfalls Research

**Domain:** Adding 3D (React Three Fiber) map rendering, in-browser geometry generation, a Blender authoring pipeline with YAML write-back, and binary uploads to an existing Django + React GM tool that players use on phones and tablets at the table
**Milestone:** v4.0 3D Ships & Encounters
**Researched:** 2026-12-01
**Confidence:** HIGH for codebase-grounded findings (read directly in the repo, file paths given). MEDIUM for platform and library behaviour checked against web sources (listed under Sources). LOW where marked; those need a device or prototype check before they become requirements.

## How to read this file

Phase labels are working names; the roadmap does not exist yet. They match the milestone's feature list:

- **[DOOR]** door simplification (remove relative `along` doors, convert YAML)
- **[GEN]** in-browser 3D generation from `deckplan.yaml` (floors, doors, polygons with holes, circles, procedural hull)
- **[VIEW]** 3D encounter view (top-down + orbit, tokens, fog, reveal, doors, vents, POIs, shafts, SSE sync)
- **[MIGRATE]** all map surfaces to 3D, deckplan editor preview, 2D/iso renderer deletion
- **[BLEND]** Blender as ship master, `model.glb` export, geometry write-back into YAML, stale-model detection
- **[PROPS]** scatter props
- **[SKILL]** out-of-repo Blender build via janus-skills, upload endpoint for `.glb`/`.blend`

**[GATE]** marks a decision that must be made before the named phase starts. Four of the pitfalls below are gates, not tasks. Missing them means rework in a later phase.

## Gates the Roadmap Should Add

1. **Fog policy before [GEN]/[VIEW].** Decide what geometry a player client may ever receive (see Critical Pitfall 1). Generated meshes and the public `model.glb` both depend on it.
2. **Explicit door ids before [DOOR] conversion.** Door ids are derived from list position today (see Critical Pitfall 3). Conversion must pin ids first.
3. **One-WebGL-context architecture before [MIGRATE].** Decide how many `<Canvas>` elements a page may hold and how hidden surfaces release their context (see Critical Pitfall 11).
4. **Upload authentication and format policy before [SKILL].** Current upload endpoints are unauthenticated (see Critical Pitfall 9).

---

## Critical Pitfalls

### Pitfall 1: The player client already receives hidden-room geometry; 3D generation makes it worse

**What goes wrong:**
Fog of war in the current renderer is cosmetic. The server sends the full active deck to players, including rooms the GM has not revealed. The client hides them. Anyone with browser devtools can read the hidden rooms' geometry, names and POIs. Once [GEN] builds meshes from that same deck, hidden rooms also exist in GPU buffers, scene graph and JS heap, and become one `scene.traverse` away.

**Evidence (read in code):**
- `core/payload_builder.py` `_add_encounter_location` sends `current_deck` as `withhold_hidden_shaft_pois(normalize_deck_poi(current_deck), visibility)`. That function removes only shaft-bearing POIs in hidden rooms. The `rooms` array, with each room's full geometry and non-shaft POIs, passes through unchanged.
- `core/tests/test_payload_builder.py` (around lines 680-700) runs its leak assertions on the payload *with `current_deck` removed* (`_payload_text_without_current_deck`). The suite therefore treats the active deck as allowed to leak. Only neighbour ghosts are allowlisted (`ghost_room`, `GHOST_ROOM_ALLOWED_KEYS`).
- `src/components/domain/encounter/doors/doorVisibility.ts` and `isRoomHidden` callers apply fog client-side.

**Why it happens:**
The original 2D renderer was built to show full maps to the GM and filter visually. The "trust network" model (AR-35-01 accepted risk) was accepted for GM endpoints. It was then carried over to player payloads without a server-side policy. The test suite was written to pass around the exemption.

**Consequences:**
- A player can open devtools and see every room, including a "secret_lab" the GM has not revealed.
- The 3D view makes geometry-level leaks easier to extract (full meshes, not just JSON) and makes an accidental "render all rooms, fade hidden ones" bug likely.
- Any spoiler in a room name or POI label is exposed the moment the deck is sent.

**How to avoid:**
- **[GATE, before [GEN]]** Write the fog policy down. Recommended: the server builds a per-viewer deck for players containing only revealed rooms, their doors, their POIs and the hull outline. Hidden rooms are sent when they are revealed, not earlier. This follows the ghost-deck pattern already in the code (allowlist keys, not denylist).
- The browser generator must be a pure function of the *filtered* deck. It must never see hidden rooms.
- Extend the leak tests to cover `current_deck`, `location_data` (the full location dict is also sent) and any new geometry payload. Remove the `_payload_text_without_current_deck` exemption.
- Add a scene-graph test: build the 3D scene for a player with a given visibility map and traverse it, asserting no hidden room id appears in `userData` or mesh names.
- Reveal should add geometry (payload grows then), not toggle `visible` on geometry that was already sent.

**Warning signs:**
- Any test helper that strips `current_deck` before a leak check.
- Generated meshes whose `visible` flag, not existence, depends on room visibility.
- Players' payload size growing with the number of hidden rooms.
- Devtools (or a `fetch` of the SSE payload) showing room ids the player has not seen.

**Phase to address:** [GATE] before [GEN]; enforced in [VIEW] and [MIGRATE].

---

### Pitfall 2: The public `model.glb` is a full-ship leak, and extras leak GM data

**What goes wrong:**
`.glb` files under `data/` are served to anyone who knows the URL. `core/views/campaign.py` `serve_data_file` allows `.glb` and `.png/.jpg/.svg` from `/data/<path>` without authentication. A Blender export of the whole ship includes every deck's interior, hidden or not, and `export_ship.py` calls the glTF exporter with `export_extras=True`, so every custom property on every exported object is written into the public file.

**Why it happens:**
The hologram prototype was a single-viewer GM feature. Serving the file was the simplest route. Nobody decided whether a glb is a player asset.

**Consequences:**
- A player can download `model.glb` and read all rooms of decks they have not reached, plus any `janus_*` or GM-note custom properties.
- Fixing it later means changing the URL scheme and every client.

**How to avoid:**
- **[GATE, before [BLEND]]** Decide whether a ship glb is GM-only or player-visible.
  - If player-visible: export only the decorative shell (hull, deck slabs, props visible on decks the players can reach). Keep interactive geometry (doors, POIs, room outlines) generated from YAML under the Pitfall 1 policy.
  - If GM-only: serve it through a path that the player routes never request, and state in the docs that the LAN trust model is not a secret.
- Use an extras allowlist in the exporter, e.g. only keys with a `janus_public_` prefix survive. Replace `export_extras=True` with explicit per-object selection.
- Add a test that opens the output glb JSON chunk and asserts every extras key is on the allowlist.

**Warning signs:**
- `model.glb` size in the repo growing with interior detail you would not show players.
- `grep` of the glb JSON chunk finding `slug`, `janus_type`, room ids of hidden rooms, or GM notes.

**Phase to address:** [GATE] before [BLEND]; verified in [BLEND] and [PROPS].

---

### Pitfall 3: Door ids are list positions; removing `along` silently re-targets door state

**What goes wrong:**
Door identity is derived from list order. In `src/components/domain/encounter/doors/doorNormalizer.ts`, `deriveId` returns `authored.id` if present, otherwise `${aId}__${bId ?? 'exterior'}__${index}`. Door status (`OPEN`, `LOCKED`, `BROKEN`, ...) is stored per active view in `encounter_door_status`, keyed by these ids (`core/encounter_state.py`). When [DOOR] converts doors, or the GM inserts, deletes or reorders a door, every later door silently takes the status of a different door.

**Scale:** Counting `along:` in the repo, relative doors number 12 (campaign ship), 14 (somnus), 6 (patrol_gunboat), 3 (base_alpha) and 82 of 92 doors (cronus). Roughly 117 conversions across five maps. Several doors have no `along:` at all because the default is 0.5 (`docs/schemas/schema-encounters.md` line 167). Those are easy to miss in a grep for `along`.

**Why it happens:**
Auto-derived ids look stable during authoring. They are not stable under edits, and the status map persists across sessions.

**Consequences:**
- A door the GM marked BROKEN is now a different door, possibly one that protects a hidden room.
- Bugs appear only after a reorder or after a conversion, and only in active sessions.

**How to avoid:**
- **[DOOR] step 1:** Write an explicit `id:` on every door in every deckplan, in its own commit, before any position change. Verify the `encounter_door_status` keys in current active state still match.
- **[DOOR] step 2:** Convert `along` to fixed `x`/`y` (plus width and orientation as the schema requires). Use the normalizer's own projection (centre projected onto shared edge, `t` = along) to compute the numbers, so behaviour matches before and after.
- **Golden test:** for each existing door, the normalized `{x, y, width, orientation, rooms}` before conversion equals the value after. Store the before-snapshot as a fixture.
- Make the validator *reject* an `along` key with a clear error rather than ignoring it. Stale YAML from janus-skills, the MCP `edit_map_element` tool or an AI-written file must fail loudly.
- Update `docs/schemas/schema-encounters.md` (CLAUDE.md schema-sync rule) and janus-skills resources in the same change. Check `core/` MCP tools for any code path that still emits `along`.

**Warning signs:**
- A door's status changes after a reorder in the deckplan editor.
- `doorNormalizer.test.ts` passing while a fixture with a `along` key still loads.
- AI-generated YAML (MCP tool output) containing `along` after the milestone.

**Phase to address:** [DOOR] (steps 1 and 2 as separate commits). Re-verified in [VIEW] when door status is rendered in 3D.

---

### Pitfall 4: Bulk YAML conversion destroys GM comments, key order and diff reviewability

**What goes wrong:**
Several write paths re-serialize whole YAML files with `yaml.dump`. Comments are dropped. Flow style is rewritten. Without `sort_keys=False`, keys are alphabetised. Examples:
- `core/views/gm_data_files.py` lines ~289 and ~430 call `yaml.dump(merged, default_flow_style=False, allow_unicode=True)` with no `sort_keys=False`. Keys come out alphabetised.
- `core/data_loader.py` `_save_ship_yaml` (line ~813) drops comments.
- `core/views/gm_data_mapedit.py` (line ~199) documents: "authored comments / flow style are not preserved."

The deckplan editor is the exception. v3.0 decided that map-driven writes are "surgical text patches, never a YAML reserialize" (PROJECT.md Key Decisions).

**Why it happens:**
`yaml.dump` is the path of least resistance. The deckplan files are heavily commented, since the GM reads and edits them by hand.

**Consequences:**
- A one-off conversion of 117 doors produces a 500-line git diff that cannot be reviewed.
- Comments the GM uses as authoring notes vanish from all five maps.
- A later reorder of keys can make a shaft or POI look different to a reader, and to any text-based tool.

**How to avoid:**
- Do the [DOOR] conversion with the surgical-patch machinery (`gm_data_mapedit.py` or an equivalent line-level rewriter). Each door's `along:` line is replaced with `x:`/`y:` lines in place; comments stay.
- If a script is used, make it a line-level rewrite and then check it with a semantic round-trip: `parse(before)` and `parse(after)` must differ only in the door keys the script was meant to touch.
- Commit the conversion on its own, with the before-file kept in git history, so the diff can be reviewed by running the semantic check.
- Never use `yaml.dump` in the [BLEND] write-back (see Pitfall 5).

**Warning signs:**
- A diff on a deckplan that touches lines unrelated to doors.
- Comments in `deckplan.yaml` missing after a save from any GM tool.
- Key order changing in `location.yaml` or `model.yaml`.

**Phase to address:** [DOOR] (conversion) and [BLEND] (write-back). Verification is the semantic round-trip test.

---

### Pitfall 5: Blender write-back loses or shifts authored geometry

**What goes wrong:**
Re-importing geometry from Blender into `deckplan.yaml` can overwrite authored rooms, doors and POIs, shift rooms by a grid cell, or mirror them. Several mechanisms:
- **Keying by object name.** Blender appends `.001` on duplicates and names change on rename. A rename or duplicate makes a room id point at the wrong object or at nothing.
- **Overwriting the hand-tuned hull.** `model.yaml` has hand-tuned `hull_profile`, `nacelles` and `accents`. A write-back that regenerates these from a re-traced side profile overwrites the GM's work.
- **Coordinate conventions.** Four spaces are in play: deckplan grid cells (`unit_size`, default 40), `model.yaml` metres (`deck_spacing: 3.5`), Blender Z-up, and glTF Y-up (`export_yup=True`). The deckplan grid also uses y-down (SVG heritage). A write-back that ignores one flips or scales a deck.
- **Float noise.** `0.30000000000000004` style values accumulate in YAML and create diff churn.
- **Unapplied transforms.** `export_apply=True` applies modifiers, not object transforms. Positions read from `obj.location` are local, not world, when objects are parented or scaled.

**Why it happens:**
Blender is a good editor, and it is tempting to treat its scene as the truth for everything. The YAML was the truth for rooms and doors until this milestone.

**Consequences:**
- A round trip (YAML -> Blender -> YAML) moves every room, and every door attached to a room moves with it.
- Authored POIs and their `shaft` links detach from rooms.

**How to avoid:**
- **[GATE, before [BLEND]]** Define ownership. Recommended: `deckplan.yaml` owns rooms, doors, POIs and shafts (what the game uses). Blender owns the decorative shell and props. Write-back touches only a dedicated generated block (e.g. `model:` metadata or geometry under a `generated:` key) and never `rooms`, `doors` or `poi`, unless a separate, explicit round-trip command runs.
- Stamp every authored Blender object with a stable `janus_id` custom property. Refuse to write back an object without one rather than guessing by name.
- Use world-space transforms (`matrix_world`) for all coordinates. Quantize to a fixed precision (e.g. 3 decimals) and sort output deterministically.
- Golden round-trip test: `export -> import -> export` yields byte-identical YAML. Add a second test with a renamed object and a duplicated object, asserting the id-based mapping.
- Keep hand-edited `hull_profile` out of the generated write path; regenerate only from the hull outline, and never over a key the GM has set (see the "hand-edited hull survives re-import" requirement).

**Warning signs:**
- `git diff` after a write-back touching coordinates of rooms the GM did not change.
- Door positions detached from their room after a re-import.
- An object named `Room.001` appearing in the output.

**Phase to address:** [BLEND] (write-back). Verified by the round-trip golden test.

---

### Pitfall 6: Write-back races the GM editor (lost updates)

**What goes wrong:**
The GM can edit `deckplan.yaml` in the Monaco editor (`GM Console file editor`), in the deckplan editor (POI drag), or through MCP tools, while a Blender export is being written back. The later write silently overwrites the earlier one.

**Why it happens:**
Write endpoints are file-level PUT/PATCH with no version check in the paths read (the surgical patch endpoint reads, patches and writes). Blender's export is a long operation, so the window is minutes, not milliseconds.

**Consequences:**
- A POI added in the editor disappears after a Blender re-import.
- No error is shown to anyone.

**How to avoid:**
- Record a content hash of `deckplan.yaml` (and `model.yaml`) in the exported glb extras and in the Blender scene. On write-back, compare the current file hash; if it changed, refuse and report a conflict with a diff.
- Use the same write path as the deckplan editor for the write-back (surgical patch), so only the generated block changes.
- Make the write atomic: write to a temp file in the same directory, validate it parses, then `os.replace`. `_save_ship_yaml` already does this; reuse the helper.

**Warning signs:**
- A write-back reports success but the YAML lacks an edit made minutes earlier.
- Two GM tabs or a skill and an editor open on the same location.

**Phase to address:** [BLEND] (write-back and conflict check).

---

### Pitfall 7: Stale-model detection is mtime-based and can pass a stale model

**What goes wrong:**
`core/data_loader.py` (around line 342) cache-busts model URLs with `?v=<mtime>`. mtime is not a content identity:
- A git checkout, a `docker cp`, or a copy without `-p` resets mtimes. Models look new when they are not, and old when they are.
- The build script can fail without failing the pipeline. `tools/blender/ship.sh` runs Blender with `--python` scripts and does not pass `--python-exit-code 1`. Blender exits 0 after an unhandled Python exception in a command-line script unless that flag is set (verify against the pinned Blender 5.3 `--help`). `ship.sh` then reports success, and the previous `model.glb` stays in place, looking fresh.

**Why it happens:**
mtime is the cheapest possible staleness check. Exit codes from wrappers are often assumed.

**Consequences:**
- A player sees a ship that does not match its YAML, with doors in the wrong places relative to the hull.
- The GM cannot tell from the UI whether the model is current.

**How to avoid:**
- Stamp each generated glb with `source_sha256` (hash of `deckplan.yaml` + `model.yaml` + build-script version) in its extras and in the YAML `model:` block. Compare hashes, not mtimes.
- Pass `--python-exit-code 1` to every Blender invocation, and check the glb's extras hash after export.
- Do not rely on `crypto.subtle` in the browser for this check. It is unavailable outside secure contexts, which includes plain-HTTP LAN addresses. Players at the table are likely on such an address. Compute the hash server-side and send it in the payload, or use a non-crypto hash in the browser (LOW confidence on the deployment URL; check how players reach the server).
- Show a visible "model stale" warning in the GM console when the hashes differ.

**Warning signs:**
- A glb whose geometry does not match a room that was moved in YAML.
- `ship.sh build` printing no `SHIP_RESULT` line and still exiting 0.
- Model URL `?v=` values unchanged after a rebuild.

**Phase to address:** [BLEND] (hash and exit code) and [GEN] (generated geometry uses the deckplan hash as its cache key).

---

### Pitfall 8: Blender headless pipeline is fragile across OS, Blender version and the WSL boundary

**What goes wrong:**
Concrete items already visible in the repo:
- `tools/blender/ship.sh` hard-codes `BLENDER="/mnt/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"` and uses `wslpath -w` for every script path. This works only inside WSL with that install.
- `holo_lib.py` documents that the glTF exporter and `render.render` act on the *window* scene, and that overriding `view_layer` on another scene crashes the exporter in Blender 5.3. The prototype learned this the hard way.
- `--factory-startup` ignores user preferences and add-ons. A GM's customised Blender behaves differently from the factory one, and the script must not depend on either.
- Blender's Python API changes between minor versions. glTF exporter parameter names have shifted across releases, and `export_extras` / `use_mesh_edges` are not guaranteed everywhere.

**Why it happens:**
Development happened on one machine (WSL + Windows Blender 5.3). The skill is meant to run on the GM's own machine, which may be macOS, Linux or Windows with another Blender build.

**Consequences:**
- The skill works for the author and fails with an opaque traceback for the first GM who installs a different Blender.
- A Blender 4.x install errors on a missing argument, and the failure is reported as "build failed".

**How to avoid:**
- **[SKILL]** Detect Blender by OS: a `BLENDER` env var override, then PATH, then per-OS standard install locations (macOS `Blender.app/Contents/MacOS/Blender`, Windows `Program Files\Blender Foundation\Blender X.Y\blender.exe`, Linux `blender` on PATH or a snap path). Report the version found.
- Gate on `bpy.app.version` inside the script. Refuse versions the pipeline has not been tested with, with a message that names the supported range.
- Pass `--python-exit-code 1`. Capture full stdout/stderr to a log file in the build directory; do not `grep` it into silence. Show the log path in the error.
- Ship a tiny self-test fixture (one room, one door, one export) that runs in the skill's `check` mode before a real build.
- Quote every path, handle spaces, and convert paths with `wslpath` only when running under WSL (detect via `/proc/version` or `uname -r` containing `microsoft`).

**Warning signs:**
- A build that succeeds on the author's machine and fails on any other.
- Errors that only mention `BKE_base_eval_flags` or a null base.
- Logs that show the Python traceback but a success exit code.

**Phase to address:** [SKILL] (cross-platform detection and version gate), [BLEND] (exit code and log capture).

---

### Pitfall 9: The upload endpoints are unauthenticated, CSRF-exempt and unbounded; `.glb`/`.blend` inherit that

**What goes wrong:**
The existing `/api/gm/upload-svg-map/` and `/api/gm/upload-image/` endpoints are `@csrf_exempt` and, by their own docstring, "intentionally unauthenticated (trust-network model, D-09)" (`core/views/gm_data_uploads.py`). Players share the same LAN, so any player device can write to the data directory. No upload size limit was found in `config/settings.py` (no `DATA_UPLOAD_MAX*` or `FILE_UPLOAD_MAX*` settings; Django's `DATA_UPLOAD_MAX_MEMORY_SIZE` applies to non-file form fields only). A new `.glb`/`.blend` endpoint copied from this pattern inherits all of it.

**Threats specific to these formats:**
- **Overwrite a ship master.** Any device can replace `ship.blend` or `deckplan.yaml`.
- **Disk exhaustion.** A `.blend` can be hundreds of MB; nothing caps it.
- **Embedded Python.** A `.blend` can carry scripts. Blender's Auto Run Python Scripts setting controls whether they run on open. The Blender manual documents `-Y` / `--disable-autoexec` for headless sessions (web source, Sources section). Any build step that opens a `.blend` received from elsewhere must pass it.
- **External URIs in glTF.** A glb's JSON chunk can reference external `buffers`/`images` URIs. A player's browser then fetches arbitrary URLs when the model loads (tracking, SSRF-like behaviour against the LAN).
- **Active content in SVG.** `serve_data_file` allows `.svg` to be served from the same origin. An uploaded SVG containing script runs in the app's origin. This is existing behaviour, but the new upload path should not extend it.

**How to avoid:**
- **[GATE, before [SKILL]]** Decide authentication. Recommended: a per-campaign upload token stored in the skill config (not in the repo), checked by the upload view. Read-only player routes stay unauthenticated, as now.
- Stream the body with an explicit byte cap (e.g. checked during read) and return 413 above it. Configure the reverse proxy or gunicorn body limit to match.
- Validate magic bytes before writing: glb starts with `glTF` and version 2; `.blend` starts with `BLENDER` or is zstd-compressed (different magic). Reject anything else.
- Validate the glb with the Khronos glTF Validator, or at minimum parse the JSON chunk and reject any `uri` that is not a `data:` URI or an in-glb buffer reference.
- Derive destination filenames from the slug allowlist, not from client input. Check containment with `Path.is_relative_to` on resolved paths (the existing check rejects `/`, `\` and `..` in filenames, which is good, but containment should be explicit).
- Never serve `.blend` through `serve_data_file` (currently not in `_ALLOWED_*`). Add a test that asserts 404 for `.blend` and for a path escaping the data directory.
- Set `X-Content-Type-Options: nosniff` on served data files.

**Warning signs:**
- An upload view with `csrf_exempt` and no token check.
- A `.blend` appearing in any URL the browser can reach.
- Upload requests with no `Content-Length` limit in the proxy config.

**Phase to address:** [GATE] before [SKILL]; implemented in [SKILL] and [BLEND].

---

### Pitfall 10: `serve_data_file` path check is a string prefix check (inherited, touches the new glb path)

**What goes wrong:**
`core/views/campaign.py` `serve_data_file` checks containment with `str(full_path).startswith(str(loader.data_dir.resolve()))`. A sibling directory whose name starts with the data directory's name (e.g. `data-backup` next to `data`) passes the check. Combined with a crafted `..` path (curl `--path-as-is`), an allowlisted extension in the sibling directory can be served.

**Why it happens:**
String prefix is a common shortcut. It was not a concern when only images lived in the data directory.

**Consequences:**
- Low-to-medium severity. Exposure is limited to allowlisted extensions outside the data directory, but it is a real containment bug on the endpoint that now serves ship models.

**How to avoid:**
- Replace with `full_path.is_relative_to(data_dir.resolve())` (Python 3.9+). Add a test with a sibling directory.
- Fix in [SKILL] or earlier, since [BLEND] starts serving glb through this view.

**Warning signs:**
- Tests that only cover `../` against the data directory name, not a sibling sharing its prefix.

**Phase to address:** [SKILL] (fix with the upload work), before the glb is served from this view in [BLEND].

---

### Pitfall 11: Multiple WebGL contexts exhaust mobile browsers; "all surfaces on 3D" multiplies them

**What goes wrong:**
Every R3F `<Canvas>` owns a WebGL context. Browsers cap how many can be live per page. When the cap is exceeded, the oldest is dropped, and the panel goes blank or logs "WebGL: context lost". Current `<Canvas>` users (from a grep of `src/`): `GalaxyMap`, `SystemMap`, `OrbitMap`, `ShipHologramView` (used by `EncounterView` and the GM encounter view). Moving every map surface to 3D adds BRIDGE MAP, ship STATUS, GM map preview, deckplan editor preview, and the encounter view itself. The GM console can hold several at once.

**Web evidence (MEDIUM, see Sources):**
- WebKit: when a page exceeds the limit, the oldest context is lost. Other browsers allow about 16 concurrent contexts. The iOS limit is lower, and no published number was found; verify on device.
- R3F apps that re-render can create new contexts without releasing old ones, which pushed Safari past its limit in a reported case.
- Removing a canvas from the DOM does not necessarily destroy its context. `WEBGL_lose_context.loseContext()` releases it explicitly.

**Why it happens:**
Each surface is built as a self-contained Canvas (the codebase pattern: `ShipHologramView` is "self-contained full-bleed Canvas"). That is convenient for one surface and dangerous for many.

**Consequences:**
- Blank BRIDGE map after visiting STATUS on an iPad.
- Intermittent "context lost" that only reproduces after several tab switches, so it escapes desktop testing.

**How to avoid:**
- **[GATE, before [MIGRATE]]** Choose the architecture. Options:
  - (a) One app-level `<Canvas>` with drei `View` (scissored regions) for each visible surface. One context total. Recommended for the GM console, which shows at most two or three surfaces at once.
  - (b) One Canvas per screen, mounted only while that surface is visible, with explicit `loseContext()` and `dispose()` on unmount. Acceptable for player screens that show a single map.
- Hidden tabs unmount their Canvas. Do not hide with CSS (`display:none` keeps the context alive).
- Count contexts in dev: log `renderer.getContext()` creation and disposal, and assert the live count in a test that cycles through every surface 50 times.
- Test on a real iPad Safari and an Android mid-range device, not only desktop Chrome.

**Warning signs:**
- A new surface that adds a `<Canvas>` without removing one.
- Console warnings: "Too many active WebGL contexts" or "context lost".
- Memory growth across tab switches in the Safari Web Inspector timeline.

**Phase to address:** [GATE] before [MIGRATE]; enforced in [VIEW] (encounter view is the largest single surface) and [MIGRATE].

---

### Pitfall 12: Transparency sorting, additive ghosts and reveal fades produce popping and occlusion errors

**What goes wrong:**
three.js sorts transparent objects per object, by distance from the camera to the object's centre, not per triangle. With the encounter view's requirements, this breaks in predictable ways:
- Stacked-deck ghosts (`±2` decks, semi-transparent, sometimes additive) sort against the active deck's transparent floors and shafts. Ghost rooms pop in front of or behind floors as the camera orbits.
- Shafts are translucent prisms. Two intersecting translucent prisms flicker.
- Per-room reveal fades (the 2D renderer's reveal-cascade) fade individual meshes. Each fade changes sort order mid-animation.
- Additive materials with `depthWrite: true` occlude geometry drawn after them, so a ghost can hide the active deck.

**Evidence:** The shaft work in v3.0 already hit an analogous problem. `ShaftLayer` was split below/above the active deck "because opaque floors hide columns underneath" (PROJECT.md, 2026-11-29 UAT). The 3D version reproduces this at every layer boundary.

**How to avoid:**
- Set explicit `renderOrder` per layer: opaque floors and walls, then ghost decks, then shafts, then tokens and labels. Do not rely on distance sorting across layers.
- Use `depthWrite={false}` for additive and ghost materials; keep `depthTest` on.
- Fade by group, not by mesh: one shared material uniform (or group opacity) per deck layer, so a reveal cascade changes one value per layer rather than re-sorting every room.
- Ghosts and shaft prisms set `raycast` to a no-op (see Pitfall 17).

**Warning signs:**
- Ghost decks that appear to flicker only when the camera is at a specific angle.
- Reveal animations that look fine on one room and stutter when two rooms reveal together.
- Shaft columns partly hidden by ghost decks.

**Phase to address:** [VIEW] (layer ordering and fade model, designed before the first ghost deck is ported).

---

### Pitfall 13: Draw calls, geometry count and per-deck rebuilds on mid-range phones

**What goes wrong:**
One room, one door, one outline, one token and one prop each become a draw call in a naive port. A deck with ~100 rooms, ~90 doors, outlines and props can reach several hundred draw calls per frame. Mid-range phones are CPU-bound on draw submission long before they are GPU-bound. Separately, rebuilding a deck's geometry on every SSE payload (the server re-broadcasts the full payload on every token move) churns GC on the phone.

**Calibration (LOW; set these from a prototype on a real device):** Treat ~150 draw calls and a few hundred thousand triangles per frame as an initial budget for a phone. These are rules of thumb from the three.js community, not a measured benchmark for this app.

**Evidence on instancing (MEDIUM):** One WebKit bug (218949, 2020) reports very slow WebGL instanced draw calls on iPhone 12 Pro. Its current status is unknown. Community reports show InstancedMesh and merging help when the app is CPU-bound and do little otherwise, so profile first.

**Merging trade-off:** Merging all of a deck into one mesh kills per-room picking, per-room reveal and frustum culling (community reports make this the main cost on mobile).

**How to avoid:**
- Measure first: `renderer.info.render.calls` and `triangles` on a real phone, in the prototype, before the architecture is fixed.
- Per deck, merge the static walls and floors by material into a few meshes. Keep rooms that animate (reveal) as separate groups. Keep doors, which change state, as individual or instanced meshes.
- Use `InstancedMesh` for props and repeated elements (chairs, consoles, tokens) per prop kind, not per instance.
- Memoise geometry on a content hash of the *filtered* deck (Pitfall 1), not on the payload object identity. Polling and token moves must not rebuild geometry.
- Dispose geometries and materials (`geometry.dispose()`, `material.dispose()`) when a deck is left or hidden.

**Warning signs:**
- `renderer.info.render.calls` above ~150 on a phone build.
- Frame time spikes on every token move or poll.
- Memory rising across deck switches.

**Phase to address:** [GEN] (mesh strategy, merge by material) and [PROPS] (instancing). Verified in [VIEW] on device.

---

### Pitfall 14: Post-processing and high DPR burn the phone's fill rate

**What goes wrong:**
`ShipHologramView` uses `dpr={[1, 2]}`, `antialias: true`, and an `EffectComposer` with bloom (`src/components/domain/hologram/ShipHologramView.tsx`, `src/components/domain/maps/r3f/shared/PostProcessing.tsx`). On a phone with a 3x pixel ratio, DPR 2 is still 4x the pixels of a 1x render, and bloom adds full-screen passes on top. Those costs apply to every player screen that uses the same component. The code already notes that re-rendering the Canvas children rebuilds the EffectComposer (a known hitch, memoised).

**How to avoid:**
- Cap DPR at 1.5 on coarse pointers (`matchMedia('(pointer: coarse)')`). Let desktop use 2.
- No bloom on player encounter views. If bloom is kept for the GM, run it at half resolution.
- Disable MSAA (`antialias: false`) on coarse pointers; use FXAA or nothing.
- Use `frameloop="demand"` and `invalidate()` on state change. The concerns audit already notes that some `useFrame` components ignore the pause state; check every new component.
- Keep the memoised `BLOOM` config object and the `memo()` wrapper pattern from `ShipHologramView` for any new composer.

**Warning signs:**
- Phone battery drain or device heat during a session.
- Frame rate dropping only on the player device, not the GM laptop.
- Bloom re-initialising when a poll arrives.

**Phase to address:** [VIEW] (defaults for player screens), [MIGRATE] (preview surfaces in the editor).

---

### Pitfall 15: Payload churn and re-fits reset the camera and rebuild the scene

**What goes wrong:**
The SSE broadcaster re-sends the whole payload (current deck, adjacent decks, hulls, tokens, visibility) on every state change. If the 3D view derives its camera, its geometry or its deck selection from the payload object, every token move resets the camera to the default fit, and every poll rebuilds the scene.

**Evidence:** The existing 2D renderer has a "GM map binds to its location (slug-bound bundle, frozen during load)" decision (PROJECT.md) and a "top-down flash / mixed-frame flicker" history. The same class of bug reappears easily with a camera.

**How to avoid:**
- The camera is local UI state. It is set by fit-to-deck on load and on deck change only, never on payload identity change.
- Token, door and fog updates change materials or small overlay positions, not the deck geometry.
- Freeze a view bundle while a deck transition is in progress (as the GM map does now) and test it.

**Warning signs:**
- A GM panning the top-down view and having it snap back when a player's token moves.
- Geometry rebuild logs on every payload.

**Phase to address:** [VIEW].

---

### Pitfall 16: Orbit and top-down camera are unusable on a phone without deliberate gesture design

**What goes wrong:**
- Single-finger drag rotates in OrbitControls but scrolls the page in the console and in the player views, which are scrollable panels in practice.
- Pinch-zoom conflicts with the browser's own page zoom unless `touch-action` is set correctly. The 2D renderer sets `touch-action: none` on its container (`EncounterMapRenderer.css`) and on Token (`Token.tsx`). A 3D canvas needs the same, scoped to the canvas, not the page.
- Orbit around stacked decks: upper decks occlude lower ones unless cutaway or top-down logic is applied.
- Reset-on-broadcast (Pitfall 15).
- Players orbiting locally while the GM's broadcast projection (top-down / iso, 90° rotation) is shared: the two states can disagree. The v3.0 decision is that projection is GM-broadcast and players are read-only; orbit must not silently break it.

**How to avoid:**
- Top-down is the default on phones; orbit is opt-in.
- `touch-action: none` on the canvas element only. Test the two-finger case with the page scroll.
- Orbit is local to the device and never broadcast, or explicitly broadcast; decide before [VIEW] and document it.
- Clamp ortho zoom to sensible bounds and provide a "fit deck" control.
- Respect `prefers-reduced-motion` for camera tweens, consistent with the existing `useOrientationTransition` guard.

**Warning signs:**
- Players scrolling the page accidentally rotate the map.
- A player's view showing a different rotation from the GM's after a broadcast.

**Phase to address:** [VIEW].

---

### Pitfall 17: Picking precision on touch screens and thin geometry

**What goes wrong:**
- **Doors** are thin: a door is a segment (width 1 cell) on a wall. A raycast against a thin plane or a line has near-zero hit area, and `Line` hit tests use a fixed world-space threshold (`raycaster.params.Line.threshold`), which is wrong at most zoom levels.
- **POIs and tokens** shrink on screen as the ortho camera zooms out. A 44 px touch target at fit-to-deck is 4 px when zoomed out.
- **Finger occlusion** hides the target on phones. Apple's guidance is 44 pt; Material's is 48 dp.
- **Ghost decks** intercept clicks meant for the active deck unless their raycast is disabled.
- **Projection inverse.** Pointer-to-cell mapping must invert top-down, iso, 90° rotation and `rotation_offset`. An error in any one shows up as a mis-click on one rotation only.
- **Raycast cost.** Raycasting every `pointermove` against every triangle of a merged deck is expensive on a phone.

**How to avoid:**
- Hit-test in screen space for doors, POIs and tokens: project each pickable's anchor to screen, check a minimum 44 px radius. Raycast only against invisible pick proxies.
- Pick proxies (invisible meshes or flat `Points`/`Line` with explicit per-zoom thresholds) for doors; `raycast` overridden to no-op on ghosts and shafts' decorative parts.
- Unit-test the pointer-to-cell inverse for rotations 0/90/180/270 and for iso and top-down.
- The deckplan editor's POI drag snaps to the grid cell at drop time. Write the integer cell, never the floating point, through the surgical patch (Pitfall 4).
- Reuse the existing cell-to-world functions (`gridProjection.ts`) rather than new math in the 3D view.

**Warning signs:**
- Doors that only select when the mouse is on one exact pixel.
- Taps on a visible POI that do nothing, or select a ghost deck's item.
- Drag on the editor preview producing coordinates like `12.000000001`.

**Phase to address:** [VIEW] (interaction), [MIGRATE] (editor POI drag in top-down).

---

### Pitfall 18: Retiring the 2D/iso renderer before parity is proven

**What goes wrong:**
The 2D renderer carries behaviour that is not written down anywhere except in tests: reveal scheduling (`animation/scheduleReveal.ts`), door visibility rules (`doors/doorVisibility.ts`), shaft rules (`geometry/shaftRules.ts`), the stack motion and ghost behaviour, and a large `__tests__` suite (`EncounterMapRenderer.shafts*`, `.ghostDecks`, `.stackMotion`, `.stackSpacing`). The concerns audit already flags `EncounterMapRenderer` as a 1,031-line component with touch gesture and visibility logic mixed together.

**How to avoid:**
- **[MIGRATE]** Before deleting the 2D/iso renderer, make a parity checklist from the existing tests and from UAT notes, and port each behaviour to a test that runs against the 3D view.
- Keep the 2D renderer behind a flag until parity passes on device, not just in Vitest.
- Keep the pure geometry modules (`geometry/*.ts`, `doors/*.ts`, `animation/scheduleReveal.ts`) and reuse them in 3D. They are the most portable part of the code; the SVG rendering is the least.

**Warning signs:**
- Tests that were deleted with the renderer rather than ported.
- A behaviour that works in 2D (shaft warnings, hidden stops dimmed for the GM) with no 3D test.

**Phase to address:** [MIGRATE] (parity gate before deletion).

---

### Pitfall 19: Generating geometry from 2D polygons with holes, circles and chamfers

**What goes wrong:**
- **Holes and winding.** The 2D renderer fills with `evenodd`. three.js `ShapeGeometry` / `ShapeUtils` (earcut) expects holes with opposite winding to the outer contour. Hand-drawn or Inkscape-converted polygons have arbitrary winding and sometimes self-intersections. The result is missing faces, or faces filled where holes should be.
- **Self-intersection.** Inkscape paths with overlapping segments produce triangles that cross, which shows as inverted faces.
- **Circles.** A fixed segment count must be used on every client, or two clients disagree about a circle's edge.
- **Y-axis.** SVG/grid coordinates are y-down. Mapping to three.js y-up without flipping the winding turns every face inside out. Back-face culling then hides the floor from above.
- **Outlines.** `EdgesGeometry` draws triangulation diagonals on flat panels. The prototype solved this with explicit `LINES` outlines. Outline extraction breaks on T-junctions after dissolve (known, from the prototype notes).
- **Chamfered rects.** A chamfer changes the vertex count and the normal direction at each corner. Chamfer on a shared edge with a neighbour must match exactly or leave cracks.

**How to avoid:**
- Normalize winding once, in one function (outer counter-clockwise, holes clockwise), and test it.
- Golden tests: for each room shape type (rect, polygon, polygon with hole, circle, chamfered rect), generated triangle area equals polygon area minus hole area, within epsilon, and matches the 2D `evenodd` fill area.
- Validate polygons at load: flag self-intersection with an error in the editor, not a silent broken floor.
- Fixed circle tessellation constant, shared by client and tests.
- Outlines are explicit line loops from the polygon edges, not `EdgesGeometry`.

**Warning signs:**
- A room that renders as a solid floor with a missing hole.
- A deck seen from above that is invisible from one side.
- Hairline cracks between adjacent rooms or a visible seam at a chamfer.

**Phase to address:** [GEN].

---

### Pitfall 20: Procedural lofted hull from a side profile

**What goes wrong:**
- Station data with `y` values that go non-monotonic near bow and stern produces self-intersecting loft rings. The result looks fine from one side and wrong from another.
- Smooth-shaded hulls show crease outlines (prototype fix: "no crease outlines on smooth hulls and pods").
- `ignore_rooms: [engine_pod_*]` relies on glob semantics that must match in JS and Python (`hull_profile` is read in Blender too). Mismatched glob rules include or exclude different rooms between the two.
- Hull volume can go to zero or negative if stations are reversed, producing an invisible shell.

**How to avoid:**
- Validate the profile: stations monotonic in the loft direction, volume positive, at least three stations. Fail with a message naming the model.
- Choose flat or smooth shading per part; test outline generation for both.
- Share one glob implementation or fixture set between the JS generator and the Blender script; test both on the same fixtures.

**Warning signs:**
- The hull looks correct from the default camera and wrong from the bow.
- Changing `margin` or `chamfer` by a small amount flips the surface inside out.

**Phase to address:** [GEN] (procedural hull) and [BLEND] (the same profile feeds Blender's `hull_from_profile.py`).

---

### Pitfall 21: Four coordinate spaces, one conversion module

**What goes wrong:**
Grid cells (`unit_size`, default 40), model metres (`deck_spacing: 3.5`), Blender Z-up, glTF Y-up (`export_yup=True`), and y-down grids all meet at the 3D view. Each conversion done locally produces a hull that is mirrored, scaled or offset on one map. Deck rotation (0 or 90) and iso projection add two more.

**How to avoid:**
- One module (TS) and one script (Python, for Blender) with documented axes. Golden fixtures per rotation.
- At load, compare the generated deck bounding box with the glb's bounding box (where a glb exists). Show a "model mismatch" warning when they differ beyond tolerance. This also catches stale models (Pitfall 7).

**Warning signs:**
- A hull whose bow is on the wrong side only for a deck rotated 90°.
- A deck and its hull offset by a fixed amount that equals half a cell.

**Phase to address:** [GEN] (first), [BLEND] (the same convention in the write-back).

---

### Pitfall 22: Two sources of geometry for one map ("generated" and "glb") drift apart

**What goes wrong:**
The milestone has two tiers. A ship with `model.glb` uses the glb; one without uses the generator. When a ship has a glb and its YAML changes (a room moved, a door added), the glb still has the old room. Doors, POIs, tokens and room outlines now sit on the wrong geometry. This is the stale-model case (Pitfall 7), but it also has a structural form: the interactive layer and the visual layer come from different sources.

**How to avoid:**
- Rule: anything interactive or state-bearing (rooms for fog, doors and their status, POIs, shafts, tokens) is always generated from `deckplan.yaml`. The glb supplies decorative shell and props only.
- Test: move a door in YAML with a glb present; its hit target and status indicator must move even though the shell does not.

**Warning signs:**
- A door's hit area not matching its drawn frame.
- Fog revealing a room whose floor is not where the room's outline is.

**Phase to address:** [BLEND] and [VIEW] (both must agree on the rule).

---

### Pitfall 23: Scatter props multiply everything else

**What goes wrong:**
- **Non-reproducible placement.** A seeded random scatter in Blender changes its output across Blender versions and across changes to the scatter algorithm. Positions churn in the YAML and in git on every rebuild.
- **Props in hidden rooms.** A prop in a hidden room leaks its room exactly as Pitfall 1 describes, and is also a spoiler by its existence.
- **Per-prop materials and textures.** A 2K texture per prop produces a multi-hundred-MB glb and high GPU memory on phones.
- **Compression.** Draco decode cost on the phone is real; choose one compression scheme deliberately.

**How to avoid:**
- Store explicit transforms for every prop in YAML (or the glb extras under a public allowlist). No seeded scatter at render time.
- Bind each prop to a room id; filter props with the same policy as geometry.
- `InstancedMesh` per prop kind; one shared material per kind; textures at most 512 px on phones or texture atlases.
- Use one compression scheme and measure decode time on device.

**Warning signs:**
- YAML diffs in prop positions after a rebuild with no source change.
- Glb size growing with each new prop kind.

**Phase to address:** [PROPS].

---

### Pitfall 23a: Blender's exporter writes everything you tag into the public file

Covered in Pitfall 2 (extras leakage). Listed separately because it is the most likely single leak in [BLEND]: `export_extras=True` plus any custom property someone adds for their own bookkeeping.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Keep `current_deck` unfiltered and rely on client-side fog | No server work; 2D already works this way | Every player can read hidden rooms; 3D makes it worse | Never for the 3D milestone. Acceptable only as a short-lived GM-only build |
| Auto-derived door ids (`a__b__index`) | No ids to author | Status keyed by list position; reorders retarget state | Never once status is persisted |
| Serve `model.glb` from `/data/` with no policy | One line of config | Whole-ship geometry public | Acceptable only if the glb is decorative-only by design |
| `yaml.dump` for any write-back | Simple | Drops comments and reorders keys; unreviewable diffs | Never for user-authored files |
| mtime for staleness | Zero code | False stale and missed stale | Never once glb is a build product |
| One `<Canvas>` per surface | Self-contained components | Context exhaustion on mobile | Acceptable for one surface per page only |
| `export_extras=True` with no allowlist | Easy debugging | Leaks custom properties | Only in the prototype branch, never in a shipped export |
| Unauthenticated upload with `csrf_exempt` | Matches existing endpoints | Anyone on LAN can overwrite masters | Trust-network model only if documented as an accepted risk in the milestone audit |
| Delete 2D renderer in the same phase as 3D lands | Less code to maintain | Lost behaviours no test covers | Never; keep it behind a flag until parity |
| Leave `sort_keys` default in new dumps | Fewer args | Alphabetised, churning YAML | Never |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| SSE payload (`payload_builder.py`) | Adding geometry to `current_deck` and trusting client fog | Filter server-side per viewer; allowlist keys |
| Active view store (`encounter_door_status`) | Keying door state by derived index | Explicit `id:` on every door; migrate before conversion |
| Location loader (`data_loader.py` `model_url`) | Cache-busting by mtime | Content hash of inputs in the glb extras and the YAML `model:` block |
| Deckplan editor surgical patch | Writing floats from a 3D drag | Snap to integer cells; patch only the changed key |
| Blender glTF exporter | `export_extras=True` with arbitrary custom props | Explicit allowlist of public keys |
| Blender Python (`bpy`) | Assuming PyYAML is available | Blender bundles its own Python; do YAML I/O outside Blender or with a minimal parser; never `import yaml` in the Blender script |
| Blender CLI | No `--python-exit-code`; `grep` on stdout | Exit-code flag, full log file, check `SHIP_RESULT` and the glb extras hash |
| glTF loader (three.js `useGLTF`) | Loading external URIs from a user upload | Reject non-embedded URIs at upload |
| janus-skills and MCP tools | Emitting `along` doors after conversion | Validator rejects `along`; schema doc and skill resources updated in the same change (CLAUDE.md schema sync) |
| Browser `crypto.subtle` | Using it for content hashing on HTTP LAN addresses | Hash server-side or use a non-crypto hash in the browser |
| Nginx / gunicorn (deployment) | Default body size, no upload timeout | Explicit body limit matching the endpoint's cap |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| One mesh per room, door, outline, token | High `renderer.info.render.calls`; CPU-bound frame time | Merge static geometry by material per deck; instance props | Roughly a deck of 100+ rooms on a mid-range phone (LOW; measure) |
| Geometry rebuilt on every payload | GC spikes on every token move or poll | Memoise on a content hash of the filtered deck | As soon as polling runs during play |
| DPR 2 plus bloom on phones | Battery drain, heat, dropped frames | Cap DPR at 1.5 on coarse pointers; no bloom on players | Immediately on 3x phones |
| Several `<Canvas>` on one page | Blank panels; "context lost" after tab switches | One context with `View`, or unmount hidden surfaces | Around the browser's context cap; lower on iOS (verify on device) |
| Distance-sorted transparent ghosts | Popping and flicker when orbiting | Explicit `renderOrder`; `depthWrite=false` on additive | Immediately with ghost decks visible |
| Raycasting all triangles on pointer move | Input lag on touch | Pick proxies; screen-space hit tests; BVH if needed | Large merged decks |
| Always-on RAF (`frameloop="always"`) on player screens | Battery drain while idle | `frameloop="demand"` plus `invalidate()`; check every `useFrame` for pause handling | Every idle session |
| Full-resolution textures per prop | Large glb; GPU memory pressure | 512 px cap or atlases | Once props ship |

## Security Mistakes

| Mistake | Risk | Prevention | Severity |
|---------|------|------------|----------|
| Hidden-room geometry in player payloads | Players read the spoilers in devtools | Per-viewer server filter; leak tests cover `current_deck` | HIGH |
| Public `model.glb` containing all decks and extras | Full-ship spoilers and GM metadata downloadable | Decorative-only glb or GM-only route; extras allowlist | HIGH |
| Unauthenticated, CSRF-exempt upload for `.blend`/`.glb` | Any LAN device overwrites a ship master or deckplan | Per-campaign upload token; enforce in the view | HIGH |
| No upload size cap | Disk exhaustion | Byte cap while streaming; proxy body limit | MEDIUM |
| Accepting glTF with external URIs | Player devices fetch arbitrary URLs; tracking or LAN probing | Reject non-embedded URIs; glTF Validator | MEDIUM |
| `.blend` with embedded Python opened on the build machine | Code runs on the GM's machine | Pass `-Y` / `--disable-autoexec` for any `.blend` not authored locally; document it in the skill | HIGH if the skill opens received files, LOW otherwise |
| `startswith` containment check in `serve_data_file` | Sibling-directory path escape for allowlisted extensions | `Path.is_relative_to`; sibling test | LOW-MEDIUM (existing; fix with [SKILL]) |
| `.svg` served same-origin from `/data/` | Script in an uploaded SVG runs in the app origin | Stop serving SVG inline, or serve with `Content-Security-Policy: sandbox` and `nosniff` | MEDIUM (existing) |
| Trusting client-supplied "validated" flags | A tampered client skips checks | Validate on the server, always | MEDIUM |
| Hash of inputs computed by the client as a trust signal | Stale or tampered model shown as current | Hash computed by the build step; server verifies on upload | LOW |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Page scroll and map rotation fight on phones | Players accidentally rotate the map while scrolling | `touch-action: none` on the canvas only; top-down default on phones |
| Camera snaps back on every broadcast | GM cannot pan while a player moves a token | Camera is local state; fit only on deck change |
| Doors not tappable at fit-to-deck zoom | Players cannot open the door they are looking at | Screen-space hit targets of at least 44 px |
| Labels as WebGL text | Blurry or missing Cascadia Code in the CRT style | Use HTML overlays (`Html` from drei) for labels; keep text out of the GL context |
| Reveal shows a room with no outline first | Looks broken; players lose the atmospheric reveal | Reveal outline and fill together; animate by group opacity |
| Model loading spinner per surface | Visually inconsistent with CRT transitions | Reuse the existing `RECONSTRUCTING SCHEMATIC` loading line pattern |
| Orbit mode without a "back to top-down" control on a phone | Players lose orientation | Always show a one-tap top-down reset |
| "Model stale" warning only in the terminal | GM does not see it at the table | Show a compact status in the GM console near the map controls |
| Rotation changes that the player does not notice | Players report that doors and rooms moved | Animate rotation changes as a cut (existing CRT rule) and show the deck name |

## "Looks Done But Isn't" Checklist

- [ ] **Fog of war:** Often missing server-side filtering of geometry — verify a player payload and the built scene graph contain no hidden room id (Pitfall 1).
- [ ] **Public models:** Often missing an extras allowlist and a decision on glb visibility — verify the glb JSON chunk contains only allowlisted extras (Pitfall 2).
- [ ] **Door conversion:** Often missing explicit ids before conversion — verify every door's `encounter_door_status` entry still applies to the same door after conversion (Pitfall 3).
- [ ] **Door conversion:** Often missing the implicit `along` = 0.5 doors — verify the count of converted doors equals the count of doors with and without `along` (Pitfall 3).
- [ ] **YAML rewrite:** Often missing comment preservation — verify the semantic round-trip differs only in door keys and the diff contains no key reordering (Pitfall 4).
- [ ] **Blender write-back:** Often missing `janus_id` keys — verify an object rename and a duplicate do not move any room (Pitfall 5).
- [ ] **Blender write-back:** Often missing a conflict check — verify a write-back refuses when `deckplan.yaml` changed since export (Pitfall 6).
- [ ] **Build step:** Often missing `--python-exit-code 1` — verify a deliberately broken script makes `ship.sh build` exit non-zero (Pitfall 7).
- [ ] **Stale model:** Often missing a content hash — verify a rebuild after a `git checkout` does not show stale, and a YAML edit does (Pitfall 7).
- [ ] **Skill:** Often missing a non-WSL path — verify detection on macOS and Linux paths, not only WSL (Pitfall 8).
- [ ] **Upload:** Often missing a token and size cap — verify an unauthenticated POST gets 401/403 and an oversized body gets 413 (Pitfall 9).
- [ ] **Upload:** Often missing magic-byte checks — verify a renamed text file with `.glb` is rejected (Pitfall 9).
- [ ] **Serving:** Often missing sibling-directory test — verify a path escaping to `data-backup/` returns 404 (Pitfall 10).
- [ ] **Contexts:** Often missing a live-context count — verify cycling every surface 50 times keeps the count at or below the agreed limit on iPad Safari (Pitfall 11).
- [ ] **Ghosts:** Often missing `renderOrder` — verify ghosts never occlude the active deck at any orbit angle (Pitfall 12).
- [ ] **Phones:** Often missing a DPR cap — verify battery and frame time on a real mid-range Android and an iPhone (Pitfalls 13-14).
- [ ] **Camera:** Often missing a broadcast-reset test — verify panning survives a token move (Pitfall 15).
- [ ] **Picking:** Often missing rotation coverage — verify the pointer inverse at 0/90/180/270 and in iso (Pitfall 17).
- [ ] **2D removal:** Often missing parity — verify each ported shaft, ghost, reveal and door-visibility test has a 3D counterpart before deletion (Pitfall 18).
- [ ] **Hull:** Often missing a volume check — verify a reversed station list fails loudly (Pitfall 20).
- [ ] **Props:** Often missing room binding — verify a prop in a hidden room is absent from the player's scene (Pitfall 23).

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Hidden geometry shipped to players | HIGH | Rotate any spoiler content (rename rooms, revise POIs); add server-side filter; invalidate cached glb and generated payloads; announce to the GM |
| Public glb contains spoilers | HIGH | Remove from `data/` and from any CDN or proxy cache; rebuild decorative-only glb; change the URL with a new hash |
| Door status retargeted after a reorder | LOW-MEDIUM | Re-apply statuses from the GM's last known state; add explicit ids; add the reorder test |
| Comments lost in a bulk YAML rewrite | MEDIUM | Restore from git; redo the conversion with the surgical patch path; compare semantically |
| Write-back moved rooms | MEDIUM | Revert the write-back commit; restore the YAML from git; re-run the round-trip test with the offending object's `janus_id` added |
| Lost update from an editor race | LOW | Restore the editor edit from the browser's undo or the last saved copy; add the hash check |
| Stale model shown as current | LOW | Rebuild with the fixed exit-code flags; delete the old glb; check the hash |
| Upload overwrote a master | MEDIUM | Restore from git (masters should be in git or backed up); add the token; audit recent uploads from the server log |
| Context-cap blank panel on mobile | LOW | Reload; mount one surface at a time until the architecture fix lands |
| Parity regressions after 2D deletion | MEDIUM | Restore the 2D renderer from git tag; port the missing test; re-release |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1. Hidden-room geometry reaches players | [GATE] before [GEN]; [VIEW] | Leak tests include `current_deck`; scene-graph traversal test for a player visibility map |
| 2. Public glb leaks spoilers and extras | [GATE] before [BLEND]; [BLEND] | glb JSON chunk allowlist test; decorative-only check |
| 3. Door ids derived by index | [DOOR] steps 1-2 | Golden door snapshot; status preserved across conversion; `along` rejected by validator |
| 4. YAML reserialize drops comments and keys | [DOOR]; [BLEND] | Semantic round-trip test; reviewable diff |
| 5. Write-back moves or overwrites geometry | [BLEND] | Round-trip golden test; rename and duplicate test; hull-survives test |
| 6. Write-back races the editor | [BLEND] | Hash-conflict test: write-back refuses after an edit |
| 7. Stale detection by mtime; silent build failure | [BLEND]; [GEN] (cache key) | Broken-script build exits non-zero; hash mismatch shows warning |
| 8. Blender portability and version drift | [SKILL] | Detection on three OS path layouts; version gate; self-test fixture |
| 9. Unauthenticated, unbounded, unvalidated uploads | [GATE] before [SKILL]; [SKILL] | 401 without token; 413 over cap; magic-byte rejection; external-URI rejection |
| 10. Prefix containment bug in `serve_data_file` | [SKILL] (before glb serving in [BLEND]) | Sibling-directory test returns 404 |
| 11. Multiple WebGL contexts | [GATE] before [MIGRATE]; [VIEW] | Live-context count test; iPad Safari cycle test |
| 12. Transparency sorting and additive ghosts | [VIEW] | Orbit-angle screenshot test; `renderOrder` assertions |
| 13. Draw calls and per-deck rebuilds | [GEN]; [PROPS] | `renderer.info` budget on a real device; memoisation test |
| 14. Post-processing and DPR on phones | [VIEW]; [MIGRATE] | Device battery and frame-time check; DPR cap test |
| 15. Payload churn resets camera and rebuilds | [VIEW] | Panning-survives-broadcast test |
| 16. Camera gestures on phones | [VIEW] | Two-finger test with page scroll; top-down default check |
| 17. Picking precision and inverse transform | [VIEW]; [MIGRATE] | Hit-target minimum size test; rotation inverse tests |
| 18. 2D removal before parity | [MIGRATE] | Parity checklist; 2D behind flag until device sign-off |
| 19. Polygons with holes, circles, chamfers | [GEN] | Area golden tests per shape kind; winding normalisation test |
| 20. Procedural hull self-intersection | [GEN]; [BLEND] | Profile validation; volume check; glob parity fixtures |
| 21. Four coordinate spaces | [GEN] (first); [BLEND] | Per-rotation fixtures; bounding-box mismatch warning |
| 22. Generated and glb geometry drift | [BLEND]; [VIEW] | Door-moves-with-YAML test while glb present |
| 23. Scatter props | [PROPS] | Stable-position diff test; room-bound filtering; texture cap |

## Sources

### Codebase (read directly; HIGH confidence)
- `core/payload_builder.py` (`_add_encounter_location`, `withhold_hidden_shaft_pois`, `build`)
- `core/encounter_utils.py` (`normalize_deck_poi`, `ghost_room`, `build_adjacent_decks`)
- `core/encounter_shafts.py` (`withhold_hidden_shaft_pois`, `attach_ghost_shaft_pois`, `hidden_active_shaft_stops`)
- `core/tests/test_payload_builder.py` (leak tests around lines 335-345 and 680-700, which exclude `current_deck`)
- `core/views/encounter.py` (`api_encounter_all_decks` and the map read path; accepted exposure AR-35-01 in comments)
- `core/views/campaign.py` (`serve_data_file`, `_ALLOWED_IMAGE_EXTS`, `_ALLOWED_MODEL_TYPES`)
- `core/views/gm_data_uploads.py` (csrf_exempt, unauthenticated trust-network docstring, filename checks, subprocess timeout)
- `core/views/gm_data_files.py` (`yaml.dump` without `sort_keys=False`, around lines 289 and 430)
- `core/views/gm_data_mapedit.py` (surgical patch path; comment-loss note around line 199)
- `core/data_loader.py` (`model_url` with mtime `?v=`, `_save_ship_yaml`, around lines 325-342 and 795-815)
- `core/encounter_state.py` (`encounter_door_status` persistence)
- `src/components/domain/encounter/doors/doorNormalizer.ts` (`deriveId`, `validateAlongFits`, projection of `along`)
- `docs/schemas/schema-encounters.md` (door `along` default 0.5, line ~167)
- `data/ships/*/deckplan.yaml` (relative door counts: cronus 82 of 92 doors; campaign ship 12; somnus 14; patrol_gunboat 6; base_alpha 3)
- `data/ships/cronus/model.yaml` (hull profile, nacelles, `deck_spacing`, units note)
- `tools/blender/ship.sh` (hard-coded Windows Blender path, `wslpath`, no `--python-exit-code`, no `-Y`)
- `tools/blender/export_ship.py` (`export_extras=True`, `export_yup=True`, `exportable()` filter)
- `tools/blender/holo_lib.py` (`use_scene` window-scene requirement; `find_ship_scene` keyed on `janus_type`)
- `src/components/domain/hologram/ShipHologramView.tsx` (`dpr={[1, 2]}`, `antialias: true`, memoised bloom config)
- `src/components/domain/maps/r3f/shared/PostProcessing.tsx` (EffectComposer and Bloom)
- `config/settings.py` (no upload size settings found)
- `.planning/PROJECT.md` (Key Decisions: surgical patches, GM-broadcast projection, ShaftLayer split, player-payload amendments)
- `.planning/codebase/CONCERNS.md` (stale 2026-02-09; used for the `frameloop` pause and EncounterMapRenderer size notes only)

### Web (MEDIUM confidence, searched 2026-12-01)
- WebKit Bugzilla 218305, oldest WebGL context lost past the limit: https://bugs.webkit.org/show_bug.cgi?id=218305
- WebKit Bugzilla 156689, other browsers allow about 16 contexts: https://bugs.webkit.org/show_bug.cgi?id=156689
- WebKit Bugzilla 195325, canvas memory limit lower on iOS: https://bugs.webkit.org/show_bug.cgi?id=195325
- Apple Developer Forums 741327, R3F re-render creating contexts: https://developer.apple.com/forums/thread/741327
- Zoom developer forum 78448, removing canvas from DOM does not destroy context: https://devforum.zoom.us/t/webglcontextlost-multiple-canvas/78448.md
- WebKit Bugzilla 218949, WebGL instanced draw calls slow on iPhone 12 Pro (2020; current status unknown): https://bugs.webkit.org/show_bug.cgi?id=218949
- Three.js forum threads on InstancedMesh and mobile draw calls (community, LOW-MEDIUM): https://discourse.threejs.org/t/instancedmesh-for-simple-geometries/28658
- Blender Manual, Scripting & Security (Auto Run Python Scripts; `-Y` / `--disable-autoexec`; "Trusted Source"): https://docs.blender.org/manual/en/4.5/advanced/scripting/security.html
- Blender Manual, glTF 2.0 add-on (Extras / custom properties supported): https://docs.blender.org/manual/en/4.4/addons/import_export/scene_gltf2.html

### Not verified in this session (LOW; check before relying on)
- Exact iOS Safari WebGL context cap (no published number found).
- Phone draw-call and triangle budgets (rules of thumb; measure on device).
- `--python-exit-code` behaviour on the pinned Blender 5.3 build (check `blender --help` in that build).
- glTF exporter `export_extras` option names across Blender 4.x and 5.x.
- Context7 (library docs) was in the research plan for the three.js items but the Context7 tool is not available in this session. Three.js claims rely on general knowledge and the community sources above.

---
*Pitfalls research for: v4.0 3D Ships & Encounters (Django + React/R3F GM tool, phone and tablet players)*
*Researched: 2026-12-01*
