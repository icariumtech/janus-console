/**
 * PlayerViewCard: a floating, view-only card on the GM ENCOUNTER view that shows what the players are looking at.
 *
 * It mounts the player display's own `EncounterView` and feeds it the live broadcast values (deck, projection and
 * rotation, room visibility, doors, vents, tokens) straight off `activeView`, the same ones `/terminal/` gets. It is
 * therefore not a GM-side copy: it is fog-filtered, carries no GM overlay and has no write path (no token callback,
 * `isGM` false). Zoom is not broadcast, so the card uses the same default framing a player screen starts with.
 */
import { EncounterView as PlayerEncounterView } from '@/components/domain/encounter/EncounterView';
import { toViewOrientation } from '@/components/domain/encounter/geometry/viewOrientation';
import type { ActiveView } from '@/types/gmConsole';
import './PlayerViewCard.css';

export interface PlayerViewCardProps {
  activeView: ActiveView;
}

export function PlayerViewCard({ activeView }: PlayerViewCardProps) {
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
        />
      </div>
    </div>
  );
}
