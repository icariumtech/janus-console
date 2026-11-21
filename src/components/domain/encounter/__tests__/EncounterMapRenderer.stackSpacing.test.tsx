import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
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
import { toDeckHullEntry, verticalClearance } from '../geometry/deckStack';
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
  /** Undefined renders the same deck with no stack (the baseline of the svg box tests). */
  stack?: DeckStackInput;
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

// ---------------------------------------------------------------------------
// Plan 35-12: stackMarginMultiplier on the measured svg box (G-35-1, UAT test 4).
// The container is 800 by 600 through clientWidth and clientHeight stubs. Closed forms:
// U = 30 * 0.5 * SQRT1_2; the manifest square of 14 cells projects to y 0 to 28 * U; the
// active band with 2 cells of padding runs from -4 * U to 32 * U (height 36 * U).
// ---------------------------------------------------------------------------

const CW = 800;
const CH = 600;
const U = UNIT * 0.5 * Math.SQRT1_2;
const SQ14: HullDef = { polygon: sq(14) };
const STEP14 = 28 * U + UNIT;
const PAD = 2 * UNIT;
const BAND_CENTRE = 14 * U;

interface Geo {
  viewBox: string;
  vb: { x: number; y: number; w: number; h: number };
  box: { left: number; top: number; width: number; height: number };
  transform: string;
  pan: { x: number; y: number; zoom: number };
  fit: number;
  centreY: number;
}

function geometry(c: HTMLElement): Geo {
  const svg = c.querySelector('svg.encounter-map-renderer__svg') as SVGSVGElement;
  const viewBox = svg.getAttribute('viewBox')!;
  const [x, y, w, h] = viewBox.split(' ').map(Number);
  const px = (v: string) => parseFloat(v);
  const box = {
    left: px(svg.style.left),
    top: px(svg.style.top),
    width: px(svg.style.width),
    height: px(svg.style.height),
  };
  const transform = svg.style.transform;
  const m = /translate\((-?[\d.e+-]+)px, (-?[\d.e+-]+)px\) scale\(([\d.e+-]+)\)/.exec(transform);
  const pan = m ? { x: Number(m[1]), y: Number(m[2]), zoom: Number(m[3]) } : { x: NaN, y: NaN, zoom: NaN };
  return {
    viewBox,
    vb: { x, y, w, h },
    box,
    transform,
    pan,
    fit: Math.min(box.width / w, box.height / h),
    centreY: y + h / 2,
  };
}

const wheelAt = (c: HTMLElement, clientX: number, clientY: number, deltaY: number) =>
  act(async () => {
    const container = c.querySelector('.encounter-map-renderer')!;
    container.dispatchEvent(new WheelEvent('wheel', { deltaY, clientX, clientY, bubbles: true, cancelable: true }));
  });

const resetButton = (c: HTMLElement) => c.querySelector('.encounter-map__reset-btn') as HTMLElement | null;

