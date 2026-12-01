/**
 * DeckplanPreviewPane shaft warning strip (Phase 36 plan 05, D-15 item 3).
 *
 * MapPreview is stubbed with a component that counts its mounts, so the pan and zoom
 * guarantee (the map is never remounted when the strip appears or disappears) is observable.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, useState } from 'react';
import { DeckplanPreviewPane } from '../DeckplanPreviewPane';

const h = vi.hoisted(() => ({ mounts: 0 }));

vi.mock('@/components/gm/MapPreview', async () => {
  const react = await import('react');
  return {
    MapPreview: () => {
      react.useEffect(() => {
        h.mounts += 1;
      }, []);
      return react.createElement('div', { 'data-testid': 'map-stub' });
    },
  };
});

const HOSTILE = '<img src=x onerror=alert(1)>';

const deckYaml = (shafts: { a: string; b: string }) => `
name: Test Ship
decks:
  - id: a
    name: Lower Deck
    level: 1
    rooms:
      - id: ar
        rects: [{x: 0, y: 0, w: 4, h: 4}]
        poi:
${shafts.a}
  - id: b
    name: Main Deck
    level: 2
    rooms:
      - id: br
        rects: [{x: 0, y: 0, w: 4, h: 4}]
        poi:
${shafts.b}
`;

const stop = (shaft: string, x: number, icon = 'ladder') =>
  `          - {icon: ${icon}, shaft: '${shaft}', position: {x: ${x}, y: 2}}`;

const CLEAN = deckYaml({ a: stop('L', 2), b: stop('L', 2) });
// One misaligned shaft (M) and one single-stop shaft (S): two rows.
const TWO_PROBLEMS = deckYaml({
  a: [stop('M', 2), stop('S', 1, 'elevator')].join('\n'),
  b: stop('M', 6),
});
const HOSTILE_YAML = deckYaml({ a: stop(HOSTILE, 2), b: '          - {icon: airlock, position: {x: 1, y: 1}}' });
const BROKEN = 'decks: [unclosed\n  - : :';

// A root `shafts:` block after `decks:` (Phase 36 plan 36-17, D-23). Shaft L has two aligned stops in CLEAN.
const withBlock = (block: string) => `${CLEAN}shafts:\n${block}\n`;
const SIZE_OK = withBlock('  L: {size: {w: 3, h: 2}}');
const SIZE_ZERO = withBlock('  L: {size: {w: 0, h: 2}}');
const NO_STOPS = withBlock('  X: {size: {w: 2, h: 2}}');

function Harness({ yaml }: { yaml: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  return <DeckplanPreviewPane yamlText={yaml} selectedDeckId={selected} onDeckSelect={setSelected} />;
}

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  vi.useFakeTimers();
  h.mounts = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function show(yaml: string) {
  act(() => {
    root.render(<Harness yaml={yaml} />);
  });
  act(() => {
    vi.advanceTimersByTime(300);
  });
}

const strip = () => container.querySelector('[aria-label="Shaft warnings"]');
const stripWrapper = () => container.querySelector('[data-shaft-warnings]') as HTMLElement | null;

describe('shaft warning strip in the deckplan preview', () => {
  it('Test P1: lists every problem, header with the count, between the selector and the map', () => {
    show(TWO_PROBLEMS);
    const list = strip();
    expect(list?.tagName).toBe('UL');
    expect(list?.querySelectorAll('li')).toHaveLength(2);
    expect(stripWrapper()?.textContent).toContain('SHAFT WARNINGS (2)');
    const selector = container.querySelector('[aria-label="Deck selector"]') as HTMLElement;
    const map = container.querySelector('[data-testid="map-stub"]') as HTMLElement;
    expect(selector.compareDocumentPosition(stripWrapper()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(stripWrapper()!.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Test P2: clean YAML renders no strip and no all-clear message', () => {
    show(CLEAN);
    expect(stripWrapper()).toBeNull();
    const text = (container.textContent ?? '').toLowerCase();
    expect(text).not.toContain('all clear');
    expect(text).not.toContain('no shaft');
  });

  it('Test P3: a fix clears the strip and a later syntax error keeps the last good rows', () => {
    show(TWO_PROBLEMS);
    expect(strip()?.querySelectorAll('li')).toHaveLength(2);
    show(BROKEN);
    expect(strip()?.querySelectorAll('li')).toHaveLength(2);
    show(CLEAN);
    expect(stripWrapper()).toBeNull();
  });

  it('Test P4: a hostile shaft id is shown as text, never as markup', () => {
    show(HOSTILE_YAML);
    const wrapper = stripWrapper();
    expect(wrapper).not.toBeNull();
    expect(wrapper!.querySelector('img')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(wrapper!.textContent).toContain(HOSTILE);
  });

  it('Test P5: scrolls inside 96px and has no live region, role, button or link', () => {
    show(TWO_PROBLEMS);
    const wrapper = stripWrapper()!;
    expect(wrapper.style.maxHeight).toBe('96px');
    expect(wrapper.style.overflowY).toBe('auto');
    expect(wrapper.querySelector('[aria-live]')).toBeNull();
    expect(wrapper.querySelector('[role="alert"], [role="status"]')).toBeNull();
    expect(wrapper.querySelector('button, a')).toBeNull();
    expect(wrapper.getAttribute('aria-live')).toBeNull();
    expect(wrapper.getAttribute('role')).toBeNull();
  });

  it('Test P6: the map preview is not remounted when the strip appears or disappears', () => {
    show(CLEAN);
    expect(h.mounts).toBe(1);
    show(TWO_PROBLEMS);
    expect(stripWrapper()).not.toBeNull();
    expect(h.mounts).toBe(1);
    show(CLEAN);
    expect(stripWrapper()).toBeNull();
    expect(h.mounts).toBe(1);
  });

  it('Test E1: an unusable shafts: size and an entry with no stops show rows; a usable size shows none', () => {
    show(SIZE_OK);
    expect(h.mounts).toBe(1);
    expect(stripWrapper()).toBeNull();

    show(SIZE_ZERO);
    const rows = strip()?.querySelectorAll('li');
    expect(rows).toHaveLength(1);
    const text = rows![0].textContent ?? '';
    expect(text).toContain('shaft "L"');
    expect(text).toContain('size is not usable');
    expect(text).toContain('Drawn 1 by 1');
    expect(stripWrapper()?.textContent).toContain('SHAFT WARNINGS (1)');

    show(NO_STOPS);
    const noStops = strip()?.querySelectorAll('li');
    expect(noStops).toHaveLength(1);
    expect(noStops![0].textContent).toBe(
      'shaft "X" has a size entry but no ladder or elevator stop uses that id. Entry ignored. Check the id.',
    );

    show(CLEAN);
    expect(stripWrapper()).toBeNull();
    expect(h.mounts).toBe(1);
  });

  it('Test E1: a hostile shafts: id is shown as text, never as markup', () => {
    show(withBlock(`  '${HOSTILE}': {size: {w: 0, h: 2}}`));
    const wrapper = stripWrapper();
    expect(wrapper).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(wrapper!.textContent).toContain(`shaft "${HOSTILE}": size is not usable.`);
    expect(wrapper!.textContent).toContain(`shaft "${HOSTILE}" has a size entry`);
  });
});
