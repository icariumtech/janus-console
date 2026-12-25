"""
scene_fixture.py - the Python mirror of the normalised ship JSON that deckplan_to_json.mjs writes.

The Blender importer reads two host-written files: `<slug>.json` (the normalised ship: bounds, hull,
decks, overrides, warnings; written by Node in production) and `<slug>.owned.json` (the snapshot from
deckplan_splice.py). The Blender tests have no Node, so this module builds the same JSON from a fixture
ship directory with PyYAML (the same keys as the .mjs), plus a `door_errors` list the importer refuses on.
Test infrastructure only; no bpy.
"""

import json
import os
import sys

import yaml

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
_REPO_ROOT = os.path.dirname(os.path.dirname(_BLENDER_DIR))
for _p in (_BLENDER_DIR, _REPO_ROOT):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import deckplan_splice  # noqa: E402
import ship_validate  # noqa: E402


def _normalise_hull(hull):
    """The NormalizedHull of hullNormalizer.ts: polygon first, then polygons; None when nothing survives."""
    if not isinstance(hull, dict):
        return None
    polygons = []
    if hull.get('polygon'):
        polygons.append(hull['polygon'])
    polygons.extend(hull.get('polygons') or [])
    holes = list(hull.get('holes') or [])
    if not polygons and not holes:
        return None
    return {'polygons': polygons, 'holes': holes}


def _room(raw, deck_id, warnings):
    room = {'id': raw['id'], 'name': raw.get('name', ''), 'type': raw.get('type', 'room')}
    if raw.get('polygon'):
        room.update(shape='polygon', polygon=raw['polygon'], holes=raw.get('holes') or [])
    elif raw.get('circle'):
        room.update(shape='circle', circle=raw['circle'])
    elif raw.get('rects'):
        room['shape'] = 'rects'
        room['rects'] = [{'x': r['x'], 'y': r['y'], 'w': r['w'], 'h': r['h'], 'chamfer': r.get('chamfer', 0)}
                         for r in raw['rects']]
    else:
        warnings.append(f"{deck_id}/{raw['id']}: no shape (rects|polygon|circle), skipped")
        return None
    return room


def _door(raw):
    pos = raw.get('position') or {}
    return {'id': raw['id'], 'x': pos.get('x', 0), 'y': pos.get('y', 0), 'angle': pos.get('angle', 0),
            'width': raw.get('width', 1), 'rooms': [r for r in (raw.get('rooms') or []) if r],
            'type': raw.get('type', 'standard'), 'status': raw.get('status', 'CLOSED')}


def build_scene_json(ship_dir, place_doors=False):
    """The normalised ship dict for the fixture ship directory `ship_dir` (deckplan.yaml, optional model.yaml)."""
    with open(os.path.join(ship_dir, 'deckplan.yaml'), encoding='utf-8') as fh:
        plan = yaml.safe_load(fh)
    model_path = os.path.join(ship_dir, 'model.yaml')
    overrides = {}
    if os.path.isfile(model_path):
        with open(model_path, encoding='utf-8') as fh:
            overrides = yaml.safe_load(fh) or {}
    warnings = []
    decks = []
    for deck in sorted(plan['decks'], key=lambda d: d['level']):
        rooms = [r for r in (_room(raw, deck['id'], warnings) for raw in deck.get('rooms') or []) if r]
        decks.append({'id': deck['id'], 'name': deck.get('name'), 'level': deck['level'],
                      'rotation': deck.get('rotation', 0), 'default': bool(deck.get('default')),
                      'hull': _normalise_hull(deck.get('hull')), 'rooms': rooms,
                      'doors': [_door(d) for d in deck.get('doors') or []]})
    shared = _normalise_hull(plan.get('hull'))
    xs, ys = [], []

    def add(points):
        for x, y in points:
            xs.append(x)
            ys.append(y)

    for hull in [shared] + [d['hull'] for d in decks]:
        for polygon in (hull or {}).get('polygons', []):
            add(polygon)
    for deck in decks:
        for room in deck['rooms']:
            if room['shape'] == 'polygon':
                add(room['polygon'])
            elif room['shape'] == 'circle':
                c = room['circle']
                add([(c['cx'] - c['r'], c['cy'] - c['r']), (c['cx'] + c['r'], c['cy'] + c['r'])])
            else:
                for q in room['rects']:
                    add([(q['x'], q['y']), (q['x'] + q['w'], q['y'] + q['h'])])
    bounds = {'minX': min(xs), 'maxX': max(xs), 'minY': min(ys), 'maxY': max(ys)}
    return {'slug': os.path.basename(os.path.abspath(ship_dir)), 'name': plan.get('name'),
            'bounds': bounds, 'hull': shared, 'decks': decks, 'overrides': overrides, 'warnings': warnings,
            'door_errors': ship_validate.door_structure_errors(plan['decks'])}


def write_inputs(ship_dir, work_dir, slug):
    """Write `<slug>.json` and `<slug>.owned.json` into work_dir; returns (owned_path, json_path)."""
    os.makedirs(work_dir, exist_ok=True)
    json_path = os.path.join(work_dir, f'{slug}.json')
    owned_path = os.path.join(work_dir, f'{slug}.owned.json')
    scene = build_scene_json(ship_dir)
    scene['slug'] = slug
    with open(json_path, 'w', encoding='utf-8') as fh:
        json.dump(scene, fh, indent=1)
    with open(owned_path, 'w', encoding='utf-8') as fh:
        json.dump(deckplan_splice.snapshot(ship_dir, slug), fh, indent=1, allow_nan=False)
    return owned_path, json_path
