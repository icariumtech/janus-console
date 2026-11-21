import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type { DeckStackInput, GhostDeck, GhostRoom, GridEncounterMapData } from '../../../../types/encounterMap';
import type { ViewOrientation } from '../geometry/viewOrientation';
import { buildGmDeckStack } from '../../../gm/views/gmDeckStack';
import type { DeckWithRooms } from '../../../../services/encounterApi';

// Phase 35 plan 35-09: the deck-switch slide. An iso switch inside one location runs ONE
// GSAP timeline `deck-stack-slide` (0.7 s) that moves every layer wrapper from its live
// y / opacity to its new slot's rest values (D-09, D-10). Reduced motion cuts, top-down
// and location changes never slide, and every race ends in rest values (D-13).
// Timelines only move through progress(): the ticker is removed, as in the 35-07 tests.

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const ISO_90: ViewOrientation = { projection: 'iso', rotationOffset: 90 };
const TOP_DOWN: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };

const LEVEL: Record<string, number> = { a: 1, b: 2, c: 3, d1: 1, d2: 2, d3: 3, d4: 4, d5: 5, d6: 6, x: 1, y: 2 };
// G-35-1: the step is the tallest vertical slice of the union outline plus one cell. These
// fixtures have no hull, so it comes from the room outlines: every deck's rooms are 2 by 2
// cells at x 0 (a second 2 by 2 room at x 3 has the same tallest slice), unit size 30, iso:
// 2 * 30 * SQRT1_2 + 30.
const STEP = 2 * 30 * Math.SQRT1_2 + 30;
/**
 * Round to 1e-3 and add 0 (no negative zero): y comes from projected floating-point arithmetic
 * and gsap.getProperty reports it rounded to 4 decimals, so both sides are rounded coarser.
 */
const near = (n: number) => Math.round(n * 1e3) / 1e3 + 0;

const rect = (x = 0) => ({ x, y: 0, w: 2, h: 2 });
const roomsOf = (...ids: string[]): GhostRoom[] => ids.map((id, i) => ({ id, rects: [rect(i * 3)] }));

const ghostDeck = (id: string, rooms?: GhostRoom[]): GhostDeck => ({
  id,
  level: LEVEL[id],
  rotation: 0,
  unit_size: 30,
  rooms: rooms ?? roomsOf(`${id}_r`),
});

const mapFor = (id: string, rooms?: GhostRoom[]): GridEncounterMapData => ({
  name: `Deck ${id}`,
  deck_id: id,
  unit_size: 30,
  rooms: (rooms ?? roomsOf(`${id}_r`)).map((r) => ({ ...r, name: `Room ${r.id}` })),
});

interface Props {
  active: string;
  ghosts: string[];
  view?: ViewOrientation;
  locationKey?: string;
  isGM?: boolean;
  /** Rooms of decks by id (default: one room named `${id}_r`). */
  rooms?: Record<string, GhostRoom[]>;
  roomVisibility?: Record<string, boolean>;
  colliding?: string[];
  /** A prebuilt deck stack (e.g. from buildGmDeckStack); overrides the ghosts / rooms / colliding fields. */
  stack?: DeckStackInput;
}

let mounted: { root: Root; container: HTMLDivElement }[] = [];
const originalMatchMedia = window.matchMedia;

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
  window.matchMedia = originalMatchMedia;
});

function reduceMotion() {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function deckStackOf(p: Props): DeckStackInput {
  const stack: DeckStackInput = {
    activeDeckId: p.active,
    activeLevel: LEVEL[p.active],
    decks: p.ghosts.map((id) => ghostDeck(id, p.rooms?.[id])),
  };
  if (p.colliding) stack.collidingRoomIds = new Set(p.colliding);
  return stack;
}

function element(p: Props) {
  return (
    <EncounterMapRenderer
      mapData={mapFor(p.active, p.rooms?.[p.active])}
      currentLevel={LEVEL[p.active]}
      totalLevels={6}
      viewOrientation={p.view ?? ISO}
      locationKey={p.locationKey ?? 'ship'}
      deckStack={p.stack ?? deckStackOf(p)}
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
    root,
    async render(next: Props) {
      await act(async () => root.render(element(next)));
    },
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
      mounted = mounted.filter((m) => m.root !== root);
    },
  };
}

const slide = () => gsap.getById('deck-stack-slide') as gsap.core.Timeline | undefined;
const finishSlide = () =>
  act(async () => {
    slide()?.progress(1, false);
  });

const finishView = () =>
  act(async () => {
    (gsap.getById('view-transition') as gsap.core.Timeline | undefined)?.progress(1, false);
  });

