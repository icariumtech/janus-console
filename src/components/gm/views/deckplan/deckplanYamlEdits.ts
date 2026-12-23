/**
 * Deckplan YAML Surgical Edit Builders
 *
 * Pure, Monaco-agnostic functions that return plain TextEdit objects
 * (1-based line/col, no DOM or Monaco imports). Plan 04 converts these
 * to monaco.Range for editor.executeEdits().
 *
 * Design goals:
 * - Never call YAML.stringify() on the whole document (D-12)
 * - Return null / [] on any parse error or not-found case; never throw (Pitfall 2)
 * - Position edits patch only the x and y scalars, so flow or block layout and extra keys survive (D-07)
 */

import { parseDocument, LineCounter, parse as parseYaml, YAMLMap, YAMLSeq, Scalar } from 'yaml';
import { membershipPoint, roomAtGrid } from '@/components/domain/encounter/geometry/roomMembership';
import type { DeckplanDoc, DeckplanDeck, DeckplanRoom, RawPoiEntry } from './useDeckplanModel';

/** Union of CST node kinds that carry a `range` — everything but Alias, which we never hit here. */
type AnyNode = YAMLMap | YAMLSeq | Scalar;

/** Find the `id:` key node's Scalar wrapper on a parsed CST map, if present. */
function _idScalar(node: YAMLMap): Scalar | undefined {
  return node.items.find((p) => (p?.key as Scalar | undefined)?.value === 'id')?.key as Scalar | undefined;
}

/** Find a key's value node (whatever kind) on a parsed CST map, by key name. */
function _valueNode(node: YAMLMap, key: string): AnyNode | undefined {
  return node.items.find((p) => (p?.key as Scalar | undefined)?.value === key)?.value as AnyNode | undefined;
}

/** Find a key's Pair (key + value nodes) on a parsed CST map, by key name. */
function _findKeyPair(node: YAMLMap, key: string) {
  return node.items.find((p) => (p?.key as Scalar | undefined)?.value === key);
}

// ============================================================
// TextEdit — Monaco-agnostic edit range descriptor
// ============================================================

/**
 * A text replacement edit with 1-based line/column coordinates.
 *
 * Plan 04 converts to `new monaco.Range(startLine, startCol, endLine, endCol)`
 * and calls `editor.executeEdits('deckplan-editor', [{ range, text }])`.
 */
export interface TextEdit {
  /** 1-based line where replacement starts */
  startLine: number;
  /** 1-based column where replacement starts */
  startCol: number;
  /** 1-based line where replacement ends (inclusive) */
  endLine: number;
  /** 1-based column where replacement ends (exclusive, matching Monaco convention) */
  endCol: number;
  /** Replacement text to insert at the range */
  text: string;
}

// ============================================================
// Internal helpers
// ============================================================

/** Convert a byte offset + LineCounter to a {line, col} 1-based position. */
function _lineCol(lineCounter: LineCounter, offset: number): { line: number; col: number } {
  return lineCounter.linePos(offset);
}

/**
 * The 1-based position at the end of the line holding `offset` (before its line break), so an inserted line
 * lands after any trailing `# comment` instead of pulling that comment onto the new line (T-42-07).
 */
function _endOfLinePos(yamlText: string, lineCounter: LineCounter, offset: number): { line: number; col: number } {
  const from = Math.max(0, Math.min(offset, yamlText.length));
  let nl = yamlText.indexOf('\n', from);
  if (nl < 0) nl = yamlText.length;
  else if (nl > 0 && yamlText[nl - 1] === '\r') nl -= 1;
  return lineCounter.linePos(nl);
}

/**
 * Find a deck node by id in the CST decksSeq.
 * Returns the YAML map node or null.
 */
function _findDeckNode(decksSeq: YAMLSeq | undefined, deckId: string): YAMLMap | null {
  if (!decksSeq || !Array.isArray(decksSeq.items)) return null;
  for (const deckNode of decksSeq.items as YAMLMap[]) {
    if (deckNode?.get?.('id') === deckId) return deckNode;
  }
  return null;
}

