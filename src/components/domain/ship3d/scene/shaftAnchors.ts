/**
 * shaftAnchors: where each shaft stub sits for the picker and the labels, and which stubs a tap may use
 * (Phase 40 plan 11; VIEW-06, D-11, D-18, T-40-36).
 *
 * Pure: no React, no clock. Anchors are at the column's far end in ship-root space (above the deck for an up stub, below it for a
 * down stub), so a tap on the column end picks the stub. A stub is TAPPABLE only when its target deck is
 * known and is not the deck already shown; a continuation stub (no target) and a stub that leads nowhere new are
 * drawn but never pickable (D-11). Whether the viewer may tap at all is decided by the hub (isGM and a jump
 * callback), not here.
 */
import { gridToWorld, ROOM_T, type Centre } from './contract';
import { SHAFT_KIND_COLOUR } from '@/components/domain/encounter/renderer/mapColors';
import { STUB_REACH } from './shaftStubContent';
import type { ShaftStub } from './shaftStubs';

export interface ShaftAnchor {
  /** The stub id (`${shaft}|${direction}`). */
  id: string;
  /** Ship-root space, at the column's far end. */
  position: [number, number, number];
}

export interface ShaftLabelAnchor extends ShaftAnchor {
  text: string;
  /** The hover title (`Jump to <name>`). */
  title: string;
  /** 1, or the ghost dim of a GM stub in a hidden room. */
  dim: number;
  /** True for a down stub: its label hangs below the anchor instead of rising above it. */
  below: boolean;
  /** The kind colour of the column (ladder amber, elevator teal). */
  colour: string;
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

function columnEnd(stub: ShaftStub, centre: Centre, floorY: number): [number, number, number] | null {
  if (!finite(stub.x) || !finite(stub.y) || !finite(floorY) || !finite(centre?.cx) || !finite(centre?.cy)) return null;
  const [x, z] = gridToWorld(stub.x, stub.y, centre);
  return [x, floorY + ROOM_T + (stub.direction === 'up' ? STUB_REACH : -STUB_REACH), z];
}

/** The stubs a tap may jump through: a known target deck that is not the active one. */
export function jumpableStubs(stubs: readonly ShaftStub[], activeDeckId: string): ShaftStub[] {
  return stubs.filter((stub) => typeof stub.targetDeckId === 'string' && stub.targetDeckId !== '' && stub.targetDeckId !== activeDeckId);
}

/** Picker anchors, one per jumpable stub. */
export function shaftPickAnchors(stubs: readonly ShaftStub[], activeDeckId: string, centre: Centre, floorY: number): ShaftAnchor[] {
  const out: ShaftAnchor[] = [];
  for (const stub of jumpableStubs(stubs, activeDeckId)) {
    const position = columnEnd(stub, centre, floorY);
    if (position) out.push({ id: stub.id, position });
  }
  return out;
}

/** Label anchors, one per drawn stub (a label is shown whether or not the stub is tappable). */
export function shaftLabelAnchors(stubs: readonly ShaftStub[], centre: Centre, floorY: number): ShaftLabelAnchor[] {
  const out: ShaftLabelAnchor[] = [];
  for (const stub of stubs) {
    const position = columnEnd(stub, centre, floorY);
    if (position) {
      out.push({
        id: stub.id,
        position,
        text: stub.label,
        title: stub.title,
        dim: stub.dim,
        below: stub.direction === 'down',
        colour: SHAFT_KIND_COLOUR[stub.kind] ?? SHAFT_KIND_COLOUR.elevator,
      });
    }
  }
  return out;
}

/** The deck a tap on stub `id` jumps to, or null when the stub is unknown, has no target or leads to the active deck. */
export function jumpTargetOf(stubs: readonly ShaftStub[], activeDeckId: string, id: string): string | null {
  const stub = jumpableStubs(stubs, activeDeckId).find((s) => s.id === id);
  return stub ? (stub.targetDeckId as string) : null;
}
