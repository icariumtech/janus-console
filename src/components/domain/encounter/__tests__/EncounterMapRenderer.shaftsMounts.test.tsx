import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type {
  DeckStackInput,
  GhostPoi,
  GridEncounterMapData,
  MultiDeckMapData,
  PoiData,
} from '../../../../types/encounterMap';
import type { ViewOrientation } from '../geometry/viewOrientation';
import { deckStackFromPayload } from '../geometry/deckStack';
import { buildGmDeckStack } from '../../../gm/views/gmDeckStack';
import { buildProjection } from '../geometry/viewOrientation';
import type { DeckWithRooms } from '../../../../services/encounterApi';

// Phase 36 plan 36-09: where the shafts mount (D-16). The GM tactical map builds its stack from the
// all-decks listing (`buildGmDeckStack`), the player terminal from the SSE payload
// (`deckStackFromPayload`); both feed one renderer. A single-deck map and the BRIDGE ship_deck maps
// carry no `deckStack` (Phase 35 D-21) and draw no shaft layer. Two recorded divergences stay
// outside the parity: a stop in a hidden room draws dimmed for the GM and is absent for a player,
// and the 36-03 validity split of the server listing.

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const UNIT = 30;
const SHAFT = 'main_ladder';

const room = (id: string) => ({ id, rects: [{ x: 0, y: 0, w: 4, h: 4 }] });

/** One ladder stop at the middle of a deck's own room (room ids are unique across decks). */
const stopOf = (deckId: string, shaft = SHAFT): GhostPoi => ({
  shaft,
  icon: 'ladder',
  position: { x: 2, y: 2 },
  room: `${deckId}_r`,
});

/** A deck of the GM all-decks listing: the server sends every drawable stop with its room. */
const listingDeck = (id: string, level: number, shafts: string[] = []): DeckWithRooms =>
  ({
    id,
    name: `Deck ${id}`,
    level,
    rooms: [room(`${id}_r`)],
    rotation: 0,
    unit_size: UNIT,
    poi: shafts.map((s) => stopOf(id, s)),
  }) as unknown as DeckWithRooms;

/** The displayed map of the active deck: its own stops come from the map's POIs, as on the player path. */
const activeMap = (id: string, shafts: string[] = []): GridEncounterMapData => ({
  name: `Deck ${id}`,
  deck_id: id,
  unit_size: UNIT,
  rooms: [{ ...room(`${id}_r`), name: `Room ${id}_r` }],
  poi: shafts.map(
    (s, i): PoiData => ({
      id: `${id}_r_poi_${i}`,
      type: 'item',
      room: `${id}_r`,
      position: { x: 2, y: 2 },
      name: 'ladder',
      icon: 'ladder',
      shaft: s,
    }),
  ),
});

/** The player SSE payload for a two-deck ship, `adjacent_decks` stops carry exactly shaft, icon and position. */
function playerPayload(
  activeId: string,
  ghostId: string,
  ghostPoi: GhostPoi[],
  extras: Record<string, unknown> = {},
): MultiDeckMapData {
  const levels: Record<string, number> = { a: 1, b: 2 };
  return {
    is_multi_deck: true,
    manifest: {
      name: 'Ship',
      total_decks: 2,
      decks: [
        { id: 'a', name: 'Deck a', level: levels.a },
        { id: 'b', name: 'Deck b', level: levels.b },
      ],
    },
    current_deck: {} as MultiDeckMapData['current_deck'],
    current_deck_id: activeId,
    adjacent_decks: [
      { id: ghostId, level: levels[ghostId], rotation: 0, unit_size: UNIT, rooms: [room(`${ghostId}_r`)], poi: ghostPoi },
    ],
    ...extras,
  } as unknown as MultiDeckMapData;
}

const PLAYER_STOP: GhostPoi = { shaft: SHAFT, icon: 'ladder', position: { x: 2, y: 2 } };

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

type RendererProps = Partial<React.ComponentProps<typeof EncounterMapRenderer>>;

