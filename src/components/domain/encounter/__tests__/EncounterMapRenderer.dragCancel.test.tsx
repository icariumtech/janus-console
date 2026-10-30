import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import gsap from 'gsap';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import { tokenTouchActive } from '../TokenLayer';
import type {
  DeckStackInput,
  GhostDeck,
  GhostRoom,
  GridEncounterMapData,
  PoiData,
  TokenState,
} from '../../../../types/encounterMap';
import type { ViewOrientation } from '../geometry/viewOrientation';

// Phase 35 plan 35-10 (D-13, verification row 20): a deck-only change cancels an in-progress
// token drag or POI drag at renderer level, the Phase 34 mid-drag cancel carried onto the deck
// key. In iso the active layer remounts under its new deck key, so the drag dies with the
// unmount; in top-down TokenLayer / PoiLayer stay mounted and the viewKey change cancels the
// drag at request time, before the fade swaps the deck.

const ISO: ViewOrientation = { projection: 'iso', rotationOffset: 0 };
const TOP_DOWN: ViewOrientation = { projection: 'top-down', rotationOffset: 0 };

const LEVEL: Record<string, number> = { a: 1, b: 2, c: 3 };
const ALL = ['a', 'b', 'c'];

const rect = (x = 0) => ({ x, y: 0, w: 2, h: 2 });
const roomsOf = (...ids: string[]): GhostRoom[] => ids.map((id, i) => ({ id, rects: [rect(i * 3)] }));

const mapFor = (id: string, poi?: PoiData[]): GridEncounterMapData => ({
  name: `Deck ${id}`,
  deck_id: id,
  unit_size: 30,
  rooms: roomsOf(`${id}_r`).map((r) => ({ ...r, name: `Room ${r.id}` })),
  ...(poi ? { poi } : {}),
});

const ghostDeck = (id: string): GhostDeck => ({
  id,
  level: LEVEL[id],
  rotation: 0,
  unit_size: 30,
  rooms: roomsOf(`${id}_r`),
});

const deckStackOf = (active: string): DeckStackInput => ({
  activeDeckId: active,
  activeLevel: LEVEL[active],
  decks: ALL.filter((id) => id !== active).map(ghostDeck),
});

const TOKENS: TokenState = {
  t1: { type: 'player', x: 0, y: 0, name: 'Tess', status: [], image_url: '', room_id: 'a_r' },
};

const POIS: PoiData[] = [
  { id: 'p1', type: 'item', room: 'a_r', position: { x: 1, y: 1 }, name: 'Crate', icon: 'item' },
];

interface Props {
  active: string;
  view: ViewOrientation;
  tokens?: TokenState;
  editable?: boolean;
  onTokenMove?: (id: string, x: number, y: number, roomId: string) => void;
  onPoiMove?: (id: string, x: number, y: number) => void;
}

function element(p: Props) {
  return (
    <EncounterMapRenderer
      mapData={mapFor(p.active, POIS)}
      currentLevel={LEVEL[p.active]}
      totalLevels={3}
      viewOrientation={p.view}
      locationKey="ship"
      deckStack={deckStackOf(p.active)}
      isGM
      tokens={p.tokens}
      editable={p.editable}
      onTokenMove={p.onTokenMove}
      onPoiMove={p.onPoiMove}
    />
  );
}

let mounted: { root: Root; container: HTMLDivElement }[] = [];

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

const finishView = () =>
  act(async () => {
    (gsap.getById('view-transition') as gsap.core.Timeline | undefined)?.progress(1, false);
  });

/** jsdom has no PointerEvent: a MouseEvent named with the pointer type (React maps it to onPointerDown). */
function pointerEvent(type: string, x: number, y: number, pointerType = 'mouse') {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(e, 'pointerType', { value: pointerType });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  return e;
}

const fire = (target: EventTarget, e: Event) =>
  act(async () => {
    target.dispatchEvent(e);
  });

const savedProtos: Record<string, PropertyDescriptor | undefined> = {};

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
  gsap.ticker.remove(gsap.updateRoot);

  // jsdom gaps: Token calls setPointerCapture; screenToSVG needs createSVGPoint + getScreenCTM.
  const el = Element.prototype as unknown as Record<string, unknown>;
  const svg = SVGSVGElement.prototype as unknown as Record<string, unknown>;
  savedProtos.setPointerCapture = Object.getOwnPropertyDescriptor(Element.prototype, 'setPointerCapture');
  savedProtos.createSVGPoint = Object.getOwnPropertyDescriptor(SVGSVGElement.prototype, 'createSVGPoint');
  savedProtos.getScreenCTM = Object.getOwnPropertyDescriptor(SVGSVGElement.prototype, 'getScreenCTM');
  el.setPointerCapture = () => {};
  svg.createSVGPoint = () => {
    const pt = { x: 0, y: 0, matrixTransform: () => ({ x: pt.x, y: pt.y }) };
    return pt;
  };
  svg.getScreenCTM = () => ({ inverse: () => ({}) });
});

afterAll(() => {
  gsap.ticker.add(gsap.updateRoot);
  const restore = (proto: object, name: string) => {
    const saved = savedProtos[name];
    if (saved) Object.defineProperty(proto, name, saved);
    else delete (proto as Record<string, unknown>)[name];
  };
  restore(Element.prototype, 'setPointerCapture');
  restore(SVGSVGElement.prototype, 'createSVGPoint');
  restore(SVGSVGElement.prototype, 'getScreenCTM');
});

