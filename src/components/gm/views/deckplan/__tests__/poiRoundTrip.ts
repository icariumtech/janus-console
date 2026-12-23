/**
 * Test helper for the POI move round-trip goldens (plans 42-15 and 42-16): parse, move, re-parse and compare
 * every key except the position. Not a test file itself (same convention as applyTextEdits.ts).
 */
import { expect } from 'vitest';
import { parse as parseYaml, parseDocument } from 'yaml';
import type { TextEdit } from '../deckplanYamlEdits';

type Plain = Record<string, unknown>;

interface PlainDeck extends Plain {
  id?: string;
  rooms?: Plain[];
  poi?: Plain[];
}

/** Assert that the text parses with no YAML error. */
export function assertParses(text: string): void {
  const doc = parseDocument(text);
  expect(doc.errors.map((e) => e.message)).toEqual([]);
}

/** Every POI of every deck, by id: `owner` is `room:<id>` or `deck`. */
export function poiIndex(text: string): Map<string, { owner: string; poi: Plain }> {
  const out = new Map<string, { owner: string; poi: Plain }>();
  const decks = ((parseYaml(text) as { decks?: PlainDeck[] } | null)?.decks ?? []) as PlainDeck[];
  for (const deck of decks) {
    for (const room of deck.rooms ?? []) {
      for (const poi of (room.poi ?? []) as Plain[]) out.set(String(poi.id), { owner: `room:${String(room.id)}`, poi });
    }
    for (const poi of deck.poi ?? []) out.set(String(poi.id), { owner: 'deck', poi });
  }
  return out;
}

/** The lines of `full` left over once `base` is matched as an in-order subsequence; null when it is not one. */
export function leftoverLines(base: string[], full: string[]): string[] | null {
  const rest: string[] = [];
  let b = 0;
  for (const line of full) {
    if (b < base.length && line === base[b]) b++;
    else rest.push(line);
  }
  return b === base.length ? rest : null;
}

/** Offset range of a 1-based line/col pair in `text`. */
function offsetOf(starts: number[], textLength: number, line: number, col: number): number {
  return line - 1 < starts.length ? starts[line - 1] + col - 1 : textLength;
}

/** Assert that no two edits overlap (each ends at or before the next starts, in file order). */
export function expectEditsDoNotOverlap(text: string, edits: readonly TextEdit[]): void {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  const ranges = edits
    .map((e) => ({
      start: offsetOf(starts, text.length, e.startLine, e.startCol),
      end: offsetOf(starts, text.length, e.endLine, e.endCol),
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < ranges.length; i++) expect(ranges[i - 1].end).toBeLessThanOrEqual(ranges[i].start);
}

const without = (obj: Plain, ...keys: string[]): Plain => {
  const copy = { ...obj };
  for (const k of keys) delete copy[k];
  return copy;
};

/**
 * Assert that `after` is `before` with one POI re-homed into `toRoomId` and its position moved to `to`, and
 * nothing else different: both texts parse, the moved POI keeps every key but `position` (an unknown position
 * key survives), every other POI, every room (minus its poi list) and the deck are deep-equal.
 */
export function expectOnlyPositionChanged(
  before: string,
  after: string,
  opts: { deckId: string; poiId: string; to: { x: number; y: number }; toRoomId: string },
): void {
  assertParses(before);
  assertParses(after);

  const idxBefore = poiIndex(before);
  const idxAfter = poiIndex(after);
  const orig = idxBefore.get(opts.poiId);
  const moved = idxAfter.get(opts.poiId);
  expect(orig, 'POI exists before').toBeDefined();
  expect(moved, 'POI exists after').toBeDefined();
  expect(moved!.owner).toBe(`room:${opts.toRoomId}`);
  expect(orig!.owner).not.toBe(moved!.owner);

  const origPos = (orig!.poi.position ?? {}) as Plain;
  expect(moved!.poi).toEqual({ ...orig!.poi, position: { ...origPos, ...opts.to } });

  expect([...idxAfter.keys()].sort()).toEqual([...idxBefore.keys()].sort());
  for (const [id, entry] of idxBefore) {
    if (id === opts.poiId) continue;
    expect(idxAfter.get(id)!.poi).toEqual(entry.poi);
  }

  const deckOf = (text: string): PlainDeck =>
    ((parseYaml(text) as { decks: PlainDeck[] }).decks ?? []).find((d) => d.id === opts.deckId)!;
  const dB = deckOf(before);
  const dA = deckOf(after);
  expect((dA.rooms ?? []).map((r) => without(r, 'poi'))).toEqual((dB.rooms ?? []).map((r) => without(r, 'poi')));
  expect(without(dA, 'rooms', 'poi')).toEqual(without(dB, 'rooms', 'poi'));
  const top = (text: string): Plain => without(parseYaml(text) as Plain, 'decks');
  expect(top(after)).toEqual(top(before));
}
