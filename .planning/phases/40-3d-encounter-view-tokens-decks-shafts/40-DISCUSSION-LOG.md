# Phase 40: 3D Encounter View (Tokens, Decks, Shafts) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-09
**Phase:** 40-3D Encounter View (Tokens, Decks, Shafts)
**Areas discussed:** Token interaction, Token look + popup, Deck switch + ghosts, Shafts + reconnect

---

## Token interaction

| Question | Options | Selected |
|----------|---------|----------|
| Move model | Drag with snap / Click-to-move / Both | Drag with snap |
| Drop rules | Any cell inside a room / Any cell / Revealed rooms only | Any cell inside a room |
| New token placement | Drop onto the map / Palette drag / Room centre then drag | Drop onto the map |
| Drag in orbit | Same as top-down / Top-down only | Same as top-down |

## Token look + popup

| Question | Options | Selected |
|----------|---------|----------|
| Token look | Standing disc with portrait / Flat disc / Extruded pawn | Flat disc on the floor |
| Popup + status | Floating card / Screen overlay | Floating card |
| Player token fog | Revealed rooms only / All tokens | Revealed rooms only |

**Notes:** Flat disc chosen over the recommended standing portrait; orbit legibility flagged as a risk.

## Deck switch + ghosts

| Question | Options | Selected |
|----------|---------|----------|
| Switch animation | Camera focus + crossfade / Keep 0.7 s slide | Camera focus + crossfade (later refined, see below) |
| Ghost scope | Above/below / Every deck | **Neither: "in 3d the decks don't need to show up as ghosts. Just show the currently selected deck."** |
| Ghost look | Outline + floors / Outline only | **"Again, we don't need to show the unselected decks."** |
| Shafts with one deck | Stub column + label / Flat icon / Ghosts near shafts | Stub column + destination label |
| Transition without stack | Crossfade / Instant cut / Rooms collapse then rise | Crossfade old to new deck |

**Notes:** User removed ghost decks from scope; amends VIEW-07 and success criterion 3.

## Shafts + reconnect

| Question | Options | Selected |
|----------|---------|----------|
| Reconnect restore | Shared state only / Also local camera pose | Also restore local camera pose |

## Claude's Discretion

Disc size/art, crossfade easing, shaft stub height and marker art, card attachment technique, snap-back animation, camera-pose storage key and staleness rule.

## Deferred Ideas

- Ghost or stacked decks in 3D.
- Standee or pawn tokens.
