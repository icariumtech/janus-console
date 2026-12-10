/**
 * tokenContent (Phase 40 plan 06 task 1): one InstancedMesh of discs per token type, built from the same
 * entries the fog rule lets through. A real deck stands in for the scene (no WebGL), so the cell centre, the
 * lift and the colour are checked on real room data.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { GridRoom, TokenData, TokenState, TokenType } from '@/types/encounterMap';
import { TOKEN_COLORS } from '@/components/domain/encounter/tokenConstants';
import { narrowToActiveDeck, sceneFloorY } from '../../scene/activeDeck';
import { buildSceneModel } from '../../scene/buildSceneModel';
import { ROOM_T, type Centre } from '../../scene/contract';
import { countDrawCalls } from '../../scene/drawBudget';
import { gmSceneInput } from '../../scene/sceneInput';
import { roomAtGrid } from '../../ui/roomPick';
import { deckById, loadShip } from '../../scene/__tests__/helpers/deckplanFixture';
import { buildTokenContent } from '../tokenContent';
import { visibleTokens } from '../tokenVisibility';

interface Deck {
  centre: Centre;
  floorY: number;
  rooms: GridRoom[];
}

function demeterDeck(): Deck {
  const { listing, decks } = loadShip('demeter');
  const deck = deckById(decks, 'deck_a');
  const model = buildSceneModel(narrowToActiveDeck(gmSceneInput(listing), deck.id), { kind: 'gm' }, { quiet: true });
  if (!model.centre) throw new Error('demeter deck_a has no centre');
  return { centre: model.centre, floorY: sceneFloorY(model), rooms: deck.rooms as GridRoom[] };
}

/** A cell whose centre lies inside the room: scanned over the room's own bounding box (rects or polygon). */
function cellOf(room: GridRoom, rooms: GridRoom[]): { x: number; y: number } {
  const points: [number, number][] = [
    ...(room.rects ?? []).flatMap((r): [number, number][] => [[r.x, r.y], [r.x + r.w, r.y + r.h]]),
    ...(room.polygon ?? []),
  ];
  if (points.length === 0) throw new Error(`room ${room.id} has no footprint`);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x += 1) {
      if (roomAtGrid(rooms, x + 0.5, y + 0.5) === room.id) return { x, y };
    }
  }
  throw new Error(`room ${room.id} holds no cell centre`);
}

function token(type: TokenType, x: number, y: number, over: Partial<TokenData> = {}): TokenData {
  return { type, x, y, name: type, status: [], image_url: '', room_id: '', ...over };
}

function meshes(group: THREE.Group): THREE.InstancedMesh[] {
  const found: THREE.InstancedMesh[] = [];
  group.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh) found.push(o as THREE.InstancedMesh);
  });
  return found;
}

describe('buildTokenContent: the tracer (a real deck, one token)', () => {
  it('draws one instance at the cell centre, lifted above the slab, in the player colour', () => {
    const { centre, floorY, rooms } = demeterDeck();
    const room = rooms[0];
    const cell = cellOf(room, rooms);
    const tokens: TokenState = { p1: token('player', cell.x, cell.y, { room_id: room.id }) };
    const entries = visibleTokens(tokens, {}, 'player');
    const content = buildTokenContent({ entries, centre, floorY });

    const found = meshes(content.group);
    expect(found).toHaveLength(1);
    expect(found[0].count).toBe(1);

    const matrix = new THREE.Matrix4();
    found[0].getMatrixAt(0, matrix);
    const position = new THREE.Vector3().setFromMatrixPosition(matrix);
    expect(position.x).toBeCloseTo(cell.x + 0.5 - centre.cx, 6);
    expect(position.y).toBeCloseTo(floorY + ROOM_T + 0.02, 6);
    expect(position.z).toBeCloseTo(cell.y + 0.5 - centre.cy, 6);

    const colour = new THREE.Color();
    found[0].getColorAt(0, colour);
    expect(colour.getHex()).toBe(new THREE.Color(TOKEN_COLORS.player).getHex());
    expect(content.drawCalls).toBe(1);
    expect(countDrawCalls(content.group)).toBe(1);
    content.dispose();
  });

  it('lays the disc flat with radius 0.45', () => {
    const { centre, floorY } = demeterDeck();
    const content = buildTokenContent({ entries: visibleTokens({ a: token('npc', 3, 3) }, {}, 'gm'), centre, floorY });
    const geometry = meshes(content.group)[0].geometry;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.max.x).toBeCloseTo(0.45, 6);
    expect(box.max.z).toBeCloseTo(0.45, 6);
    expect(box.max.y - box.min.y).toBeCloseTo(0, 6);
    content.dispose();
  });
});

