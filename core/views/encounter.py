from django.http import JsonResponse
from django.contrib.auth.decorators import login_required
from django.views.decorators.csrf import csrf_exempt
from pathlib import Path
import json
import uuid
from core.data_loader import get_loader
from core.active_view_store import get_state
from core.sse_broadcaster import broadcaster
from core.wire_json import wire_non_finite
from core.encounter_utils import normalize_deck_poi
from core.encounter_shafts import all_deck_shaft_pois, all_deck_shaft_sizes
from core.ship_scene import model_settings_for_gm
import core.encounter_state as enc
from core.token_guard import cell_occupied, is_gm_request, player_move_refusal
from .helpers import WireJsonResponse, gm_only, post_json, post_only


@login_required
@post_json
def api_encounter_switch_level(request, data):
    """
    Switch the current encounter deck/level.
    POST: { level: number, deck_id: string }
    """

    level = data.get('level', 1)
    deck_id = data.get('deck_id', '')

    enc.switch_level(level, deck_id)

    return JsonResponse({'success': True, 'level': level, 'deck_id': deck_id})




@login_required
@post_json
def api_encounter_toggle_room(request, data):
    """
    Toggle room visibility for players.
    POST: { room_id: string, visible?: boolean }
    If visible is not specified, toggles the current state.
    """

    room_id = data.get('room_id')
    if not room_id:
        return JsonResponse({'error': 'room_id required'}, status=400)

    explicit_visible = data.get('visible')
    new_visible, _ = enc.toggle_room(room_id, None if 'visible' not in data else bool(explicit_visible))

    return JsonResponse({
        'success': True,
        'room_id': room_id,
        'visible': new_visible,
        'room_visibility': get_state().get('encounter_room_visibility', {}),
    })




@login_required
def api_encounter_room_visibility(request):
    """
    Get or set room visibility for current level.
    GET: Returns { room_visibility: { room_id: bool, ... } }
    POST: { room_visibility: { room_id: bool, ... } }
    """

    if request.method == 'GET':
        current = get_state()
        return JsonResponse({'room_visibility': current.get('encounter_room_visibility') or {}})

    if request.method == 'POST':
        try:
            data = json.loads(request.body)
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON'}, status=400)

        visibility = data.get('room_visibility', {})
        enc.set_room_visibility(visibility)
        return JsonResponse({'success': True, 'room_visibility': visibility})

    return JsonResponse({'error': 'Method not allowed'}, status=405)




@login_required
@post_json
def api_encounter_set_vents_visible(request, data):
    """
    Show or hide all vents for players.
    POST: { visible: boolean }
    """
    visible = bool(data.get('visible', False))
    enc.set_vents_visible(visible)

    return JsonResponse({'success': True, 'vents_visible': visible})


@login_required
@post_json
def api_encounter_set_hologram(request, data):
    """
    Switch the shared encounter display between the 2D map and the 3D hologram.
    POST: { enabled: boolean }
    """
    if not isinstance(data, dict):
        return JsonResponse({'error': 'Request body must be a JSON object'}, status=400)
    try:
        new_state = enc.set_hologram(data.get('enabled'))
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)

    return JsonResponse({'success': True, 'hologram': new_state['encounter_hologram']})


@login_required
@post_json
def api_encounter_rotate_view(request, data):
    """
    Rotate the shared encounter view one 90-degree step.
    POST: { delta: 90 | -90 }
    """
    if not isinstance(data, dict):
        return JsonResponse({'error': 'Request body must be a JSON object'}, status=400)
    try:
        new_state = enc.rotate_view(data.get('delta'))
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)

    return JsonResponse({
        'success': True,
        'rotation_offset': new_state['encounter_rotation_offset'],
    })


@login_required
@post_json
def api_encounter_set_projection(request, data):
    """
    Set the shared encounter projection. POST: { projection: 'top-down' | 'iso' }
    """
    if not isinstance(data, dict):
        return JsonResponse({'error': 'Request body must be a JSON object'}, status=400)
    try:
        new_state = enc.set_projection(data.get('projection'))
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)

    return JsonResponse({
        'success': True,
        'projection': new_state['encounter_projection'],
    })