const wrapper = (c: HTMLElement, id: string) => c.querySelector(`[data-stack-layer="${id}"]`);
const wrappers = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-stack-layer]'));
const yOf = (el: Element) => Number(gsap.getProperty(el, 'y'));
const opacityOf = (el: Element) => Number(gsap.getProperty(el, 'opacity'));
const valuesOf = (c: HTMLElement, id: string) => ({ y: near(yOf(wrapper(c, id)!)), opacity: opacityOf(wrapper(c, id)!) });

// Three decks: a (level 1), b (2), c (3).
const A: Props = { active: 'a', ghosts: ['b', 'c'] };
const B: Props = { active: 'b', ghosts: ['a', 'c'] };
const C: Props = { active: 'c', ghosts: ['a', 'b'] };

describe('deck-stack slide (D-09, D-10)', () => {
  it('Test 1: one 0.7 s timeline moves every layer from its rest value to its new slot', async () => {
    const m = await mount(A);
    expect(slide()).toBeUndefined();

    await m.render(B);
    const tl = slide();
    expect(tl).toBeDefined();
    expect(tl!.duration()).toBeCloseTo(0.7, 5);

    // Progress 0: the previous rest values.
    expect(valuesOf(m.c, 'a')).toEqual({ y: 0, opacity: 1 });
    expect(valuesOf(m.c, 'b')).toEqual({ y: near(-STEP), opacity: 0.5 });
    expect(valuesOf(m.c, 'c')).toEqual({ y: near(-2 * STEP), opacity: 0.25 });

    await finishSlide();
    expect(valuesOf(m.c, 'a')).toEqual({ y: near(STEP), opacity: 0.5 });
    expect(valuesOf(m.c, 'b')).toEqual({ y: 0, opacity: 1 });
    expect(valuesOf(m.c, 'c')).toEqual({ y: near(-STEP), opacity: 0.5 });
    expect(slide()).toBeUndefined();
  });

  it('Test 2: content follows the keys and the wrappers keep descending |slot| order, active last', async () => {
    const m = await mount(A);
    await m.render(B);

    const check = () => {
      expect(wrapper(m.c, 'b')!.querySelector('.encounter-map__rooms')).not.toBeNull();
      expect(wrapper(m.c, 'a')!.querySelector('[data-ghost-deck="a"]')).not.toBeNull();
      const order = wrappers(m.c).map((w) => w.getAttribute('data-stack-layer'));
      expect(order[order.length - 1]).toBe('b');
      const slots = wrappers(m.c).map((w) => Math.abs(Number(w.getAttribute('data-stack-slot'))));
      expect(slots).toEqual([...slots].sort((p, q) => q - p));
    };
    check();
    await finishSlide();
    check();
  });
});

describe('reduced motion and projection (D-13)', () => {
  it('Test 3: reduced motion cuts: no timeline, final rest values at once', async () => {
    reduceMotion();
    const m = await mount(A);
    await m.render(B);
    expect(slide()).toBeUndefined();
    expect(valuesOf(m.c, 'a')).toEqual({ y: near(STEP), opacity: 0.5 });
    expect(valuesOf(m.c, 'b')).toEqual({ y: 0, opacity: 1 });
    expect(valuesOf(m.c, 'c')).toEqual({ y: near(-STEP), opacity: 0.5 });
  });

  it('Test 6: a top-down deck switch creates no stack timeline', async () => {
    const m = await mount({ ...A, view: TOP_DOWN });
    await m.render({ ...B, view: TOP_DOWN });
    expect(slide()).toBeUndefined();
  });
});

