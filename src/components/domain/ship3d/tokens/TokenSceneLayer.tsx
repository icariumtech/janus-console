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
 * Status glyphs (`buildGlyphContent`) are built beside the discs from the same entries and take the same alpha.
 * Token images load through a small cache (`createImageCache`): only a same-origin path passes
 * `isSafeTokenImageUrl`, at most eight distinct images per deck, and a failed load leaves the type colour.
 *
 * Imageless discs (the type-colour ones, including a token whose image has not loaded yet) get their initial letter
 * from `TokenInitialLayer`, a DOM label layer that adds no draw call (plan 10, D-06). It follows the same alphas.
 *
 * Content is built in an effect, not a memo, so disposal in the cleanup is safe under double-invoked effects.
 * Alpha is written straight to the GPU buffers from `useFrame`; React state is never touched per frame, and the
 * demand loop is asked for a frame only while a fade runs. Must be rendered inside a <Canvas>.
 */
import { useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { RoomVisibilityState, TokenState } from '@/types/encounterMap';
import { prefersReducedMotion } from '../../encounter/useOrientationTransition';
import type { Centre } from '../scene/contract';
import { buildTokenContent, type TokenContent, type TokenContentHandle } from './tokenContent';
import { TokenInitialLayer } from './TokenInitialLayer';
import { createTokenFade, type TokenFade } from './tokenFade';
import { buildGlyphContent, type GlyphContent } from './tokenGlyphContent';
import { createImageCache, pickImageGroups, type ImageCache } from './tokenImages';
import { tokenVisibleTo, type TokenEntry, type Viewer } from './tokenVisibility';

const NO_IMAGES: ReadonlyMap<string, THREE.Texture> = new Map();

/** What the layer has built: the discs and rims, and the status glyphs beside them. */
interface Built {
  discs: TokenContent;
  glyphs: GlyphContent;
}

export interface TokenSceneLayerProps {
  /** The ship root whose local space the discs live in (the initial letters are projected from it). */
  root: RefObject<THREE.Object3D | null>;
  tokens: TokenState;
  centre: Centre;
  floorY: number;
  viewer: Viewer;
  roomVisibility: RoomVisibilityState;
  /**
   * Kept pointing at the content on screen now, for the drag previews (plan 08). A rebuild (the normal commit and
   * snap-back settle path) replaces it with fresh content that carries no preview.
   */
  handleRef?: MutableRefObject<TokenContentHandle | null>;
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

export function TokenSceneLayer({ root, tokens, centre, floorY, viewer, roomVisibility, handleRef }: TokenSceneLayerProps) {
  const invalidate = useThree((state) => state.invalidate);
  const dpr = useThree((state) => state.viewport.dpr);
  const [content, setContent] = useState<Built | null>(null);
  const [images, setImages] = useState<ReadonlyMap<string, THREE.Texture>>(NO_IMAGES);
  const cacheRef = useRef<ImageCache<THREE.Texture> | null>(null);
  const fadeRef = useRef<TokenFade | null>(null);
  if (!fadeRef.current) fadeRef.current = createTokenFade();
  const contentRef = useRef<Built | null>(null);
  const dprRef = useRef(dpr);
  dprRef.current = dpr;
  const animatingRef = useRef(false);
  // The alpha each disc is drawn at now, read by the initial letters so they fade with their disc.
  const alphasRef = useRef<ReadonlyMap<string, number>>(new Map());

  const entries = useMemo(() => drawableEntries(tokens, viewer), [tokens, viewer]);
  const targets = useMemo(() => fadeTargets(entries, roomVisibility, viewer), [entries, roomVisibility, viewer]);
  // The discs drawn in their type colour: no image, or one that has not loaded (or has failed).
  const imageless = useMemo(
    () => entries.filter((entry) => !(typeof entry.token?.image_url === 'string' && images.has(entry.token.image_url))),
    [entries, images],
  );
  const targetsRef = useRef(targets);
  targetsRef.current = targets;

  // The texture cache: one per mount, so a late load never lands in a disposed layer.
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    const cache: ImageCache<THREE.Texture> = createImageCache<THREE.Texture>({
      load: (url, ok, fail) =>
        loader.load(
          url,
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            ok(texture);
          },
          undefined,
          () => fail(),
        ),
      dispose: (texture) => texture.dispose(),
      onChange: () => {
        setImages(cache.get());
        invalidate();
      },
    });
    cacheRef.current = cache;
    return () => {
      cacheRef.current = null;
      cache.dispose();
      setImages(NO_IMAGES);
    };
  }, [invalidate]);

  // Which images this deck wants (at most eight distinct, safe urls); a change loads or drops textures.
  const imageKey = useMemo(() => [...pickImageGroups(entries).keys()].join('\n'), [entries]);
  useEffect(() => {
    const cache = cacheRef.current;
    if (!cache) return;
    cache.sync(imageKey === '' ? [] : imageKey.split('\n'));
    const loaded = cache.get();
    setImages((prev) => (prev.size === 0 && loaded.size === 0 ? prev : loaded));
  }, [imageKey]);

  // Build: a new token set (or ship centre) is a new content. The fade state outlives it, so a token that was
  // already shown keeps its alpha; a first-seen token snaps to its target (D-13). Alphas are written before the
  // content is mounted, so it never paints a frame at the wrong alpha.
  useEffect(() => {
    const built: Built = {
      discs: buildTokenContent({ entries, centre, floorY, images }),
      glyphs: buildGlyphContent({ entries, centre, floorY, dpr: dprRef.current }),
    };
    const fade = fadeRef.current!;
    const now = performance.now();
    fade.retarget(targetsRef.current, now, prefersReducedMotion());
    const sampled = fade.sample(now);
    built.discs.setAlphas(sampled.alphas);
    built.glyphs.setAlphas(sampled.alphas);
    alphasRef.current = sampled.alphas;
    animatingRef.current = sampled.animating;
    contentRef.current = built;
    if (handleRef) handleRef.current = built.discs;
    setContent(built);
    invalidate();
    return () => {
      if (contentRef.current === built) contentRef.current = null;
      if (handleRef && handleRef.current === built.discs) handleRef.current = null;
      built.discs.dispose();
      built.glyphs.dispose();
    };
    // The centre is keyed on its numbers so a parent that makes a new object each render does not rebuild; the
    // pixel ratio is applied by the effect below, so a change of it never rebuilds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, centre.cx, centre.cy, floorY, images, invalidate, handleRef]);

  // A glyph keeps its CSS px size when the pixel ratio changes.
  useEffect(() => {
    content?.glyphs.setDpr(dpr);
    invalidate();
  }, [content, dpr, invalidate]);

  // Retarget: a room reveal or hide (or any change of the targets) starts the 400 ms fade.
  useEffect(() => {
    const fade = fadeRef.current!;
    const now = performance.now();
    fade.retarget(targets, now, prefersReducedMotion());
    const sampled = fade.sample(now);
    contentRef.current?.discs.setAlphas(sampled.alphas);
    contentRef.current?.glyphs.setAlphas(sampled.alphas);
    alphasRef.current = sampled.alphas;
    animatingRef.current = sampled.animating;
    invalidate();
  }, [targets, invalidate]);

  useFrame(() => {
    if (!animatingRef.current || !contentRef.current) return;
    const sampled = fadeRef.current!.sample(performance.now());
    contentRef.current.discs.setAlphas(sampled.alphas);
    contentRef.current.glyphs.setAlphas(sampled.alphas);
    alphasRef.current = sampled.alphas;
    animatingRef.current = sampled.animating;
    if (sampled.animating) invalidate();
  });

  if (!content) return null;
  return (
    <>
      <primitive object={content.discs.group} />
      <primitive object={content.glyphs.group} />
      <TokenInitialLayer root={root} entries={imageless} centre={centre} floorY={floorY} alphasRef={alphasRef} />
    </>
  );
}
