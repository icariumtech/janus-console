// EncounterOverlayUi (Phase 39 plan 15, VIEW-01 to VIEW-05, T-39-32).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import type { PoiData } from '@/types/encounterMap';
import { EncounterOverlayUi } from '../EncounterOverlayUi';
import { createSelectionStore, type SelectionStore } from '../selectionStore';

const POI: PoiData = {
  id: 'p1',
  type: 'objective',
  room: 'r1',
  position: { x: 1, y: 1 },
  name: 'Cargo Manifest',
  icon: 'x',
  status: 'UNREAD',
  description: 'A dusty manifest.',
};

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

type Props = ComponentProps<typeof EncounterOverlayUi>;

async function mount(store: SelectionStore, props: Partial<Props> = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(
      <EncounterOverlayUi
        store={store}
        poiAnchors={[{ id: 'p1', poi: POI }]}
        doors={[{ id: 'd1', status: 'CLOSED' }]}
        emptyState={false}
        projection="iso"
        onReset={() => {}}
        {...props}
      />,
    );
  });
  return container;
}

const buttons = (c: HTMLElement) => Array.from(c.querySelectorAll('button')).map((b) => b.textContent);

describe('EncounterOverlayUi player (read-only)', () => {
  it('renders no button without callbacks and no divergence', async () => {
    const c = await mount(createSelectionStore({ doorsAllowed: false }));
    expect(c.querySelectorAll('button').length).toBe(0);
  });

  it('renders only RESET VIEW when diverged and calls onReset', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const onReset = vi.fn();
    const c = await mount(store, { onReset });
    await act(async () => store.setDiverged(true));
    expect(buttons(c)).toEqual(['RESET VIEW']);
    await act(async () => c.querySelector('button')!.click());
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('renders no door menu for a door selection attempted on a player store', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const c = await mount(store);
    await act(async () => {
      store.select({ kind: 'door', id: 'd1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    expect(c.querySelector('[data-door-menu]')).toBe(null);
  });

  it('renders no door menu even on a doors-allowed store without a status callback', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const c = await mount(store);
    await act(async () => {
      store.select({ kind: 'door', id: 'd1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    expect(c.querySelector('[data-door-menu]')).toBe(null);
  });
});

describe('EncounterOverlayUi GM controls', () => {
  it('mounts the controls only for the supplied callbacks and bridges VENTS', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onVentsToggle = vi.fn();
    const c = await mount(store, { onVentsToggle, ventsVisible: true });
    expect(buttons(c)).toEqual(['VENTS']);
    await act(async () => c.querySelector('button')!.click());
    expect(onVentsToggle).toHaveBeenCalledWith(false);
  });

  it('opens the door menu with the status from doorStatus first and sends a status', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onDoorStatusChange = vi.fn();
    const c = await mount(store, { onDoorStatusChange, doorStatus: { d1: 'LOCKED' } });
    await act(async () => {
      store.select({ kind: 'door', id: 'd1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    expect(c.querySelector('[data-door-menu]')).not.toBe(null);
    const row = Array.from(c.querySelectorAll('[role="menuitem"]')).find((b) => b.textContent === 'OPEN') as HTMLElement;
    await act(async () => row.click());
    expect(onDoorStatusChange).toHaveBeenCalledWith('d1', 'OPEN');
  });
});

describe('EncounterOverlayUi POI card', () => {
  it('shows the card for the selected POI at the anchor and removes it on select(null)', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const c = await mount(store);
    expect(c.querySelector('[data-poi-card]')).toBe(null);
    await act(async () => {
      store.select({ kind: 'poi', id: 'p1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    expect(c.querySelector('[data-poi-name]')?.textContent).toBe('Cargo Manifest');
    expect(c.querySelector('[data-poi-status]')?.textContent).toBe('UNREAD');
    expect(c.querySelector('[data-poi-description]')?.textContent).toBe('A dusty manifest.');
    await act(async () => store.select(null));
    expect(c.querySelector('[data-poi-card]')).toBe(null);
  });

  it('closes through the store on Escape', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    await mount(store);
    await act(async () => {
      store.select({ kind: 'poi', id: 'p1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(store.getSnapshot().selection).toBe(null);
  });

  it('clears the selection when the anchor leaves the viewport', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    await mount(store);
    await act(async () => {
      store.select({ kind: 'poi', id: 'p1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    await act(async () => store.setAnchorScreen({ x: 200, y: 300, visible: false }));
    expect(store.getSnapshot().selection).toBe(null);
  });

  it('renders nothing for a selected POI that is not in the lookup', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const c = await mount(store);
    await act(async () => {
      store.select({ kind: 'poi', id: 'gone' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    expect(c.querySelector('[data-poi-card]')).toBe(null);
  });
});

describe('EncounterOverlayUi empty state', () => {
  it('renders the heading and body at 16 and 14 px when emptyState is true', async () => {
    const c = await mount(createSelectionStore({ doorsAllowed: false }), { emptyState: true });
    const status = c.querySelector('[role="status"]') as HTMLElement;
    expect(status).not.toBe(null);
    const heading = status.querySelector('[data-empty-heading]') as HTMLElement;
    const body = status.querySelector('[data-empty-body]') as HTMLElement;
    expect(heading.textContent).toBe('NO SCHEMATIC REVEALED');
    expect(body.textContent).toBe('The GM has not revealed any rooms on this deck yet.');
    expect(getComputedStyle(heading).fontSize).toBe('16px');
    expect(getComputedStyle(heading).fontWeight).toBe('700');
    expect(getComputedStyle(body).fontSize).toBe('14px');
    expect(getComputedStyle(status).fontFamily).toContain('Cascadia Code');
    for (const el of [status, heading, body]) {
      expect(parseFloat(getComputedStyle(el).fontSize)).toBeGreaterThanOrEqual(12);
    }
  });

  it('renders neither line when emptyState is false', async () => {
    const c = await mount(createSelectionStore({ doorsAllowed: false }));
    expect(c.querySelector('[role="status"]')).toBe(null);
    expect(c.textContent).not.toContain('NO SCHEMATIC REVEALED');
  });
});

describe('EncounterOverlayUi container', () => {
  it('has pointer-events none and interactive children pointer-events auto', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const c = await mount(store);
    await act(async () => {
      store.select({ kind: 'poi', id: 'p1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    const container = c.querySelector('[data-encounter-overlay]') as HTMLElement;
    expect(container.style.pointerEvents).toBe('none');
    expect((c.querySelector('[data-poi-card]') as HTMLElement).style.pointerEvents).toBe('auto');
  });
});
