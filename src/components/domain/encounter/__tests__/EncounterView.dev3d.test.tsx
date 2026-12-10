import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { EncounterView } from '../EncounterView';
import type { TokenState } from '@/types/encounterMap';

// Phase 38 plans 06 and 12: the player EncounterView shows 3D only through the one surface rule (show3D) and
// Ship3DView (D-07, D-08, D-15). WebGL does not exist in jsdom, so Ship3DView is mocked to a stub that echoes the
// props the tests assert; the 2D map is replaced by a marker so the test sees only which branch rendered.

const h = vi.hoisted(() => ({ builds: { count: 0 }, encounters: [] as unknown[] }));

vi.mock('@/components/domain/ship3d/scene/buildSceneModel', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/domain/ship3d/scene/buildSceneModel')>();
  return {
    ...real,
    buildSceneModel: (...args: Parameters<typeof real.buildSceneModel>) => {
      h.builds.count += 1;
      return real.buildSceneModel(...args);
    },
  };
});

vi.mock('../../ship3d/Ship3DView', () => ({
  Ship3DView: (props: {
    input: { decks: { id: string }[]; hullDecks: { id: string }[]; faultFlags: unknown } | null;
    modelUrl?: string;
    label?: string;
    isGM: boolean;
    currentDeckId?: string;
    roomVisibility?: unknown;
    doorStatus?: unknown;
    encounter?: {
      viewOrientation: { projection: string; rotationOffset: number };
      activeDeckId?: string;
      overlay?: { deckId: string; poi: { id: string }[]; vents: unknown[] } | null;
      ventsVisible?: boolean;
      mapIdentity?: string;
      shafts?: { input: { activeDeckId: string; decks: { id: string; poi?: unknown[] }[]; deckNames: Record<string, string>; shaftSizes?: unknown } };
    };
  }) => {
    h.encounters.push(props.encounter ?? null);
    return (
    <div
      data-testid="ship3d"
      data-url={props.modelUrl}
      data-label={props.label}
      data-is-gm={String(props.isGM)}
      data-deck={props.currentDeckId}
      data-input-decks={props.input?.decks.map((d) => d.id).join(',')}
      data-hull-decks={props.input?.hullDecks.map((d) => d.id).join(',')}
      data-faults={JSON.stringify(props.input?.faultFlags)}
      data-vis={JSON.stringify(props.roomVisibility ?? null)}
      data-doors={JSON.stringify(props.doorStatus ?? null)}
      data-has-encounter={String(!!props.encounter)}
      data-projection={props.encounter?.viewOrientation.projection}
      data-offset={String(props.encounter?.viewOrientation.rotationOffset)}
      data-active-deck={props.encounter?.activeDeckId}
      data-vents={String(props.encounter?.ventsVisible)}
      data-map={props.encounter?.mapIdentity}
      data-overlay-deck={props.encounter?.overlay?.deckId}
      data-overlay-poi={props.encounter?.overlay?.poi.map((p) => p.id).join(',')}
      data-overlay-vents={String(props.encounter?.overlay?.vents.length)}
      data-shaft-decks={props.encounter?.shafts?.input.decks.map((d) => d.id).join(',')}
      data-shaft-active={props.encounter?.shafts?.input.activeDeckId}
      data-shaft-names={JSON.stringify(props.encounter?.shafts?.input.deckNames ?? null)}
      data-shaft-keys={props.encounter?.shafts ? Object.keys(props.encounter.shafts).sort().join(',') : ''}
      data-shaft-hidden={JSON.stringify(props.encounter?.shafts?.input ?? null).includes('hidden')}
      data-encounter-keys={props.encounter ? Object.keys(props.encounter).sort().join(',') : ''}
    />
    );
  },
}));
vi.mock('../EncounterMapDisplay', () => ({
  EncounterMapDisplay: () => <div data-testid="map-2d" />,
}));
vi.mock('@components/domain/maps/GalaxyMap', () => ({ GalaxyMap: () => null }));
vi.mock('@components/domain/maps/SystemMap', () => ({ SystemMap: () => null }));
vi.mock('@components/domain/maps/OrbitMap', () => ({ OrbitMap: () => null }));

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type View = ComponentProps<typeof EncounterView>;

