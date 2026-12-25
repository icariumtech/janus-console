"""
Door conversion engine (Phase 37 Plan 04, DOOR-01): pure text in, result out.

It pins door ids, replaces each `along` door by a fixed `position {x, y, angle}` and rewrites a
BROKEN status to DAMAGED, by editing ONLY door lines or door blocks of the deckplan text. Comments,
flow style, key order and every other line stay byte-for-byte; the YAML is parsed to plan the edits
and to verify them, and the text is never produced from a parsed document (D-14). Plan 37-05 wraps
this module in the `convert_doors` management command.

Stdlib plus PyYAML plus `core.door_geometry` and `core.door_contract` (both Django-free).

Stages (D-15): `pin` only adds ids, `convert` only replaces `along` and rewrites BROKEN, `all` does
both; `pin` then `convert` compose to exactly the text `all` produces.

Every failure is a message in `ConversionResult.errors` and leaves `text` equal to the input:
nothing partial is ever returned.
"""
import re
from collections import Counter
from dataclasses import dataclass, field

import yaml

from core.door_contract import door_label, structural_errors
from core.door_geometry import (
    ON_WALL_TOLERANCE,
    DoorGeometryError,
    distance_to_wall,
    resolve_along,
    snap_to_wall,
)

STAGES = ('pin', 'convert', 'all')

# A room id fragment allowed to reach a text patch. Anything else is refused, never escaped (T-37-07).
SAFE_ID_PART = re.compile(r'[A-Za-z0-9_]+')

# A converted position may differ from the unrounded resolved point by half a quarter cell, and the
# angle by the three decimals it is written with: the same bounds the TypeScript oracle is held to.
POSITION_TOLERANCE = 0.126
ANGLE_TOLERANCE = 0.01

_NUM = r'[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?'
_DOORS_KEY_RE = re.compile(r'^( *)doors[ \t]*:[ \t]*(?:#.*)?$')
_DASH_RE = re.compile(r'^( *)-( +)(.*)$')
_FLOW_ENTRY_RE = re.compile(r'\{.*\}[ \t]*(?:#.*)?')
_FLOW_ALONG_RE = re.compile(r'(?<![\w.\-])along[ \t]*:[ \t]*(' + _NUM + r')(?=[ \t]*[,}])')
_FLOW_OPEN_RE = re.compile(r'^( *-[ \t]+\{[ \t]*)')
_FLOW_STATUS_RE = re.compile(r'(?<![\w.\-])(status[ \t]*:[ \t]*)(["\']?)BROKEN\2(?=[ \t]*[,}])')
_FLOW_BLANK_ID_RE = re.compile(r'(?<![\w.\-])id[ \t]*:[ \t]*(?:""|\'\'|null|~)?[ \t]*(?=[,}])')
_BLOCK_ALONG_RE = re.compile(r'^(?P<lead> *(?:-[ \t]+)?)along[ \t]*:[ \t]*' + _NUM + r'(?P<tail>[ \t]*(?:#.*)?)$')
_BLOCK_STATUS_RE = re.compile(
    r'^(?P<lead> *(?:-[ \t]+)?)(?P<key>status[ \t]*:[ \t]*)(?P<q>["\']?)BROKEN(?P=q)(?P<tail>[ \t]*(?:#.*)?)$'
)
_BLOCK_BLANK_ID_RE = re.compile(r'^(?P<lead> *(?:-[ \t]+)?)id[ \t]*:[ \t]*(?:""|\'\'|null|~)?(?P<tail>[ \t]*(?:#.*)?)$')


