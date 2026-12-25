# Phase 37: Fixed-Position Doors - Pattern Map

**Mapped:** 2026-12-01
**Files analyzed:** 15 (new or modified)
**Analogs found:** 13 / 15

All analog paths below were checked with `git ls-files` and are tracked source (not gitignored mirrors).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `core/door_contract.py` (NEW) | utility (constant + validator) | transform | `core/encounter_state.py:56` (`VALID_DOOR_STATUSES`) | role-match |
| `core/door_convert.py` (NEW) | utility (text patch + geometry) | batch / file-I/O | `core/views/gm_data_files.py:78` (`safe_write_yaml`) for write; geometry has no Python analog | partial |
| `core/management/commands/convert_doors.py` (NEW) | command | batch | `core/management/commands/sync_campaign_data.py` | exact |
| `core/views/gm_data_files.py` (MODIFY) | controller (PUT/PATCH/append) | request-response | itself, `safe_write_yaml` at L78, PUT at L240 | exact |
| `core/views/gm_data_mapedit.py` (MODIFY) | controller (map edit) | request-response | itself, `_DOOR_STATUS_ENUM` L27, `_derive_door_id` L53, write at L341 | exact |
| `core/encounter_state.py` (MODIFY) | service | CRUD | itself, `set_door_status` L58 | exact |
| `core/tests/test_gm_api.py`, `core/tests/test_encounter_state.py` (MODIFY) | test | request-response | existing tests (derived-id fixtures at ~L369-525) | exact |
| `core/tests/test_door_convert.py`, `core/tests/test_door_contract.py` (NEW) | test | batch | `core/tests/test_gm_api.py` (Django TestCase) | role-match |
| `src/components/domain/encounter/doors/doorNormalizer.ts` (MODIFY) | utility | transform | itself; `deriveId` L683-692 | exact |
| `src/components/domain/encounter/doors/doorValidator.ts` (NEW) | utility | transform | `doorNormalizer.ts` `normalizeDoor` | role-match |
| `src/components/domain/encounter/EncounterMapRenderer.tsx` (MODIFY) | component | request-response | itself, door block L612-640 | exact |
| `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (MODIFY) | component | event-driven | itself + `ShaftWarningStrip` / `shaftWarnings.ts` | exact |
| `src/components/domain/hologram/hologramStyle.ts` (MODIFY) | utility | transform | itself, `DOOR_ALERT_STATUSES` L46 | exact |
| `src/types/encounterMap.ts` (MODIFY) | config (types) | n/a | itself, `DoorStatus` L67, `AuthoredDoorRel` | exact |
| `tools/svg_to_map.py` (MODIFY) | utility (converter) | transform | itself, `_build_doors` L813-871, emission L1170-1192 | exact |
| `tools/blender/export_ship.py` (MODIFY) | tooling | batch | itself, `DOOR_STATUSES` L38 | exact |
| `docs/schemas/schema-encounters.md` (MODIFY) | docs | n/a | itself, door table ~L170, status ~L196 | exact |
| `../janus-skills/skills/janus-import-deckplan/SKILL.md`, `janus-add-ship/SKILL.md`, `janus-player-ship/SKILL.md` (MODIFY) | docs | n/a | themselves | exact |

Note on research corrections: the three janus-skills files contain no `along:` YAML syntax (only prose). Their DOOR-05 work is to describe the id and position output of `svg_to_map.py`. Cronus has 83 doors (82 along), not 92.

## Pattern Assignments

### `core/management/commands/convert_doors.py` (command, batch)

**Analog:** `core/management/commands/sync_campaign_data.py`

**Skeleton** (lines 1-30):
```python
"""
Management command to sync campaign data from filesystem to database.

Usage:
    python manage.py sync_campaign_data
    python manage.py sync_campaign_data --location research_base_alpha
"""
from django.core.management.base import BaseCommand
from core.data_loader import get_loader


class Command(BaseCommand):
    help = 'Sync campaign data from filesystem to database'

    def add_arguments(self, parser):
        parser.add_argument('--location', type=str, help='Sync only a specific location (slug)')
        parser.add_argument('--clear', action='store_true', help='Clear all existing campaign data before syncing')
