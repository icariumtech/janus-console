import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type {
  DeckStackInput,
  GhostDeck,
  GhostPoi,
  GridEncounterMapData,
  PoiData,
} from '../../../../types/encounterMap';
import { buildProjection, type ViewOrientation } from '../geometry/viewOrientation';
import { COLORS } from '../renderer/mapColors';

// Phase 36 plan 36-01 (tracer, client half): one ladder shaft authored on two decks draws one
// translucent column between them in the iso stack, a solid diamond cap at the neighbour's stop
// and an outline diamond cap at the active deck's stop, over the active deck and fully inert
// (D-06, D-08, D-09, D-10). Top-down draws no shaft layer (D-14).

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const TOP_DOWN: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };
const UNIT = 30;

// The ghost stop literal of the server payload (core/tests/test_payload_builder.py
// MAIN_LADDER_GHOST_STOP): both halves of the tracer share this one shape.
const MAIN_LADDER_GHOST_STOP: GhostPoi = { shaft: 'main_ladder', icon: 'ladder', position: { x: 2, y: 2 } };

const room = (id: string) => ({ id, rects: [{ x: 0, y: 0, w: 4, h: 4 }] });

const ACTIVE_STOP: PoiData = {
  id: 'a_r_poi_0',
  type: 'item',
  room: 'a_r',
  position: { x: 2, y: 2 },
  name: 'ladder',
  icon: 'ladder',
  shaft: 'main_ladder',
};

const mapA: GridEncounterMapData = {
  name: 'Deck a',
  deck_id: 'a',
  unit_size: UNIT,
  rooms: [{ ...room('a_r'), name: 'Room a_r' }],
  poi: [ACTIVE_STOP],
};

const ghostB: GhostDeck = {
  id: 'b',
  level: 2,
  rotation: 0,
  unit_size: UNIT,
  rooms: [room('b_r')],
  poi: [MAIN_LADDER_GHOST_STOP],
};

const stack: DeckStackInput = { activeDeckId: 'a', activeLevel: 1, decks: [ghostB] };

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

async function mount(view: ViewOrientation) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () =>
    root.render(
      <EncounterMapRenderer
        mapData={mapA}
        currentLevel={1}
        totalLevels={2}
        viewOrientation={view}
        locationKey="ship"
        deckStack={stack}
      />,
    ),
  );
  return container;
}

const num = (el: Element | null, attr: string) => Number(el?.getAttribute(attr));
const pointsOf = (el: Element | null) =>
  (el?.getAttribute('points') ?? '')
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [x, y] = pair.split(',').map(Number);
      return { x, y };
    });

