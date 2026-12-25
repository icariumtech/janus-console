// ViewControls (Phase 39 plan 11, D-02, D-03, VIEW-01, VIEW-02, VIEW-08).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import type { ViewProjection } from '@/components/domain/encounter/geometry/viewOrientation';
import {
  OVERLAY_BUTTON_STYLE,
  ROTATE_BUTTON_STYLE,
  ROTATE_CCW_LABEL,
  ROTATE_CW_LABEL,
  ROTATE_GLYPH_FONT_SIZE,
} from '@/components/domain/encounter/renderer/overlayButtonStyles';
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

interface Props {
  projection?: ViewProjection;
  showReset?: boolean;
  ventsVisible?: boolean;
  onProjectionChange?: (p: ViewProjection) => void;
  onRotate?: (d: 90 | -90) => void;
  onVentsToggle?: () => void;
  onCancelPlace?: () => void;
  onReset?: () => void;
}

async function mount(props: Props = {}): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(<ViewControls projection={props.projection ?? 'top-down'} showReset={props.showReset ?? false} {...props} />);
  });
  return container;
}

const buttons = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLButtonElement>('button'));
const byText = (c: HTMLElement, text: string) => buttons(c).find((b) => b.textContent === text);
const byLabel = (c: HTMLElement, label: string) => buttons(c).find((b) => b.getAttribute('aria-label') === label);

function norm(color: string): string {
  const probe = document.createElement('div');
  probe.style.color = color;
  return probe.style.color;
}

