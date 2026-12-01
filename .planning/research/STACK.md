# Stack Research: v4.0 3D Ships & Encounters

**Domain:** 3D tabletop map renderer (React Three Fiber) with browser-side procedural geometry, a Blender build pipeline run out-of-repo, and Django binary upload
**Researched:** 2026-12-01
**Overall confidence:** HIGH for the frontend libraries (checked against the installed `node_modules` source at the pinned versions). MEDIUM-LOW for Blender-side export behaviour (web search snippets only, manual pages were unreachable; verify with a test export on Blender 5.3). HIGH for Django behaviour (official docs plus repo code).

## Bottom Line

v4.0 needs **no new npm packages and no new Python packages in the app**. three 0.182.0, @react-three/drei 10.7.7 and @react-three/fiber 9.5.0 already contain everything for ortho/perspective switching, triangulation with holes, instancing, picking and labels. drei already pulls in camera-controls, troika-three-text and three-mesh-bvh transitively, so those are available through drei's exports without a direct dependency. Mesh compression is not worth adding at these file sizes. The real stack decisions are about where data lives (YAML vs glTF), how Blender runs without PyYAML, and how binaries get uploaded.

## Recommended Stack

### Core Technologies (already installed; use these)

| Technology | Pinned | Latest on npm (2026-12-01) | Purpose | Why |
|------------|--------|----------------------------|---------|-----|
| three | 0.182.0 (`^0.182.0`) | 0.187.0 (2026-10-30) | Geometry, cameras, Raycaster, InstancedMesh, ShapeGeometry | Core has all v4.0 primitives. `^0.182.0` on a 0.x version means `>=0.182.0 <0.183.0`, so nothing bumps silently. Do any bump as its own chore, not inside v4.0. |
| @react-three/fiber | 9.5.0 locked (`^9.5.0`) | 9.8.2 | R3F renderer | Peer `react >=19 <19.4` is satisfied by the installed react 19.2.3. No reason to bump mid-milestone. |
| @react-three/drei | 10.7.7 locked (`^10.7.7`) | 10.7.9 (11.0.0-alpha.7 also published) | OrthographicCamera, CameraControls, Instances, Html, Text, Bounds, Bvh | Stay on 10.x stable. Do not adopt the 11 alpha. |
| camera-controls | 3.1.2 (transitive via drei) | 3.1.2 | Orbit / top-down controls with orthographic support | Use through drei's `CameraControls`; do not add it as a direct dependency. |
| troika-three-text | 0.52.4 (transitive via drei `Text`) | 0.54.0 | SDF text inside WebGL | Only for in-scene lettering with a self-hosted font. See Text section. |
| three-mesh-bvh | transitive via drei `Bvh` | 0.10.0 | BVH raycast acceleration | Not needed at ship scale. Add `<Bvh>` only if picking on hull meshes gets slow. |

Existing libraries unchanged: Zustand, GSAP, @react-three/postprocessing, Ant Design, Vite 5.4, React 19.

### Supporting Capabilities (in packages already installed; no new dependency)

| Capability | Where it lives | Use it for |
|------------|----------------|------------|
| `THREE.ShapeGeometry`, `THREE.ShapeUtils.triangulateShape` | three core (earcut bundled internally at `src/extras/Earcut.js`) | Rooms: rect, polygon-with-holes, circle (`Shape.absarc`) |
| `mergeGeometries`, `mergeVertices` | `three/examples/jsm/utils/BufferGeometryUtils.js` | Batch floors/walls per deck to cut draw calls |
| `RoundedBoxGeometry` | `three/examples/jsm/geometries/RoundedBoxGeometry.js` | Chamfer-like hull blocks (small radius, 1–2 segments) |
| `Raycaster.setFromCamera` + `Ray.intersectPlane` | three core | Picking and token drag on a deck plane, works for ortho and perspective |
| `Instances` / `Instance` | drei 10.7.7 (`PositionMesh` with per-instance `color`, per-instance raycast) | Scatter props and tokens with per-instance state |
| `EXT_mesh_gpu_instancing` | three GLTFLoader (`GLTFMeshGpuInstancing` builds an `InstancedMesh`) | Decorative props authored in Blender |
| `Html` (`occlude` option) | drei 10.7.7 | Token labels, POI names, status chips in DOM and page fonts |
| `Text` | drei 10.7.7, troika-based | Deck-plate lettering only, with a self-hosted font file |
| `hashlib` | Python stdlib (app and Blender) | Stale-model fingerprint |

