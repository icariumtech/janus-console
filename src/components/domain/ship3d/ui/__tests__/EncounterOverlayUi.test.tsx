// EncounterOverlayUi (Phase 39 plan 15, VIEW-01 to VIEW-05, T-39-32).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import type { PoiData, TokenData, TokenStatus } from '@/types/encounterMap';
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

// ---- Phase 40 plan 07: token card, placement hint, CANCEL PLACE, empty-state line -------------------------

const TOKEN: TokenData = {
  type: 'npc',
  x: 2,
  y: 3,
  name: 'Dr. Hale',
  status: ['wounded'],
  image_url: '',
  room_id: 'r1',
};

const lookup = (id: string): TokenData | undefined => (id === 't1' ? TOKEN : undefined);

async function selectToken(store: SelectionStore, id = 't1') {
  await act(async () => {
    store.select({ kind: 'token', id });
    store.setAnchorScreen({ x: 200, y: 300, visible: true });
  });
}

describe('EncounterOverlayUi token card', () => {
  it('renders a token card for a token selection with a lookup and none without one', async () => {
    const withLookup = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    const c = await mount(withLookup, { tokenLookup: lookup });
    await selectToken(withLookup);
    expect(c.querySelector('[data-token-name]')?.textContent).toBe('Dr. Hale');

    const without = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    const c2 = await mount(without);
    await selectToken(without);
    expect(c2.querySelector('[data-token-card]')).toBeNull();
  });

  it('is read-only without the token callbacks and editable with both', async () => {
    const readOnly = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    const c = await mount(readOnly, { tokenLookup: lookup });
    await selectToken(readOnly);
    expect(c.querySelector('[data-token-card]')).not.toBeNull();
    expect(c.querySelectorAll('button').length).toBe(0);

    // One callback alone is not enough: no half-editable card.
    const half = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    const ch = await mount(half, { tokenLookup: lookup, onTokenRemove: () => {} });
    await selectToken(half);
    expect(ch.querySelectorAll('button').length).toBe(0);
  });

  it('sends a status toggle and a confirmed remove, then closes the card', async () => {
    const store = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    const onTokenStatusToggle = vi.fn<(id: string, status: TokenStatus) => void>();
    const onTokenRemove = vi.fn();
    const c = await mount(store, { tokenLookup: lookup, onTokenStatusToggle, onTokenRemove });
    await selectToken(store);
    expect(c.querySelectorAll('[data-token-status-row]').length).toBe(4);
    await act(async () => (c.querySelector('[data-token-status-row="dead"]') as HTMLElement).click());
    expect(onTokenStatusToggle).toHaveBeenCalledWith('t1', 'dead');

    const remove = c.querySelector('[data-token-remove]') as HTMLElement;
    await act(async () => remove.click());
    expect(onTokenRemove).not.toHaveBeenCalled();
    await act(async () => (c.querySelector('[data-token-remove]') as HTMLElement).click());
    expect(onTokenRemove).toHaveBeenCalledTimes(1);
    expect(onTokenRemove).toHaveBeenCalledWith('t1');
    expect(store.getSnapshot().selection).toBeNull();
    expect(c.querySelector('[data-token-card]')).toBeNull();
  });

  it('closes a card whose token the lookup no longer returns', async () => {
    const store = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    await mount(store, { tokenLookup: lookup });
    await selectToken(store, 'gone');
    expect(store.getSnapshot().selection).toBeNull();

    let present = true;
    const store2 = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    const c = await mount(store2, { tokenLookup: (id) => (present ? lookup(id) : undefined) });
    await selectToken(store2);
    expect(c.querySelector('[data-token-card]')).not.toBeNull();
    present = false;
    await act(async () => store2.setAnchorScreen({ x: 210, y: 300, visible: true }));
    expect(store2.getSnapshot().selection).toBeNull();
  });

  it('keeps one card open: a token selection replaces an open POI card', async () => {
    const store = createSelectionStore({ doorsAllowed: false, tokensAllowed: true });
    const c = await mount(store, { tokenLookup: lookup });
    await act(async () => {
      store.select({ kind: 'poi', id: 'p1' });
      store.setAnchorScreen({ x: 200, y: 300, visible: true });
    });
    expect(c.querySelector('[data-poi-card]')).not.toBeNull();
    await selectToken(store);
    expect(c.querySelector('[data-poi-card]')).toBeNull();
    expect(c.querySelector('[data-token-card]')).not.toBeNull();
  });
});

