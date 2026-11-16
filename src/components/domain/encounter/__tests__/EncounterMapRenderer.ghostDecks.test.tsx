import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapDisplay } from '../EncounterMapDisplay';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import { GhostDeckLayer } from '../renderer/GhostDeckLayer';
import { buildProjection, type ViewOrientation, type RotationOffset } from '../geometry/viewOrientation';
import { makeMapView } from '../geometry/mapView';
import type { ComponentProps } from 'react';
import type { DeckStackInput, GhostDeck, GridEncounterMapData, HullDef } from '../../../../types/encounterMap';

// Tracer: a payload-shaped multi-deck map whose location_data.map carries
// adjacent_decks, rendered through EncounterMapDisplay, draws one inert ghost
// layer in iso and none in top-down (Phase 35: D-01, D-03, D-04, D-15, D-21).

const HULL = {
  polygon: [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ] as [number, number][],
};

const GHOST_HULL = {
  polygons: [
    [
      [0, 0],
      [6, 0],
      [6, 6],
      [0, 6],
    ] as [number, number][],
  ],
};

function baseMap(withGhosts: boolean) {
  return {
    is_multi_deck: true,
    manifest: {
      name: 'Ship',
      total_decks: 2,
      decks: [
        { id: 'deck_b', name: 'Deck B', level: 1, file: '' },
        { id: 'deck_a', name: 'Deck A', level: 2, file: '' },
      ],
      hull: HULL,
    },
    current_deck: {
      id: 'deck_b',
      name: 'Deck B',
      level: 1,
      unit_size: 30,
      rooms: [{ id: 'b1', name: 'Room B', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
      doors: [],
    },
    current_deck_id: 'deck_b',
    ...(withGhosts
      ? {
          adjacent_decks: [
            {
              id: 'deck_a',
              name: 'Deck A',
              level: 2,
              rotation: 0,
              unit_size: 30,
              hull: GHOST_HULL,
              rooms: [
                { id: 'a1', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
                { id: 'a2', circle: { cx: 6, cy: 3, r: 2 } },
              ],
            },
          ],
        }
      : {}),
  };
}

function locationData(withGhosts = true) {
  return { slug: 'ship', name: 'Ship', type: 'ship', map: baseMap(withGhosts) };
}

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const TOP_DOWN: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  gsap.globalTimeline.clear();
});

async function mount(
  viewOrientation: ViewOrientation,
  withGhosts = true,
): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(
      <EncounterMapDisplay
        locationData={locationData(withGhosts)}
        currentLevel={1}
        totalLevels={2}
        viewOrientation={viewOrientation}
      />,
    );
  });
  return container;
}

