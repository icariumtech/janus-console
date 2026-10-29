import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EncounterMapDisplay } from '../EncounterMapDisplay';
import type { ViewOrientation } from '../geometry/viewOrientation';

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
