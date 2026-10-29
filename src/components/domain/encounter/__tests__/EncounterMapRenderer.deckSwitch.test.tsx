import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type { GridEncounterMapData } from '../../../../types/encounterMap';
import type { ViewOrientation } from '../geometry/viewOrientation';

// Phase 35 plan 07: the transition hook owns the displayed deck. A top-down deck
// switch fades the wrapper out, swaps the deck at opacity 0 and fades back in
// (D-12); an iso switch changes the displayed deck at once (D-09 plumbing); reduced
// motion cuts (D-13). The old deck's map stays on screen until the swap.

const MAP_A: GridEncounterMapData = {
  name: 'Deck A',
  deck_id: 'A',
  rooms: [{ id: 'a1', name: 'Room A', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
};
const MAP_B: GridEncounterMapData = {
  name: 'Deck B',
  deck_id: 'B',
  rooms: [{ id: 'b1', name: 'Room B', rects: [{ x: 0, y: 0, w: 6, h: 6 }] }],
};
const MAP_C: GridEncounterMapData = {
  name: 'Deck C',
  deck_id: 'C',
  rooms: [{ id: 'c1', name: 'Room C', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
};

const MAPS: Record<string, GridEncounterMapData> = { A: MAP_A, B: MAP_B, C: MAP_C };
const FLOOR_WIDTH: Record<string, string> = { A: '80', B: '240', C: '160' };
const LEVEL: Record<string, number> = { A: 1, B: 2, C: 3 };

const TOP_DOWN: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };
const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };

interface Props {
  deck: string;
  view?: ViewOrientation;
  locationKey?: string;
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
  // Take the clock away from the ticker: timelines only move when a test calls
  // progress(), so real time spent rendering can never run a fade to completion.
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

function element({ deck, view = TOP_DOWN, locationKey = 'ship' }: Props) {
  return (
    <EncounterMapRenderer
      mapData={MAPS[deck]}
      currentLevel={LEVEL[deck]}
      totalLevels={3}
      deckName={`Deck ${deck} name`}
      viewOrientation={view}
      locationKey={locationKey}
      deckStack={{ activeDeckId: deck, activeLevel: LEVEL[deck], decks: [] }}
    />
  );
}

async function mount(props: Props) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(element(props));
  });
  return {
    container,
    async render(next: Props) {
      await act(async () => {
        root.render(element(next));
      });
    },
  };
}

const fade = (c: HTMLElement) => c.querySelector('.encounter-map-renderer__fade') as HTMLDivElement;
const displayedDeck = (c: HTMLElement) => fade(c).getAttribute('data-displayed-deck');
const displayedOffset = (c: HTMLElement) => fade(c).getAttribute('data-displayed-offset');
const floorWidth = (c: HTMLElement) =>
  c.querySelector('.encounter-map__floor')?.getAttribute('width') ?? null;
const timeline = () => gsap.getById('view-transition') as gsap.core.Timeline | undefined;

/** Live view-transition timelines (a killed or finished one is no longer a child). */
const timelineCount = () =>
  gsap.globalTimeline.getChildren(false, false, true).filter((t) => t.vars?.id === 'view-transition')
    .length;

const ROTATED: ViewOrientation = { projection: 'top-down', rotationOffset: 90 };
const ISO_ROTATED: ViewOrientation = { projection: 'iso', rotationOffset: 90 };

async function finish() {
  await act(async () => {
    timeline()?.progress(1, false);
  });
}