### Python / Django (no new required packages)

| Technology | Version | Purpose | Notes |
|------------|---------|---------|-------|
| Django | 5.2.7 (pinned) | Multipart upload view, `FileResponse` for `/data/*.glb` | No new packages. |
| PyYAML | >=6.0 (already in `requirements.txt`) | Host-side build driver reads `deckplan.yaml` / `model.yaml` | Used outside Blender only (see Blender section). |

### Blender (out-of-repo, shipped by janus-skills)

| Technology | Version | Purpose | Notes |
|------------|---------|---------|-------|
| Blender | 5.3 (prototype target) | Headless build: `.blend` to `model.glb` | Run as `blender -b --factory-startup --python-exit-code 1 --python <script> -- <args>`. Use only the stdlib plus `bpy`, `bmesh`, `mathutils`. Confirm `--python-exit-code` on the build machine's Blender version. |
| Host Python 3 | 3.10+ on the GM's machine | Drives Blender, reads YAML, uploads | Needs PyYAML and an HTTP client. Use `httpx` (already a server dependency) or `urllib`. |

## Decisions

### 1. Camera: one CameraControls, two cameras (not MapControls or OrbitControls)

Mount `<OrthographicCamera makeDefault>` for top-down and `<PerspectiveCamera makeDefault>` for orbit. Drive both with one drei `<CameraControls>`. Verified in the installed packages:

- drei `CameraControls` accepts `camera` and `makeDefault` props.
- camera-controls 3.1.2 types document `ZOOM` as the orthographic zoom action.
- `setLookAt(..., enableTransition)` and `fitToBox(..., enableTransition)` give tweened camera moves for free. Use these for the deck-switch camera nudge and the top-down snap. The projection toggle itself stays a cut, per PROJECT.md.

Why not MapControls or OrbitControls: they are the three examples controls and would need a bespoke ortho/perspective switch plus hand-rolled transitions. drei is already the project's controls layer.

Integration caveat to test early: re-pointing the `camera` prop at runtime should rebind cleanly. If it does not, key the `CameraControls` element on the projection mode. That is cheap and is the fallback.

Touch: players are read-only (no token drag), so phones only need a sane one-finger rotate and two-finger pan/zoom preset. The GM's token drag needs the controls disabled during the drag (see Picking).

### 2. Triangulating rooms with holes: three's ShapeGeometry, not a new earcut dependency

`ShapeUtils.triangulateShape(contour, holes)` runs earcut internally, and `ShapeGeometry` wraps it. Map the data as follows:

- rect and polygon rooms: `THREE.Shape` from the points
- holes: `shape.holes.push(new THREE.Path(...))`
- circle rooms: `Shape.absarc`

Standalone `earcut` (npm 3.2.4) is the same algorithm. Add it only if triangulation must run in a Worker outside three, which is not needed at this scale.

`ExtrudeGeometry` uses the same triangulation, so it is fine for bevelled footprints and walls. It is not a loft: it extrudes one 2D profile along Z. The procedural hull (side-profile stations) needs a custom `BufferGeometry` loft, or the Blender-authored hull.

Preconditions that matter:

- Earcut gives no error on invalid input. Holes that touch or overlap the outer ring, or each other, produce wrong triangles silently.
- v3.0 hulls use even-odd rings. Before building shapes, convert them to outer plus holes by nesting depth (even depth is outer, odd depth is hole).
- Merge each deck's floor slabs with `mergeGeometries` rather than one mesh per room.

### 3. Picking and drag: no library

