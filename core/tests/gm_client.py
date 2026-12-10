"""Shared test helper: a Django test client holding a logged-in GM session."""
from django.contrib.auth import get_user_model
from django.test import Client


def gm_client():
    """Return a test `Client` logged in as the staff user `gm`.

    Most GM views elsewhere gate with a bare `@login_required`, so any login reaches them.
    The token write endpoints also need the staff flag (Phase 40, T-40-45), because a
    logged-in player account without it is judged a player display. A test that needs a
    player login builds its own user without the flag. Tests that read the GM-only
    all-decks listing use this helper instead of weakening the gate.
    Idempotent: calling it twice reuses the same user.
    """
    user, created = get_user_model().objects.get_or_create(
        username='gm', defaults={'is_staff': True}
    )
    if not created and not user.is_staff:
        user.is_staff = True
        user.save(update_fields=['is_staff'])
    client = Client()
    client.force_login(user)
    return client
