// DoorMenu (Phase 39 plan 11, D-09, VIEW-04, T-39-24, T-39-25).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DOOR_STATUSES, type DoorStatus } from '@/types/encounterMap';
import { styleFor } from '@/components/domain/hologram/hologramStyle';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { DoorMenu } from '../DoorMenu';

const VIEWPORT = { width: 1000, height: 700 };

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

interface MountOpts {
  currentStatus?: DoorStatus;
  anchor?: { x: number; y: number };
  onSelect?: ((s: DoorStatus) => void) | null;
  onClose?: () => void;
}

async function mount(opts: MountOpts = {}): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const onSelect = opts.onSelect === null ? undefined : (opts.onSelect ?? (() => {}));
  await act(async () => {
    root.render(
      <DoorMenu
        doorId="d1"
        currentStatus={opts.currentStatus ?? 'CLOSED'}
        anchor={opts.anchor ?? { x: 400, y: 400 }}
        viewport={VIEWPORT}
        onSelect={onSelect}
        onClose={opts.onClose ?? (() => {})}
      />,
    );
  });
  // Let the zero-timeout outside-tap listener attach.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return container;
}

function norm(color: string): string {
  const probe = document.createElement('div');
  probe.style.color = color;
  return probe.style.color;
}

const rows = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLButtonElement>('button'));

describe('DoorMenu', () => {
  it('renders the title and five 44px rows in DOOR_STATUSES order', async () => {
    const c = await mount();
    expect(c.textContent).toContain('SET DOOR STATUS');
    const buttons = rows(c);
    expect(buttons.map((b) => b.textContent)).toEqual([...DOOR_STATUSES]);
    for (const b of buttons) {
      expect(b.style.minHeight).toBe('44px');
      expect(getComputedStyle(b).fontSize).toBe('14px');
    }
    const menu = c.querySelector<HTMLElement>('[data-door-menu]');
    expect(menu?.style.minWidth).toBe('160px');
  });

  it('fills only the current row with its rendered colour and text #0a0a0a', async () => {
    for (const status of DOOR_STATUSES) {
      const c = await mount({ currentStatus: status });
      const rendered = styleFor(
        { janus_type: 'door', door_id: 'd1', door_type: 'standard' },
        { d1: status },
      )?.color as string;
      for (const b of rows(c)) {
        if (b.textContent === status) {
          expect(b.style.backgroundColor).toBe(norm(rendered));
          expect(b.style.color).toBe(norm('#0a0a0a'));
        } else {
          expect(['', 'transparent']).toContain(b.style.backgroundColor);
        }
      }
    }
    const locked = await mount({ currentStatus: 'LOCKED' });
    const lockedRow = rows(locked).find((b) => b.textContent === 'LOCKED') as HTMLElement;
    expect(lockedRow.style.backgroundColor).toBe(norm(COLORS.amber));
    const damaged = await mount({ currentStatus: 'DAMAGED' });
    const damagedRow = rows(damaged).find((b) => b.textContent === 'DAMAGED') as HTMLElement;
    expect(damagedRow.style.backgroundColor).toBe(norm(COLORS.hazard));
  });

  it('selecting a row calls onSelect(status) then onClose', async () => {
    const calls: string[] = [];
    const c = await mount({
      onSelect: (s) => calls.push(`select:${s}`),
      onClose: () => calls.push('close'),
    });
    const locked = rows(c).find((b) => b.textContent === 'LOCKED') as HTMLElement;
    await act(async () => locked.click());
    expect(calls).toEqual(['select:LOCKED', 'close']);
  });

  it('closes on Escape and on an outside pointerdown, not an inside one', async () => {
    const onClose = vi.fn();
    const c = await mount({ onClose });
    const inside = c.querySelector('[data-door-menu]') as HTMLElement;
    await act(async () => {
      inside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing without onSelect and never retypes the status words', async () => {
    const c = await mount({ onSelect: null });
    expect(c.querySelector('[data-door-menu]')).toBeNull();
    expect(c.querySelectorAll('button').length).toBe(0);
    const src = readFileSync(
      resolve(process.cwd(), 'src/components/domain/ship3d/ui/DoorMenu.tsx'),
      'utf8',
    );
    for (const status of DOOR_STATUSES) expect(src).not.toMatch(new RegExp(`['"\`]${status}['"\`]`));
    expect(src).toContain('DOOR_STATUSES');
    expect(src).not.toContain(['dangerously', 'SetInnerHTML'].join(''));
  });

  it('flips below an anchor near the top and stays inside the 16px margin', async () => {
    const anchor = { x: 400, y: 20 };
    const c = await mount({ anchor });
    const menu = c.querySelector<HTMLElement>('[data-door-menu]') as HTMLElement;
    const top = parseFloat(menu.style.top);
    const left = parseFloat(menu.style.left);
    expect(top).toBeGreaterThan(anchor.y);
    expect(top).toBeGreaterThanOrEqual(16);
    expect(left).toBeGreaterThanOrEqual(16);
  });
});
