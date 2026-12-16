/**
 * shipSceneInput: the campaign ship's player payload deck becomes a scene input (Phase 41 plan 04, SURF-01,
 * SURF-02, D-08). Players see every ship room, so no room visibility map is applied.
 */
import { describe, expect, it } from 'vitest';
import type { ShipDeckData } from '@/types/gmConsole';
import { shipOverlayInput, shipSceneInput } from '../shipSceneInput';

function payloadDeck(withSettings = true): ShipDeckData {
  return {
    is_multi_deck: false,
    manifest: {
      name: 'USCSS Morrigan',
      facility_type: 'ship',
      total_decks: 1,
      decks: [{ id: 'lower', name: 'Lower', file: '', level: 1, default: true }],
    },
    current_deck: {
      id: 'lower',
      deck_id: 'lower',
      name: 'Lower',
      unit_size: 1,
      level: 1,
      rotation: 0,
      rooms: [
        { id: 'bridge', name: 'BRIDGE', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
        { id: 'galley', name: 'GALLEY', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
      ],
      doors: [],
      vents: [{ id: 'v1', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }],
    },
    current_deck_id: 'lower',
    slug: 'deckplan',
    ...(withSettings ? { model_settings: { grid_center: [4, 2] as [number, number], accents: { bridge: 'amber' } } } : {}),
  };
}

describe('shipSceneInput', () => {
  it('carries the payload centre, one deck and every ship room (no room visibility map)', () => {
    const input = shipSceneInput(payloadDeck());
    expect(input).not.toBeNull();
    expect(input?.settings.gridCenter).toEqual([4, 2]);
    expect(input?.decks).toHaveLength(1);
    expect(input?.decks[0].rooms.map((r) => r.id)).toEqual(['bridge', 'galley']);
    expect(input?.roomVisibility).toEqual({});
  });

  it('gives a null centre for a deck without model_settings', () => {
    const input = shipSceneInput(payloadDeck(false));
    expect(input).not.toBeNull();
    expect(input?.settings.gridCenter).toBeNull();
  });

  it('returns null for null and undefined', () => {
    expect(shipSceneInput(null)).toBeNull();
    expect(shipSceneInput(undefined)).toBeNull();
  });

  it('does not mutate the payload deck', () => {
    const deck = payloadDeck();
    const before = JSON.stringify(deck);
    shipSceneInput(deck);
    shipOverlayInput(deck);
    expect(JSON.stringify(deck)).toBe(before);
  });
});

describe('shipOverlayInput', () => {
  it('returns the current deck overlay input', () => {
    const overlay = shipOverlayInput(payloadDeck());
    expect(overlay?.deckId).toBe('lower');
    expect(overlay?.rooms.map((r) => r.id)).toEqual(['bridge', 'galley']);
    expect(overlay?.vents).toHaveLength(1);
  });

  it('returns null for null and undefined', () => {
    expect(shipOverlayInput(null)).toBeNull();
    expect(shipOverlayInput(undefined)).toBeNull();
  });
});
