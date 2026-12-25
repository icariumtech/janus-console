/**
 * tokenVisibility - fog and dim rule for 3D tokens, plus the memo content key (Phase 40, D-08, D-15, D-22).
 *
 * Players see a token only when its room is revealed and its status is not `hidden`. The GM sees every
 * token; a token in a hidden room, or with status `hidden`, is drawn at HIDDEN_ROOM_DIM. A room is hidden
 * only when `roomVisibility[room_id] === false` (a missing key or an empty room_id is visible), matching the
 * 2D `filteredTokens` rule and the server's `is_room_hidden`.
 *
 * This is a rendering rule, not access control: hidden-room tokens still arrive in the player payload
 * (AR-35-01, T-40-06).
 *
 * Pure: no React, no 3D library, no clock.
 */
import { HIDDEN_ROOM_DIM } from '@/components/domain/hologram/hologramStyle';
import type { RoomVisibilityState, TokenData, TokenState } from '@/types/encounterMap';

export type Viewer = 'gm' | 'player';

/** A token that passed the fog rule, with the dim factor to draw it at. */
export interface TokenEntry {
  id: string;
  token: TokenData;
  dim: number;
}

/** Status list read defensively: a missing or non-array `status` counts as no status (T-40-07). */
function statusOf(token: TokenData): string[] {
  const raw: unknown = token?.status;
  return Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string') : [];
}

function roomHidden(token: TokenData, roomVisibility: RoomVisibilityState | null | undefined): boolean {
  const room = token?.room_id;
  if (typeof room !== 'string' || room === '' || !roomVisibility) return false;
  return roomVisibility[room] === false;
}

/** Whether `viewer` is shown `token`, and the dim factor to draw it at. */
export function tokenVisibleTo(
  token: TokenData,
  roomVisibility: RoomVisibilityState | null | undefined,
  viewer: Viewer,
): { visible: boolean; dim: number } {
  const concealed = roomHidden(token, roomVisibility) || statusOf(token).includes('hidden');
  if (viewer === 'gm') return { visible: true, dim: concealed ? HIDDEN_ROOM_DIM : 1 };
  return { visible: !concealed, dim: 1 };
}

function byId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The tokens `viewer` is shown, sorted by id, each with its dim factor. */
export function visibleTokens(
  tokens: TokenState | null | undefined,
  roomVisibility: RoomVisibilityState | null | undefined,
  viewer: Viewer,
): TokenEntry[] {
  const entries: TokenEntry[] = [];
  for (const id of Object.keys(tokens ?? {}).sort(byId)) {
    const token = (tokens as TokenState)[id];
    const { visible, dim } = tokenVisibleTo(token, roomVisibility, viewer);
    if (visible) entries.push({ id, token, dim });
  }
  return entries;
}

/**
 * Stable string over everything the 3D token layer draws from: id, type, position, statuses (sorted), room,
 * name and image. An SSE push of identical tokens yields the same key, so the canvas is not rebuilt (D-15).
 * The room visibility map is not part of it; the hub compares that separately.
 */
export function tokenContentKey(tokens: TokenState | null | undefined): string {
  const rows = Object.keys(tokens ?? {})
    .sort(byId)
    .map((id) => {
      const t = (tokens as TokenState)[id];
      return JSON.stringify([id, t?.type, t?.x, t?.y, statusOf(t).slice().sort(), t?.room_id, t?.name, t?.image_url]);
    });
  return rows.join('\n');
}
