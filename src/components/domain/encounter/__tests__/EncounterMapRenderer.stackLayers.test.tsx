import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type { DeckStackInput, GhostDeck, GridEncounterMapData } from '../../../../types/encounterMap';
import type { ViewOrientation } from '../geometry/viewOrientation';

// Phase 35 plan 35-08: every deck of the stack is a keyed wrapper that GSAP owns.
// These tests guard the properties the restructure must not break: the active deck
// stays the only interactive layer (D-15, T-35-12), it is not remounted by a
// projection toggle, a deck switch re-keys it, and a 5-deck stack mounts the right
// per-slot rest values in one descending-|slot| paint order (D-02, D-13).

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const TOP_DOWN: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };

const roomsMap = (deckId: string, roomId: string): GridEncounterMapData => ({
  name: `Deck ${deckId}`,
  deck_id: deckId,
  unit_size: 30,
  rooms: [{ id: roomId, name: `Room ${roomId}`, rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
});

const ghost = (n: number): GhostDeck => ({
  id: `deck_${n}`,
  level: n,
  rotation: 0,
  unit_size: 30,
  rooms: [{ id: `g${n}`, rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
});

interface Props {
  mapData?: GridEncounterMapData;
  deckStack?: DeckStackInput;
  view?: ViewOrientation;
  isGM?: boolean;
  onRoomClick?: (id: string) => void;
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
  // Timelines advance only through progress(), as in the deck switch tests (35-07).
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
      mapData={p.mapData ?? roomsMap('deck_b', 'b1')}
      currentLevel={1}
      totalLevels={5}
      viewOrientation={p.view ?? ISO}
      locationKey="ship"
      deckStack={p.deckStack}
      isGM={p.isGM ?? false}
      onRoomClick={p.onRoomClick}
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

const finishTransition = () =>
  act(async () => {
    (gsap.getById('view-transition') as gsap.core.Timeline | undefined)?.progress(1, false);
  });

const layers = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-stack-layer]'));
const bySlot = (c: HTMLElement, slot: number) => c.querySelector(`[data-stack-slot="${slot}"]`)!;

const twoDeck = (): Props => ({
  deckStack: { activeDeckId: 'deck_b', activeLevel: 1, decks: [ghost(2)] },
});

describe('only the active deck is interactive (D-15, T-35-12)', () => {
  it('a player tap on the active named room calls onRoomClick once; ghost events call nothing', async () => {
    const onRoomClick = vi.fn();
    const { c } = await mount({ ...twoDeck(), onRoomClick });

    const activeRoom = layers(c)[layers(c).length - 1].querySelector('.encounter-map__room')!;
    expect(activeRoom).not.toBeNull();
    const tap = async (el: Element) => {
      await act(async () => {
        for (const type of ['pointerdown', 'pointerup']) {
          el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
        }
      });
    };

    const ghostEls = [
      layers(c)[0].querySelector('.encounter-map__ghost-floor')!,
      layers(c)[0].querySelector('.encounter-map__ghost-wall')!,
    ];
    for (const el of ghostEls) await tap(el);
    expect(onRoomClick).not.toHaveBeenCalled();

    await tap(activeRoom);
    expect(onRoomClick).toHaveBeenCalledTimes(1);
    expect(onRoomClick).toHaveBeenCalledWith('b1');
  });
});

describe('active wrapper continuity (D-13)', () => {
  it('keeps the same .encounter-map__rooms node across iso, top-down, iso', async () => {
    const stack = twoDeck();
    const m = await mount({ ...stack, view: ISO });
    const rooms = m.c.querySelector('.encounter-map__rooms');
    expect(rooms).not.toBeNull();

    await m.render({ ...stack, view: TOP_DOWN });
    await finishTransition();
    expect(layers(m.c)).toHaveLength(1);
    expect(m.c.querySelector('.encounter-map__rooms')).toBe(rooms);

    await m.render({ ...stack, view: ISO });
    await finishTransition();
    expect(layers(m.c)).toHaveLength(2);
    expect(rooms!.isConnected).toBe(true);
    expect(m.c.querySelector('.encounter-map__rooms')).toBe(rooms);
  });

  it('re-keys the active wrapper to the new deck id after a top-down deck switch', async () => {
    const m = await mount({
      mapData: roomsMap('A', 'a1'),
      deckStack: { activeDeckId: 'A', activeLevel: 1, decks: [] },
      view: TOP_DOWN,
    });
    expect(layers(m.c).map((l) => l.getAttribute('data-stack-layer'))).toEqual(['A']);

    await m.render({
      mapData: roomsMap('B', 'b1'),
      deckStack: { activeDeckId: 'B', activeLevel: 2, decks: [] },
      view: TOP_DOWN,
    });
    await finishTransition();

    expect(layers(m.c).map((l) => l.getAttribute('data-stack-layer'))).toEqual(['B']);
  });
});

describe('5-deck stack (zero-one-many, populated)', () => {
  const fiveDecks = (): Props => ({
    mapData: roomsMap('deck_3', 'r3'),
    deckStack: { activeDeckId: 'deck_3', activeLevel: 3, decks: [ghost(1), ghost(2), ghost(4), ghost(5)] },
  });

  it('mounts four ghost wrappers with rest values looked up per slot (G-35-1 room-outline step)', async () => {
    const { c } = await mount(fiveDecks());
    expect(layers(c)).toHaveLength(5);
    // No hull: the step is the tallest slice of the room outlines (the active room is 4 by 4
    // cells, the ghost rooms 2 by 2, unit 30, iso) plus one cell.
    const S = 4 * 30 * Math.SQRT1_2 + 30;
    const expected: Record<number, [number, number]> = {
      '-2': [2 * S, 0.25],
      '-1': [S, 0.5],
      '1': [-S, 0.5],
      '2': [-2 * S, 0.25],
      '0': [0, 1],
    };
    for (const [slot, [y, opacity]] of Object.entries(expected)) {
      const el = bySlot(c, Number(slot));
      expect(Number(gsap.getProperty(el, 'y')), `slot ${slot} y`).toBeCloseTo(y, 3);
      expect(gsap.getProperty(el, 'opacity'), `slot ${slot} opacity`).toBe(opacity);
    }
  });

  it('paints slot -2, +2, -1, +1 then the active slot 0 last', async () => {
    const { c } = await mount(fiveDecks());
    expect(layers(c).map((l) => l.getAttribute('data-stack-slot'))).toEqual(['-2', '2', '-1', '1', '0']);
  });

  it('a 2-deck ship mounts one ghost wrapper', async () => {
    const { c } = await mount(twoDeck());
    expect(layers(c)).toHaveLength(2);
    expect(c.querySelectorAll('[data-ghost-deck]')).toHaveLength(1);
  });
});

describe('single deck (no stack)', () => {
  it('renders one layer with no inline opacity or transform', async () => {
    const { c } = await mount({ deckStack: { activeDeckId: 'deck_b', activeLevel: 1, decks: [] } });
    const all = layers(c);
    expect(all).toHaveLength(1);
    const el = all[0] as SVGGElement;
    expect(el.style.opacity).toBe('');
    expect(el.style.transform).toBe('');
    expect(el.getAttribute('transform')).toBeNull();
    expect(el.getAttribute('opacity')).toBeNull();
  });
});
