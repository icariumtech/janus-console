/**
 * editorDrag - pure verdicts and state for the 3D editor drag (Phase 42 plan 05).
 * Signature-only stub for the RED step; the GREEN step replaces the bodies.
 */
import type { GridRoom } from '@/types/encounterMap';
import type { Centre } from '../scene/contract';
import type { Cell } from '../tokens/tokenDrop';

export type EditorDragKind = 'poi' | 'door';

export type PoiDropVerdict =
  | { verdict: 'commit'; cell: Cell; roomId: string }
  | { verdict: 'refuse'; reason: 'no-ground' | 'no-room'; cell?: Cell };

export interface PoiDropInput {
  ground: { x: number; z: number } | null;
  centre: Centre;
  rooms: readonly GridRoom[];
}

export function poiDropVerdict(_input: PoiDropInput): PoiDropVerdict {
  return { verdict: 'refuse', reason: 'no-ground' };
}

export function editorDragKey(_kind: EditorDragKind, _id: string): string {
  return '';
}

export function parseEditorDragKey(_key: string): { kind: EditorDragKind; id: string } | null {
  return null;
}
