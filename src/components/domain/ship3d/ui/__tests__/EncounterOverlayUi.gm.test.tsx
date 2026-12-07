// EncounterOverlayUi on the GM surface (Phase 39 plan 13, VIEW-01, VIEW-02, VIEW-04, DET-04, D-02, D-14, T-39-26).
// The player-side assertions live in EncounterOverlayUi.test.tsx; this file proves the GM paths call the right
// existing callbacks with the right arguments, using the real ViewControls, DoorMenu and selection store.
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import { DOOR_STATUSES } from '@/types/encounterMap';
import { EncounterOverlayUi } from '../EncounterOverlayUi';
import { createSelectionStore, type SelectionStore } from '../selectionStore';
import { DOOR_MENU_ROW_HEIGHT_PX } from '../DoorMenu';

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
        poiAnchors={[]}
        doors={[{ id: 'd1', status: 'CLOSED' }]}
        emptyState={false}
        projection="top-down"
        onReset={() => {}}
        {...props}
      />,
    );
  });
  return container;
}

const byLabel = (c: HTMLElement, label: string) =>
  c.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement | null;
const byText = (c: HTMLElement, text: string) =>
  Array.from(c.querySelectorAll('button')).find((b) => b.textContent === text) as HTMLButtonElement | undefined;

async function selectDoor(store: SelectionStore) {
  await act(async () => {
    store.select({ kind: 'door', id: 'd1' });
    store.setAnchorScreen({ x: 200, y: 300, visible: true });
  });
}

describe('EncounterOverlayUi GM: the door menu (Test 1)', () => {
  it('mounts SET DOOR STATUS with one 44 px row per status and sends the clicked status once, then clears the selection', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onDoorStatusChange = vi.fn();
    const c = await mount(store, { onDoorStatusChange });
    await selectDoor(store);
    const menu = c.querySelector('[data-door-menu]');
    expect(menu).not.toBeNull();
    expect(menu?.textContent).toContain('SET DOOR STATUS');
    const rows = Array.from(c.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    expect(rows.map((r) => r.textContent)).toEqual([...DOOR_STATUSES]);
    expect(DOOR_STATUSES).toHaveLength(5);
    for (const row of rows) expect(row.style.minHeight).toBe(`${DOOR_MENU_ROW_HEIGHT_PX}px`);
    expect(DOOR_MENU_ROW_HEIGHT_PX).toBe(44);

    await act(async () => rows.find((r) => r.textContent === 'LOCKED')!.click());
    expect(onDoorStatusChange).toHaveBeenCalledTimes(1);
    expect(onDoorStatusChange).toHaveBeenCalledWith('d1', 'LOCKED');
    expect(store.getSnapshot().selection).toBeNull();
    expect(c.querySelector('[data-door-menu]')).toBeNull();
  });

  it('renders no menu without onDoorStatusChange even when the store accepts the selection', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const c = await mount(store);
    await selectDoor(store);
    expect(c.querySelector('[data-door-menu]')).toBeNull();
  });
});

describe('EncounterOverlayUi GM: VENTS (Test 2)', () => {
  it('sends the negation of the live ventsVisible', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onVentsToggle = vi.fn();
    const c = await mount(store, { onVentsToggle, ventsVisible: false });
    expect(byText(c, 'VENTS')?.getAttribute('aria-pressed')).toBe('false');
    await act(async () => byText(c, 'VENTS')!.click());
    expect(onVentsToggle).toHaveBeenLastCalledWith(true);
  });

  it('sends false when vents are visible and reports pressed', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onVentsToggle = vi.fn();
    const c = await mount(store, { onVentsToggle, ventsVisible: true });
    expect(byText(c, 'VENTS')?.getAttribute('aria-pressed')).toBe('true');
    await act(async () => byText(c, 'VENTS')!.click());
    expect(onVentsToggle).toHaveBeenLastCalledWith(false);
  });
});

describe('EncounterOverlayUi GM: rotate, camera and RESET VIEW (Test 3)', () => {
  it('rotates by -90 and 90', async () => {
    const onRotate = vi.fn();
    const c = await mount(createSelectionStore({ doorsAllowed: true }), { onRotate });
    await act(async () => byLabel(c, 'Rotate map counter-clockwise')!.click());
    await act(async () => byLabel(c, 'Rotate map clockwise')!.click());
    expect(onRotate.mock.calls).toEqual([[-90], [90]]);
  });

  it('switches the camera to iso from top-down and to top-down from iso (orbit is iso, D-01)', async () => {
    const onProjectionChange = vi.fn();
    const store = createSelectionStore({ doorsAllowed: true });
    const down = await mount(store, { onProjectionChange, projection: 'top-down' });
    await act(async () => byLabel(down, 'Toggle map camera between top-down and orbit')!.click());
    expect(onProjectionChange).toHaveBeenLastCalledWith('iso');
    const orbit = await mount(store, { onProjectionChange, projection: 'iso' });
    await act(async () => byLabel(orbit, 'Toggle map camera between top-down and orbit')!.click());
    expect(onProjectionChange).toHaveBeenLastCalledWith('top-down');
  });

  it('shows RESET VIEW only when the pose diverged and calls onReset', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onReset = vi.fn();
    const c = await mount(store, { onReset, onRotate: () => {} });
    expect(byText(c, 'RESET VIEW')).toBeUndefined();
    await act(async () => store.setDiverged(true));
    await act(async () => byText(c, 'RESET VIEW')!.click());
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});

describe('EncounterOverlayUi: the player rendering carries none of the GM controls (Test 4)', () => {
  it('renders no GM button and no door menu even when a door selection is attempted', async () => {
    const store = createSelectionStore({ doorsAllowed: false });
    const c = await mount(store);
    await selectDoor(store);
    expect(c.querySelectorAll('button')).toHaveLength(0);
    expect(c.querySelector('[data-door-menu]')).toBeNull();
    expect(store.getSnapshot().selection).toBeNull();
  });
});