/**
 * Find a POI node by id within a deck node.
 * Searches deck-level poi[] and per-room poi[].
 * Returns the YAML map node or null.
 */
function _findPoiNode(deckNode: YAMLMap | null, poiId: string): YAMLMap | null {
  if (!deckNode) return null;

  // Check deck-level poi[]
  const deckPoiSeq = deckNode.get?.('poi', true) as YAMLSeq | undefined;
  if (deckPoiSeq && Array.isArray(deckPoiSeq.items)) {
    for (const poiNode of deckPoiSeq.items as YAMLMap[]) {
      if (poiNode?.get?.('id') === poiId) return poiNode;
    }
  }

  // Check per-room poi[]
  const roomsSeq = deckNode.get?.('rooms', true) as YAMLSeq | undefined;
  if (roomsSeq && Array.isArray(roomsSeq.items)) {
    for (const roomNode of roomsSeq.items as YAMLMap[]) {
      const roomPoiSeq = roomNode?.get?.('poi', true) as YAMLSeq | undefined;
      if (roomPoiSeq && Array.isArray(roomPoiSeq.items)) {
        for (const poiNode of roomPoiSeq.items as YAMLMap[]) {
          if (poiNode?.get?.('id') === poiId) return poiNode;
        }
      }
    }
  }

  return null;
}

/** Largest coordinate magnitude a position edit may write (T-42-06). */
const MAX_COORD = 1_000_000;

/**
 * Text for a coordinate: rounded to 4 decimals, negative zero as 0, plain decimal form. Null (refuse) for a
 * non-finite or absurd value, or if the result would be written in exponent form.
 */
function _formatCoord(n: number): string | null {
  if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > MAX_COORD) return null;
  let r = Math.round(n * 10000) / 10000;
  if (Object.is(r, -0)) r = 0;
  const text = String(r);
  return /e/i.test(text) ? null : text;
}

/** An absolute-offset text replacement over one YAML scalar's source range. */
interface ScalarPatch {
  start: number;
  end: number;
  text: string;
}

/**
 * Scalar patches for the `x` and `y` of a `position` map: only those two number ranges are replaced, so extra
 * keys, flow or block layout, spacing and comments stay byte-for-byte (D-07). A scalar already equal to the new
 * value is skipped. Null (refuse) for a non-finite or absurd coordinate, a `position` that is not a map, or an
 * `x` or `y` that is missing or not a plain number. An empty list means nothing to change.
 */
function _positionScalarPatches(
  posNode: AnyNode | undefined,
  newX: number,
  newY: number,
): ScalarPatch[] | null {
  const xText = _formatCoord(newX);
  const yText = _formatCoord(newY);
  if (xText === null || yText === null) return null;
  if (!(posNode instanceof YAMLMap)) return null;

  const patches: ScalarPatch[] = [];
  for (const [key, text] of [['x', xText], ['y', yText]] as const) {
    const valueNode = _valueNode(posNode, key);
    if (!(valueNode instanceof Scalar) || typeof valueNode.value !== 'number' || !Number.isFinite(valueNode.value)) {
      return null;
    }
    if (!valueNode.range) return null;
    if (valueNode.value === Number(text)) continue; // unchanged: leave the authored text alone
    patches.push({ start: valueNode.range[0], end: valueNode.range[1], text });
  }
  return patches;
}

/** Convert an offset patch to a 1-based line/col TextEdit. */
function _patchToTextEdit(lineCounter: LineCounter, patch: ScalarPatch): TextEdit {
  const start = _lineCol(lineCounter, patch.start);
  const end = _lineCol(lineCounter, patch.end);
  return { startLine: start.line, startCol: start.col, endLine: end.line, endCol: end.col, text: patch.text };
}

