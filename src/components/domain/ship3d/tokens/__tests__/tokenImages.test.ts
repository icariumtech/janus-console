/**
 * tokenImages (Phase 40 plan 06 task 3, T-40-18, T-40-19): only a same-origin absolute path may reach the
 * texture loader, at most eight distinct images are drawn, and the texture cache loads each url once.
 */
import { describe, expect, it, vi } from 'vitest';
import type { TokenData } from '@/types/encounterMap';
import type { TokenEntry } from '../tokenVisibility';
import { createImageCache, isSafeTokenImageUrl, MAX_TOKEN_IMAGES, pickImageGroups } from '../tokenImages';

function entry(id: string, imageUrl: unknown): TokenEntry {
  const token = { type: 'npc', x: 1, y: 1, name: id, status: [], image_url: imageUrl, room_id: '' } as unknown as TokenData;
  return { id, token, dim: 1 };
}

describe('isSafeTokenImageUrl (T-40-18)', () => {
  it('accepts a same-origin absolute path', () => {
    expect(isSafeTokenImageUrl('/media/a.png')).toBe(true);
    expect(isSafeTokenImageUrl('/api/token-images/crew/jane.png')).toBe(true);
    expect(isSafeTokenImageUrl('/a b.png')).toBe(true);
  });

  it('rejects an empty string and a bare slash-less path', () => {
    expect(isSafeTokenImageUrl('')).toBe(false);
    expect(isSafeTokenImageUrl('/')).toBe(false);
    expect(isSafeTokenImageUrl('media/a.png')).toBe(false);
  });

  it('rejects a protocol-relative url, in every spelling a browser would fold into one', () => {
    expect(isSafeTokenImageUrl('//evil.example/a.png')).toBe(false);
    expect(isSafeTokenImageUrl('/\\evil.example/a.png')).toBe(false);
    expect(isSafeTokenImageUrl('/\t/evil.example/a.png')).toBe(false);
    expect(isSafeTokenImageUrl('/\n/evil.example/a.png')).toBe(false);
    expect(isSafeTokenImageUrl('\\\\evil.example\\a.png')).toBe(false);
  });

  it('rejects any scheme: data, javascript, http and https', () => {
    expect(isSafeTokenImageUrl('data:image/png;base64,AAAA')).toBe(false);
    expect(isSafeTokenImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeTokenImageUrl('http://other.example/a.png')).toBe(false);
    expect(isSafeTokenImageUrl('https://same.example/a.png')).toBe(false);
    expect(isSafeTokenImageUrl('blob:https://x/1')).toBe(false);
  });

  it('rejects non-strings and an absurdly long path', () => {
    for (const bad of [undefined, null, 42, {}, [], true]) expect(isSafeTokenImageUrl(bad)).toBe(false);
    expect(isSafeTokenImageUrl(`/${'a'.repeat(3000)}`)).toBe(false);
  });
});

describe('pickImageGroups (T-40-19)', () => {
  it('groups tokens by safe image url and gives an imageless token no group', () => {
    const groups = pickImageGroups([entry('a', '/m/1.png'), entry('b', '/m/1.png'), entry('c', '/m/2.png'), entry('d', '')]);
    expect([...groups.keys()]).toEqual(['/m/1.png', '/m/2.png']);
    expect(groups.get('/m/1.png')!.map((e) => e.id)).toEqual(['a', 'b']);
    expect(groups.get('/m/2.png')!.map((e) => e.id)).toEqual(['c']);
  });

  it('leaves an unsafe url without a group', () => {
    const groups = pickImageGroups([entry('a', 'http://evil/x.png'), entry('b', '//evil/x.png'), entry('c', null)]);
    expect(groups.size).toBe(0);
  });

  it('keeps the first eight distinct urls in token id order and drops the rest', () => {
    expect(MAX_TOKEN_IMAGES).toBe(8);
    // Given out of order on purpose: id order decides, not input order.
    const entries = Array.from({ length: 12 }, (_, i) => entry(`t${String(i).padStart(2, '0')}`, `/m/${i}.png`)).reverse();
    const groups = pickImageGroups(entries);
    expect(groups.size).toBe(8);
    expect([...groups.keys()]).toEqual(Array.from({ length: 8 }, (_, i) => `/m/${i}.png`));
  });

  it('still lets a token on a kept url join its group after the cap is full', () => {
    const entries = [...Array.from({ length: 8 }, (_, i) => entry(`a${i}`, `/m/${i}.png`)), entry('b', '/m/0.png'), entry('c', '/m/9.png')];
    const groups = pickImageGroups(entries);
    expect(groups.size).toBe(8);
    expect(groups.get('/m/0.png')!.map((e) => e.id)).toEqual(['a0', 'b']);
    expect(groups.has('/m/9.png')).toBe(false);
  });
});