```

Apply: add `parser.add_argument('--dry-run', action='store_true', help=...)`. Put all logic in `core/door_convert.py` (Django-free, testable) and keep `handle()` thin: print counts, call the converter, call the ActiveView key migration. Do not use `yaml.dump` (D-14).

### `core/views/gm_data_files.py` (controller, request-response)

**Analog:** itself. The chokepoint is `safe_write_yaml`, and PUT is the reference error mapping.

**Chokepoint** (lines 78-100):
```python
def safe_write_yaml(file_path: Path, content: str) -> None:
    """Write text content atomically to file_path. ..."""
    suffix = file_path.suffix.lower()
    if suffix not in _ALLOWED_WRITE_EXTENSIONS:
        raise ValueError(f"Only .yaml, .yml, and .md files are allowed; got: {file_path.name!r}")

    if suffix in ('.yaml', '.yml'):
        yaml.safe_load(content)  # raises yaml.YAMLError on invalid content
    else:
        _validate_markdown_frontmatter(content)
```
Apply: after `yaml.safe_load`, for `deckplan.yaml` paths call `door_contract.structural_errors(...)`. Raise a new `DoorStructureError(ValueError)` carrying the list of messages. Do not hard-code path checks in the callers (research Pattern 1).

**PUT error mapping** (lines 247-251):
```python
        try:
            safe_write_yaml(target, content)
        except yaml.YAMLError as e:
            return JsonResponse({'error': 'Invalid YAML', 'detail': str(e)}, status=400)
        except ValueError as e:
            return JsonResponse({'error': str(e)}, status=400)
```
Apply: catch `DoorStructureError` first and return 400 with the door-naming message. PATCH (L290-293), list-append (~L432) and map-edit (gm_data_mapedit.py:341-344) currently collapse `ValueError` into a 500 "Could not write file". Each needs the same `DoorStructureError` branch (Pitfall 5).

### `core/views/gm_data_mapedit.py` (controller, request-response)

**Analog:** itself.

**Enum to remove BROKEN from** (lines 26-28):
```python
_DOOR_STATUS_ENUM = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED', 'BROKEN'}
_DOOR_TYPE_ENUM = {'standard', 'blast_door', 'airlock', 'emergency', 'open'}
```
Apply: `_DOOR_STATUS_ENUM` is replaced by `door_contract.DOOR_STATUSES`. Delete `_derive_door_id` (L53-66) per D-03. Update the protection message at L272-276 that says ids are derived from room ids (Pitfall 8). Validate the merged data before the `yaml.dump` at L340.

### `core/encounter_state.py` (service, CRUD)

**Analog:** itself.

**Current status constant and refusal** (lines 56-64):
```python
VALID_DOOR_STATUSES = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}


def set_door_status(connection_id: str, door_status: str) -> dict:
    """Set a door's runtime status. Raises ValueError for unrecognized statuses."""
    if door_status not in VALID_DOOR_STATUSES:
        raise ValueError(
            f"Invalid door_status '{door_status}'. Must be one of: {', '.join(sorted(VALID_DOOR_STATUSES))}"
        )
```
Apply: `VALID_DOOR_STATUSES = door_contract.DOOR_STATUSES` (keeps the name for importers). The message format stays the same.

### `core/door_contract.py` (utility, transform) — NEW

**Analog:** `core/encounter_state.py:56` for the constant. `core/__init__.py` is empty, so a Django-free module imports cleanly.

Proposed shape (from research, to be kept Django-free):
```python
DOOR_STATUSES = frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'})

def door_label(door: dict) -> str:
    if door.get('id'):
        return str(door['id'])
    return '[' + ', '.join(str(r) for r in door.get('rooms') or []) + ']'

def structural_errors(decks: list[dict]) -> list[str]:
    # along present -> error; position missing -> error; id missing -> error;
    # duplicate id across ALL decks -> error (D-04); status not in DOOR_STATUSES -> error (D-06)
    ...
