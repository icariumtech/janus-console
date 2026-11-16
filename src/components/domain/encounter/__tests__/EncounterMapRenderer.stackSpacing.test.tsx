import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapDisplay } from '../EncounterMapDisplay';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type {
  DeckHullEntry,
  DeckStackInput,
  GhostDeck,
  GhostRoom,
  GridEncounterMapData,
  HullDef,
} from '../../../../types/encounterMap';
import type { ViewOrientation } from '../geometry/viewOrientation';
import { FADE_OUT_SECONDS } from '../viewTransition';
import { buildGmDeckStack } from '../../../gm/views/gmDeckStack';
import type { DeckWithRooms } from '../../../../services/encounterApi';

// G-35-1: the stack step is the tallest vertical slice of the union of every deck's projected
// hull plus one grid cell, identical whichever deck is active, on the GM and the player path.
// Oracles are closed forms (n cells at unit 30 in iso, offset 0: n * 30 * SQRT1_2), never the
// code's own output. Every fixture sets unit_size 30 explicitly: a missing unit_size silently
// reads as 40 and would break each closed form without an error.

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const UNIT = 30;
const cells = (n: number) => n * UNIT * Math.SQRT1_2;
const EXPECTED10 = cells(10) + UNIT; // manifest square 10 only
const EXPECTED14 = cells(14) + UNIT;
const EXPECTED16 = cells(16) + UNIT;

const sq = (n: number): [number, number][] => [
  [0, 0],
  [n, 0],
  [n, n],
  [0, n],
];
const MANIFEST: HullDef = { polygon: sq(10) };
const OWN: Record<string, HullDef> = {
  b: { polygon: sq(14) },
  d6: { polygon: sq(16) },
};

const LEVEL: Record<string, number> = { a: 1, b: 2, c: 3, d1: 1, d2: 2, d3: 3, d4: 4, d5: 5, d6: 6 };
const ALL3 = ['a', 'b', 'c'];
const ALL6 = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];

const roomsOf = (id: string): GhostRoom[] => [{ id: `${id}_r`, rects: [{ x: 0, y: 0, w: 2, h: 2 }] }];

const ghostDeck = (id: string, rooms?: GhostRoom[]): GhostDeck => ({
  id,
  level: LEVEL[id],
  rotation: 0,
  unit_size: UNIT,
  ...(OWN[id] ? { hull: OWN[id] } : {}),
  rooms: rooms ?? roomsOf(id),
});

const mapFor = (id: string, rooms?: GhostRoom[]): GridEncounterMapData => ({
  name: `Deck ${id}`,
  deck_id: id,
  unit_size: UNIT,
  rotation: 0,
  ...(OWN[id] ? { hull: OWN[id] } : {}),
  rooms: (rooms ?? roomsOf(id)).map((r) => ({ ...r, name: `Room ${r.id}` })),
});

const listing = (ids: string[]): DeckWithRooms[] =>
  ids.map((id) => ({
    id,
    name: `Deck ${id}`,
    level: LEVEL[id],
    rotation: 0,
    unit_size: UNIT,
    ...(OWN[id] ? { hull: OWN[id] } : {}),
    rooms: roomsOf(id) as unknown as DeckWithRooms['rooms'],
  }));

const deckHullEntry = (id: string): DeckHullEntry => ({
  id,
  level: LEVEL[id],
  unit_size: UNIT,
  rotation: 0,
  ...(OWN[id] ? { hull: OWN[id] } : {}),
});

/** The player's stack: the decks within two levels of the active deck, plus (optionally) the full hull list. */
function playerStack(
  active: string,
  ids: string[],
  withHulls = true,
  rooms?: Record<string, GhostRoom[]>,
): DeckStackInput {
  const stack: DeckStackInput = {
    activeDeckId: active,
    activeLevel: LEVEL[active],
    decks: ids
      .filter((id) => id !== active && Math.abs(LEVEL[id] - LEVEL[active]) <= 2)
      .map((id) => ghostDeck(id, rooms?.[id])),
  };
  if (withHulls) stack.deckHulls = ids.map(deckHullEntry);
  return stack;
}