describe('ghost deck layer (tracer)', () => {
  it('draws exactly one ghost layer for the neighbouring deck in iso', async () => {
    const c = await mount(ISO);
    expect(c.querySelectorAll('[data-ghost-deck]')).toHaveLength(1);
    expect(c.querySelectorAll('[data-ghost-deck="deck_a"]')).toHaveLength(1);
  });

  it('is inert and draws hull, floors and walls only', async () => {
    const c = await mount(ISO);
    const ghost = c.querySelector('[data-ghost-deck="deck_a"]') as SVGGElement;
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    expect(ghost.getAttribute('pointer-events')).toBe('none');
    expect(ghost.querySelectorAll('[id]')).toHaveLength(0);
    expect(ghost.querySelectorAll('text')).toHaveLength(0);
    expect(ghost.querySelectorAll('[class*="door"]')).toHaveLength(0);
    expect(ghost.querySelectorAll('[class*="poi"]')).toHaveLength(0);
    expect(ghost.querySelectorAll('[class*="token"]')).toHaveLength(0);
    expect(ghost.querySelectorAll('.encounter-map__ghost-floor').length).toBeGreaterThanOrEqual(1);
    expect(ghost.querySelectorAll('.encounter-map__ghost-wall').length).toBeGreaterThanOrEqual(1);
    expect(ghost.querySelector('path.encounter-map__ghost-hull-fill')).not.toBeNull();
  });

  it('sits one stack step above the active deck at half opacity', async () => {
    const c = await mount(ISO);
    const ghost = c.querySelector('[data-ghost-deck="deck_a"]') as SVGGElement;
    // slot +1, step = the tallest vertical slice of the union hull (manifest square 10 at
    // unit 30 in iso, 10 * 30 * SQRT1_2) plus one cell (G-35-1); higher level drawn higher.
    // GSAP owns the keyed wrapper's y and opacity (35-08), React sets neither.
    const wrapper = ghost.parentElement as Element;
    expect(wrapper.getAttribute('data-stack-layer')).toBe('deck_a');
    expect(Number(gsap.getProperty(wrapper, 'y'))).toBeCloseTo(-(10 * 30 * Math.SQRT1_2 + 30), 3);
    expect(gsap.getProperty(wrapper, 'opacity')).toBe(0.5);
  });

  it('draws no ghost layer in top-down', async () => {
    const c = await mount(TOP_DOWN);
    expect(c.querySelectorAll('[data-ghost-deck]')).toHaveLength(0);
    expect(c.querySelectorAll('.encounter-map__floor').length).toBeGreaterThanOrEqual(1);
  });

  it('keeps a ship_deck_data-shaped map (no adjacent_decks) single-deck in iso (D-21)', async () => {
    const c = await mount(ISO, false);
    expect(c.querySelectorAll('[data-ghost-deck]')).toHaveLength(0);
    expect(c.querySelectorAll('.encounter-map__floor').length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// Plan 35-03 Task 1: visibility predicate, GM dimming, defensive rooms, inertness
// (D-06, D-07, D-15, D-16, D-18). These mount EncounterMapRenderer directly.
// ---------------------------------------------------------------------------

const ACTIVE_MAP: GridEncounterMapData = {
  name: 'Deck B',
  deck_id: 'deck_b',
  unit_size: 30,
  rooms: [{ id: 'b1', name: 'Room B', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
};

function ghostDeck(overrides: Partial<GhostDeck> & { id: string; level: number }): GhostDeck {
  return {
    rotation: 0,
    unit_size: 30,
    rooms: [],
    ...overrides,
  };
}

const SHOWN_HIDDEN_GHOST = ghostDeck({
  id: 'deck_a',
  level: 2,
  rooms: [
    { id: 'shown', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
    { id: 'hidden', rects: [{ x: 6, y: 0, w: 4, h: 4 }] },
  ],
});

interface RendererOpts {
  isGM?: boolean;
  roomVisibility?: Record<string, boolean>;
  decks?: GhostDeck[];
  onRoomClick?: (id: string) => void;
  onRoomToggle?: (id: string, visible: boolean) => void;
}

async function mountRenderer(opts: RendererOpts = {}): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(
      <EncounterMapRenderer
        mapData={ACTIVE_MAP}
        isGM={opts.isGM ?? false}
        roomVisibility={opts.roomVisibility}
        currentLevel={1}
        totalLevels={2}
        viewOrientation={ISO}
        deckStack={{ activeDeckId: 'deck_b', activeLevel: 1, decks: opts.decks ?? [SHOWN_HIDDEN_GHOST] }}
        onRoomClick={opts.onRoomClick}
        onRoomToggle={opts.onRoomToggle}
      />,
    );
  });
  return container;
}

/** Room groups of a ghost: direct child groups that hold at least one ghost floor. */
function ghostRoomGroups(c: HTMLElement, deckId: string): Element[] {
  const ghost = c.querySelector(`[data-ghost-deck="${deckId}"]`)!;
  return Array.from(ghost.children).filter(
    (el) => el.tagName.toLowerCase() === 'g' && el.querySelector('.encounter-map__ghost-floor'),
  );
}

describe('ghost room visibility and dimming (D-06, D-07, D-18)', () => {
  it('GM sees a hidden ghost room dimmed to 0.25 and a shown room undimmed (D-07)', async () => {
    const c = await mountRenderer({ isGM: true, roomVisibility: { hidden: false } });
    const rooms = ghostRoomGroups(c, 'deck_a');
    expect(rooms.length).toBe(2);
    expect(rooms[0].hasAttribute('opacity')).toBe(false);
    expect(rooms[1].getAttribute('opacity')).toBe('0.25');
  });

  it('a player never gets a ghost room that is explicitly hidden (D-06, D-18)', async () => {
    const c = await mountRenderer({ isGM: false, roomVisibility: { hidden: false } });
    const rooms = ghostRoomGroups(c, 'deck_a');
    expect(rooms.length).toBe(1);
    expect(rooms[0].hasAttribute('opacity')).toBe(false);
  });

  it('a missing visibility key counts as visible for players (undefined and empty map)', async () => {
    const a = await mountRenderer({ isGM: false, roomVisibility: undefined });
    expect(ghostRoomGroups(a, 'deck_a').length).toBe(2);
    const b = await mountRenderer({ isGM: false, roomVisibility: {} });
    expect(ghostRoomGroups(b, 'deck_a').length).toBe(2);
  });
});

describe('malformed ghost data (UI error row)', () => {
  it('skips rooms-less decks, null rooms and shapeless rooms; reports with console.error only', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const noRooms = { id: 'no_rooms', level: 0, unit_size: 30 } as unknown as GhostDeck;
      const nullRooms = ghostDeck({
        id: 'null_rooms',
        level: -1,
        rooms: [null, undefined, 'junk'] as unknown as GhostDeck['rooms'],
      });
      const shapeless = ghostDeck({
        id: 'shapeless',
        level: 3,
        rooms: [{ id: 'empty' }, { id: 'ok', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
      });
      const valid = ghostDeck({
        id: 'valid',
        level: 2,
        rooms: [{ id: 'v1', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
      });
      const c = await mountRenderer({ decks: [noRooms, nullRooms, shapeless, valid] });
      expect(c.querySelectorAll('[data-ghost-deck]')).toHaveLength(4);
      expect(ghostRoomGroups(c, 'valid').length).toBe(1);
      expect(ghostRoomGroups(c, 'shapeless').length).toBe(1);
      expect(errorSpy).toHaveBeenCalled();
      // The active deck still renders.
      expect(c.querySelectorAll('.encounter-map__floor').length).toBeGreaterThanOrEqual(1);
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe('ghost inertness (D-15) and memo guard (D-16)', () => {
  for (const isGM of [true, false]) {
    it(`pointer and context-menu events on ghost floor and wall reach no room handler (isGM=${isGM})`, async () => {
      const onRoomClick = vi.fn();
      const onRoomToggle = vi.fn();
      const c = await mountRenderer({ isGM, onRoomClick, onRoomToggle });
      const ghost = c.querySelector('[data-ghost-deck="deck_a"]')!;
      const targets = [
        ghost.querySelector('.encounter-map__ghost-floor')!,
        ghost.querySelector('.encounter-map__ghost-wall')!,
      ];
      expect(targets.every(Boolean)).toBe(true);
      await act(async () => {
        for (const el of targets) {
          for (const type of ['pointerdown', 'pointerup', 'contextmenu', 'click']) {
            el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
          }
        }
      });
      expect(onRoomClick).not.toHaveBeenCalled();
      expect(onRoomToggle).not.toHaveBeenCalled();
      expect(c.querySelectorAll('[data-ghost-deck] [pointer-events]')).toHaveLength(0);
    });
  }

  it('GhostDeckLayer is a React.memo component', () => {
    expect((GhostDeckLayer as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for('react.memo'));
  });
});

// ---------------------------------------------------------------------------
// Plan 35-03 Task 2: framing, projection and offset, paint order, shared hull
// (D-05, D-13, D-16).
// ---------------------------------------------------------------------------

type RendererProps = ComponentProps<typeof EncounterMapRenderer>;

async function mountStack(
  props: Partial<RendererProps>,
): Promise<{ c: HTMLDivElement; rerender: (next: Partial<RendererProps>) => Promise<void> }> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const element = (p: Partial<RendererProps>) => (
    <EncounterMapRenderer mapData={ACTIVE_MAP} currentLevel={1} totalLevels={2} viewOrientation={ISO} {...p} />
  );
  await act(async () => root.render(element(props)));
  return {
    c: container,
    rerender: async (next) => {
      await act(async () => root.render(element(next)));
    },
  };
}

function stackOf(decks: GhostDeck[], activeDeckId = 'deck_b', activeLevel = 1): DeckStackInput {
  return { activeDeckId, activeLevel, decks };
}

const SQUARE: [number, number][] = [
  [0, 0],
  [4, 0],
  [4, 3],
  [0, 3],
];

function pointsFor(offset: RotationOffset, unit: number, poly: [number, number][], rotation = 0): string {
  const view = makeMapView(buildProjection('iso', offset, unit, rotation));
  return poly
    .map(([gx, gy]) => {
      const sp = view.project({ gx, gy });
      return `${sp.x},${sp.y}`;
    })
    .join(' ');
}

function svgViewBox(c: HTMLElement): string | null {
  return c.querySelector('svg.encounter-map-renderer__svg')!.getAttribute('viewBox');
}

describe('ghosts frame the active deck (D-05, G-35-1)', () => {
  const viewBoxNumbers = (c: HTMLElement) => svgViewBox(c)!.split(' ').map(Number);

  it('keeps the svg viewBox string identical with and without a stack when the ghost sits inside the manifest hull', async () => {
    const near = ghostDeck({
      id: 'near',
      level: 2,
      hull: { polygons: [[[0, 0], [2, 0], [2, 2], [0, 2]]] },
      rooms: [{ id: 'near1', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
    });
    const without = await mountStack({ hull: { polygon: SQUARE } });
    const withStack = await mountStack({ hull: { polygon: SQUARE }, deckStack: stackOf([near]) });
    expect(withStack.c.querySelectorAll('[data-ghost-deck]').length).toBe(1);
    expect(svgViewBox(withStack.c)).toBe(svgViewBox(without.c));
  });

  it('keeps the viewBox centre and width for a far-off ghost; only the height grows, to the cap', async () => {
    const farGhost = ghostDeck({
      id: 'far',
      level: 2,
      hull: { polygons: [[[900, 900], [1000, 900], [1000, 1000], [900, 1000]]] },
      rooms: [{ id: 'far1', rects: [{ x: 900, y: 900, w: 50, h: 50 }] }],
    });
    const without = await mountStack({ hull: { polygon: SQUARE } });
    const withStack = await mountStack({ hull: { polygon: SQUARE }, deckStack: stackOf([farGhost]) });
    expect(withStack.c.querySelectorAll('[data-ghost-deck]').length).toBe(1);
    const [x0, y0, w0, h0] = viewBoxNumbers(without.c);
    const [x1, y1, w1, h1] = viewBoxNumbers(withStack.c);
    expect(x1).toBeCloseTo(x0, 6);
    expect(w1).toBeCloseTo(w0, 6);
    expect(y1 + h1 / 2).toBeCloseTo(y0 + h0 / 2, 6);
    // The no-stack height is 4 times the band; the cap is 12 times the band.
    expect(h1).toBeCloseTo((h0 * 12) / 4, 6);
  });
});

describe('ghost projection follows the displayed offset (D-13)', () => {
  for (const offset of [0, 90, 180, 270] as RotationOffset[]) {
    it(`projects a polygon floor like makeMapView(buildProjection('iso', ${offset}, 30, 0))`, async () => {
      const ghost = ghostDeck({ id: 'deck_a', level: 2, rooms: [{ id: 'p', polygon: SQUARE }] });
      const { c } = await mountStack({
        deckStack: stackOf([ghost]),
        viewOrientation: { projection: 'iso', rotationOffset: offset },
      });
      const floor = c.querySelector('[data-ghost-deck] polygon.encounter-map__ghost-floor')!;
      expect(floor.getAttribute('points')).toBe(pointsFor(offset, 30, SQUARE));
    });
  }

  it('gives different floor points at offset 0 and 90', async () => {
    const ghost = ghostDeck({ id: 'deck_a', level: 2, rooms: [{ id: 'p', polygon: SQUARE }] });
    const a = await mountStack({ deckStack: stackOf([ghost]), viewOrientation: { projection: 'iso', rotationOffset: 0 } });
    const b = await mountStack({ deckStack: stackOf([ghost]), viewOrientation: { projection: 'iso', rotationOffset: 90 } });
    const pa = a.c.querySelector('[data-ghost-deck] polygon.encounter-map__ghost-floor')!.getAttribute('points');
    const pb = b.c.querySelector('[data-ghost-deck] polygon.encounter-map__ghost-floor')!.getAttribute('points');
    expect(pa).not.toBe(pb);
  });

  it('unmounts every ghost in the commit that switches to top-down and restores them on iso', async () => {
    const ghost = ghostDeck({ id: 'deck_a', level: 2, rooms: [{ id: 'p', polygon: SQUARE }] });
    const { c, rerender } = await mountStack({ deckStack: stackOf([ghost]), viewOrientation: ISO });
    expect(c.querySelectorAll('[data-ghost-deck]').length).toBe(1);
    await rerender({ deckStack: stackOf([ghost]), viewOrientation: TOP_DOWN });
    expect(c.querySelectorAll('[data-ghost-deck]').length).toBe(0);
    await rerender({ deckStack: stackOf([ghost]), viewOrientation: ISO });
    expect(c.querySelectorAll('[data-ghost-deck]').length).toBe(1);
  });
});

describe('ghost paint order (UI zero-one-many)', () => {
  it('paints slot -2, +2, -1, +1 then the active hull last for a 5-deck stack', async () => {
    const mk = (n: number) =>
      ghostDeck({ id: `deck_${n}`, level: n, rooms: [{ id: `r${n}`, rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] });
    const { c } = await mountStack({
      mapData: { ...ACTIVE_MAP, deck_id: 'deck_3', rooms: [{ id: 'r3', name: 'R3', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] },
      hull: { polygon: SQUARE },
      deckStack: stackOf([mk(1), mk(2), mk(4), mk(5)], 'deck_3', 3),
    });
    const ids = Array.from(c.querySelectorAll('[data-ghost-deck]')).map((g) => g.getAttribute('data-ghost-deck'));
    expect(ids).toEqual(['deck_1', 'deck_5', 'deck_2', 'deck_4']);
    const hull = c.querySelector('g.encounter-map__hull')!;
    expect(hull).not.toBeNull();
    for (const g of Array.from(c.querySelectorAll('[data-ghost-deck]'))) {
      expect(g.compareDocumentPosition(hull) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('draws one +/-1 ghost for a 2-deck location', async () => {
    const ghost = ghostDeck({ id: 'deck_a', level: 2, rooms: [{ id: 'p', polygon: SQUARE }] });
    const { c } = await mountStack({ deckStack: stackOf([ghost]) });
    expect(c.querySelectorAll('[data-ghost-deck]').length).toBe(1);
  });
});

describe('shared manifest hull is deduped by reference (P13)', () => {
  const POLY = [[0, 0], [6, 0], [6, 6], [0, 6]] as [number, number][];
  const countSubpaths = (d: string) => (d.match(/M /g) ?? []).length;

  it('does not double-draw a hull that is the same object on the ghost and the renderer', async () => {
    const shared: HullDef = { polygons: [POLY] };
    const ghost = ghostDeck({ id: 'deck_a', level: 2, hull: shared, rooms: [{ id: 'p', polygon: SQUARE }] });
    const { c } = await mountStack({ hull: shared, deckStack: stackOf([ghost]) });
    const d = c.querySelector('[data-ghost-deck] path.encounter-map__ghost-hull-fill')!.getAttribute('d')!;
    expect(countSubpaths(d)).toBe(1);
  });

  it('draws both when the ghost hull is equal by value but a distinct object', async () => {
    const shared: HullDef = { polygons: [POLY] };
    const ghost = ghostDeck({ id: 'deck_a', level: 2, hull: structuredClone(shared), rooms: [{ id: 'p', polygon: SQUARE }] });
    const { c } = await mountStack({ hull: shared, deckStack: stackOf([ghost]) });
    const d = c.querySelector('[data-ghost-deck] path.encounter-map__ghost-hull-fill')!.getAttribute('d')!;
    expect(countSubpaths(d)).toBe(2);
  });
});

describe('ghost defaults (UI partial)', () => {
  it('projects with rotation 0 and unit size 40 and draws only the manifest hull', async () => {
    const manifest: HullDef = { polygons: [[[0, 0], [6, 0], [6, 6], [0, 6]]] };
    const ghost: GhostDeck = { id: 'deck_a', level: 2, rooms: [{ id: 'p', polygon: SQUARE }] };
    const { c } = await mountStack({ hull: manifest, deckStack: stackOf([ghost]) });
    const floor = c.querySelector('[data-ghost-deck] polygon.encounter-map__ghost-floor')!;
    expect(floor.getAttribute('points')).toBe(pointsFor(0, 40, SQUARE));
    const outlines = c.querySelectorAll('[data-ghost-deck] polygon.encounter-map__ghost-hull-outline');
    expect(outlines.length).toBe(1);
    expect(outlines[0].getAttribute('points')).toBe(pointsFor(0, 40, manifest.polygons![0]));
  });
});

// ---------------------------------------------------------------------------
// Plan 35-08 Task 1: keyed stack-layer wrappers whose y and opacity only GSAP
// writes (D-02, D-09, D-13, D-16). Replaces the 35-01 stub in which React owned
// the ghost root's transform and opacity.
// ---------------------------------------------------------------------------

function fiveDeckStack() {
  const mk = (n: number) =>
    ghostDeck({ id: `deck_${n}`, level: n, rooms: [{ id: `r${n}`, rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] });
  return {
    mapData: { ...ACTIVE_MAP, deck_id: 'deck_3', rooms: [{ id: 'r3', name: 'R3', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] },
    hull: { polygon: SQUARE },
    deckStack: stackOf([mk(1), mk(2), mk(4), mk(5)], 'deck_3', 3),
  } satisfies Partial<RendererProps>;
}

const layerOf = (c: HTMLElement, id: string) => c.querySelector(`[data-stack-layer="${id}"]`)!;
const rotationGroup = (c: HTMLElement) =>
  Array.from(c.querySelector('svg.encounter-map-renderer__svg')!.children).find((el) => el.tagName.toLowerCase() === 'g')!;

describe('GSAP-owned rest values on keyed stack layers (D-02, D-16)', () => {
  it('writes y and opacity per slot with gsap.set (the union-hull step, G-35-1)', async () => {
    const { c } = await mountStack(fiveDeckStack());
    // Hull prop is the 4 by 3 rectangle: its tallest slice is its short side of 3 cells.
    const S = 3 * 30 * Math.SQRT1_2 + 30;
    const expected: Record<string, [number, number]> = {
      deck_1: [2 * S, 0.25],
      deck_2: [S, 0.5],
      deck_3: [0, 1],
      deck_4: [-S, 0.5],
      deck_5: [-2 * S, 0.25],
    };
    for (const [id, [y, opacity]] of Object.entries(expected)) {
      const el = layerOf(c, id);
      expect(Number(gsap.getProperty(el, 'y')), `${id} y`).toBeCloseTo(y, 3);
      expect(gsap.getProperty(el, 'opacity'), `${id} opacity`).toBe(opacity);
    }
  });

  it('React sets no transform or opacity attribute on a wrapper or on a ghost root', async () => {
    const { c } = await mountStack(fiveDeckStack());
    const nodes = [...Array.from(c.querySelectorAll('[data-stack-layer]')), ...Array.from(c.querySelectorAll('[data-ghost-deck]'))];
    expect(nodes).toHaveLength(9);
    for (const el of nodes) {
      expect(el.getAttribute('transform')).toBeNull();
      expect(el.getAttribute('opacity')).toBeNull();
    }
  });
});

describe('keyed stack-layer structure (D-09)', () => {
  it('every wrapper is a direct child of the rotation group; the active one holds the rooms and comes last', async () => {
    const { c } = await mountStack(fiveDeckStack());
    const group = rotationGroup(c);
    const wrappers = Array.from(c.querySelectorAll('[data-stack-layer]'));
    expect(wrappers).toHaveLength(5);
    for (const w of wrappers) expect(w.parentElement).toBe(group);
    expect(wrappers.map((w) => w.getAttribute('data-stack-slot'))).toEqual(['-2', '2', '-1', '1', '0']);
    const active = wrappers[wrappers.length - 1];
    expect(active.getAttribute('data-stack-layer')).toBe('deck_3');
    expect(active.querySelector('.encounter-map__rooms')).not.toBeNull();
    for (const w of wrappers.slice(0, -1)) {
      expect(w.querySelector('.encounter-map__rooms')).toBeNull();
      expect(w.querySelector('[data-ghost-deck]')).not.toBeNull();
    }
  });
});

describe('top-down leaves no residue (D-13)', () => {
  it('collapses to the single active wrapper with no inline opacity or transform', async () => {
    const stack = fiveDeckStack();
    const { c, rerender } = await mountStack(stack);
    await rerender({ ...stack, viewOrientation: TOP_DOWN });
    // A rotation fade may be in flight; finish it so the displayed view is top-down.
    await act(async () => {
      (gsap.getById('view-transition') as gsap.core.Timeline | undefined)?.progress(1, false);
    });
    const wrappers = c.querySelectorAll('[data-stack-layer]');
    expect(wrappers).toHaveLength(1);
    const style = (wrappers[0] as SVGGElement).style;
    expect(style.opacity).toBe('');
    expect(style.transform).toBe('');
    expect(wrappers[0].getAttribute('transform')).toBeNull();
    expect(wrappers[0].getAttribute('opacity')).toBeNull();
  });
});
