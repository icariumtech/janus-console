/**
 * overlayModel — what each viewer may see of POIs, vents and detail lines (Phase 39 plan 04).
 * This is the fog contract for the overlays (VIEW-03, VIEW-05, DET-04, T-39-09), tested without WebGL.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DetailEntry, PoiData, VentPath } from '@/types/encounterMap';
import type { EncounterOverlayInput } from '../overlayInput';
import { buildOverlayModel, type OverlayModel, type OverlayState } from '../overlayModel';

const PLAYER = { kind: 'player' } as const;
const GM = { kind: 'gm' } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

function poi(id: string, room: string): PoiData {
  return { id, type: 'item', room, position: { x: 1, y: 1 }, name: id, icon: 'terminal' };
}

function line(id: string, room?: string): DetailEntry {
  return room === undefined
    ? { id, points: [[0, 0], [1, 1]] }
    : { id, room, points: [[0, 0], [1, 1]] };
}

const VENT: VentPath = { id: 'vent1', points: [[0, 0], [2, 0]] };

function input(): EncounterOverlayInput {
  return {
    deckId: 'main',
    rooms: [
      { id: 'bridge', name: 'Bridge' },
      { id: 'vault', name: 'Vault' },
    ],
    details: [line('ext'), line('in-bridge', 'bridge'), line('in-vault', 'vault'), line('dangling', 'nowhere')],
    vents: [VENT],
    poi: [poi('p-bridge', 'bridge'), poi('p-vault', 'vault'), poi('p-unknown', 'nowhere')],
  };
}

function state(over: Partial<OverlayState> = {}): OverlayState {
  return { roomVisibility: { vault: false }, ventsVisible: false, ...over };
}

const poiIds = (m: OverlayModel) => m.pois.map((p) => p.poi.id).join(',');
const ghosts = (m: OverlayModel) => m.pois.map((p) => `${p.poi.id}:${p.ghost}`).join(',');
const groupKeys = (m: OverlayModel) => m.detailGroups.map((g) => `${g.roomId ?? 'exterior'}:${g.ghost}`).join(',');
const groupEntryIds = (m: OverlayModel, roomId: string | null) =>
  m.detailGroups.find((g) => g.roomId === roomId)?.entries.map((e) => e.id).join(',');

describe('POIs', () => {
  it('player: a hidden-room POI is absent, a visible-room and an unknown-room POI are present (2D parity)', () => {
    const model = buildOverlayModel(input(), PLAYER, state());
    expect(poiIds(model)).toBe('p-bridge,p-unknown');
  });

  it('player: a POI whose room is not a string is dropped', () => {
    const bad = input();
    bad.poi.push({ ...poi('p-bad', 'bridge'), room: 5 as unknown as string });
    expect(poiIds(buildOverlayModel(bad, PLAYER, state()))).toBe('p-bridge,p-unknown');
  });

  it('GM: every POI is present, the hidden-room one ghost', () => {
    const model = buildOverlayModel(input(), GM, state());
    expect(ghosts(model)).toBe('p-bridge:false,p-vault:true,p-unknown:false');
  });
});

describe('detail lines', () => {
  it('player: exterior is always present, interior only for a present room, a dangling room entry is absent', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const model = buildOverlayModel(input(), PLAYER, state());
    expect(groupKeys(model)).toBe('exterior:false,bridge:false');
    expect(groupEntryIds(model, null)).toBe('ext');
    expect(groupEntryIds(model, 'bridge')).toBe('in-bridge');
    const everyId = model.detailGroups.flatMap((g) => g.entries.map((e) => e.id)).join(',');
    expect(everyId).not.toContain('dangling');
    expect(everyId).not.toContain('in-vault');
  });

  it('GM: every room group is present with hidden rooms ghost, the dangling entry shows as exterior, one warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const model = buildOverlayModel(input(), GM, state());
    expect(groupKeys(model)).toBe('exterior:false,bridge:false,vault:true');
    expect(groupEntryIds(model, null)).toBe('ext,dangling');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('presentRoomIds', () => {
  it('overrides roomVisibility for a player: a mid-hide room keeps its items, a room outside the set has none', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const model = buildOverlayModel(input(), PLAYER, state({ presentRoomIds: new Set(['vault']) }));
    expect(poiIds(model)).toBe('p-vault');
    expect(groupKeys(model)).toBe('exterior:false,vault:false');
    expect(groupEntryIds(model, 'vault')).toBe('in-vault');
  });

  it('does not change what the GM sees', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const model = buildOverlayModel(input(), GM, state({ presentRoomIds: new Set(['bridge']) }));
    expect(ghosts(model)).toBe('p-bridge:false,p-vault:true,p-unknown:false');
  });
});

describe('vents', () => {
  it('player: null while ventsVisible is false, the full list when true', () => {
    expect(buildOverlayModel(input(), PLAYER, state({ ventsVisible: false })).vents).toBeNull();
    const shown = buildOverlayModel(input(), PLAYER, state({ ventsVisible: true })).vents;
    expect(shown?.entries.map((v) => v.id).join(',')).toBe('vent1');
    expect(shown?.ghost).toBe(false);
  });

  it('player: a leaked vent list is still withheld while ventsVisible is false', () => {
    const leaked = input();
    leaked.vents.push({ id: 'vent2', points: [[1, 1], [3, 1]] });
    expect(buildOverlayModel(leaked, PLAYER, state({ ventsVisible: false })).vents).toBeNull();
  });

  it('GM: always the list, ghost while ventsVisible is false and solid when true', () => {
    const hidden = buildOverlayModel(input(), GM, state({ ventsVisible: false })).vents;
    expect(hidden?.entries.map((v) => v.id).join(',')).toBe('vent1');
    expect(hidden?.ghost).toBe(true);
    expect(buildOverlayModel(input(), GM, state({ ventsVisible: true })).vents?.ghost).toBe(false);
  });
});

describe('purity', () => {
  it('never mutates its input', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const source = input();
    const before = JSON.stringify(source);
    buildOverlayModel(source, PLAYER, state({ ventsVisible: true }));
    buildOverlayModel(source, GM, state());
    expect(JSON.stringify(source)).toBe(before);
  });

  it('an empty overlay gives an empty model without warnings', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const empty: EncounterOverlayInput = { deckId: '', rooms: [], details: [], vents: [], poi: [] };
    for (const viewer of [PLAYER, GM]) {
      const model = buildOverlayModel(empty, viewer, state({ ventsVisible: true }));
      expect(model.detailGroups.length).toBe(0);
      expect(model.pois.length).toBe(0);
      expect(model.vents).toBeNull();
    }
    expect(warn).not.toHaveBeenCalled();
  });
});
