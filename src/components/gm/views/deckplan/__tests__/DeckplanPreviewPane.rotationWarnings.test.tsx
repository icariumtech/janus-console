/**
 * DeckplanPreviewPane rotation warning strip (Phase 38 plan 09, D-02, D-12, D-18).
 *
 * MapPreview is stubbed with a component that counts its mounts and records the mapData it gets.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, useState } from 'react';
import { DeckplanPreviewPane } from '../DeckplanPreviewPane';
import { RotationWarningStrip } from '../RotationWarningStrip';

const h = vi.hoisted(() => ({ mounts: 0, lastMapData: null as null | Record<string, unknown> }));

vi.mock('@/components/gm/MapPreview', async () => {
  const react = await import('react');
  return {
    MapPreview: (props: { mapData: Record<string, unknown> }) => {
      react.useEffect(() => {
        h.mounts += 1;
      }, []);
      h.lastMapData = props.mapData;
      return react.createElement('div', { 'data-testid': 'map-stub' });
    },
  };
});

const HOSTILE = '<b>x</b>';

const deckYaml = (aRotation: string, bRotation: string, aId = 'a') => `
name: Test Ship
decks:
  - id: '${aId}'
    name: Lower Deck
    level: 1
    ${aRotation}
    rooms:
      - {id: r1, rects: [{x: 0, y: 0, w: 4, h: 4}]}
  - id: b
    name: Main Deck
    level: 2
    ${bRotation}
    rooms:
      - {id: r1, rects: [{x: 0, y: 0, w: 4, h: 4}]}
`;

const CLEAN = deckYaml('rotation: 90', 'rotation: 90');
const CLEAN_NO_KEY = deckYaml('', '');
const MIXED = deckYaml('rotation: 0', 'rotation: 90');
const INVALID = deckYaml('rotation: 45', 'rotation: 45');
const HOSTILE_YAML = deckYaml('rotation: 0', 'rotation: 90', HOSTILE);
const BROKEN = 'decks: [unclosed\n  - : :';

function Harness({ yaml }: { yaml: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <button data-testid="pick-b" onClick={() => setSelected('b')} />
      <DeckplanPreviewPane yamlText={yaml} selectedDeckId={selected} onDeckSelect={setSelected} />
    </>
  );
}

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  vi.useFakeTimers();
  h.mounts = 0;
  h.lastMapData = null;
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

const list = () => container.querySelector('[aria-label="Rotation warnings"]');
const wrapper = () => container.querySelector('[data-rotation-warnings]') as HTMLElement | null;

describe('rotation warning strip in the deckplan preview', () => {
  it('Test P1: agreeing rotations, with or without the key, show no strip and no fault marker', () => {
    for (const yaml of [CLEAN, CLEAN_NO_KEY]) {
      show(yaml);
      expect(wrapper()).toBeNull();
      expect(h.lastMapData).not.toBeNull();
      expect('rotation_structure_fault' in (h.lastMapData as object)).toBe(false);
    }
  });

  it('Test P2: mixed rotations show one ROTATION WARNING row with the console lines and mark the map', () => {
    show(MIXED);
    expect(wrapper()?.textContent).toContain('ROTATION WARNING');
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    const text = list()?.textContent ?? '';
    expect(text).toContain('Mixed deck rotation: every deck must share one rotation.');
    expect(text).toContain('a: rotation 0');
    expect(text).toContain('b: rotation 90');
    expect(text).toContain('Set the same rotation on every deck in deckplan.yaml.');
    expect(h.lastMapData?.rotation_structure_fault).toBe(true);
    act(() => {
      (container.querySelector('[data-testid="pick-b"]') as HTMLButtonElement).click();
    });
    expect(h.lastMapData?.rotation_structure_fault).toBe(true);
    expect(h.lastMapData?.name).toBe('Main Deck');
  });

  it('Test P3: an invalid rotation shows the invalid lines', () => {
    show(INVALID);
    expect(list()?.textContent).toContain('Invalid deck rotation: use 0, 90, 180 or 270.');
    expect(h.lastMapData?.rotation_structure_fault).toBe(true);
  });

  it('Test P4: the strip sits after the deck selector and before the map', () => {
    show(MIXED);
    const selector = container.querySelector('[aria-label="Deck selector"]') as HTMLElement;
    const map = container.querySelector('[data-testid="map-stub"]') as HTMLElement;
    expect(selector.compareDocumentPosition(wrapper()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(wrapper()!.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Test P5: a fix clears the strip and the marker, and a syntax error keeps the last good row', () => {
    show(MIXED);
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    show(BROKEN);
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    show(CLEAN);
    expect(wrapper()).toBeNull();
    expect('rotation_structure_fault' in (h.lastMapData as object)).toBe(false);
  });

  it('Test P6: the map stub is not remounted when the strip appears or disappears', () => {
    show(CLEAN);
    expect(h.mounts).toBe(1);
    show(MIXED);
    expect(wrapper()).not.toBeNull();
    expect(h.mounts).toBe(1);
    show(CLEAN);
    expect(wrapper()).toBeNull();
    expect(h.mounts).toBe(1);
  });

  it('Test P7: a hostile deck id is shown as text, never as markup', () => {
    show(HOSTILE_YAML);
    expect(wrapper()).not.toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(wrapper()!.textContent).toContain(`${HOSTILE}: rotation 0`);
  });
});

describe('RotationWarningStrip', () => {
  it('Test S1: renders nothing for an empty list, and the heading with one item per row for rows', () => {
    act(() => {
      root.render(<RotationWarningStrip rows={[]} />);
    });
    expect(container.innerHTML).toBe('');
    act(() => {
      root.render(<RotationWarningStrip rows={[{ key: 'rotation', text: `Heading\n${HOSTILE}: rotation 0` }]} />);
    });
    expect(container.textContent).toContain('ROTATION WARNING');
    expect(container.querySelectorAll('li')).toHaveLength(1);
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain(HOSTILE);
    const row = container.querySelector('li span:last-child') as HTMLElement;
    expect(row.style.whiteSpace).toBe('pre-line');
  });

  it('Test S2: the save path is untouched, the strip has no buttons or links', () => {
    act(() => {
      root.render(<RotationWarningStrip rows={[{ key: 'rotation', text: 'x' }]} />);
    });
    expect(container.querySelector('button, a')).toBeNull();
  });
});
