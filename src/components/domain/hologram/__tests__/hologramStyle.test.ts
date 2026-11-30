import { describe, expect, it } from 'vitest';
import { COLORS } from '../../encounter/renderer/mapColors';
import { isRevealed, roomsOf, styleFor, wantsEdges } from '../hologramStyle';

describe('styleFor', () => {
  it('colors rooms by accent and leaves unknown nodes undrawn', () => {
    expect(styleFor({ janus_type: 'room', accent: 'hazard' })?.color).toBe(COLORS.hazard);
    expect(styleFor({ janus_type: 'room', accent: 'amber' })?.color).toBe(COLORS.amberBright);
    expect(styleFor({ janus_type: 'corridor' })?.color).toBe(COLORS.teal);
    expect(styleFor({})).toBeNull();
    expect(styleFor({ janus_type: 'ship' })).toBeNull();
  });

  it('turns locked, sealed and damaged doors to hazard', () => {
    const door = { janus_type: 'door', door_id: 'd1', door_type: 'standard' };
    for (const status of ['LOCKED', 'SEALED', 'DAMAGED'] as const) {
      expect(styleFor(door, { d1: status })?.color).toBe(COLORS.hazard);
    }
    expect(styleFor(door, { d1: 'CLOSED' })?.color).not.toBe(COLORS.hazard);
    expect(styleFor({ ...door, door_type: 'airlock' })?.color).toBe(COLORS.amber);
  });
});

describe('fog of war', () => {
  it('maps nodes to the rooms they depend on', () => {
    expect(roomsOf({ janus_type: 'room', room_id: 'bridge' })).toEqual(['bridge']);
    expect(roomsOf({ janus_type: 'door', rooms: 'bridge,corridor_1' })).toEqual(['bridge', 'corridor_1']);
    expect(roomsOf({ janus_type: 'hull' })).toEqual([]);
  });

  it('matches the 2D rule: rooms visible unless hidden, doors visible if any room is', () => {
    const vis = { bridge: false, cargo: true };
    expect(isRevealed({ janus_type: 'room', room_id: 'bridge' }, vis)).toBe(false);
    expect(isRevealed({ janus_type: 'room', room_id: 'galley' }, vis)).toBe(true);
    expect(isRevealed({ janus_type: 'door', rooms: 'bridge,cargo' }, vis)).toBe(true);
    expect(isRevealed({ janus_type: 'door', rooms: 'bridge' }, vis)).toBe(false);
    expect(isRevealed({ janus_type: 'hull' }, { everything: false })).toBe(true);
  });

  it('draws crease outlines unless a node opts out with edge_style none', () => {
    expect(wantsEdges({ janus_type: 'hull' })).toBe(true);
    expect(wantsEdges({ janus_type: 'hull', edge_style: 'none' })).toBe(false);
    expect(wantsEdges({ janus_type: 'engine', edge_style: 'crease' })).toBe(true);
  });
});
