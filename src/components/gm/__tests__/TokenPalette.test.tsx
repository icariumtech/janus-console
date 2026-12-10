import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { TokenPalette, type TokenTemplate } from '../TokenPalette';
import { TokenPalettePanel } from '../panels/TokenPalettePanel';

// Phase 40 plan 09 (D-04, UI-SPEC Open Item 11): the palette's selection is lifted so the GM view can arm 3D
// placement. A tap arms, a second tap disarms. The 2D HTML5 drag path is unchanged.

const h = vi.hoisted(() => ({
  images: [
    { id: 'a', name: 'Alpha', type: 'player', url: '/a.png', source: 'crew' },
    { id: 'b', name: 'Bravo', type: 'player', url: '', source: 'crew' },
    { id: 'c', name: 'Cat', type: 'creature', url: '', source: 'images' },
  ],
}));

vi.mock('@/services/encounterApi', () => ({
  encounterApi: {
    getTokenImages: vi.fn(async () => h.images),
    clearAllTokens: vi.fn(async () => ({ tokens: {} })),
  },
}));

const ALPHA: TokenTemplate = { type: 'player', name: 'Alpha', imageUrl: '/a.png' };
const BRAVO: TokenTemplate = { type: 'player', name: 'Bravo', imageUrl: '' };

let root: Root;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const baseProps = {
  activeView: null,
  tokens: {},
  onTokensChange: () => {},
  onViewUpdate: () => {},
  mapData: null,
  roomVisibility: {},
};

async function mount(extra: { armedTemplate?: TokenTemplate | null; onArmTemplate?: (t: TokenTemplate | null) => void }) {
  await act(async () => {
    root.render(<TokenPalette {...baseProps} {...extra} />);
  });
}

const tile = (name: string) => {
  const el = Array.from(container.querySelectorAll<HTMLElement>('[draggable="true"]')).find((d) =>
    d.textContent?.includes(name),
  );
  if (!el) throw new Error(`no tile for ${name}`);
  return el;
};
const click = async (el: HTMLElement) => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};
const highlighted = (name: string) => tile(name).style.border.includes('rgb(139, 115, 85)');

describe('TokenPalette arming', () => {
  it('Test 1: a click arms the template and a second click on it disarms', async () => {
    const onArm = vi.fn();
    await mount({ armedTemplate: null, onArmTemplate: onArm });
    await click(tile('Alpha'));
    expect(onArm).toHaveBeenLastCalledWith(ALPHA);
    await mount({ armedTemplate: ALPHA, onArmTemplate: onArm });
    await click(tile('Alpha'));
    expect(onArm).toHaveBeenLastCalledWith(null);
    expect(onArm).toHaveBeenCalledTimes(2);
  });

  it('Test 2: the armed template drives the highlight', async () => {
    await mount({ armedTemplate: ALPHA, onArmTemplate: () => {} });
    expect(highlighted('Alpha')).toBe(true);
    expect(highlighted('Bravo')).toBe(false);
    await mount({ armedTemplate: BRAVO, onArmTemplate: () => {} });
    expect(highlighted('Alpha')).toBe(false);
    expect(highlighted('Bravo')).toBe(true);
    await mount({ armedTemplate: null, onArmTemplate: () => {} });
    expect(highlighted('Bravo')).toBe(false);
    expect(container.textContent).not.toContain('SELECTED:');
  });

  it('Test 3: without the new props a click still selects locally and the 2D drag sets its data', async () => {
    await mount({});
    await click(tile('Alpha'));
    expect(container.textContent).toContain('SELECTED: Alpha');
    expect(highlighted('Alpha')).toBe(true);

    const setData = vi.fn();
    const event = new Event('dragstart', { bubbles: true }) as Event & { dataTransfer: unknown };
    event.dataTransfer = { setData, setDragImage: vi.fn(), effectAllowed: '' };
    await act(async () => {
      tile('Bravo').dispatchEvent(event);
    });
    expect(setData).toHaveBeenCalledWith('application/json', JSON.stringify(BRAVO));
  });

  it('Test 4: TokenPalettePanel passes armedTemplate and onArmTemplate through', async () => {
    const onArm = vi.fn();
    await act(async () => {
      root.render(
        <TokenPalettePanel
          activeView={null}
          tokens={{}}
          onTokensChange={() => {}}
          mapData={null}
          roomVisibility={{}}
          armedTemplate={BRAVO}
          onArmTemplate={onArm}
        />,
      );
    });
    expect(highlighted('Bravo')).toBe(true);
    await click(tile('Alpha'));
    expect(onArm).toHaveBeenLastCalledWith(ALPHA);
  });
});
