/**
 * doorIcons — the door status glyph table (Phase 39 plan 04, D-08, T-39-11).
 * Pure data: draw ops in a 64 by 64 box, keyed on the one DOOR_STATUSES list.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { COLORS } from '@/components/domain/encounter/renderer/mapColors';
import { styleFor } from '@/components/domain/hologram/hologramStyle';
import { DOOR_STATUSES } from '../contract';
import { DOOR_ICON_SPECS, doorIconSpec, type IconOp } from '../generate/doorIcons';

/** Upper-case words quoted on the line that assigns DOOR_STATUSES in the Python contract. */
function pythonStatusWords(): string[] {
  const text = readFileSync(resolve(process.cwd(), 'core/door_contract.py'), 'utf8');
  const line = text.split('\n').find((l) => /^DOOR_STATUSES\s*=/.test(l)) ?? '';
  return [...line.matchAll(/['"]([A-Z]+)['"]/g)].map((m) => m[1]);
}

/** Every coordinate an op touches, so the box check covers all op kinds. */
function extentOf(op: IconOp): number[] {
  switch (op.op) {
    case 'line':
      return [op.x1, op.y1, op.x2, op.y2];
    case 'polyline':
      return op.points.flat();
    case 'rect':
      return [op.x, op.y, op.x + op.w, op.y + op.h];
    case 'arc':
      return [op.cx - op.r, op.cy - op.r, op.cx + op.r, op.cy + op.r];
  }
}

describe('DOOR_ICON_SPECS', () => {
  it('has exactly the keys of DOOR_STATUSES, in order, and equals the Python status list', () => {
    expect(Object.keys(DOOR_ICON_SPECS).join(',')).toBe(DOOR_STATUSES.join(','));
    const python = pythonStatusWords();
    expect(python.length).toBeGreaterThanOrEqual(5);
    expect([...python].sort().join(',')).toBe([...Object.keys(DOOR_ICON_SPECS)].sort().join(','));
    for (const status of DOOR_STATUSES) expect(DOOR_ICON_SPECS[status]?.status).toBe(status);
  });

  it('gives each status its own shape, with ops inside the 0 to 64 box', () => {
    const shapes = DOOR_STATUSES.map((s) => DOOR_ICON_SPECS[s].shape);
    expect(new Set(shapes).size).toBe(DOOR_STATUSES.length);
    for (const status of DOOR_STATUSES) {
      const { ops } = DOOR_ICON_SPECS[status];
      expect(ops.length, status).toBeGreaterThan(0);
      for (const value of ops.flatMap(extentOf)) {
        expect(Number.isFinite(value), status).toBe(true);
        expect(value, status).toBeGreaterThanOrEqual(0);
        expect(value, status).toBeLessThanOrEqual(64);
      }
    }
  });

  it('colours OPEN and CLOSED neutral, LOCKED amber, SEALED and DAMAGED hazard', () => {
    const neutral = styleFor({ janus_type: 'room' })?.color;
    expect(neutral).toBeDefined();
    expect(DOOR_ICON_SPECS.OPEN.colour).toBe(neutral);
    expect(DOOR_ICON_SPECS.CLOSED.colour).toBe(neutral);
    expect(DOOR_ICON_SPECS.LOCKED.colour).toBe(COLORS.amber);
    expect(DOOR_ICON_SPECS.SEALED.colour).toBe(COLORS.hazard);
    expect(DOOR_ICON_SPECS.DAMAGED.colour).toBe(COLORS.hazard);
  });
});

describe('doorIconSpec', () => {
  it('returns the spec for a known status', () => {
    expect(doorIconSpec('LOCKED')).toBe(DOOR_ICON_SPECS.LOCKED);
  });

  it('falls back to the CLOSED spec for undefined and for an unknown word', () => {
    expect(doorIconSpec(undefined)).toBe(DOOR_ICON_SPECS.CLOSED);
    expect(doorIconSpec('AJAR')).toBe(DOOR_ICON_SPECS.CLOSED);
    expect(doorIconSpec(7)).toBe(DOOR_ICON_SPECS.CLOSED);
    expect(doorIconSpec('toString')).toBe(DOOR_ICON_SPECS.CLOSED);
  });
});
