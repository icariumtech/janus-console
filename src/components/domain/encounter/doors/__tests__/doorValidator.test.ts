/**
 * doorValidator — the TypeScript mirror of core/door_contract.py (Phase 37 plan 08).
 *
 * Held to the shared golden file `core/tests/fixtures/door_structure_vectors.json`, so the Python
 * and TypeScript structural rules cannot drift apart. Vectors compare code, label and deck only,
 * never message text.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { parse as parseYaml } from 'yaml';
import { doorLabel, validateDeckDoors, validateDoorStructure } from '../doorValidator';

interface VectorCase {
  name: string;
  decks: unknown;
  expected: Array<{ code: string; label: string; deck: string | null }>;
}

const VECTORS_PATH = resolve(process.cwd(), 'core/tests/fixtures/door_structure_vectors.json');
const VECTORS = JSON.parse(readFileSync(VECTORS_PATH, 'utf8')) as { cases: VectorCase[] };

// The vector names 37-01 shipped. Adding a vector means adding its name here too.
const REQUIRED_NAMES = [
  'valid-position-door', 'all-five-statuses-ok', 'along-door', 'along-and-position',
  'missing-position-and-along', 'incomplete-position', 'boolean-position-value', 'string-position-value',
  'missing-id', 'empty-string-id', 'whitespace-id', 'non-string-id', 'null-id',
  'duplicate-id-same-deck', 'duplicate-id-across-decks', 'case-sensitive-ids-distinct',
  'unknown-status-BROKEN', 'lowercase-status', 'empty-string-status', 'numeric-status',
  'absent-status-ok', 'null-status-rejected', 'empty-decks', 'null-decks', 'null-doors',
  'missing-doors-key', 'non-mapping-deck', 'no-id-label-uses-rooms',
  'no-id-no-rooms-label-uses-index', 'empty-rooms-label-uses-index', 'multiple-errors-order',
  'deck-without-id-reports-null-deck',
];

const REPO_DECKPLANS = [
  'data/campaign/ship/deckplan.yaml',
  'data/galaxy/kepler-442/kepler-442b/base_alpha/deckplan.yaml',
  'data/ships/cronus/deckplan.yaml',
  'data/ships/demeter/deckplan.yaml',
  'data/ships/patrol_gunboat/deckplan.yaml',
  'data/ships/somnus/deckplan.yaml',
];

describe('golden vector parity with core/door_contract.py', () => {
  it('reads at least 20 uniquely named vectors covering every required name', () => {
    const names = VECTORS.cases.map((c) => c.name);
    expect(names.length).toBeGreaterThanOrEqual(20);
    expect(new Set(names).size).toBe(names.length);
    for (const required of REQUIRED_NAMES) {
      expect(names, `vector ${required} was removed from the shared file`).toContain(required);
    }
  });

  for (const vector of VECTORS.cases) {
    it(`vector ${vector.name}`, () => {
      const issues = validateDoorStructure(vector.decks).map((i) => ({
        code: i.code,
        label: i.label,
        deck: i.deckId,
      }));
      expect(issues).toEqual(vector.expected);
    });
  }
});

describe('validateDeckDoors', () => {
  const pos = { x: 1, y: 2, angle: 0 };

  it('reports a single deck without needing the other decks', () => {
    const issues = validateDeckDoors([{ id: 'd1', rooms: ['a', 'b'], along: 0.5 }], 'main');
    expect(issues.map((i) => [i.code, i.label, i.deckId])).toEqual([['along', 'd1', 'main']]);
  });

  it('finds a duplicate id inside the deck but not across decks', () => {
    const doors = [
      { id: 'd1', rooms: ['a', 'b'], position: pos },
      { id: 'd1', rooms: ['b', 'c'], position: pos },
    ];
    expect(validateDeckDoors(doors, 'main').map((i) => i.code)).toEqual(['duplicate-id']);
    const decks = [
      { id: 'low', doors: [{ id: 'x', rooms: ['a', 'b'], position: pos }] },
      { id: 'high', doors: [{ id: 'x', rooms: ['c', 'd'], position: pos }] },
    ];
    expect(validateDeckDoors(decks[0].doors, 'low')).toEqual([]);
    expect(validateDeckDoors(decks[1].doors, 'high')).toEqual([]);
    expect(validateDoorStructure(decks).map((i) => [i.code, i.deckId])).toEqual([['duplicate-id', 'high']]);
  });

  it('starts every message with the word door and the label', () => {
    const [issue] = validateDeckDoors([{ id: 'hatch_7', rooms: ['a'], along: 0.1 }], 'main');
    expect(issue.message.startsWith('door hatch_7')).toBe(true);
  });
});

describe('never throws on malformed input', () => {
  it.each([[null], [undefined], [[]], ['text'], [7], [{}], [[null, 3, 'x', []]]])('validateDoorStructure(%j)', (input) => {
    expect(validateDoorStructure(input)).toEqual([]);
  });

  it.each([[null], [undefined], [[]], ['text'], [7], [{}], [[null, 3, 'x', []]]])('validateDeckDoors(%j)', (input) => {
    expect(validateDeckDoors(input, 'main')).toEqual([]);
  });

  it('skips non-mapping doors but keeps the original door index in labels', () => {
    const issues = validateDeckDoors([null, 5, { position: { x: 1, y: 2, angle: 0 } }], 'main');
    expect(issues.map((i) => [i.code, i.label])).toEqual([['missing-id', '#2 on deck main']]);
  });
});

describe('ids compare with strict string equality', () => {
  const pos = { x: 1, y: 2, angle: 0 };

  it('does not trim or fold case when comparing duplicates', () => {
    const doors = [
      { id: 'door', rooms: ['a', 'b'], position: pos },
      { id: 'door ', rooms: ['b', 'c'], position: pos },
      { id: 'DOOR', rooms: ['c', 'd'], position: pos },
    ];
    expect(validateDeckDoors(doors, 'main')).toEqual([]);
  });
});

describe('doorLabel', () => {
  it('prefers the id, then the rooms, then the index and deck', () => {
    expect(doorLabel({ id: 'd1', rooms: ['a', 'b'] }, 'main', 0)).toBe('d1');
    expect(doorLabel({ rooms: ['a', 'b'] }, 'main', 0)).toBe('[a, b]');
    expect(doorLabel({ id: '  ', rooms: [] }, 'main', 4)).toBe('#4 on deck main');
    expect(doorLabel(null, 'main', 4)).toBe('#4 on deck main');
  });
});

describe('repo deckplans are structurally clean', () => {
  it('validates all six deckplans with zero issues', () => {
    let read = 0;
    for (const rel of REPO_DECKPLANS) {
      const doc = parseYaml(readFileSync(resolve(process.cwd(), rel), 'utf8')) as { decks?: unknown };
      read += 1;
      expect(validateDoorStructure(doc.decks), rel).toEqual([]);
    }
    expect(read).toBe(6);
  });
});
