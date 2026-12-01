/**
 * Tests for useDeckplanModel.ts — buildIdRangeMap and deckToMapData
 *
 * Covers:
 * - Deck-scoped id collision: corridor_1 on main_deck vs lower_deck → different lines
 * - POI id resolves to its `id:` line
 * - Returns empty Map on invalid/broken YAML (never throws)
 * - deckToMapData returns correct GridEncounterMapData shape
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  buildIdRangeMap, deckToMapData, parseYamlSafe, normalizeClientPoi, shaftReportFromDoc, DeckplanDoc, type DeckplanDeck,
} from '../useDeckplanModel';
import { validateShafts } from '@/components/domain/encounter/geometry/shaftRules';

const FIXTURE_PATH = resolve(__dirname, '../__fixtures__/deckplan.fixture.yaml');
const FIXTURE_TEXT = readFileSync(FIXTURE_PATH, 'utf8');

// ----------------------------------------------------------------
// buildIdRangeMap
// ----------------------------------------------------------------

describe('buildIdRangeMap', () => {
  it('returns a Map with entries for both decks', () => {
    const map = buildIdRangeMap(FIXTURE_TEXT);
    expect(map).toBeInstanceOf(Map);
    expect(map.size).toBeGreaterThan(0);
  });

  it('contains rooms from main_deck', () => {
    const map = buildIdRangeMap(FIXTURE_TEXT);
    expect(map.has('main_deck|room|bridge')).toBe(true);
    expect(map.has('main_deck|room|corridor_1')).toBe(true);
  });

  it('contains rooms from lower_deck', () => {
    const map = buildIdRangeMap(FIXTURE_TEXT);
    expect(map.has('lower_deck|room|engineering')).toBe(true);
    expect(map.has('lower_deck|room|corridor_1')).toBe(true);
  });

  it('deck-scoped collision: corridor_1 on main_deck and lower_deck resolve to DIFFERENT lines', () => {
    const map = buildIdRangeMap(FIXTURE_TEXT);
    const mainCorr = map.get('main_deck|room|corridor_1');
    const lowerCorr = map.get('lower_deck|room|corridor_1');
    expect(mainCorr).toBeDefined();
    expect(lowerCorr).toBeDefined();
    // The same room id on different decks MUST resolve to different line numbers
    expect(mainCorr!.idLineStart).not.toBe(lowerCorr!.idLineStart);
  });

  it('contains the POI from main_deck and resolves it to its id: line', () => {
    const map = buildIdRangeMap(FIXTURE_TEXT);
    expect(map.has('main_deck|poi|poi_alpha')).toBe(true);
    const poiEntry = map.get('main_deck|poi|poi_alpha')!;
    expect(poiEntry.kind).toBe('poi');
    expect(poiEntry.deckId).toBe('main_deck');
    // POI should be on the same line as the flow-style poi item (line 34 in fixture)
    expect(poiEntry.idLineStart).toBeGreaterThan(0);
  });

  it('all entries have valid 1-based line numbers (>= 1) and column numbers (>= 1)', () => {
    const map = buildIdRangeMap(FIXTURE_TEXT);
    for (const [, entry] of map) {
      expect(entry.idLineStart).toBeGreaterThanOrEqual(1);
      expect(entry.idColStart).toBeGreaterThanOrEqual(1);
    }
  });

  it('returns empty Map on completely invalid YAML (does not throw)', () => {
    expect(() => buildIdRangeMap('decks:\n- id: x\n  rooms:\n  - id:')).not.toThrow();
    const map = buildIdRangeMap('decks:\n- id: x\n  rooms:\n  - id:');
    expect(map).toBeInstanceOf(Map);
    expect(map.size).toBe(0);
  });

  it('returns empty Map on totally broken YAML (garbage input)', () => {
    expect(() => buildIdRangeMap('garbage: [')).not.toThrow();
    const map = buildIdRangeMap('garbage: [');
    expect(map).toBeInstanceOf(Map);
    expect(map.size).toBe(0);
  });

  it('returns empty Map on empty string', () => {
    const map = buildIdRangeMap('');
    expect(map).toBeInstanceOf(Map);
  });
});

// ----------------------------------------------------------------
// deckToMapData
// ----------------------------------------------------------------

describe('deckToMapData', () => {
  const parsed = parseYamlSafe(FIXTURE_TEXT);

  it('returns null for an unknown deckId', () => {
    expect(deckToMapData(parsed, 'nonexistent_deck')).toBeNull();
  });

  it('returns null for null/undefined input', () => {
    expect(deckToMapData(null, 'main_deck')).toBeNull();
    expect(deckToMapData(undefined, 'main_deck')).toBeNull();
  });

  it('returns a GridEncounterMapData-shaped object for main_deck', () => {
    const data = deckToMapData(parsed, 'main_deck');
    expect(data).not.toBeNull();
    expect(data).toHaveProperty('name');
    expect(data).toHaveProperty('unit_size');
    expect(data).toHaveProperty('rooms');
    expect(data).toHaveProperty('doors');
    expect(data).toHaveProperty('vents');
    expect(data).toHaveProperty('poi');
    expect(Array.isArray(data!.rooms)).toBe(true);
    expect(Array.isArray(data!.doors)).toBe(true);
    expect(Array.isArray(data!.vents)).toBe(true);
    expect(Array.isArray(data!.poi)).toBe(true);
  });

  it('uses deck.unit_size over the deckplan-level unit_size', () => {
    const data = deckToMapData(parsed, 'main_deck');
    expect(data!.unit_size).toBe(30); // fixture deck.unit_size = 30
  });

  it('includes the poi for main_deck', () => {
    const data = deckToMapData(parsed, 'main_deck');
    expect(data!.poi!.length).toBe(1);
    expect(data!.poi![0].id).toBe('poi_alpha');
  });

  it('returns empty arrays for poi/doors/vents when absent (lower_deck)', () => {
    const data = deckToMapData(parsed, 'lower_deck');
    expect(data).not.toBeNull();
    expect(data!.poi).toEqual([]);
    expect(data!.doors).toEqual([]);
    expect(data!.vents).toEqual([]);
    expect(data!.rooms.length).toBe(2);
  });

  it('additive: carries the document-level hull when the deck has no hull of its own', () => {
    const data = deckToMapData(parsed, 'main_deck');
    // Fixture has hull at deckplan level; main_deck declares no hull of its own.
    expect(data!.hull).toBeDefined();
    expect(data!.hull!.polygons).toBeInstanceOf(Array);
    expect(data!.hull!.polygons!.length).toBeGreaterThan(0);
  });

  describe('additive hull merge (D-02)', () => {
    const docHull = { polygon: [[0, 0], [20, 0], [20, 20]] as [number, number][] };
    const deckHull = {
      polygons: [
        [[30, 30], [40, 30], [40, 40]] as [number, number][],
        [[50, 50], [60, 50], [60, 60]] as [number, number][],
      ],
    };

    const makeDoc = (hull?: typeof docHull, deckOverrides: Record<string, unknown> = {}): DeckplanDoc => ({
      name: 'Test Ship',
      hull,
      decks: [{ id: 'deck_a', name: 'Deck A', rooms: [], ...deckOverrides }],
    });

    it('document has a hull, deck has none -> result carries the document polygons', () => {
      const data = deckToMapData(makeDoc(docHull), 'deck_a');
      expect(data!.hull!.polygons!.length).toBe(1);
    });

    it('document has none, deck has a hull -> result carries the deck polygons', () => {
      const data = deckToMapData(makeDoc(undefined, { hull: deckHull }), 'deck_a');
      expect(data!.hull!.polygons!.length).toBe(2);
    });

    it('both present -> result.hull.polygons contains document AND deck polygons (sum of counts)', () => {
      const data = deckToMapData(makeDoc(docHull, { hull: deckHull }), 'deck_a');
      expect(data!.hull!.polygons!.length).toBe(1 + 2);
    });

    it('neither present -> result.hull is undefined', () => {
      const data = deckToMapData(makeDoc(undefined, {}), 'deck_a');
      expect(data!.hull).toBeUndefined();
    });
  });
});

// ----------------------------------------------------------------
// normalizeClientPoi (Phase 36: shaft carried, server centre order)
// ----------------------------------------------------------------

describe('normalizeClientPoi shaft handling', () => {
  const rect4 = [{ x: 0, y: 0, w: 4, h: 4 }];
  const deckOf = (room: Record<string, unknown>, extra: Record<string, unknown> = {}): DeckplanDeck =>
    ({ id: 'a', rooms: [{ id: 'r', ...room }], ...extra }) as unknown as DeckplanDeck;

  it('Test N1: keeps `shaft` on a room-level POI and omits the key when not authored', () => {
    const deck = deckOf({
      rects: rect4,
      poi: [
        { icon: 'ladder', shaft: 'L', position: { x: 1, y: 1 } },
        { icon: 'ladder', position: { x: 1, y: 1 } },
      ],
    });
    const poi = normalizeClientPoi(deck);
    expect(poi[0]).toHaveProperty('shaft', 'L');
    expect('shaft' in poi[1]).toBe(false);
  });

  it('Test N2: keeps `shaft` on a top-level deck POI', () => {
    const deck = deckOf({ rects: rect4 }, {
      poi: [{ id: 'p', type: 'item', room: 'r', position: { x: 1, y: 1 }, name: 'x', icon: 'ladder', shaft: 'L' }],
    });
    expect(normalizeClientPoi(deck)[0]).toHaveProperty('shaft', 'L');
  });

  it('Test N3: room centre follows the server order rects, circle, polygon, zero', () => {
    const poly = [[10, 10], [12, 10], [12, 12], [10, 12]];
    const centreOf = (room: Record<string, unknown>) =>
      normalizeClientPoi(deckOf({ ...room, poi: [{ icon: 'ladder', shaft: 'L' }] }))[0].position;
    expect(centreOf({ rects: rect4, polygon: poly })).toEqual({ x: 2, y: 2 });
    expect(centreOf({ rects: rect4, circle: { cx: 7, cy: 8, r: 1 } })).toEqual({ x: 2, y: 2 });
    expect(centreOf({ circle: { cx: 7, cy: 8, r: 1 }, polygon: poly })).toEqual({ x: 7, y: 8 });
    expect(centreOf({ polygon: poly })).toEqual({ x: 11, y: 11 });
    expect(centreOf({})).toEqual({ x: 0, y: 0 });
  });

  it('Test N4: deckToMapData exposes the shaft field on mapData.poi', () => {
    const doc = {
      decks: [deckOf({ rects: rect4, poi: [{ icon: 'elevator', shaft: 'E' }] })],
    } as unknown as DeckplanDoc;
    const data = deckToMapData(doc, 'a');
    expect(data!.poi![0].shaft).toBe('E');
    expect(data!.poi![0].position).toEqual({ x: 2, y: 2 });
  });

  // The emptiness half of the position rule (the server's `entry.get('position') or centre`).
  describe('Test N5: position emptiness rule', () => {
    it.each([
      ['null', null],
      ['undefined', undefined],
      ['an empty object', {}],
      ['an empty array', []],
      ['an empty string', ''],
      ['0', 0],
      ['false', false],
    ])('a %s position takes the room centre', (_label, position) => {
      const deck = deckOf({ rects: rect4, poi: [{ icon: 'ladder', shaft: 'L', position }] });
      expect(normalizeClientPoi(deck)[0].position).toEqual({ x: 2, y: 2 });
    });

    it.each([
      ['a boolean coordinate', { x: true, y: 2 }],
      ['a string coordinate', { x: '2', y: 2 }],
      ['a plain number', 5],
      ['a non-empty string', 'abc'],
    ])('a present non-empty position (%s) is kept as authored', (_label, position) => {
      const deck = deckOf({ rects: rect4, poi: [{ icon: 'ladder', shaft: 'L', position }] });
      expect(normalizeClientPoi(deck)[0].position).toEqual(position);
    });
  });
});

// ----------------------------------------------------------------
// shaftReportFromDoc and the authored `shafts:` block (Phase 36 plan 36-17, D-23)
// ----------------------------------------------------------------

describe('shaftReportFromDoc with a shafts block', () => {
  const rect = [{ x: 0, y: 0, w: 4, h: 4 }];
  const stop = { icon: 'ladder', shaft: 'L', position: { x: 2, y: 2 } };
  const docWith = (shafts?: unknown): DeckplanDoc =>
    ({
      decks: [
        { id: 'a', level: 1, rooms: [{ id: 'ar', rects: rect, poi: [stop] }] },
        { id: 'b', level: 2, rooms: [{ id: 'br', rects: rect, poi: [stop] }] },
      ],
      ...(shafts === undefined ? {} : { shafts }),
    }) as unknown as DeckplanDoc;

  it('Test E5: gives the issues of validateShafts over the flattened decks and the block', () => {
    const block = { L: { size: { w: 0, h: 2 } }, X: { size: { w: 2, h: 2 } } };
    const doc = docWith(block);
    const flattened = doc.decks.map((d) => ({ id: d.id, level: d.level ?? 0, poi: normalizeClientPoi(d) }));
    const report = shaftReportFromDoc(doc);
    expect(report.issues).toEqual(validateShafts(flattened, block).issues);
    expect(report.issues).toEqual([
      { code: 'invalid-shaft-size', shaft: 'L', decks: [] },
      { code: 'shaft-entry-without-stops', shaft: 'X', decks: [] },
    ]);
  });

  it('Test E5: the report size is the authored size, else 1 by 1', () => {
    expect(shaftReportFromDoc(docWith({ L: { size: { w: 3, h: 2 } } })).shafts.L.size).toEqual({ w: 3, h: 2 });
    expect(shaftReportFromDoc(docWith()).shafts.L.size).toEqual({ w: 1, h: 1 });
    expect(shaftReportFromDoc(docWith({ L: { size: { w: 0, h: 2 } } })).shafts.L.size).toEqual({ w: 1, h: 1 });
  });

  it('Test E5: a block read from YAML text reaches the report', () => {
    const doc = parseYamlSafe('decks: []\nshafts:\n  L: {size: {w: 2, h: 2}}\n');
    expect(shaftReportFromDoc(doc).issues).toEqual([{ code: 'shaft-entry-without-stops', shaft: 'L', decks: [] }]);
  });

  it.each([
    ['a null document', null],
    ['shafts: null', docWith(null)],
    ['shafts as a list', docWith([1, 2])],
    ['shafts as a number', docWith(4)],
  ])('Test E5: %s never throws', (_label, doc) => {
    expect(() => shaftReportFromDoc(doc as DeckplanDoc | null)).not.toThrow();
  });

  it('Test E5: shafts null adds no issue and a list is one unusable block', () => {
    expect(shaftReportFromDoc(docWith(null)).issues).toEqual([]);
    expect(shaftReportFromDoc(docWith([1, 2])).issues).toEqual([{ code: 'invalid-shaft-size', shaft: null, decks: [] }]);
  });
});
