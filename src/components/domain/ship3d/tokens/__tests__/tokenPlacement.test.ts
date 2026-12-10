/**
 * tokenPlacement: armed placement transitions, hint copy and the GM empty-state line; plus the token
 * surface callback types (Phase 40 plan 03, D-04, D-16, UI-SPEC Copywriting Contract).
 */
import { describe, expect, it } from 'vitest';
import type { TokenState } from '@/types/encounterMap';
import {
  EMPTY_DECK_LINE,
  nextArmed,
  placementHint,
  showEmptyDeckLine,
  type ArmedToken,
} from '../tokenPlacement';
import type { TokenSurface } from '../tokenSurface';

const hale: ArmedToken = { type: 'npc', name: 'Dr. Hale', imageUrl: '/img/hale.png' };
const xeno: ArmedToken = { type: 'creature', name: 'Xeno', imageUrl: '/img/xeno.png' };

describe('placementHint', () => {
  it('reads TAP A ROOM TO PLACE {NAME}, uppercased', () => {
    expect(placementHint(hale)).toBe('TAP A ROOM TO PLACE DR. HALE');
  });

  it('keeps a name of exactly 24 characters whole', () => {
    const name = 'a'.repeat(24);
    expect(placementHint({ ...hale, name })).toBe(`TAP A ROOM TO PLACE ${'A'.repeat(24)}`);
  });

  it('cuts a name over 24 characters at 24 with an ellipsis', () => {
    const name = 'b'.repeat(30);
    expect(placementHint({ ...hale, name })).toBe(`TAP A ROOM TO PLACE ${'B'.repeat(24)}…`);
  });

  it('is empty for no armed token', () => {
    expect(placementHint(null)).toBe('');
    expect(placementHint(undefined)).toBe('');
  });
});

describe('nextArmed', () => {
  it('disarms after one token is placed', () => {
    expect(nextArmed(hale, 'placed')).toBeNull();
  });

  it('keeps the same armed token after a refused tap (outside a room, or an occupied cell)', () => {
    expect(nextArmed(hale, 'refused')).toBe(hale);
  });

  it('disarms on cancel (CANCEL PLACE or Escape)', () => {
    expect(nextArmed(hale, 'cancel')).toBeNull();
  });

  it('toggle with the same palette token disarms, with a different one arms that one', () => {
    expect(nextArmed(hale, 'toggle', { ...hale })).toBeNull();
    expect(nextArmed(hale, 'toggle', xeno)).toBe(xeno);
    expect(nextArmed(null, 'toggle', xeno)).toBe(xeno);
  });

  it('toggle without a template leaves the armed token alone', () => {
    expect(nextArmed(hale, 'toggle')).toBe(hale);
    expect(nextArmed(null, 'toggle')).toBeNull();
  });
});

describe('showEmptyDeckLine', () => {
  it('has the exact UI-SPEC copy', () => {
    expect(EMPTY_DECK_LINE).toBe('NO TOKENS ON THIS DECK. ADD ONE FROM THE TOKEN PALETTE');
  });

  it('is true only for the GM with zero tokens and nothing armed', () => {
    expect(showEmptyDeckLine({ viewer: 'gm', tokenCount: 0, armed: null })).toBe(true);
  });

  it('is false for a player, with any token, or while armed', () => {
    expect(showEmptyDeckLine({ viewer: 'player', tokenCount: 0, armed: null })).toBe(false);
    expect(showEmptyDeckLine({ viewer: 'gm', tokenCount: 1, armed: null })).toBe(false);
    expect(showEmptyDeckLine({ viewer: 'gm', tokenCount: 0, armed: hale })).toBe(false);
  });
});

describe('TokenSurface', () => {
  it('is valid with only the tokens field; every callback is optional', () => {
    const tokens: TokenState = {};
    const playerSurface: TokenSurface = { tokens };
    const withMove: TokenSurface = { tokens, onMove: () => undefined };
    expect(playerSurface.onMove).toBeUndefined();
    expect(withMove.onMove).toBeTypeOf('function');
  });

  it('carries the full GM callback set', () => {
    const surface: TokenSurface = {
      tokens: {},
      onMove: (_id, _x, _y, _roomId) => undefined,
      onPlace: (_type, _name, _x, _y, _imageUrl, _roomId) => undefined,
      onRemove: (_id) => undefined,
      onStatusToggle: (_id, _status) => undefined,
      armed: hale,
      onDisarm: () => undefined,
    };
    expect(surface.armed).toBe(hale);
  });
});