@login_required
@post_json
def api_encounter_set_door_status(request, data):
    """
    Set door status for a connection (door).
    POST: { connection_id: string, door_status: string }
    Valid statuses: OPEN, CLOSED, LOCKED, SEALED, DAMAGED
    """

    connection_id = data.get('connection_id')
    door_status = data.get('door_status')

    if not connection_id or not door_status:
        return JsonResponse({'error': 'connection_id and door_status required'}, status=400)

    try:
        enc.set_door_status(connection_id, door_status)
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)

    all_door_status = get_state().get('encounter_door_status', {})
    return JsonResponse({
        'success': True,
        'connection_id': connection_id,
        'door_status': door_status,
        'all_door_status': all_door_status,
    })




@csrf_exempt
@gm_only
@post_json
def api_encounter_place_token(request, data):
    """
    Place a new token on the encounter map.
    POST: { type: string, name: string, x: int, y: int, image_url?: string, room_id?: string }
    Valid types: player, npc, creature, object
    """

    token_type = data.get('type')
    name = data.get('name')
    x = data.get('x')
    y = data.get('y')
    image_url = data.get('image_url', '')
    room_id = data.get('room_id', '')

    if not token_type or not name or x is None or y is None:
        return JsonResponse({'error': 'type, name, x, and y are required'}, status=400)

    valid_types = ['player', 'npc', 'creature', 'object']
    if token_type not in valid_types:
        return JsonResponse({'error': f'Invalid type. Must be one of: {", ".join(valid_types)}'}, status=400)

    if not isinstance(x, int) or not isinstance(y, int):
        return JsonResponse({'error': 'x and y must be integers'}, status=400)

    token_id = uuid.uuid4().hex[:8]
    token_data = {
        'type': token_type,
        'name': name,
        'x': x,
        'y': y,
        'status': [],
        'image_url': image_url,
        'room_id': room_id,
    }

    state = get_state()
    slug = state.get('location_slug', '')
    deck_id = state.get('encounter_deck_id', '')
    if cell_occupied(enc.get_tokens_for_location(slug, deck_id), x, y):
        return JsonResponse({'error': 'Cell is occupied'}, status=409)
    tokens = enc.place_token(slug, deck_id, token_id, token_data)

    return JsonResponse({'success': True, 'token_id': token_id, 'tokens': tokens})




@csrf_exempt
@post_json
def api_encounter_move_token(request, data):
    """
    Move an existing token to a new position.
    POST: { token_id: string, x: int, y: int, room_id?: string }
    """

    token_id = data.get('token_id')
    x = data.get('x')
    y = data.get('y')
    room_id = data.get('room_id', '')

    if not token_id or x is None or y is None:
        return JsonResponse({'error': 'token_id, x, and y are required'}, status=400)

    if not isinstance(x, int) or not isinstance(y, int):
        return JsonResponse({'error': 'x and y must be integers'}, status=400)

    state = get_state()
    slug = state.get('location_slug', '')
    deck_id = state.get('encounter_deck_id', '')
    existing = enc.get_tokens_for_location(slug, deck_id)
    # A non-string id (an unhashable list or dict would 500 in the state store) names no token.
    token = existing.get(token_id) if isinstance(token_id, str) else None
    if not isinstance(token, dict):
        return JsonResponse({'error': 'Token not found'}, status=404)
    if not is_gm_request(request):
        refusal = player_move_refusal(token, room_id, state.get('encounter_room_visibility') or {})
        if refusal:
            return JsonResponse({'error': refusal}, status=403)
    if cell_occupied(existing, x, y, exclude_id=token_id):
        return JsonResponse({'error': 'Cell is occupied'}, status=409)
    try:
        tokens = enc.move_token(slug, deck_id, token_id, x, y, room_id)
    except KeyError:
        return JsonResponse({'error': 'Token not found'}, status=404)

    return JsonResponse({'success': True, 'token_id': token_id, 'tokens': tokens})




@csrf_exempt
@gm_only
@post_json
def api_encounter_remove_token(request, data):
    """
    Remove a token from the encounter map.
    POST: { token_id: string }
    """

    token_id = data.get('token_id')
    if not token_id:
        return JsonResponse({'error': 'token_id is required'}, status=400)

    state = get_state()
    slug = state.get('location_slug', '')
    deck_id = state.get('encounter_deck_id', '')
    try:
        tokens = enc.remove_token(slug, deck_id, token_id)
    except KeyError:
        return JsonResponse({'error': 'Token not found'}, status=404)

    return JsonResponse({'success': True, 'tokens': tokens})