```

### `src/components/domain/encounter/doors/doorNormalizer.ts` (utility, transform)

**Analog:** itself.

**`deriveId` to delete** (lines 683-692):
```ts
function deriveId(
  authored: AuthoredDoor,
  aId: string,
  bId: string | null,
  index: number,
): string {
  if (authored.id !== undefined && authored.id !== '') return authored.id;
  const second = bId ?? 'exterior';
  return `${aId}__${second}__${index}`;
}
```
Apply: after D-03, `id` is required, so replace with a structural check. The B-pos validation and overlap detection stay (D-11). Status is copied unchanged at ~L567 (Pitfall 9); the structural pass checks it.

### `src/components/domain/encounter/doors/doorValidator.ts` (utility) — NEW

**Analog:** `doorNormalizer.ts` `normalizeDoor` for shape and error style. Export a pure function returning structured errors `{doorLabel, reason}` for: `along` present, missing id, duplicate id, unknown status (5-value `DoorStatus`). Run it before `normalizeDoors` (Pattern 6).

### `src/components/domain/encounter/EncounterMapRenderer.tsx` (component, request-response)

**Analog:** itself, door block at lines 612-640.

**Current lenient path** (abridged):
```tsx
  const canonicalDoors: Door[] = useMemo(() => {
    if (!mapData.rooms || mapData.rooms.length === 0) return [];
    const authored = mapData.doors ?? [];
    if (authored.length === 0) return [];
    try {
      return normalizeDoors(authored, mapData.rooms);
    } catch (err) {
      // Fall back to per-door normalization, dropping bad entries.
      ...
      console.error(`[EncounterMapRenderer] ${authored.length - out.length} door(s) dropped ...`, err);
      return out;
    }
  }, [mapData.rooms, mapData.doors]);
```
Apply: run `doorValidator` first. If it returns structural errors, the component returns a refusal and renders the fault screen (D-08, D-09). The per-door catch remains only for geometry errors (D-11), and its warning is passed up to the GM preview (D-10) instead of `console.error` alone.

### `src/components/gm/views/deckplan/DeckplanPreviewPane.tsx` (component, event-driven)

**Analog:** itself, shaft-warning pattern.

**Existing warning pattern** (lines 22-23, 96, 122-127, 203):
```tsx
import { ShaftWarningStrip } from './ShaftWarningStrip';
import { shaftWarningRows, type ShaftWarningRow } from './shaftWarnings';