interface Props {
  active: string;
  stack: DeckStackInput;
  view?: ViewOrientation;
  isGM?: boolean;
  /** The manifest hull: the default square, a custom hull, or null for none. */
  hull?: HullDef | null;
  /** Rooms of the ACTIVE deck's map data (default: one 2 by 2 room). */
  rooms?: GhostRoom[];
  roomVisibility?: Record<string, boolean>;
}

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
  gsap.ticker.remove(gsap.updateRoot);
});

afterAll(() => {
  gsap.ticker.add(gsap.updateRoot);
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  gsap.globalTimeline.clear();
});

function element(p: Props) {
  return (
    <EncounterMapRenderer
      mapData={mapFor(p.active, p.rooms)}
      hull={p.hull === null ? undefined : (p.hull ?? MANIFEST)}
      currentLevel={LEVEL[p.active]}
      totalLevels={6}
      viewOrientation={p.view ?? ISO}
      locationKey="ship"
      deckStack={p.stack}
      isGM={p.isGM ?? false}
      roomVisibility={p.roomVisibility}
    />
  );
}

async function mount(props: Props) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(element(props)));
  return {
    c: container,
    async render(next: Props) {
      await act(async () => root.render(element(next)));
    },
  };
}

const slide = () => gsap.getById('deck-stack-slide') as gsap.core.Timeline | undefined;
const finishSlide = () =>
  act(async () => {
    slide()?.progress(1, false);
  });

const viewTransition = () => gsap.getById('view-transition') as gsap.core.Timeline | undefined;
const fadeEl = (c: HTMLElement) => c.querySelector('.encounter-map-renderer__fade') as HTMLElement;
const advanceToSnap = () =>
  act(async () => {
    viewTransition()!.time(FADE_OUT_SECONDS, false);
  });
const finishView = () =>
  act(async () => {
    viewTransition()?.progress(1, false);
  });

const wrapper = (c: HTMLElement, id: string) => c.querySelector(`[data-stack-layer="${id}"]`)!;
const yOf = (c: HTMLElement, id: string) => Number(gsap.getProperty(wrapper(c, id), 'y'));
const opacityOf = (c: HTMLElement, id: string) => Number(gsap.getProperty(wrapper(c, id), 'opacity'));

describe('G-35-1 fixture sanity', () => {
  it('S0: every fixture carries unit_size 30 and rotation 0', () => {
    for (const id of [...ALL3, ...ALL6]) {
      expect(mapFor(id).unit_size).toBe(UNIT);
      expect(mapFor(id).rotation).toBe(0);
      expect(ghostDeck(id).unit_size).toBe(UNIT);
      expect(ghostDeck(id).rotation).toBe(0);
      expect(deckHullEntry(id).unit_size).toBe(UNIT);
      expect(deckHullEntry(id).rotation).toBe(0);
    }
    for (const d of [...listing(ALL3), ...listing(ALL6)]) {
      expect(d.unit_size).toBe(UNIT);
      expect(d.rotation).toBe(0);
    }
  });
});

describe('G-35-1 stack step on the GM path', () => {
  it('S1: the step is one slab height for every active deck, the active deck own hull included', async () => {
    for (const active of ALL3) {
      const m = await mount({ active, isGM: true, stack: buildGmDeckStack(listing(ALL3), active)! });
      const slot = (id: string) => LEVEL[id] - LEVEL[active];
      for (const id of ALL3) {
        expect(yOf(m.c, id), `${id} with ${active} active`).toBeCloseTo(-slot(id) * EXPECTED14, 3);
      }
      expect(opacityOf(m.c, active)).toBe(1);
      for (const id of ALL3.filter((i) => i !== active)) {
        expect(opacityOf(m.c, id)).toBe(Math.abs(slot(id)) === 1 ? 0.5 : 0.25);
      }
    }
  });

  it('S2: a deck switch keeps the step; the slide runs from the old rest values to the new', async () => {
    const m = await mount({ active: 'a', isGM: true, stack: buildGmDeckStack(listing(ALL3), 'a')! });
    await m.render({ active: 'b', isGM: true, stack: buildGmDeckStack(listing(ALL3), 'b')! });
    expect(slide()).toBeDefined();
    expect(yOf(m.c, 'a')).toBeCloseTo(0, 3);
    expect(yOf(m.c, 'b')).toBeCloseTo(-EXPECTED14, 3);
    expect(yOf(m.c, 'c')).toBeCloseTo(-2 * EXPECTED14, 3);
    await finishSlide();
    expect(yOf(m.c, 'a')).toBeCloseTo(EXPECTED14, 3);
    expect(yOf(m.c, 'b')).toBeCloseTo(0, 3);
    expect(yOf(m.c, 'c')).toBeCloseTo(-EXPECTED14, 3);
  });
});

