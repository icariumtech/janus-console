---
phase: "35"
slug: "stacked-deck-view-with-animated-transitions"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-11-15"
---

# Phase 35 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Server → player terminal (SSE / active-view payload) | `location_data.map` built by `core/payload_builder.py` for read-only player clients | Deck geometry: `adjacent_decks` ghosts, `colliding_room_ids`, `deck_hulls` — must never carry hidden-room data (GM-only) |
| Public deckplan endpoints (`/api/encounter-map/<slug>/`, `/all-decks/`) | Unauthenticated reads used by the GM listing | Full deck geometry incl. hidden rooms (pre-existing, D-17 deferral) |
| Renderer ghost layers → GM state | Ghost decks drawn under/over the active deck in the GM console | Pointer input; ghosts must be inert so no click mutates GM state |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-35-01 | Information Disclosure | `adjacent_decks` hidden-room geometry | high | mitigate | `build_adjacent_decks` drops rooms with visibility `False` (`core/encounter_utils.py`); payload tests | closed |
| T-35-02 | Information Disclosure | Unlisted authored keys in ghost data | high | mitigate | Explicit key-copy allowlist in `build_adjacent_decks`; probe-key tests | closed |
| T-35-03 | Information Disclosure | Pre-existing full-geometry channels (D-17) | high | accept | See Accepted Risks AR-35-01 | closed |
| T-35-04 | Denial of Service | Payload growth per SSE tick | low | mitigate | Neighbour radius capped at 2; allowlist strips large fields | closed |
| T-35-05 | Tampering | Ghost click-through changing GM state | medium | mitigate | `renderer/GhostDeckLayer.tsx` `pointerEvents="none"`, no handlers; ghostDecks test | closed |
| T-35-06 | Information Disclosure | Room-id collision across decks | medium | mitigate | Demeter rename, `test_room_ids_unique_across_decks`, D-22 colliding-id drop on both paths | closed |
| T-35-07 | Information Disclosure | Live data dir not yet renamed | medium | accept | See Accepted Risks AR-35-02 | closed |
| T-35-08 | Information Disclosure | Hidden rooms of previous active deck as ghost | high | mitigate | `GhostDeckLayer` gates rooms on `isRoomVisible` for non-GM | closed |
| T-35-09 | Tampering | Drag spanning a deck change | medium | mitigate | `buildViewKey` includes deck id; Token/Poi layers cancel drag | closed |
| T-35-10 | Information Disclosure | `rotation`/`unit_size`/`hull` on all-decks response | low | accept | See Accepted Risks AR-35-03 | closed |
| T-35-11 | Denial of Service | Leaked GSAP timelines / stuck opacity | low | mitigate | Timelines killed on each request (`useDeckStackMotion.ts`, `useOrientationTransition.ts`); fadeIn clears opacity | closed |
| T-35-12 | Elevation of Privilege / Tampering | Active deck non-interactive or ghost interactive | medium | mitigate | stackLayers interactivity test (`onRoomClick` reaches active deck only) | closed |
| T-35-13 | Information Disclosure | Hidden rooms on exiting ghost | high | mitigate | Exiting deck drawn by `GhostDeckLayer` + `dropCollidingRooms`; Tests 4/4b | closed |
| T-35-14 | Information Disclosure | `colliding_room_ids` wire list | low | mitigate | `wire_colliding_room_ids`: ids only, window-limited, hidden ids omitted; Test E | closed |
| T-35-15 | Denial of Service | `dropCollidingRooms` on non-list rooms | medium | mitigate | `Array.isArray(deck.rooms)` guard; Test 4c | closed |
| T-35-16 | Denial of Service | `tokenTouchActive` left set on unmount | low | mitigate | TokenLayer unmount cleanup clears the lock; dragCancel suite | closed |
| T-35-17 | Information Disclosure | Non-list-rooms deck skips D-22 drop | low | accept | See Accepted Risks AR-35-04 | closed |
| T-35-18 | Denial of Service | Non-finite input to `verticalClearance` / `computeStackSpacing` | medium | mitigate | `isFinite` filters, sanitised unit/rotation, fixed-step fallback (`geometry/deckStack.ts`); unit tests | closed |
| T-35-19 | Information Disclosure | Room-outline step fallback leaking hidden-room size | medium | mitigate | `isRoomIncluded` predicate (GM or visible, colliding dropped); hull path reads no rooms; R2/R3 | closed |
| T-35-20 | Denial of Service | Unbounded svg box from huge/malformed hull | medium | mitigate | `STACK_MARGIN_MULTIPLIER_MAX = 12`, finite guards, iso-with-ghosts only; W3 | closed |
| T-35-21 | Information Disclosure | `deck_hulls` carrying hidden-room / authored data | high | mitigate | `DECK_HULL_ENTRY_KEYS` allowlist + `ghost_hull`; `build_deck_hulls` never reads `rooms`; DeckHullsPayloadTests (a)-(c). Hull outlines of off-window decks accepted by user (35-UAT.md) | closed |
| T-35-22 | Denial of Service | `build_deck_hulls` raising in broadcast path | medium | mitigate | `except (KeyError, TypeError, AttributeError, ValueError)` → WARNING + `[]`; error-path tests | closed |
| T-35-SC | Tampering | npm/pip installs | high | mitigate | No dependency changes in phase 35 (`package.json`, `pnpm-lock.yaml`, `requirements.txt` unchanged) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-35-01 | T-35-03 | Pre-existing channels (`current_deck`, `ship_deck_all_decks`, public encounter-map endpoints) already send hidden-room geometry; locked decision D-17 defers it. Phase 35 adds no new exposure beyond them. Backlog item recorded in 35-01-SUMMARY. | GM (D-17, plan-time) | 2026-10-21 |
| AR-35-02 | T-35-07 | Live data dir on icarium needs the Demeter room-id rename by hand; the D-22 colliding-id drop protects in the meantime. Manual follow-up in 35-02-SUMMARY. | GM (plan-time) | 2026-10-21 |
| AR-35-03 | T-35-10 | `rotation`, `unit_size`, `hull` are decorative and already derivable from the same response and the public manifest hull. | GM (plan-time) | 2026-10-21 |
| AR-35-04 | T-35-17 | A deck whose `rooms` is not a list renders zero rooms, so there is nothing to leak. | GM (plan-time) | 2026-10-21 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-11-15 | 23 | 23 | 0 | secure-phase (L1 grep verification, orchestrator) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-11-15
