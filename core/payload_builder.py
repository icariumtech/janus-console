"""
PayloadBuilder — builds the enriched SSE payload from raw active-view state.

Separates stable data (NPCs, ship deckplan) from live state (token positions,
door status, room visibility). Stable data is cached with a 30-second TTL so
high-frequency mutations (token drag, door changes) don't hit disk on every
broadcast.
"""

import logging
import time
from pathlib import Path
from typing import Any
from django.conf import settings
from core.encounter_utils import (
    build_adjacent_decks, build_deck_hulls, normalize_deck_poi, wire_colliding_room_ids,
)
from core import encounter_state
from core.wire_json import wire_non_finite
from core.encounter_shafts import (
    attach_ghost_shaft_pois, hidden_active_shaft_stops, player_shaft_sizes, shaft_continuations,
    ship_deck_visibility, withhold_player_deck_fog, withhold_ship_deck_fog,
)
from core.ship_scene import filter_accents_for_player, grid_center_for, model_settings_for_player, read_model_settings

logger = logging.getLogger(__name__)

_NPC_TTL = 30.0
_SHIP_DECK_TTL = 30.0


class PayloadBuilder:
    def __init__(self, loader):
        self._loader = loader
        self._npc_cache: list | None = None
        self._npc_cache_at: float = 0.0
        self._ship_deck_cache: dict | None = None
        self._ship_deck_cache_at: float = 0.0
        self._ship_slug_cache: str | None = None
        self._ship_slug_cache_at: float = 0.0
        self._ship_model_cache: dict | None = None
        self._ship_model_cache_at: float = 0.0

    def _get_npcs(self) -> list:
        now = time.monotonic()
        if self._npc_cache is None or now - self._npc_cache_at > _NPC_TTL:
            self._npc_cache = self._loader.load_npcs()
            self._npc_cache_at = now
        return self._npc_cache

    def _get_ship_deck(self) -> dict | None:
        now = time.monotonic()
        if self._ship_deck_cache is None or now - self._ship_deck_cache_at > _SHIP_DECK_TTL:
            self._ship_deck_cache = self._load_ship_deck()
            self._ship_deck_cache_at = now
        return self._ship_deck_cache

    def _get_ship_model_settings(self) -> dict:
        """The raw ship `model_settings` (centre plus every accent, unfiltered), 30 second cache.

        Kept apart from `_get_ship_deck` on purpose (Phase 41 D-08): `withhold_ship_deck_fog` copies every
        top-level key of the cached deck, so a stray key there would be cached and copied. Callers must
        never write into the returned dict; `build` makes a new one per request.
        """
        now = time.monotonic()
        if self._ship_model_cache is None or now - self._ship_model_cache_at > _SHIP_DECK_TTL:
            self._ship_model_cache = self._load_ship_model_settings()
            self._ship_model_cache_at = now
        return self._ship_model_cache

    def _load_ship_model_settings(self) -> dict:
        ship_dir = self._loader.data_dir / "campaign" / "ship"
        deckplan = None
        try:
            deckplan = self._loader.load_deckplan(ship_dir)
            return {'grid_center': grid_center_for(deckplan), **read_model_settings(self._loader.data_dir, ship_dir)}
        except Exception:  # a failure here never fails the payload; the browser falls back to its defaults
            logger.warning('ship model_settings skipped for %s', ship_dir, exc_info=True)
            return {'grid_center': grid_center_for(deckplan), 'accents': {}}

    def _get_ship_slug(self) -> str:
        """The campaign ship's slug from ship.yaml, '' when unknown (30 second cache, fails closed)."""
        now = time.monotonic()
        if self._ship_slug_cache is None or now - self._ship_slug_cache_at > _SHIP_DECK_TTL:
            self._ship_slug_cache = self._load_ship_slug()
            self._ship_slug_cache_at = now
        return self._ship_slug_cache

    def _load_ship_slug(self) -> str:
        try:
            status = self._loader.load_ship_status()
        except Exception as exc:  # a failure to read ship.yaml must never break the payload
            logger.warning('ship slug unavailable, ship-deck fog fails closed: %s', exc)
            return ''
        slug = status.get('slug') if isinstance(status, dict) else None
        return slug if isinstance(slug, str) and slug else ''

    def _load_ship_deck(self) -> dict | None:
        ship_dir = self._loader.data_dir / "campaign" / "ship"
        if not ship_dir.exists():
            return None
        deckplan = self._loader.load_deckplan(ship_dir)
        if not deckplan or not deckplan.get('decks'):
            return None
        decks = deckplan['decks']
        default_deck = next((d for d in decks if d.get('default')), decks[0] if decks else None)
        if not default_deck:
            return None
        manifest = {
            'name': 'USCSS Morrigan',
            'facility_type': 'ship',
            'total_decks': deckplan['total_decks'],
            'decks': [
                {'id': d['id'], 'name': d['name'], 'level': d.get('level', 1),
                 'default': d.get('default', False)}
                for d in decks
            ],
            'hull': deckplan.get('hull'),
        }
        return {
            'ship_deck_data': {
                'is_multi_deck': True,
                'manifest': wire_non_finite(manifest),
                'current_deck': wire_non_finite(normalize_deck_poi({**default_deck, 'deck_id': default_deck['id']})),
                'current_deck_id': default_deck['id'],
                'slug': 'deckplan',
            },
            'ship_deck_total_decks': deckplan['total_decks'],
            'ship_deck_all_decks': {
                deck['id']: wire_non_finite(normalize_deck_poi({**deck, 'deck_id': deck['id']}))
                for deck in decks
            },
        }

    def build(self, state: dict) -> dict:
        response: dict[str, Any] = {
            'location_slug': state.get('location_slug', ''),
            'view_type': state.get('view_type', 'STANDBY'),
            'view_slug': state.get('view_slug', ''),
            'bridge_tab': state.get('bridge_tab', ''),
            'bridge_map_mode': state.get('bridge_map_mode', 'galaxy'),
            'bridge_label': state.get('bridge_label', ''),
            'overlay_location_slug': state.get('overlay_location_slug', ''),
            'overlay_terminal_slug': state.get('overlay_terminal_slug', ''),
            'overlay_doc_slug': state.get('overlay_doc_slug', ''),
            'janus_mode': state.get('janus_mode', 'DISPLAY'),
            'janus_location_path': state.get('janus_location_path', ''),
            'janus_dialog_open': state.get('janus_dialog_open', False),
            'janus_active_channel': state.get('janus_active_channel', 'story'),
            'encounter_level': state.get('encounter_level', 1),
            'encounter_deck_id': state.get('encounter_deck_id', ''),
            'encounter_room_visibility': state.get('encounter_room_visibility', {}),
            'encounter_door_status': state.get('encounter_door_status', {}),
            'encounter_vents_visible': state.get('encounter_vents_visible', False),
            'encounter_projection': state.get('encounter_projection', 'top-down'),
            'encounter_rotation_offset': state.get('encounter_rotation_offset', 0),
            'encounter_hologram': state.get('encounter_hologram', False),
            'encounter_player_pose': encounter_state.visible_player_pose(state),
            # Phase 38 D-07: read at call time so tests can override it; the legacy field above stays until Phase 47.
            'dev_3d': bool(settings.JANUS_DEV_3D),
            'encounter_tokens': encounter_state.get_tokens_for_location(
                state.get('location_slug', ''), state.get('encounter_deck_id', '')
            ),
            'encounter_active_portraits': list(state.get('encounter_active_portraits', [])),
        }

        npcs = self._get_npcs()
        response['encounter_npc_data'] = {
            npc['id']: {
                'id': npc['id'],
                'name': npc['name'],
                'portrait': npc.get('portrait', ''),
                'met': npc.get('met') is True,
            }
            for npc in npcs
            if npc.get('id')
        }

        if state.get('view_type') == 'ENCOUNTER' and state.get('location_slug'):
            self._add_encounter_location(response, state)

        ship_deck = self._get_ship_deck()
        if ship_deck:
            # Phase 36 D-13, T-36-20: the ship-deck fields ride in every payload, so a shaft stop in
            # a hidden room is withheld here too, per request (the cache keeps the unfiltered deck).
            # Phase 39 G-1, D-R4, T-39-34: every other POI of a hidden room is withheld the same way.
            # Phase 39 D-R1, D-10, T-39-35: vents ride only while `encounter_vents_visible` is true, the
            # same single flag as the active deck (no owner dependency), so both paths agree.
            # The flat visibility map applies only when it belongs to the ship or its owner is
            # unknown (owner rule, user-approved amendment under D-13): shared room ids such as
            # `bridge` must not hide the ship's own stops during an encounter elsewhere.
            visibility = state.get('encounter_room_visibility') or {}
            ship_slug = self._get_ship_slug() if visibility else ''
            ship_fog = ship_deck_visibility(state, ship_slug, visibility)
            response.update(withhold_ship_deck_fog(ship_deck, ship_fog, state.get('encounter_vents_visible')))
            # Phase 41 D-08: the ship centre and accents ride with the ship-deck data, built per request. The
            # accents of rooms the same owner-ruled fog map hides are removed; the cached deck and the cached
            # raw settings are never written (a new dict each call). No room is filtered: players see every
            # ship room on the BRIDGE and STATUS 3D maps.
            if isinstance(response.get('ship_deck_data'), dict):
                raw = self._get_ship_model_settings()
                response['ship_deck_data'] = {
                    **response['ship_deck_data'],
                    'model_settings': {**raw, 'accents': filter_accents_for_player(raw.get('accents'), ship_fog)},
                }

        return response

    def _add_encounter_location(self, response: dict, state: dict) -> None:
        location = self._loader.find_location_by_slug(state['location_slug'])
        if not location:
            return
        response['location_type'] = location.get('type', 'unknown')
        response['location_name'] = location.get('name', '')
        response['location_data'] = location
        location_path = self._loader.get_location_path(state['location_slug'])
        if location_path:
            response['location_path'] = location_path
            if len(location_path) >= 1:
                response['location_data']['system_slug'] = location_path[0]
            if len(location_path) >= 2:
                response['location_data']['parent_slug'] = location_path[1]

        if not location.get('directory'):
            return
        location_dir = Path(location['directory'])
        deckplan = self._loader.load_deckplan(location_dir)
        if not deckplan or not deckplan.get('decks'):
            return
        decks = deckplan['decks']
        response['encounter_total_decks'] = deckplan['total_decks']
        # Phase 38 D-10, D-11: one ship centre over the whole location for every viewer, deck spacing, and
        # the accents of rooms this viewer can see (a hidden room id never rides along, T-38-08). The
        # loader deep-copies the location on every read, so this mutation matches the system_slug handling.
        # A failure here never fails the payload: the browser falls back to its defaults.
        try:
            model_settings = model_settings_for_player(
                deckplan, self._loader.data_dir, location_dir, state.get('encounter_room_visibility') or {})
        except Exception:
            logger.warning('model_settings skipped for %s', location_dir, exc_info=True)
            model_settings = {'grid_center': grid_center_for(deckplan), 'accents': {}}
        response['location_data']['model_settings'] = model_settings
        current_deck_id = state.get('encounter_deck_id', '')
        if not current_deck_id:
            default_deck = next((d for d in decks if d.get('default')), decks[0] if decks else None)
            if default_deck:
                current_deck_id = default_deck.get('id', '')
        manifest = {
            'name': deckplan.get('name', location.get('name', '')),
            'facility_type': deckplan.get('facility_type', location.get('type', '')),
            'total_decks': deckplan['total_decks'],
            'decks': [
                {'id': d['id'], 'name': d.get('name', d['id']),
                 'level': d.get('level', 1), 'default': d.get('default', False)}
                for d in decks
            ],
            'hull': deckplan.get('hull'),
        }
        if not current_deck_id:
            return
        current_deck = next((d for d in decks if d.get('id') == current_deck_id), None)
        if current_deck:
            visibility = state.get('encounter_room_visibility') or {}
            map_dict = {
                'is_multi_deck': True,
                'manifest': wire_non_finite(manifest),
                # Phase 36 D-13, T-36-18: shaft-bearing POIs of hidden rooms never reach a player here
                # (not relaxed by the 2026-11-24 amendment; their geometry rides in `hidden_shaft_stops`).
                # Phase 39 D-R1, D-R4, T-39-03, T-39-04: every POI of a hidden room is withheld too, and
                # `vents` ride only while the GM has revealed them (`encounter_vents_visible`).
                'current_deck': wire_non_finite(
                    withhold_player_deck_fog(
                        normalize_deck_poi(current_deck), visibility, state.get('encounter_vents_visible'))
                ),
                'current_deck_id': current_deck_id,
            }
            # Phase 35: neighbouring decks as fog-filtered, allowlisted ghosts.
            # Encounter maps only (D-21): _load_ship_deck is deliberately untouched.
            adjacent = build_adjacent_decks(decks, current_deck_id, visibility)
            # Phase 36 D-13 (amendment 2026-11-24): allowlisted shaft stops per neighbour (shaft, icon,
            # position only). A shaft with at least one revealed stop is sent whole, hidden ends
            # included, and judged over all its stops as the GM sees it; a shaft with none sends
            # nothing (T-36-19, T-36-25).
            adjacent = attach_ghost_shaft_pois(adjacent, decks, visibility, current_deck_id)
            if adjacent:
                map_dict['adjacent_decks'] = adjacent
                # Every deck's hull outline only, no rooms (G-35-1, user decision: amends
                # D-17 for this one field) so the stack step is identical for every active deck.
                deck_hulls = build_deck_hulls(decks)
                if deck_hulls:
                    map_dict['deck_hulls'] = deck_hulls
                # Ids shared across decks and authored on a sent deck, so the client can
                # filter the transient exiting ghost too (D-22). Ids only, no hidden ids.
                colliding = wire_colliding_room_ids(decks, current_deck_id, visibility)
                if colliding:
                    map_dict['colliding_room_ids'] = colliding
                # Phase 36 D-07: shafts that run past the window, over the same player view
                # (T-36-06): `{shaft, direction}` and nothing about where or on which deck.
                continuations = shaft_continuations(decks, current_deck_id, visibility)
                if continuations:
                    map_dict['shaft_continuations'] = continuations
                # Phase 36 D-13, wire for the active deck (2026-11-28): the hidden-room ends of
                # drawn shafts as geometry only. `current_deck` above is NOT relaxed.
                hidden_ends = hidden_active_shaft_stops(decks, current_deck_id, visibility)
                if hidden_ends:
                    map_dict['hidden_shaft_stops'] = hidden_ends
                # Phase 36 D-23: the authored sizes of the shafts shown above that are larger than
                # 1 by 1, for the sent window only (T-36-34). Only here, never in `ship_deck_*`.
                shaft_sizes = player_shaft_sizes(decks, current_deck_id, visibility, deckplan.get('shafts'))
                if shaft_sizes:
                    map_dict['shaft_sizes'] = shaft_sizes
            response['location_data']['map'] = map_dict
            response['encounter_deck_name'] = current_deck.get('name', '')

    def invalidate_stable_cache(self) -> None:
        """Force re-read of NPCs and ship deckplan on the next broadcast."""
        self._npc_cache = None
        self._ship_deck_cache = None
        self._ship_slug_cache = None
        self._ship_model_cache = None
        self._ship_model_cache_at = 0.0
