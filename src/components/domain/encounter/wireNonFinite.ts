/**
 * wireNonFinite: finds the numbers JSON cannot carry in the decks the 2D map holds (quick task 261204-cq4).
 *
 * YAML can author `.nan`, `.inf` and `-.inf`. The server (core/wire_json.py) sends each one as the string
 * 'NaN', 'Infinity' or '-Infinity' so the event still parses. A string in a numeric slot is never a valid
 * number, so the map is refused with the deckplan fault screen instead of being drawn from it (an active
 * `unit_size` of 'NaN' used to throw during render and blank the display).
 *
 * Only numeric slots are read: `unit_size`, `level`, rect x/y/w/h, circle cx/cy/r, polygon points and hole
 * rings. Names and ids are never scanned, so a room called 'Infinity' or 'NaN' cannot trigger a refusal.
 *
 * Pure module: no React, never mutates its input, never throws on malformed data, and reads the fixed shapes
 * only (no recursion over arbitrary depth).
 */

/** The three strings the server writes for a non-finite number. */
export const WIRE_NON_FINITE: readonly string[] = ['NaN', 'Infinity', '-Infinity'];

const HEADING = 'Non-finite number in deck data: the server sent a value that is not a finite number.';
const CLOSING = 'Replace .nan, .inf and -.inf with a finite number in deckplan.yaml.';

/** True when `value` is one of the three wire spellings of a non-finite number. */
export function isWireNonFinite(value: unknown): value is string {
  return typeof value === 'string' && WIRE_NON_FINITE.includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The first wire-spelled non-finite among `keys` of `record`, or undefined. */
function firstIn(record: unknown, keys: readonly string[]): string | undefined {
  if (!isRecord(record)) return undefined;
  for (const key of keys) {
    const value = record[key];
    if (isWireNonFinite(value)) return value;
  }
  return undefined;
}

/** The first wire-spelled non-finite in one ring of `[x, y]` points, or undefined. */
function firstInRing(ring: unknown): string | undefined {
  if (!Array.isArray(ring)) return undefined;
  for (const point of ring) {
    if (!Array.isArray(point)) continue;
    for (const coordinate of point) if (isWireNonFinite(coordinate)) return coordinate;
  }
  return undefined;
}

/** The first wire-spelled non-finite in a room's rects, circle, polygon or holes, or undefined. */
function firstInRoom(room: Record<string, unknown>): string | undefined {
  if (Array.isArray(room.rects)) {
    for (const rect of room.rects) {
      const hit = firstIn(rect, ['x', 'y', 'w', 'h']);
      if (hit !== undefined) return hit;
    }
  }
  const circle = firstIn(room.circle, ['cx', 'cy', 'r']);
  if (circle !== undefined) return circle;
  const polygon = firstInRing(room.polygon);
  if (polygon !== undefined) return polygon;
  if (Array.isArray(room.holes)) {
    for (const ring of room.holes) {
      const hit = firstInRing(ring);
      if (hit !== undefined) return hit;
    }
  }
  return undefined;
}

/**
 * The GM lines for decks whose `unit_size`, `level` or room geometry holds a wire-spelled non-finite number:
 * the heading, one line per deck number (`<deck id>: unit_size NaN`) and per room (`<deck id>: room <room id>
 * NaN`, first hit per room), then the closing line. [] when there is nothing to say or `decks` is not an array.
 */
export function wireNonFiniteLines(decks: unknown): string[] {
  if (!Array.isArray(decks)) return [];
  const lines: string[] = [];
  for (const deck of decks) {
    if (!isRecord(deck)) continue;
    const deckId = typeof deck.id === 'string' ? deck.id : '';
    for (const key of ['unit_size', 'level']) {
      const value = deck[key];
      if (isWireNonFinite(value)) lines.push(`${deckId}: ${key} ${value}`);
    }
    if (!Array.isArray(deck.rooms)) continue;
    for (const room of deck.rooms) {
      if (!isRecord(room)) continue;
      const hit = firstInRoom(room);
      if (hit !== undefined) lines.push(`${deckId}: room ${typeof room.id === 'string' ? room.id : ''} ${hit}`);
    }
  }
  return lines.length === 0 ? [] : [HEADING, ...lines, CLOSING];
}
