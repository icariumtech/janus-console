/**
 * DeckplanPreviewPane 3D preview (Phase 42 plan 01, EDIT-07, D-08, A5, A14, D-09 seam).
 *
 * MapPreview is wrapped by a component that records the props it gets, so the test reads `scene3d`
 * and the unchanged 2D fallback callbacks without a WebGL context. By default it renders a stub body; the
 * lifecycle block (plan 07) switches `h.real` on, which renders the REAL MapPreview and ShipMapSurface with
 * Ship3DView and the 2D body stubbed (they count mounts and record props), as the surface tests do.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, useState } from 'react';
import { DeckplanPreviewPane } from '../DeckplanPreviewPane';
import { EDITOR_CAPTION } from '@/components/domain/ship3d/editor/editorOptions';
import { MAX_LIVE_CANVASES, liveCanvasCount, takeLease, type LeaseHandle } from '@/components/domain/ship3d/surface/webglLease';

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
    editor?: {
      caption?: string;
      onPoiDrop?: (poiId: string, cell: { x: number; y: number }) => boolean;
      parseSignal?: { get(): { rev: number; ok: boolean }; subscribe(l: () => void): () => void };
      onPick?: (kind: 'door' | 'poi' | 'room', id: string) => void;
      onFloorAdd?: (cell: { x: number; y: number }) => string | null;
      doorWallOf?: (doorId: string) => { wall: { start: { x: number; y: number }; end: { x: number; y: number }; dir: { x: number; y: number }; length: number }; width: number } | null;
      onDoorDrop?: (doorId: string, position: { x: number; y: number }) => boolean;
      highlight?: { get(): { kind: string; id: string } | null; set(h: { kind: string; id: string }): void; clear(): void };
    };
    overlay?: { poi: Array<{ id: string; room: string }> } | null;
  };
};

const h = vi.hoisted(() => ({
  last: null as null | Record<string, unknown>,
  // True: MapPreview renders for real (ShipMapSurface, then the stubs below).
  real: false,
  // Ship3DView stub: mounts, unmounts and every prop set it received, newest last.
  mounts: 0,
  unmounts: 0,
  views: [] as { input: unknown; encounter?: { activeDeckId?: string } }[],
  // MapPreview2D stub: every prop set it received, newest last.
  flat: [] as Record<string, unknown>[],
}));

vi.mock('@/components/gm/MapPreview', async () => {
  const react = await import('react');
  const actual = await vi.importActual<typeof import('@/components/gm/MapPreview')>('@/components/gm/MapPreview');
  return {
    MapPreview: (props: Record<string, unknown>) => {
      h.last = props;
      return h.real
        ? react.createElement(actual.MapPreview, props as never)
        : react.createElement('div', { 'data-testid': 'map-stub' });
    },
  };
});

vi.mock('@/components/domain/ship3d/Ship3DView', async () => {
  const react = await import('react');
  return {
    Ship3DView: (props: { input: unknown; encounter?: { activeDeckId?: string } }) => {
      react.useEffect(() => {
        h.mounts += 1;
        return () => {
          h.unmounts += 1;
        };
      }, []);
      h.views.push(props);
      return react.createElement('div', { 'data-testid': 'ship3d' });
    },
  };
});

vi.mock('@/components/gm/MapPreview2D', async () => {
  const react = await import('react');
  return {
    MapPreview2D: (props: Record<string, unknown>) => {
      h.flat.push(props);
      return react.createElement('div', { 'data-testid': 'map-2d' });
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

// Doors on the shared wall x = 4 of r1 and r2 (the wall runs y 0 to 4): a plain door, a wide one, an `along` door, one
// whose centre is off every wall and one that names a room that does not exist.
const WALL_DOORS = `
name: Test Ship
decks:
  - id: a
    name: Lower Deck
    level: 1
    rooms:
      - {id: r1, name: One, rects: [{x: 0, y: 0, w: 4, h: 4}]}
      - {id: r2, name: Two, rects: [{x: 4, y: 0, w: 4, h: 4}]}
    doors:
      - {id: d1, rooms: [r1, r2], position: {x: 4, y: 2, angle: 90}, type: standard, status: CLOSED}
      - {id: dw, rooms: [r1, r2], position: {x: 4, y: 2, angle: 90}, width: 2, type: standard, status: CLOSED}
      - {id: old, rooms: [r1, r2], along: 0.5, type: standard, status: CLOSED}
      - {id: off, rooms: [r1, r2], position: {x: 2, y: 2, angle: 90}, type: standard, status: CLOSED}
      - {id: ghost, rooms: [r1, nope], position: {x: 4, y: 2, angle: 90}, type: standard, status: CLOSED}
`;
// Two decks that both own a door called dx; the shared wall of deck b is only 2 cells long.
const TWO_DECKS_DX = `
name: Test Ship
decks:
  - id: a
    name: Lower Deck
    level: 1
    rooms:
      - {id: r1, name: One, rects: [{x: 0, y: 0, w: 4, h: 4}]}
      - {id: r2, name: Two, rects: [{x: 4, y: 0, w: 4, h: 4}]}
    doors:
      - {id: dx, rooms: [r1, r2], position: {x: 4, y: 2, angle: 90}, type: standard, status: CLOSED}
  - id: b
    name: Upper Deck
    level: 2
    rooms:
      - {id: r1, name: One, rects: [{x: 0, y: 0, w: 4, h: 4}]}
      - {id: r2, name: Two, rects: [{x: 4, y: 2, w: 4, h: 4}]}
    doors:
      - {id: dx, rooms: [r1, r2], position: {x: 4, y: 3, angle: 90}, type: standard, status: CLOSED}
`;

const handlers = {
  onPoiMove: vi.fn(),
  onDoorMove: vi.fn(),
  onEmptyCellClick: vi.fn(),
  onDoorClick: vi.fn(),
  onPoiClick: vi.fn(),
  onRoomClick: vi.fn(),
};

let selectDeck: (id: string) => void = () => {};

function Harness({ yaml, fileKey }: { yaml: string; fileKey?: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  selectDeck = setSelected;
  return (
    <DeckplanPreviewPane
      yamlText={yaml}
      selectedDeckId={selected}
      onDeckSelect={setSelected}
      fileKey={fileKey}
      {...handlers}
    />
  );
}

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
});

beforeEach(() => {
  vi.useFakeTimers();
  handlers.onPoiMove.mockReset();
  handlers.onDoorMove.mockReset();
  h.last = null;
  h.real = false;
  h.mounts = 0;
  h.unmounts = 0;
  h.views.length = 0;
  h.flat.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function show(yaml: string, fileKey?: string) {
  act(() => {
    root.render(<Harness yaml={yaml} fileKey={fileKey} />);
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

  it('passes one stable editor option with no probe field across a re-parse (T-42-02, plan 08)', () => {
    show(TWO_ROOMS);
    const before = (h.last as Recorded).scene3d!.editor;
    expect(before).toBeDefined();
    expect('probe' in before!).toBe(false);
    expect(Object.keys(before!).sort()).toEqual(['caption', 'doorWallOf', 'highlight', 'onDoorDrop', 'onFloorAdd', 'onPick', 'onPoiDrop', 'parseSignal']);
    show(TWO_ROOMS.replace('Test Ship', 'Other Ship'));
    expect((h.last as Recorded).scene3d!.editor).toBe(before);
  });

  it('the editor option carries the 3D PREVIEW caption and keeps its identity across re-parses (plan 07)', () => {
    show(TWO_ROOMS);
    const before = (h.last as Recorded).scene3d!.editor!;
    expect(EDITOR_CAPTION).toBe('3D PREVIEW');
    expect(before.caption).toBe(EDITOR_CAPTION);
    show(TWO_ROOMS.replace('One', 'Uno'));
    show(TWO_ROOMS.replace('One', 'Uno').replace('Two', 'Dos'));
    expect((h.last as Recorded).scene3d!.editor).toBe(before);
  });

  it('the editorProbe URL flag is gone: it adds nothing to the editor option (plan 08)', () => {
    window.history.pushState({}, '', '/?editorProbe=1');
    try {
      show(TWO_ROOMS);
      expect('probe' in (h.last as Recorded).scene3d!.editor!).toBe(false);
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  describe('onPoiDrop wrapper (plan 08, D-01)', () => {
    it('forwards (poiId, cell.x, cell.y) to the onPoiMove prop and returns true for a true result', () => {
      show(TWO_ROOMS);
      handlers.onPoiMove.mockReturnValueOnce(true);
      const ok = (h.last as Recorded).scene3d!.editor!.onPoiDrop!('core', { x: 3, y: 2 });
      expect(handlers.onPoiMove).toHaveBeenCalledWith('core', 3, 2);
      expect(ok).toBe(true);
    });

    it('returns false exactly when the prop returned false', () => {
      show(TWO_ROOMS);
      handlers.onPoiMove.mockReturnValueOnce(false);
      expect((h.last as Recorded).scene3d!.editor!.onPoiDrop!('core', { x: 3, y: 2 })).toBe(false);
    });

    it('returns true when the prop returns nothing (a 2D-style handler)', () => {
      show(TWO_ROOMS);
      handlers.onPoiMove.mockReturnValueOnce(undefined);
      expect((h.last as Recorded).scene3d!.editor!.onPoiDrop!('core', { x: 3, y: 2 })).toBe(true);
    });

    it('the wrapper keeps its identity across re-parses and calls the latest prop', () => {
      show(TWO_ROOMS);
      const before = (h.last as Recorded).scene3d!.editor!.onPoiDrop;
      show(TWO_ROOMS.replace('One', 'Uno'));
      expect((h.last as Recorded).scene3d!.editor!.onPoiDrop).toBe(before);
    });
  });

  describe('doorWallOf wrapper (plan 10, D-05, D-06, T-42-25)', () => {
    const wallOf = (id: string) => (h.last as Recorded).scene3d!.editor!.doorWallOf!(id);

    it('returns the shared wall run and the default width 1 for a door standing on it', () => {
      show(WALL_DOORS);
      expect(wallOf('d1')).toEqual({
        wall: { start: { x: 4, y: 0 }, end: { x: 4, y: 4 }, dir: { x: 0, y: 1 }, length: 4 },
        width: 1,
      });
    });

    it('returns the authored width of a wide door', () => {
      show(WALL_DOORS);
      expect(wallOf('dw')?.width).toBe(2);
    });

    it.each([
      ['an along door', 'old'],
      ['an unknown door', 'nobody'],
      ['a door whose centre is on no wall', 'off'],
      ['a door that names a room that does not exist', 'ghost'],
    ])('returns null for %s', (_name, id) => {
      show(WALL_DOORS);
      expect(wallOf(id)).toBeNull();
    });

    it('reads the active deck: the same door id resolves to the wall of the selected deck', () => {
      show(TWO_DECKS_DX);
      act(() => selectDeck('a'));
      expect(wallOf('dx')?.wall.length).toBe(4);
      act(() => selectDeck('b'));
      expect(wallOf('dx')?.wall).toEqual({ start: { x: 4, y: 2 }, end: { x: 4, y: 4 }, dir: { x: 0, y: 1 }, length: 2 });
    });

    it('keeps reading the last good parse while the buffer is broken, and keeps one identity', () => {
      show(WALL_DOORS);
      const before = (h.last as Recorded).scene3d!.editor!.doorWallOf;
      show(BROKEN);
      expect((h.last as Recorded).scene3d!.editor!.doorWallOf).toBe(before);
      expect(wallOf('d1')?.width).toBe(1);
    });
  });

  describe('onDoorDrop wrapper (plan 10, D-07)', () => {
    it('forwards (doorId, x, y) to the onDoorMove prop and returns its true', () => {
      show(WALL_DOORS);
      handlers.onDoorMove.mockReturnValueOnce(true);
      const ok = (h.last as Recorded).scene3d!.editor!.onDoorDrop!('d1', { x: 4, y: 2.5 });
      expect(handlers.onDoorMove).toHaveBeenCalledTimes(1);
      expect(handlers.onDoorMove).toHaveBeenCalledWith('d1', 4, 2.5);
      expect(ok).toBe(true);
    });

    it('returns false when the prop returned false or returned nothing', () => {
      show(WALL_DOORS);
      const drop = (h.last as Recorded).scene3d!.editor!.onDoorDrop!;
      handlers.onDoorMove.mockReturnValueOnce(false);
      expect(drop('d1', { x: 4, y: 2.5 })).toBe(false);
      handlers.onDoorMove.mockReturnValueOnce(undefined);
      expect(drop('d1', { x: 4, y: 2.5 })).toBe(false);
    });

    it('keeps one identity across re-parses and calls the latest prop', () => {
      show(WALL_DOORS);
      const before = (h.last as Recorded).scene3d!.editor!.onDoorDrop;
      show(WALL_DOORS.replace('Test Ship', 'Other Ship'));
      expect((h.last as Recorded).scene3d!.editor!.onDoorDrop).toBe(before);
    });

    it('the 2D map is passed no onDoorMove (UI-5, PARITY row 51)', () => {
      show(WALL_DOORS);
      expect(h.last).not.toBeNull();
      expect('onDoorMove' in (h.last as Record<string, unknown>)).toBe(false);
    });
  });

  describe('onPick wrapper and highlight store (plan 09, D-11, UI-8)', () => {
    beforeEach(() => {
      handlers.onDoorClick.mockClear();
      handlers.onPoiClick.mockClear();
      handlers.onRoomClick.mockClear();
    });

    it('maps door to onDoorClick, poi to onPoiClick and room to onRoomClick, one call each', () => {
      show(TWO_ROOMS);
      const editor = (h.last as Recorded).scene3d!.editor!;
      editor.onPick!('door', 'd1');
      expect(handlers.onDoorClick).toHaveBeenCalledTimes(1);
      expect(handlers.onDoorClick).toHaveBeenCalledWith('d1');
      editor.onPick!('poi', 'core');
      expect(handlers.onPoiClick).toHaveBeenCalledTimes(1);
      expect(handlers.onPoiClick).toHaveBeenCalledWith('core');
      editor.onPick!('room', 'r1');
      expect(handlers.onRoomClick).toHaveBeenCalledTimes(1);
      expect(handlers.onRoomClick).toHaveBeenCalledWith('r1');
      expect(handlers.onDoorClick).toHaveBeenCalledTimes(1);
      expect(handlers.onPoiClick).toHaveBeenCalledTimes(1);
    });

    it('keeps one identity across re-parses and still calls the latest handlers', () => {
      show(TWO_ROOMS);
      const before = (h.last as Recorded).scene3d!.editor!.onPick;
      show(TWO_ROOMS.replace('One', 'Uno'));
      const after = (h.last as Recorded).scene3d!.editor!;
      expect(after.onPick).toBe(before);
      after.onPick!('poi', 'core');
      expect(handlers.onPoiClick).toHaveBeenCalledWith('core');
    });

    it('carries one highlight store, empty at first, with the same identity across re-parses', () => {
      show(TWO_ROOMS);
      const store = (h.last as Recorded).scene3d!.editor!.highlight!;
      expect(store.get()).toBeNull();
      store.set({ kind: 'poi', id: 'core' });
      show(TWO_ROOMS.replace('One', 'Uno'));
      expect((h.last as Recorded).scene3d!.editor!.highlight).toBe(store);
      expect(store.get()).toEqual({ kind: 'poi', id: 'core' });
    });

    it('the 2D fallback still receives the same three click props unchanged', () => {
      show(TWO_ROOMS);
      const props = h.last as Recorded;
      expect(props.onDoorClick).toBe(handlers.onDoorClick);
      expect(props.onPoiClick).toBe(handlers.onPoiClick);
      expect(props.onRoomClick).toBe(handlers.onRoomClick);
    });
  });

  describe('onFloorAdd wrapper (plan 09, D-02)', () => {
    beforeEach(() => {
      handlers.onEmptyCellClick.mockReset();
    });

    it('forwards (cell.x, cell.y) to onEmptyCellClick and returns its string result', () => {
      show(TWO_ROOMS);
      handlers.onEmptyCellClick.mockReturnValueOnce('poi_123');
      const id = (h.last as Recorded).scene3d!.editor!.onFloorAdd!({ x: 3, y: 2 });
      expect(handlers.onEmptyCellClick).toHaveBeenCalledTimes(1);
      expect(handlers.onEmptyCellClick).toHaveBeenCalledWith(3, 2);
      expect(id).toBe('poi_123');
    });

    it('returns null when the handler returned null', () => {
      show(TWO_ROOMS);
      handlers.onEmptyCellClick.mockReturnValueOnce(null);
      expect((h.last as Recorded).scene3d!.editor!.onFloorAdd!({ x: 3, y: 2 })).toBeNull();
    });

    it('returns null when the handler returns nothing (a 2D-style handler)', () => {
      show(TWO_ROOMS);
      handlers.onEmptyCellClick.mockReturnValueOnce(undefined);
      expect((h.last as Recorded).scene3d!.editor!.onFloorAdd!({ x: 3, y: 2 })).toBeNull();
    });

    it('keeps one identity across re-parses and calls the latest prop', () => {
      show(TWO_ROOMS);
      const before = (h.last as Recorded).scene3d!.editor!.onFloorAdd;
      show(TWO_ROOMS.replace('One', 'Uno'));
      expect((h.last as Recorded).scene3d!.editor!.onFloorAdd).toBe(before);
    });

    it('the 2D fallback still gets the same handler and ignores its result', () => {
      show(TWO_ROOMS);
      expect((h.last as Recorded).onEmptyCellClick).toBe(handlers.onEmptyCellClick);
    });
  });

  describe('parse signal (plan 08, D-13)', () => {
    const signal = () => (h.last as Recorded).scene3d!.editor!.parseSignal!;

    it('publishes one revision per debounced parse: a good parse, a failed parse, a keystroke burst; ok follows the outcome', () => {
      show(TWO_ROOMS);
      expect(signal().get()).toEqual({ rev: 1, ok: true });
      show(TWO_ROOMS.replace('One', 'Uno'));
      expect(signal().get()).toEqual({ rev: 2, ok: true });
      show(BROKEN);
      expect(signal().get()).toEqual({ rev: 3, ok: false });
      show(TWO_ROOMS);
      expect(signal().get()).toEqual({ rev: 4, ok: true });
      // Three keystrokes inside the debounce window are one parse.
      act(() => root.render(<Harness yaml={TWO_ROOMS.replace('One', 'A')} />));
      act(() => vi.advanceTimersByTime(50));
      act(() => root.render(<Harness yaml={TWO_ROOMS.replace('One', 'AB')} />));
      act(() => vi.advanceTimersByTime(50));
      act(() => root.render(<Harness yaml={TWO_ROOMS.replace('One', 'ABC')} />));
      act(() => vi.advanceTimersByTime(300));
      expect(signal().get().rev).toBe(5);
    });

    it('a deck switch alone does not publish, and the signal object keeps one identity', () => {
      show(TWO_DECKS_POI);
      const before = signal();
      const rev = before.get().rev;
      act(() => selectDeck('b'));
      act(() => vi.advanceTimersByTime(300));
      expect(signal().get().rev).toBe(rev);
      expect(signal()).toBe(before);
    });

    it('publishes after React has committed the new scene input, not inside doParse', () => {
      show(TWO_ROOMS);
      const seen: unknown[] = [];
      const stop = signal().subscribe(() => seen.push((h.last as Recorded).scene3d!.input));
      act(() => root.render(<Harness yaml={TWO_ROOMS.replace('One', 'Uno')} />));
      act(() => vi.advanceTimersByTime(300));
      stop();
      expect(seen).toHaveLength(1);
      // The subscriber ran after the pane re-rendered with the new input: the recorded props are the new ones.
      expect(seen[0]).toBe((h.last as Recorded).scene3d!.input);
    });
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

  describe('lifecycle (plan 07, T-42-09)', () => {
    const view = () => container.querySelector('[data-testid="ship3d"]');
    const flat = () => container.querySelector('[data-testid="map-2d"]');
    const lastView = () => h.views[h.views.length - 1];

    const THREE_ROOMS = TWO_ROOMS.replace(
      '      - {id: r2, name: Two, rects: [{x: 4, y: 0, w: 4, h: 4}]}',
      '      - {id: r2, name: Two, rects: [{x: 4, y: 0, w: 4, h: 4}]}\n      - {id: r3, name: Three, rects: [{x: 8, y: 0, w: 4, h: 4}]}',
    );
    // Room r1 loses its rects for a one-point polygon: the scene model builder throws on it.
    const HALF_POLYGON = TWO_ROOMS.replace('rects: [{x: 0, y: 0, w: 4, h: 4}]', 'polygon: [1, 2]');
    const NO_ROOMS = TWO_ROOMS.replace(/ {6}- \{id: r1.*\n {6}- \{id: r2.*\n/, '').replace('rooms:\n', 'rooms: []\n');

    let held: LeaseHandle[] = [];

    beforeEach(() => {
      h.real = true;
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
      for (const handle of held) handle.release();
      held = [];
      vi.restoreAllMocks();
    });

    it('mounts one Ship3DView for a good deck and no 2D body', () => {
      show(TWO_ROOMS);
      expect(view()).not.toBeNull();
      expect(flat()).toBeNull();
      expect(h.mounts).toBe(1);
    });

    it('three edited re-parses keep one mount and change the input prop each time', () => {
      show(TWO_ROOMS);
      const seen = [lastView().input];
      for (const yaml of [
        TWO_ROOMS.replace('One', 'Uno'),
        THREE_ROOMS,
        THREE_ROOMS.replace('Three', 'Tres'),
      ]) {
        show(yaml);
        const input = lastView().input;
        expect(seen).not.toContain(input);
        seen.push(input);
      }
      expect(h.mounts).toBe(1);
      expect(h.unmounts).toBe(0);
    });

    it('a buffer that fails to parse keeps Ship3DView mounted with the previous input (no 2D flash)', () => {
      show(TWO_ROOMS);
      const before = lastView().input;
      show(BROKEN);
      expect(view()).not.toBeNull();
      expect(flat()).toBeNull();
      expect(lastView().input).toBe(before);
      expect(h.mounts).toBe(1);
      expect(h.unmounts).toBe(0);
    });

    it('an unbuildable edit keeps the previous input and the view; correcting it flows in with no remount', () => {
      show(TWO_ROOMS);
      const before = lastView().input;
      show(HALF_POLYGON);
      expect(view()).not.toBeNull();
      expect(flat()).toBeNull();
      expect(lastView().input).toBe(before);
      show(THREE_ROOMS);
      expect(lastView().input).not.toBe(before);
      expect(view()).not.toBeNull();
      expect(h.mounts).toBe(1);
      expect(h.unmounts).toBe(0);
    });

    it('deleting every room of the deck shows the 2D body and unmounts the view; restoring a room mounts it again', () => {
      show(TWO_ROOMS);
      expect(h.mounts).toBe(1);
      show(NO_ROOMS);
      expect(view()).toBeNull();
      expect(flat()).not.toBeNull();
      expect(h.unmounts).toBe(1);
      expect(liveCanvasCount()).toBe(0);
      show(TWO_ROOMS);
      expect(view()).not.toBeNull();
      expect(flat()).toBeNull();
      expect(h.mounts).toBe(2);
    });

    it('switching the selected deck keeps the view mounted and changes its activeDeckId', () => {
      show(TWO_DECKS_POI);
      expect(lastView().encounter?.activeDeckId).toBe('a');
      act(() => selectDeck('b'));
      expect(lastView().encounter?.activeDeckId).toBe('b');
      expect(h.mounts).toBe(1);
      expect(h.unmounts).toBe(0);
    });

    it('a refused lease shows the 2D body with the five pane callbacks unchanged', () => {
      for (let i = liveCanvasCount(); i < MAX_LIVE_CANVASES; i += 1) held.push(takeLease()!);
      show(TWO_ROOMS);
      expect(view()).toBeNull();
      expect(flat()).not.toBeNull();
      const props = h.flat[h.flat.length - 1];
      expect(props.onPoiMove).toBe(handlers.onPoiMove);
      expect(props.onDoorMove).toBeUndefined();
      expect('onDoorMove' in props).toBe(false);
      expect(props.onEmptyCellClick).toBe(handlers.onEmptyCellClick);
      expect(props.onDoorClick).toBe(handlers.onDoorClick);
      expect(props.onPoiClick).toBe(handlers.onPoiClick);
      expect(props.onRoomClick).toBe(handlers.onRoomClick);
    });

    it('mapId is the fileKey prop and does not change across keystrokes', () => {
      show(TWO_ROOMS, 'data/ships/cronus/deckplan.yaml');
      expect((h.last as Recorded).scene3d!.mapId).toBe('data/ships/cronus/deckplan.yaml');
      show(THREE_ROOMS, 'data/ships/cronus/deckplan.yaml');
      show(THREE_ROOMS.replace('Three', 'Tres'), 'data/ships/cronus/deckplan.yaml');
      expect((h.last as Recorded).scene3d!.mapId).toBe('data/ships/cronus/deckplan.yaml');
      expect(h.mounts).toBe(1);
    });

    it('mapId without a fileKey is the constant deckplan-editor', () => {
      show(TWO_ROOMS);
      expect((h.last as Recorded).scene3d!.mapId).toBe('deckplan-editor');
    });
  });
});