@dataclass
class ConversionResult:
    """Outcome of :func:`convert_text`.

    ``pinned`` holds ``(deck_id, index, old_key, new_id)``; ``converted`` holds
    ``(deck_id, index, label, position, snapped)`` where ``position`` is the ``{x, y, angle}`` mapping
    re-parsed from the text as written; ``id_map`` maps each old derived key (``a__b__index``, index
    from the ORIGINAL list) to the new explicit id.
    """
    text: str
    changed: bool = False
    pinned: list = field(default_factory=list)
    converted: list = field(default_factory=list)
    status_rewrites: int = 0
    id_map: dict = field(default_factory=dict)
    errors: list = field(default_factory=list)
    warnings: list = field(default_factory=list)


class _ScanError(Exception):
    """The text layout is not one the surgical patcher can edit safely."""


@dataclass
class _Entry:
    """One door entry: lines ``[start, end)`` (end excludes trailing blank and comment lines)."""
    start: int
    end: int
    flow: bool
    key_col: int


@dataclass
class _Plan:
    deck_index: int
    deck_id: object
    index: int
    door: dict
    name: str
    new_id: object = None
    old_key: object = None
    position: object = None  # (x_text, y_text, angle_text)
    snapped: bool = False
    fix_status: bool = False


def derive_legacy_key(door, index):
    """The id the pre-phase-37 normalizer derived for a door without one: ``a__b__index``,
    ``a__exterior__index`` for a one-room door. ``index`` is the door's position in its deck list."""
    rooms = door.get('rooms') or []
    second = rooms[1] if len(rooms) > 1 else 'exterior'
    return f'{rooms[0]}__{second}__{index}'


def fmt_number(value, decimals=3):
    """Shortest decimal with at most ``decimals`` places: integers without a point, never negative zero.

    The default of 3 is for the angle only; x and y are always formatted with the decimal count
    ``snap_to_wall`` reports, because a fixed count can push a diagonal-wall door off its wall."""
    rounded = round(float(value), decimals)
    if rounded == 0:
        return '0'
    if rounded == int(rounded):
        return str(int(rounded))
    return f'{rounded:.{decimals}f}'.rstrip('0').rstrip('.')


# -----------------------------------------------------------------------------
# Small helpers
# -----------------------------------------------------------------------------

def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _valid_id(value):
    return isinstance(value, str) and value.strip() != ''


def _door_name(deck_id, index, door):
    return f'door {door_label(door, deck_id, index)} (deck {deck_id}, #{index})'


def _decks_of(data):
    decks = data.get('decks') if isinstance(data, dict) else None
    return decks if isinstance(decks, list) else []


def _rooms_by_id(deck):
    rooms = deck.get('rooms') if isinstance(deck, dict) else None
    return {room['id']: room for room in rooms or [] if isinstance(room, dict) and 'id' in room}


# -----------------------------------------------------------------------------
# Line scan: where do the door entries live in the text
# -----------------------------------------------------------------------------

def _split_lines(text):
    return re.findall(r'[^\n]*\n|[^\n]+', text)


def _body(line):
    return line.rstrip('\r\n')


def _indent(body):
    return len(body) - len(body.lstrip(' '))


def _scan_door_blocks(lines):
    """Every `doors:` key with its entries, as a list of lists of :class:`_Entry` in text order."""
    blocks = []
    i = 0
    count = len(lines)
    while i < count:
        match = _DOORS_KEY_RE.match(_body(lines[i]))
        if not match:
            i += 1
            continue
        key_indent = len(match.group(1))
        entries = []
        dash_indent = None
        current = None
        last_content = None
        j = i + 1
        while j < count:
            body = _body(lines[j])
            stripped = body.strip()
            if stripped == '' or stripped.startswith('#'):
                j += 1
                continue
            indent = _indent(body)
            dash = _DASH_RE.match(body)
            is_dash = dash is not None or stripped == '-'
            if dash_indent is None:
                if is_dash and indent in (key_indent, key_indent + 2):
                    dash_indent = indent
                else:
                    break
            if indent == dash_indent and is_dash:
                if current is not None:
                    current.end = last_content + 1
                    entries.append(current)
                if dash is None:
                    raise _ScanError(f'line {j + 1}: a door entry that starts with a bare dash is not supported')
                rest = dash.group(3)
                flow = rest.startswith('{')
                if flow and not _FLOW_ENTRY_RE.fullmatch(rest):
                    raise _ScanError(f'line {j + 1}: a flow door entry spread over several lines is not supported')
                current = _Entry(j, j + 1, flow, len(dash.group(1)) + 1 + len(dash.group(2)))
            elif indent > dash_indent:
                pass  # continuation of the current entry
            else:
                break
            last_content = j
            j += 1
        if current is not None:
            current.end = last_content + 1
            entries.append(current)
        blocks.append(entries)
        i = j
    return blocks


