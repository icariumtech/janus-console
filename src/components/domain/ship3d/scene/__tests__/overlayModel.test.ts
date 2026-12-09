/**
 * overlayModel — what each viewer may see of POIs, vents and detail lines (Phase 39 plan 04).
 * This is the fog contract for the overlays (VIEW-03, VIEW-05, DET-04, T-39-09), tested without WebGL.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetailEntry, PoiData, VentPath } from '@/types/encounterMap';
import type { EncounterOverlayInput } from '../overlayInput';
import {
  buildOverlayModel,
  createOverlayRetention,
  drawnHiddenRoomIds,
  type OverlayModel,
  type OverlayState,
} from '../overlayModel';

const PLAYER = { kind: 'player' } as const;
const GM = { kind: 'gm' } as const;

beforeEach(() => {
  // partitionDetails warns on a dangling room; keep the run quiet (individual tests assert the count).
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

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
    const model = buildOverlayModel(input(), PLAYER, state());
    expect(groupKeys(model)).toBe('exterior:false,bridge:false');
    expect(groupEntryIds(model, null)).toBe('ext');
    expect(groupEntryIds(model, 'bridge')).toBe('in-bridge');
    const everyId = model.detailGroups.flatMap((g) => g.entries.map((e) => e.id)).join(',');
    expect(everyId).not.toContain('dangling');
    expect(everyId).not.toContain('in-vault');
  });

  it('GM: every room group is present with hidden rooms ghost, the dangling entry shows as exterior, one warning', () => {
    const warn = vi.spyOn(console, 'warn');
    const model = buildOverlayModel(input(), GM, state());
    expect(groupKeys(model)).toBe('exterior:false,bridge:false,vault:true');
    expect(groupEntryIds(model, null)).toBe('ext,dangling');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('presentRoomIds', () => {
  it('overrides roomVisibility for a player: a mid-hide room keeps its items, a room outside the set has none', () => {
    const model = buildOverlayModel(input(), PLAYER, state({ presentRoomIds: new Set(['vault']) }));
    expect(poiIds(model)).toBe('p-vault');
    expect(groupKeys(model)).toBe('exterior:false,vault:false');
    expect(groupEntryIds(model, 'vault')).toBe('in-vault');
  });

  it('does not change what the GM sees', () => {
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
    const source = input();
    const before = JSON.stringify(source);
    buildOverlayModel(source, PLAYER, state({ ventsVisible: true }));
    buildOverlayModel(source, GM, state());
    expect(JSON.stringify(source)).toBe(before);
  });

  it('an empty overlay gives an empty model without warnings', () => {
    const warn = vi.spyOn(console, 'warn');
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

describe('retention of a hiding room (plan 39-18, G-39-6, T-39-47)', () => {
  const BOTH = new Set(['bridge', 'vault']);
  const BRIDGE_ONLY = new Set(['bridge']);
  const SCOPE = { viewer: 'player' as const, deckId: 'main' };

  /** The model of a player who sees both rooms. */
  const before = () => buildOverlayModel(input(), PLAYER, { roomVisibility: {}, presentRoomIds: BOTH, ventsVisible: false });

  /** The model right after the GM hid the vault: the server withheld its POI, the vault is still drawn. */
  function after(opts: { keepLine?: boolean; drawn?: ReadonlySet<string>; ventsVisible?: boolean } = {}): OverlayModel {
    const next = input();
    next.poi = next.poi.filter((p) => p.room !== 'vault');
    if (opts.keepLine === false) next.details = next.details.filter((d) => d.room !== 'vault');
    return buildOverlayModel(next, PLAYER, {
      roomVisibility: { vault: false },
      presentRoomIds: opts.drawn ?? BOTH,
      ventsVisible: opts.ventsVisible ?? false,
    });
  }

  const hidden = { vault: false } as const;

  it('drawnHiddenRoomIds lists only rooms that are drawn and explicitly hidden', () => {
    expect([...drawnHiddenRoomIds(BOTH, { vault: false })]).toEqual(['vault']);
    expect([...drawnHiddenRoomIds(BRIDGE_ONLY, { vault: false })]).toEqual([]);
    expect([...drawnHiddenRoomIds(BOTH, {})]).toEqual([]);
    expect([...drawnHiddenRoomIds(BOTH, { vault: true })]).toEqual([]);
  });

  it('Test A: a hiding room keeps its POI and its detail group, and a group already in the base is not doubled', () => {
    const retention = createOverlayRetention();
    retention.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });

    const withoutLine = retention.apply(after({ keepLine: false }), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden });
    expect(poiIds(withoutLine)).toBe('p-bridge,p-vault');
    expect(groupKeys(withoutLine)).toBe('exterior:false,bridge:false,vault:false');
    expect(groupEntryIds(withoutLine, 'vault')).toBe('in-vault');

    const retention2 = createOverlayRetention();
    retention2.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });
    const withLine = retention2.apply(after(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden });
    expect(withLine.detailGroups.filter((g) => g.roomId === 'vault')).toHaveLength(1);
    expect(poiIds(withLine)).toBe('p-bridge,p-vault');
  });

  it('Test B: the items drop in the apply call where the room leaves the drawn set and never come back', () => {
    const retention = createOverlayRetention();
    retention.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });
    retention.apply(after(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden });

    const over = retention.apply(after({ drawn: BRIDGE_ONLY, keepLine: false }), {
      ...SCOPE,
      drawnRoomIds: BRIDGE_ONLY,
      roomVisibility: hidden,
    });
    expect(poiIds(over)).toBe('p-bridge');
    expect(groupKeys(over)).toBe('exterior:false,bridge:false');

    // A later call that lists the room as drawn and hidden again has nothing to bring back.
    const again = retention.apply(after({ keepLine: false }), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden });
    expect(poiIds(again)).toBe('p-bridge');
    expect(groupKeys(again)).toBe('exterior:false,bridge:false');
  });

  it('Test C: a recompute during the same fall keeps the items, and a cascade drops each room at its own end', () => {
    /** The base as the server and the controller make it: withheld vault POI, presence from the drawn set. */
    const baseFor = (drawn: ReadonlySet<string>, visibility: Record<string, boolean>): OverlayModel => {
      const next = input();
      next.poi = next.poi.filter((p) => visibility[p.room as string] !== false);
      return buildOverlayModel(next, PLAYER, { roomVisibility: visibility, presentRoomIds: drawn, ventsVisible: false });
    };
    const retention = createOverlayRetention();
    retention.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });

    // Both rooms hide in a cascade. The vault is drawn through the whole window, the bridge ends first.
    const both = { vault: false, bridge: false };
    const first = retention.apply(baseFor(BOTH, both), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: both });
    expect(poiIds(first)).toBe('p-bridge,p-vault');
    const afterBridge = new Set(['vault']);
    const second = retention.apply(baseFor(afterBridge, both), { ...SCOPE, drawnRoomIds: afterBridge, roomVisibility: both });
    expect(poiIds(second)).toBe('p-vault');
    // A plain recompute of the same fall keeps the vault item.
    const third = retention.apply(baseFor(afterBridge, both), { ...SCOPE, drawnRoomIds: afterBridge, roomVisibility: both });
    expect(poiIds(third)).toBe('p-vault');
    const none = new Set<string>();
    const done = retention.apply(baseFor(none, both), { ...SCOPE, drawnRoomIds: none, roomVisibility: both });
    expect(poiIds(done)).toBe('');
    expect(done.detailGroups.filter((g) => g.roomId !== null)).toEqual([]);
  });

  it('Test D: nothing is retained for a never-seen room, an undrawn room, the GM, another deck or after reset (T-39-47)', () => {
    // Never in a previous model: hidden and drawn, but there is nothing to keep.
    const fresh = createOverlayRetention();
    expect(poiIds(fresh.apply(after(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden }))).toBe('p-bridge');

    // Hidden but not in the drawn set (fall over, or reduced motion which never lists it).
    const undrawn = createOverlayRetention();
    undrawn.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });
    expect(poiIds(undrawn.apply(after({ drawn: BRIDGE_ONLY }), { ...SCOPE, drawnRoomIds: BRIDGE_ONLY, roomVisibility: hidden }))).toBe(
      'p-bridge',
    );

    // GM: base back unchanged even with a non-empty hiding set.
    const gm = createOverlayRetention();
    const gmBase = buildOverlayModel(input(), GM, { roomVisibility: hidden, ventsVisible: false });
    gm.apply(gmBase, { viewer: 'gm', deckId: 'main', drawnRoomIds: BOTH, roomVisibility: hidden });
    expect(gm.apply(gmBase, { viewer: 'gm', deckId: 'main', drawnRoomIds: BOTH, roomVisibility: hidden })).toBe(gmBase);

    // A different deck id retains nothing.
    const deck = createOverlayRetention();
    deck.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });
    expect(poiIds(deck.apply(after(), { ...SCOPE, deckId: 'other', drawnRoomIds: BOTH, roomVisibility: hidden }))).toBe('p-bridge');

    // reset() retains nothing.
    const reset = createOverlayRetention();
    reset.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });
    reset.reset();
    expect(poiIds(reset.apply(after(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden }))).toBe('p-bridge');
  });

  it('Test E: vents are the base vents in every case, nothing is mutated, and no hiding room returns the base itself', () => {
    const retention = createOverlayRetention();
    retention.apply(before(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} });

    for (const ventsVisible of [false, true]) {
      const base = after({ ventsVisible });
      const baseSnapshot = JSON.stringify(base);
      const result = retention.apply(base, { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden });
      expect(result.vents).toBe(base.vents);
      expect(result.vents === null).toBe(!ventsVisible);
      expect(JSON.stringify(base)).toBe(baseSnapshot);
      expect(result).not.toBe(base);
    }

    const prior = before();
    const priorSnapshot = JSON.stringify(prior);
    const r2 = createOverlayRetention();
    expect(r2.apply(prior, { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: {} })).toBe(prior);
    r2.apply(after(), { ...SCOPE, drawnRoomIds: BOTH, roomVisibility: hidden });
    expect(JSON.stringify(prior)).toBe(priorSnapshot);

    const settled = after({ drawn: BRIDGE_ONLY });
    expect(r2.apply(settled, { ...SCOPE, drawnRoomIds: BRIDGE_ONLY, roomVisibility: hidden })).toBe(settled);
  });
});
