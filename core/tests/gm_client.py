"""Shared test helper: a Django test client holding a logged-in GM session."""
from django.contrib.auth import get_user_model
from django.test import Client


def gm_client():
    """Return a test `Client` logged in as the user `gm`.

    GM views gate with a bare `@login_required`, so any authenticated user is a GM. Tests
    that read the GM-only all-decks listing use this helper instead of weakening the gate.
    Idempotent: calling it twice reuses the same user.
    """
    user, _ = get_user_model().objects.get_or_create(username='gm')
    client = Client()
    client.force_login(user)
    return client