const FIXTURE = 'core/tests/fixtures/ship_scene_base_alpha.json';
const loadFixture = (): Json => JSON.parse(readFileSync(resolve(process.cwd(), FIXTURE), 'utf8'));
const NAME = 'Base Alpha';

/** The base_alpha server projection as a player location_data payload. */
function payload(edit: (data: Json) => void = () => {}): View['locationData'] {
  const data = { slug: 'base_alpha', name: NAME, type: 'base', ...loadFixture() };
  edit(data);
  return data as View['locationData'];
}

const fetchSpy = vi.fn(() => Promise.resolve({ json: () => Promise.resolve(null) }));
let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('fetch', fetchSpy);
});

beforeEach(() => {
  h.builds.count = 0;
  h.encounters.length = 0;
});

afterEach(async () => {
  fetchSpy.mockClear();
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

async function mount(props: Partial<View>): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () =>
    root.render(<EncounterView locationSlug="base_alpha" locationType="base" locationData={payload()} {...props} />),
  );
  return container;
}

const surface = (c: HTMLElement) => c.querySelectorAll('[data-testid="ship3d"]');
const flat = (c: HTMLElement) => c.querySelector('[data-testid="map-2d"]');
const GLB = '/models/base_alpha.glb';
const ROOM_IDS = ['command_center', 'main_corridor', 'mining_control', 'equipment_bay', 'med_station'];
const HIDDEN = Object.fromEntries(ROOM_IDS.map((id) => [id, false]));
const withGlb = (d: Json) => {
  d.model_url = GLB;
};