async function mountWith(props: RendererProps & { mapData: GridEncounterMapData }) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () =>
    root.render(
      <EncounterMapRenderer currentLevel={2} totalLevels={2} viewOrientation={ISO} locationKey="ship" {...props} />,
    ),
  );
  return container;
}

/** GM tactical map: the stack comes from the listing through `buildGmDeckStack`. */
function mountGm(
  listing: DeckWithRooms[],
  activeId: string,
  shafts: string[],
  extra: RendererProps = {},
  shaftSizes?: unknown,
) {
  const stack = buildGmDeckStack(listing, activeId, shaftSizes);
  return mountWith({
    mapData: activeMap(activeId, shafts),
    deckStack: stack,
    totalLevels: listing.length,
    isGM: true,
    ...extra,
  });
}

/** Player terminal: the stack comes from the payload through `deckStackFromPayload`. */
function mountPlayer(payload: MultiDeckMapData, shafts: string[], extra: RendererProps = {}) {
  return mountWith({
    mapData: activeMap(payload.current_deck_id, shafts),
    deckStack: deckStackFromPayload(payload, 1),
    isGM: false,
    ...extra,
  });
}

const num = (el: Element | null, attr: string) => Number(el?.getAttribute(attr));
const columnKeys = (c: Element) =>
  Array.from(c.querySelectorAll('[data-shaft-column]')).map((n) => n.getAttribute('data-shaft-column'));
const solidCapKeys = (c: Element) =>
  Array.from(c.querySelectorAll('[data-shaft-cap-solid]')).map((n) => n.getAttribute('data-shaft-cap-solid'));
const outlineCapKeys = (c: Element) =>
  Array.from(c.querySelectorAll('[data-shaft-cap-outline]')).map((n) => n.getAttribute('data-shaft-cap-outline'));

/** Every node of the shaft layer reduced to what is drawn: tag, data keys, points and opacities. */
const shaftSnapshot = (c: Element) =>
  Array.from(c.querySelectorAll('[data-shaft-layer] *')).map((n) => ({
    tag: n.tagName,
    data: n
      .getAttributeNames()
      .filter((a) => a.startsWith('data-'))
      .map((a) => `${a}=${n.getAttribute(a)}`),
    points: n.getAttribute('points'),
    fillOpacity: n.getAttribute('fill-opacity'),
    strokeOpacity: n.getAttribute('stroke-opacity'),
  }));

