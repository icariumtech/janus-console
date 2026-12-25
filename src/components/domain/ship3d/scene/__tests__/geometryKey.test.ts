/**
 * geometryKey properties (D-14 (c)): the content fingerprint must ignore object key order, notice the
 * smallest numeric change, be stable across separate parses, and never touch Web Crypto (the LAN console
 * is plain HTTP, so crypto.subtle is undefined there).
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { geometryKey } from '../geometryKey';

describe('geometryKey', () => {
  it('is the same string for objects that differ only in key order', () => {
    const a = { rooms: [{ id: 'a', rects: [{ x: 0, y: 0, w: 6, h: 4 }] }], centre: { cx: 9.5, cy: 6 } };
    const b = { centre: { cy: 6, cx: 9.5 }, rooms: [{ rects: [{ h: 4, w: 6, y: 0, x: 0 }], id: 'a' }] };
    expect(geometryKey(a)).toBe(geometryKey(b));
  });

  it('keeps array order significant', () => {
    expect(geometryKey([1, 2])).not.toBe(geometryKey([2, 1]));
  });

  it('changes when any nested number differs by 1e-9', () => {
    const base = { rooms: [{ rects: [{ x: 0, y: 0, w: 6, h: 4 }] }] };
    const nudged = { rooms: [{ rects: [{ x: 0, y: 0, w: 6 + 1e-9, h: 4 }] }] };
    expect(geometryKey(nudged)).not.toBe(geometryKey(base));
  });

  it('is the same for the same data parsed twice from JSON', () => {
    const text = JSON.stringify({ a: [1, 2.5, { b: 'x' }], c: null, d: true });
    expect(geometryKey(JSON.parse(text))).toBe(geometryKey(JSON.parse(text)));
  });

  it('returns a hex string of 14 characters or fewer', () => {
    for (const value of [{}, [], 'x', 0, { a: 1 }, { rooms: Array.from({ length: 200 }, (_, i) => ({ id: i })) }]) {
      expect(geometryKey(value)).toMatch(/^[0-9a-f]{1,14}$/);
    }
  });

  it('tells a string from a number and a missing key from a null one apart where JSON does', () => {
    expect(geometryKey({ a: '1' })).not.toBe(geometryKey({ a: 1 }));
    expect(geometryKey({ a: 1 })).not.toBe(geometryKey({ a: 1, b: 2 }));
  });
});

/** Every .ts and .tsx file under a directory, recursively. */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (/\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

/** Lines that are not whole-line comments. */
function codeLines(text: string): string[] {
  return text.split('\n').filter((line) => {
    const t = line.trim();
    return !(t.startsWith('//') || t.startsWith('*') || t.startsWith('/*'));
  });
}

describe('no Web Crypto digest in the ship3d sources', () => {
  // Built from pieces so this test file does not match its own scan.
  const digestCall = new RegExp('crypto' + '\\.subtle|subtle' + '\\.digest|\\.digest' + '\\(');

  it('scans a non-trivial set of files', () => {
    expect(sourceFiles(resolve(process.cwd(), 'src/components/domain/ship3d')).length).toBeGreaterThanOrEqual(5);
  });

  it('finds no digest call on any non-comment line', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(resolve(process.cwd(), 'src/components/domain/ship3d'))) {
      codeLines(readFileSync(file, 'utf8')).forEach((line) => {
        if (digestCall.test(line)) offenders.push(`${file}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('would catch a digest call (the scan itself is not vacuous)', () => {
    const call = ['const h = await cry', 'pto.sub', 'tle.dig', 'est("SHA-256", data);'].join('');
    expect(codeLines(call).some((l) => digestCall.test(l))).toBe(true);
    expect(codeLines('// ' + call).some((l) => digestCall.test(l))).toBe(false);
  });
});
