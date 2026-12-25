import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import { ANOTHER_DECK_FAULT_LINE } from '../deckplanFault';
import { ANOTHER_DECK_ROTATION_LINE } from '../../ship3d/scene/deckRotation';
import type { AuthoredDoor, DeckStackInput, GhostDeck, GridEncounterMapData } from '../../../../types/encounterMap';

// Phase 38 plan 05: a mixed or invalid deck rotation refuses the whole deckplan on the live 2D map (D-02,
// D-12, D-13). Players see the fixed fault screen with no deck id; the GM sees the exact vector lines.
// Door and rotation faults are independent.

const ROOMS = [
  { id: 'bridge', name: 'Bridge', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'mess', name: 'Mess', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
];

interface VectorCase {
  name: string;
  lines?: string[];
}
const VECTORS = JSON.parse(
  readFileSync(resolve(process.cwd(), 'core/tests/fixtures/deck_rotation_vectors.json'), 'utf8'),
) as { cases: VectorCase[] };
const vectorLines = (name: string): string[] => {
  const found = VECTORS.cases.find((c) => c.name === name);
  if (!found?.lines) throw new Error(`no vector lines for ${name}`);
  return found.lines;
};

function mapOf(extra: Partial<GridEncounterMapData> = {}): GridEncounterMapData {
  return { name: 'Test Deck', rooms: ROOMS, doors: [], ...extra };
}

function ghost(id: string, level: number, rotation?: number): GhostDeck {
  return { id, level, rooms: [], ...(rotation === undefined ? {} : { rotation }) };
}

function stack(activeDeckId: string, activeLevel: number, decks: GhostDeck[], extra: Partial<DeckStackInput> = {}): DeckStackInput {
  return { activeDeckId, activeLevel, decks, ...extra };
}

const ALONG_DOOR = { id: 'secret_vault_door', rooms: ['bridge', 'mess'], along: 0.5 } as unknown as AuthoredDoor;

let mounted: { root: Root; container: HTMLDivElement }[] = [];

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted = [];
});

type Props = Partial<React.ComponentProps<typeof EncounterMapRenderer>>;

async function mount(mapData: GridEncounterMapData, props: Props = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => {
    root.render(<EncounterMapRenderer mapData={mapData} {...props} />);
  });
  return container;
}

const fault = (c: HTMLElement) => c.querySelector('[data-testid="deckplan-fault"]');
const lineTexts = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('[data-testid="deckplan-fault"] li')).map((li) => li.textContent);

/** Current deck `low` (rotation 0) with a neighbour `high` at level 2. */
const mixedStack = () => stack('low', 1, [ghost('high', 2, 90)]);
const lowMap = (extra: Partial<GridEncounterMapData> = {}) => mapOf({ deck_id: 'low', rotation: 0, ...extra });

