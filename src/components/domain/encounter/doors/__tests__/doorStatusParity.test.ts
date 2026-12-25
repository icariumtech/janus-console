/**
 * doorStatusParity — the TypeScript half of the one-status-list guard (Phase 37, D-05, D-07).
 *
 * core/door_contract.py holds the canonical door status list. The TypeScript DOOR_STATUSES and the
 * DoorStatusPopup options must name the same set of words. The Blender exporter no longer carries
 * its own literal (Phase 43): tools/blender/ship_validate.py imports core.door_contract instead. Sets are compared, never order. The parser helpers are themselves
 * mutation-tested so a regex that matches nothing, or always the same set, cannot pass.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DOOR_STATUSES } from '@/types/encounterMap';
import { DOOR_ALERT_STATUSES } from '@/components/domain/hologram/hologramStyle';

function readRepoFile(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

/** Upper-case words quoted on the line that assigns DOOR_STATUSES (a Python file). */
function pythonStatusWords(text: string): Set<string> {
  const line = text.split('\n').find((l) => /^DOOR_STATUSES\s*=/.test(l));
  if (!line) return new Set();
  return new Set([...line.matchAll(/['"]([A-Z]+)['"]/g)].map((m) => m[1]));
}

/** Upper-case `status: 'WORD'` keys inside the STATUS_OPTIONS array of the popup. */
function popupStatusWords(text: string): Set<string> {
  const start = text.indexOf('STATUS_OPTIONS');
  if (start === -1) return new Set();
  const end = text.indexOf('];', start);
  const block = text.slice(start, end === -1 ? undefined : end);
  return new Set([...block.matchAll(/status:\s*['"]([A-Z]+)['"]/g)].map((m) => m[1]));
}

const tsWords = new Set<string>(DOOR_STATUSES);
const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((w) => b.has(w));

describe('door status list parity', () => {
  const contract = pythonStatusWords(readRepoFile('core/door_contract.py'));
  const popup = popupStatusWords(readRepoFile('src/components/gm/DoorStatusPopup.tsx'));

  it('every source yields at least five words, so a regex that matches nothing cannot pass', () => {
    expect(tsWords.size).toBeGreaterThanOrEqual(5);
    expect(contract.size).toBeGreaterThanOrEqual(5);
    expect(popup.size).toBeGreaterThanOrEqual(5);
  });

  it('core/door_contract.py equals the TypeScript DOOR_STATUSES', () => {
    expect([...contract].sort()).toEqual([...tsWords].sort());
  });

  it('the Blender exporter has no status literal of its own, it reuses core.door_contract', () => {
    expect(pythonStatusWords(readRepoFile('tools/blender/export_ship.py')).size).toBe(0);
    expect(readRepoFile('tools/blender/ship_validate.py')).toMatch(/door_contract/);
  });

  it('the DoorStatusPopup options equal the TypeScript DOOR_STATUSES', () => {
    expect([...popup].sort()).toEqual([...tsWords].sort());
  });

  it('DOOR_ALERT_STATUSES is a subset of DOOR_STATUSES', () => {
    for (const status of DOOR_ALERT_STATUSES) expect(tsWords.has(status)).toBe(true);
    expect(DOOR_ALERT_STATUSES.size).toBeGreaterThan(0);
  });

  it('the retired sixth status word is absent from the TypeScript sources', () => {
    const retired = new RegExp(['BRO', 'KEN'].join(''));
    for (const file of [
      'src/components/domain/hologram/hologramStyle.ts',
      'src/components/gm/DoorStatusPopup.tsx',
      'src/types/encounterMap.ts',
    ]) {
      expect(retired.test(readRepoFile(file)), file).toBe(false);
    }
  });
});

describe('parity parsers (mutation checks)', () => {
  const base = "DOOR_STATUSES = frozenset({'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'})\n";

  it('reads all five words from a Python literal', () => {
    expect(sameSet(pythonStatusWords(base), tsWords)).toBe(true);
    expect(sameSet(pythonStatusWords("DOOR_STATUSES = {'OPEN', 'CLOSED', 'LOCKED', 'SEALED', 'DAMAGED'}"), tsWords)).toBe(true);
  });

  it('reports inequality when a sixth word is added', () => {
    const mutated = base.replace("'DAMAGED'", "'DAMAGED', 'EXTRA'");
    expect(sameSet(pythonStatusWords(mutated), tsWords)).toBe(false);
  });

  it('reports inequality when one word is dropped', () => {
    const mutated = base.replace(", 'DAMAGED'", '');
    expect(sameSet(pythonStatusWords(mutated), tsWords)).toBe(false);
  });

  it('ignores quoted words in comments and other lines', () => {
    const text = `# guard 'OPEN' 'EXTRA'\nOTHER = {'EXTRA'}\n${base}`;
    expect(sameSet(pythonStatusWords(text), tsWords)).toBe(true);
  });

  it('returns an empty set when the literal is absent', () => {
    expect(pythonStatusWords('x = 1\n').size).toBe(0);
    expect(popupStatusWords('nothing here').size).toBe(0);
  });

  it('the popup parser follows added and dropped options', () => {
    const popupText = "const STATUS_OPTIONS = [\n  { status: 'OPEN' },\n  { status: 'CLOSED' },\n];";
    expect([...popupStatusWords(popupText)].sort()).toEqual(['CLOSED', 'OPEN']);
    expect(popupStatusWords(popupText.replace("{ status: 'CLOSED' },", "{ status: 'CLOSED' }, { status: 'X' },")).size).toBe(3);
  });
});