describe('EncounterMapRenderer shaft mounts (36-09)', () => {
  it('Test X1: the GM tactical map draws one column between the listing neighbour and the active deck', async () => {
    const listing = [listingDeck('a', 1, [SHAFT]), listingDeck('b', 2, [SHAFT])];
    const c = await mountGm(listing, 'b', [SHAFT]);
    expect(columnKeys(c)).toEqual([`${SHAFT}|a|b`]);
    expect(c.querySelectorAll('[data-shaft-column]')[0].getAttribute('data-shaft-kind')).toBe('ladder');
    expect(solidCapKeys(c)).toEqual([`${SHAFT}|a`, `${SHAFT}|b`]);
    expect(outlineCapKeys(c)).toEqual([`${SHAFT}|a`, `${SHAFT}|b`]);
    // A solid cap on the neighbour, an outline cap on the active deck.
    expect(num(c.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`), 'fill-opacity')).toBeGreaterThan(0);
    expect(num(c.querySelector(`[data-shaft-cap-outline="${SHAFT}|a"]`), 'stroke-opacity')).toBe(0);
    expect(num(c.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`), 'stroke-opacity')).toBeGreaterThan(0);
    expect(num(c.querySelector(`[data-shaft-cap-solid="${SHAFT}|b"]`), 'fill-opacity')).toBe(0);
  });

  it('Test X2: the player terminal draws the same column from a payload-shaped stack', async () => {
    const c = await mountPlayer(playerPayload('b', 'a', [PLAYER_STOP]), [SHAFT]);
    expect(columnKeys(c)).toEqual([`${SHAFT}|a|b`]);
    expect(solidCapKeys(c)).toEqual([`${SHAFT}|a`, `${SHAFT}|b`]);
    expect(outlineCapKeys(c)).toEqual([`${SHAFT}|a`, `${SHAFT}|b`]);
    expect(num(c.querySelector('[data-shaft-column]'), 'fill-opacity')).toBeCloseTo(0.3, 6);
  });

  it('Test X3: for identical aligned stops and no hidden room the GM and player paths draw identical geometry', async () => {
    const listing = [listingDeck('a', 1, [SHAFT]), listingDeck('b', 2, [SHAFT])];
    const gm = await mountGm(listing, 'b', [SHAFT], { roomVisibility: {} });
    const player = await mountPlayer(playerPayload('b', 'a', [PLAYER_STOP]), [SHAFT], { roomVisibility: {} });
    const gmShapes = shaftSnapshot(gm);
    expect(gmShapes.length).toBeGreaterThanOrEqual(5);
    expect(shaftSnapshot(player)).toEqual(gmShapes);
    // Every room revealed is the same case as an empty map.
    const gmRevealed = await mountGm(listing, 'b', [SHAFT], { roomVisibility: { a_r: true, b_r: true } });
    expect(shaftSnapshot(gmRevealed)).toEqual(gmShapes);
  });

  it('Test X4: a GM ghost stop in a hidden room is dimmed to 0.3; a player-shaped stop has no room to hide', async () => {
    const listing = [listingDeck('a', 1, [SHAFT]), listingDeck('b', 2, [SHAFT])];
    const hidden = { a_r: false };
    const base = await mountGm(listing, 'b', [SHAFT], { roomVisibility: {} });
    const dimmed = await mountGm(listing, 'b', [SHAFT], { roomVisibility: hidden });
    expect(columnKeys(dimmed)).toEqual([`${SHAFT}|a|b`]);
    expect(num(dimmed.querySelector('[data-shaft-column]'), 'fill-opacity')).toBeCloseTo(
      num(base.querySelector('[data-shaft-column]'), 'fill-opacity') * 0.3,
      6,
    );
    expect(num(dimmed.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`), 'fill-opacity')).toBeCloseTo(
      num(base.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`), 'fill-opacity') * 0.3,
      6,
    );
    // The active deck's own stop is not in a hidden room, so its cap is not dimmed.
    expect(num(dimmed.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`), 'stroke-opacity')).toBe(
      num(base.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`), 'stroke-opacity'),
    );

    // The player payload carries no room on a stop, so the same map changes nothing.
    const playerBase = await mountPlayer(playerPayload('b', 'a', [PLAYER_STOP]), [SHAFT], { roomVisibility: {} });
    const playerHidden = await mountPlayer(playerPayload('b', 'a', [PLAYER_STOP]), [SHAFT], { roomVisibility: hidden });
    expect(shaftSnapshot(playerHidden)).toEqual(shaftSnapshot(playerBase));
  });

  it('Test X5 (T-36-17): a player-shaped stop that wrongly carries a hidden room draws no shaft for it', async () => {
    const leaky = { ...PLAYER_STOP, room: 'a_r' };
    const hidden = await mountPlayer(playerPayload('b', 'a', [leaky]), [SHAFT], { roomVisibility: { a_r: false } });
    expect(hidden.querySelector('[data-shaft-layer]')).toBeNull();
    expect(hidden.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`)).toBeNull();
    // Positive control: the same stop in a revealed room is drawn.
    const revealed = await mountPlayer(playerPayload('b', 'a', [leaky]), [SHAFT], { roomVisibility: { a_r: true } });
    expect(columnKeys(revealed)).toEqual([`${SHAFT}|a|b`]);
  });

  it('Test X6 (D-16, D-21): no deckStack draws no shaft layer, nor does a one-deck GM listing', async () => {
    // A BRIDGE ship_deck map: iso, a ladder POI carrying a shaft id, and no deckStack prop.
    const bridge = await mountWith({ mapData: activeMap('b', [SHAFT]), totalLevels: 1 });
    expect(bridge.querySelector('.encounter-map__poi')).not.toBeNull();
    expect(bridge.querySelector('[data-shaft-layer]')).toBeNull();
    expect(bridge.querySelector('[data-shaft-column]')).toBeNull();

    // A single-deck GM listing builds no stack at all.
    expect(buildGmDeckStack([listingDeck('b', 1, [SHAFT])], 'b')).toBeUndefined();
    const single = await mountGm([listingDeck('b', 1, [SHAFT])], 'b', [SHAFT], { totalLevels: 1 });
    expect(single.querySelector('[data-shaft-layer]')).toBeNull();
  });

  describe('Test X7: the GM stack clips a shaft at the window like the server', () => {
    const six = (stops: Record<string, string[]>) =>
      [1, 2, 3, 4, 5, 6].map((n) => listingDeck(`d${n}`, n, stops[`d${n}`] ?? []));
    const ON = { d3: [SHAFT], d4: [SHAFT], d6: [SHAFT] };

    it('active d3 puts d6 past the window: a clip column to the d5 plane, two cap pairs, nothing for d6', async () => {
      const stack = buildGmDeckStack(six(ON), 'd3') as DeckStackInput;
      expect(stack.shaftContinuations).toEqual([{ shaft: SHAFT, direction: 'up' }]);
      const c = await mountGm(six(ON), 'd3', [SHAFT]);
      // The faint clip column paints before the full active-shaft column (36-10, G8), so compare as a set.
      expect([...columnKeys(c)].sort()).toEqual([`${SHAFT}|d3|d4`, `${SHAFT}|d4|d5|clip`]);
      expect(solidCapKeys(c)).toHaveLength(2);
      expect(outlineCapKeys(c)).toHaveLength(2);
      expect(c.innerHTML).not.toContain('d6|');
      expect(c.innerHTML).not.toContain('|d6');
    });

    it('active d4 has d6 inside the window: columns d3 to d4 and d4 to d6, three cap pairs, no clip column', async () => {
      const stack = buildGmDeckStack(six(ON), 'd4') as DeckStackInput;
      expect('shaftContinuations' in stack).toBe(false);
      const c = await mountGm(six(ON), 'd4', [SHAFT]);
      expect(columnKeys(c)).toEqual([`${SHAFT}|d3|d4`, `${SHAFT}|d4|d6`]);
      expect(solidCapKeys(c)).toHaveLength(3);
      expect(outlineCapKeys(c)).toHaveLength(3);
      expect(columnKeys(c).some((k) => k?.endsWith('|clip'))).toBe(false);
    });
  });
});

// Phase 36 plan 36-15: the player path reads the two new wire fields. The hidden end of a revealed
// shaft (D-13 amendment, `hidden_shaft_stops`) feeds the shaft model only, and `shaft_sizes` (D-23)
// shapes the footprint.

const HIDDEN_END = { shaft: SHAFT, icon: 'ladder', position: { x: 2, y: 2 } };
// The DOM carries points rounded to three decimals, so geometry is compared to two.
const parsePoints = (el: Element | null): [number, number][] =>
  (el?.getAttribute('points') ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.split(',').map(Number) as [number, number]);
const sortPts = (pts: [number, number][]) => [...pts].sort((p, q) => p[0] - q[0] || p[1] - q[1]);

describe('EncounterMapRenderer player hidden end and shaft sizes (36-15)', () => {
  it('Test H1: the hidden end of a revealed shaft draws like any stop and shows no icon', async () => {
    const hidden = await mountPlayer(
      playerPayload('b', 'a', [PLAYER_STOP], { hidden_shaft_stops: [HIDDEN_END] }),
      [],
    );
    expect(columnKeys(hidden)).toEqual([`${SHAFT}|a|b`]);
    expect(solidCapKeys(hidden)).toEqual([`${SHAFT}|a`, `${SHAFT}|b`]);
    expect(outlineCapKeys(hidden)).toEqual([`${SHAFT}|a`, `${SHAFT}|b`]);
    expect(num(hidden.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`), 'fill-opacity')).toBeGreaterThan(0);
    expect(num(hidden.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`), 'stroke-opacity')).toBeGreaterThan(0);
    expect(num(hidden.querySelector(`[data-shaft-cap-outline="${SHAFT}|a"]`), 'stroke-opacity')).toBe(0);

    // The same payload where the active stop is a revealed POI: identical column and caps, no dim.
    const revealed = await mountPlayer(playerPayload('b', 'a', [PLAYER_STOP]), [SHAFT]);
    expect(shaftSnapshot(hidden)).toEqual(shaftSnapshot(revealed));

    // Nothing is drawn by the POI layer for the hidden end; the revealed stop is the positive control.
    expect(hidden.querySelectorAll('.encounter-map__pois .encounter-map__poi')).toHaveLength(0);
    expect(revealed.querySelectorAll('.encounter-map__pois .encounter-map__poi').length).toBeGreaterThan(0);
  });

  it('Test H3: a hidden end with no partner stop on a ghost draws no shaft', async () => {
    const c = await mountPlayer(playerPayload('b', 'a', [], { hidden_shaft_stops: [HIDDEN_END] }), []);
    expect(c.querySelector('[data-shaft-layer]')).toBeNull();
    expect(columnKeys(c)).toEqual([]);
  });

  it('Test H4: the GM stack never carries hidden active stops', () => {
    const stack = buildGmDeckStack([listingDeck('a', 1, [SHAFT]), listingDeck('b', 2, [SHAFT])], 'b') as DeckStackInput;
    expect('hiddenActiveStops' in stack).toBe(false);
  });

  it('Test H6: shaft_sizes gives the caps and the prism the projected footprint, and only for a drawn shaft', async () => {
    const { project } = buildProjection('iso', 0, UNIT, 0);
    const corners = [
      project({ gx: 2.5, gy: 2 }),
      project({ gx: 5.5, gy: 2 }),
      project({ gx: 5.5, gy: 4 }),
      project({ gx: 2.5, gy: 4 }),
    ].map((p) => [p.x, p.y] as [number, number]);
    const at43: GhostPoi = { shaft: SHAFT, icon: 'ladder', position: { x: 4, y: 3 } };
    const activeAt43 = (): GridEncounterMapData => {
      const m = activeMap('b', [SHAFT]);
      return { ...m, poi: m.poi?.map((p) => ({ ...p, position: { x: 4, y: 3 } })) };
    };
    const mountSized = (extras: Record<string, unknown>) => {
      const payload = playerPayload('b', 'a', [at43], extras);
      return mountWith({ mapData: activeAt43(), deckStack: deckStackFromPayload(payload, 1), isGM: false });
    };

    const sized = await mountSized({ shaft_sizes: { [SHAFT]: { w: 3, h: 2 } } });
    const capB = parsePoints(sized.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`));
    const capA = parsePoints(sized.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`));
    expect(capB).toHaveLength(4);
    expect(capA).toHaveLength(4);
    // The active deck sits on slot 0 (offset 0): its cap is exactly the projected rectangle.
    sortPts(capB).forEach((p, i) => {
      expect(p[0]).toBeCloseTo(sortPts(corners)[i][0], 2);
      expect(p[1]).toBeCloseTo(sortPts(corners)[i][1], 2);
    });
    // The ghost cap is the same shape on its own plane: a pure vertical shift.
    const sa = sortPts(capA);
    const sb = sortPts(capB);
    const dy = sa[0][1] - sb[0][1];
    sa.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(sb[i][0], 2);
      expect(p[1] - sb[i][1]).toBeCloseTo(dy, 2);
    });
    // The prism: six points, its sides at the footprint's left and right corners.
    const column = parsePoints(sized.querySelector('[data-shaft-column]'));
    expect(column).toHaveLength(6);
    const xs = corners.map((p) => p[0]);
    expect(Math.min(...column.map((p) => p[0]))).toBeCloseTo(Math.min(...xs), 2);
    expect(Math.max(...column.map((p) => p[0]))).toBeCloseTo(Math.max(...xs), 2);

    // Without sizes: the 1 by 1 diamond (four points, narrower than the sized cap).
    const plain = await mountSized({});
    const plainB = parsePoints(plain.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`));
    expect(plainB).toHaveLength(4);
    const width = (pts: [number, number][]) => Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
    expect(width(plainB)).toBeLessThan(width(capB));

    // A size for a shaft that is not drawn changes nothing.
    const stray = await mountSized({ shaft_sizes: { other: { w: 3, h: 2 } } });
    expect(shaftSnapshot(stray)).toEqual(shaftSnapshot(plain));
  });
});

