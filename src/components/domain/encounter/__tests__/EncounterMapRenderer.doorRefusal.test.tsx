import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { EncounterMapRenderer } from '../EncounterMapRenderer';
import type { AuthoredDoor, GridEncounterMapData } from '../../../../types/encounterMap';

// Phase 37 plan 09: a structural door fault on ANY deck refuses the whole deckplan (D-08), players
// see a fixed fault screen that names nothing (D-09), the GM sees the errors (D-10), and geometry
// faults stay lenient with a GM-only dropped-door line (D-11).

const ROOMS = [
  { id: 'bridge', name: 'Bridge', rects: [{ x: 0, y: 0, w: 4, h: 4 }] },
  { id: 'mess', name: 'Mess', rects: [{ x: 4, y: 0, w: 4, h: 4 }] },
];

function posDoor(id: string, y: number, extra: Partial<AuthoredDoor> = {}): AuthoredDoor {
  return { id, rooms: ['bridge', 'mess'], position: { x: 4, y, angle: 90 }, ...extra } as AuthoredDoor;
}

function mapOf(doors: unknown, extra: Partial<GridEncounterMapData> = {}): GridEncounterMapData {
  return { name: 'Test Deck', rooms: ROOMS, doors: doors as AuthoredDoor[], ...extra };
}

// Relational placement: a structural fault with a distinctive id and room ids.
const ALONG_DOOR = { id: 'secret_vault_door', rooms: ['bridge', 'mess'], along: 0.5 };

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
  const render = async (data: GridEncounterMapData, more: Props = props) => {
    await act(async () => {
      root.render(<EncounterMapRenderer mapData={data} {...more} />);
    });
  };
  await render(mapData);
  return { container, render };
}

const drawnDoors = (c: HTMLElement) => c.querySelectorAll('.encounter-map__door').length;
const fault = (c: HTMLElement) => c.querySelector('[data-testid="deckplan-fault"]');
const dropNotice = (c: HTMLElement) => c.querySelector('[data-testid="door-drop-warning"]');

describe('EncounterMapRenderer door refusal (D-08, D-09, D-10)', () => {
  it('refuses a deck whose own door has relational placement and shows the fault screen', async () => {
    const { container } = await mount(mapOf([ALONG_DOOR]));
    expect(fault(container)).not.toBeNull();
    expect(container.querySelector('.encounter-map-renderer')).toBeNull();
    expect(container.textContent).toContain('DECKPLAN DATA CORRUPT');
    expect(container.textContent).toContain('SCHEMATIC UNAVAILABLE');
  });

  it('refuses a deck with valid doors when door_structure_fault is set (fault on another deck)', async () => {
    const { container } = await mount(
      mapOf([posDoor('d1', 1)], { door_structure_fault: true }),
      { deckStack: { activeDeckId: 'deck_b', activeLevel: 2, decks: [] } },
    );
    expect(fault(container)).not.toBeNull();
    expect(container.querySelector('.encounter-map-renderer')).toBeNull();
  });

  it('a player (isGM false) sees no door id, room id, deck name or error words, for a local issue', async () => {
    const { container } = await mount(mapOf([ALONG_DOOR]), { isGM: false, deckName: 'Secret Deck Name' });
    const text = container.textContent ?? '';
    expect(text).toContain('DECKPLAN DATA CORRUPT');
    for (const word of ['secret_vault_door', 'bridge', 'mess', 'relational', 'along', 'position', 'Secret Deck Name']) {
      expect(text).not.toContain(word);
    }
    expect(container.querySelector('ul')).toBeNull();
  });

  it('a player sees nothing named for a marker-only map either', async () => {
    const { container } = await mount(mapOf([posDoor('hidden_door_id', 1)], { door_structure_fault: true }), { isGM: false });
    const text = container.textContent ?? '';
    expect(text).toContain('SCHEMATIC UNAVAILABLE');
    for (const word of ['hidden_door_id', 'bridge', 'mess', 'editor', 'deck of this deckplan']) {
      expect(text).not.toContain(word);
    }
  });

  it('the GM sees one line per local issue with the door label and reason, as text', async () => {
    const { container } = await mount(mapOf([ALONG_DOOR]), { isGM: true });
    const items = container.querySelectorAll('[data-testid="deckplan-fault"] li');
    expect(items.length).toBe(1);
    expect(items[0].textContent).toContain('secret_vault_door');
    expect(items[0].textContent).toContain('relational placement');
  });

  it('a hostile id is shown as text and creates no img element', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const { container } = await mount(mapOf([{ ...ALONG_DOOR, id: hostile }]), { isGM: true });
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain(hostile);
  });

  it('the GM on a marker-only map gets one fixed pointer line with no door id', async () => {
    const { container } = await mount(mapOf([posDoor('hidden_door_id', 1)], { door_structure_fault: true }), { isGM: true });
    const items = container.querySelectorAll('[data-testid="deckplan-fault"] li');
    expect(items.length).toBe(1);
    expect(items[0].textContent).toContain('deckplan editor');
    expect(container.textContent).not.toContain('hidden_door_id');
  });

  it('valid maps render as before, including doors undefined, empty, and the marker false or absent', async () => {
    for (const data of [
      mapOf([posDoor('d1', 1)]),
      mapOf([posDoor('d1', 1)], { door_structure_fault: false }),
      mapOf([]),
      { name: 'No doors', rooms: ROOMS } as GridEncounterMapData,
    ]) {
      const { container } = await mount(data, { isGM: true });
      expect(fault(container)).toBeNull();
      expect(container.querySelector('.encounter-map-renderer')).not.toBeNull();
    }
  });

  it('a refused deck replaced by a valid deck with the marker cleared renders the map', async () => {
    const { container, render } = await mount(mapOf([posDoor('d1', 1)], { door_structure_fault: true }));
    expect(fault(container)).not.toBeNull();
    await render(mapOf([posDoor('d1', 1)]));
    expect(fault(container)).toBeNull();
    expect(container.querySelector('.encounter-map-renderer')).not.toBeNull();
    expect(drawnDoors(container)).toBe(1);
  });
});

