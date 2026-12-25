import { describe, it, expect } from 'vitest';
import { TOKEN_COLORS, TOKEN_STATUS_OPTIONS } from '../tokenConstants';

describe('TOKEN_COLORS', () => {
  it('holds exactly the four token types with their colours', () => {
    expect(TOKEN_COLORS).toEqual({
      player: '#8b7355',
      npc: '#4a6b6b',
      creature: '#6b4a4a',
      object: '#5a5a5a',
    });
  });
});

describe('TOKEN_STATUS_OPTIONS', () => {
  it('lists wounded, dead, panicked, stunned in order with upper-case labels', () => {
    expect(TOKEN_STATUS_OPTIONS).toEqual([
      { status: 'wounded', label: 'WOUNDED' },
      { status: 'dead', label: 'DEAD' },
      { status: 'panicked', label: 'PANICKED' },
      { status: 'stunned', label: 'STUNNED' },
    ]);
  });

  it('has no hidden entry', () => {
    expect(TOKEN_STATUS_OPTIONS.some((o) => o.status === 'hidden')).toBe(false);
  });
});
