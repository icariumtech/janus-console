/**
 * MapPreviewCard: the MAP PREVIEW card (Phase 41 plan 07, SURF-03), extracted from EncounterPanel so the ENCOUNTER
 * tool rail can mount it too (RESEARCH Q5). It wraps `MapPreview` in a positioned, sized box: that box is what the
 * absolutely placed 3D canvas fills when `scene3d` is given, and the 2D body fills it too when `fill` is true.
 *
 * The card holds no data of its own. Its caller passes the map, the visibility, the tokens and every callback, so
 * a second preview never means a second fetch or a second write path.
 */
import { Card, Typography } from 'antd';
import { MapPreview, type MapPreviewProps } from './MapPreview';
import './MapPreviewCard.css';

const { Text } = Typography;

export interface MapPreviewCardProps extends Omit<MapPreviewProps, 'mapData' | 'isGM' | 'showAllRooms'> {
  /** The active deck's map; null while it loads (the Loading preview placeholder shows). */
  mapData: MapPreviewProps['mapData'] | null;
  /**
   * True fills the sized 4 by 3 box (the tool rail panel, where the 3D canvas lives). False keeps the 2D body its
   * own natural size, exactly as the EncounterPanel card drew it.
   */
  fill?: boolean;
}

export function MapPreviewCard({ mapData, fill = false, ...preview }: MapPreviewCardProps) {
  return (
    <Card
      size="small"
      title={<Text style={{ color: '#5a7a7a' }}>MAP PREVIEW</Text>}
      style={{ marginBottom: 16, background: '#1a1a1a' }}
      styles={{ body: { padding: 8 } }}
    >
      {mapData ? (
        <div className={fill ? 'map-preview-card__surface' : 'map-preview-card__surface map-preview-card__surface--natural'}>
          <MapPreview {...preview} mapData={mapData} isGM={true} showAllRooms={true} fill={fill} />
        </div>
      ) : (
        <div
          style={{
            aspectRatio: '16/9',
            background: '#0a0a0a',
            border: '1px solid #303030',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text type="secondary" style={{ fontSize: 11 }}>
            Loading preview...
          </Text>
        </div>
      )}
    </Card>
  );
}