describe('entering and leaving layers (D-09, D-22)', () => {
  // Six decks, levels 1..6. d1 has a visible and a hidden room.
  const rooms = { d1: roomsOf('d1_shown', 'd1_hidden') };
  const visibility = { d1_hidden: false };
  const from: Props = { active: 'd3', ghosts: ['d1', 'd2', 'd4', 'd5'], rooms, roomVisibility: visibility };
  const to: Props = { active: 'd4', ghosts: ['d2', 'd3', 'd5', 'd6'], rooms, roomVisibility: visibility };

  it('Test 4: a layer entering the window fades in; a leaving ghost stays until the end and hides hidden rooms', async () => {
    const m = await mount(from);
    expect(wrapper(m.c, 'd1')).not.toBeNull();
    expect(wrapper(m.c, 'd6')).toBeNull();

    await m.render(to);
    expect(slide()).toBeDefined();
    expect(wrapper(m.c, 'd1')).not.toBeNull();
    expect(wrapper(m.c, 'd6')).not.toBeNull();
    expect(opacityOf(wrapper(m.c, 'd6')!)).toBe(0);
    expect(wrapper(m.c, 'd1')!.querySelectorAll('.encounter-map__ghost-floor')).toHaveLength(1);

    await finishSlide();
    expect(wrapper(m.c, 'd1')).toBeNull();
    expect(valuesOf(m.c, 'd6')).toEqual({ y: near(-2 * STEP), opacity: 0.25 });
  });

  describe('Test 4b: the exiting previous-active ghost is collision-filtered (D-22)', () => {
    const shared = { d1: roomsOf('solo', 'shared') };
    const first = (colliding?: string[]): Props => ({ active: 'd1', ghosts: ['d2', 'd3'], rooms: shared, colliding });
    const second = (colliding?: string[]): Props => ({ active: 'd4', ghosts: ['d2', 'd3', 'd5', 'd6'], rooms: shared, colliding });

    for (const isGM of [false, true]) {
      it(`drops the shared room from the exiting d1 ghost (${isGM ? 'GM' : 'player'} mount)`, async () => {
        const m = await mount({ ...first(['shared']), isGM });
        await m.render({ ...second(['shared']), isGM });
        const exiting = wrapper(m.c, 'd1')!;
        expect(exiting).not.toBeNull();
        expect(exiting.querySelector('[data-ghost-deck="d1"]')).not.toBeNull();
        expect(exiting.querySelectorAll('.encounter-map__ghost-floor')).toHaveLength(1);
        await finishSlide();
        expect(wrapper(m.c, 'd1')).toBeNull();
      });
    }

    it('control: without a colliding set both rooms stay on the exiting ghost', async () => {
      const m = await mount(first());
      await m.render(second());
      expect(wrapper(m.c, 'd1')!.querySelectorAll('.encounter-map__ghost-floor')).toHaveLength(2);
      await finishSlide();
      expect(wrapper(m.c, 'd1')).toBeNull();
    });
  });
});

describe('Test 4c: an exiting ghost with non-array rooms is skipped, not fatal (UI error row, D-22)', () => {
  // Six GM decks. d1 has `rooms: null` (the server emits null for an authored empty `rooms:` key).
  // With `shared`, d2 and d3 both author a room with that id, so the stack carries a colliding set.
  const listing = (shared: boolean): DeckWithRooms[] => {
    const deck = (id: string, rooms: GhostRoom[] | null): DeckWithRooms =>
      ({
        id,
        name: `Deck ${id}`,
        level: LEVEL[id],
        rotation: 0,
        unit_size: 30,
        rooms: rooms as unknown as DeckWithRooms['rooms'],
      }) as DeckWithRooms;
    return [
      deck('d1', null),
      deck('d2', shared ? roomsOf('shared', 'd2_r') : roomsOf('d2_r')),
      deck('d3', shared ? roomsOf('shared', 'd3_r') : roomsOf('d3_r')),
      deck('d4', roomsOf('d4_r')),
      deck('d5', roomsOf('d5_r')),
      deck('d6', roomsOf('d6_r')),
    ];
  };
  const stackFor = (active: string, shared: boolean): DeckStackInput => {
    const stack = buildGmDeckStack(listing(shared), active);
    expect(stack).toBeDefined();
    return stack!;
  };

  async function switchAndExit(shared: boolean, isGM: boolean) {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const m = await mount({
        active: 'd3',
        ghosts: [],
        stack: stackFor('d3', shared),
        isGM,
        rooms: { d3: shared ? roomsOf('shared', 'd3_r') : roomsOf('d3_r') },
      });
      expect(wrapper(m.c, 'd1')).not.toBeNull();
      await m.render({ active: 'd4', ghosts: [], stack: stackFor('d4', shared), isGM });

      expect(slide()).toBeDefined();
      const exiting = wrapper(m.c, 'd1')!;
      expect(exiting).not.toBeNull();
      expect(exiting.querySelector('[data-ghost-deck="d1"]')).not.toBeNull();
      expect(exiting.querySelectorAll('.encounter-map__ghost-floor')).toHaveLength(0);
      for (const id of ['d2', 'd3', 'd5', 'd6']) {
        expect(wrapper(m.c, id)!.querySelector('[data-ghost-deck]')).not.toBeNull();
      }
      expect(wrapper(m.c, 'd4')!.querySelector('.encounter-map__rooms')).not.toBeNull();

      await finishSlide();
      expect(wrapper(m.c, 'd1')).toBeNull();
      expect(slide()).toBeUndefined();

      // Only GhostDeckLayer's own malformed-data report may reach console.error; a React
      // render error report starts differently.
      for (const call of errors.mock.calls) {
        expect(String(call[0])).toMatch(/^\[GhostDeckLayer\]/);
      }
    } finally {
      errors.mockRestore();
    }
  }

  for (const isGM of [true, false]) {
    it(`a null-rooms ghost leaves the window with a colliding set without throwing (${isGM ? 'GM' : 'player'} mount)`, async () => {
      expect(stackFor('d3', true).collidingRoomIds?.has('shared')).toBe(true);
      await switchAndExit(true, isGM);
    });
  }

  it('control: without a shared id the same switch also exits the null-rooms ghost', async () => {
    expect(stackFor('d3', false).collidingRoomIds).toBeUndefined();
    await switchAndExit(false, true);
  });
});

