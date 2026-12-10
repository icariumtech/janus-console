/**
 * tokenMoveState - pure optimistic move and revert helpers for token state (Phase 40 plan 09, D-03).
 *
 * A console moves a token locally the moment it is dropped, then asks the server. When the server refuses or the
 * request fails, the token must go back to where it was (RESEARCH Conflict 5), so both consoles pair these two.
 * Both return the SAME map object when nothing changes, so a state setter can bail out of a re-render.
 */
import type { TokenState } from '@/types/encounterMap';

/** The part of a token a move changes; captured before the optimistic move so a failure can restore it. */
export interface TokenPosition {
  x: number;
  y: number;
  room_id: string;
}

/** The token's position, or undefined for an unknown id. */
export function positionOf(tokens: TokenState, id: string): TokenPosition | undefined {
  const token = tokens[id];
  return token ? { x: token.x, y: token.y, room_id: token.room_id } : undefined;
}

/** A new map with token `id` at (x, y) in `roomId`; the same map when the id is unknown. */
export function applyTokenMove(tokens: TokenState, id: string, x: number, y: number, roomId: string): TokenState {
  const token = tokens[id];
  if (!token) return tokens;
  return { ...tokens, [id]: { ...token, x, y, room_id: roomId } };
}

/** Put `previous` back on token `id`; the same map when `previous` is undefined or the id is unknown. */
export function revertTokenMove(tokens: TokenState, id: string, previous: TokenPosition | undefined): TokenState {
  if (!previous) return tokens;
  return applyTokenMove(tokens, id, previous.x, previous.y, previous.room_id);
}
