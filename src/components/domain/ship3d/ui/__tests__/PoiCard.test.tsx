// PoiCard (Phase 39 plan 11, D-11, VIEW-05, VIEW-08, T-39-23).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import type { PoiData } from '@/types/encounterMap';
import { PoiCard } from '../PoiCard';

const VIEWPORT = { width: 1000, height: 700 };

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

async function mount(
  poi: PoiData,
  anchor = { x: 200, y: 300 },
  onClose: () => void = () => {},
  viewport = VIEWPORT,
): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(<PoiCard poi={poi} anchor={anchor} viewport={viewport} onClose={onClose} />);
  });
  return container;
}

const q = (c: HTMLElement, sel: string): HTMLElement => {
  const el = c.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};

/** Normalise a colour the way jsdom does, so hex constants compare with computed values. */
function norm(color: string): string {
  const probe = document.createElement('div');
  probe.style.color = color;
  return probe.style.color;
}

describe('PoiCard', () => {
  it('renders name 16px bold, status 14px, description 14px in DOM order as text', async () => {
    const c = await mount(POI);
    const name = q(c, '[data-poi-name]');
    const status = q(c, '[data-poi-status]');
    const desc = q(c, '[data-poi-description]');
    expect(getComputedStyle(name).fontSize).toBe('16px');
    expect(getComputedStyle(name).fontWeight).toBe('700');
    expect(getComputedStyle(status).fontSize).toBe('14px');
    expect(getComputedStyle(desc).fontSize).toBe('14px');
    expect(name.textContent).toBe('Cargo Manifest');
    expect(status.textContent).toBe('UNREAD');
    expect(desc.textContent).toBe('A dusty manifest.');
    const order = name.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(order).toBeTruthy();
    expect(status.compareDocumentPosition(desc) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders no description element and no placeholder without a description', async () => {
    const c = await mount({ ...POI, description: undefined });
    expect(c.querySelector('[data-poi-description]')).toBeNull();
    expect(c.textContent).not.toMatch(/no description|n\/a|undefined/i);
  });

  it('renders authored markup as inert text (T-39-23)', async () => {
    const c = await mount({
      ...POI,
      name: '<img src=x onerror=alert(1)>',
      description: '<script>x</script>',
    });
    expect(c.querySelector('img')).toBeNull();
    expect(c.querySelector('script')).toBeNull();
    expect(c.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(c.textContent).toContain('<script>x</script>');
  });

  it.each([
    ['hazard', COLORS.hazard],
    ['objective', COLORS.amber],
    ['item', COLORS.tealBright],
    ['npc', COLORS.teal],
  ] as const)('uses the %s border colour', async (type, color) => {
    const c = await mount({ ...POI, type });
    expect(q(c, '[data-poi-card]').style.borderColor).toBe(norm(color));
  });

  it('colours status hazard for hazard type and amber otherwise', async () => {
    const hazard = await mount({ ...POI, type: 'hazard' });
    expect(q(hazard, '[data-poi-status]').style.color).toBe(norm(COLORS.hazard));
    const other = await mount({ ...POI, type: 'item' });
    expect(q(other, '[data-poi-status]').style.color).toBe(norm(COLORS.amber));
  });

  it('sizes: 240-280 wide, max height 40% of viewport, scrolling description, 2-line name clamp', async () => {
    const c = await mount(POI);
    const card = q(c, '[data-poi-card]');
    const width = parseFloat(card.style.width);
    expect(width).toBeGreaterThanOrEqual(240);
    expect(width).toBeLessThanOrEqual(280);
    expect(card.style.maxHeight).toBe('280px');
    expect(q(c, '[data-poi-description]').style.overflowY).toBe('auto');
    expect(q(c, '[data-poi-name]').style.getPropertyValue('-webkit-line-clamp')).toBe('2');
  });

  it('flips left of an anchor near the right edge and keeps a 16px margin', async () => {
    const c = await mount(POI, { x: 900, y: 300 });
    const card = q(c, '[data-poi-card]');
    const left = parseFloat(card.style.left);
    const top = parseFloat(card.style.top);
    const width = parseFloat(card.style.width);
    expect(left).toBeLessThan(900);
    expect(left).toBeGreaterThanOrEqual(16);
    expect(left + width).toBeLessThanOrEqual(1000 - 16);
    expect(top).toBeGreaterThanOrEqual(16);
  });

  it('calls onClose once when the anchor leaves the viewport', async () => {
    const onClose = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ root, container });
    await act(async () => {
      root.render(<PoiCard poi={POI} anchor={{ x: 200, y: 300 }} viewport={VIEWPORT} onClose={onClose} />);
    });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      root.render(<PoiCard poi={POI} anchor={{ x: -50, y: 300 }} viewport={VIEWPORT} onClose={onClose} />);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', async () => {
    const onClose = vi.fn();
    await mount(POI, { x: 200, y: 300 }, onClose);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('is Cascadia Code with no font below 12px', async () => {
    const c = await mount(POI);
    const card = q(c, '[data-poi-card]');
    expect(card.style.fontFamily).toContain('Cascadia Code');
    for (const el of [card, ...Array.from(card.querySelectorAll<HTMLElement>('*:not([data-chamfer-edge]):not([data-chamfer-edge] *)'))]) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      expect(size).toBeGreaterThanOrEqual(12);
    }
  });

  it('uses bespoke chrome: chamfer clip-path, 1px solid border, translucent background', async () => {
    const c = await mount(POI);
    const card = q(c, '[data-poi-card]');
    expect(card.style.clipPath).toContain('polygon');
    expect(card.style.borderWidth || card.style.border).toMatch(/1px/);
    expect(card.style.borderStyle).toBe('solid');
    expect(card.style.backgroundColor).toBe(norm('rgba(10, 10, 10, 0.97)'));
  });
});
