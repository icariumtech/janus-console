import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EncounterMapDisplay } from '../EncounterMapDisplay';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import { GhostDeckLayer } from '../renderer/GhostDeckLayer';
import type { ViewOrientation } from '../geometry/viewOrientation';
import type { GhostDeck, GridEncounterMapData } from '../../../../types/encounterMap';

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
    // slot +1, step 3 x unit_size 30, higher level drawn higher (negative y)
    expect(ghost.getAttribute('transform')).toContain('-90');
    expect(ghost.getAttribute('opacity')).toBe('0.5');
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