describe('buildTokenContent: one InstancedMesh per type', () => {
  it('gives four meshes and four draw calls for four types, and none for no tokens', () => {
    const { centre, floorY } = demeterDeck();
    const tokens: TokenState = {
      a: token('player', 1, 1),
      b: token('npc', 2, 1),
      c: token('creature', 3, 1),
      d: token('object', 4, 1),
      e: token('npc', 5, 1),
    };
    const content = buildTokenContent({ entries: visibleTokens(tokens, {}, 'gm'), centre, floorY });
    const found = meshes(content.group);
    expect(found).toHaveLength(4);
    expect(found.map((m) => m.count).sort()).toEqual([1, 1, 1, 2]);
    expect(content.drawCalls).toBe(4);
    content.dispose();

    const empty = buildTokenContent({ entries: [], centre, floorY });
    expect(empty.group.children).toHaveLength(0);
    expect(empty.drawCalls).toBe(0);
    empty.dispose();
  });
});

describe('buildTokenContent: bad input and disposal', () => {
  it('skips a non-finite or non-integer cell without throwing', () => {
    const { centre, floorY } = demeterDeck();
    const tokens: TokenState = {
      ok: token('npc', 2, 2),
      nan: token('npc', Number.NaN, 2),
      inf: token('npc', 2, Number.POSITIVE_INFINITY),
      frac: token('npc', 2.5, 2),
    };
    const content = buildTokenContent({ entries: visibleTokens(tokens, {}, 'gm'), centre, floorY });
    const found = meshes(content.group);
    expect(found).toHaveLength(1);
    expect(found[0].count).toBe(1);
    content.dispose();
  });

  it('frees geometries and materials on dispose, and a second dispose is harmless', () => {
    const { centre, floorY } = demeterDeck();
    const content = buildTokenContent({ entries: visibleTokens({ a: token('npc', 2, 2) }, {}, 'gm'), centre, floorY });
    const mesh = meshes(content.group)[0];
    let geometryDisposed = 0;
    let materialDisposed = 0;
    mesh.geometry.addEventListener('dispose', () => (geometryDisposed += 1));
    (mesh.material as THREE.Material).addEventListener('dispose', () => (materialDisposed += 1));
    content.dispose();
    expect(geometryDisposed).toBe(1);
    expect(materialDisposed).toBe(1);
    expect(() => content.dispose()).not.toThrow();
  });
});

describe('buildTokenContent: the fog rule decides who is drawn', () => {
  it('draws a token of a hidden room for the GM and not for a player', () => {
    const { centre, floorY, rooms } = demeterDeck();
    const room = rooms[0];
    const cell = cellOf(room, rooms);
    const tokens: TokenState = { t: token('creature', cell.x, cell.y, { room_id: room.id }) };
    const visibility = { [room.id]: false };

    const gm = buildTokenContent({ entries: visibleTokens(tokens, visibility, 'gm'), centre, floorY });
    const player = buildTokenContent({ entries: visibleTokens(tokens, visibility, 'player'), centre, floorY });
    expect(meshes(gm.group)).toHaveLength(1);
    expect(meshes(player.group)).toHaveLength(0);
    gm.dispose();
    player.dispose();
  });
});