describe('EncounterMapRenderer shafts (36-01 tracer, client half)', () => {
  it('Test C1: iso draws one amber column, a solid cap at the neighbour and an outline cap on the active deck', async () => {
    const c = await mount(ISO);
    const columns = c.querySelectorAll('[data-shaft-column]');
    expect(columns).toHaveLength(1);
    const column = columns[0];
    expect(column.getAttribute('data-shaft-id')).toBe('main_ladder');
    expect(column.getAttribute('data-shaft-kind')).toBe('ladder');
    expect(column.getAttribute('fill')).toBe(COLORS.amberBright);
    expect(column.getAttribute('fill')).toBe('#9a8065');
    expect(c.querySelectorAll('[data-shaft-cap-solid]')).toHaveLength(2);
    expect(c.querySelectorAll('[data-shaft-cap-outline]')).toHaveLength(2);

    // At rest: the column is at 0.30, the ghost stop is a solid cap, the active stop an outline.
    expect(num(column, 'fill-opacity')).toBeCloseTo(0.3, 6);
    const ghostSolid = c.querySelector('[data-shaft-cap-solid="main_ladder|b"]');
    const ghostOutline = c.querySelector('[data-shaft-cap-outline="main_ladder|b"]');
    const activeSolid = c.querySelector('[data-shaft-cap-solid="main_ladder|a"]');
    const activeOutline = c.querySelector('[data-shaft-cap-outline="main_ladder|a"]');
    expect(num(ghostSolid, 'fill-opacity')).toBe(1);
    expect(num(ghostOutline, 'stroke-opacity')).toBe(0);
    expect(num(activeOutline, 'stroke-opacity')).toBe(1);
    expect(num(activeSolid, 'fill-opacity')).toBe(0);
  });

  it('Test C2: the column is a six-vertex prism from the upper plane top corner to the lower plane bottom corner', async () => {
    const c = await mount(ISO);
    const column = c.querySelector('[data-shaft-column]');
    const points = pointsOf(column);
    expect(points).toHaveLength(6);

    const { project } = buildProjection('iso', 0, UNIT, 0);
    const centre = project({ gx: 2, gy: 2 });
    const corners = [
      [1.5, 1.5],
      [2.5, 1.5],
      [2.5, 2.5],
      [1.5, 2.5],
    ].map(([gx, gy]) => project({ gx, gy }));
    const ys = corners.map((p) => p.y);
    const halfH = (Math.max(...ys) - Math.min(...ys)) / 2;
    const xs = corners.map((p) => p.x);
    const halfW = (Math.max(...xs) - Math.min(...xs)) / 2;

    const colXs = points.map((p) => p.x);
    const colYs = points.map((p) => p.y);
    expect(Math.min(...colXs)).toBeCloseTo(centre.x - halfW, 2);
    expect(Math.max(...colXs)).toBeCloseTo(centre.x + halfW, 2);

    // The upper plane's top corner is the polygon's top, the lower plane's bottom corner its bottom.
    const upperLayerY = Number(gsap.getProperty(c.querySelector('[data-stack-layer="b"]')!, 'y'));
    const lowerLayerY = Number(gsap.getProperty(c.querySelector('[data-stack-layer="a"]')!, 'y'));
    expect(upperLayerY).toBeLessThan(lowerLayerY);
    expect(Math.min(...colYs)).toBeCloseTo(centre.y - halfH + upperLayerY, 2);
    expect(Math.max(...colYs)).toBeCloseTo(centre.y + halfH + lowerLayerY, 2);
  });

  it('Test C3: top-down mounts no shaft layer at all', async () => {
    const c = await mount(TOP_DOWN);
    expect(c.querySelector('[data-shaft-layer]')).toBeNull();
    expect(c.querySelector('[data-shaft-column]')).toBeNull();
  });

  it('Test C8: the layer is inert, sits last above the stack wrappers and removes nothing', async () => {
    const c = await mount(ISO);
    const layer = c.querySelector('[data-shaft-layer]') as SVGGElement;
    expect(layer).not.toBeNull();
    expect(layer.getAttribute('pointer-events')).toBe('none');
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    for (const attr of ['transform', 'opacity', 'id', 'tabindex']) {
      expect(layer.hasAttribute(attr)).toBe(false);
    }
    expect(layer.querySelectorAll('[id]')).toHaveLength(0);
    expect(layer.querySelectorAll('a[href], button, input, select, textarea, [tabindex], [contenteditable]')).toHaveLength(0);
    for (const node of Array.from(layer.querySelectorAll('*'))) {
      expect(node.getAttribute('pointer-events')).toBe('none');
    }

    // The layer is the last child of the element holding the stack wrappers.
    const wrappers = Array.from(c.querySelectorAll('[data-stack-layer]'));
    expect(wrappers).toHaveLength(2);
    const parent = wrappers[0].parentElement!;
    expect(wrappers.every((w) => w.parentElement === parent)).toBe(true);
    expect(parent.lastElementChild).toBe(layer);

    // The active deck's own POI icon is still drawn.
    const active = c.querySelector('[data-stack-layer="a"]')!;
    expect(active.querySelector('.encounter-map__poi')).not.toBeNull();
  });
});

// Phase 36 plan 36-06: the gated model is wired to the viewer. A player never gets a shaft stop in
// a room the fog hides (defence in depth after the server withholding, D-13), the GM sees it at
// x0.3, a colliding room id is kept only on the active deck's own stop (D-22), a shaft the shared
// rule set rejects mounts no layer (G11, G12) and malformed ghost data never throws (T-36-14).

const ROOM_B = 'b_r';

