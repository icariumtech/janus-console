/**
 * TokenSceneLayer - mounts the 3D tokens inside the yaw group (Phase 40 plan 06; TOKN-08, D-06, D-08, D-13,
 * D-15, D-22).
 *
 * Thin R3F glue: the fog rule is `tokenVisibleTo`, the drawing is `buildTokenContent`, the tween is
 * `createTokenFade`. The content is built from every token the viewer could ever be shown (a player's status
 * `hidden` tokens have no node at all, D-22), and the fog decides only a per-token TARGET alpha: 1 when shown,
 * 0 when its room is hidden, the 0.22 dim for a GM looking at a concealed token. So a token whose room is
 * hidden fades out over 400 ms instead of vanishing, and a room toggle never rebuilds the content.
 *
 * Content is built in an effect, not a memo, so disposal in the cleanup is safe under double-invoked effects.
 * Alpha is written straight to the GPU buffers from `useFrame`; React state is never touched per frame, and the
 * demand loop is asked for a frame only while a fade runs. Must be rendered inside a <Canvas>.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { RoomVisibilityState, TokenState } from '@/types/encounterMap';
import { prefersReducedMotion } from '../../encounter/useOrientationTransition';
import type { Centre } from '../scene/contract';
import { buildTokenContent, type TokenContent } from './tokenContent';
import { createTokenFade, type TokenFade } from './tokenFade';
import { tokenVisibleTo, type TokenEntry, type Viewer } from './tokenVisibility';

export interface TokenSceneLayerProps {
  tokens: TokenState;
  centre: Centre;
  floorY: number;
  viewer: Viewer;
  roomVisibility: RoomVisibilityState;
}

function byId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Every token the viewer can ever be shown, sorted by id, at full dim (the dim travels in the fade target). A
 * player gets no entry for a status `hidden` token; the GM gets all of them.
 */
function drawableEntries(tokens: TokenState, viewer: Viewer): TokenEntry[] {
  const entries: TokenEntry[] = [];
  for (const id of Object.keys(tokens ?? {}).sort(byId)) {
    const token = tokens[id];
    if (viewer === 'player' && Array.isArray(token?.status) && token.status.includes('hidden')) continue;
    entries.push({ id, token, dim: 1 });
  }
  return entries;
}

/** The alpha each drawn token is heading for: 1 shown, 0 fogged out (player), the dim when the GM sees it concealed. */
function fadeTargets(entries: readonly TokenEntry[], roomVisibility: RoomVisibilityState, viewer: Viewer): Map<string, number> {
  const targets = new Map<string, number>();
  for (const { id, token } of entries) {
    const { visible, dim } = tokenVisibleTo(token, roomVisibility, viewer);
    targets.set(id, visible ? dim : 0);
  }
  return targets;
}

export function TokenSceneLayer({ tokens, centre, floorY, viewer, roomVisibility }: TokenSceneLayerProps) {
  const invalidate = useThree((state) => state.invalidate);
  const [content, setContent] = useState<TokenContent | null>(null);
  const fadeRef = useRef<TokenFade | null>(null);
  if (!fadeRef.current) fadeRef.current = createTokenFade();
  const contentRef = useRef<TokenContent | null>(null);
  const animatingRef = useRef(false);

  const entries = useMemo(() => drawableEntries(tokens, viewer), [tokens, viewer]);
  const targets = useMemo(() => fadeTargets(entries, roomVisibility, viewer), [entries, roomVisibility, viewer]);
  const targetsRef = useRef(targets);
  targetsRef.current = targets;

  // Build: a new token set (or ship centre) is a new content. The fade state outlives it, so a token that was
  // already shown keeps its alpha; a first-seen token snaps to its target (D-13). Alphas are written before the
  // content is mounted, so it never paints a frame at the wrong alpha.
  useEffect(() => {
    const built = buildTokenContent({ entries, centre, floorY });
    const fade = fadeRef.current!;
    const now = performance.now();
    fade.retarget(targetsRef.current, now, prefersReducedMotion());
    const sampled = fade.sample(now);
    built.setAlphas(sampled.alphas);
    animatingRef.current = sampled.animating;
    contentRef.current = built;
    setContent(built);
    invalidate();
    return () => {
      if (contentRef.current === built) contentRef.current = null;
      built.dispose();
    };
    // The centre is keyed on its numbers so a parent that makes a new object each render does not rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, centre.cx, centre.cy, floorY, invalidate]);

  // Retarget: a room reveal or hide (or any change of the targets) starts the 400 ms fade.
  useEffect(() => {
    const fade = fadeRef.current!;
    const now = performance.now();
    fade.retarget(targets, now, prefersReducedMotion());
    const sampled = fade.sample(now);
    contentRef.current?.setAlphas(sampled.alphas);
    animatingRef.current = sampled.animating;
    invalidate();
  }, [targets, invalidate]);

  useFrame(() => {
    if (!animatingRef.current || !contentRef.current) return;
    const sampled = fadeRef.current!.sample(performance.now());
    contentRef.current.setAlphas(sampled.alphas);
    animatingRef.current = sampled.animating;
    if (sampled.animating) invalidate();
  });

  if (!content) return null;
  return <primitive object={content.group} />;
}
