import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { StatusSection } from '../StatusSection';
import type { ShipDeckData } from '@/types/gmConsole';
import type { ShipStatusData } from '@/types/shipStatus';

// Phase 41 plan 06 (UI-SPEC gesture contract, T-41-20, T-41-21, T-41-22): the STATUS map is a backdrop with local
// gestures. A tap on it still dismisses an open detail panel through the layout click; a drag never does; the panels
// and the deck nav keep their pointer events; a wheel over the canvas never scrolls the page. The Ship3DView stub
// renders a canvas so the pointer and wheel targets exist.

vi.mock('@/components/domain/ship3d/Ship3DView', () => ({
  Ship3DView: () => (
    <div data-testid="ship3d">
      <canvas data-testid="ship3d-canvas" />
    </div>
  ),
}));

vi.mock('@/components/domain/encounter/EncounterMapDisplay', () => ({
  EncounterMapDisplay: () => <div data-testid="map-2d" />,
}));

vi.mock('@/services/gmConsoleApi', () => ({ gmConsoleApi: new Proxy({}, { get: () => vi.fn(async () => ({})) }) }));

function deck(id: string, name: string, level: number) {
  return {
    id,
    deck_id: id,
    name,
    unit_size: 1,
    level,
    rotation: 0,
    rooms: [{ id: `${id}-room`, name: name.toUpperCase(), rects: [{ x: 0, y: 0, w: 4, h: 4 }] }],
    doors: [],
  };
}

const DECK_DATA = {
  is_multi_deck: true,
  manifest: {
    name: 'Ship',
    facility_type: 'ship',
    total_decks: 2,
    decks: [
      { id: 'lower', name: 'Lower', file: '', level: 1 },
      { id: 'upper', name: 'Upper', file: '', level: 2 },
    ],
  },
  current_deck: deck('lower', 'Lower', 1),
  current_deck_id: 'lower',
  slug: 'deckplan',
  model_settings: { grid_center: [2, 2], accents: {} },
} as unknown as ShipDeckData;

const SHIP = {
  name: 'Morrigan',
  class: 'Freighter',
  crew_count: 3,
  crew_capacity: 6,
  location_slug: 'sol',
  systems: { reactor: { status: 'ONLINE', condition: 10, power_capacity: 10 } },
  resources: { fuel: { current: 50, max: 100, display_name: 'FUEL' } },
} as unknown as ShipStatusData;

let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(async () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<StatusSection shipData={SHIP} shipDeckData={DECK_DATA} shipDeckTotalDecks={2} dev3d />);
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await act(async () => root.unmount());
  container.remove();
});