describe('stackMarginMultiplier on the measured svg box (G-35-1)', () => {
  let savedW: PropertyDescriptor | undefined;
  let savedH: PropertyDescriptor | undefined;
  beforeAll(() => {
    savedW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
    savedH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => CW });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => CH });
  });
  afterAll(() => {
    // The inherited Element getters return once the own properties are gone.
    if (savedW) Object.defineProperty(HTMLElement.prototype, 'clientWidth', savedW);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
    if (savedH) Object.defineProperty(HTMLElement.prototype, 'clientHeight', savedH);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight;
  });

  const three = (active: string): Props => ({ active, hull: SQ14, stack: playerStack(active, ALL3) });
  const noStack = (active: string): Props => ({ active, hull: SQ14 });

  it('W1: the viewBox covers the whole plus or minus 2 stack, and the active deck stays framed', async () => {
    const stacked = geometry((await mount(three('b'))).c);
    const base = geometry((await mount(noStack('b'))).c);
    // The band centre and the baseline (4 times the band) are the closed forms of the fixture.
    expect(base.centreY).toBeCloseTo(BAND_CENTRE, 6);
    expect(base.vb.h).toBeCloseTo(4 * 36 * U, 6);

    const needTop = 0 - 2 * STEP14 - PAD;
    const needBottom = 28 * U + 2 * STEP14 + PAD;
    expect(stacked.vb.y).toBeLessThanOrEqual(needTop + 1e-6);
    expect(stacked.vb.y + stacked.vb.h).toBeGreaterThanOrEqual(needBottom - 1e-6);
    expect(stacked.vb.h).toBeGreaterThan(base.vb.h);
    // Both sides need the same reach here, so the box is exactly as tall as the stack needs (no slack).
    expect(stacked.vb.y).toBeCloseTo(needTop, 6);
    expect(stacked.vb.y + stacked.vb.h).toBeCloseTo(needBottom, 6);

    // D-05: framing is the active deck's.
    expect(stacked.centreY).toBeCloseTo(BAND_CENTRE, 6);
    expect(stacked.vb.x).toBeCloseTo(base.vb.x, 6);
    expect(stacked.vb.w).toBeCloseTo(base.vb.w, 6);
    expect(stacked.fit).toBeCloseTo(base.fit, 6);
    expect(stacked.box.left).toBe(base.box.left);
    expect(stacked.box.width).toBe(base.box.width);
    expect(stacked.box.left + stacked.box.width / 2).toBeCloseTo(CW / 2, 6);
    expect(stacked.box.top + stacked.box.height / 2).toBeCloseTo(CH / 2, 6);
    expect(stacked.box.height).toBeGreaterThan(base.box.height);
  });

  it('W2: a stack that needs no more than 4 times the band leaves the viewBox and the box untouched', async () => {
    const two = await mount({ active: 'b', hull: SQ14, stack: playerStack('b', ['a', 'b']) });
    expect(two.c.querySelectorAll('[data-ghost-deck]')).toHaveLength(1);
    const stacked = geometry(two.c);
    const base = geometry((await mount(noStack('b'))).c);
    expect(stacked.viewBox).toBe(base.viewBox);
    expect(stacked.box).toEqual(base.box);
  });

  it('W3: a ghost with a 100-cell hull 900 cells away widens the viewBox to the cap and no further', async () => {
    const farHull: HullDef = { polygon: [[900, 900], [1000, 900], [1000, 1000], [900, 1000]] };
    const far: GhostDeck = {
      id: 'far',
      level: 2,
      rotation: 0,
      unit_size: UNIT,
      hull: farHull,
      rooms: [{ id: 'far_r', rects: [{ x: 900, y: 900, w: 2, h: 2 }] }],
    };
    const stack: DeckStackInput = {
      activeDeckId: 'a',
      activeLevel: 1,
      decks: [far],
      deckHulls: [deckHullEntry('a'), { id: 'far', level: 2, unit_size: UNIT, rotation: 0, hull: farHull }],
    };
    const stacked = geometry((await mount({ active: 'a', hull: SQ14, stack })).c);
    const base = geometry((await mount(noStack('a'))).c);
    // The baseline height is 4 times the band, the cap 12 times the band.
    expect(stacked.vb.h).toBeCloseTo(3 * base.vb.h, 6);
    expect(stacked.box.height).toBeCloseTo(3 * base.box.height, 6);
    expect(stacked.centreY).toBeCloseTo(base.centreY, 6);
    expect(stacked.vb.x).toBeCloseTo(base.vb.x, 6);
    expect(stacked.vb.w).toBeCloseTo(base.vb.w, 6);
    expect(stacked.fit).toBeCloseTo(base.fit, 6);
  });

  it('W4: a wheel zoom at the container centre keeps the point under the cursor fixed, with and without the stack', async () => {
    for (const props of [three('b'), noStack('b')]) {
      const m = await mount(props);
      const before = geometry(m.c);
      expect(before.pan).toEqual({ x: 0, y: 0, zoom: 1 });
      await wheelAt(m.c, CW / 2, CH / 2, -100);
      const after = geometry(m.c);
      expect(after.pan.zoom).toBeCloseTo(1.1, 6);
      // Read from the svg's own box, so the expectation does not use the code's margin.
      expect(after.pan.x).toBeCloseTo(-0.1 * (before.box.width / 2), 2);
      expect(after.pan.y).toBeCloseTo(-0.1 * (before.box.height / 2), 2);
    }
  });

  it('W5: RESET VIEW returns to pan 0 and zoom 1 with the same box and viewBox', async () => {
    const m = await mount(three('b'));
    const before = geometry(m.c);
    await wheelAt(m.c, CW / 2, CH / 2, -100);
    const button = resetButton(m.c);
    expect(button).not.toBeNull();
    await act(async () => {
      button!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    const after = geometry(m.c);
    expect(after.transform).toBe('translate(0px, 0px) scale(1)');
    expect(after.viewBox).toBe(before.viewBox);
    expect(after.box).toEqual(before.box);
  });

  it('W6: a deck switch keeps the viewBox and the box (the camera does not pan)', async () => {
    const m = await mount(three('a'));
    const first = geometry(m.c);
    expect(first.vb.h).toBeGreaterThan(0);
    for (const active of ['b', 'c', 'a']) {
      await m.render(three(active));
      const g = geometry(m.c);
      expect(g.viewBox, `active ${active}`).toBe(first.viewBox);
      expect(g.box, `active ${active}`).toEqual(first.box);
      await finishSlide();
    }
  });

  it('W7: top-down ignores the stack entirely', async () => {
    const TOP: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };
    const stacked = geometry((await mount({ ...three('b'), view: TOP })).c);
    const base = geometry((await mount({ ...noStack('b'), view: TOP })).c);
    expect(stacked.viewBox).toBe(base.viewBox);
    expect(stacked.box).toEqual(base.box);
  });
});

