/**
 * ShaftStubLayer: the shaft columns of the active deck in the 3D encounter view (Phase 40 plan 11; VIEW-06, D-11,
 * D-12, D-17, D-10). R3F glue only: `deriveShaftStubs` (plan 04) decides which stubs exist for this viewer under
 * the fog rules and `buildShaftStubContent` draws them in at most two draw calls; this component mounts that group.
 * There are no text labels (UAT 2026-12-10): a column is read by its kind colour and its reach above or below the deck.
 *
 * Nothing here is pickable: picking is analytic in the scene picker, against the anchors the hub supplies.
 */
import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import type { RoomVisibilityState } from '@/types/encounterMap';
import type { Centre } from './contract';
import type { ShaftSourceInput } from './shaftInput';
import { buildShaftStubContent, type ShaftStubContent } from './shaftStubContent';
import { deriveShaftStubs, type ShaftStub } from './shaftStubs';

export interface ShaftStubLayerProps {
  input: ShaftSourceInput;
  viewer: 'player' | 'gm';
  roomVisibility: RoomVisibilityState;
  centre: Centre;
  floorY: number;
}

export function ShaftStubLayer({ input, viewer, roomVisibility, centre, floorY }: ShaftStubLayerProps) {
  const invalidate = useThree((s) => s.invalidate);

  const stubs = useMemo<ShaftStub[]>(
    () => deriveShaftStubs({ ...input, viewer, roomVisibility }),
    [input, viewer, roomVisibility],
  );

  // Built in an effect, not a memo, so the disposal in the cleanup is safe under double-invoked effects.
  const [content, setContent] = useState<ShaftStubContent | null>(null);
  useEffect(() => {
    if (stubs.length === 0) {
      setContent(null);
      return;
    }
    const built = buildShaftStubContent({ stubs, centre, floorY });
    setContent(built);
    invalidate();
    return () => built.dispose();
    // The centre is keyed on its numbers so a parent that makes a new object each render does not rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stubs, centre.cx, centre.cy, floorY, invalidate]);

  if (!content) return null;
  return <primitive object={content.group} />;
}