/** Patches to TextEdits, last-in-file first so applying them one after another by index stays correct. */
function _patchesToEdits(lineCounter: LineCounter, patches: ScalarPatch[]): TextEdit[] {
  return patches
    .map((p) => _patchToTextEdit(lineCounter, p))
    .sort((a, b) => b.startLine - a.startLine || b.startCol - a.startCol);
}

// ============================================================
// buildPositionEdit
// ============================================================

/**
 * Build TextEdits that move a POI by patching ONLY the `x` and `y` scalars of its `position`.
 *
 * The position map is never rewritten: an extra key (`z`), flow or block layout, spacing and every comment stay
 * byte-for-byte (D-07, WR-02). Only numbers are written, rounded and range-checked by `_formatCoord` (T-42-27).
 * The ids are matched against the parsed document and never emitted (T-42-29).
 *
 * Returns [] (no edit) for: an unknown deck or POI, an unparseable buffer, a `position` that is missing, not a
 * map, or without numeric `x` and `y`, a non-finite or absurd coordinate, and a drop at the POI's own cell.
 * Edits are ordered last-in-file first and never overlap. Never throws.
 *
 * @param yamlText - Raw YAML text (Monaco buffer content)
 * @param deckId - Deck to look in
 * @param poiId - POI whose position to update
 * @param newX - New x grid coordinate
 * @param newY - New y grid coordinate
 */
export function buildPositionEdit(
  yamlText: string,
  deckId: string,
  poiId: string,
  newX: number,
  newY: number,
): TextEdit[] {
  try {
    const lineCounter = new LineCounter();
    const doc = parseDocument(yamlText, { lineCounter, keepSourceTokens: true });
    if (doc.errors.length > 0) return [];

    const decksSeq = doc.get('decks', true) as YAMLSeq | undefined;
    const deckNode = _findDeckNode(decksSeq, deckId);
    if (!deckNode) return [];

    const poiNode = _findPoiNode(deckNode, poiId);
    if (!poiNode) return [];

    const patches = _positionScalarPatches(_valueNode(poiNode, 'position'), newX, newY);
    if (patches === null) return [];
    return _patchesToEdits(lineCounter, patches);
  } catch {
    return [];
  }
}

// ============================================================
// buildAddPoiEdit
// ============================================================

/** Options for the new POI stub added by buildAddPoiEdit. */
export interface AddPoiOpts {
  /** POI id override (default: auto-generated `poi_${Date.now()}`).
   *  Callers that need to jump to the newly-inserted POI should generate the id
   *  before calling buildAddPoiEdit and pass it here so they can look it up via
   *  jumpToElement after the edit is applied. */
  id?: string;
  /** POI display name (default: "New POI") */
  name?: string;
  /** POI type (default: "marker") */
  type?: string;
  /** POI icon name (default: "marker") */
  icon?: string;
}

/**
 * Build a TextEdit that inserts a new POI stub into a deck's poi list.
 *
 * Two branches:
 * - **poi-exists**: Appends a new sequence item at the end of the existing
 *   `poi:` list, matching the first existing item's column for indentation.
 * - **poi-absent**: Inserts a new `poi:` key + first item after the deck's
 *   last existing key, without swallowing the next sibling deck's `- id:`.
 *
 * The id in the stub is auto-generated as `poi_${Date.now()}`.
 *
 * @param yamlText - Raw YAML text (Monaco buffer content)
 * @param deckId - Deck to add the POI to
 * @param x - New POI x grid coordinate
 * @param y - New POI y grid coordinate
 * @param opts - Optional overrides for name, type, icon defaults
 * @returns TextEdit inserting the new POI stub, or null if not found / parse error
 */
