/**
 * labelAnchors: where room labels sit in ship-root space and which rooms get one (Phase 39 plan 14, VIEW-05,
 * D-R5). A player labels only the rooms present in the model; the GM labels every room, hidden ones as ghosts.
 */
import { describe, expect, it } from 'vitest';
import { ROOM_T } from '../../scene/contract';
import { roomLabelAnchors } from '../labelAnchors';
import type { GridRoom } from '@/types/encounterMap';

const centre = { cx: 10, cy: 10 };
const floorYOf = (id: string) => (id === 'upper' ? 3.2 : 0);

const rect = (id: string, name: string, extra: Partial<GridRoom> = {}): GridRoom => ({
  id,
  name,
  rects: [{ x: 2, y: 4, w: 4, h: 2 }],
  ...extra,
});

describe('roomLabelAnchors position', () => {
  it('places the label at the room centre plus label_offset, just above the room slab', () => {
    const [a] = roomLabelAnchors([rect('upper', 'BRIDGE', { label_offset: [1, -1] })], centre, floorYOf, {
      presentRoomIds: null,
      roomVisibility: {},
    });
    expect(a.id).toBe('upper');
    expect(a.position[0]).toBeCloseTo(-5, 6);
    expect(a.position[1]).toBeCloseTo(3.2 + ROOM_T + 0.02, 6);
    expect(a.position[2]).toBeCloseTo(-6, 6);
  });

  it('gives a room without a name no label, and keeps the lines of a multi-line name', () => {
    const anchors = roomLabelAnchors([rect('a', ''), rect('b', 'MESS\nHALL')], centre, floorYOf, {
      presentRoomIds: null,
      roomVisibility: {},
    });
    expect(anchors.map((x) => x.id)).toEqual(['b']);
    expect(anchors[0].text).toBe('MESS\nHALL');
  });
});

describe('roomLabelAnchors visibility', () => {
  const rooms = [rect('a', 'ALPHA'), rect('b', 'BRAVO'), rect('c', 'CHARLIE')];

  it('labels only the present rooms for a player, none of them ghosts', () => {
    const anchors = roomLabelAnchors(rooms, centre, floorYOf, {
      presentRoomIds: new Set(['a', 'c']),
      roomVisibility: { a: true, b: false },
    });
    expect(anchors.map((x) => x.id)).toEqual(['a', 'c']);
    expect(anchors.every((x) => x.ghost === false)).toBe(true);
  });

  it('labels every room for the GM with ghost set on hidden rooms', () => {
    const anchors = roomLabelAnchors(rooms, centre, floorYOf, {
      presentRoomIds: null,
      roomVisibility: { b: false },
    });
    expect(anchors.map((x) => [x.id, x.ghost])).toEqual([
      ['a', false],
      ['b', true],
      ['c', false],
    ]);
  });

  it('labels nothing for a player with an empty present set', () => {
    expect(
      roomLabelAnchors(rooms, centre, floorYOf, { presentRoomIds: new Set(), roomVisibility: {} }),
    ).toEqual([]);
  });
});