def _locate_entries(lines, decks):
    """Pair every scanned entry with its parsed door; refuse unless text and parse agree entry by entry."""
    blocks = [block for block in _scan_door_blocks(lines) if block]
    targets = [
        (position, deck) for position, deck in enumerate(decks)
        if isinstance(deck, dict) and isinstance(deck.get('doors'), list) and deck['doors']
    ]
    if len(blocks) != len(targets):
        raise _ScanError(
            f'found {len(blocks)} door lists in the text but {len(targets)} decks with doors in the parsed YAML'
        )
    located = {}
    for (position, deck), entries in zip(targets, blocks):
        doors = deck['doors']
        if len(entries) != len(doors):
            raise _ScanError(
                f'deck {deck.get("id")}: found {len(entries)} door entries in the text but {len(doors)} parsed doors'
            )
        for index, (entry, door) in enumerate(zip(entries, doors)):
            try:
                reparsed = yaml.safe_load(''.join(lines[entry.start:entry.end]))
            except yaml.YAMLError as exc:
                raise _ScanError(f'deck {deck.get("id")}: door #{index} does not parse on its own ({exc})')
            if reparsed != [door]:
                raise _ScanError(f'deck {deck.get("id")}: door #{index} does not match its text lines')
        located[position] = entries
    return located


# -----------------------------------------------------------------------------
# Planning: what has to change, decided from the parsed document only
# -----------------------------------------------------------------------------

def _plan_changes(decks, stage, errors):
    """The per-door :class:`_Plan` list (only doors that change) in deck order then door order."""
    do_pin = stage in ('pin', 'all')
    do_convert = stage in ('convert', 'all')

    existing = set()
    for deck in decks:
        for door in (deck.get('doors') if isinstance(deck, dict) else None) or []:
            if isinstance(door, dict) and _valid_id(door.get('id')):
                existing.add(door['id'])
    highest = {}
    for door_id in existing:
        match = re.fullmatch(r'(.+)_door_(\d+)', door_id)
        if match:
            room = match.group(1)
            highest[room] = max(highest.get(room, -1), int(match.group(2)))

    used = set(existing)
    next_number = {}
    plans = []
    for deck_index, deck in enumerate(decks):
        doors = deck.get('doors') if isinstance(deck, dict) else None
        if not isinstance(doors, list):
            continue
        deck_id = deck.get('id')
        rooms_by_id = _rooms_by_id(deck)
        for index, door in enumerate(doors):
            name = _door_name(deck_id, index, door) if isinstance(door, dict) else f'door #{index} (deck {deck_id})'
            if not isinstance(door, dict):
                errors.append(f'{name}: not a mapping')
                continue
            plan = _Plan(deck_index, deck_id, index, door, name)

            if do_pin and not _valid_id(door.get('id')):
                rooms = door.get('rooms')
                room = rooms[0] if isinstance(rooms, list) and rooms else None
                if not isinstance(room, str) or not SAFE_ID_PART.fullmatch(room):
                    errors.append(
                        f'{name}: first room {room!r} cannot form a door id (only letters, digits and underscore are allowed)'
                    )
                else:
                    number = next_number.get(room, highest.get(room, -1) + 1)
                    while f'{room}_door_{number}' in used:
                        number += 1
                    plan.new_id = f'{room}_door_{number}'
                    next_number[room] = number + 1
                    used.add(plan.new_id)
                    plan.old_key = derive_legacy_key(door, index)

            if do_convert:
                if 'along' in door and 'position' in door:
                    errors.append(f"{name}: has both 'along' and 'position'; remove one by hand")
                elif 'along' in door:
                    along = door['along']
                    label = door['id'] if _valid_id(door.get('id')) else (plan.new_id or name)
                    if not _is_number(along):
                        errors.append(f"{name}: 'along' {along!r} is not a plain number")
                    else:
                        try:
                            resolved = resolve_along(door, rooms_by_id, label)
                        except DoorGeometryError as exc:
                            errors.append(str(exc))
                        else:
                            snap = snap_to_wall(resolved.x, resolved.y, resolved.wall)
                            plan.position = (
                                fmt_number(snap.x, snap.decimals),
                                fmt_number(snap.y, snap.decimals),
                                fmt_number(resolved.angle),
                            )
                            plan.snapped = snap.snapped
                elif 'position' not in door:
                    errors.append(
                        f"{name}: has neither 'along' nor 'position' (the renderer never resolved such a door)"
                    )
                if door.get('status') == 'BROKEN':
                    plan.fix_status = True

            if plan.new_id or plan.position or plan.fix_status:
                plans.append(plan)
    return plans