export function buildAddPoiEdit(
  yamlText: string,
  deckId: string,
  x: number,
  y: number,
  opts?: AddPoiOpts,
): TextEdit | null {
  try {
    const lineCounter = new LineCounter();
    const doc = parseDocument(yamlText, { lineCounter, keepSourceTokens: true });
    if (doc.errors.length > 0) return null;

    const decksSeq = doc.get('decks', true) as YAMLSeq | undefined;
    const deckNode = _findDeckNode(decksSeq, deckId);
    if (!deckNode) return null;

    const name = opts?.name ?? 'New POI';
    const type = opts?.type ?? 'marker';
    const icon = opts?.icon ?? 'marker';
    const poiStubId = opts?.id ?? `poi_${Date.now()}`;

    // Primary path: add POI directly to the room containing (x, y).
    // This keeps the entry room-scoped, matching how the schema organises POIs.
    const plainDeck = (parseYaml(yamlText) as DeckplanDoc | null)?.decks?.find((d) => d?.id === deckId);
    if (plainDeck) {
      const targetRoom = _findRoomForPoint(plainDeck.rooms ?? [], x, y);
      if (targetRoom) {
        const targetRoomNode = _findRoomNodeById(deckNode, targetRoom.id);
        if (targetRoomNode) {
          return _buildAddPoiToRoomNodeEdit(yamlText, lineCounter, targetRoomNode,
            { id: poiStubId, name, type, icon }, x, y);
        }
      }
    }

    // Fallback: no room found (click outside all polygons) — add to deck-level poi list.
    const poiItem = `- {id: ${poiStubId}, name: "${name}", type: ${type}, icon: ${icon}, position: {x: ${x}, y: ${y}}}`;

    // Check if deck already has a poi: key (even if its value is empty/null)
    const deckPoiSeq = deckNode.get?.('poi', true) as YAMLSeq | undefined;
    const deckPoiPair = _findKeyPair(deckNode, 'poi');
    const hasPoiItems = deckPoiSeq && Array.isArray(deckPoiSeq.items) && deckPoiSeq.items.length > 0;

    if (hasPoiItems) {
      // poi-exists branch: insert after the last item
      const lastItem = deckPoiSeq.items[deckPoiSeq.items.length - 1] as AnyNode;
      const [, lastItemValueEnd] = lastItem.range as [number, number, number];

      // Determine indentation from the '-' column of the first item.
      // items[0].range[0] points to the value start (the '{' in a flow map),
      // NOT the '-' dash. Scan back to the start of the line to find '-'.
      const firstItemStart = (deckPoiSeq.items[0] as AnyNode).range![0];
      const lineStart = yamlText.lastIndexOf('\n', firstItemStart - 1) + 1;
      const linePrefix = yamlText.slice(lineStart, firstItemStart);
      const dashRelIdx = linePrefix.indexOf('-');
      const dashColOneBased = dashRelIdx >= 0 ? dashRelIdx + 1 : lineCounter.linePos(firstItemStart).col;
      const indent = ' '.repeat(dashColOneBased - 1);

      // Insert point: the lastItemValueEnd is at the start of the next line
      // (the '\n- id:' of the next sibling or EOF). We insert BEFORE that '\n'
      // to keep the new item within this deck's sequence.
      const charAtEnd = yamlText[lastItemValueEnd - 1]; // char just before lastItemValueEnd
      const insertByte = charAtEnd === '\n' ? lastItemValueEnd - 1 : lastItemValueEnd;
      const lineOfInsert = _endOfLinePos(yamlText, lineCounter, insertByte);

      return {
        startLine: lineOfInsert.line,
        startCol: lineOfInsert.col,
        endLine: lineOfInsert.line,
        endCol: lineOfInsert.col,
        text: '\n' + indent + poiItem,
      };
    } else if ((deckPoiPair?.key as Scalar | undefined)?.range) {
      // poi-empty branch: poi: key exists but value is null (last item was deleted
      // but the key wasn't cleaned up). Insert the new item right after the poi: line.
      const poiKeyStart = (deckPoiPair!.key as Scalar).range![0];
      const keyCol = lineCounter.linePos(poiKeyStart).col; // 1-based col of 'p'
      const itemIndent = ' '.repeat(keyCol - 1 + 2); // 2 more than key indent

      // Find the \n that ends the `poi:` line and insert after it (at the \n position
      // so the new item appears on the next line, before any sibling key).
      const lfIdx = yamlText.indexOf('\n', poiKeyStart);
      const insertPos = lfIdx >= 0
        ? lineCounter.linePos(lfIdx)
        : lineCounter.linePos(Math.max(0, yamlText.length - 1));

      return {
        startLine: insertPos.line,
        startCol: insertPos.col,
        endLine: insertPos.line,
        endCol: insertPos.col,
        text: '\n' + itemIndent + poiItem,
      };
    } else {
      // poi-absent branch: insert a new poi: key + first item after the deck's last key
      // Find the last key pair in the deck node
      if (!Array.isArray(deckNode.items) || deckNode.items.length === 0) return null;

      const lastPair = deckNode.items[deckNode.items.length - 1];
      const lastPairValueRange = (lastPair?.value as AnyNode | null | undefined)?.range;
      if (!lastPairValueRange) return null;

      const [, lastPairValueEnd] = lastPairValueRange;

      // Determine the deck key indentation from any existing key (e.g. 'id' key)
      // The deck keys are indented 2 from the sequence item's '-'
      // e.g. '  name:' at col 3 (1-based) = 2 spaces prefix
      const idKey = _idScalar(deckNode);
      const deckKeyCol = idKey?.range
        ? lineCounter.linePos(idKey.range[0]).col
        : 3; // default: 2 spaces + key
      const keyIndent = ' '.repeat(deckKeyCol - 1); // col-1 spaces before key text
      const itemIndent = keyIndent + '  '; // poi items indented 2 more than key

      // Back up past trailing whitespace to avoid swallowing the next deck's '- id:'
      // lastPairValueEnd typically points to the start of the next sibling's '- '
      // We need to insert right before the '\n' that precedes the next sibling
      const insertByte = lastPairValueEnd - 1; // just before the '\n'
      const charBefore = yamlText[insertByte];

      let insertLine: number;
      let insertCol: number;

      if (charBefore === '\n' || insertByte >= yamlText.length) {
        // Position at the end of the content (before newline)
        const pos = _endOfLinePos(yamlText, lineCounter, Math.max(0, insertByte));
        insertLine = pos.line;
        insertCol = pos.col;
      } else {
        const pos = _endOfLinePos(yamlText, lineCounter, lastPairValueEnd);
        insertLine = pos.line;
        insertCol = pos.col;
      }

      const poiKeyText = `${keyIndent}poi:`;
      const poiFirstItem = `${itemIndent}${poiItem}`;

      return {
        startLine: insertLine,
        startCol: insertCol,
        endLine: insertLine,
        endCol: insertCol,
        text: '\n' + poiKeyText + '\n' + poiFirstItem,
      };
    }
  } catch {
    return null;
  }
}