describe('player EncounterView 3D surface', () => {
  it('shows the 2D map and mounts no 3D surface with the dev switch off', async () => {
    const view = await mount({ dev3d: false });
    expect(surface(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it('shows the 2D map for a map with a model_url when the switch is off (D-15)', async () => {
    const view = await mount({ dev3d: false, locationData: payload(withGlb) });
    expect(surface(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it('ignores the old hologram flag: a glb map with the switch off stays 2D', async () => {
    const view = await mount({ dev3d: false, locationData: payload(withGlb), ...({ hologram: true } as object) });
    expect(surface(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it('mounts the 3D surface once, captioned, and hides the 2D map with the switch on', async () => {
    const view = await mount({ dev3d: true });
    const found = surface(view);
    expect(found).toHaveLength(1);
    expect(found[0].getAttribute('data-label')).toBe(`${NAME} · 3D PREVIEW (DEV)`);
    expect(found[0].hasAttribute('data-url')).toBe(false);
    expect(flat(view)).toBeNull();
  });

  it('passes the glb url through when the map has a model_url', async () => {
    const view = await mount({ dev3d: true, locationData: payload(withGlb) });
    const found = surface(view);
    expect(found).toHaveLength(1);
    expect(found[0].getAttribute('data-url')).toBe(GLB);
    expect(found[0].getAttribute('data-label')).toBe(`${NAME} · 3D PREVIEW (DEV)`);
    expect(flat(view)).toBeNull();
  });

  it('forwards isGM, the deck, visibility and door status', async () => {
    const roomVisibility = { 'room-a': true };
    const doorStatus = { 'door-a': 'LOCKED' } as View['doorStatus'];
    const player = await mount({ dev3d: true, currentDeckId: 'main', roomVisibility, doorStatus });
    const found = surface(player)[0];
    expect(found.getAttribute('data-is-gm')).toBe('false');
    expect(found.getAttribute('data-deck')).toBe('main');
    expect(found.getAttribute('data-vis')).toBe(JSON.stringify(roomVisibility));
    expect(found.getAttribute('data-doors')).toBe(JSON.stringify(doorStatus));
    const gm = await mount({ dev3d: true, isGM: true });
    expect(surface(gm)[0].getAttribute('data-is-gm')).toBe('true');
  });

  it('keeps the 2D map when the switch is on and the map has zero decks and no glb', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.map.current_deck.rooms = [];
        d.map.current_deck.doors = [];
      }),
    });
    expect(surface(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it('falls back to the 2D map when the map has a deck with rooms but no usable centre (dev switch on, no glb)', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.model_settings.grid_center = null;
      }),
    });
    expect(surface(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
    expect(view.querySelector('canvas')).toBeNull();
  });

  it('keeps a glb map on the 3D surface when there is no usable centre (a glb map needs no centre)', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        withGlb(d);
        d.model_settings.grid_center = null;
      }),
    });
    const found = surface(view);
    expect(found).toHaveLength(1);
    expect(found[0].getAttribute('data-url')).toBe(GLB);
  });

  it('leaves a stamped rotation fault with no usable centre to the 2D map, which owns the refusal', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.model_settings.grid_center = null;
        d.map.current_deck.rotation_structure_fault = true;
      }),
    });
    expect(surface(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  // Phase 39 plan 12 (deliberate change to a Phase 38 rule, plan 15's surface rule): a deck with rooms and a centre
  // keeps the 3D surface with nothing revealed, so the empty state is reachable and the last room's fall can play.
  it('keeps the 3D surface when nothing is revealed and there is no hull: the empty state, not the 2D map', async () => {
    const view = await mount({ dev3d: true, roomVisibility: HIDDEN });
    expect(surface(view)).toHaveLength(1);
    expect(flat(view)).toBeNull();
    expect(surface(view)[0].getAttribute('data-has-encounter')).toBe('true');
  });

  it('keeps the 3D surface when nothing revealed but the map has a hull shell (GEN-04)', async () => {
    const view = await mount({
      dev3d: true,
      roomVisibility: HIDDEN,
      locationData: payload((d) => {
        d.map.manifest.hull = { polygon: [[-1, -1], [20, -1], [20, 12], [-1, 12]] };
      }),
    });
    expect(surface(view)).toHaveLength(1);
    expect(flat(view)).toBeNull();
  });

  it('stays on the 3D surface once one room is revealed after nothing revealed (no flip to the 2D map)', async () => {
    const view = await mount({ dev3d: true, roomVisibility: { ...HIDDEN, med_station: true } });
    expect(surface(view)).toHaveLength(1);
    expect(flat(view)).toBeNull();
  });

  it('builds the ship from the payload only: current deck plus revealed adjacent decks, shells from deck_hulls', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.map.adjacent_decks = [
          { id: 'upper', level: 2, rotation: 0, rooms: [{ id: 'u1', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }] },
        ];
        d.map.deck_hulls = [
          { id: 'main', level: 1, rotation: 0 },
          { id: 'upper', level: 2, rotation: 0 },
          { id: 'sealed', level: 3, rotation: 0 },
        ];
      }),
    });
    const found = surface(view)[0];
    expect(found.getAttribute('data-input-decks')).toBe('main,upper');
    expect(found.getAttribute('data-hull-decks')).toBe('main,upper,sealed');
    expect(fetchSpy.mock.calls.map((call) => String((call as unknown[])[0]))).toEqual(['/api/star-map/']);
  });

  it.each(['rotation_structure_fault', 'door_structure_fault'])(
    'hands a stamped %s to the 3D surface, which refuses it (D-12, D-17)',
    async (flag) => {
      const view = await mount({
        dev3d: true,
        locationData: payload((d) => {
          d.map.current_deck[flag] = true;
        }),
      });
      const found = surface(view);
      expect(found).toHaveLength(1);
      const faults = JSON.parse(found[0].getAttribute('data-faults') ?? '{}');
      expect(flag === 'rotation_structure_fault' ? faults.rotation : faults.door).toBe(true);
    },
  );

  describe('the encounter surface props (Phase 39 plan 12)', () => {
    const withPoi = (d: Json) => {
      d.map.current_deck.poi = [
        { id: 'pod', type: 'objective', room: 'command_center', icon: 'pod', position: { x: 2, y: 2 }, name: 'Pod' },
      ];
      d.map.adjacent_decks = [
        {
          id: 'upper',
          level: 2,
          rotation: 0,
          rooms: [{ id: 'u1', rects: [{ x: 0, y: 0, w: 2, h: 2 }] }],
          poi: [{ id: 'far', type: 'objective', room: 'u1', icon: 'pod', position: { x: 1, y: 1 }, name: 'Far' }],
        },
      ];
    };

    it('forwards the wire projection and rotation offset, the active deck id and the vents flag', async () => {
      const view = await mount({
        dev3d: true,
        currentDeckId: 'main',
        ventsVisible: true,
        viewOrientation: { projection: 'iso', rotationOffset: 90 },
      });
      const found = surface(view)[0];
      expect(found.getAttribute('data-projection')).toBe('iso');
      expect(found.getAttribute('data-offset')).toBe('90');
      expect(found.getAttribute('data-active-deck')).toBe('main');
      expect(found.getAttribute('data-vents')).toBe('true');
      expect(found.getAttribute('data-map')).toBe('base_alpha');
    });

    it('falls back to the default orientation and vents off when the wire has none', async () => {
      const found = surface(await mount({ dev3d: true }))[0];
      expect(found.getAttribute('data-projection')).toBe('top-down');
      expect(found.getAttribute('data-offset')).toBe('0');
      expect(found.getAttribute('data-vents')).toBe('false');
    });

    it('builds the overlay input from current_deck only: another deck POI never reaches it', async () => {
      const found = surface(await mount({ dev3d: true, currentDeckId: 'main', locationData: payload(withPoi) }))[0];
      expect(found.getAttribute('data-overlay-deck')).toBe('main');
      expect(found.getAttribute('data-overlay-poi')).toBe('pod');
    });

    it('passes no GM callback, for a player or for a GM-flagged view (T-39-26)', async () => {
      for (const isGM of [false, true]) {
        const found = surface(await mount({ dev3d: true, isGM }))[0];
        const keys = (found.getAttribute('data-encounter-keys') ?? '').split(',');
        for (const name of ['onDoorStatusChange', 'onVentsToggle', 'onProjectionChange', 'onRotate', 'onRoomToggle']) {
          expect(keys).not.toContain(name);
        }
      }
    });

    it('does not flicker the surface choice on a fresh payload object with the same content', async () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mounted.push({ root, container });
      const render = (locationData: View['locationData']) =>
        act(async () => root.render(<EncounterView locationSlug="base_alpha" locationType="base" locationData={locationData} dev3d />));
      await render(payload());
      await render(payload());
      expect(surface(container)).toHaveLength(1);
      expect(flat(container)).toBeNull();
    });
  });

  describe('the token surface (Phase 40 plan 09, D-05, D-16)', () => {
    interface Surface {
      tokens: TokenState;
      onMove?: unknown;
      onPlace?: unknown;
      onRemove?: unknown;
      onStatusToggle?: unknown;
      armed?: unknown;
      onDisarm?: unknown;
    }
    const tokenSurface = () => {
      const enc = h.encounters[h.encounters.length - 1] as { tokens?: Surface } | null;
      return enc?.tokens;
    };
    const tok = (x: number): TokenState => ({
      p1: { type: 'player', x, y: 1, name: 'P1', status: [], image_url: '', room_id: 'command_center' },
    });
    const onMove = () => {};
    const rerender = async (props: Partial<View>) => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mounted.push({ root, container });
      const draw = (extra: Partial<View>) =>
        act(async () =>
          root.render(<EncounterView locationSlug="base_alpha" locationType="base" locationData={payload()} dev3d {...extra} />),
        );
      await draw(props);
      return draw;
    };

    it('Test 4: passes the live tokens and only onMove for a player', async () => {
      await mount({ dev3d: true, tokens: tok(1), onTokenMove: onMove });
      const found = tokenSurface();
      expect(found?.tokens).toEqual(tok(1));
      expect(found?.onMove).toBe(onMove);
      expect(Object.keys(found ?? {}).sort()).toEqual(['onMove', 'tokens']);
    });

    it('Test 4: passes no token surface without a tokens prop', async () => {
      await mount({ dev3d: true, onTokenMove: onMove });
      expect(tokenSurface()).toBeUndefined();
    });

    it('Test 4: a new tokens value is passed through on re-render and an equal one keeps its surface', async () => {
      const first = tok(1);
      const draw = await rerender({ tokens: first, onTokenMove: onMove });
      const before = tokenSurface();
      await draw({ tokens: first, onTokenMove: onMove });
      expect(tokenSurface()).toBe(before);
      const next = tok(4);
      await draw({ tokens: next, onTokenMove: onMove });
      expect(tokenSurface()?.tokens).toBe(next);
    });

    it('Test 5: a player never gets remove, status, place or an armed token, even when the caller supplies them', async () => {
      await mount({
        dev3d: true,
        isGM: false,
        tokens: tok(1),
        onTokenMove: onMove,
        onTokenRemove: () => {},
        onTokenStatusToggle: () => {},
      });
      const found = tokenSurface();
      expect(found?.onRemove).toBeUndefined();
      expect(found?.onStatusToggle).toBeUndefined();
      expect(found?.onPlace).toBeUndefined();
      expect(found?.armed).toBeUndefined();
      expect(found?.onDisarm).toBeUndefined();
    });

    it('Test 5: a GM-flagged view gets remove and status but still never place or armed', async () => {
      await mount({
        dev3d: true,
        isGM: true,
        tokens: tok(1),
        onTokenMove: onMove,
        onTokenRemove: () => {},
        onTokenStatusToggle: () => {},
      });
      const found = tokenSurface();
      expect(typeof found?.onRemove).toBe('function');
      expect(typeof found?.onStatusToggle).toBe('function');
      expect(found?.onPlace).toBeUndefined();
      expect(found?.armed).toBeUndefined();
    });
  });

  describe('a malformed room polygon (WR-05)', () => {
    const malformed = (d: Json) => {
      d.map.current_deck.rooms[0].polygon = [1, 2];
    };

    it('keeps the 2D map and does not throw with the switch on', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const view = await mount({ dev3d: true, locationData: payload(malformed) });
        expect(flat(view)).not.toBeNull();
        expect(surface(view)).toHaveLength(0);
      } finally {
        spy.mockRestore();
      }
    });

    it('never builds the scene model with the switch off', async () => {
      const view = await mount({ dev3d: false, locationData: payload(malformed) });
      expect(flat(view)).not.toBeNull();
      expect(surface(view)).toHaveLength(0);
      expect(h.builds.count).toBe(0);
    });
  });
});