const mapB: GridEncounterMapData = {
  name: 'Deck b',
  deck_id: 'b',
  unit_size: UNIT,
  rooms: [{ ...room(ROOM_B), name: 'Room b_r' }],
  poi: [{ ...ACTIVE_STOP, id: 'b_r_poi_0', room: ROOM_B }],
};

const ghostA: GhostDeck = { id: 'a', level: 1, rotation: 0, unit_size: UNIT, rooms: [room('a_r')], poi: [MAIN_LADDER_GHOST_STOP] };
const ghostC: GhostDeck = { id: 'c', level: 3, rotation: 0, unit_size: UNIT, rooms: [room('c_r')], poi: [MAIN_LADDER_GHOST_STOP] };
const stackB: DeckStackInput = { activeDeckId: 'b', activeLevel: 2, decks: [ghostA, ghostC] };

type RendererProps = Partial<React.ComponentProps<typeof EncounterMapRenderer>>;

async function mountWith(props: RendererProps) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const render = (extra: RendererProps = {}) =>
    act(async () =>
      root.render(
        <EncounterMapRenderer
          mapData={mapB}
          currentLevel={2}
          totalLevels={3}
          viewOrientation={ISO}
          locationKey="ship"
          deckStack={stackB}
          {...props}
          {...extra}
        />,
      ),
    );
  await render();
  return { container, render };
}

const columnKeys = (c: Element) => Array.from(c.querySelectorAll('[data-shaft-column]')).map((n) => n.getAttribute('data-shaft-column'));

describe('EncounterMapRenderer shaft gates (36-06)', () => {
  it('Test R1: a player never gets a stop in a hidden room, so the shaft reads as a faint pass-through', async () => {
    const { container: c } = await mountWith({ roomVisibility: { [ROOM_B]: false }, isGM: false });
    expect(columnKeys(c)).toEqual(['main_ladder|a|c']);
    expect(c.querySelector('[data-shaft-cap-solid="main_ladder|b"]')).toBeNull();
    expect(c.querySelector('[data-shaft-cap-outline="main_ladder|b"]')).toBeNull();
    expect(num(c.querySelector('[data-shaft-column]'), 'fill-opacity')).toBeCloseTo(0.15, 6);
  });

  it('Test R2: the GM sees the hidden-room stop with the column and cap at x0.3', async () => {
    const { container: c } = await mountWith({ roomVisibility: { [ROOM_B]: false }, isGM: true });
    expect(columnKeys(c)).toEqual(['main_ladder|a|b', 'main_ladder|b|c']);
    for (const column of Array.from(c.querySelectorAll('[data-shaft-column]'))) {
      expect(num(column, 'fill-opacity')).toBeCloseTo(0.3 * 0.3, 6);
    }
    expect(num(c.querySelector('[data-shaft-cap-outline="main_ladder|b"]'), 'stroke-opacity')).toBeCloseTo(0.3, 6);
  });

  it('draws the full shaft for a player when the room is visible', async () => {
    const { container: c } = await mountWith({ roomVisibility: { [ROOM_B]: true }, isGM: false });
    expect(columnKeys(c)).toEqual(['main_ladder|a|b', 'main_ladder|b|c']);
    for (const column of Array.from(c.querySelectorAll('[data-shaft-column]'))) {
      expect(num(column, 'fill-opacity')).toBeCloseTo(0.3, 6);
    }
  });

  it.each([
    ['a misaligned pair', { ...ghostA, poi: [{ ...MAIN_LADDER_GHOST_STOP, position: { x: 6, y: 2 } }] }],
    ['a mixed-kind pair', { ...ghostA, poi: [{ ...MAIN_LADDER_GHOST_STOP, icon: 'elevator' }] }],
    ['a single stop', { ...ghostA, poi: undefined }],
  ])('Test R3: %s mounts no shaft layer', async (_name, ghost) => {
    const { container: c } = await mountWith({ deckStack: { ...stackB, decks: [ghost as GhostDeck] } });
    expect(c.querySelector('[data-shaft-layer]')).toBeNull();
  });

  it('Test R4: a ghost stop in a colliding room is not drawn, the active deck own stop in it is', async () => {
    const shared = 'shared';
    const mapShared: GridEncounterMapData = {
      ...mapB,
      rooms: [{ ...room(shared), name: 'Shared' }],
      poi: [{ ...ACTIVE_STOP, id: 'b_s_poi_0', room: shared }],
    };
    const ghostCShared: GhostDeck = { ...ghostC, poi: [{ ...MAIN_LADDER_GHOST_STOP, room: shared }] };
    const { container: c } = await mountWith({
      mapData: mapShared,
      deckStack: { ...stackB, decks: [ghostA, ghostCShared], collidingRoomIds: new Set([shared]) },
    });
    expect(columnKeys(c)).toEqual(['main_ladder|a|b']);
    expect(c.querySelector('[data-shaft-cap-outline="main_ladder|b"]')).not.toBeNull();
    expect(c.querySelector('[data-shaft-cap-solid="main_ladder|c"]')).toBeNull();
  });

  it.each([
    ['a string', 'not a list'],
    ['null and NaN entries', [null, 7, { shaft: 'main_ladder', icon: 'ladder', position: { x: NaN, y: 2 } }]],
  ])('Test R5: a ghost deck whose poi is %s mounts without throwing and draws nothing for it', async (_name, poi) => {
    const { container: c } = await mountWith({
      deckStack: { ...stackB, decks: [{ ...ghostA, poi: poi as unknown as GhostDeck['poi'] }] },
    });
    expect(c.querySelector('[data-shaft-layer]')).toBeNull();
    const active = c.querySelector('[data-stack-layer="b"]')!;
    expect(active.querySelector('.encounter-map__room')).not.toBeNull();
  });

  it('Test R6: the above part stays the last child and the below part sits just before the active deck after the fog changes', async () => {
    const { container: c, render } = await mountWith({ roomVisibility: { [ROOM_B]: true } });
    const lastChildIsShaftLayer = () => {
      const layer = c.querySelector('[data-shaft-layer="above"]');
      const below = c.querySelector('[data-shaft-layer="below"]');
      expect(layer).not.toBeNull();
      expect(below).not.toBeNull();
      const wrappers = Array.from(c.querySelectorAll('[data-stack-layer]'));
      expect(wrappers[0].parentElement!.lastElementChild).toBe(layer);
      expect(below!.nextElementSibling).toBe(c.querySelector('[data-stack-layer="b"]'));
    };
    lastChildIsShaftLayer();
    await render({ roomVisibility: { [ROOM_B]: false } });
    lastChildIsShaftLayer();
    await render({ roomVisibility: { [ROOM_B]: true } });
    lastChildIsShaftLayer();
  });
});