// ============================================================
// buildPoiRoomMoveEdit
// ============================================================

/**
 * The room whose footprint (rect, circle or polygon, minus holes) holds the cell (x, y), tested at the cell
 * centre by the one membership rule shared with the 3D drop verdict (D-02, D-03, A2). Null when none does.
 */
function _findRoomForPoint(rooms: DeckplanRoom[], x: number, y: number): DeckplanRoom | null {
  const p = membershipPoint({ x, y });
  const id = roomAtGrid(rooms, p.x, p.y);
  return id === null ? null : (rooms.find((r) => r?.id === id) ?? null);
}

interface PoiOwner {
  sourceRoomId: string | null;
  poiItemNode: YAMLMap;
}

function _findPoiOwner(deckNode: YAMLMap, poiId: string): PoiOwner | null {
  const roomsSeq = deckNode.get?.('rooms', true) as YAMLSeq | undefined;
  if (roomsSeq && Array.isArray(roomsSeq.items)) {
    for (const roomNode of roomsSeq.items as YAMLMap[]) {
      const roomId = roomNode?.get?.('id') as string;
      const roomPoiSeq = roomNode?.get?.('poi', true) as YAMLSeq | undefined;
      if (roomPoiSeq && Array.isArray(roomPoiSeq.items)) {
        for (const poiItemNode of roomPoiSeq.items as YAMLMap[]) {
          if (poiItemNode?.get?.('id') === poiId) return { sourceRoomId: roomId, poiItemNode };
        }
      }
    }
  }
  const deckPoiSeq = deckNode.get?.('poi', true) as YAMLSeq | undefined;
  if (deckPoiSeq && Array.isArray(deckPoiSeq.items)) {
    for (const poiItemNode of deckPoiSeq.items as YAMLMap[]) {
      if (poiItemNode?.get?.('id') === poiId) return { sourceRoomId: null, poiItemNode };
    }
  }
  return null;
}

