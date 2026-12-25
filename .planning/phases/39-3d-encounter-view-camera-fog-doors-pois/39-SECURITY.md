---
phase: "39"
slug: 3d-encounter-view-camera-fog-doors-pois
status: verified
threats_open: 0
asvs_level: 1
created: "2026-12-09"
---

# Phase 39 — Security

> Threat register verified by gsd-security-auditor against the 18 plan threat models (50 numbered threats T-39-01..T-39-50, plus T-39-SC repeated in every plan = 68 rows). 59 `mitigate` rows verified in code, 9 `accept` rows closed as documented accepted risks.

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Server payload to /terminal/ player display | `PayloadBuilder` fogs hidden-room POIs and vents before SSE/REST | Hidden POIs, vents, room data |
| Player display vs GM console | GM-only callbacks (door menu, room toggle, VENTS) absent on the player surface | Mutations, unfiltered deck map |
| Client scene model | Viewer-aware model never holds hidden rooms/doors for a player | Room/door visibility |
| Dependencies | No Phase 39 commit touches package/lock files | npm/pip packages |

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-39-01 | Info Disclosure | narrowToActiveDeck / drawn model | high | mitigate | activeDeck.ts, buildSceneModel.ts viewer-aware skip | closed |
| T-39-02 | DoS | camera/yaw maths | low | mitigate | closed enums, viewOrientation.ts | closed |
| T-39-03 | Info Disclosure | hidden-room POIs (active deck) | high | mitigate | encounter_utils.py withhold_hidden_room_pois | closed |
| T-39-04 | Info Disclosure | vents while hidden | high | mitigate | withhold_hidden_vents (`is True`) | closed |
| T-39-05 | Info Disclosure | hidden-room geometry/detail on wire | medium | accept | AR-35-01 | closed (accepted) |
| T-39-06 | Info Disclosure | api_encounter_map_data public read | medium | accept | AR-35-01 | closed (accepted) |
| T-39-07 | Tampering | loader-cached deck dicts | medium | mitigate | copy-on-write helpers | closed |
| T-39-08 | DoS | walls/details/vents generators | medium | mitigate | finite/size guards | closed |
| T-39-09 | Info Disclosure | buildOverlayModel (player) | high | mitigate | overlayModel.ts present() gating | closed |
| T-39-10 | Tampering | overlayInput strings | medium | mitigate | typeof string only | closed |
| T-39-11 | Spoofing | door icon table drift | low | mitigate | table built from DOOR_STATUSES, contract test | closed |
| T-39-12 | Info Disclosure | retainHidingRooms | high | mitigate | revealState.ts guards | closed |
| T-39-13 | DoS | gestures/placement/labelOverlap | low | mitigate | Number.isFinite guards | closed |
| T-39-14 | Elev. of Privilege | pickNearest on player | medium | mitigate | action gating in ScenePicker/DoorMenu | closed |
| T-39-15 | Info Disclosure | buildEncounterContent (player) | high | mitigate | rooms from model nodes + retained only | closed |
| T-39-16 | DoS | merged geometry/cache | medium | mitigate | cache.prune, per-style buckets | closed |
| T-39-17 | DoS | useTwistGesture | low | mitigate | MAX_POINTERS, cleanup | closed |
| T-39-18 | Tampering | local camera pose | low | accept | view-only browser state | closed (accepted) |
| T-39-19 | Info Disclosure | sceneController retained rooms | high | mitigate | retain only during animated hide | closed |
| T-39-20 | DoS | rebuild rate/disposal | medium | mitigate | signature-gated rebuild, idempotent dispose | closed |
| T-39-21 | Tampering | iconTextures svgDataUrl | medium | mitigate | own-property allowlist | closed |
| T-39-22 | Info Disclosure | overlayContent (player) | high | mitigate | draws only given OverlayModel | closed |
| T-39-23 | Tampering | PoiCard text | high | mitigate | text children, no raw HTML sinks | closed |
| T-39-24 | Elev. of Privilege | DoorMenu on player | high | mitigate | `if (!onSelect) return null` | closed |
| T-39-25 | Spoofing | door status values | medium | mitigate | DOOR_STATUSES + server validation | closed |
| T-39-26 | Elev. of Privilege | EncounterHologram on player | high | mitigate | callback-gated door/room pick | closed |
| T-39-27 | Info Disclosure | surface gate and narrowing | high | mitigate | Ship3DView ordering, payload-only adapters | closed |
| T-39-28 | Tampering | GM callbacks on stale bundle | high | mitigate | mapMutationProps empty unless current | closed |
| T-39-29 | Info Disclosure | GM overlay source | low | accept | GM console only | closed (accepted) |
| T-39-30 | Tampering | RoomLabelLayer names | high | mitigate | text child | closed |
| T-39-31 | Elev. of Privilege | ScenePicker on player | high | mitigate | allowDoorPick gate | closed |
| T-39-32 | Elev. of Privilege | selectionStore/overlay UI | high | mitigate | callback-gated | closed |
| T-39-33 | Info Disclosure | canvas kept with nothing revealed | medium | accept | model still has no hidden room | closed (accepted) |
| T-39-34 | Info Disclosure | ship_deck hidden-room POIs (G-1) | high | mitigate | withhold_ship_deck_fog, tests | closed |
| T-39-35 | Info Disclosure | ship-deck vents while hidden | high | mitigate | raw flag, `is True` | closed |
| T-39-36 | Tampering | cached ship deck mutation | medium | mitigate | copy-on-write | closed |
| T-39-37 | Info Disclosure | public map data returns vents/POIs (AR-39-01) | medium | accept | pinned by test, documented in schema | closed (accepted) |
| T-39-38 | Info Disclosure | ship POIs unfogged for another location | low | accept | schema pitfall P11 | closed (accepted) |
| T-39-39 | Integrity | GM BRIDGE ship map mirrors fogged payload | low | accept | schema doc | closed (accepted) |
| T-39-40 | Tampering | hostile vents flag/owner slug | medium | mitigate | fail-closed owner rule | closed |
| T-39-41 | Elev. of Privilege | room pick on player | high | mitigate | roomsAllowed gate (five lines) | closed |
| T-39-42 | Tampering | onRoomToggle on stale bundle | high | mitigate | mapMutationProps | closed |
| T-39-43 | Info Disclosure | accidental reveal | medium | mitigate | isTap, button-only toggle | closed |
| T-39-44 | Tampering | RoomCard name | high | mitigate | text child | closed |
| T-39-45 | Info Disclosure | hidden data via picker/overlay | medium | mitigate | roomsAllowed gating | closed |
| T-39-46 | DoS | room pick maths | low | mitigate | finite/parallel checks | closed |
| T-39-47 | Info Disclosure | overlay retention past fall | high | mitigate | overlayModel.ts retention rules | closed |
| T-39-48 | Info Disclosure | retained doors past fall | high | mitigate | sceneController/buildEncounterContent | closed |
| T-39-49 | DoS | remembered doors/overlay/draw budget | low | mitigate | cleared on dispose/deck change | closed |
| T-39-50 | Info Disclosure | tapping retained POI during fall | low | accept | card closes when POI leaves drawn set | closed (accepted) |
| T-39-SC (x18) | Tampering | dependency installs | high | mitigate | no dependency file changed in Phase 39 | closed |

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-35-01 (carried) | T-39-05, T-39-06 | Player `current_deck` and public map API carry hidden-room geometry, detail linework, doors, room names; fog is client-side | Plan-time register | per plans |
| AR-39-01 | T-39-37 | Public `api_encounter_map_data` returns hidden vents/POIs; GM map needs them; pinned by test | Plan 39-16 register | per plan |
| (none) | T-39-38 | Ship POIs unfogged when visibility map belongs to another location | Plan 39-16 register | per plan |
| (none) | T-39-39 | GM BRIDGE-tab ship map mirrors fogged view | Plan 39-16 register | per plan |
| (none) | T-39-18, T-39-29, T-39-33, T-39-50 | View-only state; GM-only data; canvas stays mounted; retained POI tappable during fall | Plan-time register | per plans |

Observations (non-blocking): hidden-room doors/names also ride the player payload (same AR-35-01 channel); AR-36-06 means a malformed GM visibility POST fails open (GM-authenticated, pre-existing); details.ts/vents.ts warn per skipped entry rather than once.

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-09 | 68 | 68 | 0 | gsd-security-auditor |

## Sign-Off

- [x] All threats have a disposition
- [x] Accepted risks documented
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set

**Approval:** verified 2026-12-09