Use R3F pointer events on the floor and token meshes, `Raycaster.setFromCamera` (valid for both cameras), and `ray.intersectPlane` against a plane at the deck's Z for drags. Set `CameraControls enabled={false}` while a token is held, re-enable on pointer up, and call `stopPropagation()` on the token. Add drei `<Bvh>` only if raycast cost shows up in profiling.

### 4. Instancing for scatter props: positions in YAML, prototypes from Blender

Two valid paths. Recommendation: **B**.

- **A. glTF `EXT_mesh_gpu_instancing` from Blender.** Verified: three's GLTFLoader expands it into an `InstancedMesh` automatically. Blender's exporter (per 4.x and 5.0 manual snippets, LOW-MEDIUM confidence) needs instances to be linked duplicates sharing mesh data, under the same parent, and to be meshes with no children. Per-instance glTF custom properties are not a reliable carrier for `room_id`, so fog and picking cannot be tied to the instance.
- **B. Prototype meshes in the glb, instance transforms in `deckplan.yaml`.** Blender exports one prototype mesh per prop type. The write-back stores `props: [{type, pos, room_id, deck_id}]` in YAML, and the browser renders them with drei `<Instances>` and per-instance `<Instance color>` (hidden rooms dimmed, as the hologram already does). This keeps room membership, fog and hit-testing in data the app already understands.

Use B for anything inside a room (nearly all chairs and consoles). Use A only for purely decorative, never-interactive props if file size ever matters. The cost of B is that the YAML holds prop positions, which is a second copy of what the `.blend` says. Re-export keeps them in sync, and the write-back is the sanctioned path for that.

### 5. Mesh compression: none for v4.0

Measured on the repo's existing models:

| Model | Raw `.glb` | gzip -9 | Meshes |
|-------|-----------|---------|--------|
| cronus | 472 KB | 56 KB (-88%) | 177 |
| demeter | 410 KB | 51 KB (-88%) | 142 |
| somnus | 97 KB | 14 KB (-86%) | 39 |
| patrol_gunboat | 77 KB | 11 KB (-85%) | 31 |

- **Draco** adds `draco_decoder.wasm` (192 KB) plus `draco_wasm_wrapper.js` (58 KB) that must be served from a static path. On these files its saving over gzip is smaller than that decoder download. Blender exports Draco natively, so it stays available as a later option if a single model grows past about 5 MB compressed.
- **Meshopt** has a cheap decoder (`meshopt_decoder.module.js`, 25 KB). I could not confirm a meshopt export option in Blender's glTF exporter. Producing meshopt output needs `@gltf-transform/cli` (4.5.1) or `meshoptimizer` (1.3.0) on the GM's machine, which the out-of-repo design does not have. Skip it.
- **Draw calls matter more than bytes.** Cronus has 177 meshes, so 177 draw calls before outlines. Batch static floors with `mergeGeometries` and instance props.

The real gap is **HTTP compression**. `serve_data_file` returns a plain `FileResponse`, and `config/settings.py` has no `GZipMiddleware` (WhiteNoise covers static files only). Add Django's `GZipMiddleware`, or gzip at the reverse proxy. Verify with `curl --compressed -I` that `/data/.../model.glb` returns `Content-Encoding: gzip`.

### 6. Text labels: Html for labels, Text only for deck lettering

- **drei `<Html>`** for token labels, POI names and status chips. It uses the page's CSS and fonts, supports `occlude` to hide behind geometry, and is accessible and selectable. Fine for tens of labels. For hundreds, switch to a single instanced text layer rather than one `Html` per item.
- **drei `<Text>`** (troika SDF) for lettering painted on the deck plate in top-down view only. Constraints I verified:
  - It parses `.ttf`, `.otf` and `.woff`. `.woff2` is not supported.
  - The repo bundles no font file. Cascadia Code is referenced in CSS but has no `@font-face`, so troika cannot use it today.
  - If `font` is omitted, troika falls back to Roboto. The app runs on a LAN and sometimes offline, so always pass a self-hosted font URL.
  - Add a Cascadia Code `.ttf` under `public/fonts/` (Cascadia Code is under the SIL OFL; confirm the license file ships with it).