function pointer(type: string, target: EventTarget, init: { id?: number; x?: number; y?: number } = {}) {
  const { id = 1, x = 100, y = 100 } = init;
  const Ctor = ((window as unknown as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? MouseEvent) as typeof MouseEvent;
  const event = new Ctor(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(event, 'pointerId', { value: id }); // jsdom's PointerEvent may not carry pointerId
  target.dispatchEvent(event);
}

const canvas = () => container.querySelector('canvas') as HTMLCanvasElement;
const fill = () => container.querySelector('.status-map-fill') as HTMLElement;
const layout = () => container.querySelector('.status-map-layout') as HTMLElement;
const detail = () => container.querySelector('.status-detail-panel');

async function openDetail() {
  const row = container.querySelector('.res-row') as HTMLElement;
  await act(async () => {
    row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(detail()).not.toBeNull();
  expect(detail()!.classList.contains('exiting')).toBe(false);
}

async function clickMap() {
  await act(async () => {
    fill().dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

async function tap(x = 100, y = 100) {
  await act(async () => {
    pointer('pointerdown', canvas(), { x, y });
    pointer('pointerup', document, { x, y });
  });
}

async function drag(dx: number, dy = 0) {
  await act(async () => {
    pointer('pointerdown', canvas(), { x: 100, y: 100 });
    pointer('pointermove', document, { x: 100 + dx, y: 100 + dy });
    pointer('pointerup', document, { x: 100 + dx, y: 100 + dy });
  });
}

describe('tap versus gesture on the STATUS map (T-41-21)', () => {
  it('a tap on the map followed by the layout click starts the dismiss', async () => {
    await openDetail();
    await tap();
    await clickMap();
    expect(detail()!.classList.contains('exiting')).toBe(true);
  });

  it('a drag of 20 px followed by the layout click does not dismiss', async () => {
    await openDetail();
    await drag(20);
    await clickMap();
    expect(detail()!.classList.contains('exiting')).toBe(false);
  });

  it('a tap after a drag works again: the suppression was one-shot', async () => {
    await openDetail();
    await drag(20);
    await clickMap();
    expect(detail()!.classList.contains('exiting')).toBe(false);
    await tap();
    await clickMap();
    expect(detail()!.classList.contains('exiting')).toBe(true);
  });

  it('counts a drag that ends outside the canvas as a gesture (tracked on the document)', async () => {
    await openDetail();
    await drag(400, 300);
    await clickMap();
    expect(detail()!.classList.contains('exiting')).toBe(false);
  });

  it('counts a second simultaneous pointer as a gesture, never a tap', async () => {
    await openDetail();
    await act(async () => {
      pointer('pointerdown', canvas(), { id: 1, x: 100, y: 100 });
      pointer('pointerdown', canvas(), { id: 2, x: 140, y: 100 });
      pointer('pointerup', document, { id: 2, x: 140, y: 100 });
      pointer('pointerup', document, { id: 1, x: 100, y: 100 });
    });
    await clickMap();
    expect(detail()!.classList.contains('exiting')).toBe(false);
  });
});

describe('panels and deck nav keep their pointer events (T-41-20)', () => {
  it('a pointer down on a panel wrapper or the deck nav does not start the guard or change click handling', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    await openDetail();
    const nav = container.querySelector('.status-deck-nav') as HTMLElement;
    const left = container.querySelector('.status-panel-left-wrap') as HTMLElement;
    await act(async () => {
      pointer('pointerdown', nav, { x: 10, y: 10 });
      pointer('pointermove', document, { x: 300, y: 300 });
      pointer('pointerup', document, { x: 300, y: 300 });
      pointer('pointerdown', left, { x: 10, y: 10 });
      pointer('pointermove', document, { x: 300, y: 300 });
      pointer('pointerup', document, { x: 300, y: 300 });
    });
    const pointerAdds = add.mock.calls.filter(([type]) => String(type).startsWith('pointer'));
    expect(pointerAdds.length).toBe(0);
    await clickMap();
    expect(detail()!.classList.contains('exiting')).toBe(true);
  });

  it('the deck nav and the panel wrappers still stop click propagation', async () => {
    await openDetail();
    const nav = container.querySelector('.status-deck-nav') as HTMLElement;
    const left = container.querySelector('.status-panel-left-wrap') as HTMLElement;
    await act(async () => {
      nav.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      left.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(detail()!.classList.contains('exiting')).toBe(false);
  });
});

describe('wheel over the map (T-41-22)', () => {
  it('default-prevents a cancelable wheel whose target is the canvas', async () => {
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 });
    await act(async () => {
      canvas().dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not default-prevent a wheel on the deck nav or a panel', async () => {
    const nav = container.querySelector('.status-deck-nav') as HTMLElement;
    const panel = container.querySelector('.status-panel-left-wrap') as HTMLElement;
    for (const target of [nav, panel]) {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 });
      await act(async () => {
        target.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(false);
    }
  });
});

describe('document pointer listeners are cleaned up', () => {
  function tracked() {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const pairs = (spy: typeof add) =>
      spy.mock.calls.filter(([type]) => ['pointermove', 'pointerup', 'pointercancel'].includes(String(type)));
    const unremoved = () =>
      pairs(add).filter(([type, fn]) => !pairs(remove).some(([t, f]) => t === type && f === fn));
    return { pairs, add, unremoved };
  }

  it('adds move, up and cancel listeners on the document and removes them after the pointer up', async () => {
    const t = tracked();
    await tap();
    const types = t.pairs(t.add).map(([type]) => type);
    expect(types).toEqual(expect.arrayContaining(['pointermove', 'pointerup', 'pointercancel']));
    expect(t.unremoved()).toEqual([]);
  });

  it('removes them after a pointercancel', async () => {
    const t = tracked();
    await act(async () => {
      pointer('pointerdown', canvas());
      pointer('pointercancel', document);
    });
    expect(t.pairs(t.add).length).toBeGreaterThan(0);
    expect(t.unremoved()).toEqual([]);
  });

  it('removes them on unmount while a pointer is still down', async () => {
    const t = tracked();
    await act(async () => {
      pointer('pointerdown', canvas());
    });
    expect(t.unremoved().length).toBeGreaterThan(0);
    await act(async () => root.unmount());
    expect(t.unremoved()).toEqual([]);
    // afterEach unmounts again: re-create a root so that unmount is a no-op rather than a throw
    root = createRoot(container);
  });
});
