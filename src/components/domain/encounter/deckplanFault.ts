// RED stub (plan 38-05 task 2): the door line moves here and the composition is implemented in GREEN.
export const ANOTHER_DECK_FAULT_LINE =
  'Another deck of this deckplan has a door error. Open the deckplan editor to see every deck\'s errors.';

export interface DeckplanFaultInput {
  doorMessages?: readonly string[];
  doorFlag?: boolean;
  rotationLines?: readonly string[];
  rotationFlag?: boolean;
}

export function deckplanFaultDetails(_input: DeckplanFaultInput): string[] {
  return [];
}
