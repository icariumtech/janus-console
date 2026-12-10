// TokenCard (Phase 40 plan 07, D-07, TOKN-09, T-40-22, T-40-23, T-40-24).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import type { TokenData, TokenStatus } from '@/types/encounterMap';
import { TOKEN_COLORS } from '@/components/domain/encounter/tokenConstants';
import { buildCardModel, type CardModel } from '../../tokens/tokenCard';
import type { AnchorScreen } from '../selectionStore';
import { TokenCard } from '../TokenCard';

const VIEWPORT = { width: 1000, height: 700 };

const token = (over: Partial<TokenData> = {}): TokenData => ({
  type: 'npc',
  x: 1,
  y: 1,
  name: 'Dr. Hale',
  status: ['wounded'],
  image_url: '',
  room_id: 'r1',
  ...over,
});

const model = (over: { token?: Partial<TokenData>; canEdit?: boolean } = {}): CardModel =>
  buildCardModel({
    id: 't1',
    token: token(over.token),
    canEdit: over.canEdit ?? true,
    removeArmedAtMs: null,
    nowMs: 0,
  });

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  vi.useRealTimers();
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

interface MountProps {
  model?: CardModel;
  anchor?: AnchorScreen | null;
  onToggleStatus?: (status: TokenStatus) => void;
  onRemove?: () => void;
  onClose?: () => void;
}

async function mount(props: MountProps = {}): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(
      <TokenCard
        model={props.model ?? model()}
        anchor={props.anchor === undefined ? { x: 200, y: 300, visible: true } : props.anchor}
        viewport={VIEWPORT}
        onToggleStatus={props.onToggleStatus}
        onRemove={props.onRemove}
        onClose={props.onClose ?? (() => {})}
      />,
    );
  });
  return container;
}

const q = (c: HTMLElement, sel: string): HTMLElement => {
  const el = c.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};

function norm(color: string): string {
  const probe = document.createElement('div');
  probe.style.color = color;
  return probe.style.color;
}

const rows = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLButtonElement>('[data-token-status-row]'));
const removeRow = (c: HTMLElement) => c.querySelector<HTMLButtonElement>('[data-token-remove]');

describe('TokenCard content', () => {
  it('renders name, type and status lines as text, never as markup (T-40-22)', async () => {
    const c = await mount({
      model: model({ token: { name: '<img src=x onerror=alert(1)> & Co', status: ['wounded', 'dead'] } }),
    });
    expect(c.querySelector('img')).toBeNull();
    expect(q(c, '[data-token-name]').textContent).toBe('<img src=x onerror=alert(1)> & Co');
    expect(q(c, '[data-token-type]').textContent).toBe('NPC');
    const lines = Array.from(c.querySelectorAll('[data-token-status-line]')).map((l) => l.textContent);
    expect(lines).toEqual(['WOUNDED', 'DEAD']);
  });

  it('shows NO STATUS for a token with no status', async () => {
    const c = await mount({ model: model({ token: { status: [] }, canEdit: false }) });
    expect(q(c, '[data-token-status-line]').textContent).toBe('NO STATUS');
  });

  it('uses the type colour for a 1px solid border, chamfer clip and the card background', async () => {
    const c = await mount({ model: model({ token: { type: 'player' } }) });
    const card = q(c, '[data-token-card]');
    expect(card.style.borderColor).toBe(norm(TOKEN_COLORS.player));
    expect(card.style.borderStyle).toBe('solid');
    expect(card.style.borderWidth || card.style.border).toMatch(/1px/);
    expect(card.style.clipPath).toContain('polygon');
    expect(card.style.backgroundColor).toBe(norm('rgba(10, 10, 10, 0.97)'));
  });
});

describe('TokenCard sizes', () => {
  it('heading 16px bold, type and status 14px, rows at least 44px, 260px wide, 40% max height, Cascadia Code', async () => {
    const c = await mount({ onToggleStatus: () => {}, onRemove: () => {} });
    const card = q(c, '[data-token-card]');
    expect(getComputedStyle(q(c, '[data-token-name]')).fontSize).toBe('16px');
    expect(getComputedStyle(q(c, '[data-token-name]')).fontWeight).toBe('700');
    expect(getComputedStyle(q(c, '[data-token-type]')).fontSize).toBe('14px');
    expect(getComputedStyle(q(c, '[data-token-status-line]')).fontSize).toBe('14px');
    expect(card.style.width).toBe('260px');
    expect(card.style.maxHeight).toBe('280px');
    expect(card.style.overflowY).toBe('auto');
    expect(card.style.overflowX).toBe('hidden');
    expect(card.style.fontFamily).toContain('Cascadia Code');
    const all = [...rows(c), removeRow(c)!];
    expect(all.length).toBe(5);
    for (const row of all) expect(parseFloat(row.style.minHeight)).toBeGreaterThanOrEqual(44);
    expect(getComputedStyle(removeRow(c)!).fontWeight).toBe('700');
  });

  it('has no text under 12px', async () => {
    const c = await mount({ onToggleStatus: () => {}, onRemove: () => {} });
    const els = Array.from(c.querySelectorAll<HTMLElement>('*:not([data-chamfer-edge]):not([data-chamfer-edge] *)'));
    for (const el of els) expect(parseFloat(getComputedStyle(el).fontSize)).toBeGreaterThanOrEqual(12);
  });
});

