/**
 * doorValidator — stub (RED step); the real rules land in the GREEN commit.
 */
export type DoorIssueCode = 'along' | 'missing-position' | 'missing-id' | 'duplicate-id' | 'unknown-status';

export interface DoorStructureIssue {
  code: DoorIssueCode;
  label: string;
  deckId: string | null;
  message: string;
}

export function doorLabel(_door: unknown, _deckId: unknown, _index: number): string {
  return '';
}

export function validateDeckDoors(_doors: unknown, _deckId: unknown): DoorStructureIssue[] {
  return [];
}

export function validateDoorStructure(_decks: unknown): DoorStructureIssue[] {
  return [];
}
