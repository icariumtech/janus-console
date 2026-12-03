---
phase: "38"
slug: "scene-contract-and-3d-generation"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-12-03"
---

# Phase 38 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register built from the `<threat_model>` blocks of plans 38-01..38-13 and the SUMMARY threat flags (all "None" beyond the register). ASVS L1: mitigations verified by grep-depth inspection of the implementation plus the green tests named in each SUMMARY; the auditor subagent was not spawned (short-circuit: threats_open 0, register authored at plan time, ASVS 1).

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| data directory to server | deckplan.yaml and model.yaml are GM-authored text read from disk | numbers, room/deck ids, accents (untrusted shape) |
| environment to server | `JANUS_DEV_3D` decides whether the developer 3D feature is exposed | one boolean |
| server to player browser | SSE payload crosses to untrusted player displays | current_deck, model_settings, fault flags (hidden-room ids must not leak; AR-35-01 geometry accepted) |
| public REST listing | `api_encounter_all_decks` is unauthenticated (AR-35-01) | every room, door and unfiltered accents |
| viewer kind | `isGM` decides whether hidden rooms, fault details and the hint are shown | GM-only content |
| scene model to GPU | node counts and geometry sizes drive GPU memory | geometry buffers |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-38-01 | Information Disclosure | model_settings.grid_center | low | accept | Two bounding numbers only, never an id (AR-35-01, D-10); see Accepted Risks | closed |
| T-38-02 | Information Disclosure | player scene model | high | mitigate | `buildSceneModel` omits hidden rooms and doors with no visible room; `tracer.test.ts` asserts node set | closed |
| T-38-03 | Elevation of Privilege | dev switch | medium | mitigate | `config/settings.py:39` exact `== 'True'`, default off; near-miss parsing tests in `test_encounter_hologram` | closed |
| T-38-04 | Denial of Service | non-finite YAML coordinates | medium | mitigate | `core/ship_scene.py` `math.isfinite` guards, `compute_grid_center` returns None; zero client nodes for null centre | closed |
| T-38-05 | Denial of Service | huge / non-finite radius or vertex | medium | mitigate | `scene/generate/shapes.ts` finite+positive checks, fixed 48 segments, warn once, no throw | closed |
| T-38-06 | Tampering | rotation sign / constants drifting from Blender | medium | mitigate | `rotationGolden.test.ts`, `parity.test.ts` read Blender source text (mutation-tested) | closed |
| T-38-07 | Tampering | model.yaml path escape | high | mitigate | `read_model_settings` resolve() + `is_relative_to(data root)` + `is_file()`; symlink-escape test | closed |
| T-38-08 | Information Disclosure | accents keys (hidden room ids) | high | mitigate | `filter_accents_for_player` via `is_room_hidden`; serialized-block test | closed |
| T-38-09 | Denial of Service | NaN/Infinity breaking SSE JSON | medium | mitigate | non-finite values dropped; `json.dumps(allow_nan=False)` test | closed |
| T-38-10 | Denial of Service | oversized / hostile YAML | medium | mitigate | `yaml.safe_load` only, 256 KB cap before and during read, `MAX_ACCENTS = 2000` | closed |
| T-38-11 | Information Disclosure | doors + unfiltered accents on public GM listing | low | accept | Same listing already returns every room/id (AR-35-01); see Accepted Risks | closed |
| T-38-12 | Tampering | rotation values of unexpected type | medium | mitigate | `normalized_rotation` rejects bool, non-integral float, NaN/inf, strings, lists; behaviour tests per type | closed |
| T-38-13 | Information Disclosure | rotation_structure_fault flag | low | mitigate | bare boolean stamped in `data_loader.py:814`; ghost allowlist test unchanged | closed |
| T-38-14 | Denial of Service | log flooding | low | mitigate | once per (source, version, kind); bounded set cleared at `_WARNED_MAX = 2000` | closed |
| T-38-15 | Information Disclosure | player fault screen | medium | mitigate | players get `undefined` details; test asserts no deck id in player DOM | closed |
| T-38-16 | Tampering | deck ids in fault lines (XSS) | medium | mitigate | React text children only; markup-like id test (no `img` element) | closed |
| T-38-17 | Information Disclosure | player scene model nodes, keys, plate | high | mitigate | hidden rooms / unrevealed doors omitted, plate from revealed rooms (D-16); serialized-model tests incl. demeter/cronus | closed |
| T-38-18 | Denial of Service | malformed hull polygons / holes | medium | mitigate | `mergeHulls` drops bad polygons, unpaired holes dropped, finite checks, warn once | closed |
| T-38-19 | Information Disclosure | hull shells reveal layout | low | accept | Shells derive only from public `deck_hulls`; see Accepted Risks | closed |
| T-38-20 | Denial of Service | undisposed geometries/materials | medium | mitigate | `GeneratedShip.tsx` memo on `model.key`, `disposeParts` on key change/unmount; dispose-spy test | closed |
| T-38-21 | Information Disclosure | GM-only content on player display | high | mitigate | viewer kind from `isGM` in `Ship3DView.tsx`; details and hint gated on `isGM`; both-viewer tests | closed |
| T-38-22 | Elevation of Privilege | dev switch exposing 3D in live play | medium | mitigate | exact-boolean rule, no UI control; `surfaceChoice.test.ts` glb-with-switch-off case | closed |
| T-38-23 | Information Disclosure | GM adapter used on player display | high | mitigate | player `EncounterView` calls only `playerSceneInput`; GM view only `gmSceneInput` (grep-verified) | closed |
| T-38-24 | Tampering | stale bundle drawn on GM map | low | mitigate | GM input null until bundle current; pending-load second-location test | closed |
| T-38-25 | Tampering | 3D fail-open on one-deck payload fault flag | high | mitigate | `sceneInput.ts:177-178` reads stamped flags; zero nodes + fault marker; refusal screen tests | closed |
| T-38-26 | Tampering | canvas extraction regressing glb view | medium | mitigate | memo wrapper + module-level BLOOM kept; hologram tests, dev3d off-case test (glb human check listed in VALIDATION manual-only) | closed |
| T-38-28 | Denial of Service | non-finite door position/width | medium | mitigate | `scene/generate/doors.ts` `Number.isFinite` + width > 0, warn, no throw | closed |
| T-38-29 | Tampering | deck ids in editor rows (XSS) | medium | mitigate | React text children; `<b>x</b>` id test finds no `b` element | closed |
| T-38-30 | Tampering | 3D drawing a faulty deckplan (fail open) | high | mitigate | `sceneFault.ts` reads stamped flags and runs 2D-equivalent rotation/door checks over held decks; `sceneFault.test.ts` | closed |
| T-38-31 | Tampering | removing client code a hidden caller uses | low | mitigate | `setHologram` grep empty; typecheck + full vitest green; server endpoint tests kept | closed |
| T-38-SC | Tampering | npm/pip/cargo installs | high | mitigate | No dependency manifest changed on this branch (`git diff main...HEAD` over package.json / lockfile / requirements empty) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-38-01 | T-38-01 | `grid_center` leaks only two bounding numbers over the whole location (extent of hidden rooms), never an id; covered by AR-35-01 / D-10 | plan 38-01 (plan-time disposition) | 2026-12-03 |
| AR-38-02 | T-38-11 | Doors and unfiltered accents on the unauthenticated GM listing add no new data class; the listing already returns every room and id (AR-35-01); noted in a code comment | plan 38-04 (plan-time disposition) | 2026-12-03 |
| AR-38-03 | T-38-19 | Hull shells come only from public `deck_hulls` outlines already in the payload, never from rooms | plan 38-07 (plan-time disposition) | 2026-12-03 |

*Accepted risks do not resurface in future audit runs.*

Note: `EncounterMapRenderer.tsx` `dangerouslySetInnerHTML` (POI icon symbols) was observed during the audit; it predates this phase (phase 07) and renders static bundled icon content, so it is out of this register's scope.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-03 | 31 | 31 | 0 | gsd-secure-phase (orchestrator, L1 grep-depth; auditor short-circuited) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-03