# -----------------------------------------------------------------------------
# Patching
# -----------------------------------------------------------------------------

def _position_text(position):
    x, y, angle = position
    return f'position: {{x: {x}, y: {y}, angle: {angle}}}'


def _patch_flow_line(body, plan, errors):
    """The patched text of one flow entry line, or None after recording an error."""
    if plan.fix_status:
        body, count = _FLOW_STATUS_RE.subn(lambda m: f'{m.group(1)}{m.group(2)}DAMAGED{m.group(2)}', body)
        if count != 1:
            errors.append(f"{plan.name}: could not find a single 'status: BROKEN' to rewrite")
            return None
    if plan.position:
        body, count = _FLOW_ALONG_RE.subn(lambda _m: _position_text(plan.position), body)
        if count != 1:
            errors.append(f"{plan.name}: could not find a single plain 'along' number to replace")
            return None
    if plan.new_id and 'id' in plan.door:
        body, count = _FLOW_BLANK_ID_RE.subn(f'id: {plan.new_id}', body)
        if count != 1:
            errors.append(f"{plan.name}: could not replace the blank 'id' value; fix it by hand")
            return None
    elif plan.new_id:
        body, count = _FLOW_OPEN_RE.subn(lambda m: f'{m.group(1)}id: {plan.new_id}, ', body, count=1)
        if count != 1:
            errors.append(f'{plan.name}: could not place the new id in the flow entry')
            return None
    return body


def _patch_block_entry(lines, entry, plan, errors, eol):
    """Replacement lines for a block-style entry: the along line, a BROKEN status line, and the id
    (replacing a blank `id:` line, or inserted after the entry's last content line at the key indent)."""
    new_lines = []
    found = Counter()
    for line in lines[entry.start:entry.end]:
        body = _body(line)
        tail_eol = line[len(body):]
        along = _BLOCK_ALONG_RE.match(body) if plan.position else None
        status = _BLOCK_STATUS_RE.match(body) if plan.fix_status else None
        blank_id = _BLOCK_BLANK_ID_RE.match(body) if plan.new_id and 'id' in plan.door else None
        if along and len(along.group('lead')) == entry.key_col:
            found['along'] += 1
            body = along.group('lead') + _position_text(plan.position) + along.group('tail')
        elif status and len(status.group('lead')) == entry.key_col:
            found['status'] += 1
            q = status.group('q')
            body = f"{status.group('lead')}{status.group('key')}{q}DAMAGED{q}{status.group('tail')}"
        elif blank_id and len(blank_id.group('lead')) == entry.key_col:
            found['id'] += 1
            body = f"{blank_id.group('lead')}id: {plan.new_id}{blank_id.group('tail')}"
        new_lines.append(body + tail_eol)
    for what, wanted in (('along', plan.position), ('status', plan.fix_status), ('id', plan.new_id and 'id' in plan.door)):
        if wanted and found[what] != 1:
            errors.append(f"{plan.name}: could not find a single {what} line to rewrite at the entry's key indent")
            return None
    if plan.new_id and 'id' not in plan.door:
        last = new_lines[-1]
        if last.endswith('\n'):
            new_lines.append(' ' * entry.key_col + f'id: {plan.new_id}' + eol)
        else:  # last line of a file without a final newline: keep the file that way
            new_lines[-1] = last + eol
            new_lines.append(' ' * entry.key_col + f'id: {plan.new_id}')
    return new_lines


