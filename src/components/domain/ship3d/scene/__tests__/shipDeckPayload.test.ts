/**
 * shipDeckPayload: a `ship_deck_data` block shaped like the server output builds a usable 3D scene input
 * (Phase 41 plan 01, SURF-01, SURF-02, D-08). The literal is typed `ShipDeckData`, so this file also pins that
 * the type carries `model_settings` and the `current_deck` fields `playerSceneInput` reads.
 */
import { describe, expect, it } from 'vitest';
import type { ShipDeckData } from '@/types/gmConsole';
import { deckCountOf, hasCentreOf } from '../../surfaceChoice';
import { playerSceneInput } from '../sceneInput';

const GRID_CENTER: [number, number] = [4.5, 2];

function payloadDeck(withSettings: boolean): ShipDeckData {
  return {
    is_multi_deck: true,
    manifest: {
      name: 'USCSS Morrigan',
      facility_type: 'ship',
      total_decks: 1,
      decks: [{ id: 'lower', name: 'Lower', file: '', level: 1, default: true }],
      hull: { polygon: [[0, 0], [9, 0], [9, 4], [0, 4]] },
    },
    current_deck: {
      id: 'lower',
      deck_id: 'lower',
      name: 'Lower',
      unit_size: 1,
      level: 1,
      rotation: 0,
      rotation_structure_fault: false,
      door_structure_fault: false,
      rooms: [{ id: 'bridge', name: 'BRIDGE', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
      doors: [{ id: 'door_a', rooms: ['bridge'], position: { x: 4, y: 1.5, angle: 90 }, type: 'standard', status: 'CLOSED' }],
    },
    current_deck_id: 'lower',
    slug: 'deckplan',
    ...(withSettings ? { model_settings: { grid_center: GRID_CENTER, accents: { bridge: 'amber' } } } : {}),
  };
}

describe('a payload-shaped ship deck builds a 3D scene input', () => {
  it('carries the server grid centre into the scene settings and holds one deck', () => {
    const data = payloadDeck(true);
    const input = playerSceneInput({ model_settings: data.model_settings, map: data });
    expect(input.settings.gridCenter).toEqual(GRID_CENTER);
    expect(input.settings.accents).toEqual({ bridge: 'amber' });
    expect(input.decks).toHaveLength(1);
    expect(input.decks[0].id).toBe('lower');
  });

  it('has a centre and one deck with rooms', () => {
    const data = payloadDeck(true);
    const input = playerSceneInput({ model_settings: data.model_settings, map: data });
    expect(hasCentreOf(input)).toBe(true);
    expect(deckCountOf(input)).toBe(1);
  });

  it('has no centre without model_settings, the failure mode before this plan', () => {
    const data = payloadDeck(false);
    const input = playerSceneInput({ model_settings: data.model_settings, map: data });
    expect(hasCentreOf(input)).toBe(false);
  });
});