@csrf_exempt
@gm_only
@post_json
def api_encounter_update_token_status(request, data):
    """
    Update the status list of a token (wounded, dead, panicked, etc.).
    POST: { token_id: string, status: [string] }
    """

    token_id = data.get('token_id')
    status = data.get('status')

    if not token_id or status is None:
        return JsonResponse({'error': 'token_id and status are required'}, status=400)

    if not isinstance(status, list):
        return JsonResponse({'error': 'status must be an array'}, status=400)

    state = get_state()
    slug = state.get('location_slug', '')
    deck_id = state.get('encounter_deck_id', '')
    try:
        tokens = enc.update_token_status(slug, deck_id, token_id, status)
    except KeyError:
        return JsonResponse({'error': 'Token not found'}, status=404)

    return JsonResponse({'success': True, 'token_id': token_id, 'tokens': tokens})




@csrf_exempt
@gm_only
@post_only
def api_encounter_clear_tokens(request):
    """
    Clear all tokens from the encounter map.
    POST: {} (empty body)
    """

    state = get_state()
    slug = state.get('location_slug', '')
    deck_id = state.get('encounter_deck_id', '')
    enc.clear_tokens(slug, deck_id)

    return JsonResponse({'success': True, 'tokens': {}})




@login_required
@post_json
def api_encounter_toggle_portrait(request, data):
    """
    Toggle an NPC portrait display on the terminal.
    POST: { npc_id: string }
    If npc_id is already in encounter_active_portraits, removes it (dismiss).
    If not, appends it (show).
    """

    npc_id = data.get('npc_id', '').strip()
    if not npc_id:
        return JsonResponse({'error': 'npc_id required'}, status=400)

    portraits = enc.toggle_portrait(npc_id)
    return JsonResponse({'success': True, 'active_portraits': portraits})




@csrf_exempt
def api_encounter_token_images(request):
    """
    Get list of available token images from campaign data.
    GET: Returns list of image objects with id, name, type, url, source
    """

    if request.method != 'GET':
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    loader = get_loader()
    images = []

    # Load crew portraits
    crew = loader.load_crew()
    for member in crew:
        if member.get('portrait'):
            images.append({
                'id': member.get('id', member.get('name', '')),
                'name': member.get('name', ''),
                'type': 'player',
                'url': member.get('portrait'),
                'source': 'crew'
            })

    # Load NPC portraits
    npcs = loader.load_npcs()
    for npc in npcs:
        if npc.get('portrait'):
            images.append({
                'id': npc.get('id', npc.get('name', '')),
                'name': npc.get('name', ''),
                'type': 'npc',
                'url': npc.get('portrait'),
                'source': 'npc'
            })

    # Scan loose image files in the portraits directory
    npc_images_dir = loader.data_dir / 'campaign' / 'images' / 'portraits'
    if npc_images_dir.exists():
        for img_file in npc_images_dir.iterdir():
            if img_file.is_file() and img_file.suffix.lower() in ['.png', '.jpg', '.jpeg', '.webp']:
                images.append({
                    'id': img_file.name,
                    'name': img_file.stem,
                    'type': 'creature',
                    'url': str(img_file.relative_to(loader.data_dir)),
                    'source': 'images'
                })

    return JsonResponse({'images': images})





