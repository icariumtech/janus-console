# Phase 43 deferred items

## From plan 43-04 (deckplan splicer)

- **cronus uses YAML anchors and aliases.** `data/ships/cronus/deckplan.yaml` defines `&id001` (line 101) and `&id002` (line 106) and reuses them as `*id001` and `*id002` on the three lower decks (lines 367, 372, 711, 716, 955, 960). Assumption A4d of plan 43-04 said no real ship uses them, so `deckplan_splice.py` refuses the file (`snapshot cronus` exits 2). Round-tripping cronus through Blender needs those aliases written out as literal rects first (one authored-data change; the content is unchanged). Not done in 43-04 because the file is outside that plan's `files_modified`. Decide: a one-off de-alias commit, or handle in a later plan.
- **Adding or removing a whole hole loop of a polygon room**: done in plan 43-14 (hole lists align by loop equivalence; a removed hole keeps its comments). Still refused: a flow holes list that holds a comment, and a room written as one flow mapping.
