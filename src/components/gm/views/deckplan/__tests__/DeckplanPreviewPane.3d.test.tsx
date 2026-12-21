/**
 * DeckplanPreviewPane 3D preview (Phase 42 plan 01, EDIT-07, D-08, A5, A14, D-09 seam).
 *
 * MapPreview is stubbed with a component that records the props it gets, so the test reads `scene3d`
 * and the unchanged 2D fallback callbacks without a WebGL context.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, useState } from 'react';
import { DeckplanPreviewPane } from '../DeckplanPreviewPane';

type Recorded = Record<string, unknown> & {
  scene3d?: {
    dev3d: unknown;
    kind: unknown;
    isGM: unknown;
    mapId: unknown;
    activeDeckId: unknown;
    orientation: { projection: string };
    input: { settings: { gridCenter: unknown } };
    behaviour: Record<string, unknown>;
    editor?: { probe?: boolean };
    overlay?: { deckId: string; poi: Array<{ id: string; room: string }> } | null;
  };
};

const h = vi.hoisted(() => ({ last: null as null | Record<string, unknown> }));

vi.mock('@/components/gm/MapPreview', async () => {
  const react = await import('react');
  return {
    MapPreview: (props: Record<string, unknown>) => {
      h.last = props;
      return react.createElement('div', { 'data-testid': 'map-stub' });
    },
  };
});

const TWO_ROOMS = `
name: Test Ship
decks:
  - id: a
    name: Lower Deck
    level: 1
    rooms:
      - {id: r1, name: One, rects: [{x: 0, y: 0, w: 4, h: 4}]}
      - {id: r2, name: Two, rects: [{x: 4, y: 0, w: 4, h: 4}]}
    doors: []
`;
const TWO_DECKS_POI = `
name: Test Ship
decks:
  - id: a
    name: Lower Deck
    level: 1
    rooms:
      - id: r1
        name: One
        rects: [{x: 0, y: 0, w: 4, h: 4}]
        poi:
          - {id: core, icon: reactor core, type: hazard, position: {x: 1, y: 1}}
    doors: []
  - id: b
    name: Upper Deck
    level: 2
    rooms:
      - id: r2
        name: Two
        rects: [{x: 0, y: 0, w: 4, h: 4}]
        poi:
          - {id: crate, icon: crate, type: item, position: {x: 2, y: 2}}
    doors: []
`;
const BROKEN = 'decks: [unclosed\n  - : :';

const handlers = {
  onPoiMove: vi.fn(),
  onEmptyCellClick: vi.fn(),
  onDoorClick: vi.fn(),
  onPoiClick: vi.fn(),
  onRoomClick: vi.fn(),
};

let selectDeck: (id: string) => void = () => {};

function Harness({ yaml }: { yaml: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  selectDeck = setSelected;
  return <DeckplanPreviewPane yamlText={yaml} selectedDeckId={selected} onDeckSelect={setSelected} {...handlers} />;
}

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  vi.useFakeTimers();
  h.last = null;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function show(yaml: string) {
  act(() => {
    root.render(<Harness yaml={yaml} />);
  });
  act(() => {
    vi.advanceTimersByTime(300);
  });
}

describe('deckplan preview pane, 3D scene (EDIT-07)', () => {
  it('passes scene3d with dev3d exactly true, kind preview, isGM true and the selected deck', () => {
    show(TWO_ROOMS);
    const scene = (h.last as Recorded).scene3d;
    expect(scene).toBeDefined();
    expect(scene!.dev3d).toBe(true);
    expect(scene!.kind).toBe('preview');
    expect(scene!.isGM).toBe(true);
    expect(scene!.activeDeckId).toBe('a');
    expect(scene!.orientation.projection).toBe('top-down');
  });

  it('the scene input carries a client-computed centre', () => {
    show(TWO_ROOMS);
    const scene = (h.last as Recorded).scene3d!;
    expect(Array.isArray(scene.input.settings.gridCenter)).toBe(true);
    expect(scene.input.settings.gridCenter).toEqual([4, 2]);
  });

  it('the behaviour is passive, labelled, twist off and has NO localMode key', () => {
    show(TWO_ROOMS);
    const behaviour = (h.last as Recorded).scene3d!.behaviour;
    expect(behaviour.passive).toBe(true);
    expect(behaviour.roomLabels).toBe(true);
    expect(behaviour.twist).toBe(false);
    expect('localMode' in behaviour).toBe(false);
  });

  it('the behaviour turns the pan-only camera on (D-09)', () => {
    show(TWO_ROOMS);
    expect((h.last as Recorded).scene3d!.behaviour.panOnly).toBe(true);
  });

  it('passes one stable editor option, probe off, across a re-parse (T-42-02)', () => {
    show(TWO_ROOMS);
    const before = (h.last as Recorded).scene3d!.editor;
    expect(before).toBeDefined();
    expect(before!.probe).toBe(false);
    show(TWO_ROOMS.replace('Test Ship', 'Other Ship'));
    expect((h.last as Recorded).scene3d!.editor).toBe(before);
  });

  it('editorProbe=1 in the URL turns the probe on', () => {
    window.history.pushState({}, '', '/?editorProbe=1');
    try {
      show(TWO_ROOMS);
      expect((h.last as Recorded).scene3d!.editor!.probe).toBe(true);
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  it('a buffer that fails to parse leaves the previous scene3d input in place', () => {
    show(TWO_ROOMS);
    const before = (h.last as Recorded).scene3d!.input;
    act(() => {
      root.render(<Harness yaml={BROKEN} />);
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const after = (h.last as Recorded).scene3d;
    expect(after).toBeDefined();
    expect(after!.input).toBe(before);
  });

  it('keeps the 2D fallback callbacks unchanged', () => {
    show(TWO_ROOMS);
    const props = h.last as Recorded;
    expect(props.onPoiMove).toBe(handlers.onPoiMove);
    expect(props.onEmptyCellClick).toBe(handlers.onEmptyCellClick);
    expect(props.onDoorClick).toBe(handlers.onDoorClick);
    expect(props.onPoiClick).toBe(handlers.onPoiClick);
    expect(props.onRoomClick).toBe(handlers.onRoomClick);
  });

  describe('overlay (plan 12)', () => {
    it('passes the active deck POIs as scene3d.overlay', () => {
      show(TWO_DECKS_POI);
      const overlay = (h.last as Recorded).scene3d!.overlay;
      expect(overlay).toBeTruthy();
      expect(overlay!.deckId).toBe('a');
      expect(overlay!.poi.map((p) => [p.id, p.room])).toEqual([['core', 'r1']]);
    });

    it('switching the selected deck changes the overlay at once', () => {
      show(TWO_DECKS_POI);
      act(() => selectDeck('b'));
      const overlay = (h.last as Recorded).scene3d!.overlay;
      expect(overlay!.poi.map((p) => p.id)).toEqual(['crate']);
    });

    it('a buffer that fails to parse leaves the last overlay', () => {
      show(TWO_DECKS_POI);
      const before = (h.last as Recorded).scene3d!.overlay;
      expect(before).toBeTruthy();
      act(() => {
        root.render(<Harness yaml={BROKEN} />);
      });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect((h.last as Recorded).scene3d!.overlay).toBe(before);
    });

    it('a re-parse that changes no deck content keeps the same overlay object', () => {
      show(TWO_DECKS_POI);
      const before = (h.last as Recorded).scene3d!.overlay;
      expect(before).toBeTruthy();
      show(TWO_DECKS_POI.replace('Test Ship', 'Other Ship'));
      expect((h.last as Recorded).scene3d!.overlay).toBe(before);
    });
  });
});