describe('ViewControls', () => {
  it('renders no buttons with no callbacks and no reset (player display)', async () => {
    const c = await mount();
    expect(buttons(c)).toHaveLength(0);
  });

  it('renders rotate buttons only with onRotate, calling onRotate(-90) and onRotate(90)', async () => {
    const onRotate = vi.fn();
    const c = await mount({ onRotate });
    const ccw = byLabel(c, 'Rotate map counter-clockwise') as HTMLButtonElement;
    const cw = byLabel(c, 'Rotate map clockwise') as HTMLButtonElement;
    expect(ccw.textContent).toBe(ROTATE_CCW_LABEL);
    expect(cw.textContent).toBe(ROTATE_CW_LABEL);
    await act(async () => ccw.click());
    await act(async () => cw.click());
    expect(onRotate.mock.calls).toEqual([[-90], [90]]);
  });

  it('camera toggle: ORBIT VIEW when top-down, TOP DOWN when iso, with the new 3D copy', async () => {
    const onProjectionChange = vi.fn();
    const c = await mount({ projection: 'top-down', onProjectionChange });
    const btn = byLabel(c, 'Toggle map camera between top-down and orbit') as HTMLButtonElement;
    expect(btn.textContent).toBe('ORBIT VIEW');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(btn.title).toBe('Switch map to orbit view (players follow)');
    await act(async () => btn.click());
    expect(onProjectionChange).toHaveBeenCalledWith('iso');

    const iso = await mount({ projection: 'iso', onProjectionChange });
    const isoBtn = byLabel(iso, 'Toggle map camera between top-down and orbit') as HTMLButtonElement;
    expect(isoBtn.textContent).toBe('TOP DOWN');
    expect(isoBtn.getAttribute('aria-pressed')).toBe('true');
    expect(isoBtn.title).toBe('Switch map to top-down view (players follow)');
    expect(isoBtn.style.color).toBe(norm('#c9a050'));
    await act(async () => isoBtn.click());
    expect(onProjectionChange).toHaveBeenLastCalledWith('top-down');
  });

  it('the camera copy never says isometric', async () => {
    const c = await mount({ onProjectionChange: () => {}, projection: 'iso' });
    expect(c.innerHTML).not.toMatch(/isometric|ISO VIEW/i);
  });

  it('VENTS button exists only with its callback and reflects ventsVisible', async () => {
    const none = await mount({ onRotate: () => {} });
    expect(byText(none, 'VENTS')).toBeUndefined();

    const onVentsToggle = vi.fn();
    const off = await mount({ onVentsToggle, ventsVisible: false });
    const offBtn = byText(off, 'VENTS') as HTMLButtonElement;
    expect(offBtn.getAttribute('aria-pressed')).toBe('false');
    expect(offBtn.style.color).not.toBe(norm('#c9a050'));
    await act(async () => offBtn.click());
    expect(onVentsToggle).toHaveBeenCalledTimes(1);

    const on = await mount({ onVentsToggle, ventsVisible: true });
    const onBtn = byText(on, 'VENTS') as HTMLButtonElement;
    expect(onBtn.getAttribute('aria-pressed')).toBe('true');
    expect(onBtn.style.color).toBe(norm('#c9a050'));
    expect(onBtn.style.borderColor).toBe(norm('#c9a050'));
  });

  it('RESET VIEW appears with showReset alone and calls onReset', async () => {
    const onReset = vi.fn();
    const c = await mount({ showReset: true, onReset });
    const reset = byText(c, 'RESET VIEW') as HTMLButtonElement;
    expect(reset.title).toBe('Reset view');
    expect(reset.style.color).toBe(norm('#8b7355'));
    expect(buttons(c)).toHaveLength(1);
    await act(async () => reset.click());
    expect(onReset).toHaveBeenCalledTimes(1);

    const hidden = await mount({ showReset: false, onReset });
    expect(byText(hidden, 'RESET VIEW')).toBeUndefined();
  });

  it('sizes every button at 44px minimum, text at least 12px, glyphs 18px, Cascadia Code', async () => {
    const c = await mount({
      showReset: true,
      onRotate: () => {},
      onProjectionChange: () => {},
      onVentsToggle: () => {},
    });
    const all = buttons(c);
    expect(all).toHaveLength(5);
    for (const b of all) {
      expect(b.style.minWidth).toBe('44px');
      expect(b.style.minHeight).toBe('44px');
      expect(b.style.fontFamily).toContain('Cascadia Code');
      expect(parseFloat(getComputedStyle(b).fontSize)).toBeGreaterThanOrEqual(12);
    }
    for (const label of ['Rotate map counter-clockwise', 'Rotate map clockwise']) {
      expect(getComputedStyle(byLabel(c, label) as HTMLElement).fontSize).toBe('18px');
    }
    expect(getComputedStyle(byText(c, 'VENTS') as HTMLElement).fontSize).toBe('12px');
  });

  it('adds the players-follow suffix in broadcast mode only', async () => {
    const broadcast = await mount({ onRotate: () => {} });
    expect((byLabel(broadcast, 'Rotate map clockwise') as HTMLElement).title).toBe(
      'Rotate map clockwise (players follow)',
    );
    // A player display has no rotate or camera callback, so no suffix can appear.
    const player = await mount({ showReset: true });
    expect(player.innerHTML).not.toContain('players follow');
  });

  it('keeps pointer-events none on the wrapper and auto on every button', async () => {
    const c = await mount({ showReset: true, onRotate: () => {}, onVentsToggle: () => {} });
    const wrapper = c.firstElementChild as HTMLElement;
    expect(wrapper.style.pointerEvents).toBe('none');
    for (const b of buttons(c)) expect(b.style.pointerEvents).toBe('auto');
  });

  it('uses the shared overlay style values, not copies', async () => {
    const c = await mount({
      showReset: true,
      onRotate: () => {},
      onProjectionChange: () => {},
      onVentsToggle: () => {},
    });
    const expected = (style: Record<string, unknown>, skip: string[]): Record<string, string> => {
      const probe = document.createElement('div');
      Object.assign(probe.style, style);
      const out: Record<string, string> = {};
      for (const key of Object.keys(style)) {
        if (skip.includes(key)) continue;
        out[key] = (probe.style as unknown as Record<string, string>)[key];
      }
      return out;
    };
    const actual = (el: HTMLElement, keys: string[]): Record<string, string> =>
      Object.fromEntries(keys.map((k) => [k, (el.style as unknown as Record<string, string>)[k]]));

    const rotateKeys = Object.keys(ROTATE_BUTTON_STYLE);
    for (const label of ['Rotate map counter-clockwise', 'Rotate map clockwise']) {
      const el = byLabel(c, label) as HTMLElement;
      expect(actual(el, rotateKeys)).toEqual(expected(ROTATE_BUTTON_STYLE as Record<string, unknown>, []));
    }
    const skip = ['fontSize', 'letterSpacing', 'color', 'border'];
    const textKeys = Object.keys(OVERLAY_BUTTON_STYLE).filter((k) => !skip.includes(k));
    for (const text of ['RESET VIEW', 'VENTS', 'ORBIT VIEW']) {
      const el = byText(c, text) as HTMLElement;
      expect(actual(el, textKeys)).toEqual(expected(OVERLAY_BUTTON_STYLE as Record<string, unknown>, skip));
      expect(el.style.letterSpacing).toBe('1px');
    }
  });

  it('shared module exports the exact 2D values', () => {
    expect(OVERLAY_BUTTON_STYLE.fontSize).toBe('11px');
    expect(OVERLAY_BUTTON_STYLE.letterSpacing).toBe('2px');
    expect(OVERLAY_BUTTON_STYLE.minWidth).toBe('44px');
    expect(OVERLAY_BUTTON_STYLE.minHeight).toBe('44px');
    expect(ROTATE_GLYPH_FONT_SIZE).toBe('18px');
    expect(ROTATE_BUTTON_STYLE.fontSize).toBe('18px');
    expect(ROTATE_CCW_LABEL).toBe('⟲');
    expect(ROTATE_CW_LABEL).toBe('⟳');
  });
});

describe('ViewControls CANCEL PLACE (Phase 40 plan 07, D-04)', () => {
  it('renders no CANCEL PLACE without its callback', async () => {
    const c = await mount({ onVentsToggle: () => {} });
    expect(byText(c, 'CANCEL PLACE')).toBeUndefined();
  });

  it('renders a 44px CANCEL PLACE button after VENTS with a 24px gap and calls onCancelPlace', async () => {
    const onCancelPlace = vi.fn();
    const c = await mount({ onVentsToggle: () => {}, onCancelPlace });
    const labels = buttons(c).map((b) => b.textContent);
    expect(labels.indexOf('CANCEL PLACE')).toBe(labels.indexOf('VENTS') + 1);
    const btn = byText(c, 'CANCEL PLACE') as HTMLButtonElement;
    expect(parseFloat(btn.style.minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(btn.style.fontSize)).toBeGreaterThanOrEqual(12);
    // 8px flex gap plus a 16px margin is the 24px gap of the UI-SPEC.
    expect(btn.style.marginLeft).toBe('16px');
    await act(async () => btn.click());
    expect(onCancelPlace).toHaveBeenCalledTimes(1);
  });

  it('renders CANCEL PLACE on its own when it is the only callback', async () => {
    const c = await mount({ onCancelPlace: () => {} });
    expect(buttons(c).map((b) => b.textContent)).toEqual(['CANCEL PLACE']);
  });
});
