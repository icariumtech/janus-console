// tokenCard (Phase 40 plan 07, D-07, TOKN-09, T-40-23, T-40-24).
import { describe, it, expect } from 'vitest';
import type { TokenData } from '@/types/encounterMap';
import { TOKEN_COLORS } from '@/components/domain/encounter/tokenConstants';
import { GLYPH_SPECS } from '../tokenGlyphs';
import { REMOVE_CONFIRM_MS, buildCardModel, pressRemove } from '../tokenCard';

const token = (over: Partial<TokenData> = {}): TokenData => ({
  type: 'npc',
  x: 1,
  y: 1,
  name: 'Dr. Hale',
  status: [],
  image_url: '',
  room_id: 'r1',
  ...over,
});

const build = (over: Partial<Parameters<typeof buildCardModel>[0]> = {}) =>
  buildCardModel({ id: 't1', token: token(), canEdit: true, removeArmedAtMs: null, nowMs: 0, ...over });

describe('buildCardModel', () => {
  it('lists name, uppercase type, active status lines and four ordered rows for an editable viewer', () => {
    const m = build({ token: token({ status: ['stunned', 'wounded'] }) });
    expect(m.name).toBe('Dr. Hale');
    expect(m.typeLabel).toBe('NPC');
    expect(m.statusLines).toEqual(['WOUNDED', 'STUNNED']);
    expect(m.rows?.map((r) => r.status)).toEqual(['wounded', 'dead', 'panicked', 'stunned']);
    expect(m.rows?.map((r) => r.label)).toEqual(['WOUNDED', 'DEAD', 'PANICKED', 'STUNNED']);
    expect(m.rows?.map((r) => r.active)).toEqual([true, false, false, true]);
    expect(m.rows?.map((r) => r.colour)).toEqual(GLYPH_SPECS.map((g) => g.colour));
    expect(m.remove).toEqual({ label: 'REMOVE TOKEN', confirm: false });
  });

  it('shows NO STATUS for no status and treats a non-array status as none', () => {
    expect(build().statusLines).toEqual(['NO STATUS']);
    const bad = build({ token: token({ status: 'wounded' as unknown as TokenData['status'] }) });
    expect(bad.statusLines).toEqual(['NO STATUS']);
    expect(bad.rows?.every((r) => !r.active)).toBe(true);
  });

  it('adds no line for the hidden status', () => {
    expect(build({ token: token({ status: ['hidden'] }) }).statusLines).toEqual(['NO STATUS']);
  });

  it('gives a viewer who cannot edit no rows and no remove (read-only player card)', () => {
    const m = build({ canEdit: false, token: token({ status: ['dead'] }) });
    expect(m.rows).toBeNull();
    expect(m.remove).toBeNull();
    expect(m.statusLines).toEqual(['DEAD']);
  });

  it('uses the type colour as the border and the type label for an empty name', () => {
    expect(build({ token: token({ type: 'player' }) }).borderColour).toBe(TOKEN_COLORS.player);
    expect(build({ token: token({ type: 'creature' }) }).borderColour).toBe(TOKEN_COLORS.creature);
    const m = build({ token: token({ name: '   ', type: 'creature' }) });
    expect(m.name).toBe('CREATURE');
  });

  it('shows CONFIRM REMOVE only while the armed time is within the confirm window', () => {
    expect(build({ removeArmedAtMs: 1000, nowMs: 1000 }).remove).toEqual({ label: 'CONFIRM REMOVE', confirm: true });
    expect(build({ removeArmedAtMs: 1000, nowMs: 3999 }).remove?.confirm).toBe(true);
    expect(build({ removeArmedAtMs: 1000, nowMs: 4000 }).remove).toEqual({ label: 'REMOVE TOKEN', confirm: false });
  });
});

describe('pressRemove', () => {
  it('arms on the first press', () => {
    expect(pressRemove(null, 500)).toEqual({ action: 'arm', armedAtMs: 500 });
  });

  it('removes on a second press inside the window', () => {
    expect(pressRemove(500, 500 + REMOVE_CONFIRM_MS - 1)).toEqual({ action: 'remove', armedAtMs: null });
  });

  it('arms again when the confirm window has expired', () => {
    expect(REMOVE_CONFIRM_MS).toBe(3000);
    expect(pressRemove(500, 500 + REMOVE_CONFIRM_MS)).toEqual({ action: 'arm', armedAtMs: 500 + REMOVE_CONFIRM_MS });
  });
});