describe('player EncounterView shaft stubs (Phase 40 plan 11, D-11, D-17, T-40-35, T-40-36)', () => {
  const withShafts = (d: Json) => {
    d.map.current_deck.poi = [
      { id: 'ladder-main', type: 'objective', room: 'command_center', position: { x: 5, y: 5 }, name: 'Ladder', icon: 'ladder', shaft: 'S1' },
    ];
    d.map.adjacent_decks = [
      { id: 'deck_up', name: 'Upper Deck - Crew', level: 2, rooms: [], poi: [{ shaft: 'S1', icon: 'ladder', position: { x: 5, y: 5 } }] },
    ];
    d.map.shaft_sizes = { S1: { w: 2, h: 2 } };
    d.map.hidden_shaft_stops = [{ shaft: 'S1', icon: 'ladder', position: { x: 9, y: 9 } }];
  };

  it('Test 3: passes the payload shaft input with no jump callback, for a player and for a GM-flagged view', async () => {
    for (const isGM of [false, true]) {
      const found = surface(await mount({ dev3d: true, isGM, currentDeckId: 'main', locationData: payload(withShafts) }))[0];
      expect(found.getAttribute('data-shaft-active')).toBe('main');
      expect(found.getAttribute('data-shaft-decks')).toBe('main,deck_up');
      expect(found.getAttribute('data-shaft-keys')).toBe('input');
    }
  });

  it('Test 4: names only the current and adjacent decks and never carries the hidden shaft stops', async () => {
    const found = surface(await mount({ dev3d: true, currentDeckId: 'main', locationData: payload(withShafts) }))[0];
    expect(JSON.parse(found.getAttribute('data-shaft-names') ?? 'null')).toEqual({ main: 'Main Level', deck_up: 'Upper Deck - Crew' });
    expect(found.getAttribute('data-shaft-hidden')).toBe('false');
  });

  it('Test 4: a payload without shaft fields gives the current deck alone', async () => {
    const found = surface(await mount({ dev3d: true, currentDeckId: 'main' }))[0];
    expect(found.getAttribute('data-shaft-decks')).toBe('main');
  });

  it('gives no shafts when the payload deck is not the deck the view shows', async () => {
    const found = surface(await mount({ dev3d: true, currentDeckId: 'elsewhere', locationData: payload(withShafts) }))[0];
    expect(found.getAttribute('data-shaft-decks')).toBeNull();
  });
});