// Phase 36 plan 36-16: the GM stack carries the listing's `shaft_sizes` (D-23).
describe('EncounterMapRenderer GM shaft sizes (36-16)', () => {
  it('Test X8: the GM map draws the footprint, dimmed where the stop sits in a hidden room', async () => {
    const { project } = buildProjection('iso', 0, UNIT, 0);
    const corners = [
      project({ gx: 2.5, gy: 2 }),
      project({ gx: 5.5, gy: 2 }),
      project({ gx: 5.5, gy: 4 }),
      project({ gx: 2.5, gy: 4 }),
    ].map((p) => [p.x, p.y] as [number, number]);
    const at43 = (d: DeckWithRooms): DeckWithRooms =>
      ({ ...d, poi: (d.poi ?? []).map((p) => ({ ...p, position: { x: 4, y: 3 } })) }) as DeckWithRooms;
    const listing = [at43(listingDeck('a', 1, [SHAFT])), at43(listingDeck('b', 2, [SHAFT]))];
    const activeAt43 = (): GridEncounterMapData => {
      const m = activeMap('b', [SHAFT]);
      return { ...m, poi: m.poi?.map((p) => ({ ...p, position: { x: 4, y: 3 } })) };
    };
    const sizes = { [SHAFT]: { w: 3, h: 2 } };
    const mount = (extra: RendererProps) =>
      mountGm(listing, 'b', [SHAFT], { mapData: activeAt43(), ...extra }, sizes);

    const shown = await mount({ roomVisibility: {} });
    const capB = parsePoints(shown.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`));
    expect(capB).toHaveLength(4);
    sortPts(capB).forEach((p, i) => {
      expect(p[0]).toBeCloseTo(sortPts(corners)[i][0], 2);
      expect(p[1]).toBeCloseTo(sortPts(corners)[i][1], 2);
    });
    expect(parsePoints(shown.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`))).toHaveLength(4);
    expect(parsePoints(shown.querySelector('[data-shaft-column]'))).toHaveLength(6);

    // A GM stop in a hidden room draws the same footprint, with its opacity scaled by 0.3.
    const dimmed = await mount({ roomVisibility: { a_r: false } });
    expect(parsePoints(dimmed.querySelector('[data-shaft-column]'))).toEqual(
      parsePoints(shown.querySelector('[data-shaft-column]')),
    );
    expect(parsePoints(dimmed.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`))).toEqual(
      parsePoints(shown.querySelector(`[data-shaft-cap-solid="${SHAFT}|a"]`)),
    );
    expect(num(dimmed.querySelector('[data-shaft-column]'), 'fill-opacity')).toBeCloseTo(
      num(shown.querySelector('[data-shaft-column]'), 'fill-opacity') * 0.3,
      6,
    );

    // The same mount without sizes is the plain diamond, narrower than the footprint.
    const plain = await mountGm(listing, 'b', [SHAFT], { mapData: activeAt43() });
    const width = (pts: [number, number][]) => Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
    expect(width(parsePoints(plain.querySelector(`[data-shaft-cap-outline="${SHAFT}|b"]`)))).toBeLessThan(width(capB));
  });
});
