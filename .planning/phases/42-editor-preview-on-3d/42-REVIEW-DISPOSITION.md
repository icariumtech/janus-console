---
phase: 42-editor-preview-on-3d
review: 42-REVIEW.md
---

# Phase 42 review disposition

| Finding | Severity | Location | Disposition |
|---------|----------|----------|-------------|
| CR-01 | critical | deckplanYamlEdits.ts 489-494, 574-579 (cross-room POI move rebuilds POI from five fields; quoting, comma ids, dropped description/shaft, name renamed label) | open |
| CR-02 | critical | deckplanYamlEdits.ts 434-437, 474, 577 (delete of a multi-line block POI removes only its first line) | open |
| CR-03 | critical | deckplanYamlEdits.ts 469-474, 519 (whole-line deletes: flow-style room loses the room; shared line deletes siblings; room-level add mis-indents flow rooms) | open |
| CR-04 | critical | deckplanYamlEdits.ts 496-498, 511-529 (add POI to a room with empty `poi:` inserts a duplicate key) | open |
| WR-01 | warning | DeckplanPreviewPane.tsx 193, 242-250 (debounced parse captures stale deck id; a deck switch within 200 ms reverts preview) | open |
| WR-02 | warning | deckplanYamlEdits.ts 169-175 (same-room move rewrites whole position map, dropping unknown keys; no finiteness guard) | open |
| IN-01 | info | EditorInteractionLayer.tsx 490, 785; dragLock.ts 36-44 (unowned drag-lock boolean) | open |
| IN-02 | info | deckplanYamlEdits.ts 97-122 vs 387-419 (duplicate POI ids) | open |
| IN-03 | info | DeckplanPreviewPane.tsx 299-308 (door drop validated on last good parse, written to live buffer) | open |
| IN-04 | info | editorDrag.ts 33-41, 137, 167 (unused exports) | open |