describe('G-35-1 stack step on the player path', () => {
  it('S1b: three decks, the step comes from deckHulls', async () => {
    for (const active of ALL3) {
      const m = await mount({ active, stack: playerStack(active, ALL3) });
      for (const id of ALL3) {
        expect(yOf(m.c, id), `${id} with ${active} active`).toBeCloseTo(-(LEVEL[id] - LEVEL[active]) * EXPECTED14, 3);
      }
    }
  });

  it('S1c: six decks, the step is identical for every active deck although d6 is outside the window', async () => {
    for (const active of ALL6) {
      const m = await mount({ active, stack: playerStack(active, ALL6) });
      for (const id of ALL6.filter((i) => i !== active && Math.abs(LEVEL[i] - LEVEL[active]) <= 2)) {
        expect(yOf(m.c, id), `${id} with ${active} active`).toBeCloseTo(-(LEVEL[id] - LEVEL[active]) * EXPECTED16, 3);
      }
    }
  });

  it('S1c control: without deckHulls (an older payload) the step falls back to the decks held', async () => {
    const d3 = await mount({ active: 'd3', stack: playerStack('d3', ALL6, false) });
    expect(yOf(d3.c, 'd4')).toBeCloseTo(-EXPECTED10, 3);
    const d6 = await mount({ active: 'd6', stack: playerStack('d6', ALL6, false) });
    expect(yOf(d6.c, 'd5')).toBeCloseTo(EXPECTED16, 3);
  });
});

// ---------------------------------------------------------------------------
// The real player path: EncounterMapDisplay parses the payload's deck_hulls.
// ---------------------------------------------------------------------------

