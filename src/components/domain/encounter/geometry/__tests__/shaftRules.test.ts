/**
 * shaftRules — the TypeScript mirror of core/encounter_shafts.py (Phase 36 plan 05).
 *
 * V1 holds the mirror to the shared golden file `core/tests/fixtures/shaft_vectors.json`, so
 * the Python and TypeScript rule sets cannot drift apart.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  validateShafts,
  shaftKind,
  ISSUE_ORDER,
  SHAFT_ALIGN_TOLERANCE_CELLS,
  SHAFT_SIZE_MAX_CELLS,
  DEFAULT_SHAFT_SIZE,
  normalizeShaftSize,
  normalizeShaftSizes,
  type ShaftRulesDeck,
  type ShaftIssue,
} from '../shaftRules';
import { normalizeClientPoi, shaftReportFromDoc, type DeckplanDeck, type DeckplanDoc } from '@/components/gm/views/deckplan/useDeckplanModel';

interface VectorCase {
  name: string;
  decks: Array<Record<string, unknown>>;
  expect: {
    issues: unknown[];
    shafts: Record<string, { kind: string; stops: Array<{ deck: string; x: number; y: number; icon: string }> }>;
  };
}

const VECTORS_PATH = resolve(process.cwd(), 'core/tests/fixtures/shaft_vectors.json');
const VECTORS = JSON.parse(readFileSync(VECTORS_PATH, 'utf8')) as { tolerance: number; cases: VectorCase[] };

// The vector names 36-02 shipped. Adding a vector means adding its name here too.
const REQUIRED_NAMES = [
  'two-deck-ladder-ok', 'centre-fallback-rects', 'centre-order-rects-before-polygon', 'centre-circle',
  'centre-polygon', 'empty-position-falls-back-to-centre', 'pass-through-three-decks',
  'tolerance-boundary-inclusive', 'tolerance-exceeded', 'tolerance-euclidean-not-chebyshev', 'single-stop',
  'mixed-kinds', 'ladder-variants-one-kind', 'elevator-variants-one-kind', 'icon-not-ladder',
  'icon-prefix-is-not-a-match', 'room-id-elevator-is-not-an-icon', 'duplicate-stop-on-deck',
  'invalid-shaft-id', 'unresolved-position-top-level', 'bool-and-string-position-rejected',
  'level-order-not-list-order', 'two-shafts-independent', 'top-level-poi-with-explicit-position-valid',
  'no-shaft-no-noise', 'shaft-id-is-case-sensitive', 'mixed-kinds-and-misaligned-both-reported',
  'issue-sort-null-shaft-first',
];

function toRulesDecks(decks: Array<Record<string, unknown>>): ShaftRulesDeck[] {
  return decks.map((deck) => ({
    id: deck.id as string,
    level: typeof deck.level === 'number' && Number.isFinite(deck.level) ? deck.level : 0,
    poi: normalizeClientPoi(deck as unknown as DeckplanDeck),
  }));
}

describe('Test V1: golden vector parity with core/encounter_shafts.py', () => {
  it('reads at least 26 uniquely named cases covering every required name', () => {
    const names = VECTORS.cases.map((c) => c.name);
    expect(names.length).toBeGreaterThanOrEqual(26);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual([...REQUIRED_NAMES].sort());
    expect(names).toContain('empty-position-falls-back-to-centre');
  });

  it('uses the same tolerance as the golden file', () => {
    expect(VECTORS.tolerance).toBe(SHAFT_ALIGN_TOLERANCE_CELLS);
  });

  it.each(VECTORS.cases.map((c) => [c.name, c] as const))('%s', (_name, vector) => {
    const report = validateShafts(toRulesDecks(vector.decks));
    expect(report.issues).toEqual(vector.expect.issues);
    const shafts: Record<string, unknown> = {};
    for (const [id, shaft] of Object.entries(report.shafts)) {
      shafts[id] = {
        kind: shaft.kind,
        stops: shaft.stops.map((s) => ({ deck: s.deck, x: s.x, y: s.y, icon: s.icon })),
      };
    }
    expect(shafts).toEqual(vector.expect.shafts);
  });
});

describe('Test V2: shaftKind', () => {
  it('names the three ladder icons and the three elevator icons', () => {
    for (const icon of ['ladder', 'ladder top', 'ladder bottom']) expect(shaftKind(icon)).toBe('ladder');
    for (const icon of ['elevator', 'elevator to top', 'elevator to bottom']) expect(shaftKind(icon)).toBe('elevator');
  });

  it.each(['ladder rung', 'Ladder', 'ladders', 'elevator shaft', '', null, 5, undefined])(
    'gives null for %s',
    (icon) => {
      expect(shaftKind(icon)).toBeNull();
    },
  );
});

describe('Test V3: coordinates handed to validateShafts directly', () => {
  const good = { id: 'b', level: 2, poi: [{ icon: 'ladder', shaft: 'L', position: { x: 2, y: 2 } }] };
  const unresolvedFor = (poi: unknown[]) =>
    validateShafts([{ id: 'a', level: 1, poi }, good]).issues.filter((i) => i.code === 'unresolved-position');

  it.each([
    ['NaN x', { x: Number.NaN, y: 2 }],
    ['Infinity y', { x: 2, y: Number.POSITIVE_INFINITY }],
    ['boolean x', { x: true, y: 2 }],
    ['string x', { x: '2', y: 2 }],
  ])('%s is unresolved-position and the shaft is not drawn', (_label, position) => {
    const report = validateShafts([{ id: 'a', level: 1, poi: [{ icon: 'ladder', shaft: 'L', position }] }, good]);
    expect(report.issues).toEqual([{ code: 'unresolved-position', shaft: 'L', decks: ['a'] }]);
    expect(report.shafts).toEqual({});
  });

  it('an entry with no position (the top-level case, no centre fallback) is unresolved', () => {
    expect(unresolvedFor([{ icon: 'ladder', shaft: 'L' }])).toEqual([
      { code: 'unresolved-position', shaft: 'L', decks: ['a'] },
    ]);
  });
});

describe('Test V4: validateShafts never throws', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an empty list', []],
    ['a non-array poi', [{ id: 'a', level: 1, poi: 'ladder' }]],
    ['poi entries that are null, numbers and strings', [{ id: 'a', level: 1, poi: [null, 5, 'x', undefined, []] }]],
    ['a deck without an id', [{ level: 1, poi: [{ icon: 'ladder', shaft: 'L', position: { x: 1, y: 1 } }] }]],
    ['decks that are not objects', [null, 5, 'a', []]],
  ])('%s', (_label, decks) => {
    expect(() => validateShafts(decks as unknown as ShaftRulesDeck[])).not.toThrow();
    const report = validateShafts(decks as unknown as ShaftRulesDeck[]);
    expect(Array.isArray(report.issues)).toBe(true);
    expect(typeof report.shafts).toBe('object');
  });

  it('treats a non-finite or boolean level as 0 and orders by the real levels', () => {
    const stop = (x: number) => [{ icon: 'ladder', shaft: 'L', position: { x, y: 0 } }];
    const report = validateShafts([
      { id: 'top', level: 2, poi: stop(0) },
      { id: 'weird', level: true as unknown as number, poi: stop(0) },
      { id: 'nan', level: Number.NaN, poi: stop(0) },
    ]);
    expect(report.shafts.L.stops.map((s) => s.deck)).toEqual(['weird', 'nan', 'top']);
  });

  it('a shaft id such as __proto__ is an ordinary id', () => {
    const poi = [{ icon: 'ladder', shaft: '__proto__', position: { x: 1, y: 1 } }];
    const report = validateShafts([{ id: 'a', level: 1, poi }, { id: 'b', level: 2, poi }]);
    expect(Object.keys(report.shafts)).toEqual(['__proto__']);
  });
});

describe('Test V5: validateShafts does not mutate its input', () => {
  it('leaves decks and poi objects deep-equal to a clone taken before', () => {
    const decks = toRulesDecks(VECTORS.cases.find((c) => c.name === 'mixed-kinds-and-misaligned-both-reported')!.decks);
    const before = structuredClone(decks);
    validateShafts(decks);
    expect(decks).toEqual(before);
  });
});

describe('Test V6: constants', () => {
  it('ISSUE_ORDER lists the nine codes in the canonical order', () => {
    expect([...ISSUE_ORDER]).toEqual([
      'misaligned', 'icon-not-ladder-or-elevator', 'mixed-kinds', 'single-stop',
      'duplicate-stop-on-deck', 'invalid-shaft-id', 'unresolved-position',
      'invalid-shaft-size', 'shaft-entry-without-stops',
    ]);
  });

  it('SHAFT_ALIGN_TOLERANCE_CELLS is 1', () => {
    expect(SHAFT_ALIGN_TOLERANCE_CELLS).toBe(1);
  });
});

describe('Test V7: shaftReportFromDoc', () => {
  const rect = [{ x: 0, y: 0, w: 4, h: 4 }];
  const doc = {
    decks: [
      { id: 'a', level: 1, rooms: [{ id: 'ar', rects: rect, poi: [{ icon: 'ladder', shaft: 'L', position: { x: 2, y: 2 } }] }] },
      { id: 'b', level: 2, rooms: [{ id: 'br', rects: rect, poi: [{ icon: 'ladder', shaft: 'L', position: { x: 5, y: 2 } }] }] },
    ],
  } as unknown as DeckplanDoc;

  it('reports a misaligned shaft naming both deck ids', () => {
    expect(shaftReportFromDoc(doc).issues).toEqual([{ code: 'misaligned', shaft: 'L', decks: ['a', 'b'] }]);
  });

  it('returns an empty report for null and for a malformed document', () => {
    expect(shaftReportFromDoc(null)).toEqual({ issues: [], shafts: {} });
    expect(shaftReportFromDoc({ decks: 'nope' } as unknown as DeckplanDoc)).toEqual({ issues: [], shafts: {} });
  });
});

// Phase 36 plan 36-13 (D-23): the size of a shaft footprint in grid cells. Only a finite number
// above 0 and within the cap counts; anything else is the 1 by 1 default.
describe('normalizeShaftSize (Test S1, D-23, T-36-29)', () => {
  it('names the cap 20 and a frozen 1 by 1 default', () => {
    expect(SHAFT_SIZE_MAX_CELLS).toBe(20);
    expect(DEFAULT_SHAFT_SIZE).toEqual({ w: 1, h: 1 });
    expect(Object.isFrozen(DEFAULT_SHAFT_SIZE)).toBe(true);
  });

  it.each([
    [{ w: 3, h: 2 }, { w: 3, h: 2 }],
    [{ w: 0.5, h: 20 }, { w: 0.5, h: 20 }],
    [{ w: 20, h: 20 }, { w: 20, h: 20 }],
    [{ w: 1, h: 1 }, { w: 1, h: 1 }],
  ])('accepts %j', (raw, expected) => {
    expect(normalizeShaftSize(raw)).toEqual(expected);
  });

  it('returns a new object and drops extra keys', () => {
    const raw = { w: 3, h: 2, extra: 'x' };
    const got = normalizeShaftSize(raw);
    expect(got).toEqual({ w: 3, h: 2 });
    expect(got).not.toBe(raw);
    expect(Object.keys(got as object)).toEqual(['w', 'h']);
  });

  const bad: [string, unknown][] = [
    ['over the cap', { w: 20.0001, h: 1 }],
    ['h over the cap', { w: 1, h: 20.0001 }],
    ['zero w', { w: 0, h: 1 }],
    ['zero h', { w: 1, h: 0 }],
    ['negative w', { w: -1, h: 1 }],
    ['negative h', { w: 1, h: -2 }],
    ['NaN', { w: NaN, h: 1 }],
    ['Infinity', { w: 1, h: Infinity }],
    ['-Infinity', { w: -Infinity, h: 1 }],
    ['true', { w: true, h: 1 }],
    ['false', { w: 1, h: false }],
    ['a string', { w: '3', h: 1 }],
    ['null w', { w: null, h: 1 }],
    ['undefined h', { w: 1, h: undefined }],
    ['a missing w', { h: 2 }],
    ['a missing h', { w: 2 }],
    ['an empty object', {}],
    ['an array', [3, 2]],
    ['a string value', '3x2'],
    ['a number', 5],
    ['null', null],
    ['undefined', undefined],
  ];
  it.each(bad)('gives null for %s', (_name, raw) => {
    expect(normalizeShaftSize(raw)).toBeNull();
  });

  it('gives null and never throws for an object whose getter throws', () => {
    const hostile = Object.defineProperty({ h: 1 }, 'w', {
      enumerable: true,
      get() {
        throw new Error('boom');
      },
    });
    expect(() => normalizeShaftSize(hostile)).not.toThrow();
    expect(normalizeShaftSize(hostile)).toBeNull();
  });
});

// Phase 36 plan 36-17 (D-23, D-15): the size rule and the two block issues, held to the Python rule set by
// the golden file `core/tests/fixtures/shaft_size_vectors.json` (read only here; plan 36-19 owns it).
interface SizeVectorCase {
  name: string;
  decks: Array<Record<string, unknown>>;
  shafts?: unknown;
  expect: { issues: ShaftIssue[]; sizes: Record<string, { w: number; h: number }> };
}

const SIZE_VECTORS_PATH = resolve(process.cwd(), 'core/tests/fixtures/shaft_size_vectors.json');
const SIZE_VECTORS = JSON.parse(readFileSync(SIZE_VECTORS_PATH, 'utf8')) as { max_cells: number; cases: SizeVectorCase[] };

// The names 36-19 pinned. The file may hold more cases; each one is still checked below.
const SIZE_REQUIRED_NAMES = [
  'size-3x2-ok', 'no-entry-defaults-1x1', 'fractional-size-ok', 'max-cells-inclusive', 'over-cap-w',
  'over-cap-h', 'huge-size-literal', 'zero-w', 'negative-h', 'boolean-w', 'string-h', 'null-w', 'missing-h',
  'missing-size-key', 'size-not-a-mapping', 'entry-not-a-mapping', 'block-not-a-mapping', 'empty-id-key',
  'entry-without-stops', 'entry-matches-only-an-ignored-icon', 'invalid-size-and-no-stops',
  'invalid-size-shaft-still-drawn-1x1', 'entry-for-single-stop-shaft', 'ids-are-case-sensitive',
  'extra-keys-ignored', 'two-shafts-independent-sizes', 'null-and-empty-block-no-issues',
  'prototype-like-ids-are-ordinary',
];

describe('Test E2: golden size vector parity with core/encounter_shafts.py (shaft_size_vectors)', () => {
  it('reads at least 28 uniquely named cases covering every required name', () => {
    const names = SIZE_VECTORS.cases.map((c) => c.name);
    expect(names.length).toBeGreaterThanOrEqual(28);
    expect(new Set(names).size).toBe(names.length);
    for (const name of SIZE_REQUIRED_NAMES) expect(names).toContain(name);
  });

  it('uses the same cap as the golden file', () => {
    expect(SIZE_VECTORS.max_cells).toBe(SHAFT_SIZE_MAX_CELLS);
  });

  it.each(SIZE_VECTORS.cases.map((c) => [c.name, c] as const))('%s', (_name, vector) => {
    const report = validateShafts(toRulesDecks(vector.decks), vector.shafts);
    expect(report.issues).toEqual(vector.expect.issues);
    // fromEntries defines own properties, so an id such as `__proto__` stays an ordinary key.
    const sizes = Object.fromEntries(Object.entries(report.shafts).map(([id, shaft]) => [id, shaft.size]));
    expect(sizes).toEqual(vector.expect.sizes);
  });
});

// Test E4: what JSON cannot say, and the no-block guarantee. The one Python-only branch (a non-string YAML key)
// has no TypeScript counterpart: the YAML parse of the editor makes every key a string.
describe('Test E4: size rule edges only TypeScript can express (D-23, T-36-12, T-36-40)', () => {
  const aligned = (id: string): ShaftRulesDeck[] => [
    { id: 'a', level: 1, poi: [{ icon: 'ladder', shaft: id, position: { x: 2, y: 2 } }] },
    { id: 'b', level: 2, poi: [{ icon: 'ladder', shaft: id, position: { x: 2, y: 2 } }] },
  ];
  const sizeIssue = (shaft: string | null): ShaftIssue => ({ code: 'invalid-shaft-size', shaft, decks: [] });

  it('ISSUE_ORDER is the nine codes with the two new ones last', () => {
    expect(ISSUE_ORDER).toHaveLength(9);
    expect(ISSUE_ORDER.slice(-2)).toEqual(['invalid-shaft-size', 'shaft-entry-without-stops']);
  });

  it('with no block (undefined and null) every shaft golden case has the same issues and only gains a 1 by 1 size', () => {
    for (const vector of VECTORS.cases) {
      const decks = toRulesDecks(vector.decks);
      const plain = validateShafts(decks);
      for (const report of [validateShafts(decks, undefined), validateShafts(decks, null)]) {
        expect(report.issues).toEqual(plain.issues);
        expect(report.issues.some((i) => i.code === 'invalid-shaft-size' || i.code === 'shaft-entry-without-stops')).toBe(false);
        expect(Object.keys(report.shafts)).toEqual(Object.keys(plain.shafts));
        for (const shaft of Object.values(report.shafts)) expect(shaft.size).toEqual({ w: 1, h: 1 });
      }
      expect(plain.issues).toEqual(vector.expect.issues);
    }
  });

  it.each([
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['Number.MAX_VALUE', Number.MAX_VALUE],
    ['a boxed Number', new Number(2)],
  ])('%s as w gives invalid-shaft-size for that id and the 1 by 1 default', (_label, w) => {
    const report = validateShafts(aligned('L'), { L: { size: { w, h: 2 } } });
    expect(report.issues).toEqual([sizeIssue('L')]);
    expect(report.shafts.L.size).toEqual({ w: 1, h: 1 });
  });

  it.each(['w', 'h'])('a getter that throws for %s is an unusable size and never throws', (side) => {
    const size = Object.defineProperty({ w: 2, h: 2 }, side, {
      enumerable: true,
      get() {
        throw new Error('boom');
      },
    });
    expect(() => validateShafts(aligned('L'), { L: { size } })).not.toThrow();
    const report = validateShafts(aligned('L'), { L: { size } });
    expect(report.issues).toEqual([sizeIssue('L')]);
    expect(report.shafts.L.size).toEqual({ w: 1, h: 1 });
  });

  it('a getter that throws for the entry or its size is an unusable size', () => {
    const block = Object.defineProperty({}, 'L', {
      enumerable: true,
      get() {
        throw new Error('boom');
      },
    });
    const entry = Object.defineProperty({}, 'size', {
      enumerable: true,
      get() {
        throw new Error('boom');
      },
    });
    expect(validateShafts(aligned('L'), block).issues).toEqual([sizeIssue('L')]);
    expect(validateShafts(aligned('L'), { L: entry }).issues).toEqual([sizeIssue('L')]);
  });

  it('reads a prototype-less block and the own entries of a class instance', () => {
    const bare = Object.assign(Object.create(null), { L: { size: { w: 3, h: 2 } } });
    expect(validateShafts(aligned('L'), bare)).toMatchObject({ issues: [], shafts: { L: { size: { w: 3, h: 2 } } } });
    class Block {
      L = { size: { w: 4, h: 4 } };
    }
    expect(validateShafts(aligned('L'), new Block())).toMatchObject({ issues: [], shafts: { L: { size: { w: 4, h: 4 } } } });
  });

  it('a Map has no own entries: it is read as an empty block, with no issue and no throw', () => {
    const report = validateShafts(aligned('L'), new Map([['L', { size: { w: 3, h: 2 } }]]));
    expect(report.issues).toEqual([]);
    expect(report.shafts.L.size).toEqual({ w: 1, h: 1 });
  });

  it('a Proxy whose traps throw is one unusable block, never an exception', () => {
    const boom = () => {
      throw new Error('trap');
    };
    const hostile = new Proxy({}, { ownKeys: boom, get: boom, getOwnPropertyDescriptor: boom, has: boom });
    expect(() => validateShafts(aligned('L'), hostile)).not.toThrow();
    const report = validateShafts(aligned('L'), hostile);
    expect(report.issues).toEqual([sizeIssue(null)]);
    expect(report.shafts.L.size).toEqual({ w: 1, h: 1 });
    expect(Object.keys(normalizeShaftSizes(hostile))).toEqual([]);
  });

  it('an array with a size property is not a block, and as an entry it is not usable', () => {
    const withSize = Object.assign([], { size: { w: 3, h: 2 } });
    expect(validateShafts(aligned('L'), withSize).issues).toEqual([sizeIssue(null)]);
    expect(validateShafts(aligned('L'), { L: withSize }).issues).toEqual([sizeIssue('L')]);
  });

  it('a cyclic entry is unusable and never loops', () => {
    const entry: Record<string, unknown> = {};
    entry.size = entry;
    entry.self = entry;
    expect(validateShafts(aligned('L'), { L: entry }).issues).toEqual([sizeIssue('L')]);
  });

  it('never mutates the decks or the block', () => {
    const decks = aligned('L');
    const block = { L: { size: { w: 0, h: 2 } }, X: { size: { w: 2, h: 2 } } };
    const decksBefore = structuredClone(decks);
    const blockBefore = structuredClone(block);
    validateShafts(decks, block);
    expect(decks).toEqual(decksBefore);
    expect(block).toEqual(blockBefore);
  });

  it('the returned shafts are prototype-free, so __proto__ and constructor are ordinary shaft ids', () => {
    const block = JSON.parse('{"__proto__": {"size": {"w": 2, "h": 3}}, "constructor": {"size": {"w": 4, "h": 1}}}');
    const decks = [...aligned('__proto__')].map((deck, i) => ({
      ...deck,
      poi: [
        ...(deck.poi as unknown[]),
        { icon: 'ladder', shaft: 'constructor', position: { x: 5 + i * 0.5, y: 5 } },
      ],
    }));
    const report = validateShafts(decks, block);
    expect(Object.getPrototypeOf(report.shafts)).toBeNull();
    expect(report.issues).toEqual([]);
    expect(Object.getOwnPropertyDescriptor(report.shafts, '__proto__')?.value.size).toEqual({ w: 2, h: 3 });
    expect(Object.getOwnPropertyDescriptor(report.shafts, 'constructor')?.value.size).toEqual({ w: 4, h: 1 });
    expect(Object.getPrototypeOf(normalizeShaftSizes(block))).toBeNull();
  });

  it('keeps a usable float size as authored, in a new object', () => {
    const size = { w: 2.5, h: 0.25 };
    const report = validateShafts(aligned('L'), { L: { size } });
    expect(report.shafts.L.size).toEqual({ w: 2.5, h: 0.25 });
    expect(report.shafts.L.size).not.toBe(size);
    expect(report.shafts.L.size).not.toBe(DEFAULT_SHAFT_SIZE);
  });

  it('every drawable shaft gets its own default size object', () => {
    const report = validateShafts([...aligned('L')].concat(aligned('M')).map((d, i) => ({ ...d, id: `${d.id}${i}` })));
    expect(Object.keys(report.shafts)).toEqual(['L', 'M']);
    expect(report.shafts.L.size).not.toBe(report.shafts.M.size);
  });
});
