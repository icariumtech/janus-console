# Phase 43 Discussion Log

Areas: write-back mechanism, re-import conflicts, ship.blend storage, profile hull/failure rules (plus glb contents, raised during discussion).

- Write-back: Python text splice (chosen) vs Node yaml patch vs ruamel. 
- Conflicts: YAML wins and report overwrites (chosen) vs ask per object vs Blender wins.
- Storage: user delegated; constraint that everything in git must be testable. Claude chose gitignored `data/ships/<slug>/ship.blend` with on-the-fly fixtures.
- Hull too small: refuse with error (chosen) vs grow and warn.
- glb contents: hull and props only (chosen) vs everything as in prototype.
- Clarified: model.yaml is read by the app only for deck_spacing/accents; Blender-only otherwise. Decks-created-in-Blender is deferred (BLND-F1).
