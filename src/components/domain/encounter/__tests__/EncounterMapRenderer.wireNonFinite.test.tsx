import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import { wireNonFiniteLines } from '../wireNonFinite';
import type { DeckStackInput, GhostDeck, GridEncounterMapData } from '../../../../types/encounterMap';

// Quick 261204-cq4: a wire-spelled non-finite number ('NaN', 'Infinity', '-Infinity') in unit_size, level or
// room geometry of a deck the viewer holds refuses the deckplan on the live 2D map with the fault screen.
// It must never throw (an active unit_size of 'NaN' threw during render and blanked the display) and a room
// named 'Infinity' or 'NaN' must not refuse.

const ROOMS = [
  { id: 'bridge', name: 'Bridge', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'hall', name: 'Hall', polygon: [[10, 0], [14, 0], [14, 4]], holes: [[[11, 1], [12, 1], [12, 2]]] },
  { id: 'dome', name: 'Dome', circle: { cx: 20, cy: 2, r: 3 } },
];

type Loose = Record<string, unknown>;

function mapOf(extra: Loose = {}): GridEncounterMapData {
  return { name: 'Test Deck', deck_id: 'low', unit_size: 40, level: 1, rooms: structuredClone(ROOMS), doors: [], ...extra } as unknown as GridEncounterMapData;
}

function ghost(extra: Loose = {}): GhostDeck {
  return { id: 'high', level: 2, rooms: [], ...extra } as unknown as GhostDeck;
}

function stack(decks: GhostDeck[]): DeckStackInput {
  return { activeDeckId: 'low', activeLevel: 1, decks };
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
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

type Props = Partial<React.ComponentProps<typeof EncounterMapRenderer>>;

async function mount(mapData: GridEncounterMapData, props: Props = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(<EncounterMapRenderer mapData={mapData} {...props} />);
  });
  return container;
}

const fault = (c: HTMLElement) => c.querySelector('[data-testid="deckplan-fault"]');
const lineTexts = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('[data-testid="deckplan-fault"] li')).map((li) => li.textContent);

const CASES: { name: string; map?: () => GridEncounterMapData; stack?: () => DeckStackInput }[] = [
  { name: 'active unit_size NaN (threw before)', map: () => mapOf({ unit_size: 'NaN' }) },
  { name: 'active level Infinity', map: () => mapOf({ level: 'Infinity' }) },
  {
    name: 'a rect x -Infinity',
    map: () => mapOf({ rooms: [{ id: 'bridge', name: 'Bridge', rects: [{ x: '-Infinity', y: 0, w: 4, h: 4 }] }] }),
  },
  {
    name: 'a polygon point NaN',
    map: () => mapOf({ rooms: [{ id: 'hall', name: 'Hall', polygon: [['NaN', 0], [14, 0], [14, 4]] }] }),
  },
  {
    name: 'a circle r Infinity',
    map: () => mapOf({ rooms: [{ id: 'dome', name: 'Dome', circle: { cx: 20, cy: 2, r: 'Infinity' } }] }),
  },
  {
    name: 'a hole point NaN',
    map: () => mapOf({ rooms: [{ id: 'hall', name: 'Hall', polygon: [[10, 0], [14, 0], [14, 4]], holes: [[[11, 1], ['NaN', 1], [12, 2]]] }] }),
  },
  { name: 'a ghost deck unit_size NaN', stack: () => stack([ghost({ unit_size: 'NaN' })]) },
];

describe('EncounterMapRenderer refuses a wire-spelled non-finite number', () => {
  for (const c of CASES) {
    it(`refuses and does not throw: ${c.name}`, async () => {
      const el = await mount(c.map ? c.map() : mapOf(), { isGM: false, deckStack: c.stack ? c.stack() : stack([]) });
      expect(fault(el)).not.toBeNull();
      expect(el.querySelector('.encounter-map-renderer')).toBeNull();
    });
  }

  it('shows a player the fixed text only: no deck id, no spelling', async () => {
    const el = await mount(mapOf({ unit_size: 'NaN' }), { isGM: false, deckStack: stack([]) });
    const text = el.textContent ?? '';
    expect(text).toContain('DECKPLAN DATA CORRUPT');
    for (const word of ['low', 'NaN', 'unit_size', 'deckplan.yaml']) expect(text).not.toContain(word);
    expect(el.querySelector('ul')).toBeNull();
  });

  it('shows the GM the exact lines', async () => {
    const map = mapOf({ unit_size: 'NaN' });
    const el = await mount(map, { isGM: true, deckStack: stack([ghost({ unit_size: 'Infinity' })]) });
    const lines = wireNonFiniteLines([
      { id: 'low', unit_size: 'NaN', level: 1, rooms: ROOMS },
      { id: 'high', unit_size: 'Infinity', level: 2, rooms: [] },
    ]);
    expect(lines.length).toBe(4);
    expect(lineTexts(el)).toEqual(lines);
  });

  it('renders the map for a finite map with a room named Infinity and an id NaN', async () => {
    const map = mapOf({ rooms: [{ id: 'NaN', name: 'Infinity', rects: [{ x: 0, y: 0, w: 4, h: 4 }] }] });
    const el = await mount(map, { isGM: true, deckStack: stack([ghost()]) });
    expect(fault(el)).toBeNull();
    expect(el.querySelector('.encounter-map-renderer')).not.toBeNull();
  });

  it('shows both line groups for the GM, rotation lines before the non-finite lines', async () => {
    const map = mapOf({ unit_size: 'NaN', rotation: 0 });
    const el = await mount(map, { isGM: true, deckStack: stack([ghost({ rotation: 90 })]) });
    const lines = lineTexts(el);
    const rotationAt = lines.findIndex((l) => (l ?? '').toLowerCase().includes('rotation'));
    const nonFiniteAt = lines.findIndex((l) => (l ?? '').includes('Non-finite number'));
    expect(rotationAt).toBeGreaterThanOrEqual(0);
    expect(nonFiniteAt).toBeGreaterThan(rotationAt);
  });
});