afterEach(async () => {
  // A pointercancel resets the module-level touch lock between tests.
  await act(async () => {
    window.dispatchEvent(new Event('pointercancel'));
  });
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
  gsap.globalTimeline.clear();
});

const tokenEl = (c: HTMLElement, id = 't1') => c.querySelector(`[data-token-id="${id}"]`);
const poiHit = (c: HTMLElement) =>
  c.querySelector('.encounter-map__poi rect[fill="transparent"]') as SVGRectElement | null;
const dragOutline = (c: HTMLElement) => c.querySelector('rect[stroke="#c9a050"]');

const PROJECTIONS: [string, ViewOrientation][] = [
  ['iso', ISO],
  ['top-down', TOP_DOWN],
];

describe('deck-only change cancels an in-progress token drag (D-13, row 20)', () => {
  for (const [name, view] of PROJECTIONS) {
    it(`${name}: the ghost token goes, the token is back at its cell, the release moves nothing, the lock is free`, async () => {
      const onTokenMove = vi.fn();
      const props: Props = { active: 'a', view, tokens: TOKENS, onTokenMove };
      const m = await mount(props);

      const before = tokenEl(m.c)!;
      expect(before).not.toBeNull();
      const transformBefore = before.getAttribute('transform');

      await fire(before, pointerEvent('pointerdown', 100, 100, 'touch'));
      expect(tokenTouchActive).toBe(true);
      await fire(document, pointerEvent('pointermove', 120, 100, 'touch'));

      // The drag is visible: ghost token drawn, original hidden.
      expect(tokenEl(m.c, 'ghost-t1')).not.toBeNull();
      expect((tokenEl(m.c)!.parentElement as HTMLElement).style.opacity).toBe('0');

      // Deck-only change (deck a to deck b, same location, projection and rotation).
      await m.render({ ...props, active: 'b' });

      const assertCancelled = () => {
        expect(tokenEl(m.c, 'ghost-t1')).toBeNull();
        const t = tokenEl(m.c)!;
        expect(t).not.toBeNull();
        expect(t.getAttribute('transform')).toBe(transformBefore);
        expect((t.parentElement as HTMLElement).style.opacity).not.toBe('0');
        expect(tokenTouchActive).toBe(false);
      };
      assertCancelled();

      await fire(document, pointerEvent('pointerup', 120, 100, 'touch'));
      expect(onTokenMove).not.toHaveBeenCalled();
      expect(tokenEl(m.c, 'ghost-t1')).toBeNull();

      if (view.projection === 'top-down') {
        // The fade swaps the deck later; nothing comes back.
        await finishView();
        assertCancelled();
        expect(onTokenMove).not.toHaveBeenCalled();
      }
    });
  }

  it('iso: the touch pan lock is released even when the new deck has no tokens', async () => {
    const onTokenMove = vi.fn();
    const props: Props = { active: 'a', view: ISO, tokens: TOKENS, onTokenMove };
    const m = await mount(props);

    await fire(tokenEl(m.c)!, pointerEvent('pointerdown', 100, 100, 'touch'));
    expect(tokenTouchActive).toBe(true);
    await fire(document, pointerEvent('pointermove', 120, 100, 'touch'));
    expect(tokenEl(m.c, 'ghost-t1')).not.toBeNull();

    await m.render({ ...props, active: 'b', tokens: {} });
    expect(tokenEl(m.c)).toBeNull();
    expect(tokenTouchActive).toBe(false);

    await fire(document, pointerEvent('pointerup', 120, 100, 'touch'));
    expect(tokenTouchActive).toBe(false);
    expect(onTokenMove).not.toHaveBeenCalled();
  });
});

describe('deck-only change cancels an in-progress POI drag (D-13, row 20)', () => {
  for (const [name, view] of PROJECTIONS) {
    it(`${name}: the drag outline goes, the POI is back at its cell, the release moves nothing`, async () => {
      const onPoiMove = vi.fn();
      const props: Props = { active: 'a', view, editable: true, onPoiMove };
      const m = await mount(props);

      const hit = poiHit(m.c)!;
      expect(hit).not.toBeNull();
      const posBefore = { x: hit.getAttribute('x'), y: hit.getAttribute('y') };

      await fire(hit, pointerEvent('pointerdown', 100, 100));
      await fire(document, pointerEvent('pointermove', 200, 200));

      // The drag is visible: amber outline drawn and the POI moved off its cell.
      expect(dragOutline(m.c)).not.toBeNull();
      expect({ x: poiHit(m.c)!.getAttribute('x'), y: poiHit(m.c)!.getAttribute('y') }).not.toEqual(posBefore);

      await m.render({ ...props, active: 'b' });

      const assertCancelled = () => {
        expect(dragOutline(m.c)).toBeNull();
        const h = poiHit(m.c)!;
        expect(h).not.toBeNull();
        expect({ x: h.getAttribute('x'), y: h.getAttribute('y') }).toEqual(posBefore);
      };
      assertCancelled();

      await fire(document, pointerEvent('pointerup', 200, 200));
      expect(onPoiMove).not.toHaveBeenCalled();
      assertCancelled();

      if (view.projection === 'top-down') {
        await finishView();
        assertCancelled();
        expect(onPoiMove).not.toHaveBeenCalled();
      }
    });
  }
});
