/**
 * MapPreviewCard (Phase 41 plan 07, SURF-03): the MAP PREVIEW card extracted from EncounterPanel so the tool rail
 * can mount it. MapPreview is a stub that records its props; EncounterPanel's own loads use a mocked encounterApi.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { MapPreviewCard } from '../MapPreviewCard';
import { EncounterPanel } from '../EncounterPanel';
import type { GridEncounterMapData } from '@/types/encounterMap';
import type { ActiveView } from '@/types/gmConsole';

/* eslint-disable @typescript-eslint/no-explicit-any */
const h = vi.hoisted(() => ({
  // Every prop set the MapPreview stub received, newest last.
  previews: [] as Record<string, any>[],
}));

vi.mock('../MapPreview', () => ({
  MapPreview: (props: Record<string, unknown>) => {
    h.previews.push(props);
    return <div data-testid="map-preview" />;
  },
}));

const MAP: GridEncounterMapData = {
  deck_id: 'd1',
  name: 'Deck 1',
  unit_size: 40,
  rooms: [{ id: 'r1', name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
};
const ORIENTATION = { projection: 'iso' as const, rotationOffset: 90 as const };

vi.mock('@/services/encounterApi', () => ({
  encounterApi: {
    getAllDecks: vi.fn(async () => ({
      is_multi_deck: false,
      manifest: { name: 'Cronus', total_decks: 1, decks: [{ id: 'd1', name: 'D1', level: 1 }], hull: { polygon: [[0, 0]] } },
      decks: [{ id: 'd1', name: 'D1', level: 1, rooms: [{ id: 'r1', name: 'Room', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }], doors: [] }],
      room_visibility: { r1: true },
    })),
    getMapData: vi.fn(async () => MAP),
    setDoorStatus: vi.fn(async () => ({ all_door_status: {} })),
    placeToken: vi.fn(async () => ({ tokens: {} })),
    moveToken: vi.fn(async () => ({ tokens: {} })),
    removeToken: vi.fn(async () => ({ tokens: {} })),
    updateTokenStatus: vi.fn(async () => ({ tokens: {} })),
    toggleRoom: vi.fn(async () => ({ room_visibility: {} })),
    switchLevel: vi.fn(async () => ({})),
    showAllRooms: vi.fn(async () => ({})),
    hideAllRooms: vi.fn(async () => ({})),
    setVentsVisible: vi.fn(async () => ({})),
  },
}));

let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
});

beforeEach(() => {
  h.previews.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const preview = () => container.querySelector('[data-testid="map-preview"]');
const latest = () => h.previews[h.previews.length - 1];
const surfaceBox = () => container.querySelector('.map-preview-card__surface');

describe('MapPreviewCard', () => {
  it('Test 1: renders the MAP PREVIEW card around MapPreview and forwards every preview prop and scene3d', async () => {
    const onDoorStatusChange = vi.fn();
    const onTokenMove = vi.fn();
    const scene3d = { dev3d: true, input: null, isGM: true, kind: 'preview' as const, mapId: 'cronus', activeDeckId: 'd1', orientation: ORIENTATION };
    await act(async () =>
      root.render(
        <MapPreviewCard
          mapData={MAP}
          roomVisibility={{ r1: true }}
          doorStatus={{ 'door-1': 'LOCKED' }}
          onDoorStatusChange={onDoorStatusChange}
          onTokenMove={onTokenMove}
          tokens={{}}
          viewOrientation={ORIENTATION}
          locationKey="cronus"
          scene3d={scene3d}
        />,
      ),
    );
    expect(container.textContent).toContain('MAP PREVIEW');
    expect(preview()).not.toBeNull();
    const props = latest();
    expect(props.mapData).toBe(MAP);
    expect(props.roomVisibility).toEqual({ r1: true });
    expect(props.doorStatus).toEqual({ 'door-1': 'LOCKED' });
    expect(props.onDoorStatusChange).toBe(onDoorStatusChange);
    expect(props.onTokenMove).toBe(onTokenMove);
    expect(props.viewOrientation).toBe(ORIENTATION);
    expect(props.locationKey).toBe('cronus');
    expect(props.scene3d).toBe(scene3d);
    expect(props.isGM).toBe(true);
    expect(props.showAllRooms).toBe(true);
  });

  it('Test 2: without map data shows the Loading preview placeholder and no MapPreview', async () => {
    await act(async () => root.render(<MapPreviewCard mapData={null} roomVisibility={{}} />));
    expect(container.textContent).toContain('MAP PREVIEW');
    expect(container.textContent).toContain('Loading preview...');
    expect(preview()).toBeNull();
    expect(h.previews).toHaveLength(0);
  });

  it('Test 3: wraps the preview in the sized, positioned surface box the canvas fills', async () => {
    await act(async () => root.render(<MapPreviewCard mapData={MAP} roomVisibility={{}} fill />));
    const box = surfaceBox();
    expect(box).not.toBeNull();
    expect(box?.contains(preview())).toBe(true);
    expect(box?.classList.contains('map-preview-card__surface--natural')).toBe(false);
  });

  it('Test 3: without fill the box keeps the 2D body its natural size', async () => {
    await act(async () => root.render(<MapPreviewCard mapData={MAP} roomVisibility={{}} />));
    expect(surfaceBox()?.classList.contains('map-preview-card__surface--natural')).toBe(true);
  });
});

describe('EncounterPanel MAP PREVIEW card', () => {
  const view = {
    location_slug: 'cronus',
    view_type: 'ENCOUNTER',
    location_type: 'ship',
    location_name: 'Cronus',
    encounter_deck_id: 'd1',
    encounter_projection: 'iso',
    encounter_rotation_offset: 90,
    encounter_tokens: {},
  } as unknown as ActiveView;

  it('Test 4: delegates to the card with the props it passed MapPreview before', async () => {
    await act(async () => root.render(<EncounterPanel activeView={view} onViewUpdate={() => {}} />));
    await act(async () => {});
    expect(container.textContent).toContain('MAP PREVIEW');
    expect(surfaceBox()).not.toBeNull();
    const props = latest();
    expect(props).toBeDefined();
    expect(props.mapData).toEqual(MAP);
    expect(props.isGM).toBe(true);
    expect(props.showAllRooms).toBe(true);
    for (const key of [
      'onDoorStatusChange',
      'onTokenPlace',
      'onTokenMove',
      'onTokenRemove',
      'onTokenStatusToggle',
      'onRoomToggle',
    ]) {
      expect(typeof props[key], key).toBe('function');
    }
    expect(props.viewOrientation).toEqual({ projection: 'iso', rotationOffset: 90 });
    expect(props.locationKey).toBe('cronus');
    expect(props.hull).toBeDefined();
    expect(props.scene3d).toBeUndefined();
  });
});