const [shaftRows, setShaftRows] = useState<ShaftWarningRow[]>([]);
// Location-wide shaft warnings, recomputed on every good parse; a failed parse leaves them as-is.
setShaftRows(shaftWarningRows(shaftReportFromDoc(parsed).issues, deckNames));
...
<ShaftWarningStrip rows={shaftRows} />
```
Apply: add a door-warning list the same way (state set from the validator and geometry warnings on each parse). Render it in a sibling strip, or reuse `ShaftWarningStrip` styling. Each row names the door id, or its rooms when there is no id (D-10).

### `src/components/domain/hologram/hologramStyle.ts` (utility)

**Analog:** itself, L46:
```ts
const DOOR_ALERT_STATUSES = new Set(['LOCKED', 'SEALED', 'DAMAGED', 'BROKEN']);
```
Apply: remove `'BROKEN'`.

### `src/types/encounterMap.ts` (types)

**Analog:** itself. `DoorStatus` at L67 is already five values (`'OPEN' | 'CLOSED' | 'LOCKED' | 'SEALED' | 'DAMAGED'`). Remove `AuthoredDoorRel` (the `along` form). `InterDeckConnection.status` at L144 omits SEALED and is not a door. Leave it out of the parity list (research Q3).

### `core/views`/`tools` parity test — NEW

**Analog:** the existing `core/tests/test_encounter_state.py` for Python checks and the vitest tests for TS. The parity test reads `tools/blender/export_ship.py` as text (`DOOR_STATUSES = {...}` at L38) and `hologramStyle.ts` (`DOOR_ALERT_STATUSES`, subset check), and compares them with `core/door_contract.py` and `DoorStatus`.

### `tools/blender/export_ship.py` (tooling)

**Analog:** itself, L36-38:
```python
FLAT_TOL = 1e-3
DOOR_TYPES = {'standard', 'airlock', 'blast_door', 'emergency', 'open'}
DOOR_STATUSES = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}
```
Apply: keep the literal (bpy cannot import Django) and let the parity test guard it, or load `core/door_contract.py` by path (`sys.path.insert` pattern already used for `holo_lib`). Already excludes BROKEN, so it becomes a parity check only.

### `tools/svg_to_map.py` (converter)

**Analog:** itself. `_build_doors` at L813-871 emits `along: 0.5` and no ids. Emission at L1170-1192. The existing B-pos rounding is `round(mid[0] * 4) / 4` at L854-855 with no on-wall check.

Apply: (1) emit `position: {x, y, angle}` at the shared-edge midpoint for the single-edge case, using the same helper as the D-16 snap; (2) emit a D-01 id `<room>_door_N` with a per-room counter in the deterministic `ordered_ids` loop (L820-871). Put the snap-if-on-wall helper in one shared place used by `door_convert.py` and `_build_doors` (Pitfall 11). Tests: `tools/test_svg_to_map.py` (not run by CI, Pitfall 16).

### `docs/schemas/schema-encounters.md` (docs)

**Analog:** itself. Door table ~L170, status enum and BROKEN alias note ~L196-198, derived-id wording ~L193, derived-id doc ~L47-49. Remove the `along` row and the BROKEN alias. Rewrite the id line to the D-01 scheme. Edit only this file; do not edit `janus-skills/resources/schema-*.md`.

## Shared Patterns

### Structural error refusal (one definition)
**Source:** `core/door_contract.py` (new), mirrored by `src/components/domain/encounter/doors/doorValidator.ts`
**Apply to:** `safe_write_yaml` callers (PUT, PATCH, list-append, map-edit), `DataLoader` consumers via the renderer, MCP write and edit tools
Error message names the door (id, or rooms when no id) and the reason. Never show door names on the player display (D-09).

### Error surfacing to MCP
**Source:** `mcp_server.py:238-241` (`edit_map_element` surfaces 4xx bodies)
**Apply to:** `write_file` (L107) and `patch_yaml` (L162), which call `raise_for_status()` without reading the body (Pitfall 6).

### Surgical YAML text patch
**Source:** `src/components/gm/views/deckplan/deckplanYamlEdits.ts` (`buildPositionEdit`) for the principle; Python implementation is new in `core/door_convert.py`
**Apply to:** `convert_doors` only. Handle flow style (`- {id: ..., along: 0.5}`, somnus L242) and block style (cronus L110-130). Never `yaml.dump` (D-14).

### Status list drift
**Source of truth:** `core/door_contract.py` `DOOR_STATUSES = {OPEN, CLOSED, LOCKED, SEALED, DAMAGED}`
**Apply to:** `encounter_state.py:56`, `gm_data_mapedit.py:27`, `export_ship.py:38`, `encounterMap.ts:67`, `hologramStyle.ts:46`, `mcp_server.py:212`, `schema-encounters.md:196`. `DoorStatusPopup.tsx:20-26` already matches.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| Geometry port in `core/door_convert.py` (`findSharedEdge`, `pointAlong`, `normalAngleDeg`, `exteriorPolyline`) | utility | transform | No Python geometry exists. Port from `doorNormalizer.ts` L100-108, L121, L265, L359, L405, L80. Generate before-snapshot fixtures offline from the TS normalizer. |
| `tests/fixtures/doors/` snapshots | test data | n/a | No existing snapshot fixtures for doors. |

## Metadata

**Analog search scope:** `core/views`, `core/management/commands`, `core/encounter_state.py`, `src/components/domain/encounter/doors`, `src/components/gm/views/deckplan`, `src/components/domain/hologram`, `tools/`, `docs/schemas`
**Files scanned:** 16 (read: CONTEXT.md, RESEARCH.md; targeted excerpts from 10 analogs)
**Pattern extraction date:** 2026-12-01