function _findPlainPoi(plainDeck: DeckplanDeck | null | undefined, poiId: string): RawPoiEntry | null {
  for (const room of plainDeck?.rooms ?? []) {
    for (const poi of room.poi ?? []) {
      if (poi?.id === poiId) return poi;
    }
  }
  for (const poi of plainDeck?.poi ?? []) {
    if (poi?.id === poiId) return poi;
  }
  return null;
}

function _findRoomNodeById(deckNode: YAMLMap, roomId: string): YAMLMap | null {
  const roomsSeq = deckNode.get?.('rooms', true) as YAMLSeq | undefined;
  if (!roomsSeq || !Array.isArray(roomsSeq.items)) return null;
  for (const roomNode of roomsSeq.items as YAMLMap[]) {
    if (roomNode?.get?.('id') === roomId) return roomNode;
  }
  return null;
}

/**
 * Delete a single-line POI sequence item (`    - {id: ...}\n`).
 * Replaces (startLine, 1) → (startLine+1, 1) with '' to remove the full line.
 */
function _buildDeletePoiLineEdit(lineCounter: LineCounter, poiItemNode: YAMLMap): TextEdit {
  const startLine = lineCounter.linePos(poiItemNode.range![0]).line;
  return { startLine, startCol: 1, endLine: startLine + 1, endCol: 1, text: '' };
}

/**
 * Delete a POI item line and, if it was the last item in its parent poi: list,
 * also remove the poi: key line itself so no empty key is left behind.
 *
 * poiOwner.sourceRoomId === null → POI is at deck level; clean up deck-level poi:.
 * poiOwner.sourceRoomId !== null → POI is room-scoped; clean up that room's poi:.
 */
function _buildDeletePoiItemWithCleanup(
  lineCounter: LineCounter,
  deckNode: YAMLMap,
  poiOwner: PoiOwner,
): TextEdit {
  const { sourceRoomId, poiItemNode } = poiOwner;
  const itemLine = lineCounter.linePos(poiItemNode.range![0]).line;

  let poiSeq: YAMLSeq | undefined;
  let poiPair: ReturnType<typeof _findKeyPair>;

  if (sourceRoomId !== null) {
    const sourceRoomNode = _findRoomNodeById(deckNode, sourceRoomId);
    if (sourceRoomNode) {
      poiSeq = sourceRoomNode.get?.('poi', true) as YAMLSeq | undefined;
      poiPair = _findKeyPair(sourceRoomNode, 'poi');
    }
  } else {
    poiSeq = deckNode.get?.('poi', true) as YAMLSeq | undefined;
    poiPair = _findKeyPair(deckNode, 'poi');
  }

  const poiKey = poiPair?.key as Scalar | undefined;
  if (poiSeq && Array.isArray(poiSeq.items) && poiSeq.items.length === 1 && poiKey?.range) {
    const poiKeyLine = lineCounter.linePos(poiKey.range[0]).line;
    return { startLine: poiKeyLine, startCol: 1, endLine: itemLine + 1, endCol: 1, text: '' };
  }

  return _buildDeletePoiLineEdit(lineCounter, poiItemNode);
}

