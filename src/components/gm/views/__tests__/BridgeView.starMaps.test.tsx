import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { GmBridgeMapPanel } from '../BridgeView';
import type { ActiveView, Location } from '@/types/gmConsole';

// Phase 41 plan 03 (D-01, D-02, UI-SPEC Star Map Canvases, OI-4): the GM MAP MIRROR holds one star-map canvas, the
// one for the active mode. The inactive maps are not mounted, never hidden. WebGL does not exist in jsdom, so the
// three maps are stubs that render a marker and record the props they receive.

const h = vi.hoisted(() => ({
  // Every prop set a map stub received, newest last, per map.
  props: { galaxy: [] as Record<string, unknown>[], system: [] as Record<string, unknown>[], orbit: [] as Record<string, unknown>[] },
}));

vi.mock('@/components/domain/maps/GalaxyMap', () => ({
  GalaxyMap: (props: Record<string, unknown>) => {
    h.props.galaxy.push(props);
    return <div data-testid="galaxy-map" />;
  },
}));
vi.mock('@/components/domain/maps/SystemMap', () => ({
  SystemMap: (props: Record<string, unknown>) => {
    h.props.system.push(props);
    return <div data-testid="system-map" />;
  },
}));
vi.mock('@/components/domain/maps/OrbitMap', () => ({
  OrbitMap: (props: Record<string, unknown>) => {
    h.props.orbit.push(props);
    return <div data-testid="orbit-map" />;
  },
}));

vi.mock('@/services/gmConsoleApi', () => ({ gmConsoleApi: {} }));
vi.mock('@/components/gm/JanusPanel', () => ({ JanusPanel: () => null }));
vi.mock('@/components/gm/panels/LocationTreePanel', () => ({ LocationTreePanel: () => null }));
vi.mock('@/components/gm/layout/ToolRail', () => ({ ToolRail: () => null, ToolRailButton: () => null }));
vi.mock('@/components/gm/layout/SlideOutPanel', () => ({ SlideOutPanel: () => null }));
vi.mock('@/components/domain/encounter/EncounterMapDisplay', () => ({ EncounterMapDisplay: () => null }));
vi.mock('react-markdown', () => ({ default: () => null }));
vi.mock('remark-gfm', () => ({ default: () => null }));

const SYSTEM_LOCATION: Location = {
  slug: 'sol',
  name: 'Sol',
  type: 'system',
  terminals: [],
  children: [{ slug: 'mars', name: 'Mars', type: 'planet', terminals: [], children: [] }],
};

function bridgeView(overrides: Partial<ActiveView> = {}): ActiveView {
  return {
    location_slug: 'sol',
    view_type: 'BRIDGE',
    view_slug: '',
    bridge_tab: 'map',
    bridge_map_mode: 'galaxy',
    ...overrides,
  } as ActiveView;
}

let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  h.props.galaxy.length = 0;
  h.props.system.length = 0;
  h.props.orbit.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(view: ActiveView | null) {
  await act(async () => {
    root.render(<GmBridgeMapPanel activeView={view} locations={[SYSTEM_LOCATION]} starMapData={null} />);
  });
}

// A comma-joined string keeps a failure to one line, which the TAP evidence classifier needs.
const mounted = () =>
  ['galaxy-map', 'system-map', 'orbit-map']
    .filter((id) => container.querySelector(`[data-testid="${id}"]`) !== null)
    .join(',');

describe('GM MAP MIRROR star maps', () => {
  it('mounts only the galaxy map in galaxy mode', async () => {
    await render(bridgeView({ bridge_map_mode: 'galaxy' }));
    expect(mounted()).toBe('galaxy-map');
  });

  it('mounts only the system map in system mode, the galaxy map is gone and not hidden', async () => {
    await render(bridgeView({ bridge_map_mode: 'galaxy' }));
    expect(mounted()).toBe('galaxy-map');
    await render(bridgeView({ bridge_map_mode: 'system', view_slug: 'sol' }));
    expect(mounted()).toBe('system-map');
  });

  it('mounts only the orbit map in orbit mode', async () => {
    await render(bridgeView({ bridge_map_mode: 'orbit', view_slug: 'mars' }));
    expect(mounted()).toBe('orbit-map');
  });

  it('never hides or pauses an active star map and puts no hidden class on the panel', async () => {
    for (const view of [
      bridgeView({ bridge_map_mode: 'galaxy' }),
      bridgeView({ bridge_map_mode: 'system', view_slug: 'sol' }),
      bridgeView({ bridge_map_mode: 'orbit', view_slug: 'mars' }),
    ]) {
      await render(view);
    }
    const all = [...h.props.galaxy, ...h.props.system, ...h.props.orbit];
    expect(all.length).toBeGreaterThan(0);
    expect(all.some((props) => props.hidden === true)).toBe(false);
    expect(all.some((props) => props.paused === true)).toBe(false);
    expect(container.querySelector('[class*="hidden"]')).toBeNull();
  });

  it('shows the placeholder and mounts no star map when the player is not on the BRIDGE map tab', async () => {
    await render(bridgeView({ bridge_tab: 'crew' }));
    expect(container.querySelector('.gm-bridge-map-panel--placeholder')).not.toBeNull();
    expect(mounted()).toBe('');
    await render(null);
    expect(container.querySelector('.gm-bridge-map-panel--placeholder')).not.toBeNull();
    expect(mounted()).toBe('');
  });
});
