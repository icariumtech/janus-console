/**
 * tokenConstants - values the 2D token code and the 3D token layer share (Phase 40, D-06, D-07).
 *
 * One colour per token type and one status list, so the 2D popup and the 3D token card agree.
 * Pure data: no React, no three.
 */
import type { TokenStatus, TokenType } from '../../../types/encounterMap';

/** Type-based disc and glow colours. Only the player disc is amber. */
export const TOKEN_COLORS: Record<TokenType, string> = {
  player: '#8b7355', // amber
  npc: '#4a6b6b', // teal
  creature: '#6b4a4a', // burgundy
  object: '#5a5a5a', // gray
};

/** Statuses a GM can toggle, in display order. `hidden` is not listed: it has its own control. */
export const TOKEN_STATUS_OPTIONS: { status: TokenStatus; label: string }[] = [
  { status: 'wounded', label: 'WOUNDED' },
  { status: 'dead', label: 'DEAD' },
  { status: 'panicked', label: 'PANICKED' },
  { status: 'stunned', label: 'STUNNED' },
];