// UAT 2026-11-29: shafts under the active deck are drawn before it, so its floor covers them; the
// rest are drawn after it. Each column is a shaded box: side faces, top face and edges.
describe('EncounterMapRenderer shaft depth and shading (UAT 2026-11-29)', () => {
  it('Test R9: a column under the active deck is in the below part, one above it in the above part', async () => {
    const { container: c } = await mountWith({});
    const below = c.querySelector('[data-shaft-layer="below"]')!;
    const above = c.querySelector('[data-shaft-layer="above"]')!;
    expect(columnKeys(below)).toEqual(['main_ladder|a|b']);
    expect(columnKeys(above)).toEqual(['main_ladder|b|c']);
    // The cap on deck a is under the active deck; the active cap and the deck c cap are over it.
    expect(Array.from(below.querySelectorAll('[data-shaft-cap-solid]')).map((n) => n.getAttribute('data-shaft-cap-solid'))).toEqual(['main_ladder|a']);
    expect(above.querySelectorAll('[data-shaft-cap-solid]')).toHaveLength(2);
    const active = c.querySelector('[data-stack-layer="b"]')!;
    expect(below.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(active.compareDocumentPosition(above) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Test R10: every column draws lit, shaded and top faces and both edge paths with no NaN', async () => {
    const { container: c } = await mountWith({});
    for (const key of ['main_ladder|a|b', 'main_ladder|b|c']) {
      for (const attr of ['data-shaft-face-lit', 'data-shaft-face-shade', 'data-shaft-face-top']) {
        const face = c.querySelector(`[${attr}="${key}"]`)!;
        expect(face.getAttribute('points')).toMatch(/^[\d.\-]+,[\d.\-]+( [\d.\-]+,[\d.\-]+){3}$/);
        expect(Number(face.getAttribute('fill-opacity'))).toBeGreaterThan(0);
      }
      for (const attr of ['data-shaft-edges', 'data-shaft-back-edges']) {
        const path = c.querySelector(`[${attr}="${key}"]`)!;
        expect(path.getAttribute('d')).toMatch(/^M/);
        expect(path.getAttribute('d')).not.toMatch(/NaN|Infinity/);
        expect(Number(path.getAttribute('stroke-opacity'))).toBeGreaterThan(0);
      }
    }
    expect(c.querySelector('[data-shaft-back-edges]')!.getAttribute('stroke-dasharray')).toBe('3 3');
  });
});

// Phase 36 plan 36-10: the renderer hands the continuation list to the model, so a shaft that runs
// on past the window ends in a flat clip column (D-07), and faint columns paint before full ones
// (D-05, G8).

describe('EncounterMapRenderer shaft clip and order (36-10)', () => {
  const ghostCNoStop: GhostDeck = { ...ghostC, poi: undefined };
  const OTHER_STOP: GhostPoi = { shaft: 'other', icon: 'ladder', position: { x: 1, y: 1 } };

  it('Test R7: a continuation adds a clip column to the outermost deck plane and no extra cap', async () => {
    const stackClip: DeckStackInput = {
      ...stackB,
      decks: [ghostA, ghostCNoStop],
      shaftContinuations: [{ shaft: 'main_ladder', direction: 'up' }],
    };
    const { container: c } = await mountWith({ deckStack: stackClip });
    expect(columnKeys(c)).toEqual(['main_ladder|a|b', 'main_ladder|b|c|clip']);
    expect(c.querySelectorAll('[data-shaft-cap-solid]')).toHaveLength(2);
    expect(c.querySelectorAll('[data-shaft-cap-outline]')).toHaveLength(2);

    // The clip column's far end is the same grid point on the c plane (the slot +1 layer offset).
    const { project } = buildProjection('iso', 0, UNIT, 0);
    const layerYOfC = Number(gsap.getProperty(c.querySelector('[data-stack-layer="c"]')!, 'y'));
    expect(layerYOfC).toBeLessThan(0);
    const clip = c.querySelector('[data-shaft-column="main_ladder|b|c|clip"]');
    const clipPoints = pointsOf(clip);
    expect(clipPoints).toHaveLength(5);
    const flatY = project({ gx: 2, gy: 2 }).y + layerYOfC;
    expect(clipPoints[0].y).toBeCloseTo(flatY, 2);
    expect(clipPoints[1].y).toBeCloseTo(flatY, 2);
    expect(Math.min(...clipPoints.map((p) => p.y))).toBeCloseTo(flatY, 2);

    // Without the continuation there is one column.
    const { container: plain } = await mountWith({ deckStack: { ...stackB, decks: [ghostA, ghostCNoStop] } });
    expect(columnKeys(plain)).toEqual(['main_ladder|a|b']);
  });

  it('Test R8: the faint column node precedes the full column node in document order', async () => {
    const ghostD: GhostDeck = { ...ghostC, id: 'd', level: 4, poi: [OTHER_STOP] };
    const { container: c } = await mountWith({
      totalLevels: 4,
      deckStack: { ...stackB, decks: [{ ...ghostA, poi: [] }, { ...ghostC, poi: [MAIN_LADDER_GHOST_STOP, OTHER_STOP] }, ghostD] },
    });
    // Both columns rise above the active deck b, so both are in the above part.
    expect(columnKeys(c)).toEqual(['other|c|d', 'main_ladder|b|c']);
    const [faint, full] = Array.from(c.querySelectorAll('[data-shaft-column]'));
    expect(num(faint, 'fill-opacity')).toBeCloseTo(0.15, 6);
    expect(num(full, 'fill-opacity')).toBeCloseTo(0.3, 6);
  });
});
