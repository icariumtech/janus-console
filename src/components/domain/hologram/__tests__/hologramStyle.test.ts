import { describe, expect, it } from 'vitest';
import { COLORS } from '../../encounter/renderer/mapColors';
import { DOOR_STATUSES } from '../../../../types/encounterMap';
import {
  DEFAULT_EDGE_ANGLE,
  DOOR_ALERT_STATUSES,
  HIDDEN_ROOM_DIM,
  OTHER_DECK_DIM,
  edgeAngle,
  isRevealed,
  nodeDim,
  roomsOf,
  styleFor,
} from '../hologramStyle';

describe('styleFor', () => {
  it('colors rooms by accent and leaves unknown nodes undrawn', () => {
    expect(styleFor({ janus_type: 'room', accent: 'hazard' })?.color).toBe(COLORS.hazard);
    expect(styleFor({ janus_type: 'room', accent: 'amber' })?.color).toBe(COLORS.amberBright);
    expect(styleFor({ janus_type: 'corridor' })?.color).toBe(COLORS.teal);
    expect(styleFor({})).toBeNull();
    expect(styleFor({ janus_type: 'ship' })).toBeNull();
  });

  it('turns sealed and damaged doors to hazard', () => {
    const door = { janus_type: 'door', door_id: 'd1', door_type: 'standard' };
    for (const status of ['SEALED', 'DAMAGED'] as const) {
      expect(styleFor(door, { d1: status })?.color).toBe(COLORS.hazard);
    }
    expect(styleFor(door, { d1: 'CLOSED' })?.color).not.toBe(COLORS.hazard);
    expect(styleFor({ ...door, door_type: 'airlock' })?.color).toBe(COLORS.amber);
  });

  it('turns a locked door amber with the alert fill and edge weight (D-08, D-R5)', () => {
    const door = { janus_type: 'door', door_id: 'd1', door_type: 'standard' };
    const locked = styleFor(door, { d1: 'LOCKED' });
    expect(locked?.color).toBe(COLORS.amber);
    expect(locked?.fill).toBe(0.35);
    expect(locked?.edge).toBe(2.4);
  });

  it('leaves open and closed doors unchanged', () => {
    const door = { janus_type: 'door', door_id: 'd1', door_type: 'standard' };
    const closed = styleFor(door, { d1: 'CLOSED' });
    const open = styleFor(door, { d1: 'OPEN' });
    expect(closed?.color).toBe('#7aa5a5');
    expect(closed?.fill).toBe(0.25);
    expect(open?.color).toBe('#7aa5a5');
    expect(open?.fill).toBe(0.08);
    expect(closed?.edge).toBe(1.8);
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
  it('holds exactly DAMAGED and SEALED; LOCKED is amber, not an alert status (D-08, D-R5)', () => {
    expect([...DOOR_ALERT_STATUSES].sort().join(',')).toBe('DAMAGED,SEALED');
    for (const status of DOOR_ALERT_STATUSES) expect(DOOR_STATUSES).toContain(status);
  });
});

describe('nodeDim (shared dim rule, GEN-05)', () => {
  it('exports the two dim constants', () => {
    expect(HIDDEN_ROOM_DIM).toBe(0.22);
    expect(OTHER_DECK_DIM).toBe(0.3);
  });

  it('is 1 for a revealed node on the current deck', () => {
    expect(nodeDim({ revealed: true, otherDeck: false })).toBe(1);
  });

  it('dims a hidden room to 0.22 and another deck to 0.3', () => {
    expect(nodeDim({ revealed: false, otherDeck: false })).toBe(0.22);
    expect(nodeDim({ revealed: true, otherDeck: true })).toBe(0.3);
  });

  it('multiplies the two when a hidden room is on another deck', () => {
    expect(nodeDim({ revealed: false, otherDeck: true })).toBeCloseTo(0.066, 9);
  });
});

describe('hull_cap style (D-06)', () => {
  it('draws the cap faint: fill 0.02', () => {
    expect(styleFor({ janus_type: 'hull_cap' })?.fill).toBe(0.02);
  });

  it('draws the cap in teal with no edge line', () => {
    expect(styleFor({ janus_type: 'hull_cap' })?.color).toBe(COLORS.teal);
    expect(styleFor({ janus_type: 'hull_cap' })?.edge).toBe(0);
  });

  it('leaves the existing results unchanged', () => {
    expect(styleFor({ janus_type: 'hull' })).toEqual({ color: COLORS.teal, fill: 0.05, edge: 1.4 });
    expect(styleFor({ janus_type: 'deck_floor' })).toEqual({ color: COLORS.hullFill, fill: 0.35, edge: 0.5 });
    expect(styleFor({ janus_type: 'room' })).toMatchObject({ fill: 0.06, edge: 1.5 });
    expect(styleFor({ janus_type: 'corridor' })).toEqual({ color: COLORS.teal, fill: 0.05, edge: 0.9 });
    expect(styleFor({ janus_type: 'door', door_type: 'standard' })).toMatchObject({ fill: 0.25, edge: 1.8 });
  });
});