describe('deck switch through the transition owner', () => {
  it('top-down: fades out, keeps the old deck on screen, swaps at opacity 0, fades in (D-12)', async () => {
    const m = await mount({ deck: 'A' });
    expect(displayedDeck(m.container)).toBe('A');
    expect(floorWidth(m.container)).toBe(FLOOR_WIDTH.A);

    await m.render({ deck: 'B' });

    // Old deck's map is still shown; the indicator already reads the new deck.
    expect(displayedDeck(m.container)).toBe('A');
    expect(floorWidth(m.container)).toBe(FLOOR_WIDTH.A);
    expect(m.container.querySelector('.level-indicator__name')?.textContent).toBe('DECK B NAME');
    expect(timeline()).toBeDefined();
    expect(timeline()?.duration()).toBeCloseTo(0.4, 5);

    await finish();

    expect(displayedDeck(m.container)).toBe('B');
    expect(floorWidth(m.container)).toBe(FLOOR_WIDTH.B);
    expect(fade(m.container).style.opacity).toBe('');
  });

  it('iso: the displayed deck changes in the same commit with no wrapper fade (D-09 plumbing)', async () => {
    const m = await mount({ deck: 'A', view: ISO });
    await m.render({ deck: 'B', view: ISO });

    expect(displayedDeck(m.container)).toBe('B');
    expect(timeline()).toBeUndefined();
  });

  it('reduced motion: a top-down deck switch is a cut with no timeline (D-13)', async () => {
    reduceMotion();
    const m = await mount({ deck: 'A' });
    await m.render({ deck: 'B' });

    expect(displayedDeck(m.container)).toBe('B');
    expect(floorWidth(m.container)).toBe(FLOOR_WIDTH.B);
    expect(timeline()).toBeUndefined();
    expect(fade(m.container).style.opacity).toBe('');
  });

  it('reduced motion: an iso deck switch is also an immediate cut with no timeline (D-13)', async () => {
    reduceMotion();
    const m = await mount({ deck: 'A', view: ISO });
    await m.render({ deck: 'B', view: ISO });

    expect(displayedDeck(m.container)).toBe('B');
    expect(timelineCount()).toBe(0);
    expect(fade(m.container).style.opacity).toBe('');
  });

  it('rapid switching A to B to C settles on C with one timeline and no stuck opacity (T-35-11)', async () => {
    const m = await mount({ deck: 'A' });
    await m.render({ deck: 'B' });
    expect(timelineCount()).toBe(1);
    await m.render({ deck: 'C' });
    expect(timelineCount()).toBe(1);
    expect(displayedDeck(m.container)).toBe('A');

    await finish();

    expect(displayedDeck(m.container)).toBe('C');
    expect(floorWidth(m.container)).toBe(FLOOR_WIDTH.C);
    expect(fade(m.container).style.opacity).toBe('');
    expect(timelineCount()).toBe(0);
  });

  it('restore: A to B and back to A before the swap only fades back in (T-35-11)', async () => {
    const m = await mount({ deck: 'A' });
    await m.render({ deck: 'B' });
    await m.render({ deck: 'A' });

    expect(displayedDeck(m.container)).toBe('A');
    expect(timelineCount()).toBe(1);
    expect(timeline()?.duration()).toBeCloseTo(0.2, 5);

    await finish();

    expect(displayedDeck(m.container)).toBe('A');
    expect(floorWidth(m.container)).toBe(FLOOR_WIDTH.A);
    expect(fade(m.container).style.opacity).toBe('');
  });

  it('a location change with the deck cuts immediately (D-13)', async () => {
    const m = await mount({ deck: 'A', locationKey: 'ship' });
    await m.render({ deck: 'B', locationKey: 'station' });

    expect(displayedDeck(m.container)).toBe('B');
    expect(floorWidth(m.container)).toBe(FLOOR_WIDTH.B);
    expect(timelineCount()).toBe(0);
  });

  it('a deck switch keeps pan/zoom (RESET VIEW stays after the swap, Phase 34 D-10)', async () => {
    const m = await mount({ deck: 'A' });
    const renderer = m.container.querySelector('.encounter-map-renderer') as HTMLElement;
    await act(async () => {
      renderer.dispatchEvent(
        new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }),
      );
    });
    expect(m.container.querySelector('.encounter-map__reset-btn')).not.toBeNull();

    await m.render({ deck: 'B' });
    await finish();

    expect(displayedDeck(m.container)).toBe('B');
    expect(m.container.querySelector('.encounter-map__reset-btn')).not.toBeNull();
  });

  it('top-down: a deck switch during a rotation fade joins the same timeline and applies both', async () => {
    const m = await mount({ deck: 'A' });
    await m.render({ deck: 'A', view: ROTATED });
    expect(timelineCount()).toBe(1);

    await m.render({ deck: 'B', view: ROTATED });
    expect(timelineCount()).toBe(1);

    await finish();

    expect(displayedOffset(m.container)).toBe('90');
    expect(displayedDeck(m.container)).toBe('B');
    expect(fade(m.container).style.opacity).toBe('');
  });

  it('iso: a deck switch during a rotation fade shows the new deck at once and leaves the fade running', async () => {
    const m = await mount({ deck: 'A', view: ISO });
    await m.render({ deck: 'A', view: ISO_ROTATED });
    expect(timelineCount()).toBe(1);
    expect(displayedOffset(m.container)).toBe('0');

    await m.render({ deck: 'B', view: ISO_ROTATED });

    expect(displayedDeck(m.container)).toBe('B');
    expect(displayedOffset(m.container)).toBe('0');
    expect(timelineCount()).toBe(1);

    await finish();

    expect(displayedOffset(m.container)).toBe('90');
    expect(displayedDeck(m.container)).toBe('B');
  });
});