describe('pan/zoom is untouched (D-05, D-09)', () => {
  it('Test 5: a zoomed map keeps its reset button through the slide', async () => {
    const m = await mount(A);
    await act(async () => {
      m.c
        .querySelector('.encounter-map-renderer')!
        .dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    });
    expect(m.c.querySelector('.encounter-map__reset-btn')).not.toBeNull();
    await m.render(B);
    await finishSlide();
    expect(m.c.querySelector('.encounter-map__reset-btn')).not.toBeNull();
  });
});

describe('races end in a clean rest state (D-13)', () => {
  const rest = (c: HTMLElement, props: Props) => {
    const slots: Record<string, number> = {};
    const ordered = [{ id: props.active, level: LEVEL[props.active] }, ...props.ghosts.map((id) => ({ id, level: LEVEL[id] }))].sort(
      (p, q) => p.level - q.level,
    );
    const activeIndex = ordered.findIndex((d) => d.id === props.active);
    ordered.forEach((d, i) => (slots[d.id] = i - activeIndex));
    for (const [id, slot] of Object.entries(slots)) {
      const o = Math.abs(slot) === 0 ? 1 : Math.abs(slot) === 1 ? 0.5 : 0.25;
      expect(valuesOf(c, id)).toEqual({ y: near(slot === 0 ? 0 : -slot * STEP), opacity: o });
    }
  };

  it('Test 7: a new request replans from the live values (no jump) and settles', async () => {
    const m = await mount(A);
    await m.render(B);
    await act(async () => {
      slide()!.progress(0.5);
    });
    const live = { a: valuesOf(m.c, 'a'), b: valuesOf(m.c, 'b'), c: valuesOf(m.c, 'c') };
    // Mid-slide values are strictly between the endpoints.
    expect(live.a.y).toBeGreaterThan(0);
    expect(live.a.y).toBeLessThan(STEP);

    await m.render(C);
    const timelines = gsap.getById('deck-stack-slide');
    expect(timelines).toBeDefined();
    expect(valuesOf(m.c, 'a')).toEqual(live.a);
    expect(valuesOf(m.c, 'b')).toEqual(live.b);
    expect(valuesOf(m.c, 'c')).toEqual(live.c);

    await finishSlide();
    expect(slide()).toBeUndefined();
    rest(m.c, C);
    expect(wrappers(m.c)).toHaveLength(3);
  });

  it('Test 8: a rotation change mid-slide finalizes the stack when the orientation snaps', async () => {
    const m = await mount(A);
    await m.render(B);
    expect(slide()).toBeDefined();

    await m.render({ ...B, view: ISO_90 });
    expect(gsap.getById('view-transition')).toBeDefined();
    expect(slide()).toBeDefined();

    await finishView();
    expect(slide()).toBeUndefined();
    rest(m.c, B);
    expect(
      m.c.querySelector('.encounter-map-renderer__fade')!.getAttribute('data-displayed-offset'),
    ).toBe('90');
  });

  it('Test 9: switching to top-down mid-slide unmounts the ghosts and clears the wrapper', async () => {
    const m = await mount(A);
    await m.render(B);
    await m.render({ ...B, view: TOP_DOWN });
    expect(slide()).toBeUndefined();
    const w = wrappers(m.c);
    expect(w).toHaveLength(1);
    const style = (w[0] as HTMLElement).getAttribute('style') ?? '';
    expect(style).not.toMatch(/opacity|transform/);
    expect(w[0].getAttribute('transform')).toBeNull();
  });

  it('Test 10: a location change mid-slide kills the slide and shows the new set at rest', async () => {
    const m = await mount(A);
    await m.render(B);
    expect(slide()).toBeDefined();

    const other: Props = { active: 'y', ghosts: ['x'], locationKey: 'station' };
    await m.render(other);
    expect(slide()).toBeUndefined();
    expect(wrappers(m.c).map((w) => w.getAttribute('data-stack-layer')).sort()).toEqual(['x', 'y']);
    rest(m.c, other);
  });

  it('Test 11: unmounting mid-slide kills the timeline without throwing', async () => {
    const m = await mount(A);
    await m.render(B);
    expect(slide()).toBeDefined();
    await m.unmount();
    expect(slide()).toBeUndefined();
  });

  it('Test 12: three quick switches settle on the initial layout', async () => {
    const m = await mount(A);
    await m.render(B);
    await m.render(C);
    await m.render(A);
    await finishSlide();
    expect(slide()).toBeUndefined();
    rest(m.c, A);
    expect(wrappers(m.c)).toHaveLength(3);
  });
});
