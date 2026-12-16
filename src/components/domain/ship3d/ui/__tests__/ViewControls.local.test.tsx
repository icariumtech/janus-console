/**
 * ViewControls and EncounterOverlayUi local flags (Phase 41 plan 04, D-05, D-06, UI-SPEC): a local camera-mode
 * control drops the (players follow) note, and RESET VIEW can be driven by a local divergence.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, type ComponentProps } from 'react';
import { EncounterOverlayUi } from '../EncounterOverlayUi';
import { createSelectionStore } from '../selectionStore';
import { ViewControls } from '../ViewControls';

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

async function mountNode(node: React.ReactNode): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(node));
  return container;
}

const buttons = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLButtonElement>('button'));
const byLabel = (c: HTMLElement, label: string) => buttons(c).find((b) => b.getAttribute('aria-label') === label);
const byText = (c: HTMLElement, text: string) => buttons(c).find((b) => b.textContent === text);
const TOGGLE = 'Toggle map camera between top-down and orbit';

describe('ViewControls local flag', () => {
  it('keeps the (players follow) note without the flag', async () => {
    const c = await mountNode(<ViewControls projection="top-down" showReset={false} onProjectionChange={() => {}} />);
    const btn = byLabel(c, TOGGLE) as HTMLButtonElement;
    expect(btn.title).toBe('Switch map to orbit view (players follow)');
    expect(btn.getAttribute('aria-label')).toBe(TOGGLE);
  });

  it('drops the note when local, keeps the aria-label, and still calls onProjectionChange with the opposite', async () => {
    const onProjectionChange = vi.fn();
    const c = await mountNode(<ViewControls projection="top-down" showReset={false} local onProjectionChange={onProjectionChange} />);
    const btn = byLabel(c, TOGGLE) as HTMLButtonElement;
    expect(btn.title).toBe('Switch map to orbit view');
    expect(btn.title).not.toContain('players follow');
    expect(btn.getAttribute('aria-label')).toBe(TOGGLE);
    await act(async () => btn.click());
    expect(onProjectionChange).toHaveBeenCalledWith('iso');
    const iso = await mountNode(<ViewControls projection="iso" showReset={false} local onProjectionChange={onProjectionChange} />);
    const isoBtn = byLabel(iso, TOGGLE) as HTMLButtonElement;
    expect(isoBtn.title).toBe('Switch map to top-down view');
    await act(async () => isoBtn.click());
    expect(onProjectionChange).toHaveBeenLastCalledWith('top-down');
  });

  it('renders no rotate buttons when onRotate is absent', async () => {
    const c = await mountNode(<ViewControls projection="top-down" showReset={false} local onProjectionChange={() => {}} />);
    expect(byLabel(c, 'Rotate map clockwise')).toBeUndefined();
    expect(byLabel(c, 'Rotate map counter-clockwise')).toBeUndefined();
  });

  it('renders nothing without callbacks and without reset, and RESET VIEW with showReset', async () => {
    const none = await mountNode(<ViewControls projection="top-down" showReset={false} />);
    expect(buttons(none)).toHaveLength(0);
    const reset = await mountNode(<ViewControls projection="top-down" showReset onReset={() => {}} />);
    expect(buttons(reset).map((b) => b.textContent)).toEqual(['RESET VIEW']);
  });
});

type OverlayProps = ComponentProps<typeof EncounterOverlayUi>;

async function mountOverlay(props: Partial<OverlayProps> = {}) {
  const store = createSelectionStore({ doorsAllowed: false });
  const container = await mountNode(
    <EncounterOverlayUi store={store} poiAnchors={[]} doors={[]} projection="top-down" onReset={() => {}} {...props} />,
  );
  return { store, container };
}

describe('EncounterOverlayUi local divergence', () => {
  it('shows RESET VIEW for a local divergence while the store is not diverged, and calls onReset', async () => {
    const onReset = vi.fn();
    const { container } = await mountOverlay({ localMode: true, localDiverged: true, onReset, onProjectionChange: () => {} });
    const reset = byText(container, 'RESET VIEW') as HTMLButtonElement;
    expect(reset).toBeDefined();
    await act(async () => reset.click());
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('shows no RESET VIEW when neither the store nor the local pose diverged', async () => {
    const { container } = await mountOverlay({ localMode: true, localDiverged: false, onProjectionChange: () => {} });
    expect(byText(container, 'RESET VIEW')).toBeUndefined();
  });

  it('still shows RESET VIEW for the store divergence', async () => {
    const { store, container } = await mountOverlay({ localMode: true, localDiverged: false });
    await act(async () => store.setDiverged(true));
    expect(byText(container, 'RESET VIEW')).toBeDefined();
  });

  it('marks the camera-mode button local only with localMode', async () => {
    const local = await mountOverlay({ localMode: true, onProjectionChange: () => {} });
    expect((byLabel(local.container, TOGGLE) as HTMLButtonElement).title).not.toContain('players follow');
    const shared = await mountOverlay({ onProjectionChange: () => {} });
    expect((byLabel(shared.container, TOGGLE) as HTMLButtonElement).title).toContain('players follow');
  });
});
