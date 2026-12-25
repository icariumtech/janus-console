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
import type { DeckplanDoc, DeckplanRoom } from './useDeckplanModel';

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

/** Offset of the first character of the line holding `offset`. */
function _lineStartOffset(yamlText: string, offset: number): number {
  const from = Math.max(0, Math.min(offset, yamlText.length));
  return from === 0 ? 0 : yamlText.lastIndexOf('\n', from - 1) + 1;
}

/**
 * Offset of the line break that ends the line holding `offset` (backed up over a carriage return), or the text
 * length when the line is the last one.
 */
function _lineEndOffset(yamlText: string, offset: number): number {
  const from = Math.max(0, Math.min(offset, yamlText.length));
  let nl = yamlText.indexOf('\n', from);
  if (nl < 0) nl = yamlText.length;
  else if (nl > 0 && yamlText[nl - 1] === '\r') nl -= 1;
  return nl;
}

/**
 * `end` pulled back over trailing carriage-return and line-feed characters, never before `start`: a CST block
 * range often ends after the final line break.
 */
function _contentEnd(yamlText: string, start: number, end: number): number {
  let e = Math.min(end, yamlText.length);
  while (e > start && (yamlText[e - 1] === '\n' || yamlText[e - 1] === '\r')) e -= 1;
  return Math.max(e, start);
}

/**
 * The 0-based column of the `-` of a sequence item whose content starts at `itemStart`: only whitespace, one `-`
 * and at least one space or tab may precede `itemStart` on its line. Null otherwise (e.g. a nested `- - x`).
 */
function _dashColumnOf(yamlText: string, itemStart: number): number | null {
  const lineStart = _lineStartOffset(yamlText, itemStart);
  const prefix = yamlText.slice(lineStart, itemStart);
  return /^[ \t]*-[ \t]+$/.test(prefix) ? prefix.indexOf('-') : null;
}

/** A `TextEdit` built from two offsets. */
function _offsetEdit(lineCounter: LineCounter, start: number, end: number, text: string): TextEdit {
  const a = lineCounter.linePos(start);
  const b = lineCounter.linePos(end);
  return { startLine: a.line, startCol: a.col, endLine: b.line, endCol: b.col, text };
}

/**
 * The 1-based position at the end of the line holding `offset` (before its line break), so an inserted line
 * lands after any trailing `# comment` instead of pulling that comment onto the new line (T-42-07).
 */
