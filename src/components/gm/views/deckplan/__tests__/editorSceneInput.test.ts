/**
 * editorSceneInput: the parsed deckplan buffer as a scene input (Phase 42 plan 01, EDIT-07, UI-2, A5).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EDITOR_SCENE_DEV3D, chooseEditorInput, editorSceneInput } from '../editorSceneInput';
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

describe('chooseEditorInput (last-good rule, plan 07)', () => {
  const GOOD = editorSceneInput(DOC);
  const OTHER_GOOD = editorSceneInput({ ...DOC, name: 'Renamed' } as unknown as DeckplanDoc);
  // A deck with rooms whose polygon is `[1, 2]`: the scene model builder throws on it.
  const UNBUILDABLE_DOC = {
    decks: [{ id: 'a', level: 1, rooms: [{ id: 'r1', name: 'One', polygon: [1, 2] }], doors: [] }],
  } as unknown as DeckplanDoc;
  const EMPTY_DOC = { decks: [{ id: 'a', level: 1, rooms: [], doors: [] }] } as unknown as DeckplanDoc;

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns next when the active deck has rooms, a centre and builds', () => {
    expect(chooseEditorInput(OTHER_GOOD, GOOD, 'a')).toBe(OTHER_GOOD);
  });

  it('returns next when there is no last good input', () => {
    const unbuildable = editorSceneInput(UNBUILDABLE_DOC);
    expect(chooseEditorInput(unbuildable, null, 'a')).toBe(unbuildable);
  });

  it('returns next for a clean deck with zero rooms, even with a last good input (the 2D fallback is wanted)', () => {
    const empty = editorSceneInput(EMPTY_DOC);
    expect(chooseEditorInput(empty, GOOD, 'a')).toBe(empty);
  });

  it('holds the last good input when the deck has rooms but the builder throws', () => {
    const unbuildable = editorSceneInput(UNBUILDABLE_DOC);
    expect(chooseEditorInput(unbuildable, GOOD, 'a')).toBe(GOOD);
  });

  it('holds the last good input when the deck has rooms but no usable centre', () => {
    const noCentre = { ...GOOD, settings: { ...GOOD.settings, gridCenter: null } };
    expect(chooseEditorInput(noCentre, GOOD, 'a')).toBe(GOOD);
  });

  it('judges only the active deck: a broken other deck does not hold the input', () => {
    const doc = {
      decks: [
        { id: 'a', level: 1, rooms: [{ id: 'r1', name: 'One', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }], doors: [] },
        { id: 'b', level: 2, rooms: [{ id: 'r2', name: 'Two', polygon: [1, 2] }], doors: [] },
      ],
    } as unknown as DeckplanDoc;
    const next = editorSceneInput(doc);
    expect(chooseEditorInput(next, GOOD, 'a')).toBe(next);
    expect(chooseEditorInput(next, GOOD, 'b')).toBe(GOOD);
  });
});