// ---------------------------------------------------------------------------
// W8: the real ships. A two-deck stack on Demeter, the campaign ship and the patrol
// gunboat needs less than 4 times the band, so the box and viewBox must not change.
// ---------------------------------------------------------------------------

const REPO_ROOT = resolve(__dirname, '../../../../..');

interface RealDeck {
  id: string;
  name?: string;
  level: number;
  unit_size?: number;
  rotation?: number;
  hull?: HullDef;
  rooms?: unknown[];
  doors?: unknown[];
}
interface RealDoc {
  unit_size?: number;
  rotation?: number;
  hull?: HullDef;
  decks: RealDeck[];
}

function loadShip(rel: string) {
  const doc = parseYaml(readFileSync(resolve(REPO_ROOT, rel), 'utf-8')) as RealDoc;
  const decks = doc.decks.map((d) => ({
    ...d,
    level: Number(d.level),
    unit_size: d.unit_size ?? doc.unit_size ?? 40,
    rotation: d.rotation ?? doc.rotation ?? 0,
  }));
  return { manifestHull: doc.hull, decks };
}

/** Test-local copy of the iso projection's y: unit * sin(30 deg) * (sin r * gx + cos r * gy), r = 45 + offset + rotation. */
function isoY(unit: number, offset: number, rotation: number, gx: number, gy: number) {
  const r = ((45 + offset + rotation) * Math.PI) / 180;
  return unit * 0.5 * (Math.sin(r) * gx + Math.cos(r) * gy);
}

const polygonsOf = (hull: HullDef | undefined): [number, number][][] => {
  const h = hull as { polygon?: [number, number][]; polygons?: [number, number][][] } | undefined;
  if (!h) return [];
  return [...(h.polygon ? [h.polygon] : []), ...(h.polygons ?? [])];
};

const REAL_SHIPS = [
  'data/ships/demeter/deckplan.yaml',
  'data/campaign/ship/deckplan.yaml',
  'data/ships/patrol_gunboat/deckplan.yaml',
];

