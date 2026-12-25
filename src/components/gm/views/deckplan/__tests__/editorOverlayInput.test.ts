/**
 * editorOverlayInput: the active deck's map data as the overlay of the editor's 3D preview
 * (Phase 42 plan 12, EDIT-07, T-42-26).
 */
import { describe, expect, it } from 'vitest';
import { editorOverlayInput } from '../editorOverlayInput';
import { deckToMapData, parseYamlSafe } from '../useDeckplanModel';

const DECK_YAML = `
name: Test Ship
decks:
  - id: a
    name: Lower Deck
    level: 1
    rooms:
      - id: reactor
        name: Reactor
        rects: [{x: 0, y: 0, w: 4, h: 4}]
        poi:
          - {id: reactor_core, icon: reactor core, label: "Reactor Core", type: hazard, position: {x: 1, y: 2}}
      - id: bridge
        name: Bridge
        rects: [{x: 4, y: 0, w: 4, h: 4}]
        poi:
          - {id: console, icon: terminal, name: Console}
    doors: []
    vents:
      - {id: v1, points: [[0, 0], [2, 0]]}
    details:
      - {id: d1, points: [[0, 1], [3, 1]]}
`;

describe('editorOverlayInput (EDIT-07)', () => {
  it('is null for no map data', () => {
    expect(editorOverlayInput(null)).toBeNull();
  });

  it('keeps the POIs of a deck, room-authored ones carrying their owning room, position and icon', () => {
    const mapData = deckToMapData(parseYamlSafe(DECK_YAML), 'a');
    const overlay = editorOverlayInput(mapData);
    expect(overlay).not.toBeNull();
    expect(overlay!.poi.map((p) => p.id).sort()).toEqual(['console', 'reactor_core']);
    const core = overlay!.poi.find((p) => p.id === 'reactor_core')!;
    expect(core.room).toBe('reactor');
    expect(core.icon).toBe('reactor core');
    expect(core.position).toEqual({ x: 1, y: 2 });
    // A room-level POI with no position takes the room centre (A16: the flatten sets room and position).
    const console_ = overlay!.poi.find((p) => p.id === 'console')!;
    expect(console_.room).toBe('bridge');
    expect(console_.position).toEqual({ x: 6, y: 2 });
  });

  it('passes the details and vents of the deck through', () => {
    const overlay = editorOverlayInput(deckToMapData(parseYamlSafe(DECK_YAML), 'a'))!;
    expect(overlay.details).toHaveLength(1);
    expect(overlay.vents.map((v) => v.id)).toEqual(['v1']);
    expect(overlay.rooms.map((r) => r.id)).toEqual(['reactor', 'bridge']);
  });

  it('drops a malformed POI (no icon, NaN or missing position) beside a good one and never throws (T-42-26)', () => {
    const good = { id: 'ok', type: 'item', room: 'r1', position: { x: 1, y: 1 }, name: 'OK', icon: 'crate' };
    const mapData = {
      rooms: [],
      poi: [
        good,
        { id: 'noicon', room: 'r1', position: { x: 1, y: 1 } },
        { id: 'nan', room: 'r1', icon: 'crate', position: { x: Number.NaN, y: 1 } },
        { id: 'nopos', room: 'r1', icon: 'crate' },
      ],
    };
    let overlay: ReturnType<typeof editorOverlayInput> = null;
    expect(() => {
      overlay = editorOverlayInput(mapData);
    }).not.toThrow();
    expect(overlay!.poi.map((p) => p.id)).toEqual(['ok']);
  });
});
