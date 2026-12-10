/**
 * tokenSurface - the token props of the 3D encounter surface (Phase 40 plan 03, D-04, D-16).
 *
 * Types only. The callback shapes match the 2D `EncounterView` / `TokenLayer` callbacks so the hub can pass
 * the same handlers to either view.
 */
import type { TokenState, TokenStatus, TokenType } from '@/types/encounterMap';

/** A palette template armed for placement (the `TokenPalette` template shape). */
export interface ArmedToken {
  type: TokenType;
  name: string;
  imageUrl: string;
}

/**
 * What the encounter surface needs to draw and edit tokens.
 *
 * A player surface passes only `tokens` and `onMove` (D-16): a player may move own `player` tokens and
 * nothing else. The GM surface passes all of it. Every callback is optional; a missing `onMove` means no
 * token can be dragged. The server re-checks every move (plan 01), so these are not access control.
 */
export interface TokenSurface {
  tokens: TokenState;
  onMove?: (id: string, x: number, y: number, roomId: string) => void;
  onPlace?: (type: TokenType, name: string, x: number, y: number, imageUrl: string, roomId: string) => void;
  onRemove?: (id: string) => void;
  onStatusToggle?: (id: string, status: TokenStatus) => void;
  /** The palette token armed for placement (GM only). */
  armed?: ArmedToken | null;
  /** Disarm placement (CANCEL PLACE, Escape, or after one token is placed). */
  onDisarm?: () => void;
}