def api_encounter_map_data(request, location_slug):
    """
    Get encounter map data for a location including multi-deck support.
    Public endpoint - returns manifest + current deck data + room visibility.
    GET: /api/encounter-map/<location_slug>/
    Optional query param: deck_id - specific deck to load
    """

    loader = get_loader()

    # Find location by walking hierarchy
    location = loader.find_location_by_slug(location_slug)
    if not location:
        return JsonResponse({'error': 'Location not found'}, status=404)

    if not location.get('directory'):
        return JsonResponse({'error': 'No map data for location'}, status=404)

    location_dir = Path(location['directory'])
    deckplan = loader.load_deckplan(location_dir)
    if not deckplan or not deckplan.get('decks'):
        return JsonResponse({'error': 'No map data for location'}, status=404)

    decks = deckplan['decks']
    default_deck = next((d for d in decks if d.get('default')), decks[0])
    manifest = {
        'name': deckplan.get('name', location.get('name', '')),
        'facility_type': deckplan.get('facility_type', location.get('type', '')),
        'total_decks': deckplan['total_decks'],
        'decks': [{'id': d['id'], 'name': d.get('name', d['id']),
                    'level': d.get('level', 1), 'default': d.get('default', False)}
                   for d in decks],
        'hull': deckplan.get('hull'),
    }
    map_data = {
        'is_multi_deck': True,
        'manifest': manifest,
        'current_deck': {**default_deck, 'deck_id': default_deck['id']},
        'current_deck_id': default_deck['id'],
    }

    # Get active view for room visibility and current deck
    active_view = get_state()

    # Handle optional deck_id query param - fall back to active_view encounter_deck_id
    requested_deck_id = request.GET.get('deck_id') or active_view.get('encounter_deck_id', '')

    # If a specific deck is requested, find it in the deckplan decks list
    if requested_deck_id:
        deck = next((d for d in deckplan['decks'] if d['id'] == requested_deck_id), None)
        if deck:
            map_data['current_deck'] = {**deck, 'deck_id': deck['id']}
            map_data['current_deck_id'] = requested_deck_id

    # Normalize room-level POIs into the top-level poi array on the active deck.
    # Phase 36 T-36-21 (accepted exposure, user-approved 2026-11-23 under Phase 35 D-17 / AR-35-01):
    # this public GM read path returns hidden-room POIs, shaft keys included, by design. The GM map
    # needs them to dim hidden stops (D-13). The guarded surface is the player SSE payload
    # (T-36-18, T-36-20), so this must not be filtered here.
    if map_data.get('is_multi_deck') and map_data.get('current_deck'):
        map_data['current_deck'] = wire_non_finite(normalize_deck_poi(map_data['current_deck']))
    elif map_data.get('rooms'):
        map_data = normalize_deck_poi(map_data)

    # Add room visibility state
    map_data['room_visibility'] = active_view.get('encounter_room_visibility') or {}
    map_data['encounter_level'] = active_view.get('encounter_level', 1)
    map_data['encounter_deck_id'] = active_view.get('encounter_deck_id', '')

    return WireJsonResponse(map_data)




@login_required
def api_encounter_all_decks(request, location_slug):
    """
    Get all decks' data for a multi-deck location.
    Requires a GM login (`@login_required`): an anonymous caller is redirected to the login page
    and receives no deck data (review IN-03, quick 261206-hrm).
    Used by GM console to show rooms across all levels.
    GET: /api/encounter-map/<location_slug>/all-decks/
    """

    loader = get_loader()

    # Find location by walking hierarchy
    location = loader.find_location_by_slug(location_slug)
    if not location:
        return JsonResponse({'error': 'Location not found'}, status=404)

    if not location.get('directory'):
        return JsonResponse({'error': 'No map data for location'}, status=404)

    location_dir = Path(location['directory'])
    deckplan = loader.load_deckplan(location_dir)
    if not deckplan or not deckplan.get('decks'):
        return JsonResponse({'error': 'No map data for location'}, status=404)

    decks = deckplan['decks']
    manifest = {
        'name': deckplan.get('name', location.get('name', '')),
        'facility_type': deckplan.get('facility_type', location.get('type', '')),
        'total_decks': deckplan['total_decks'],
        'decks': [{'id': d['id'], 'name': d.get('name', d['id']),
                    'level': d.get('level', 1), 'default': d.get('default', False)}
                   for d in decks],
        'hull': deckplan.get('hull'),
    }
    active_view = get_state()
    # Phase 36 D-16: every drawable shaft stop per deck, with its room (GM only). The listing is
    # GM-only now (review IN-03, quick 261206-hrm), so the stops with their room (T-36-07) and the
    # top-level `shaft_sizes` (D-23, T-36-35) reach GM sessions only; `room` must never be added to
    # the player wire (`adjacent_decks[].poi`).
    stops_by_deck = all_deck_shaft_pois(decks)
    # Phase 38 D-11, D-17: `doors` and the unfiltered `model_settings.accents` are GM-only for the same
    # reason (T-38-11), and the room geometry in `rooms` is now GM-only on this listing too, while
    # `api_encounter_map_data` still serves the current deck's rooms under risk AR-35-01. No fault flag:
    # each deck carries its `rotation` and `doors`, which is all the GM 3D surface needs to run the
    # rotation and door checks itself.
    return WireJsonResponse({
        'is_multi_deck': True,
        'manifest': manifest,
        'decks': [{'id': d['id'], 'name': d.get('name', d['id']),
                    'level': d.get('level', 1), 'rooms': d.get('rooms', []),
                    'rotation': d.get('rotation', 0),
                    'unit_size': d.get('unit_size', 40),
                    'hull': d.get('hull'),
                    'poi': stops_by_deck.get(d['id'], []),
                    'doors': d.get('doors', [])}
                   for d in sorted(decks, key=lambda d: d.get('level', 0))],
        'room_visibility': active_view.get('encounter_room_visibility') or {},
        'current_deck_id': active_view.get('encounter_deck_id', ''),
        'shaft_sizes': all_deck_shaft_sizes(decks, deckplan.get('shafts')),
        'model_settings': model_settings_for_gm(deckplan, loader.data_dir, location_dir),
    })