/**
 * Build a TextEdit inserting a POI entry into a room's poi list.
 * Mirrors buildAddPoiEdit but targets a specific room node.
 */
function _buildAddPoiToRoomNodeEdit(
  yamlText: string,
  lineCounter: LineCounter,
  roomNode: YAMLMap,
  poiData: { id: string; type?: string; icon?: string; name?: string; label?: string },
  newX: number,
  newY: number,
): TextEdit | null {
  const icon  = poiData.icon  ?? '';
  const type  = poiData.type  ?? 'item';
  const label = poiData.label ?? poiData.name ?? '';
  let poiItem = `- {id: ${poiData.id}, icon: ${icon}`;
  if (label) poiItem += `, label: "${label}"`;
  poiItem += `, type: ${type}, position: {x: ${newX}, y: ${newY}}}`;

  const roomPoiSeq = roomNode.get?.('poi', true) as YAMLSeq | undefined;

  if (roomPoiSeq && Array.isArray(roomPoiSeq.items) && roomPoiSeq.items.length > 0) {
    // poi-exists: append after last item
    const lastItem    = roomPoiSeq.items[roomPoiSeq.items.length - 1] as AnyNode;
    const [, lastEnd] = lastItem.range as [number, number, number];
    // firstItemCol is 1-based column of `{`; subtract 3 to get 0-based column of `-`
    const firstItemCol = lineCounter.linePos((roomPoiSeq.items[0] as AnyNode).range![0]).col;
    const indent = ' '.repeat(Math.max(0, firstItemCol - 3));
    const charAtEnd  = yamlText[lastEnd - 1];
    const insertByte = charAtEnd === '\n' ? lastEnd - 1 : lastEnd;
    const pos = _endOfLinePos(yamlText, lineCounter, insertByte);
    return { startLine: pos.line, startCol: pos.col, endLine: pos.line, endCol: pos.col, text: '\n' + indent + poiItem };
  }

  // poi-absent: insert new `poi:\n- item` after the room's last key
  if (!Array.isArray(roomNode.items) || roomNode.items.length === 0) return null;
  const lastPair = roomNode.items[roomNode.items.length - 1];
  const lastPairValue = lastPair?.value as AnyNode | null | undefined;
  if (!lastPairValue?.range) return null;
  const [, lastValEnd] = lastPairValue.range;

  const idKey = _idScalar(roomNode);
  const roomKeyCol = idKey?.range ? lineCounter.linePos(idKey.range[0]).col : 5;
  const keyIndent  = ' '.repeat(roomKeyCol - 1);

  const charBefore = yamlText[lastValEnd - 1];
  const insertByte = charBefore === '\n' ? lastValEnd - 1 : lastValEnd;
  const pos = _endOfLinePos(yamlText, lineCounter, Math.max(0, insertByte));
  return {
    startLine: pos.line, startCol: pos.col,
    endLine:   pos.line, endCol:   pos.col,
    text: '\n' + keyIndent + 'poi:\n' + keyIndent + poiItem,
  };
}

/**
 * Build TextEdits that move a POI to a new position, re-parenting its YAML entry
 * to the containing room when the drop lands in a different room.
 *
 * - Same room or no containing room: single position-only edit.
 * - Different room: [deleteFromOldRoom, addToNewRoom] — pass both to
 *   editor.executeEdits() so Monaco applies them atomically (bottom-to-top order).
 *
 * Returns [] on parse error or when the POI has no indexable id.
 */
