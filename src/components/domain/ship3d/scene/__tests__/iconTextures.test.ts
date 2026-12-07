/**
 * iconTextures — door glyph drawing, POI icon rasterising and the allow-listed name lookup
 * (Phase 39 plan 10, D-08, D-10, T-39-21). jsdom has no 2D canvas context, so drawing runs against a recording fake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ENCOUNTER_ICONS } from '@/components/domain/encounter/EncounterIcons';
import { DOOR_STATUSES } from '../contract';
import { DOOR_ICON_SPECS, type IconOp } from '../generate/doorIcons';
import { createIconProvider, drawIconOps, svgDataUrl, type Minimal2DContext } from '../iconTextures';

/** A fake 2D context that records every call as a string. */
function recordingContext(): { ctx: Minimal2DContext; calls: string[] } {
  const calls: string[] = [];
  const ctx: Minimal2DContext = {
    beginPath: () => calls.push('beginPath'),
    moveTo: (x, y) => calls.push(`moveTo ${x} ${y}`),
    lineTo: (x, y) => calls.push(`lineTo ${x} ${y}`),
    rect: (x, y, w, h) => calls.push(`rect ${x} ${y} ${w} ${h}`),
    arc: (cx, cy, r, s, e) => calls.push(`arc ${cx} ${cy} ${r} ${s} ${e}`),
    closePath: () => calls.push('closePath'),
    stroke: () => calls.push('stroke'),
    fill: () => calls.push('fill'),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
  };
  return { ctx, calls };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

function decode(url: string): string {
  return decodeURIComponent(url.slice(url.indexOf(',') + 1));
}

describe('drawIconOps', () => {
  it('scales a line, rect and arc from the 64 box to the target size and strokes only stroke ops', () => {
    const { ctx, calls } = recordingContext();
    const ops: IconOp[] = [
      { op: 'line', x1: 0, y1: 0, x2: 64, y2: 32, stroke: true },
      { op: 'rect', x: 16, y: 16, w: 32, h: 32, stroke: false },
      { op: 'arc', cx: 32, cy: 32, r: 16, start: 0, end: 3, stroke: true },
    ];
    drawIconOps(ctx, ops, 32);
    expect(calls).toContain('moveTo 0 0');
    expect(calls).toContain('lineTo 32 16');
    expect(calls).toContain('rect 8 8 16 16');
    expect(calls).toContain('arc 16 16 8 0 3');
    expect(calls.filter((c) => c === 'beginPath')).toHaveLength(3);
    expect(calls.filter((c) => c === 'stroke')).toHaveLength(2);
    expect(calls.filter((c) => c === 'fill')).toHaveLength(1);
  });

  it('closes a closed polyline and leaves an open one open', () => {
    const { ctx, calls } = recordingContext();
    drawIconOps(ctx, [{ op: 'polyline', points: [[0, 0], [64, 0], [64, 64]], closed: true, stroke: true }], 64);
    expect(calls).toContain('closePath');
    const open = recordingContext();
    drawIconOps(open.ctx, [{ op: 'polyline', points: [[0, 0], [64, 0]], closed: false, stroke: true }], 64);
    expect(open.calls).not.toContain('closePath');
  });

  it('never throws for an empty ops list and draws nothing', () => {
    const { ctx, calls } = recordingContext();
    expect(() => drawIconOps(ctx, [], 64)).not.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe('door glyphs', () => {
  const sequencesOf = () =>
    DOOR_STATUSES.map((status) => {
      const { ctx, calls } = recordingContext();
      drawIconOps(ctx, DOOR_ICON_SPECS[status].ops, 64);
      return { status, calls };
    });

  it('every status draws at least one stroke or fill', () => {
    for (const { status, calls } of sequencesOf()) {
      expect(calls.some((c) => c === 'stroke' || c === 'fill'), `${status} draws something`).toBe(true);
    }
  });

  it('the five call sequences are pairwise different', () => {
    const joined = sequencesOf().map((s) => s.calls.join('|'));
    expect(new Set(joined).size).toBe(DOOR_STATUSES.length);
  });
});

describe('svgDataUrl', () => {
  const table = { medbay: '<path d="M0 0" fill="currentColor"/>' };

  it('wraps the table markup in an svg with xmlns and a 64 box, currentColor made white', () => {
    const url = svgDataUrl('medbay', table);
    expect(url).not.toBeNull();
    expect(url!.startsWith('data:image/svg+xml')).toBe(true);
    const text = decode(url!);
    expect(text.startsWith('<svg')).toBe(true);
    expect(text).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(text).toContain('viewBox="0 0 64 64"');
    expect(text).toContain('fill="#ffffff"');
    expect(text).not.toContain('currentColor');
  });

  it('returns null for an unknown name', () => {
    expect(svgDataUrl('nothing', table)).toBeNull();
  });

  it('never returns an inherited key (constructor, __proto__, toString)', () => {
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(svgDataUrl(name, table), name).toBeNull();
    }
  });

  it('the bundled icon table builds svg with no script element and no event handler attribute', () => {
    const names = Object.keys(ENCOUNTER_ICONS);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      const text = decode(svgDataUrl(name, ENCOUNTER_ICONS)!);
      expect(/<script/i.test(text), `${name} has no script`).toBe(false);
      expect(/\son[a-z]+\s*=/i.test(text), `${name} has no handler attribute`).toBe(false);
    }
  });
});

describe('createIconProvider', () => {
  const table = { medbay: '<path d="M0 0" fill="currentColor"/>', cargo: '<path d="M1 1" fill="currentColor"/>' };

  function fakeRasterise() {
    const made: THREE.Texture[] = [];
    const rasterise = vi.fn((_name: string, _url: string) => {
      const texture = new THREE.Texture();
      made.push(texture);
      return texture;
    });
    return { rasterise, made };
  }

  it('returns the same texture for repeated get of one name (cached)', () => {
    const { rasterise } = fakeRasterise();
    const provider = createIconProvider({ table, rasterise, makeCanvas: () => null });
    const a = provider.poi('medbay');
    expect(provider.poi('medbay')).toBe(a);
    expect(rasterise).toHaveBeenCalledTimes(1);
    expect(provider.poi('cargo')).not.toBe(a);
  });

  it('returns the fallback for an unknown name and warns exactly once per name', () => {
    const { rasterise } = fakeRasterise();
    const provider = createIconProvider({ table, rasterise, makeCanvas: () => null });
    const fallback = provider.fallback();
    expect(provider.poi('mystery')).toBe(fallback);
    expect(provider.poi('mystery')).toBe(fallback);
    expect(warn).toHaveBeenCalledTimes(1);
    provider.poi('other');
    expect(warn).toHaveBeenCalledTimes(2);
    expect(rasterise).not.toHaveBeenCalled();
  });

  it('disposes every texture once, and a second dispose is safe', () => {
    const { rasterise, made } = fakeRasterise();
    const provider = createIconProvider({ table, rasterise, makeCanvas: () => null });
    provider.poi('medbay');
    provider.poi('cargo');
    const glyph = provider.doorGlyph('OPEN');
    const fallback = provider.fallback();
    const spies = [...made, glyph, fallback].map((t) => vi.spyOn(t, 'dispose'));
    provider.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    expect(() => provider.dispose()).not.toThrow();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
  });

  it('treats a traversal or markup name as unknown and never reaches the data URL builder', () => {
    const { rasterise } = fakeRasterise();
    const provider = createIconProvider({ table, rasterise, makeCanvas: () => null });
    const fallback = provider.fallback();
    for (const name of ['../../x', '<img onerror=1>', '__proto__', 'constructor']) {
      expect(provider.poi(name), name).toBe(fallback);
    }
    expect(rasterise).not.toHaveBeenCalled();
  });

  it('gives a distinct cached glyph texture per status', () => {
    const provider = createIconProvider({ table, rasterise: fakeRasterise().rasterise, makeCanvas: () => null });
    const textures = DOOR_STATUSES.map((s) => provider.doorGlyph(s));
    expect(new Set(textures).size).toBe(DOOR_STATUSES.length);
    expect(provider.doorGlyph('LOCKED')).toBe(textures[DOOR_STATUSES.indexOf('LOCKED')]);
  });

  it('returns a 1 by 1 placeholder texture when no canvas 2D context exists', () => {
    const provider = createIconProvider({ table });
    let glyph: THREE.Texture | undefined;
    expect(() => {
      glyph = provider.doorGlyph('OPEN');
    }).not.toThrow();
    expect((glyph!.image as { width: number }).width).toBe(1);
    expect((provider.fallback().image as { height: number }).height).toBe(1);
    expect(() => provider.dispose()).not.toThrow();
  });
});
