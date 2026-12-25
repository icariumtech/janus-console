import { describe, it, expect } from 'vitest';
import { ANOTHER_DECK_FAULT_LINE, deckplanFaultDetails } from '../deckplanFault';
import { ANOTHER_DECK_ROTATION_LINE } from '../../ship3d/scene/deckRotation';

// Phase 38 plan 05 (D-13, D-17): one module composes the GM detail lines for the 2D map and the 3D surface.

describe('deckplanFaultDetails', () => {
  it('returns the door messages when there are some', () => {
    expect(deckplanFaultDetails({ doorMessages: ['door a: relational placement'], doorFlag: false })).toEqual([
      'door a: relational placement',
    ]);
  });

  it('door messages win over the door flag', () => {
    expect(deckplanFaultDetails({ doorMessages: ['m'], doorFlag: true })).toEqual(['m']);
  });

  it('returns the fixed neighbour-deck door line when only the door flag is set', () => {
    expect(deckplanFaultDetails({ doorMessages: [], doorFlag: true })).toEqual([ANOTHER_DECK_FAULT_LINE]);
    expect(deckplanFaultDetails({ doorFlag: true })).toEqual([ANOTHER_DECK_FAULT_LINE]);
  });

  it('returns the rotation lines when there are some', () => {
    expect(deckplanFaultDetails({ rotationLines: ['h', 'a: rotation 0', 'c'], rotationFlag: false })).toEqual([
      'h',
      'a: rotation 0',
      'c',
    ]);
  });

  it('returns the fixed neighbour-deck rotation line when only the rotation flag is set', () => {
    expect(deckplanFaultDetails({ rotationLines: [], rotationFlag: true })).toEqual([ANOTHER_DECK_ROTATION_LINE]);
  });

  it('puts the door part before the rotation part', () => {
    expect(deckplanFaultDetails({ doorMessages: ['door m'], rotationLines: ['rot 1', 'rot 2'] })).toEqual([
      'door m',
      'rot 1',
      'rot 2',
    ]);
    expect(deckplanFaultDetails({ doorFlag: true, rotationFlag: true })).toEqual([
      ANOTHER_DECK_FAULT_LINE,
      ANOTHER_DECK_ROTATION_LINE,
    ]);
  });

  it('returns [] with nothing to say', () => {
    expect(deckplanFaultDetails({})).toEqual([]);
    expect(deckplanFaultDetails({ doorMessages: [], doorFlag: false, rotationLines: [], rotationFlag: false })).toEqual([]);
  });

  it('keeps the door line text unchanged and the rotation line free of the word door', () => {
    expect(ANOTHER_DECK_FAULT_LINE).toBe(
      "Another deck of this deckplan has a door error. Open the deckplan editor to see every deck's errors.",
    );
    expect(ANOTHER_DECK_ROTATION_LINE.toLowerCase()).not.toContain('door');
  });
});