def _patch_entry(lines, entry, plan, errors, eol):
    """The replacement lines for ``lines[entry.start:entry.end]``, or None after recording an error."""
    if not entry.flow:
        return _patch_block_entry(lines, entry, plan, errors, eol)
    line = lines[entry.start]
    body = _body(line)
    patched = _patch_flow_line(body, plan, errors)
    if patched is None:
        return None
    return [patched + line[len(body):]]


# -----------------------------------------------------------------------------
# Verification
# -----------------------------------------------------------------------------

def _without_doors(root):
    if not isinstance(root, dict) or not isinstance(root.get('decks'), list):
        return root
    clone = dict(root)
    clone['decks'] = [
        {key: value for key, value in deck.items() if key != 'doors'} if isinstance(deck, dict) else deck
        for deck in root['decks']
    ]
    return clone


def _check_position(label, before_door, after_door, rooms_by_id, errors):
    """The written position of a converted door must sit on its wall, near the resolved point."""
    position = after_door.get('position')
    if not isinstance(position, dict) or set(position) != {'x', 'y', 'angle'} \
            or not all(_is_number(value) for value in position.values()):
        errors.append(f"{label}: written 'position' must be a mapping of numeric x, y and angle")
        return
    try:
        resolved = resolve_along(before_door, rooms_by_id, label)
    except DoorGeometryError as exc:
        errors.append(f'verification: {exc}')
        return
    x, y = position['x'], position['y']
    distance = distance_to_wall((x, y), resolved.wall)
    if distance > ON_WALL_TOLERANCE:
        errors.append(
            f'{label}: written position ({x}, {y}) is {distance:.6f} from its wall (limit {ON_WALL_TOLERANCE:g})'
        )
    if abs(x - resolved.x) > POSITION_TOLERANCE or abs(y - resolved.y) > POSITION_TOLERANCE:
        errors.append(f'{label}: written position ({x}, {y}) moved too far from the resolved ({resolved.x}, {resolved.y})')
    if abs(position['angle'] - resolved.angle) > ANGLE_TOLERANCE:
        errors.append(f"{label}: written angle {position['angle']} differs from the resolved {resolved.angle}")


def _compare_door(label, before_door, after_door, stage, rooms_by_id, errors):
    allow_pin = stage in ('pin', 'all')
    allow_convert = stage in ('convert', 'all')
    if not isinstance(before_door, dict) or not isinstance(after_door, dict):
        if before_door != after_door:
            errors.append(f'{label}: a door entry that is not a mapping changed')
        return
    for key in sorted(set(before_door) | set(after_door), key=str):
        in_before, in_after = key in before_door, key in after_door
        if in_before and in_after:
            old, new = before_door[key], after_door[key]
            if old == new:
                continue
            if key == 'status' and allow_convert and old == 'BROKEN' and new == 'DAMAGED':
                continue
            if key == 'id' and allow_pin and not _valid_id(old) and _valid_id(new):
                continue
            errors.append(f"{label}: key {key!r} changed")
        elif in_after:
            if key == 'id' and allow_pin and _valid_id(after_door[key]):
                continue
            if key == 'position' and allow_convert and 'along' in before_door:
                continue
            errors.append(f"{label}: key {key!r} was added")
        else:
            if key == 'along' and allow_convert and 'position' in after_door:
                continue
            errors.append(f"{label}: key {key!r} was removed")
    if allow_convert and 'along' in after_door:
        errors.append(f"{label}: still has an 'along' key after conversion")
    if 'along' in before_door and 'along' not in after_door and 'position' in after_door:
        _check_position(label, before_door, after_door, rooms_by_id, errors)


