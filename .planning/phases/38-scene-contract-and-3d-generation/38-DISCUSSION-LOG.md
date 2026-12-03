# Phase 38: Scene Contract and 3D Generation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-02
**Phase:** 38-scene-contract-and-3d-generation
**Areas discussed:** Deck rotation vs hull, Profile vs edited deckplan, Default hull look, Where you'll see it

The discussion was restarted once. The user asked for background (which file is the source of truth, when decks could end up outside the hull or rotated differently from it) before answering. Claude explained the two map tiers, the authority split (deckplan.yaml = gameplay, model.yaml = build settings, model.glb = looks), and that a mismatch only arises from a hand-traced `hull_profile` going stale after deckplan edits.

---

## Deck rotation vs hull

| Option | Description | Selected |
|--------|-------------|----------|
| Rotate whole ship | One rotation at the ship root, hull turns with decks | ✓ (user: "Why is this even a question?" — confirmed "That is what I meant") |
| Rotate decks only | Hull stays put | |
| Ignore in 3D | Camera handles orientation | |

| Mixed rotations | | |
|---|---|---|
| Reject only with hull_profile | | |
| Always reject | | ✓ |
| Always allow | | |

| Blender adopts rule | | |
|---|---|---|
| Phase 43 | | ✓ |
| This phase | | |

## Profile vs edited deckplan

| Option | Description | Selected |
|--------|-------------|----------|
| Grow + tell GM | Blender behaviour plus GM note | |
| Grow quietly | Exact Blender behaviour | |
| Refuse | No profile hull, GM error | ✓ |

Parity: "Same shape, tested" ✓ over "Looks right by eye".
On refuse: "Fault screen" ✓ (over default hull + GM error / no hull + GM error).
Cronus relying on grow: "Fix cronus's model.yaml" ✓.
Blender also refuse? User asked instead: "what is blender doing if the model.yml has to match… what is blender needed for if we are going to be generating a 3d hull from the model.yml file". Claude explained that Blender is for hand-shaped hulls and props, and that the traced profile is only Blender's starter block.

| Browser profile hull (GEN-03) | | |
|---|---|---|
| B. Drop it (browser makes default hull only) | | ✓ |
| A. Keep middle tier | | |

→ The earlier answers in this area became input for Phase 43.

## Default hull look

| Option | Description | Selected |
|--------|-------------|----------|
| Stacked deck shells | Per-deck outline walls, floor to next deck | ✓ |
| One solid prism | Union footprint, one block | |
| Lofted body | Smooth blend between decks | |

Caps: "Walls + faint caps" ✓ (over walls only / closed and hidden in top-down).

## Where you'll see it

The first wording ("show the generator") confused the user, so Claude re-explained the glb version vs the browser-built version.
User: "There should no longer be a 3d toggle. All maps are always in 3d space."

| Option | Description | Selected |
|--------|-------------|----------|
| End goal; dev-only switch meanwhile | GM toggle removed; 2D for live play until Phase 47 | ✓ |
| Keep roadmap as-is | GM toggle until 47 | |
| 3D only from now on | Drop 2D now | |

Which one when a glb exists: "Blender model" ✓ (over browser-built everywhere / Blender + compare flag).

Plan-doc update: "Yes, update them" ✓.

## Claude's Discretion

- Dev switch mechanism; fate of the `encounter_hologram` wire field; no-hull-polygon maps get no hull; `deck_spacing` payload shape and 3.2 default; cap opacity and edge treatment; plan order.

## Deferred Ideas

- Profile-hull rules (refuse, fault screen, fix cronus, shape test, engines vs nacelles) → Phase 43.
- Compare view → not wanted; Phase 44 merges.
- janus-skills default_view todo → stays deferred.
