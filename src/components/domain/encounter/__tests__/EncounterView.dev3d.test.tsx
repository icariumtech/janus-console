import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps, type ReactNode } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { EncounterView } from '../EncounterView';

// Phase 38 plan 06: the dev-gated generated-ship branch of the player EncounterView (D-07, D-08). WebGL does not
// exist in jsdom, so the shared canvas and the generated ship are mocked; the 2D map and the legacy glb view are
// replaced by markers so the test sees only which branch rendered.

vi.mock('../../hologram/HologramCanvas', () => ({
  HologramCanvas: ({ label, resetKey, children }: { label?: string; resetKey: string; children?: ReactNode }) => (
    <div data-testid="holo-canvas" data-label={label} data-reset={resetKey}>
      {children}
    </div>
  ),
}));
vi.mock('../../ship3d/GeneratedShip', () => ({
  GeneratedShip: () => <div data-testid="generated-ship" />,
}));
vi.mock('../EncounterMapDisplay', () => ({
  EncounterMapDisplay: () => <div data-testid="map-2d" />,
}));
vi.mock('../../hologram/ShipHologramView', () => ({
  ShipHologramView: () => <div data-testid="glb-hologram" />,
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

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('fetch', () => Promise.resolve({ json: () => Promise.resolve(null) }));
});

afterEach(async () => {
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

const canvases = (c: HTMLElement) => c.querySelectorAll('[data-testid="holo-canvas"]');
const flat = (c: HTMLElement) => c.querySelector('[data-testid="map-2d"]');

describe('EncounterView dev3d branch', () => {
  it('shows the 2D map and mounts no canvas with the dev switch off', async () => {
    const view = await mount({ dev3d: false });
    expect(canvases(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it('mounts the shared canvas once, captioned, and hides the 2D map with the switch on', async () => {
    const view = await mount({ dev3d: true });
    const found = canvases(view);
    expect(found).toHaveLength(1);
    expect(found[0].getAttribute('data-label')).toBe(`${NAME} · 3D PREVIEW (DEV)`);
    expect(view.querySelector('[data-testid="generated-ship"]')).not.toBeNull();
    expect(flat(view)).toBeNull();
  });

  it('never mounts a canvas for a map with no deck content', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.map.current_deck.rooms = [];
        d.map.current_deck.doors = [];
      }),
    });
    expect(canvases(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it('never mounts a canvas without a ship centre', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.model_settings.grid_center = null;
      }),
    });
    expect(canvases(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it.each(['rotation_structure_fault', 'door_structure_fault'])('never mounts a canvas when %s is stamped', async (flag) => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.map.current_deck[flag] = true;
      }),
    });
    expect(canvases(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });

  it('leaves a map with a model_url to the legacy glb branch', async () => {
    const view = await mount({
      dev3d: true,
      locationData: payload((d) => {
        d.model_url = '/models/base_alpha.glb';
      }),
    });
    expect(canvases(view)).toHaveLength(0);
    expect(flat(view)).not.toBeNull();
  });
});