### 7. Blender Python: stdlib only, JSON handoff, no PyYAML inside Blender

- **Blender's bundled Python has no PyYAML.** The repo's own `deckplan_to_json.mjs` header says so, and the prototype avoids it by parsing YAML in Node. That will not work out-of-repo.
- **Python version changes per Blender release.** Web search suggests 3.11 through Blender 5.0 and 3.13 from 5.1 (one source, MEDIUM-LOW). Write Blender code that uses no version-specific syntax and check `sys.version` in the first headless test.
- **Do not `pip install bpy`.** PyPI wheels pin one CPython per Blender release and are not the GUI exporter build the GM will run. Use the Blender executable.
- **Do not depend on the app's Node normalizers on the GM's machine.** `deckplan_to_json.mjs` loads the app's `doorNormalizer` and `hullNormalizer` through Vite's SSR loader. That does not exist in a janus-skills install. Two options:
  1. Preferred: the host driver (system Python plus PyYAML) reads the YAML and writes a JSON scene file. Blender reads only JSON. Door normalization shrinks a lot once `along` doors are removed (v4.0 item 1 makes `doorNormalizer` a validator with fixed positions), so porting what remains to Python is small. Pin it with shared golden vectors, following the `validate_shafts` precedent.
  2. Alternative: the server serves the normalized scene JSON, which needs the same port on the Python side.