describe('EncounterMapRenderer rotation refusal (D-02, D-12, D-13)', () => {
  it('a player sees the fixed fault screen for decks at 0 and 90, with no deck id anywhere', async () => {
    const c = await mount(lowMap(), { isGM: false, deckStack: mixedStack() });
    expect(fault(c)).not.toBeNull();
    expect(c.querySelector('.encounter-map-renderer')).toBeNull();
    const text = c.textContent ?? '';
    expect(text).toContain('DECKPLAN DATA CORRUPT');
    expect(text).toContain('SCHEMATIC UNAVAILABLE');
    for (const word of ['low', 'high', 'rotation', 'deckplan.yaml']) expect(text).not.toContain(word);
    expect(c.querySelector('ul')).toBeNull();
  });

  it('the GM sees the heading, one line per deck in file order and the fix line from the vectors', async () => {
    const c = await mount(lowMap(), { isGM: true, deckStack: mixedStack() });
    expect(lineTexts(c)).toEqual(vectorLines('mixed-zero-and-90'));
  });

  it('reads the deck list from deckHulls when it is present, in its order', async () => {
    const hulls = [
      { id: 'low', level: 1, rotation: 0 },
      { id: 'high', level: 2, rotation: 90 },
    ];
    const c = await mount(lowMap(), { isGM: true, deckStack: stack('low', 1, [], { deckHulls: hulls }) });
    expect(lineTexts(c)).toEqual(vectorLines('mixed-zero-and-90'));
  });

  it('lists every deck with no truncation and shows each id as plain text', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const decks = Array.from({ length: 30 }, (_, i) => ghost(i === 29 ? hostile : `d${i}`, i + 2, 90));
    const c = await mount(lowMap(), { isGM: true, deckStack: stack('low', 1, decks) });
    expect(lineTexts(c).length).toBe(33);
    expect(c.querySelector('img')).toBeNull();
    expect(c.textContent).toContain(`${hostile}: rotation 90`);
  });

  it('renders the map when every deck shares one valid rotation', async () => {
    for (const rotation of [0, 90, 180, 270]) {
      const c = await mount(lowMap({ rotation }), { isGM: true, deckStack: stack('low', 1, [ghost('high', 2, rotation)]) });
      expect(fault(c)).toBeNull();
      expect(c.querySelector('.encounter-map-renderer')).not.toBeNull();
    }
  });

  it('renders the map when every deck omits rotation', async () => {
    const c = await mount(mapOf({ deck_id: 'low' }), { isGM: true, deckStack: stack('low', 1, [ghost('high', 2)]) });
    expect(fault(c)).toBeNull();
    expect(c.querySelector('.encounter-map-renderer')).not.toBeNull();
  });

  it('a single deck with a valid rotation is never mixed', async () => {
    const c = await mount(mapOf({ deck_id: 'solo', rotation: 90 }), { isGM: true, deckStack: stack('solo', 1, []) });
    expect(fault(c)).toBeNull();
    expect(c.querySelector('.encounter-map-renderer')).not.toBeNull();
  });

  it('a single deck with rotation 45 is refused', async () => {
    const c = await mount(mapOf({ deck_id: 'solo', rotation: 45 }), { isGM: true, deckStack: stack('solo', 1, []) });
    expect(fault(c)).not.toBeNull();
    expect(lineTexts(c)).toEqual(vectorLines('invalid-45-single-deck').map((l) => l.replace('main', 'solo')));
  });

  it('a map with no deck stack and an invalid rotation is refused too', async () => {
    const c = await mount(mapOf({ rotation: 45 }), { isGM: false });
    expect(fault(c)).not.toBeNull();
  });

  it('rotation_structure_fault with a payload naming one deck: the GM sees exactly the neighbour-deck rotation line', async () => {
    const c = await mount(lowMap({ rotation_structure_fault: true }), { isGM: true, deckStack: stack('low', 1, []) });
    expect(fault(c)).not.toBeNull();
    expect(lineTexts(c)).toEqual([ANOTHER_DECK_ROTATION_LINE]);
    expect(c.textContent?.toLowerCase()).not.toContain('door');
  });

  it('rotation_structure_fault with a payload naming one deck: the player sees the fixed text only', async () => {
    const c = await mount(lowMap({ rotation_structure_fault: true }), { isGM: false, deckStack: stack('low', 1, []) });
    expect(fault(c)).not.toBeNull();
    expect(c.querySelector('ul')).toBeNull();
    expect(c.textContent).not.toContain('low');
  });

  it('rotation_structure_fault false or absent renders the map', async () => {
    const c = await mount(lowMap({ rotation_structure_fault: false }), { isGM: true, deckStack: stack('low', 1, []) });
    expect(fault(c)).toBeNull();
    expect(c.querySelector('.encounter-map-renderer')).not.toBeNull();
  });
});

describe('door and rotation faults are independent', () => {
  it('a door fault alone gives only the door details', async () => {
    const c = await mount(lowMap({ doors: [ALONG_DOOR] }), { isGM: true, deckStack: stack('low', 1, [ghost('high', 2, 0)]) });
    const lines = lineTexts(c);
    expect(lines.length).toBe(1);
    expect(lines[0]).toContain('secret_vault_door');
  });

  it('a door marker alone gives only the neighbour-deck door line', async () => {
    const c = await mount(lowMap({ door_structure_fault: true }), { isGM: true, deckStack: stack('low', 1, []) });
    expect(lineTexts(c)).toEqual([ANOTHER_DECK_FAULT_LINE]);
  });

  it('a rotation fault alone gives only rotation lines', async () => {
    const c = await mount(lowMap(), { isGM: true, deckStack: mixedStack() });
    expect(lineTexts(c).some((l) => (l ?? '').toLowerCase().includes('door'))).toBe(false);
  });

  it('with both, the door lines come first and then the rotation lines', async () => {
    const c = await mount(lowMap({ doors: [ALONG_DOOR] }), { isGM: true, deckStack: mixedStack() });
    const lines = lineTexts(c);
    expect(lines[0]).toContain('secret_vault_door');
    expect(lines.slice(1)).toEqual(vectorLines('mixed-zero-and-90'));
  });

  it('with both markers set the GM sees the door line then the rotation line', async () => {
    const c = await mount(lowMap({ door_structure_fault: true, rotation_structure_fault: true }), {
      isGM: true,
      deckStack: stack('low', 1, []),
    });
    expect(lineTexts(c)).toEqual([ANOTHER_DECK_FAULT_LINE, ANOTHER_DECK_ROTATION_LINE]);
  });
});
