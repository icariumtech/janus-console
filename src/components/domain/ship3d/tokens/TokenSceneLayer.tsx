/**
 * TokenSceneLayer - mounts the 3D tokens inside the yaw group (Phase 40 plan 06; TOKN-08, D-06, D-08, D-15).
 *
 * Thin R3F glue: the fog rule is `visibleTokens`, the drawing is `buildTokenContent`. Content is built in an
 * effect, not a memo, so disposal in the cleanup is safe under double-invoked effects, and the demand loop is
 * asked for one frame whenever the content changes. Must be rendered inside a <Canvas>.
 */
import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import type { RoomVisibilityState, TokenState } from '@/types/encounterMap';
import type { Centre } from '../scene/contract';
import { buildTokenContent, type TokenContent } from './tokenContent';
import { visibleTokens, type Viewer } from './tokenVisibility';

export interface TokenSceneLayerProps {
  tokens: TokenState;
  centre: Centre;
  floorY: number;
  viewer: Viewer;
  roomVisibility: RoomVisibilityState;
}

export function TokenSceneLayer({ tokens, centre, floorY, viewer, roomVisibility }: TokenSceneLayerProps) {
  const invalidate = useThree((state) => state.invalidate);
  const [content, setContent] = useState<TokenContent | null>(null);
  const entries = useMemo(() => visibleTokens(tokens, roomVisibility, viewer), [tokens, roomVisibility, viewer]);

  useEffect(() => {
    const built = buildTokenContent({ entries, centre, floorY });
    setContent(built);
    invalidate();
    return () => built.dispose();
    // The centre is keyed on its numbers so a parent that makes a new object each render does not rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, centre.cx, centre.cy, floorY, invalidate]);

  if (!content) return null;
  return <primitive object={content.group} />;
}
