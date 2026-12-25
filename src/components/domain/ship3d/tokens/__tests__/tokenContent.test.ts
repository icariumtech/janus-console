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
import { buildGlyphContent } from '../tokenGlyphContent';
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
    // One disc mesh and the one rim for all tokens (the rim arrived with Task 2).
    expect(content.drawCalls).toBe(2);
    expect(countDrawCalls(content.group)).toBe(2);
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
  it('gives four meshes and five draw calls (four discs and the rim) for four types, and none for no tokens', () => {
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
    expect(content.drawCalls).toBe(5);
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
    expect(rimOf(content.group)[0].geometry.getAttribute('position').count).toBe(32 * 2);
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

// ---------------------------------------------------------------------------------------------------------------------
// Task 2: per-instance alpha, the layer uniform, rims and image groups
// ---------------------------------------------------------------------------------------------------------------------

function rimOf(group: THREE.Group): THREE.LineSegments[] {
  const found: THREE.LineSegments[] = [];
  group.traverse((o) => {
    if ((o as THREE.LineSegments).isLineSegments) found.push(o as THREE.LineSegments);
  });
  return found;
}

function alphaOf(mesh: THREE.InstancedMesh, i: number): number {
  return (mesh.geometry.getAttribute('instanceAlpha') as THREE.InstancedBufferAttribute).getX(i);
}

function typeMesh(group: THREE.Group, type: TokenType): THREE.InstancedMesh {
  const found = meshes(group).find((m) => m.userData.tokenType === type);
  if (!found) throw new Error(`no ${type} mesh`);
  return found;
}

describe('buildTokenContent: per-instance alpha and the layer uniform', () => {
  it('exposes an instanceAlpha attribute and a uOpacity uniform on a shader material', () => {
    const { centre, floorY } = demeterDeck();
    const content = buildTokenContent({ entries: visibleTokens({ a: token('npc', 2, 2) }, {}, 'gm'), centre, floorY });
    const mesh = meshes(content.group)[0];
    const material = mesh.material as THREE.ShaderMaterial;
    expect(material.isShaderMaterial).toBe(true);
    expect(material.uniforms.uOpacity.value).toBe(1);
    expect(mesh.geometry.getAttribute('instanceAlpha')).toBeDefined();
    expect(material.transparent).toBe(true);
    content.dispose();
  });

  it('starts every instance at its dim and discards a pixel whose alpha is under 0.01', () => {
    const { centre, floorY } = demeterDeck();
    const entries = [
      { id: 'a', token: token('npc', 2, 2), dim: 1 },
      { id: 'b', token: token('npc', 3, 2), dim: 0.22 },
    ];
    const content = buildTokenContent({ entries, centre, floorY });
    const mesh = typeMesh(content.group, 'npc');
    expect(alphaOf(mesh, 0)).toBeCloseTo(1, 6);
    expect(alphaOf(mesh, 1)).toBeCloseTo(0.22, 6);
    const material = mesh.material as THREE.ShaderMaterial;
    expect(material.fragmentShader).toMatch(/discard/);
    expect(material.fragmentShader).toMatch(/0\.01/);
    content.dispose();
  });

  it('setAlphas writes fade times dim by token id, leaves colours alone and flags the upload', () => {
    const { centre, floorY } = demeterDeck();
    const entries = [
      { id: 'a', token: token('npc', 2, 2), dim: 1 },
      { id: 'b', token: token('npc', 3, 2), dim: 0.5 },
      { id: 'c', token: token('creature', 4, 2), dim: 1 },
    ];
    const content = buildTokenContent({ entries, centre, floorY });
    const npc = typeMesh(content.group, 'npc');
    const colourBefore = new THREE.Color();
    npc.getColorAt(1, colourBefore);
    const attribute = npc.geometry.getAttribute('instanceAlpha') as THREE.InstancedBufferAttribute;
    const versionBefore = attribute.version;

    content.setAlphas(new Map([['a', 0.5], ['b', 0.5], ['c', 0]]));
    expect(alphaOf(npc, 0)).toBeCloseTo(0.5, 6);
    expect(alphaOf(npc, 1)).toBeCloseTo(0.25, 6);
    expect(alphaOf(typeMesh(content.group, 'creature'), 0)).toBe(0);
    expect(attribute.version).toBeGreaterThan(versionBefore);
    const colourAfter = new THREE.Color();
    npc.getColorAt(1, colourAfter);
    expect(colourAfter.getHex()).toBe(colourBefore.getHex());
    content.dispose();
  });
});

describe('buildTokenContent: the rim', () => {
  it('draws one rim LineSegments for any number of tokens, sharing the per-token alpha', () => {
    const { centre, floorY } = demeterDeck();
    const tokens: TokenState = {
      a: token('player', 1, 1),
      b: token('npc', 2, 1),
      c: token('creature', 3, 1),
      d: token('object', 4, 1),
      e: token('npc', 5, 1),
    };
    const content = buildTokenContent({ entries: visibleTokens(tokens, {}, 'gm'), centre, floorY });
    const rims = rimOf(content.group);
    expect(rims).toHaveLength(1);
    expect(content.drawCalls).toBe(5);
    expect(content.drawCalls).toBeLessThanOrEqual(6);

    const rim = rims[0];
    const alpha = rim.geometry.getAttribute('aAlpha');
    const position = rim.geometry.getAttribute('position');
    expect(position.count).toBe(5 * 32 * 2);
    content.setAlphas(new Map([['a', 0.4], ['b', 1], ['c', 1], ['d', 1], ['e', 1]]));
    const perToken = 32 * 2;
    // Tokens are laid out in id order: a first.
    expect(alpha.getX(0)).toBeCloseTo(0.4, 6);
    expect(alpha.getX(perToken - 1)).toBeCloseTo(0.4, 6);
    expect(alpha.getX(perToken)).toBeCloseTo(1, 6);
    content.dispose();
  });

  it('draws the rim just outside the disc', () => {
    const { centre, floorY } = demeterDeck();
    const content = buildTokenContent({ entries: visibleTokens({ a: token('npc', 3, 3) }, {}, 'gm'), centre, floorY });
    const rim = rimOf(content.group)[0];
    rim.geometry.computeBoundingBox();
    const box = rim.geometry.boundingBox!;
    expect((box.max.x - box.min.x) / 2).toBeGreaterThan(0.45);
    expect((box.max.x - box.min.x) / 2).toBeLessThan(0.55);
    content.dispose();
  });
});

describe('buildTokenContent: image groups', () => {
  it('draws tokens sharing one image as one InstancedMesh and the others in the type colour', () => {
    const { centre, floorY } = demeterDeck();
    const texA = new THREE.Texture();
    const tokens: TokenState = {
      a: token('npc', 1, 1, { image_url: '/media/a.png' }),
      b: token('npc', 2, 1, { image_url: '/media/a.png' }),
      c: token('npc', 3, 1, { image_url: '/media/b.png' }),
      d: token('creature', 4, 1),
    };
    const images = new Map([['/media/a.png', texA]]);
    const content = buildTokenContent({ entries: visibleTokens(tokens, {}, 'gm'), centre, floorY, images });
    const found = meshes(content.group);
    const imageMeshes = found.filter((m) => m.userData.janus_overlay === 'token-images');
    expect(imageMeshes).toHaveLength(1);
    expect(imageMeshes[0].count).toBe(2);
    expect(((imageMeshes[0].material as THREE.ShaderMaterial).uniforms.uMap.value as THREE.Texture)).toBe(texA);
    // c has an image url without a loaded texture, so it keeps the type colour with d's creature disc apart.
    const npcDisc = found.find((m) => m.userData.tokenType === 'npc')!;
    expect(npcDisc.count).toBe(1);
    expect(content.drawCalls).toBeLessThanOrEqual(6);

    content.setAlphas(new Map([['a', 0.5], ['b', 1], ['c', 1], ['d', 1]]));
    expect(alphaOf(imageMeshes[0], 0)).toBeCloseTo(0.5, 6);
    content.dispose();
  });

  it('does not dispose a texture it was given', () => {
    const { centre, floorY } = demeterDeck();
    const texture = new THREE.Texture();
    let disposed = 0;
    texture.addEventListener('dispose', () => (disposed += 1));
    const entries = visibleTokens({ a: token('npc', 1, 1, { image_url: '/media/a.png' }) }, {}, 'gm');
    buildTokenContent({ entries, centre, floorY, images: new Map([['/media/a.png', texture]]) }).dispose();
    expect(disposed).toBe(0);
  });
});

describe('the whole token layer stays within the 20 draw-call budget (T-40-19)', () => {
  it('draws 4 types, 8 images, the rim and 4 glyph calls in 17 calls however many tokens there are', () => {
    const { centre, floorY } = demeterDeck();
    const tokens: TokenState = {};
    const images = new Map<string, THREE.Texture>();
    const types: TokenType[] = ['player', 'npc', 'creature', 'object'];
    for (let i = 0; i < 200; i += 1) {
      const url = i < 8 ? `/media/${i}.png` : '';
      if (url) images.set(url, new THREE.Texture());
      tokens[`t${String(i).padStart(3, '0')}`] = token(types[i % 4], i % 40, Math.floor(i / 40), {
        image_url: url,
        status: ['wounded', 'dead', 'panicked', 'stunned'],
      });
    }
    const entries = visibleTokens(tokens, {}, 'gm');
    const discs = buildTokenContent({ entries, centre, floorY, images });
    const glyphs = buildGlyphContent({ entries, centre, floorY });
    expect(discs.drawCalls + glyphs.drawCalls).toBeLessThanOrEqual(20);
    expect(discs.drawCalls).toBe(4 + 8 + 1);
    expect(glyphs.drawCalls).toBe(4);
    discs.dispose();
    glyphs.dispose();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Plan 08: the drag and placement previews
// ---------------------------------------------------------------------------------------------------------------------

function previewObjects(group: THREE.Group): THREE.Object3D[] {
  const found: THREE.Object3D[] = [];
  group.traverse((o) => {
    if (typeof o.userData.janus_preview === 'string') found.push(o);
  });
  return found;
}

function colourOf(object: THREE.Object3D): number {
  const material = (object as THREE.Mesh).material as THREE.MeshBasicMaterial | THREE.LineBasicMaterial | THREE.LineDashedMaterial;
  return material.color.getHex();
}

function opacityOf(object: THREE.Object3D): number {
  return ((object as THREE.Mesh).material as THREE.Material).opacity;
}

describe('buildTokenContent: the drag preview (D-01, UI-SPEC)', () => {
  function twoNpcs() {
    const { centre, floorY } = demeterDeck();
    const entries = [
      { id: 'a', token: token('npc', 2, 2), dim: 1 },
      { id: 'b', token: token('npc', 3, 2), dim: 1 },
    ];
    return { centre, floorY, content: buildTokenContent({ entries, centre, floorY }) };
  }

  it('shows one ghost disc and one target marker, dims the origin to 0.22 and adds at most 2 draw calls', () => {
    const { content } = twoNpcs();
    const before = countDrawCalls(content.group);
    const npc = typeMesh(content.group, 'npc');
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: true, type: 'npc' });

    expect(countDrawCalls(content.group) - before).toBeGreaterThan(0);
    expect(countDrawCalls(content.group) - before).toBeLessThanOrEqual(2);
    expect(alphaOf(npc, 0)).toBeCloseTo(0.22, 6);
    expect(alphaOf(npc, 1)).toBeCloseTo(1, 6);
    content.dispose();
  });

  it('puts the ghost disc at the snapped cell centre in the type colour at full opacity', () => {
    const { centre, floorY, content } = twoNpcs();
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: true, type: 'creature' });
    const ghost = previewObjects(content.group).find((o) => o.userData.janus_preview === 'ghost')!;
    expect(ghost).toBeDefined();
    expect(ghost.visible).toBe(true);
    expect(ghost.position.x).toBeCloseTo(6.5 - centre.cx, 6);
    expect(ghost.position.z).toBeCloseTo(5.5 - centre.cy, 6);
    expect(ghost.position.y).toBeCloseTo(floorY + ROOM_T + 0.02, 6);
    expect(colourOf(ghost)).toBe(new THREE.Color(TOKEN_COLORS.creature).getHex());
    expect(opacityOf(ghost)).toBe(1);
    content.dispose();
  });

  it('draws the valid marker teal and solid, and the invalid marker in the hazard colour dashed, both at 0.8', () => {
    const { content } = twoNpcs();
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: true, type: 'npc' });
    const visibleMarkers = () => previewObjects(content.group).filter((o) => o.userData.janus_preview.startsWith('marker') && o.visible);
    expect(visibleMarkers()).toHaveLength(1);
    expect(colourOf(visibleMarkers()[0])).toBe(new THREE.Color('#7ab8b8').getHex());
    expect(opacityOf(visibleMarkers()[0])).toBeCloseTo(0.8, 6);
    expect(visibleMarkers()[0].userData.janus_preview).toBe('marker-solid');

    content.setDragPreview({ tokenId: 'a', cell: { x: 60, y: 50 }, valid: false, type: 'npc' });
    expect(visibleMarkers()).toHaveLength(1);
    expect(colourOf(visibleMarkers()[0])).toBe(new THREE.Color('#8b5555').getHex());
    expect(opacityOf(visibleMarkers()[0])).toBeCloseTo(0.8, 6);
    expect(visibleMarkers()[0].userData.janus_preview).toBe('marker-dashed');
    content.dispose();
  });

  it('hides the marker when asked to (the snap-back slide) and keeps the ghost', () => {
    const { content } = twoNpcs();
    const before = countDrawCalls(content.group);
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: false, type: 'npc', showMarker: false });
    expect(countDrawCalls(content.group) - before).toBe(1);
    content.dispose();
  });

  it('clearPreview removes both objects from the draw count and restores the origin alpha', () => {
    const { content } = twoNpcs();
    const before = countDrawCalls(content.group);
    const npc = typeMesh(content.group, 'npc');
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: true, type: 'npc' });
    content.clearPreview();
    expect(countDrawCalls(content.group)).toBe(before);
    expect(alphaOf(npc, 0)).toBeCloseTo(1, 6);
    // A second clear, and a clear with nothing shown, are harmless.
    expect(() => content.clearPreview()).not.toThrow();
    content.dispose();
  });

  it('restores the origin to its fade times dim, not to a bare 1, and keeps it dimmed when a fade writes meanwhile', () => {
    const { centre, floorY } = demeterDeck();
    const entries = [{ id: 'a', token: token('npc', 2, 2), dim: 0.5 }];
    const content = buildTokenContent({ entries, centre, floorY });
    const npc = typeMesh(content.group, 'npc');
    content.setAlphas(new Map([['a', 0.8]]));
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: true, type: 'npc' });
    expect(alphaOf(npc, 0)).toBeCloseTo(0.22, 6);
    content.setAlphas(new Map([['a', 0.8]]));
    expect(alphaOf(npc, 0)).toBeCloseTo(0.22, 6);
    content.clearPreview();
    expect(alphaOf(npc, 0)).toBeCloseTo(0.4, 6);
    content.dispose();
  });

  it('moving the preview from one drag to another origin restores the first origin', () => {
    const { content } = twoNpcs();
    const npc = typeMesh(content.group, 'npc');
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: true, type: 'npc' });
    content.setDragPreview({ tokenId: 'b', cell: { x: 6, y: 5 }, valid: true, type: 'npc' });
    expect(alphaOf(npc, 0)).toBeCloseTo(1, 6);
    expect(alphaOf(npc, 1)).toBeCloseTo(0.22, 6);
    content.dispose();
  });

  it('a placement preview shows the ghost at 0.6 opacity and the marker, and dims no instance', () => {
    const { content } = twoNpcs();
    const npc = typeMesh(content.group, 'npc');
    const before = countDrawCalls(content.group);
    content.setPlacementPreview({ cell: { x: 6, y: 5 }, valid: true, type: 'object' });
    const ghost = previewObjects(content.group).find((o) => o.userData.janus_preview === 'ghost')!;
    expect(opacityOf(ghost)).toBeCloseTo(0.6, 6);
    expect(colourOf(ghost)).toBe(new THREE.Color(TOKEN_COLORS.object).getHex());
    expect(previewObjects(content.group).filter((o) => o.userData.janus_preview.startsWith('marker') && o.visible)).toHaveLength(1);
    expect(countDrawCalls(content.group) - before).toBeLessThanOrEqual(2);
    expect(alphaOf(npc, 0)).toBeCloseTo(1, 6);
    expect(alphaOf(npc, 1)).toBeCloseTo(1, 6);
    content.clearPreview();
    expect(countDrawCalls(content.group)).toBe(before);
    content.dispose();
  });

  it('frees the preview geometries and materials on dispose and never throws for a bad type or cell', () => {
    const { content } = twoNpcs();
    expect(() =>
      content.setDragPreview({ tokenId: 'nope', cell: { x: Number.NaN, y: 1 }, valid: true, type: 'bogus' as TokenType }),
    ).not.toThrow();
    content.setDragPreview({ tokenId: 'a', cell: { x: 6, y: 5 }, valid: true, type: 'npc' });
    const ghost = previewObjects(content.group).find((o) => o.userData.janus_preview === 'ghost') as THREE.Mesh;
    let disposed = 0;
    ghost.geometry.addEventListener('dispose', () => (disposed += 1));
    content.dispose();
    expect(disposed).toBe(1);
    expect(() => content.dispose()).not.toThrow();
  });
});
