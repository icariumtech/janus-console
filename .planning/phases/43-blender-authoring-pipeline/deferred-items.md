# Phase 43 deferred items

## From plan 43-04 (deckplan splicer)

- **cronus uses YAML anchors and aliases.** `data/ships/cronus/deckplan.yaml` defines `&id001` (line 101) and `&id002` (line 106) and reuses them as `*id001` and `*id002` on the three lower decks (lines 367, 372, 711, 716, 955, 960). Assumption A4d of plan 43-04 said no real ship uses them, so `deckplan_splice.py` refuses the file (`snapshot cronus` exits 2). Round-tripping cronus through Blender needs those aliases written out as literal rects first (one authored-data change; the content is unchanged). Not done in 43-04 because the file is outside that plan's `files_modified`. Decide: a one-off de-alias commit, or handle in a later plan.
- **Adding or removing a whole hole loop of a polygon room**: done in plan 43-14 (hole lists align by loop equivalence; a removed hole keeps its comments). Still refused: a flow holes list that holds a comment, and a room written as one flow mapping.

## From plan 43-13 (ship.sh import and check)

- **Stale `ship.sh build` references outside this plan's files**: `tools/blender/README.md` (lines 19 and 51), `tools/blender/holo_lib.py` (docstring line 3) and `docs/runbooks/convert-doors.md` (line 58) still name the retired `build` command; `core/tests/test_model_settings.py` quotes it in a schema-doc probe string. The README belongs to plan 43-10; the runbook line and the docstring can follow with it.
- **The committed Blender fixtures put their doors off their walls.** The real door normalizer (`normalizeDoorsLenient`) drops every door of `deckplan_two_deck.yaml` and `deckplan_rot90.yaml`, so the real `ship.sh import` refuses those two ships (the importer sees snapshot door ids that are not in the normalised ship). The importer tests keep them on purpose (the default `scene_fixture.build_scene_json` keeps every authored door); the `ship.sh` tests use a small purpose-built ship instead.

## From plan 43-10 (real ships)

- **Resolved in 43-10:** the cronus anchors and aliases (written out as literal rects, fingerprint unchanged) and the stale `ship.sh build` mentions in `tools/blender/README.md`, `tools/blender/holo_lib.py` and `docs/runbooks/convert-doors.md`. Still naming it: `core/tests/test_model_settings.py` (a schema-doc probe string only).
- **The deployed data directory (icarium) may still have the cronus aliases.** The splicer refuses a deckplan with anchors or aliases; a GM who copies the live `deckplan.yaml` for import must write them out first (the README refusal table lists the message).
- **The first import does not cross-check snapshot ids against the normalised ship**, while re-import and `check` do (a first import with an id mismatch builds and only the next command refuses). Doors the app drops are now skipped on purpose; any other mismatch is still caught only on the second command.
- **Committed `model.glb` files are not regenerated** (assumption A21); Phase 44 regenerates them when the app consumes the new glb.