describe('createImageCache', () => {
  type Texture = { url: string };

  function setup() {
    const pending = new Map<string, { ok: (t: Texture) => void; fail: () => void }>();
    const load = vi.fn((url: string, ok: (t: Texture) => void, fail: () => void) => {
      pending.set(url, { ok, fail });
    });
    const disposed: string[] = [];
    const onChange = vi.fn();
    const cache = createImageCache<Texture>({ load, dispose: (t) => disposed.push(t.url), onChange });
    return { cache, load, pending, disposed, onChange };
  }

  it('loads each safe url once and exposes it when it has loaded', () => {
    const { cache, load, pending, onChange } = setup();
    cache.sync(['/m/1.png']);
    cache.sync(['/m/1.png']);
    expect(load).toHaveBeenCalledTimes(1);
    expect(cache.get().size).toBe(0);
    pending.get('/m/1.png')!.ok({ url: '/m/1.png' });
    expect(cache.get().get('/m/1.png')).toEqual({ url: '/m/1.png' });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('never asks the loader for an unsafe url', () => {
    const { cache, load } = setup();
    cache.sync(['http://evil/x.png', '//evil/x.png', 'data:image/png;base64,AA', '']);
    expect(load).not.toHaveBeenCalled();
  });

  it('keeps a failed url as no texture and does not retry it', () => {
    const { cache, load, pending } = setup();
    cache.sync(['/m/bad.png']);
    pending.get('/m/bad.png')!.fail();
    cache.sync(['/m/bad.png']);
    expect(load).toHaveBeenCalledTimes(1);
    expect(cache.get().size).toBe(0);
  });

  it('disposes a texture that is no longer wanted, and ignores a late load for it', () => {
    const { cache, pending, disposed } = setup();
    cache.sync(['/m/1.png', '/m/2.png']);
    pending.get('/m/1.png')!.ok({ url: '/m/1.png' });
    cache.sync(['/m/2.png']);
    expect(disposed).toEqual(['/m/1.png']);
    pending.get('/m/2.png')!.ok({ url: '/m/2.png' });
    cache.sync([]);
    expect(disposed).toEqual(['/m/1.png', '/m/2.png']);
    // A load that finishes after its url was dropped is disposed at once and never shown.
    cache.sync(['/m/3.png']);
    cache.sync([]);
    pending.get('/m/3.png')!.ok({ url: '/m/3.png' });
    expect(disposed).toContain('/m/3.png');
    expect(cache.get().size).toBe(0);
  });

  it('disposes everything on dispose and goes quiet afterwards', () => {
    const { cache, pending, disposed, onChange } = setup();
    cache.sync(['/m/1.png', '/m/2.png']);
    pending.get('/m/1.png')!.ok({ url: '/m/1.png' });
    onChange.mockClear();
    cache.dispose();
    expect(disposed).toEqual(['/m/1.png']);
    pending.get('/m/2.png')!.ok({ url: '/m/2.png' });
    expect(disposed).toEqual(['/m/1.png', '/m/2.png']);
    expect(onChange).not.toHaveBeenCalled();
    expect(() => cache.dispose()).not.toThrow();
  });
});
