# Phase 36: Ladder and Elevator Shafts in Stacked Deck View - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-11-21
**Phase:** 36-ladder-and-elevator-shafts-in-stacked-deck-view
**Areas discussed:** Shaft matching, Which links draw, Shaft look, Fog & motion
**Todo folded:** Teach janus-skills to author deckplan default_view and deck rotation (previously kept separate in Phase 35)

---

## Shaft matching

| Option | Description | Selected |
|--------|-------------|----------|
| Icon + position | Same kind within ~1 cell = one shaft; prototype; no schema change | |
| Explicit shaft id | New optional POI field ties POIs across decks | ✓ |
| Position, id overrides | Position by default; optional id forces/breaks links | |

| Option (misaligned linked stops) | Description | Selected |
|--------|-------------|----------|
| Straight from lower deck | Vertical column at one end's position | |
| Connect actual points | Slanted column shows the mismatch | |
| Skip + warn | >~1 cell apart doesn't draw; data check flags it | ✓ |

| Option (id on decks 1 and 3, not 2) | Description | Selected |
|--------|-------------|----------|
| Pass through deck 2 | One continuous column | ✓ |
| Only adjacent links | Draws nothing unless deck 2 has it | |
| Pass through, mark it | Continuous with a 'no stop' marker | |

| Option (which POIs / kind) | Description | Selected |
|--------|-------------|----------|
| Ladder/elevator icons only | Icon sets kind; elsewhere ignored + flagged; mixed kinds warn | ✓ |
| Any POI, kind from icon | Ramps, ducts etc. get a neutral style | |
| Explicit kind field | `shaft_kind:` independent of icon | |

---

## Which links draw

| Option | Description | Selected |
|--------|-------------|----------|
| Every visible segment | All shafts in the stack incl. ghost↔ghost | |
| Touching active deck only | Prototype behavior | |
| Active emphasized, rest faint | All segments; active full, ghost↔ghost faint | ✓ |

| Option (crossing active deck art) | Description | Selected |
|--------|-------------|----------|
| Shaft draws on top | ShaftLayer above active deck, both directions | ✓ |
| Depth-correct occlusion | Floor hides columns behind it | |
| On top, dimmed where crossing | Reduced opacity over the active hull | |

| Option (past the ±2 window) | Description | Selected |
|--------|-------------|----------|
| Clip at outermost deck | Stop at furthest drawn deck | ✓ |
| Fade-out stub | Tapering hint beyond | |
| Don't draw it | Only fully visible shafts | |

| Option (interaction) | Description | Selected |
|--------|-------------|----------|
| Inert | Purely visual, like ghost decks | ✓ |
| Tooltip only | 'Ladder → Deck B' on hover/tap | |

---

## Shaft look

| Option | Description | Selected |
|--------|-------------|----------|
| Translucent column + caps | ~30% fill, solid iso diamond caps (prototype) | ✓ |
| Line art (rails/cable) | Rails + rungs / guide lines | |
| Dashed outline column | Outline-only, dashed edges | |

| Option (ladder vs elevator) | Description | Selected |
|--------|-------------|----------|
| Colour: amber/teal | amberBright / tealBright, same shape | ✓ |
| Colour + width | Plus wider elevator column | |
| One colour, shape differs | Neutral colour, width by kind | |

| Option (ghost-deck ends) | Description | Selected |
|--------|-------------|----------|
| Cap only | Ghosts keep no POI icons (35 D-03) | ✓ |
| Faded icon at each end | Shaft-only exception to D-03 | |

| Option (pass-through marking) | Description | Selected |
|--------|-------------|----------|
| Nothing at deck 2 | Unbroken column, caps at real stops | ✓ |
| Hollow cap at deck 2 | Outline diamond at the crossing | |

---

## Fog & motion

| Option (player, stop in hidden room) | Description | Selected |
|--------|-------------|----------|
| Drop hidden stops | Server never sends them; draw between revealed stops; GM sees all | ✓ |
| Show shaft, hide endpoint | Column reaches hidden deck, no cap | |
| Whole shaft hidden | Any hidden stop hides the shaft | |

| Option (700ms slide) | Description | Selected |
|--------|-------------|----------|
| Ride the stack | Stretch/move with planes; emphasis cross-fades; reduced motion = cut | ✓ |
| Fade out, redraw after | Fade during slide | |
| Hide until settled | Vanish, reappear after | |

| Option (top-down) | Description | Selected |
|--------|-------------|----------|
| Nothing | Iso-only feature | ✓ |
| Small up/down badge | ▲/▼ on shaft POIs | |

| Option (data problem reporting) | Description | Selected |
|--------|-------------|----------|
| Repo test + server log | Regression test + loader warning | |
| Also in map editor | Plus warning in deckplan editor | ✓ |
| Repo test only | Live data fails silently | |

---

## Claude's Discretion

- Misalignment tolerance, column width, cap size, full/faint opacities (UAT-tuned)
- Typed `GhostDeck.poi` shape and the player field allowlist
- GM-path delivery of ghost POIs; pure shaft geometry module
- Editor warning surface and `shaft` field input
- Whether repo deckplans get authored shafts for UAT

## Deferred Ideas

- Shaft tooltips / tap-to-switch
- Top-down up/down badges
- Depth-correct occlusion
- Pre-existing player hidden-room exposure (Phase 35 D-17 backlog)