function payload(withDeckHulls: boolean) {
  const dict = (id: string, level: number, extra: Record<string, unknown> = {}) => ({
    id,
    name: `Deck ${id}`,
    level,
    rotation: 0,
    unit_size: UNIT,
    ...extra,
  });
  return {
    slug: 'ship',
    name: 'Ship',
    type: 'ship',
    map: {
      is_multi_deck: true,
      manifest: {
        name: 'Ship',
        total_decks: 4,
        decks: [
          { id: 'deck_b', name: 'Deck B', level: 1, file: '' },
          { id: 'deck_a', name: 'Deck A', level: 2, file: '' },
          { id: 'deck_c', name: 'Deck C', level: 3, file: '' },
          { id: 'deck_d', name: 'Deck D', level: 4, file: '' },
        ],
        hull: MANIFEST,
      },
      current_deck: {
        ...dict('deck_b', 1),
        rooms: [{ id: 'b1', name: 'Room B', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
        doors: [],
      },
      current_deck_id: 'deck_b',
      adjacent_decks: [
        { ...dict('deck_a', 2), rooms: [{ id: 'a1', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] },
        { ...dict('deck_c', 3), rooms: [{ id: 'c1', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] },
      ],
      ...(withDeckHulls
        ? {
            deck_hulls: [
              dict('deck_b', 1),
              dict('deck_a', 2),
              dict('deck_c', 3),
              dict('deck_d', 4, { hull: { polygon: sq(16) } }),
            ],
          }
        : {}),
    },
  };
}

async function mountPayload(withDeckHulls: boolean) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(
      <EncounterMapDisplay locationData={payload(withDeckHulls)} currentLevel={1} totalLevels={4} viewOrientation={ISO} />,
    );
  });
  return container;
}

describe('G-35-1 stack step from the payload', () => {
  it('S3: deck_hulls reaches the union: a deck outside the window sets the step', async () => {
    const c = await mountPayload(true);
    expect(yOf(c, 'deck_a')).toBeCloseTo(-EXPECTED16, 3);
    expect(yOf(c, 'deck_c')).toBeCloseTo(-2 * EXPECTED16, 3);
  });

  it('S3b control: without deck_hulls the step is the manifest hull alone', async () => {
    const c = await mountPayload(false);
    expect(yOf(c, 'deck_a')).toBeCloseTo(-EXPECTED10, 3);
  });
});

// ---------------------------------------------------------------------------
// Task 2: room-outline fallback (D-06, D-08, D-22), view-dependence (D-13).
// Hull-less decks d1, d2, d3 (levels 1 to 3); no manifest hull unless stated.
// ---------------------------------------------------------------------------

const HULLLESS = ['d1', 'd2', 'd3'];
const ROOM4 = (id: string): GhostRoom[] => [{ id: `${id}_r`, rects: [{ x: 0, y: 0, w: 4, h: 4 }] }];
const ROOM4_STEP = 4 * UNIT * Math.SQRT1_2 + UNIT; // 114.853
const roomsFor = (rooms: (id: string) => GhostRoom[]) =>
  Object.fromEntries(HULLLESS.map((id) => [id, rooms(id)])) as Record<string, GhostRoom[]>;

describe('G-35-1 room-outline fallback', () => {
  it('R1: with no hull anywhere the step is the tallest room slice plus a cell, for every active deck', async () => {
    for (const withList of [false, true]) {
      for (const active of HULLLESS) {
        const rooms = roomsFor(ROOM4);
        const m = await mount({
          active,
          hull: null,
          rooms: rooms[active],
          stack: playerStack(active, HULLLESS, withList, rooms),
        });
        for (const id of HULLLESS) {
          expect(yOf(m.c, id), `${id}, ${active} active, list ${withList}`).toBeCloseTo(
            -(LEVEL[id] - LEVEL[active]) * ROOM4_STEP,
            3,
          );
        }
      }
    }
  });

  const BIG: GhostRoom = { id: 'big', rects: [{ x: 0, y: 0, w: 20, h: 20 }] };
  const SMALL: GhostRoom = { id: 'small', rects: [{ x: 0, y: 0, w: 2, h: 2 }] };
  const FOG_ROOMS = { d1: [BIG, SMALL], d2: [BIG, SMALL], d3: [BIG, SMALL] };

  it('R2 fog: a hidden room never moves the player step but counts for the GM', async () => {
    const props = {
      active: 'd1',
      hull: null,
      rooms: FOG_ROOMS.d1,
      roomVisibility: { big: false },
      stack: playerStack('d1', HULLLESS, false, FOG_ROOMS),
    };
    const player = await mount({ ...props, isGM: false });
    expect(yOf(player.c, 'd2')).toBeCloseTo(-(2 * UNIT * Math.SQRT1_2 + UNIT), 3);
    const gm = await mount({ ...props, isGM: true });
    expect(yOf(gm.c, 'd2')).toBeCloseTo(-(20 * UNIT * Math.SQRT1_2 + UNIT), 3);
  });

  it('R3 collision: a colliding id is dropped from every deck, the active one included', async () => {
    const shared: GhostRoom = { id: 'shared', rects: [{ x: 0, y: 0, w: 20, h: 20 }] };
    const rooms = { d1: [shared, SMALL], d2: [shared, SMALL], d3: [SMALL] };
    const stack = playerStack('d1', HULLLESS, false, rooms);
    const base3 = { active: 'd1', hull: null, rooms: rooms.d1 };
    const withSet = { ...stack, collidingRoomIds: new Set(['shared']) };
    for (const isGM of [true, false]) {
      const m = await mount({ ...base3, isGM, stack: withSet });
      expect(yOf(m.c, 'd2'), `isGM ${isGM}`).toBeCloseTo(-(2 * UNIT * Math.SQRT1_2 + UNIT), 3);
    }
    const without = await mount({ ...base3, isGM: true, stack });
    expect(yOf(without.c, 'd2')).toBeCloseTo(-(20 * UNIT * Math.SQRT1_2 + UNIT), 3);
  });

  it('R4: with no hull and no rooms the step is the old fixed three cells', async () => {
    const rooms = roomsFor(() => []);
    const m = await mount({ active: 'd1', hull: null, rooms: [], stack: playerStack('d1', HULLLESS, false, rooms) });
    expect(yOf(m.c, 'd2')).toBe(-90);
    expect(yOf(m.c, 'd3')).toBe(-180);
  });
});

describe('G-35-1 the step follows the displayed view (D-13)', () => {
  const L_HULL: HullDef = {
    polygon: [
      [0, 0],
      [20, 0],
      [20, 5],
      [5, 5],
      [5, 20],
      [0, 20],
    ],
  };
  const THIN = 5 * UNIT * Math.SQRT1_2 + UNIT; // 136.066 at offsets 0 and 180
  const LONG = 20 * UNIT * Math.SQRT1_2 + UNIT; // 454.264 at offsets 90 and 270
  const OFF_90: ViewOrientation = { projection: 'iso', rotationOffset: 90 };
  const lStack = (active: string) => playerStack(active, HULLLESS, true);
  const lProps = (active: string, view?: ViewOrientation): Props => ({ active, hull: L_HULL, stack: lStack(active), view });

  it('R5: a rotation request changes the step only when the fade snaps at opacity 0', async () => {
    const m = await mount(lProps('d1'));
    expect(yOf(m.c, 'd2')).toBeCloseTo(-THIN, 3);
    expect(yOf(m.c, 'd3')).toBeCloseTo(-2 * THIN, 3);

    await m.render(lProps('d1', OFF_90));
    expect(fadeEl(m.c).getAttribute('data-displayed-offset')).toBe('0');
    expect(yOf(m.c, 'd2')).toBeCloseTo(-THIN, 3);
    expect(yOf(m.c, 'd3')).toBeCloseTo(-2 * THIN, 3);

    await advanceToSnap();
    expect(fadeEl(m.c).getAttribute('data-displayed-offset')).toBe('90');
    expect(Number(gsap.getProperty(fadeEl(m.c), 'opacity'))).toBe(0);
    expect(yOf(m.c, 'd2')).toBeCloseTo(-LONG, 3);
    expect(yOf(m.c, 'd3')).toBeCloseTo(-2 * LONG, 3);

    await finishView();
    expect(fadeEl(m.c).style.opacity).toBe('');
    expect(yOf(m.c, 'd2')).toBeCloseTo(-LONG, 3);
    expect(yOf(m.c, 'd3')).toBeCloseTo(-2 * LONG, 3);
    expect(slide()).toBeUndefined();
  });

  it('R6: a slide running when the orientation snaps is finalized at the new step', async () => {
    const m = await mount(lProps('d1'));
    await m.render(lProps('d2'));
    expect(slide()).toBeDefined();
    await m.render(lProps('d2', OFF_90));
    await advanceToSnap();
    expect(slide()).toBeUndefined();
    expect(yOf(m.c, 'd2')).toBeCloseTo(0, 3);
    expect(yOf(m.c, 'd1')).toBeCloseTo(LONG, 3);
    expect(yOf(m.c, 'd3')).toBeCloseTo(-LONG, 3);
  });

  it('R7: a projection round trip restores the ghosts at rest at the iso step', async () => {
    const m = await mount(lProps('d1'));
    await m.render(lProps('d1', { projection: 'top-down', rotationOffset: 0 }));
    expect(m.c.querySelectorAll('[data-ghost-deck]')).toHaveLength(0);
    await m.render(lProps('d1'));
    expect(m.c.querySelectorAll('[data-ghost-deck]')).toHaveLength(2);
    expect(yOf(m.c, 'd2')).toBeCloseTo(-THIN, 3);
    expect(yOf(m.c, 'd3')).toBeCloseTo(-2 * THIN, 3);
    expect(slide()).toBeUndefined();
  });

  it('R8: all four offsets give the right step and keep the paint order', async () => {
    const expected: [0 | 90 | 180 | 270, number][] = [
      [0, THIN],
      [90, LONG],
      [180, THIN],
      [270, LONG],
    ];
    for (const [rotationOffset, step] of expected) {
      const m = await mount(lProps('d1', { projection: 'iso', rotationOffset }));
      expect(yOf(m.c, 'd2'), `offset ${rotationOffset}`).toBeCloseTo(-step, 3);
      expect(yOf(m.c, 'd3'), `offset ${rotationOffset}`).toBeCloseTo(-2 * step, 3);
      const slots = Array.from(m.c.querySelectorAll('[data-stack-layer]')).map((w) =>
        Math.abs(Number(w.getAttribute('data-stack-slot'))),
      );
      expect(slots).toEqual([2, 1, 0]);
      expect(m.c.querySelectorAll('[data-stack-layer]')[2].getAttribute('data-stack-layer')).toBe('d1');
    }
  });
});