describe('EncounterMapRenderer lenient geometry (D-11)', () => {
  const OVERLAP = [posDoor('first_door', 1), posDoor('second_door', 1.5)];

  it('two overlapping position doors draw one symbol, the earlier in list order', async () => {
    const { container } = await mount(mapOf(OVERLAP), { isGM: true });
    expect(fault(container)).toBeNull();
    expect(drawnDoors(container)).toBe(1);
    expect(dropNotice(container)?.textContent).toContain('second_door');
    expect(dropNotice(container)?.textContent).not.toContain('first_door');
  });

  it('swapping the list order keeps the other door', async () => {
    const { container } = await mount(mapOf([...OVERLAP].reverse()), { isGM: true });
    expect(drawnDoors(container)).toBe(1);
    expect(dropNotice(container)?.textContent).toContain('first_door');
    expect(dropNotice(container)?.textContent).not.toContain('second_door');
  });

  it('a door off its wall is not drawn while the other doors and the map are', async () => {
    const offWall = posDoor('stray_door', 1, { position: { x: 7, y: 7, angle: 0 } });
    const { container } = await mount(mapOf([posDoor('good_door', 1), offWall]), { isGM: true });
    expect(container.querySelector('.encounter-map-renderer')).not.toBeNull();
    expect(drawnDoors(container)).toBe(1);
    expect(dropNotice(container)?.textContent).toContain('stray_door');
  });

  it('with isGM true one dropped door gives exactly one GM line with a count, label and reason', async () => {
    const { container } = await mount(mapOf(OVERLAP), { isGM: true });
    expect(container.querySelectorAll('[data-testid="door-drop-warning"]').length).toBe(1);
    const text = dropNotice(container)?.textContent ?? '';
    expect(text).toContain('DOOR WARNING');
    expect(text).toContain('1 DOOR');
    expect(text).toContain('second_door');
    expect(text).toContain('overlap');
  });

  it('a hostile dropped-door id shows as text and creates no img element', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const { container } = await mount(mapOf([posDoor('first_door', 1), posDoor(hostile, 1.5)]), { isGM: true });
    expect(container.querySelector('img')).toBeNull();
    expect(dropNotice(container)?.textContent).toContain(hostile);
  });

  it('a map with nothing dropped shows no warning line', async () => {
    const { container } = await mount(mapOf([posDoor('d1', 1), posDoor('d2', 3)]), { isGM: true });
    expect(dropNotice(container)).toBeNull();
    expect(drawnDoors(container)).toBe(2);
  });

  it('with isGM false the dropped door line does not exist and the text holds no door or room id', async () => {
    const { container } = await mount(mapOf(OVERLAP), { isGM: false });
    expect(dropNotice(container)).toBeNull();
    const text = container.textContent ?? '';
    for (const word of ['first_door', 'second_door', 'bridge', 'mess']) {
      expect(text).not.toContain(word);
    }
    expect(drawnDoors(container)).toBe(1);
  });
});
