import { describe, expect, it } from 'vitest';
import { COLORS } from '../../encounter/renderer/mapColors';
import { DEFAULT_EDGE_ANGLE, DOOR_ALERT_STATUSES, edgeAngle, isRevealed, roomsOf, styleFor } from '../hologramStyle';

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

  it('styles explicit outline line sets', () => {
    expect(styleFor({ janus_type: 'outline' })).toMatchObject({ fill: 0 });
  });

  it('picks the outline crease angle per node', () => {
    expect(edgeAngle({ janus_type: 'hull' })).toBe(DEFAULT_EDGE_ANGLE);
    expect(edgeAngle({ janus_type: 'hull', edge_angle: 1 })).toBe(1);
    expect(edgeAngle({ janus_type: 'hull', edge_angle: -3 })).toBe(DEFAULT_EDGE_ANGLE);
    expect(edgeAngle({ janus_type: 'hull', edge_style: 'none', edge_angle: 1 })).toBeNull();
  });
});

describe('DOOR_ALERT_STATUSES', () => {
  it('holds exactly LOCKED, SEALED and DAMAGED (D-05, D-07)', () => {
    expect([...DOOR_ALERT_STATUSES].sort()).toEqual(['DAMAGED', 'LOCKED', 'SEALED']);
  });
});