- **Write-back must not re-serialize YAML.** `yaml.safe_dump` drops comments and reflows the file. Splice a generated, fenced block as text (`# >>> generated by ship build >>>` to `# <<< ... <<<`), in line with the v3.0 surgical-patch decision. Hand-edited content outside the fence survives.
- **Platform paths.** The host driver should find Blender from `BLENDER` first, then the per-OS defaults: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`, `/Applications/Blender.app/Contents/MacOS/Blender`, and `blender` on PATH on Linux. Flatpak Blender (`flatpak run org.blender.Blender`) sandboxes file access, so document it as needing a path under the sandbox.

### 8. Binary upload: multipart, streamed, validated

- **Use multipart `request.FILES`, not base64 JSON.** The existing `api_gm_upload_image` JSON path reads `request.body`, which Django limits with `DATA_UPLOAD_MAX_MEMORY_SIZE` (2.5 MB default). Multipart file bodies are excluded from that limit, but the base64 path is not. A realistic `.blend` will not fit, so do not route binaries through the MCP base64 path.
- **Stream to disk.** Iterate `uploaded.chunks()` into a temp file in the destination directory, then `os.replace()` it. That avoids serving a half-written `.glb` to players mid-SSE and matches the fingerprint logic. The existing image handler does `uploaded.read()` then `write_bytes()`, which is fine for PNGs but wrong for tens of MB.
- **`FILE_UPLOAD_MAX_MEMORY_SIZE` (2.5 MB default) only decides when to spill to a temp file.** It does not reject anything. Set `FILE_UPLOAD_TEMP_DIR` if the container's `/tmp` is small.
- **Enforce a cap yourself.** Reject `uploaded.size` over a limit (100 MB is a reasonable start; prototype `.blend` files are 90–175 KB, production hulls will be larger, so measure) with 413.
- **Validate content, not only the extension.** A `.glb` starts with the ASCII magic `glTF`. A `.blend` starts with `BLENDER`.
- **Keep `.blend` out of the public path.** `serve_data_file` allows only image and `.glb` extensions. Keep it that way.
- **Gunicorn is fine.** It runs a gevent worker with `timeout = 0`, so long uploads are not cut off.
- **Open question: reverse proxy.** The repo has no proxy config (`docker/` has gunicorn and entrypoint only). If icarium sits behind nginx, its default `client_max_body_size` is 1 MB, which would block uploads. Check the host before shipping the upload endpoint.
- **Auth.** Existing upload endpoints are unauthenticated under the trust-network model (D-09). Ship upload follows that model; it is not a new risk category, but note it in the plan.

### 9. Stale-model fingerprint: stdlib hashing

Compute a SHA-256 over `deckplan.yaml`, `model.yaml` and the build-script version, and store it in the glb's `asset.extras` or a sidecar. Django compares it when loading the location, and the existing `?v=<mtime>` cache-buster stays as is. Use `hashlib` in both Python and Blender. No hashing dependency in the frontend: the server supplies the fingerprint.

## Alternatives Considered

| Recommended | Alternative | When to use the alternative |
|-------------|-------------|------------------------------|
| drei `CameraControls` with ortho and perspective cameras | drei/three `MapControls` or `OrbitControls` | Only if camera-controls misbehaves on a target device. Expect to hand-roll transitions and the projection switch. |
| three `ShapeGeometry` / `ShapeUtils` (bundled earcut) | Standalone `earcut` 3.2.4 | Triangulating off the main thread in a Worker, outside three. |
| drei `Instances` with YAML transforms (Path B) | glTF `EXT_mesh_gpu_instancing` (Path A) | Purely decorative props with no per-instance behaviour. |
| No mesh compression | Draco (Blender exports it; decoder about 250 KB) | A single model exceeds about 5 MB compressed. |
| No mesh compression | meshopt (needs Node `gltf-transform` on the GM's machine) | Only if the build moves into the repo or a Node step is accepted on the GM's machine. |
| drei `Html` for labels | drei `Text` (troika) | Lettering painted on the deck plate in top-down view. Needs a self-hosted `.ttf` or `.woff`. |
| Host Python drives Blender with JSON handoff | Blender-side PyYAML (vendored or installed) | Never in practice: vendoring pure-Python PyYAML is possible, but it adds a Blender-version-dependent copy for no gain over a JSON handoff. |
| Text splice for write-back | `ruamel.yaml` round-trip | Only if fenced splicing cannot represent a needed edit. |
| Blender executable, headless | `bpy` from PyPI | Only for a server-side render farm with a pinned Python. Not for GM desktops. |
| Multipart `request.FILES` streamed to disk | Base64 JSON via `request.body` | Only for tiny files, such as the existing portrait path. |

## What NOT to Use

| Avoid | Why | Use instead |
|-------|-----|-------------|
| drei 11.x alpha (`11.0.0-alpha.7`) | Pre-release; unnecessary risk mid-milestone | drei 10.7.x |
| Bumping three to 0.187 inside v4.0 | `^0.182` won't bump by itself; a three bump touches every renderer | Separate upgrade chore after v4.0 |
| Draco or meshopt for these file sizes | Decoder download is larger than the saving over gzip | Server gzip (`GZipMiddleware` or proxy) |
| `ExtrudeGeometry` as the hull loft | It extrudes one profile along Z; it does not loft between stations | Custom `BufferGeometry` loft, or the Blender hull |
| `pip install bpy` for the GM build | Pins one Python per Blender release; not the GUI build | Blender executable run headless |
| PyYAML inside Blender | Not bundled; version-dependent | Host Python reads YAML, JSON handoff to Blender |
| `yaml.safe_dump` for `deckplan.yaml` write-back | Drops comments and reflows the file | Fenced text splice, as in the v3.0 editor |
| troika `Text` with an unset font, or a `.woff2` font | Falls back to a remote Roboto, or fails to parse | Self-hosted `.ttf` or `.woff` passed as `font=` |
| Base64 MCP path for `.glb` or `.blend` | Exceeds `DATA_UPLOAD_MAX_MEMORY_SIZE` | Multipart POST from the janus-skills uploader |
| Serving `.blend` from `/data/` | It is the master file and should not be public | Keep `.blend` out of the `serve_data_file` allowlist |
| Node `gltf-transform` or `meshoptimizer` in the GM build | GM machines do not have the app's node_modules | Not needed for v4.0 |
| Per-instance `room_id` stored in glTF extras on instanced props | Not a reliable carrier for instancing | Instance transforms and `room_id` in `deckplan.yaml` |

## Stack Patterns by Variant

**If a deckplan has no `model.glb`:**
- Build floors, doors and hull in the browser from YAML: `ShapeGeometry` with `mergeGeometries` per deck, `RoundedBoxGeometry` or a custom loft for the hull.
- No Blender, no upload, no Python dependency.
- Because it is generated, it can change whenever the YAML changes.

**If a deckplan has `model.glb`:**
- Use the existing `ShipHologram` path: glTF with extras restyled per node.
- Render scatter props with drei `Instances`, positioned from `deckplan.yaml`.
- Stale-model warning from the fingerprint.

**If the GM is in top-down mode:**
- `OrthographicCamera makeDefault`, CameraControls rotation locked to the top-down preset.
- Token drag enabled, with CameraControls disabled during the drag.

**If the GM is in orbit mode, or a player is on a phone:**
- `PerspectiveCamera makeDefault`.
- Players: no drag, reduced `Html` label count, touch preset for rotate and pinch zoom.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| three 0.182.0 | @react-three/drei 10.7.7 (peer `>=0.159`) | Installed. Verified. |
| three 0.182.0 | @react-three/fiber 9.5.0 (peer `>=0.156`) | Installed. Verified. |
| @react-three/fiber 9.5.0 | react 19.2.3 | Fiber 9.8.x narrows the peer to `>=19 <19.4`; 19.2.3 is inside that range. |
| @react-three/drei 10.7.9 | three `>=0.159`, fiber `^9` | Safe if bumped, not required. |
| camera-controls 3.1.2 | three 0.182.0 (built against it) | Transitive via drei. Verified in pnpm store. |
| troika-three-text 0.52.4 | three 0.182.0 | Transitive via drei `Text`. Verified. |
| three GLTFLoader (0.182.0) | Blender glTF exporter (5.x) | `EXT_mesh_gpu_instancing` supported on the loader side. Exporter behaviour needs a test export. |
| Blender 5.3 | Host Python 3.10+ with PyYAML | Blender itself needs no third-party packages. |

## Installation

```bash
# v4.0 adds no npm or pip packages. Existing installs are sufficient.

