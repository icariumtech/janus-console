// RED stub: replaced by the real builder in the GREEN commit.
import type { DeckWithRooms } from '@/services/encounterApi';
import type { DeckStackInput } from '@/types/encounterMap';

export function activeDeckIdOf(_mapData: unknown): string | undefined {
  return undefined;
}

export function collidingRoomIds(_allDecks: DeckWithRooms[]): Set<string> {
  return new Set();
}

export function buildGmDeckStack(
  _allDecks: DeckWithRooms[],
  _activeDeckId: string | undefined,
): DeckStackInput | undefined {
  return undefined;
}