def _layout_of(text, root):
    """Everything the patcher must not touch, as comparable data: the lines outside every door entry
    (an entry collapses to one marker) and, per entry, its full-line comments in order."""
    lines = _split_lines(text)
    located = _locate_entries(lines, _decks_of(root))
    spans = sorted((entry.start, entry.end) for entries in located.values() for entry in entries)
    outside = []
    comments = []
    cursor = 0
    for start, end in spans:
        outside.extend(lines[cursor:start])
        outside.append(None)
        comments.append([line for line in lines[start:end] if line.strip().startswith('#')])
        cursor = end
    outside.extend(lines[cursor:])
    return outside, comments


def verify_conversion(before_text, after_text, stage='all'):
    """Reasons ``after_text`` is not a safe conversion of ``before_text`` for ``stage``; [] when it is.

    Every number is read back from the AFTER text, never taken from the engine's own values."""
    if stage not in STAGES:
        raise ValueError(f'stage must be one of {STAGES}, got {stage!r}')
    try:
        before = yaml.safe_load(before_text)
        after = yaml.safe_load(after_text)
    except yaml.YAMLError as exc:
        return [f'verification: the output is not valid YAML ({exc})']
    errors = []
    if _without_doors(before) != _without_doors(after):
        errors.append('verification: a part of the document outside the door lists changed')
    before_decks, after_decks = _decks_of(before), _decks_of(after)
    if len(before_decks) != len(after_decks):
        errors.append('verification: the number of decks changed')
        return errors
    added = []
    for deck_index, (before_deck, after_deck) in enumerate(zip(before_decks, after_decks)):
        if not isinstance(before_deck, dict) or not isinstance(after_deck, dict):
            continue
        deck_id = before_deck.get('id')
        before_doors, after_doors = before_deck.get('doors'), after_deck.get('doors')
        if ('doors' in before_deck) != ('doors' in after_deck):
            errors.append(f'verification: deck {deck_id}: the doors key was added or removed')
            continue
        if not isinstance(before_doors, list):
            if before_doors != after_doors:
                errors.append(f'verification: deck {deck_id}: doors changed')
            continue
        if not isinstance(after_doors, list) or len(before_doors) != len(after_doors):
            errors.append(f'verification: deck {deck_id}: a door was added or removed')
            continue
        rooms_by_id = _rooms_by_id(before_deck)
        for index, (before_door, after_door) in enumerate(zip(before_doors, after_doors)):
            label = _door_name(deck_id, index, before_door) if isinstance(before_door, dict) else f'door #{index} (deck {deck_id})'
            _compare_door(label, before_door, after_door, stage, rooms_by_id, errors)
            if isinstance(before_door, dict) and isinstance(after_door, dict) \
                    and not _valid_id(before_door.get('id')) and _valid_id(after_door.get('id')):
                added.append((label, after_door['id']))
    if added:
        counts = Counter(
            door['id'] for deck in after_decks if isinstance(deck, dict)
            for door in (deck.get('doors') if isinstance(deck.get('doors'), list) else [])
            if isinstance(door, dict) and _valid_id(door.get('id'))
        )
        for label, new_id in added:
            if counts[new_id] > 1:
                errors.append(f'{label}: new id {new_id!r} is not unique in the file')
    try:
        before_layout = _layout_of(before_text, before)
        after_layout = _layout_of(after_text, after)
    except _ScanError as exc:
        errors.append(f'verification: the door entries cannot be located ({exc})')
        return errors
    if before_layout[0] != after_layout[0]:
        errors.append('verification: a line outside the door entries changed')
    if before_layout[1] != after_layout[1]:
        errors.append('verification: a comment line inside a door entry changed')
    return errors


