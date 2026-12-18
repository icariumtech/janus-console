/**
 * PlayerViewCard: a floating, view-only card on the GM ENCOUNTER view that shows what the players are looking at.
 *
 * It mounts the player display's own `EncounterView` and feeds it the live broadcast values (deck, projection and
 * rotation, room visibility, doors, vents, tokens) straight off `activeView`, the same ones `/terminal/` gets. It is
 * therefore not a GM-side copy: it is fog-filtered, carries no GM overlay and has no write path (no token callback,
 * `isGM` false). Zoom, pan and orbit are local to the terminal, so the terminal reports its camera pose, the server sends it as
 * `encounter_player_pose` and the card applies it (the zoom scaled to the card's own size). No pose: shared framing.
 */
import { useMemo } from 'react';
import { EncounterView as PlayerEncounterView } from '@/components/domain/encounter/EncounterView';
import { toViewOrientation } from '@/components/domain/encounter/geometry/viewOrientation';
import type { FollowPose } from '@/components/domain/ship3d/camera/poseStore';
import type { ActiveView } from '@/types/gmConsole';
import './PlayerViewCard.css';

export interface PlayerViewCardProps {
  activeView: ActiveView;
}

export function PlayerViewCard({ activeView }: PlayerViewCardProps) {
  const wirePose = activeView.encounter_player_pose ?? null;
  const followPose = useMemo<FollowPose | null>(
    () =>
      wirePose
        ? { position: wirePose.position, target: wirePose.target, zoom: wirePose.zoom, viewHeight: wirePose.view_height }
        : null,
    [wirePose?.position[0], wirePose?.position[1], wirePose?.position[2], wirePose?.target[0], wirePose?.target[1], wirePose?.target[2], wirePose?.zoom, wirePose?.view_height], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const viewOrientation = toViewOrientation(activeView.encounter_projection, activeView.encounter_rotation_offset);
  return (
    <div className="player-view-card" data-testid="player-view-card" aria-label="Player view">
      <div className="player-view-card__title">PLAYER VIEW</div>
      <div className="player-view-card__surface" inert>
        <PlayerEncounterView
          locationSlug={activeView.location_slug || null}
          locationType={activeView.location_type || null}
          // The GM's ActiveView types location_data narrowly; the wire value is the same one the player display reads.
          locationData={(activeView.location_data ?? null) as never}
          encounterLevel={activeView.encounter_level}
          roomVisibility={activeView.encounter_room_visibility}
          doorStatus={activeView.encounter_door_status}
          ventsVisible={activeView.encounter_vents_visible}
          viewOrientation={viewOrientation}
          dev3d={activeView.dev_3d === true}
          currentDeckId={activeView.encounter_deck_id}
          tokens={activeView.encounter_tokens}
          isGM={false}
          // Its own pose key: the GM's main map keeps a local pose under the location slug, and this card must show the
          // broadcast pose alone, never that one.
          poseKey={`playerview.${activeView.location_slug}`}
          followPose={followPose}
          roomLabels={false}
        />
      </div>
    </div>
  );
}
