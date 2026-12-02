/**
 * DeckplanPreviewPane door warning strip (Phase 37 plan 09, D-08, D-10, D-11).
 *
 * MapPreview is stubbed with a component that counts its mounts and records the mapData it gets.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, useState } from 'react';
import { DeckplanPreviewPane } from '../DeckplanPreviewPane';
import { DoorWarningStrip } from '../DoorWarningStrip';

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

const HOSTILE = '<img src=x onerror=alert(1)>';

const door = (id: string, y: number, extra = '') =>
  `      - {id: '${id}', rooms: [r1, r2], position: {x: 4, y: ${y}, angle: 90}${extra}}`;

const deckYaml = (aDoors: string[], bDoors: string[]) => `
name: Test Ship
decks:
  - id: a
    name: Lower Deck
    level: 1
    rooms:
      - {id: r1, rects: [{x: 0, y: 0, w: 4, h: 4}]}
      - {id: r2, rects: [{x: 4, y: 0, w: 4, h: 4}]}
    doors:
${aDoors.join('\n') || '      []'}
  - id: b
    name: Main Deck
    level: 2
    rooms:
      - {id: r1, rects: [{x: 0, y: 0, w: 4, h: 4}]}
      - {id: r2, rects: [{x: 4, y: 0, w: 4, h: 4}]}
    doors:
${bDoors.join('\n') || '      []'}
`;

const CLEAN = deckYaml([door('d1', 1)], [door('d2', 1)]);
const DUPLICATE = deckYaml([door('same', 1)], [door('same', 1)]);
const OVERLAP = deckYaml([door('first', 1), door('second', 1.5)], []);
const OFF_WALL = deckYaml(["      - {id: 'stray', rooms: [r1, r2], position: {x: 7, y: 7, angle: 0}}"], []);
const HOSTILE_YAML = deckYaml([`      - {id: '${HOSTILE}', rooms: [r1, r2], along: 0.5}`], []);
const BROKEN = 'decks: [unclosed\n  - : :';

function Harness({ yaml, initial = null }: { yaml: string; initial?: string | null }) {
  const [selected, setSelected] = useState<string | null>(initial);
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

const list = () => container.querySelector('[aria-label="Door warnings"]');
const wrapper = () => container.querySelector('[data-door-warnings]') as HTMLElement | null;

describe('door warning strip in the deckplan preview', () => {
  it('Test W1: a clean deckplan shows no strip and hands the map no fault marker', () => {
    show(CLEAN);
    expect(wrapper()).toBeNull();
    expect(h.lastMapData).not.toBeNull();
    expect('door_structure_fault' in (h.lastMapData as object)).toBe(false);
  });

  it('Test W2: a duplicate id across two decks gives a row naming the second deck and marks both decks', () => {
    show(DUPLICATE);
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    expect(wrapper()?.textContent).toContain('DOOR WARNINGS (1)');
    expect(list()?.textContent).toContain('Main Deck');
    expect(h.lastMapData?.door_structure_fault).toBe(true);
    act(() => {
      (container.querySelector('[data-testid="pick-b"]') as HTMLButtonElement).click();
    });
    expect(h.lastMapData?.door_structure_fault).toBe(true);
    expect(h.lastMapData?.name).toBe('Main Deck');
  });

  it('Test W3: the strip sits after the shaft strip position and before the map', () => {
    show(DUPLICATE);
    const selector = container.querySelector('[aria-label="Deck selector"]') as HTMLElement;
    const map = container.querySelector('[data-testid="map-stub"]') as HTMLElement;
    expect(selector.compareDocumentPosition(wrapper()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(wrapper()!.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Test W4: two overlapping doors give a row naming both doors; the map is not marked', () => {
    show(OVERLAP);
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    const text = list()?.textContent ?? '';
    expect(text).toContain('second');
    expect(text).toContain('first');
    expect('door_structure_fault' in (h.lastMapData as object)).toBe(false);
  });

  it('Test W5: a geometry-bad door gives a row, and the map stub still mounts once', () => {
    show(OFF_WALL);
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    expect(list()?.textContent).toContain('cannot be placed');
    expect(container.querySelector('[data-testid="map-stub"]')).not.toBeNull();
    expect(h.mounts).toBe(1);
  });

  it('Test W6: a fix clears the strip and the marker, and a syntax error keeps the last good rows', () => {
    show(DUPLICATE);
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    show(BROKEN);
    expect(list()?.querySelectorAll('li')).toHaveLength(1);
    show(CLEAN);
    expect(wrapper()).toBeNull();
    expect('door_structure_fault' in (h.lastMapData as object)).toBe(false);
  });

  it('Test W7: the map stub is not remounted when the strip appears or disappears', () => {
    show(CLEAN);
    expect(h.mounts).toBe(1);
    show(OVERLAP);
    expect(wrapper()).not.toBeNull();
    expect(h.mounts).toBe(1);
    show(CLEAN);
    expect(wrapper()).toBeNull();
    expect(h.mounts).toBe(1);
  });

  it('Test W8: a hostile door id is shown as text, never as markup', () => {
    show(HOSTILE_YAML);
    expect(wrapper()).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(wrapper()!.textContent).toContain(HOSTILE);
  });
});

describe('DoorWarningStrip', () => {
  it('Test S1: renders nothing for an empty list and a title with the count for rows', () => {
    act(() => {
      root.render(<DoorWarningStrip rows={[]} />);
    });
    expect(container.innerHTML).toBe('');
    act(() => {
      root.render(<DoorWarningStrip rows={[{ key: 'k', text: HOSTILE }]} />);
    });
    expect(container.textContent).toContain('DOOR WARNINGS (1)');
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain(HOSTILE);
  });
});