def api_terminal_data(request, location_slug, terminal_slug):
    """
    Get terminal data including messages for display.
    GET: /api/terminal/<location_slug>/<terminal_slug>/
    """

    loader = get_loader()

    # Find location by walking hierarchy
    location = loader.find_location_by_slug(location_slug)
    if not location:
        return JsonResponse({'error': 'Location not found'}, status=404)

    # Find terminal in location
    terminals = location.get('terminals', [])
    terminal = next((t for t in terminals if t['slug'] == terminal_slug), None)
    if not terminal:
        return JsonResponse({'error': 'Terminal not found'}, status=404)

    # Format messages for the response
    def format_message(msg):
        timestamp = msg.get('timestamp')
        if hasattr(timestamp, 'isoformat'):
            timestamp = timestamp.isoformat()
        return {
            'message_id': msg.get('message_id', msg.get('filename', '')),
            'subject': msg.get('subject', ''),
            'from': msg.get('from', ''),
            'to': msg.get('to', ''),
            'content': msg.get('content', ''),
            'timestamp': timestamp,
            'priority': msg.get('priority', 'NORMAL'),
            'read': msg.get('read', True),
            'folder': msg.get('folder', 'inbox'),
            'contact': msg.get('contact', ''),
            'conversation_id': msg.get('conversation_id', ''),
            'in_reply_to': msg.get('in_reply_to', ''),
        }

    def format_log(log):
        timestamp = log.get('timestamp')
        if hasattr(timestamp, 'isoformat'):
            timestamp = timestamp.isoformat()
        return {
            'log_id': log.get('filename', ''),
            'title': log.get('title', ''),
            'author': log.get('author', ''),
            'timestamp': timestamp,
            'content': log.get('content', ''),
        }

    inbox = [format_message(m) for m in terminal.get('inbox', [])]
    sent = [format_message(m) for m in terminal.get('sent', [])]
    logs = [format_log(l) for l in terminal.get('logs', [])]

    return JsonResponse({
        'slug': terminal.get('slug'),
        'owner': terminal.get('owner', ''),
        'terminal_id': terminal.get('terminal_id', ''),
        'access_level': terminal.get('access_level', 'PUBLIC'),
        'description': terminal.get('description', ''),
        'location_name': location.get('name', ''),
        'inbox': inbox,
        'sent': sent,
        'logs': logs,
    })


# =============================================================================
# JANUS Channel Management (Multi-Channel Support)
# =============================================================================


@csrf_exempt
@post_json
def api_encounter_player_pose(request, data):
    """
    The player terminal reports its camera pose so the GM Player View card can mirror it. Public, like the
    player token move: the terminal is not logged in. The pose is validated and dropped if it was made against a
    view that is no longer live. POST: { pose: null } clears it, or
    { pose: { slug, deck_id, projection, rotation_offset, position[3], target[3], zoom, view_height } }
    """
    if not isinstance(data, dict) or 'pose' not in data:
        return JsonResponse({'error': 'pose is required (an object, or null to clear)'}, status=400)
    try:
        applied, _state = enc.set_player_pose(data['pose'])
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)
    return JsonResponse({'success': True, 'applied': applied})