export function buildPoiRoomMoveEdit(
  yamlText: string,
  deckId: string,
  poiId: string,
  newX: number,
  newY: number,
): TextEdit[] {
  try {
    const lineCounter = new LineCounter();
    const doc = parseDocument(yamlText, { lineCounter, keepSourceTokens: true });
    if (doc.errors.length > 0) return [];

    const plainDeck = (parseYaml(yamlText) as DeckplanDoc | null)?.decks?.find((d) => d?.id === deckId);
    if (!plainDeck) return [];

    const decksSeq = doc.get('decks', true) as YAMLSeq | undefined;
    const deckNode = _findDeckNode(decksSeq, deckId);
    if (!deckNode) return [];

    const targetRoom = _findRoomForPoint(plainDeck.rooms ?? [], newX, newY);
    const poiOwner   = _findPoiOwner(deckNode, poiId);
    const posEdits   = buildPositionEdit(yamlText, deckId, poiId, newX, newY);

    // Same room, no target room, or POI not found by id — position-only edit
    if (!targetRoom || !poiOwner || poiOwner.sourceRoomId === targetRoom.id) {
      return posEdits;
    }

    // Cross-room move
    const existingData = _findPlainPoi(plainDeck, poiId);
    if (!existingData) return posEdits;

    const targetRoomNode = _findRoomNodeById(deckNode, targetRoom.id);
    if (!targetRoomNode) return posEdits;

    const deleteEdit = _buildDeletePoiItemWithCleanup(lineCounter, deckNode, poiOwner);
    const addEdit    = _buildAddPoiToRoomNodeEdit(yamlText, lineCounter, targetRoomNode,
      { ...existingData, id: existingData.id ?? poiId }, newX, newY);
    if (!addEdit) return posEdits;

    return [deleteEdit, addEdit];
  } catch {
    return [];
  }
}

// ============================================================
// buildDoorPositionEdit
// ============================================================

/**
 * Build TextEdits that move one door by patching ONLY the `x` and `y` scalars of its `position`.
 *
 * Like buildPositionEdit (same `_positionScalarPatches` helper) this never rewrites the position map: angle,
 * extra keys, flow or block style, spacing and every comment stay byte-for-byte (D-07, T-42-07). The door is found by comparing the parsed
 * `id` value, never by building text from the id, and only numbers are written (T-42-05, T-42-06).
 *
 * Returns [] (no edit) for: an `along` door, an unknown deck, an unknown or duplicate id, a blank or
 * non-string id, a `position` that is missing or not a map, a missing or non-number x or y, an unparseable
 * buffer, and a non-finite or absurd coordinate. Values equal to the old ones are dropped. The edits are
 * ordered last-in-file first; their ranges never overlap. Never throws.
 */
export function buildDoorPositionEdit(
  yamlText: string,
  deckId: string,
  doorId: string,
  x: number,
  y: number,
): TextEdit[] {
  try {
    if (typeof doorId !== 'string' || doorId.trim() === '' || typeof deckId !== 'string') return [];

    const lineCounter = new LineCounter();
    const doc = parseDocument(yamlText, { lineCounter, keepSourceTokens: true });
    if (doc.errors.length > 0) return [];

    const decksSeq = doc.get('decks', true) as YAMLSeq | undefined;
    const deckNode = _findDeckNode(decksSeq, deckId);
    if (!deckNode) return [];

    const doorsSeq = deckNode.get?.('doors', true) as YAMLSeq | undefined;
    if (!doorsSeq || !Array.isArray(doorsSeq.items)) return [];
    const matches = (doorsSeq.items as YAMLMap[]).filter(
      (d) => d instanceof YAMLMap && d.get('id') === doorId,
    );
    if (matches.length !== 1) return [];
    const doorNode = matches[0];
    if (_findKeyPair(doorNode, 'along')) return [];

    const posNode = _valueNode(doorNode, 'position');
    if (!(posNode instanceof YAMLMap)) return [];

    const patches = _positionScalarPatches(posNode, x, y);
    if (patches === null) return [];
    return _patchesToEdits(lineCounter, patches);
  } catch {
    return [];
  }
}