describe('stackMarginMultiplier on the real ships (G-35-1, UAT test 4)', () => {
  let savedW: PropertyDescriptor | undefined;
  let savedH: PropertyDescriptor | undefined;
  beforeAll(() => {
    savedW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
    savedH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => CW });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => CH });
  });
  afterAll(() => {
    if (savedW) Object.defineProperty(HTMLElement.prototype, 'clientWidth', savedW);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
    if (savedH) Object.defineProperty(HTMLElement.prototype, 'clientHeight', savedH);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight;
  });

  async function mountReal(
    ship: ReturnType<typeof loadShip>,
    activeIndex: number,
    offset: 0 | 90 | 180 | 270,
    withStack: boolean,
  ) {
    const active = ship.decks[activeIndex];
    const other = ship.decks[1 - activeIndex];
    const mapData = {
      name: active.name ?? active.id,
      deck_id: active.id,
      unit_size: active.unit_size,
      rotation: active.rotation,
      ...(active.hull ? { hull: active.hull } : {}),
      rooms: active.rooms ?? [],
      doors: active.doors ?? [],
    } as unknown as GridEncounterMapData;
    const stack: DeckStackInput = {
      activeDeckId: active.id,
      activeLevel: active.level,
      decks: [
        {
          id: other.id,
          name: other.name,
          level: other.level,
          rotation: other.rotation,
          unit_size: other.unit_size,
          ...(other.hull ? { hull: other.hull } : {}),
          rooms: other.rooms ?? [],
        } as unknown as GhostDeck,
      ],
      deckHulls: ship.decks.map((d) => toDeckHullEntry(d)),
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ root, container });
    await act(async () =>
      root.render(
        <EncounterMapRenderer
          mapData={mapData}
          hull={ship.manifestHull}
          currentLevel={active.level}
          totalLevels={ship.decks.length}
          viewOrientation={{ projection: 'iso', rotationOffset: offset }}
          locationKey="ship"
          deckStack={withStack ? stack : undefined}
        />,
      ),
    );
    return container;
  }

  for (const rel of REAL_SHIPS) {
    it(`W8: ${rel} keeps its viewBox and box at all four offsets, and the 4x viewBox covers the stack`, async () => {
      const ship = loadShip(rel);
      expect(ship.decks).toHaveLength(2);
      for (const activeIndex of [0, 1]) {
        for (const offset of [0, 90, 180, 270] as const) {
          const label = `${rel} active ${ship.decks[activeIndex].id} offset ${offset}`;
          const stackedC = await mountReal(ship, activeIndex, offset, true);
          expect(stackedC.querySelectorAll('[data-ghost-deck]'), label).toHaveLength(1);
          const stacked = geometry(stackedC);
          const base = geometry(await mountReal(ship, activeIndex, offset, false));
          expect(stacked.viewBox, label).toBe(base.viewBox);
          expect(stacked.box, label).toEqual(base.box);
          expect(stacked.fit, label).toBeCloseTo(base.fit, 9);
          expect(stacked.centreY, label).toBeCloseTo(base.centreY, 9);

          // The stack extent, computed here from the real hulls with a test-local projection.
          // x is needed too (verticalClearance slices by column): same local formula.
          const withX = ship.decks.flatMap((d) =>
            [...polygonsOf(ship.manifestHull), ...polygonsOf(d.hull)].map((poly) =>
              poly.map(([gx, gy]) => {
                const r = ((45 + offset + d.rotation) * Math.PI) / 180;
                return {
                  x: d.unit_size * Math.cos((30 * Math.PI) / 180) * (Math.cos(r) * gx - Math.sin(r) * gy),
                  y: isoY(d.unit_size, offset, d.rotation, gx, gy),
                };
              }),
            ),
          );
          const unit = Math.max(...ship.decks.map((d) => d.unit_size));
          const step = verticalClearance(withX) + unit;
          const ys = withX.flat().map((p) => p.y);
          const pad = 2 * ship.decks[activeIndex].unit_size;
          const top = Math.min(...ys) - step - pad;
          const bottom = Math.max(...ys) + step + pad;
          expect(top, label).toBeGreaterThanOrEqual(base.vb.y - 1e-6);
          expect(bottom, label).toBeLessThanOrEqual(base.vb.y + base.vb.h + 1e-6);
        }
      }
    }, 120_000);
  }
});
