/**
 * overlayInput — the typed, sanitised overlay input for the active deck (Phase 39 plan 04, T-39-10).
 * Hand-built payloads shaped like the server's output; no network, no WebGL.
 */
import { describe, expect, it } from 'vitest';
import { gmOverlayInput, overlayContentKey, playerOverlayInput } from '../overlayInput';

function deck() {
  return {
    id: 'main',
    rooms: [{ id: 'bridge', name: 'Bridge' }, { id: 'vault', name: 'Vault' }],
    details: [
      { id: 'd1', points: [[0, 0], [1, 1]] },
      { id: 'd2', room: 'vault', circle: { cx: 1, cy: 1, r: 1 } },
    ],
    vents: [{ id: 'v1', points: [[0, 0], [2, 0]], label: 'Duct' }],
    poi: [
      { id: 'p1', type: 'item', room: 'bridge', position: { x: 1, y: 2 }, name: 'Console', icon: 'terminal', status: 'ONLINE', description: 'A console.' },
    ],
  };
}

describe('playerOverlayInput', () => {
  it('reads the four lists from current_deck and the deck id', () => {
    const input = playerOverlayInput({ map: { current_deck: deck() } });
    expect(input).not.toBeNull();
    expect(input?.deckId).toBe('main');
    expect(input?.rooms.map((r) => r.id).join(',')).toBe('bridge,vault');
    expect(input?.details).toHaveLength(2);
    expect(input?.vents).toHaveLength(1);
    expect(input?.poi).toHaveLength(1);
  });

  it('gives empty arrays for missing keys and null for a non-object payload', () => {
    const input = playerOverlayInput({ map: { current_deck: { id: 'x' } } });
    expect(input?.deckId).toBe('x');
    expect([input?.rooms, input?.details, input?.vents, input?.poi].map((l) => l?.length).join(',')).toBe('0,0,0,0');
    expect(playerOverlayInput(null)).toBeNull();
    expect(playerOverlayInput('nope')).toBeNull();
    expect(playerOverlayInput({ map: { current_deck: 5 } })).toBeNull();
    expect(playerOverlayInput({})).toBeNull();
  });
});

describe('gmOverlayInput', () => {
  it('reads the same lists from a deck-map object, deck id from id then deck_id', () => {
    const { id, ...rest } = deck();
    expect(id).toBe('main');
    expect(gmOverlayInput({ ...rest, id: 'a', deck_id: 'b' })?.deckId).toBe('a');
    expect(gmOverlayInput({ ...rest, deck_id: 'b' })?.deckId).toBe('b');
    expect(gmOverlayInput({ ...rest })?.deckId).toBe('');
    expect(gmOverlayInput({ ...rest, deck_id: 'b' })?.poi).toHaveLength(1);
  });

  it('returns null for a non-object', () => {
    expect(gmOverlayInput(undefined)).toBeNull();
    expect(gmOverlayInput([])).toBeNull();
    expect(gmOverlayInput('x')).toBeNull();
  });
});

describe('sanitising', () => {
  it('filters non-object entries and keeps only well-formed POIs and vents', () => {
    const d = deck();
    const input = playerOverlayInput({
      map: {
        current_deck: {
          ...d,
          rooms: [...d.rooms, null, 7],
          details: [...d.details, 'junk', null],
          vents: [
            ...d.vents,
            null,
            { id: 3, points: [] },
            { id: 'v2', points: 'nope' },
            { points: [] },
          ],
          poi: [
            ...d.poi,
            null,
            'str',
            { id: 1, room: 'bridge', position: { x: 0, y: 0 }, icon: 'i' },
            { id: 'a', room: 5, position: { x: 0, y: 0 }, icon: 'i' },
            { id: 'b', room: 'bridge', position: { x: 'x', y: 0 }, icon: 'i' },
            { id: 'c', room: 'bridge', position: { x: 0, y: Infinity }, icon: 'i' },
            { id: 'd', room: 'bridge', position: { x: 0, y: 0 }, icon: 9 },
            { id: 'e', room: 'bridge', position: null, icon: 'i' },
          ],
        },
      },
    });
    expect(input?.rooms.map((r) => r.id).join(',')).toBe('bridge,vault');
    expect(input?.details).toHaveLength(2);
    expect(input?.vents.map((v) => v.id).join(',')).toBe('v1,v2');
    expect(input?.poi.map((p) => p.id).join(',')).toBe('p1');
  });

  it('keeps name, status and description only when strings; never stringifies', () => {
    const input = gmOverlayInput({
      ...deck(),
      poi: [
        { id: 'p', type: 'item', room: 'bridge', position: { x: 0, y: 0 }, icon: 'i', name: 42, status: { a: 1 }, description: ['x'] },
        { id: 'q', type: 'item', room: 'bridge', position: { x: 0, y: 0 }, icon: 'i', name: '<b>Hi</b>', status: 'OK', description: '' },
      ],
    });
    const [p, q] = input?.poi ?? [];
    expect(p.name).toBe('');
    expect(p.status).toBeUndefined();
    expect(p.description).toBeUndefined();
    // Text is carried untouched: no trim, no escape, no reformat.
    expect(q.name).toBe('<b>Hi</b>');
    expect(q.status).toBe('OK');
    expect(q.description).toBe('');
  });

  it('carries the shaft id only when it is a string', () => {
    const input = gmOverlayInput({
      ...deck(),
      poi: [
        { id: 'p', type: 'item', room: 'bridge', position: { x: 0, y: 0 }, icon: 'i', shaft: 's1' },
        { id: 'q', type: 'item', room: 'bridge', position: { x: 0, y: 0 }, icon: 'i', shaft: 4 },
      ],
    });
    expect(input?.poi[0].shaft).toBe('s1');
    expect(input?.poi[1].shaft).toBeUndefined();
  });
});

describe('copies', () => {
  it('mutating the result never changes the source payload', () => {
    const source = deck();
    const snapshot = JSON.parse(JSON.stringify(source));
    const input = gmOverlayInput(source);
    expect(input).not.toBeNull();
    expect(input?.poi).toHaveLength(1);
    input?.poi.push({ id: 'z', type: 'item', room: 'r', position: { x: 0, y: 0 }, name: '', icon: 'i' });
    input?.vents.splice(0);
    input?.details.splice(0);
    input?.rooms.splice(0);
    if (input?.poi[0]) input.poi[0].name = 'changed';
    expect(source).toEqual(snapshot);
  });
});

describe('overlayContentKey', () => {
  it('is equal for structurally equal inputs built from different objects', () => {
    const a = gmOverlayInput(deck());
    const b = gmOverlayInput(deck());
    expect(a).not.toBe(b);
    expect(overlayContentKey(a)).toBe(overlayContentKey(b));
  });

  it('changes when a POI name, a vent point, a detail entry or the deck id changes', () => {
    const base = overlayContentKey(gmOverlayInput(deck()));
    const poiName = deck();
    poiName.poi[0].name = 'Other';
    const ventPoint = deck();
    ventPoint.vents[0].points[1] = [3, 0];
    const detail = deck();
    detail.details[0].points = [[0, 0], [1, 2]];
    const deckId = { ...deck(), id: 'other' };
    for (const changed of [poiName, ventPoint, detail, deckId]) {
      expect(overlayContentKey(gmOverlayInput(changed))).not.toBe(base);
    }
  });

  it('gives a stable key for null', () => {
    expect(overlayContentKey(null)).toBe(overlayContentKey(null));
    expect(overlayContentKey(null)).not.toBe(overlayContentKey(gmOverlayInput(deck())));
  });
});