# Host-side Blender driver only (GM machine, outside the app):
pip install pyyaml httpx

# Optional later, only if a Draco pass is chosen (no install needed; three ships the decoder):
#   three/examples/jsm/libs/draco/gltf/   (decoder path must be served statically)
```

## Open Questions to Verify Early

1. **CameraControls camera swap.** Does re-pointing the `camera` prop at runtime rebind cleanly between ortho and perspective, or do we key on mode? Test in the first 3D encounter spike.
2. **Blender instancing export.** Export `cronus` with linked prop duplicates and check whether `EXT_mesh_gpu_instancing` lands and whether any custom properties survive. This decides how much of Path A is viable for decorative props.
3. **Blender 5.3 Python and CLI flags.** Confirm the bundled Python version and that `--python-exit-code` works on the GM's Blender build.
4. **Reverse proxy body limit on icarium.** Check the host's proxy `client_max_body_size` before shipping the upload endpoint.
5. **Font licensing and file.** Confirm the Cascadia Code `.ttf` licence and add it to `public/fonts/` before using troika `Text`.
6. **Blender version.** The web search returned conflicting release dates for Blender 5.3 (one source says released, another says alpha). Confirm the GM's installed build.

## Confidence by Claim

| Claim | Confidence | Basis |
|-------|------------|-------|
| drei/camera-controls ortho and transition APIs | HIGH | Read in installed `.d.ts` at pinned versions |
| Earcut via three `ShapeUtils`, holes supported | HIGH | Read in installed three 0.182.0 source |
| GLTFLoader `EXT_mesh_gpu_instancing` to `InstancedMesh` | HIGH | Read in installed three 0.182.0 source |
| Compression sizes | HIGH | Measured on repo `model.glb` files |
| Django `DATA_UPLOAD_MAX_MEMORY_SIZE` and `FILE_UPLOAD_MAX_MEMORY_SIZE` semantics | HIGH | Official Django 5.2 settings docs (fetched) plus repo code |
| troika font formats (`.ttf`, `.otf`, `.woff`; not `.woff2`) | HIGH | Read in installed troika-three-text README |
| Blender exporter instancing limits (shared mesh data, same parent, no children) | MEDIUM-LOW | Web search snippets of the 4.x and 5.0 manual only; manual page returned 403 |
| Blender exporter Draco support | MEDIUM-LOW | Release-note snippet; library ships with the add-on |
| Blender exporter meshopt support | LOW (absent) | Not found in any source; treat as unsupported until tested |
| Blender Python 3.11 to 3.13 by release | MEDIUM-LOW | One release-note snippet; verify with `sys.version` |
| No PyYAML in Blender's bundled Python | HIGH | Repo's own `deckplan_to_json.mjs` header records this |

Note on the confidence tiers: the `classify-confidence` seam returns LOW for unverified web search, MEDIUM for web search verified against a second source, LOW for webfetch, and MEDIUM for context7. context7 was not available in this session. Facts read from installed package source are first-party but the seam has no tier for local reads, so they are labelled by the method above rather than a seam tier.

## Sources

- Installed packages at pinned versions (read directly): three 0.182.0 `examples/jsm/loaders/GLTFLoader.js` (GLTFMeshGpuInstancing, KHR/EXT extension list, setDRACOLoader, setMeshoptDecoder), `src/extras/ShapeUtils.js` and `src/extras/Earcut.js`, `examples/jsm/utils/BufferGeometryUtils.js`, `examples/jsm/geometries/RoundedBoxGeometry.js`, `examples/jsm/libs/draco/gltf/` (decoder and wrapper sizes), `examples/jsm/libs/meshopt_decoder.module.js`.
- drei 10.7.7 `core/Instances.d.ts`, `core/Text.d.ts`, `core/OrthographicCamera.d.ts`, `core/CameraControls.d.ts`, `web/Html.d.ts` (`occlude`), `core/Bvh.d.ts`.
- camera-controls 3.1.2 `dist/index.d.ts` (orthographic ZOOM action, `setLookAt`, `fitToBox`, public `camera`).
- troika-three-text 0.52.4 README (supported font formats).
- npm registry (`npm view`, 2026-12-01): three 0.187.0, @react-three/fiber 9.8.2 with peer deps, @react-three/drei 10.7.9 and 11.0.0-alpha.7 with peer deps, camera-controls 3.1.2, troika-three-text 0.54.0, earcut 3.2.4, @gltf-transform/core and cli 4.5.1, meshoptimizer 1.3.0.
- Repo: `data/ships/{cronus,demeter,somnus,patrol_gunboat}/model.glb` (sizes and gzip -9), `tools/blender/ship.sh`, `tools/blender/deckplan_to_json.mjs` (PyYAML comment), `tools/blender/README.md`, `core/views/campaign.py` (`serve_data_file`, `_ALLOWED_MODEL_TYPES`), `core/views/gm_data_uploads.py` (`api_gm_upload_image`), `config/settings.py` (no GZipMiddleware), `docker/gunicorn.conf.py`, `requirements.txt`.
- Django 5.2 settings reference, fetched: https://docs.djangoproject.com/en/5.2/ref/settings/#data-upload-max-memory-size and https://docs.djangoproject.com/en/5.2/ref/settings/#file-upload-max-memory-size
- Blender glTF 2.0 exporter manual (search results only; the page returned 403 to WebFetch): https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html
- Blender 4.4 pipeline and I/O release notes (search snippet, Draco library location): https://developer.blender.org/docs/release_notes/4.4/pipeline_assets_io/
- Blender 5.1 Python API release notes (search snippet, Python 3.13): https://developer.blender.org/docs/release_notes/5.1/python_api/
- bpy PyPI page (search snippet, one Python per release): https://pypi.org/project/bpy/4.5.13/

---
*Stack research for: v4.0 3D Ships & Encounters*
*Researched: 2026-12-01*