describe('EncounterOverlayUi placement hint and empty state', () => {
  const armed = { type: 'npc' as const, name: 'Dr. Hale', imageUrl: '' };

  it('shows the hint and a 44px CANCEL PLACE after VENTS only while armed', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onCancel = vi.fn();
    const c = await mount(store, { onVentsToggle: () => {}, placement: { armed, onCancel } });
    const hint = c.querySelector('[data-placement-hint]') as HTMLElement;
    expect(hint.textContent).toBe('TAP A ROOM TO PLACE DR. HALE');
    expect(hint.style.bottom).toBe('64px');
    expect(parseFloat(hint.style.fontSize)).toBe(12);
    expect(buttons(c)).toEqual(['VENTS', 'CANCEL PLACE']);
    const btn = Array.from(c.querySelectorAll('button')).find((b) => b.textContent === 'CANCEL PLACE')!;
    expect(parseFloat(btn.style.minHeight)).toBeGreaterThanOrEqual(44);
    await act(async () => btn.click());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows neither the hint nor CANCEL PLACE when nothing is armed', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const c = await mount(store, { placement: { armed: null, onCancel: () => {} } });
    expect(c.querySelector('[data-placement-hint]')).toBeNull();
    expect(buttons(c)).toEqual([]);
  });

  it('cancels placement on Escape only while armed', async () => {
    const store = createSelectionStore({ doorsAllowed: true });
    const onCancel = vi.fn();
    await mount(store, { placement: { armed, onCancel } });
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    const idle = vi.fn();
    await mount(createSelectionStore({ doorsAllowed: true }), { placement: { armed: null, onCancel: idle } });
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(idle).not.toHaveBeenCalled();
  });

  it('shows the empty-state line only when given a string and not armed', async () => {
    const line = 'NO TOKENS ON THIS DECK. ADD ONE FROM THE TOKEN PALETTE';
    const c = await mount(createSelectionStore({ doorsAllowed: true }), { emptyLine: line });
    const el = c.querySelector('[data-empty-deck-line]') as HTMLElement;
    expect(el.textContent).toBe(line);
    expect(el.style.bottom).toBe('64px');

    const none = await mount(createSelectionStore({ doorsAllowed: true }), { emptyLine: null });
    expect(none.querySelector('[data-empty-deck-line]')).toBeNull();

    const both = await mount(createSelectionStore({ doorsAllowed: true }), {
      emptyLine: line,
      placement: { armed, onCancel: () => {} },
    });
    expect(both.querySelector('[data-empty-deck-line]')).toBeNull();
    expect(both.querySelector('[data-placement-hint]')).not.toBeNull();
  });

  it('renders none of the new pieces without the new props', async () => {
    const c = await mount(createSelectionStore({ doorsAllowed: true }));
    expect(c.querySelector('[data-placement-hint]')).toBeNull();
    expect(c.querySelector('[data-empty-deck-line]')).toBeNull();
    expect(c.querySelector('[data-token-card]')).toBeNull();
    expect(buttons(c)).toEqual([]);
  });
});

describe('EncounterOverlayUi caption (Phase 42 plan 07, UI-7)', () => {
  it('renders one non-interactive caption, 12 px, uppercase, inset 16 px top-left', async () => {
    const c = await mount(createSelectionStore({ doorsAllowed: false }), { caption: '3D PREVIEW' });
    const all = c.querySelectorAll('[data-editor-caption]');
    expect(all.length).toBe(1);
    const el = all[0] as HTMLElement;
    expect(el.textContent).toBe('3D PREVIEW');
    expect(el.style.fontSize).toBe('12px');
    expect(el.style.textTransform).toBe('uppercase');
    expect(el.style.pointerEvents).toBe('none');
    expect(el.style.position).toBe('absolute');
    expect(el.style.top).toBe('16px');
    expect(el.style.left).toBe('16px');
  });

  it('renders the caption text as text, never as markup (T-42-01)', async () => {
    const c = await mount(createSelectionStore({ doorsAllowed: false }), { caption: '<b>x</b>' });
    const el = c.querySelector('[data-editor-caption]') as HTMLElement;
    expect(el.textContent).toBe('<b>x</b>');
    expect(el.querySelector('b')).toBeNull();
  });

  it('renders no caption element without the prop or with an empty one', async () => {
    const none = await mount(createSelectionStore({ doorsAllowed: false }));
    expect(none.querySelector('[data-editor-caption]')).toBeNull();
    const empty = await mount(createSelectionStore({ doorsAllowed: false }), { caption: '' });
    expect(empty.querySelector('[data-editor-caption]')).toBeNull();
  });
});