# -----------------------------------------------------------------------------
# Entry point
# -----------------------------------------------------------------------------

def _fail(text, result, errors):
    """Discard every partial outcome: the result carries the input text and the errors only."""
    result.text = text
    result.changed = False
    result.pinned = []
    result.converted = []
    result.status_rewrites = 0
    result.id_map = {}
    result.errors = list(errors)
    return result


def convert_text(text, stage='all'):
    """Pin ids, convert `along` doors and rewrite BROKEN in ``text``; see the module docstring."""
    if stage not in STAGES:
        raise ValueError(f'stage must be one of {STAGES}, got {stage!r}')
    result = ConversionResult(text=text)
    if re.search(r'\r(?!\n)', text):
        result.errors.append('the file uses bare carriage returns as line breaks, which the patcher does not edit')
        return result
    try:
        data = yaml.safe_load(text)
    except yaml.YAMLError as exc:
        result.errors.append(f'the file is not valid YAML: {exc}')
        return result
    decks = _decks_of(data)

    errors = []
    plans = _plan_changes(decks, stage, errors)
    if errors:
        return _fail(text, result, errors)
    if not plans:
        if stage != 'pin':
            result.errors.extend(issue.message for issue in structural_errors(decks))
        return result

    lines = _split_lines(text)
    try:
        located = _locate_entries(lines, decks)
    except _ScanError as exc:
        return _fail(text, result, [f'cannot patch this file safely: {exc}'])

    eol_match = re.search(r'\r?\n', text)
    eol = eol_match.group(0) if eol_match else '\n'
    replacements = {}
    for plan in plans:
        entry = located[plan.deck_index][plan.index]
        new_lines = _patch_entry(lines, entry, plan, errors, eol)
        if new_lines is not None:
            replacements[(plan.deck_index, plan.index)] = (entry, new_lines)
    if errors:
        return _fail(text, result, errors)

    out = []
    cursor = 0
    for key in sorted(replacements, key=lambda k: replacements[k][0].start):
        entry, new_lines = replacements[key]
        out.extend(lines[cursor:entry.start])
        out.extend(new_lines)
        cursor = entry.end
    out.extend(lines[cursor:])
    new_text = ''.join(out)

    errors = verify_conversion(text, new_text, stage)
    after_decks = _decks_of(yaml.safe_load(new_text))
    for plan in plans:
        if plan.new_id and after_decks[plan.deck_index]['doors'][plan.index].get('id') != plan.new_id:
            errors.append(f'{plan.name}: the id written to the file is not {plan.new_id!r}')
    if stage != 'pin':
        errors.extend(issue.message for issue in structural_errors(after_decks))
    if errors:
        return _fail(text, result, errors)

    for plan in plans:
        door_after = after_decks[plan.deck_index]['doors'][plan.index]
        if plan.new_id:
            result.pinned.append((plan.deck_id, plan.index, plan.old_key, plan.new_id))
            if plan.old_key in result.id_map and result.id_map[plan.old_key] != plan.new_id:
                result.warnings.append(
                    f'{plan.name}: legacy key {plan.old_key!r} is shared with another door; its state maps to the first'
                )
            else:
                result.id_map[plan.old_key] = plan.new_id
        if plan.position:
            result.converted.append(
                (plan.deck_id, plan.index, door_after['id'], dict(door_after['position']), plan.snapped)
            )
        if plan.fix_status:
            result.status_rewrites += 1
    result.text = new_text
    result.changed = new_text != text
    return result
