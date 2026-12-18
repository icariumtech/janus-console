/**
 * editorSceneInput: the parsed deckplan buffer as a scene input (Phase 42 plan 01, EDIT-07, UI-2, A5).
 */
import { describe, expect, it } from 'vitest';
import { EDITOR_SCENE_DEV3D, editorSceneInput } from '../editorSceneInput';
import { computeGridCentre } from '@/components/domain/ship3d/scene/gridCentre';
import type { DeckplanDoc } from '../useDeckplanModel';

const DOC: DeckplanDoc = {
  name: 'Test Ship',
  hull: { polygon: [[0, 0], [20, 0], [20, 10], [0, 10]] },
  decks: [
    {
      id: 'a',
      name: 'Lower',
      level: 1,
      rotation: 90,
      rooms: [
        { id: 'r1', name: 'One', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
        { id: 'r2', name: 'Two', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
      ],
      doors: [{ id: 'd1', rooms: ['r1', 'r2'], position: { x: 4, y: 1, angle: 90 } }],
    },
    {
      id: 'b',
      name: 'Upper',
      level: 2,
      rooms: [{ id: 'r3', name: 'Three', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
      doors: [],
    },
  ],
} as unknown as DeckplanDoc;

describe('editorSceneInput', () => {
  it('EDITOR_SCENE_DEV3D is the boolean true (3D always, A5)', () => {
    expect(EDITOR_SCENE_DEV3D).toBe(true);
  });

  it('settings.gridCenter equals the client centre of the decks and hull', () => {
    const input = editorSceneInput(DOC);
    expect(input.settings.gridCenter).toEqual(computeGridCentre(DOC.decks, DOC.hull));
    expect(input.settings.gridCenter).toEqual([10, 5]);
  });

  it('each deck keeps its id, level, rotation, rooms and doors', () => {
    const input = editorSceneInput(DOC);
    expect(input.decks.map((d) => d.id)).toEqual(['a', 'b']);
    expect(input.decks.map((d) => d.level)).toEqual([1, 2]);
    expect(input.decks[0].rotation).toBe(90);
    expect(input.decks[0].rooms).toHaveLength(2);
    expect(input.decks[0].doors).toHaveLength(1);
    expect(input.decks[1].rooms).toHaveLength(1);
  });

  it('carries the shared hull and one hull entry per deck', () => {
    const input = editorSceneInput(DOC);
    expect(input.sharedHull).toEqual(DOC.hull);
    expect(input.hullDecks.map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('both fault flags are false (the scene fault gate checks the decks) and room visibility is empty', () => {
    const input = editorSceneInput(DOC);
    expect(input.faultFlags).toEqual({ rotation: false, door: false });
    expect(input.roomVisibility).toEqual({});
  });

  it('a doc with no finite geometry gives a null centre and does not throw', () => {
    const input = editorSceneInput({ decks: [{ id: 'x', level: 1, rooms: [] }] } as unknown as DeckplanDoc);
    expect(input.settings.gridCenter).toBeNull();
  });
});
