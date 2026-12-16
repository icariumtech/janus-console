/**
 * MapPreviewCard skeleton (Phase 41 plan 07, RED only): the API shape with no behaviour. The next commit replaces
 * it with the real card.
 */
import type { MapPreviewProps } from './MapPreview';

export interface MapPreviewCardProps extends Omit<MapPreviewProps, 'mapData'> {
  mapData: MapPreviewProps['mapData'] | null;
  fill?: boolean;
}

export function MapPreviewCard(_props: MapPreviewCardProps) {
  return null;
}
