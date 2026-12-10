import { describe, it, expect } from 'vitest';
import { tokenVisibleTo, visibleTokens, tokenContentKey } from '../tokenVisibility';
import { HIDDEN_ROOM_DIM } from '@/components/domain/hologram/hologramStyle';
import type { TokenData, TokenState } from '@/types/encounterMap';

function tok(over: Partial<TokenData> = {}): TokenData {
  return {
    type: 'npc',
    x: 1,
    y: 2,
    name: 'Ash',
    status: [],
    image_url: '',
    room_id: 'bridge',
    ...over,
  };
}

describe('tokenVisibleTo (player)', () => {
  it('shows a token with an empty room_id', () => {
    expect(tokenVisibleTo(tok({ room_id: '' }), { bridge: false }, 'player').visible).toBe(true);
  });

  it('hides a token in a room whose visibility entry is false', () => {
    expect(tokenVisibleTo(tok(), { bridge: false }, 'player').visible).toBe(false);
  });

  it('shows a token in a room with no visibility entry, or a true entry', () => {
    expect(tokenVisibleTo(tok(), {}, 'player').visible).toBe(true);
    expect(tokenVisibleTo(tok(), { bridge: true }, 'player').visible).toBe(true);
  });

  it('never shows a token whose status includes hidden (D-22)', () => {
    expect(tokenVisibleTo(tok({ status: ['hidden'] }), { bridge: true }, 'player').visible).toBe(false);
  });
});

describe('tokenVisibleTo (gm)', () => {
  it('shows every token', () => {
    expect(tokenVisibleTo(tok(), { bridge: false }, 'gm').visible).toBe(true);
    expect(tokenVisibleTo(tok({ status: ['hidden'] }), {}, 'gm').visible).toBe(true);
  });

  it('dims a token in a hidden room and a token with status hidden by HIDDEN_ROOM_DIM', () => {
    expect(HIDDEN_ROOM_DIM).toBe(0.22);
    expect(tokenVisibleTo(tok(), { bridge: false }, 'gm').dim).toBe(HIDDEN_ROOM_DIM);
    expect(tokenVisibleTo(tok({ status: ['hidden'] }), { bridge: true }, 'gm').dim).toBe(HIDDEN_ROOM_DIM);
  });

  it('does not dim an ordinary token in a revealed room', () => {
    expect(tokenVisibleTo(tok(), { bridge: true }, 'gm').dim).toBe(1);
    expect(tokenVisibleTo(tok({ room_id: '' }), {}, 'gm').dim).toBe(1);
  });
});

describe('visibleTokens', () => {
  const tokens: TokenState = {
    b: tok({ name: 'B' }),
    a: tok({ name: 'A', room_id: 'vault' }),
    c: tok({ name: 'C', status: ['hidden'] }),
  };

  it('sorts by id and attaches the dim for the GM', () => {
    const out = visibleTokens(tokens, { vault: false }, 'gm');
    expect(out.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(out.map((e) => e.dim)).toEqual([HIDDEN_ROOM_DIM, 1, HIDDEN_ROOM_DIM]);
    expect(out[0].token).toBe(tokens.a);
  });

  it('drops invisible tokens for a player', () => {
    const out = visibleTokens(tokens, { vault: false }, 'player');
    expect(out.map((e) => e.id)).toEqual(['b']);
    expect(out[0].dim).toBe(1);
  });
});

describe('tokenContentKey', () => {
  it('is identical for equal maps built in a different key order', () => {
    const one: TokenState = { a: tok(), b: tok({ x: 5 }) };
    const two: TokenState = { b: tok({ x: 5 }), a: tok() };
    expect(tokenContentKey(one)).toBe(tokenContentKey(two));
  });

  it('ignores the order of statuses', () => {
    const one: TokenState = { a: tok({ status: ['wounded', 'dead'] }) };
    const two: TokenState = { a: tok({ status: ['dead', 'wounded'] }) };
    expect(tokenContentKey(one)).toBe(tokenContentKey(two));
  });

  it.each([
    ['x', { x: 9 }],
    ['y', { y: 9 }],
    ['status', { status: ['wounded'] as TokenData['status'] }],
    ['room_id', { room_id: 'vault' }],
    ['name', { name: 'Other' }],
    ['image_url', { image_url: '/a.png' }],
    ['type', { type: 'creature' as const }],
  ])('differs when %s changes', (_field, patch) => {
    const base: TokenState = { a: tok() };
    const changed: TokenState = { a: tok(patch) };
    expect(tokenContentKey(changed)).not.toBe(tokenContentKey(base));
  });

  it('differs when a token is added or its id changes', () => {
    expect(tokenContentKey({ a: tok() })).not.toBe(tokenContentKey({ a: tok(), b: tok() }));
    expect(tokenContentKey({ a: tok() })).not.toBe(tokenContentKey({ z: tok() }));
  });

  it('gives one fixed string for an empty map', () => {
    expect(tokenContentKey({})).toBe(tokenContentKey({}));
    expect(tokenContentKey({})).not.toBe(tokenContentKey({ a: tok() }));
  });
});

describe('defensive reads', () => {
  it('treats a non-array status as no status and never throws', () => {
    const bad = tok({ status: undefined as unknown as TokenData['status'] });
    expect(() => tokenVisibleTo(bad, {}, 'player')).not.toThrow();
    expect(tokenVisibleTo(bad, {}, 'player').visible).toBe(true);
    expect(tokenVisibleTo(bad, {}, 'gm').dim).toBe(1);
    expect(() => tokenContentKey({ a: bad })).not.toThrow();
    const str = tok({ status: 'hidden' as unknown as TokenData['status'] });
    expect(tokenVisibleTo(str, {}, 'player').visible).toBe(true);
  });
});