function _endOfLinePos(yamlText: string, lineCounter: LineCounter, offset: number): { line: number; col: number } {
  return lineCounter.linePos(_lineEndOffset(yamlText, offset));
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
 * A cell inside a room goes into that room's `poi` list (block list, empty `poi:` key, or a new `poi:` key). When
 * that room cannot take a block line (flow-style room, flow-style list, a `poi` value that is not an empty key or
 * a block list) the result is null: nothing is added and it never falls back to the deck list. A cell outside
 * every room goes to the deck-level list, with two branches:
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
 * @returns TextEdit inserting the new POI stub, or null if not found / parse error / non-finite x or y / the
 *   target room cannot take a block line (flow-style room or poi list, `poi` set to a non-list)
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
    // A non-finite cell would be written as the text `NaN` / `Infinity` (T-42-32).
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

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

/** A POI item found in the parse, with the list and `poi` key pair that own it. */
interface PoiOwner {
  /** The owning room's id, or null for a deck-level POI. */
  sourceRoomId: string | null;
  poiItemNode: YAMLMap;
  /** The `poi` list that holds the item. */
  poiSeq: YAMLSeq;
  /** The `poi` key pair of the map that owns the list (room or deck). */
  poiPair: NonNullable<ReturnType<typeof _findKeyPair>>;
}

function _findPoiOwner(deckNode: YAMLMap, poiId: string): PoiOwner | null {
  const search = (ownerMap: YAMLMap, sourceRoomId: string | null): PoiOwner | null => {
    const poiPair = _findKeyPair(ownerMap, 'poi');
    const poiSeq = poiPair?.value;
    if (!poiPair || !(poiSeq instanceof YAMLSeq) || !Array.isArray(poiSeq.items)) return null;
    for (const poiItemNode of poiSeq.items) {
      if (poiItemNode instanceof YAMLMap && poiItemNode.get('id') === poiId) {
        return { sourceRoomId, poiItemNode, poiSeq, poiPair };
      }
    }
    return null;
  };

  const roomsSeq = deckNode.get?.('rooms', true) as YAMLSeq | undefined;
  if (roomsSeq && Array.isArray(roomsSeq.items)) {
    for (const roomNode of roomsSeq.items) {
      if (!(roomNode instanceof YAMLMap)) continue;
      const found = search(roomNode, roomNode.get('id') as string);
      if (found) return found;
    }
  }
  return search(deckNode, null);
}

function _findRoomNodeById(deckNode: YAMLMap, roomId: string): YAMLMap | null {
  const roomsSeq = deckNode.get?.('rooms', true) as YAMLSeq | undefined;
  if (!roomsSeq || !Array.isArray(roomsSeq.items)) return null;
  for (const roomNode of roomsSeq.items as YAMLMap[]) {
    if (roomNode?.get?.('id') === roomId) return roomNode;
  }
  return null;
}

/** Geometry of a block-list POI item that sits alone on its own line(s), measured in buffer offsets. */
interface BlockItemGeometry {
  /** Offset where the item's own text (after the dash) starts. */
  start: number;
  /** Offset where the item's own text ends (no trailing line break). */
  end: number;
  /** Offset of the first character of the item's first line. */
  lineStart: number;
  /** Offset of the line break ending the item's last line (or the text length). */
  lineEnd: number;
  /** 0-based column of the dash. */
  dashCol: number;
  /** The text from the dash up to `start`, e.g. `- ` or `-   `. */
  dashGap: string;
  /** The text from `end` to `lineEnd`: spaces and an optional `# comment`. */
  tail: string;
}

/**
 * Where a block-list item lies in the buffer, or null when it does not sit alone on its lines: the dash must open
 * its first line and only spaces and one `#` comment may follow its last character on its last line. Any doubt
 * returns null.
 */
function _blockItemGeometry(yamlText: string, item: YAMLMap): BlockItemGeometry | null {
  const range = item.range;
  if (!range) return null;
  const start = range[0];
  const end = _contentEnd(yamlText, start, range[1]);
  if (end <= start) return null;
  const dashCol = _dashColumnOf(yamlText, start);
  if (dashCol === null) return null;
  const lineStart = _lineStartOffset(yamlText, start);
  const lineEnd = _lineEndOffset(yamlText, end);
  const tail = yamlText.slice(end, lineEnd);
  if (!/^[ \t]*(#.*)?$/.test(tail)) return null;
  return { start, end, lineStart, lineEnd, dashCol, dashGap: yamlText.slice(lineStart + dashCol, start), tail };
}

/** Offset just past the line break that ends the line at `lineEnd` (a carriage return and line feed pair counts as one). */
function _pastBreak(yamlText: string, lineEnd: number): number {
  if (yamlText[lineEnd] === '\r' && yamlText[lineEnd + 1] === '\n') return lineEnd + 2;
  return yamlText[lineEnd] === '\n' ? lineEnd + 1 : lineEnd;
}

/**
 * The span of a single-line flow-list POI item (`{...}`), as a geometry the block mover can reuse: the item's own
 * characters, a `- ` dash gap and no tail (a trailing comment belongs to the line of the room or list, not the
 * item). Null when the item has no range, is empty or spans lines (A-16-2).
 */
function _flowItemGeometry(yamlText: string, item: YAMLMap): BlockItemGeometry | null {
  const range = item.range;
  if (!range) return null;
  const start = range[0];
  const end = _contentEnd(yamlText, start, range[1]);
  if (end <= start || /[\r\n]/.test(yamlText.slice(start, end))) return null;
  return { start, end, lineStart: start, lineEnd: end, dashCol: 0, dashGap: '- ', tail: '' };
}

/**
 * The offset range to delete so an item of a flow-style `poi` list leaves it: the item's own characters plus one
 * adjoining comma found on the same line (the comma after it with the spaces that follow, else the comma before
 * it), or just the characters of a sole item. Null when the item is not alone in the list and no comma touches it
 * on its own line (A-16-1). Never removes a line break.
 */
function _planFlowSourceDelete(yamlText: string, owner: PoiOwner): { start: number; end: number } | null {
  const geo = _flowItemGeometry(yamlText, owner.poiItemNode);
  if (!geo) return null;
  const { start, end } = geo;

  let after = end;
  while (yamlText[after] === ' ' || yamlText[after] === '\t') after += 1;
  if (yamlText[after] === ',') {
    after += 1;
    while (yamlText[after] === ' ' || yamlText[after] === '\t') after += 1;
    return { start, end: after };
  }

  let before = start;
  while (before > 0 && (yamlText[before - 1] === ' ' || yamlText[before - 1] === '\t')) before -= 1;
  if (before > 0 && yamlText[before - 1] === ',') return { start: before - 1, end };

  return owner.poiSeq.items.length === 1 ? { start, end } : null;
}

/**
 * The offset range to delete so a POI item leaves its list. Block list: the item's own lines, widened to the bare
 * `poi:` key line only when the item is the sole item and its first line directly follows the key line (A-15-5);
 * null for an item that does not sit alone on its lines. Flow list: the item's own characters plus one adjoining
 * comma on the same line (see `_planFlowSourceDelete`).
 */
function _planSourceDelete(yamlText: string, owner: PoiOwner): { start: number; end: number } | null {
  if (owner.poiSeq.flow) return _planFlowSourceDelete(yamlText, owner);
  const geo = _blockItemGeometry(yamlText, owner.poiItemNode);
  if (!geo) return null;
  const end = _pastBreak(yamlText, geo.lineEnd);
  let start = geo.lineStart;

  const keyRange = (owner.poiPair.key as Scalar | undefined)?.range;
  if (owner.poiSeq.items.length === 1 && keyRange) {
    const keyLineStart = _lineStartOffset(yamlText, keyRange[0]);
    const keyLineEnd = _lineEndOffset(yamlText, keyRange[1]);
    const bareKey =
      /^[ \t]*$/.test(yamlText.slice(keyLineStart, keyRange[0])) &&
      /^[ \t]*:[ \t]*$/.test(yamlText.slice(keyRange[1], keyLineEnd));
    if (bareKey && _pastBreak(yamlText, keyLineEnd) === geo.lineStart) start = keyLineStart;
  }
  return { start, end };
}

/**
 * The text of a block-list item for its new place: the item's own source with only the position scalars patched,
 * every continuation line shifted by the change of dash column and the original dash-to-key spacing kept, then
 * its trailing same-line comment. Null when a patch lies outside the item or a shift would eat non-space text.
 */
function _movedItemText(
  yamlText: string,
  geo: BlockItemGeometry,
  patches: ScalarPatch[],
  destDashCol: number,
): string | null {
  let body = yamlText.slice(geo.start, geo.end);
  for (const patch of [...patches].sort((a, b) => b.start - a.start)) {
    if (patch.start < geo.start || patch.end > geo.end) return null;
    body = body.slice(0, patch.start - geo.start) + patch.text + body.slice(patch.end - geo.start);
  }

  const delta = destDashCol - geo.dashCol;
  const lines = body.split('\n');
  for (let i = 1; i < lines.length; i++) {
    if (/^[ \t\r]*$/.test(lines[i]) || delta === 0) continue;
    if (delta > 0) {
      lines[i] = ' '.repeat(delta) + lines[i];
    } else {
      const cut = -delta;
      if (!/^ +/.test(lines[i]) || lines[i].match(/^ */)![0].length < cut) return null;
      lines[i] = lines[i].slice(cut);
    }
  }
  const tail = /^[ \t]*$/.test(geo.tail) ? '' : geo.tail;
  return ' '.repeat(destDashCol) + geo.dashGap + lines.join('\n') + tail;
}

/** True when the Scalar is the empty value of a bare `key:` (null with a zero-width range). */
function _isEmptyScalar(node: unknown): boolean {
  if (node === null || node === undefined) return true;
  if (!(node instanceof Scalar)) return false;
  const range = node.range;
  return node.value === null && (!range || range[0] === range[1]);
}

/**
 * The edit that inserts one POI item into a block-style room, or null when the room cannot take a block line
 * safely (flow-style room, flow `poi` list, `poi` set to null/`~`/`[]` or any non-list, unreadable shape).
 *
 * `renderItem(dashCol)` returns the complete item text for a dash at 0-based column `dashCol`, every line already
 * indented, or null to refuse. Three branches: the room has a block `poi` list (append after its last item), the
 * `poi` key is empty (insert under the key line), or the room has no `poi` key (add the key after the last pair).
 * The indent always comes from the room's own keys. Never throws.
 */
function _roomPoiInsertEdit(
  yamlText: string,
  lineCounter: LineCounter,
  roomNode: YAMLMap,
  renderItem: (dashCol: number) => string | null,
): TextEdit | null {
  try {
    if (roomNode.flow || !Array.isArray(roomNode.items) || roomNode.items.length === 0) return null;
    const poiPair = _findKeyPair(roomNode, 'poi');

    if (poiPair) {
      const value = poiPair.value as AnyNode | null | undefined;

      // (a) block list with items: append after the last line of the last item
      if (value instanceof YAMLSeq) {
        if (value.flow || !Array.isArray(value.items) || value.items.length === 0) return null;
        const first = (value.items[0] as AnyNode | null)?.range;
        const last = (value.items[value.items.length - 1] as AnyNode | null)?.range;
        if (!first || !last) return null;
        const dashCol = _dashColumnOf(yamlText, first[0]);
        if (dashCol === null) return null;
        const item = renderItem(dashCol);
        if (item === null) return null;
        const at = _lineEndOffset(yamlText, _contentEnd(yamlText, last[0], last[1]));
        return _offsetEdit(lineCounter, at, at, '\n' + item);
      }

      // (b) empty key: insert on the line after the key, keeping a key-line comment where it is
      const keyRange = (poiPair.key as Scalar | undefined)?.range;
      if (!keyRange || !_isEmptyScalar(value)) return null;
      const lineEnd = _lineEndOffset(yamlText, keyRange[1]);
      if (!/^[ \t]*:[ \t]*(#.*)?$/.test(yamlText.slice(keyRange[1], lineEnd))) return null;
      const keyCol = keyRange[0] - _lineStartOffset(yamlText, keyRange[0]);
      const item = renderItem(keyCol);
      if (item === null) return null;
      return _offsetEdit(lineCounter, lineEnd, lineEnd, '\n' + item);
    }

    // (c) no poi key: add `poi:` plus the item after the room's last pair, at the column of the room's own keys
    const firstKey = (roomNode.items[0]?.key as Scalar | undefined)?.range;
    const lastPair = roomNode.items[roomNode.items.length - 1];
    const lastKey = (lastPair?.key as Scalar | undefined)?.range;
    const lastValue = (lastPair?.value as AnyNode | null | undefined)?.range;
    if (!firstKey || !lastKey || !lastValue) return null;
    const keyCol = firstKey[0] - _lineStartOffset(yamlText, firstKey[0]);
    const item = renderItem(keyCol);
    if (item === null) return null;
    const valueEnd = lastValue[1] > lastValue[0] ? lastValue[1] : lastKey[1];
    const at = _lineEndOffset(yamlText, _contentEnd(yamlText, lastKey[0], valueEnd));
    return _offsetEdit(lineCounter, at, at, '\n' + ' '.repeat(keyCol) + 'poi:\n' + item);
  } catch {
    return null;
  }
}

/**
 * Build a TextEdit inserting a POI entry into a room's poi list.
 * Mirrors buildAddPoiEdit but targets a specific room node. Null when the room cannot take a block line.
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

  return _roomPoiInsertEdit(yamlText, lineCounter, roomNode, (dash) => ' '.repeat(dash) + poiItem);
}

/**
 * The delete-and-add pair that re-homes a POI (block-list item or single-line flow-list item) into another room's `poi` list: the item's own source text
 * moves with only its `x` and `y` scalars patched, so every authored key, quote style and the same-line comment
 * survive (D-03, D-07, T-42-34 to T-42-37). Null when the item, its list or the target cannot be edited surgically.
 * Never throws.
 */
function _buildCrossRoomMove(
  yamlText: string,
  lineCounter: LineCounter,
  owner: PoiOwner,
  targetRoomNode: YAMLMap,
  newX: number,
  newY: number,
): TextEdit[] | null {
  try {
    const patches = _positionScalarPatches(_valueNode(owner.poiItemNode, 'position'), newX, newY);
    if (patches === null) return null;
    const geo = owner.poiSeq.flow
      ? _flowItemGeometry(yamlText, owner.poiItemNode)
      : _blockItemGeometry(yamlText, owner.poiItemNode);
    if (!geo) return null;
    const del = _planSourceDelete(yamlText, owner);
    if (!del) return null;
    const insert = _roomPoiInsertEdit(yamlText, lineCounter, targetRoomNode, (dash) =>
      _movedItemText(yamlText, geo, patches, dash),
    );
    if (!insert) return null;

    const at = lineCounter.lineStarts[insert.startLine - 1] + insert.startCol - 1;
    if (at > del.start && at < del.end) return null; // the insertion point sits inside the deleted lines
    return [_offsetEdit(lineCounter, del.start, del.end, ''), insert];
  } catch {
    return null;
  }
}

/**
 * Build TextEdits that move a POI to a new position, re-parenting its YAML entry
 * to the containing room when the drop lands in a different room.
 *
 * - Same room or no containing room: the single position-only edit (`buildPositionEdit`).
 * - Different room: [deleteFromOldRoom, addToNewRoom]. The POI's own source text moves with only its `x` and `y`
 *   scalars patched, so every authored key, quote style and same-line comment survives; the delete removes only
 *   the item's own lines (block list) or its own characters plus one adjoining comma (single-line flow list).
 *   Pass both to editor.executeEdits() so Monaco applies them atomically (bottom-to-top order).
 * - A re-parent that cannot be done safely (flow-style target room or list, multi-line flow item, a flow item
 *   whose comma is on another line, overlapping edits) returns the position-only edit instead.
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

    // Cross-room move: carry the POI's own text; a refused re-parent leaves the position-only edit (A-15-1)
    const targetRoomNode = _findRoomNodeById(deckNode, targetRoom.id);
    if (!targetRoomNode) return posEdits;
    return _buildCrossRoomMove(yamlText, lineCounter, poiOwner, targetRoomNode, newX, newY) ?? posEdits;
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
