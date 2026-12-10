/**
 * tokenContent - the tokens of the active deck as a fixed handful of draw calls (Phase 40 plan 06; TOKN-08,
 * D-06, D-15).
 *
 * Pure three.js, no React. It draws exactly the entries `visibleTokens` allowed (fog is decided there; a GM
 * ghost arrives with `dim` below 1). A token is a flat disc of radius `DISC_RADIUS` grid cells, lifted
 * `DISC_LIFT` above the room slab top, centred on its cell, in its type colour from `TOKEN_COLORS` (never
 * retyped here). One InstancedMesh per token type present, so at most four draw calls however many tokens
 * there are.
 *
 * Space: ship-root space, the same as `buildEncounterContent` and `overlayContent`. The builder owns every
 * geometry and material; nothing is pickable (plan 08 adds its own hit test).
 */
import * as THREE from 'three';
import type { TokenType } from '@/types/encounterMap';
import { TOKEN_COLORS } from '@/components/domain/encounter/tokenConstants';
import { ROOM_T, type Centre } from '../scene/contract';
import { countDrawCalls } from '../scene/drawBudget';
import { cellCentreWorld } from './tokenDrop';
import type { TokenEntry } from './tokenVisibility';

/** Disc radius in grid cells (UI-SPEC). */
export const DISC_RADIUS = 0.45;
/** The disc floats this far above the room slab top. */
export const DISC_LIFT = 0.02;
const DISC_SEGMENTS = 32;
/** Draw order: tokens over the floor decals. */
const ORDER_DISC = 8;

/** Token types in a fixed order, so the draw order never depends on token ids. */
const TYPE_ORDER: readonly TokenType[] = ['player', 'npc', 'creature', 'object'];

export interface TokenContent {
  group: THREE.Group;
  drawCalls: number;
  /** Dispose this builder's geometries and materials. Safe to call twice. */
  dispose(): void;
}

export interface BuildTokenContentArgs {
  entries: readonly TokenEntry[];
  centre: Centre;
  floorY: number;
}

function noPick(): void {}

/** A token cell must be a finite integer on both axes; anything else is skipped rather than drawn wrongly. */
function hasCell(entry: TokenEntry): boolean {
  return Number.isInteger(entry?.token?.x) && Number.isInteger(entry?.token?.y);
}

export function buildTokenContent(args: BuildTokenContentArgs): TokenContent {
  const { centre, floorY } = args;
  const entries = (Array.isArray(args.entries) ? args.entries : []).filter(hasCell);
  const group = new THREE.Group();
  group.name = 'encounter-tokens';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const y = floorY + ROOM_T + DISC_LIFT;

  const byType = new Map<TokenType, TokenEntry[]>();
  for (const entry of entries) {
    const type = TYPE_ORDER.includes(entry.token.type) ? entry.token.type : 'object';
    const list = byType.get(type) ?? [];
    byType.set(type, list);
    list.push(entry);
  }

  if (byType.size > 0) {
    const disc = new THREE.CircleGeometry(DISC_RADIUS, DISC_SEGMENTS).rotateX(-Math.PI / 2);
    geometries.add(disc);
    const matrix = new THREE.Matrix4();
    const colour = new THREE.Color();
    for (const type of TYPE_ORDER) {
      const list = byType.get(type);
      if (!list) continue;
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      materials.add(material);
      const mesh = new THREE.InstancedMesh(disc, material, list.length);
      list.forEach((entry, i) => {
        const at = cellCentreWorld({ x: entry.token.x, y: entry.token.y }, centre);
        matrix.makeTranslation(at.x, y, at.z);
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colour.set(TOKEN_COLORS[type]));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.userData = { janus_overlay: 'token-discs', tokenType: type };
      mesh.raycast = noPick;
      mesh.renderOrder = ORDER_DISC;
      group.add(mesh);
    }
  }

  return {
    group,
    drawCalls: countDrawCalls(group),
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear();
      materials.clear();
      group.clear();
    },
  };
}
