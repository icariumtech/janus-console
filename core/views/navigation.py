from django.http import JsonResponse
from django.contrib.auth.decorators import login_required
from django.views.decorators.csrf import csrf_exempt
from pathlib import Path
from core.data_loader import get_loader
from core.encounter_view import normalize_default_view
from core.active_view_store import get_state
from core.sse_broadcaster import broadcaster
from core.janus_session import JanusSessionManager
from .active_view import sync_state, build_active_view_payload
from .helpers import post_json, post_only


@login_required
@post_json
def api_switch_view(request, data):
    """
    API endpoint to switch the active view.
    POST: { view_type: string, location_slug?: string, view_slug?: string }
    """

    current = get_state()
    new_view_type = data.get('view_type', 'STANDBY')
    new_location_slug = data.get('location_slug', '')

    # Check if we're switching to a different ENCOUNTER location
    is_new_encounter_location = (
        new_view_type == 'ENCOUNTER' and
        new_location_slug and
        (current.get('location_slug') != new_location_slug or current.get('view_type') != 'ENCOUNTER')
    )

    # Build update kwargs — start with base fields
    update_kwargs = {
        'view_type': new_view_type,
        'location_slug': new_location_slug,
        'view_slug': data.get('view_slug', ''),
        # Clear overlay when switching views
        'overlay_location_slug': '',
        'overlay_terminal_slug': '',
        'overlay_doc_slug': '',
    }

    # Auto-set JANUS channel based on view type
    if new_view_type == 'JANUS_TERMINAL':
        update_kwargs['janus_active_channel'] = 'story'
        # Clear story channel conversation on JANUS_TERMINAL view switch
        JanusSessionManager.clear_conversation('story')
    elif new_view_type == 'BRIDGE':
        update_kwargs['janus_active_channel'] = 'bridge'
        # Clear bridge channel conversation on BRIDGE view switch
        JanusSessionManager.clear_conversation('bridge')
    elif new_view_type == 'ENCOUNTER' and new_location_slug:
        update_kwargs['janus_active_channel'] = f'encounter-{new_location_slug}'

    # When switching to a new ENCOUNTER location, initialize all rooms as hidden
    if is_new_encounter_location:
        # Clear portrait overlays when switching to a new encounter location
        update_kwargs['encounter_active_portraits'] = []
        loader = get_loader()
        location = loader.find_location_by_slug(new_location_slug)
        deckplan = None
        if location and location.get('directory'):
            deckplan = loader.load_deckplan(Path(location['directory']))
        if deckplan and deckplan.get('decks'):
            decks = deckplan['decks']
            # Collect all room IDs from all decks and set them to hidden
            all_room_ids = [r['id'] for deck in decks for r in deck.get('rooms', [])]
            update_kwargs['encounter_room_visibility'] = {rid: False for rid in all_room_ids}
            # The map now holds THIS location's rooms; record the owner in the same write
            # (a location without decks changes neither the map nor its owner, WR-01).
            update_kwargs['encounter_visibility_owner_slug'] = new_location_slug

            # Set default deck level and ID
            default_deck = next((d for d in decks if d.get('default')), decks[0] if decks else None)
            if default_deck:
                update_kwargs['encounter_level'] = default_deck.get('level', 1)
                update_kwargs['encounter_deck_id'] = default_deck.get('id', '')
            else:
                update_kwargs['encounter_level'] = 1
                update_kwargs['encounter_deck_id'] = ''

        # Apply the authored default view only when the location itself changes.
        # BRIDGE/STANDBY switches clear location_slug, so the dedicated marker
        # (not location_slug) tells a return to the same location from a new one (D-16).
        if current.get('encounter_view_location_slug') != new_location_slug:
            default_view = normalize_default_view(deckplan.get('default_view') if deckplan else None)
            update_kwargs['encounter_projection'] = default_view['projection']
            update_kwargs['encounter_rotation_offset'] = default_view['rotation_offset']
            update_kwargs['encounter_view_location_slug'] = new_location_slug
            # A new location always opens on its 2D map; the GM opts into the hologram.
            update_kwargs['encounter_hologram'] = False

    new_state = sync_state(**update_kwargs)

    return JsonResponse({
        'success': True,
        'view_type': new_state['view_type'],
        'location_slug': new_state['location_slug']
    })




@login_required
@post_json
def api_show_terminal(request, data):
    """
    API endpoint to show a terminal overlay.
    POST: { location_slug: string, terminal_slug: string }
    """

    new_state = sync_state(
        overlay_location_slug=data.get('location_slug', ''),
        overlay_terminal_slug=data.get('terminal_slug', ''),
    )

    return JsonResponse({
        'success': True,
        'overlay_terminal_slug': new_state['overlay_terminal_slug']
    })




@csrf_exempt
@post_json
def api_bridge_selection(request, data):
    """
    Public API endpoint to update the player's current bridge map selection.

    INTENTIONALLY UNAUTHENTICATED: Called by the player terminal at
    `/terminal/`, which is itself an unauthenticated route. Adding
    `@login_required` here would return a 302 redirect for player
    sessions and break bridge map navigation.

    Writes ephemeral in-memory state only (view_slug / bridge_tab /
    bridge_map_mode / bridge_label) — no persistent data side effect.
    The audit flagged this as low-severity (no persistent write); the
    resolution is documentation, not authentication. See Phase 20
    RESEARCH.md Pattern 2 for the full caller list.

    Called by the player terminal when navigating the bridge galaxy/system/orbit map.
    POST: { location_slug?: string, tab?: string, map_mode?: string, label?: string }
    """

    kwargs = {}
    if 'location_slug' in data:
        kwargs['view_slug'] = data['location_slug']
    if 'tab' in data:
        kwargs['bridge_tab'] = data['tab']
        kwargs['bridge_label'] = ''  # clear label on tab change
    if 'map_mode' in data:
        kwargs['bridge_map_mode'] = data['map_mode']
    if 'label' in data:
        kwargs['bridge_label'] = data['label']
    new_state = sync_state(**kwargs)

    return JsonResponse({'success': True})




@csrf_exempt
@login_required
@post_json
def api_set_ship_location(request, data):
    """GM action: set the ship's current galactic position. Writes to ship.yaml + broadcasts SSE."""
    location_slug = data.get('location_slug', '')
    loader = get_loader()
    loader.save_ship_location(location_slug)
    # Broadcast updated ship status so all clients see the new location_slug
    try:
        ship_data = loader.load_ship_status()
        if ship_data:
            broadcaster.announce_ship_status(ship_data)
    except Exception:
        pass
    return JsonResponse({'success': True, 'location_slug': location_slug})




@csrf_exempt
@post_only
def api_hide_terminal(request):
    """
    Public API endpoint to hide the terminal overlay.
    Called by players when they dismiss the terminal dialog.
    POST: {}
    """

    new_state = sync_state(
        overlay_location_slug='',
        overlay_terminal_slug='',
    )

    return JsonResponse({
        'success': True
    })




@login_required
@post_only
def api_show_doc(request, slug):
    """
    GM endpoint — push a campaign doc to the player display.
    POST: /api/gm/show-doc/<slug>/
    """
    new_state = sync_state(overlay_doc_slug=slug)

    return JsonResponse({'success': True, 'overlay_doc_slug': slug})




@csrf_exempt
@post_only
def api_hide_doc(request):
    """
    Public endpoint — hide the document overlay (called by players on dismiss).
    POST: {}
    """
    new_state = sync_state(overlay_doc_slug='')

    return JsonResponse({'success': True})


