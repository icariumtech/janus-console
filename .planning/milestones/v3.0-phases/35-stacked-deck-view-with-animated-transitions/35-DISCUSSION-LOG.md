# Phase 35: Stacked Deck View with Animated Transitions - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-10-21
**Phase:** 35-stacked-deck-view-with-animated-transitions
**Areas discussed:** Ghost deck look, Fog-of-war on ghosts, Deck-switch animation, Alignment & performance

---

## Todo cross-reference

| Option | Description | Selected |
|--------|-------------|----------|
| Keep separate | Separate repo, small skills edit; do as a quick task | ✓ |
| Fold into 35 | Phase 35 also updates janus-skills deckplan skills | |

**User's choice:** At first: "Lets commit and merge phase 34 into main first" (done via PR #2, merged 2026-10-21). After the merge: Keep separate.

---

## Ghost deck look

| Option | Description | Selected |
|--------|-------------|----------|
| All decks | Every deck above/below at its level | |
| Adjacent only | Only the deck directly above and below | ✓ (refined) |
| You decide | Claude picks, e.g. all with a cap | |

| Option | Description | Selected |
|--------|-------------|----------|
| Rooms + walls, no markers | Floors/walls/hull faint; no doors, POIs, tokens, labels, vents | ✓ |
| Outline only | Hull + room outlines as thin wireframe | |
| Everything, faded | Full render at reduced opacity | |

| Option | Description | Selected |
|--------|-------------|----------|
| Faint (~20–25%) | Clearly secondary | |
| Medium (~35–40%) | Readable as layout reference | |
| Falloff by distance | Nearer decks stronger, farther fainter | ✓ |

Clarification (adjacent-only conflicts with falloff):

| Option | Description | Selected |
|--------|-------------|----------|
| Above vs below differ | Above fainter than below or vice versa | |
| Same faint level | Single opacity for both ghosts | |
| Show 2 levels + falloff | Up to 2 decks each way, second level fainter | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| Fixed, fits the screen | Constant gap; ghosts may overlap active a little | |
| Wide, no overlap | Gap = projected deck height; fit zooms out | |
| You decide | Claude tunes in implementation/UAT | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| Shared hull once | Silhouette on active deck only | |
| Hull on every deck | Each ghost repeats faded silhouette (stacked slabs) | ✓ |
| No hull on ghosts | Rooms and walls only | |

| Option | Description | Selected |
|--------|-------------|----------|
| Active deck only | Fit/RESET VIEW frame active deck as today | ✓ |
| Whole stack | Fit includes adjacent ghosts | |

---

## Fog-of-war on ghosts

| Option | Description | Selected |
|--------|-------------|----------|
| Revealed rooms only | Same rule as active deck; no layout leak; hull still shows | ✓ |
| Hull only until visited | Hull until any room on the deck is revealed | |
| Full layout, faded | Fog only on the active deck | |

| Option | Description | Selected |
|--------|-------------|----------|
| Same as active deck | GM sees hidden rooms dimmed, at ghost opacity | ✓ |
| Mirror players | GM ghosts show revealed-only | |

| Option | Description | Selected |
|--------|-------------|----------|
| No, symmetric | Above and below follow the same rules | |
| You decide | Claude keeps it symmetric unless research finds a reason | ✓ |

---

## Deck-switch animation

| Option | Description | Selected |
|--------|-------------|----------|
| Stack slides | Whole stack shifts; new deck lands in active slot | ✓ |
| Camera moves | Decks fixed; view pans to new deck | |

| Option | Description | Selected |
|--------|-------------|----------|
| Quick ~400ms | Snappy | |
| Medium ~700ms | Clearly shows relative motion | ✓ |
| Cinematic ~1s+ | Dramatic, noticeable if frequent | |

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, same animation | Players and GM see identical transition | ✓ |
| GM only | Players cut | |

| Option | Description | Selected |
|--------|-------------|----------|
| Quick fade | Like the Phase 34 rotation fade | ✓ |
| Instant cut | As today | |
| Slide | Vertical slide mirroring iso | |

---

## Alignment & performance

| Option | Description | Selected |
|--------|-------------|----------|
| Shared grid, no schema change | Stack as drawn; fix misalignment in the drawing | ✓ |
| Optional per-deck offset | `stack_offset: [x, y]`; schema change | |
| Offset + elevation | Also per-deck `elevation`; biggest schema change | |

| Option | Description | Selected |
|--------|-------------|----------|
| Same everywhere, verify in UAT | Full stack on all devices; fallback only if slow | ✓ |
| Reduce on small screens | 1 level + fade below a breakpoint | |
| Respect reduced motion only | No device-based change | |

| Option | Description | Selected |
|--------|-------------|----------|
| No, ghosts inert | Only active deck takes input | ✓ |
| Yes, GM only | Tap ghost to switch | |

---

## Claude's Discretion

- Vertical spacing between stacked decks
- Exact ghost opacity values (±1, ±2)
- Above-vs-below fog asymmetry (default symmetric)
- Adjacent-deck payload/data-loading shape (subject to no-leak rule)

## Deferred Ideas

- Clickable ghost decks for the GM
- Per-deck `stack_offset` / `elevation` schema fields
- Reduced stack/animation mode for small screens
