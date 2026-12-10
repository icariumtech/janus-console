/**
 * tokenGlyphContent (Phase 40 plan 06 task 3; D-06, D-07, TOKN-09): each active status draws its own shape in
 * its fixed slot, screen-sized so it never vanishes edge-on, as at most one draw call per status.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { TokenData, TokenStatus } from '@/types/encounterMap';
import { ROOM_T } from '../../scene/contract';
import { countDrawCalls } from '../../scene/drawBudget';
import { DISC_LIFT, RIM_RADIUS } from '../tokenContent';
import { buildGlyphContent } from '../tokenGlyphContent';
import { GLYPH_SPECS } from '../tokenGlyphs';
import type { TokenEntry } from '../tokenVisibility';

const CENTRE = { cx: 10, cy: 20 };
const FLOOR_Y = 3;

function entry(id: string, x: number, y: number, status: TokenStatus[], dim = 1): TokenEntry {
  const token: TokenData = { type: 'npc', x, y, name: id, status, image_url: '', room_id: '' };
  return { id, token, dim };
}

function build(entries: TokenEntry[]) {
  return buildGlyphContent({ entries, centre: CENTRE, floorY: FLOOR_Y });
}

function points(group: THREE.Group): THREE.Points[] {
  const found: THREE.Points[] = [];
  group.traverse((o) => {
    if ((o as THREE.Points).isPoints) found.push(o as THREE.Points);
  });
  return found;
}

function rings(group: THREE.Group): THREE.LineSegments[] {
  const found: THREE.LineSegments[] = [];
  group.traverse((o) => {
    if ((o as THREE.LineSegments).isLineSegments) found.push(o as THREE.LineSegments);
  });
  return found;
}

const byStatus = (group: THREE.Group, status: string) => points(group).find((p) => p.userData.status === status)!;
const at = (p: THREE.Points, i = 0) => new THREE.Vector3().fromBufferAttribute(p.geometry.getAttribute('position') as THREE.BufferAttribute, i);

describe('buildGlyphContent: one draw call per status (Test 1)', () => {
  it('gives one Points per status present: wounded, dead and stunned are three draw calls', () => {
    const content = build([entry('a', 1, 1, ['wounded']), entry('b', 2, 1, ['dead']), entry('c', 3, 1, ['stunned'])]);
    expect(points(content.group)).toHaveLength(3);
    expect(rings(content.group)).toHaveLength(0);
    expect(content.drawCalls).toBe(3);
    content.dispose();
  });

  it('adds one dashed ring LineSegments for panicked, and four statuses are at most four calls however many tokens carry them', () => {
    const entries: TokenEntry[] = [];
    for (let i = 0; i < 10; i += 1) entries.push(entry(`t${i}`, i, 1, ['wounded', 'dead', 'panicked', 'stunned']));
    const content = build(entries);
    expect(rings(content.group)).toHaveLength(1);
    expect(points(content.group)).toHaveLength(3);
    expect(content.drawCalls).toBe(4);
    expect(countDrawCalls(content.group)).toBe(4);
    for (const p of points(content.group)) expect(p.geometry.getAttribute('position').count).toBe(10);
    content.dispose();
  });

  it('draws nothing for no tokens, no statuses, hidden, or an unknown status', () => {
    expect(build([]).drawCalls).toBe(0);
    const content = build([entry('a', 1, 1, []), entry('b', 2, 1, ['hidden']), entry('c', 3, 1, ['flying' as TokenStatus])]);
    expect(content.group.children).toHaveLength(0);
    expect(content.drawCalls).toBe(0);
    content.dispose();
  });
});

describe('buildGlyphContent: the fixed slots (Test 2)', () => {
  const cell = { x: 4, y: 7 };
  const centreWorld = { x: cell.x + 0.5 - CENTRE.cx, z: cell.y + 0.5 - CENTRE.cy };
  const discY = FLOOR_Y + ROOM_T + DISC_LIFT;

  it('puts the dot top-right, the X centred and the bolt top-left of the disc centre', () => {
    const content = build([entry('a', cell.x, cell.y, ['wounded', 'dead', 'stunned'])]);
    const dot = at(byStatus(content.group, 'wounded'));
    const cross = at(byStatus(content.group, 'dead'));
    const bolt = at(byStatus(content.group, 'stunned'));
    expect(dot.x).toBeGreaterThan(centreWorld.x);
    expect(dot.z).toBeLessThan(centreWorld.z);
    expect(bolt.x).toBeLessThan(centreWorld.x);
    expect(bolt.z).toBeLessThan(centreWorld.z);
    expect(cross.x).toBeCloseTo(centreWorld.x, 6);
    expect(cross.z).toBeCloseTo(centreWorld.z, 6);
    content.dispose();
  });

  it('lifts every glyph above the disc so the disc never hides it', () => {
    const content = build([entry('a', cell.x, cell.y, ['wounded', 'dead', 'stunned', 'panicked'])]);
    for (const p of points(content.group)) expect(at(p).y).toBeGreaterThan(discY);
    const ring = rings(content.group)[0];
    expect(ring.geometry.getAttribute('position').getY(0)).toBeGreaterThan(discY);
    content.dispose();
  });

  it('draws the panicked ring on the rim radius in teal, never amber', () => {
    const content = build([entry('a', cell.x, cell.y, ['panicked'])]);
    const ring = rings(content.group)[0];
    const position = ring.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      const radius = Math.hypot(position.getX(i) - centreWorld.x, position.getZ(i) - centreWorld.z);
      expect(radius).toBeCloseTo(RIM_RADIUS, 5);
    }
    const spec = GLYPH_SPECS.find((g) => g.status === 'panicked')!;
    const colour = (ring.material as THREE.ShaderMaterial).uniforms.uColor.value as THREE.Color;
    expect(colour.getHex()).toBe(new THREE.Color(spec.colour).getHex());
    expect(colour.getHex()).not.toBe(new THREE.Color('#8b7355').getHex());
    // Dashed: the segments do not close the circle (gaps between them).
    expect(position.count / 2).toBeGreaterThan(1);
    const first = new THREE.Vector3().fromBufferAttribute(position as THREE.BufferAttribute, 1);
    const second = new THREE.Vector3().fromBufferAttribute(position as THREE.BufferAttribute, 2);
    expect(first.distanceTo(second)).toBeGreaterThan(0.05);
    content.dispose();
  });
});

describe('buildGlyphContent: screen size and opacity (Test 3)', () => {
  it('sizes the points in CSS px times the device pixel ratio, and a new ratio resizes without a rebuild', () => {
    const content = buildGlyphContent({ entries: [entry('a', 1, 1, ['wounded', 'stunned'])], centre: CENTRE, floorY: FLOOR_Y, dpr: 2 });
    const dot = byStatus(content.group, 'wounded');
    const bolt = byStatus(content.group, 'stunned');
    const sizeOf = (p: THREE.Points) => (p.material as THREE.ShaderMaterial).uniforms.uSize.value as number;
    expect(sizeOf(dot)).toBe(8 * 2);
    expect(sizeOf(bolt)).toBe(16 * 2);
    content.setDpr(3);
    expect(sizeOf(dot)).toBe(8 * 3);
    content.setDpr(Number.NaN);
    expect(sizeOf(dot)).toBe(8);
    content.dispose();
  });

  it('draws the dead X at opacity 0.7 and every other shape at 1', () => {
    const content = build([entry('a', 1, 1, ['wounded', 'dead', 'stunned'])]);
    const alpha = (p: THREE.Points) => (p.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).getX(0);
    expect(alpha(byStatus(content.group, 'dead'))).toBeCloseTo(0.7, 6);
    expect(alpha(byStatus(content.group, 'wounded'))).toBe(1);
    expect(alpha(byStatus(content.group, 'stunned'))).toBe(1);
    content.dispose();
  });

  it('shares the token fade: setAlphas scales each glyph by its token alpha and dim, and a uOpacity uniform exists', () => {
    const content = build([entry('a', 1, 1, ['dead', 'panicked']), entry('b', 2, 1, ['dead'], 0.5)]);
    const dead = byStatus(content.group, 'dead');
    const alpha = dead.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    expect((dead.material as THREE.ShaderMaterial).uniforms.uOpacity.value).toBe(1);
    content.setAlphas(new Map([['a', 0.5], ['b', 1]]));
    expect(alpha.getX(0)).toBeCloseTo(0.5 * 0.7, 6);
    expect(alpha.getX(1)).toBeCloseTo(1 * 0.5 * 0.7, 6);
    const ring = rings(content.group)[0];
    expect((ring.geometry.getAttribute('aAlpha') as THREE.BufferAttribute).getX(0)).toBeCloseTo(0.5, 6);
    content.dispose();
  });

  it('skips a token with a bad cell without throwing and frees resources on dispose', () => {
    const content = build([entry('a', Number.NaN, 1, ['dead']), entry('b', 2.5, 1, ['dead']), entry('c', 2, 1, ['dead'])]);
    const dead = byStatus(content.group, 'dead');
    expect(dead.geometry.getAttribute('position').count).toBe(1);
    let freed = 0;
    dead.geometry.addEventListener('dispose', () => (freed += 1));
    (dead.material as THREE.Material).addEventListener('dispose', () => (freed += 1));
    content.dispose();
    expect(freed).toBe(2);
    expect(() => content.dispose()).not.toThrow();
  });
});

describe('buildGlyphContent: hidden status (Test 4)', () => {
  it('draws no glyph for a hidden token whose only status is hidden, and keeps the other statuses of a GM-dimmed one', () => {
    const content = build([entry('a', 1, 1, ['hidden']), entry('b', 2, 1, ['hidden', 'wounded'], 0.22)]);
    const wounded = points(content.group);
    expect(wounded).toHaveLength(1);
    expect(wounded[0].geometry.getAttribute('position').count).toBe(1);
    expect((wounded[0].geometry.getAttribute('aAlpha') as THREE.BufferAttribute).getX(0)).toBeCloseTo(0.22, 6);
    content.dispose();
  });
});
