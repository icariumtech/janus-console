/**
 * MapPreview: the GM map preview, a thin wrapper over the shared 3D surface (Phase 41 plan 07, SURF-03, D-08).
 *
 * Without `scene3d` it is the unchanged 2D body (`MapPreview2D`), which is what the deckplan editor preview and
 * the tactical map's 2D branch keep using. With `scene3d` it is `ShipMapSurface`, which decides 2D versus 3D (the
 * developer switch, a buildable deck, a free WebGL lease) and shows the same 2D element as its fallback, so a
 * preview is never blank.
 */
import { MapPreview2D, type MapPreview2DProps } from './MapPreview2D';
import { ShipMapSurface, type ShipMapSurfaceProps } from '@/components/domain/ship3d/ShipMapSurface';

/** The shared surface's props without the fallback: the wrapper supplies the 2D body as that. */
export type MapPreviewScene3D = Omit<ShipMapSurfaceProps, 'fallback'>;

export type MapPreviewProps = MapPreview2DProps & {
  /** Present: draw the 3D surface with the 2D body as the fallback. Absent: the 2D body only. */
  scene3d?: MapPreviewScene3D;
};

export function MapPreview({ scene3d, ...props }: MapPreviewProps) {
  const flat = <MapPreview2D {...props} />;
  if (!scene3d) return flat;
  return <ShipMapSurface {...scene3d} fallback={flat} />;
}