describe('TokenCard GM controls', () => {
  it('renders four status rows and calls onToggleStatus with the row status', async () => {
    const onToggleStatus = vi.fn();
    const c = await mount({ onToggleStatus, onRemove: () => {} });
    expect(rows(c).map((r) => r.textContent?.replace(/[^A-Z]/g, ''))).toEqual(['WOUNDED', 'DEAD', 'PANICKED', 'STUNNED']);
    await act(async () => rows(c)[2].click());
    expect(onToggleStatus).toHaveBeenCalledWith('panicked');
  });

  it('fills an active row with its status colour and dark text', async () => {
    const c = await mount({ onToggleStatus: () => {}, onRemove: () => {} });
    const [wounded, dead] = rows(c);
    expect(wounded.style.backgroundColor).toBe(norm('#8b5555'));
    expect(wounded.style.color).toBe(norm('#0a0a0a'));
    expect(wounded.getAttribute('aria-pressed')).toBe('true');
    expect(dead.style.backgroundColor).not.toBe(norm('#8b5555'));
    expect(dead.style.color).toBe(norm('#7ab8b8'));
    expect(dead.getAttribute('aria-pressed')).toBe('false');
  });

  it('REMOVE TOKEN arms on one press and removes once on a second press inside 3 s', async () => {
    const onRemove = vi.fn();
    const c = await mount({ onToggleStatus: () => {}, onRemove });
    expect(removeRow(c)!.textContent).toBe('REMOVE TOKEN');
    await act(async () => removeRow(c)!.click());
    expect(removeRow(c)!.textContent).toBe('CONFIRM REMOVE');
    expect(removeRow(c)!.style.backgroundColor).toBe(norm('#8b5555'));
    expect(onRemove).not.toHaveBeenCalled();
    await act(async () => removeRow(c)!.click());
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('reverts CONFIRM REMOVE to REMOVE TOKEN after 3 s without calling onRemove', async () => {
    vi.useFakeTimers();
    const onRemove = vi.fn();
    const c = await mount({ onToggleStatus: () => {}, onRemove });
    await act(async () => removeRow(c)!.click());
    expect(removeRow(c)!.textContent).toBe('CONFIRM REMOVE');
    await act(async () => {
      vi.advanceTimersByTime(2999);
    });
    expect(removeRow(c)!.textContent).toBe('CONFIRM REMOVE');
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(removeRow(c)!.textContent).toBe('REMOVE TOKEN');
    expect(onRemove).not.toHaveBeenCalled();
    // A press after the revert arms again instead of removing.
    await act(async () => removeRow(c)!.click());
    expect(onRemove).not.toHaveBeenCalled();
    expect(removeRow(c)!.textContent).toBe('CONFIRM REMOVE');
  });
});

describe('TokenCard read-only (T-40-23)', () => {
  it('renders no button and no remove row for a read-only model', async () => {
    const c = await mount({ model: model({ canEdit: false }) });
    expect(c.querySelectorAll('button').length).toBe(0);
    expect(removeRow(c)).toBeNull();
  });

  it('renders no control even for an editable model when no callback is supplied', async () => {
    const c = await mount();
    expect(c.querySelectorAll('button').length).toBe(0);
  });
});

describe('TokenCard placement and closing', () => {
  it('closes on Escape', async () => {
    const onClose = vi.fn();
    await mount({ onClose });
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the anchor is not visible and renders nothing for a null anchor', async () => {
    const onClose = vi.fn();
    const hidden = await mount({ onClose, anchor: { x: 200, y: 300, visible: false } });
    expect(hidden.querySelector('[data-token-card]')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    const none = await mount({ anchor: null });
    expect(none.querySelector('[data-token-card]')).toBeNull();
  });

  it('flips left of an anchor near the right edge and stays 16px inside the viewport', async () => {
    const c = await mount({ anchor: { x: 900, y: 300, visible: true } });
    const card = q(c, '[data-token-card]');
    const left = parseFloat(card.style.left);
    const top = parseFloat(card.style.top);
    expect(left).toBeLessThan(900);
    expect(left).toBeGreaterThanOrEqual(16);
    expect(left + parseFloat(card.style.width)).toBeLessThanOrEqual(1000 - 16);
    expect(top).toBeGreaterThanOrEqual(16);
  });
});
