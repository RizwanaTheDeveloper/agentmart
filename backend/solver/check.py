"""The solver's own last look at a finished layout, before it is offered. Nothing here comes from the search model: the rectangles are measured
again in feet, every door and window is put in its place on its wall, and every hard rule of the request is looked at on every floor.
An answer with a problem is never offered. The app's own check (frontend/buyer/src/planner/solver/plan.ts) stays the last word."""
import math

EPS, SLACK = 1e-3, 0.02
DOOR, BATH_DOOR, MAIN_DOOR = 3.0, 2.5, 3.5      # openings, ft
END, BESIDE = 0.5, 0.75                         # free wall at each end of a door, and between a door and a window
WINDOW, SMALL_WINDOW = 3.0, 1.5                 # free wall a window needs
BATHS, BEDS = ('attached_bathroom', 'common_bathroom'), ('master_bedroom', 'bedroom', 'guest_bedroom')
OPEN = ('porch', 'yard', 'balcony')
BAY, GARAGE = (9.5, 15.0), (18.5, 15.0)        # one car; two side by side (width along the road, then length)
SIDES = ('N', 'S', 'W', 'E')


def shared(a, b):
    """The stretch of wall two rectangles share: (vertical, where, from, to), or None."""
    for vertical, at, meets in ((True, b['x'], abs(a['x'] + a['w'] - b['x']) < SLACK), (True, a['x'], abs(b['x'] + b['w'] - a['x']) < SLACK),
                                (False, b['y'], abs(a['y'] + a['h'] - b['y']) < SLACK), (False, a['y'], abs(b['y'] + b['h'] - a['y']) < SLACK)):
        if meets:
            p, n = ('y', 'h') if vertical else ('x', 'w')
            lo, hi = max(a[p], b[p]), min(a[p] + a[n], b[p] + b[n])
            if hi - lo > SLACK:
                return vertical, at, lo, hi
    return None


def door_place(a, b, open_air, width, outer):
    """(vertical, wall, middle) of a door between a and b, or None when the wall they share is too short for it with its clearances."""
    s = shared(a, b)
    if not s:
        return None
    # Towards the open air the walls that meet at the ends are outer walls: the door stands clear of them, half a foot further along when there is room.
    least, end = (outer, outer + END) if open_air else (END, END)
    if s[3] - s[2] < width + 2 * least - EPS:
        return None
    lo, hi = s[2] + end + width / 2, s[3] - end - width / 2
    return s[0], s[1], lo if open_air and hi >= lo else (s[2] + s[3]) / 2


def side_of(q, side):
    """(vertical, where, from, to) of one side of a rectangle."""
    if side in 'NS':
        return False, q['y'] + (q['h'] if side == 'S' else 0), q['x'], q['x'] + q['w']
    return True, q['x'] + (q['w'] if side == 'E' else 0), q['y'], q['y'] + q['h']


def free_wall(q, side, walled, doors, outer):
    """The longest stretch of a side where a window can stand: clear of the corners, of every wall that meets the side, and of every door in it."""
    vertical, at, lo, hi = side_of(q, side)
    taken = [(lo - 9, lo + outer), (hi - outer, hi + 9)]
    for o in walled:
        if o is not q:
            s = shared(q, o)
            if s and s[0] == vertical and abs(s[1] - at) < SLACK:
                taken.append((s[2] - outer, s[3] + outer))
    taken += [(c - w / 2 - BESIDE, c + w / 2 + BESIDE) for v, line, c, w in doors if v == vertical and abs(line - at) < SLACK and lo < c < hi]
    end, best = lo, 0.0
    for a, b in sorted(taken):
        best, end = max(best, a - end), max(end, b)
    return best


def wall_lost(q, side, walled, inner, outer):
    """Wall thickness on the inside of a side: a whole outer wall, half an outer wall when it is mostly open, or half an inner wall."""
    vertical, at, lo, hi = side_of(q, side)
    parts = []
    for o in walled:
        if o is not q:
            s = shared(q, o)
            if s and s[0] == vertical and abs(s[1] - at) < SLACK:
                parts.append((s[2], s[3]))
    if not parts:
        return outer
    covered, reach = 0.0, lo
    for a, b in sorted(parts):
        covered, reach = covered + max(0, b - max(a, reach)), max(reach, b)
    return outer / 2 if covered * 2 < hi - lo + 1 else inner / 2


def ninth(q, house):
    """The third across and the third down that hold most of a rectangle (zoneOfRect in walls.ts)."""
    best, most = (1, 1), -1.0
    for row in range(3):
        for col in range(3):
            x0, x1 = house['x'] + house['w'] * col / 3, house['x'] + house['w'] * (col + 1) / 3
            y0, y1 = house['y'] + house['h'] * row / 3, house['y'] + house['h'] * (row + 1) / 3
            a = max(0, min(q['x'] + q['w'], x1) - max(q['x'], x0)) * max(0, min(q['y'] + q['h'], y1) - max(q['y'], y0))
            if a > most + 1e-6:
                best, most = (col, row), a
    return best


ZONE = (('NW', 'N', 'NE'), ('W', 'C', 'E'), ('SW', 'S', 'SE'))


def common(a, b):
    return max(0, min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x'])) * max(0, min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y']))


def aligned(floors):
    """Percent of the walls of upper rooms with a wall of the floor below them, as the judge counts it; None for one floor. floors: lists of rectangles."""
    held = every = 0
    sides = lambda l: [t for q in l for t in ((False, q['y'], q['x'], q['x'] + q['w']), (False, q['y'] + q['h'], q['x'], q['x'] + q['w']), (True, q['x'], q['y'], q['y'] + q['h']), (True, q['x'] + q['w'], q['y'], q['y'] + q['h']))]
    for low, up in zip(floors, floors[1:]):
        below = sides(low)
        for v, at, lo, hi in sides(up):
            runs = [(l, h) for w, b, l, h in below if w == v and abs(b - at) < 0.51 and l < hi and h > lo]
            n = max(0, math.ceil((hi - lo - 0.25) / 0.5 - 1e-9))
            every += n
            held += sum(any(l < lo + 0.25 + 0.5 * k < h for l, h in runs) for k in range(n)) if runs else 0
    return round(100 * held / every, 1) if every else None


def problems(req, got, drop=()):
    """Every hard rule the finished layout breaks: (code, floor, room). Empty means it may be offered."""
    out, b, inner, outer = [], req['buildable'], req['walls']['inner'], req['walls']['outer']
    asked, road, house = {r['id']: r for r in req['rooms']}, req['roadSide'], got['footprint']
    levels, seen, stairs, lifts = [], set(), [], []
    for f, floor in enumerate(got['floors']):
        add = lambda code, name: out.append((code, f, name))
        boxes = [{**q, 'kind': asked[q['id']]['type'] if q['id'] in asked else 'unknown'} for q in floor['rooms']] + [{**q, 'kind': q['role']} for q in floor['extras']]
        by, walled = {q['id']: q for q in boxes}, [q for q in boxes if q['kind'] not in OPEN]
        levels.append((boxes, walled))
        # Places: inside the plot and the house, on free ground, never over each other, and no floor left over.
        for k, q in enumerate(boxes):
            if q['x'] < max(b['x'], house['x']) - SLACK or q['y'] < max(b['y'], house['y']) - SLACK or q['x'] + q['w'] > min(b['x'] + b['w'], house['x'] + house['w']) + SLACK or q['y'] + q['h'] > min(b['y'] + b['h'], house['y'] + house['h']) + SLACK:
                add('boundary', q['id'])
            if q['kind'] != 'yard' and any(common(q, z) > SLACK for z in req.get('blocked', [])):
                add('blocked', q['id'])
            if any(common(q, o) > SLACK for o in boxes[k + 1:]):
                add('overlap', q['id'])
        if abs(sum(q['w'] * q['h'] for q in boxes) - house['w'] * house['h']) > 1:
            add('dead-space', '')
        if f:
            for q in walled:
                if any(o['kind'] == 'yard' and common(q, o) > SLACK for o in levels[f - 1][0]):
                    add('overhang', q['id'])
        # Clear sizes inside the walls.
        for q in boxes:
            cut = {s: wall_lost(q, s, walled, inner, outer) for s in SIDES} if q['kind'] not in OPEN else dict.fromkeys(SIDES, 0)
            w, h = q['w'] - cut['W'] - cut['E'], q['h'] - cut['N'] - cut['S']
            need = (asked[q['id']]['minWidth'], asked[q['id']]['minArea']) if q['id'] in asked else (req['stairs']['minWidth'], req['stairs']['minArea']) if q['kind'] == 'stairs' else (req['lift']['minWidth'], req['lift']['minArea']) if q['kind'] == 'lift' else (3.28, 0) if q['kind'] == 'passage' else None
            if need and (min(w, h) < need[0] - SLACK or w * h < need[1] - 0.5):
                add('passage' if q['kind'] == 'passage' else 'size', q['id'])
            if q['kind'] == 'lift':
                lifts.append((q['x'], q['y'], q['w'], q['h']))
            if q['kind'] == 'stairs':
                stairs.append((q['x'], q['y'], q['w'], q['h']))
            if q['id'] in asked:
                if asked[q['id']]['floor'] != f or q['id'] in seen:
                    add('extra', q['id'])
                seen.add(q['id'])
        # Doors, each in a wall long enough for its width and the clearance at both ends.
        doors, into = [], {}
        for d in floor['doors']:
            to = by.get(d['to'])
            if to is None or (d['from'] is not None and d['from'] not in by):
                add('door', d['to'])
                continue
            if d['from'] is None:
                flat = road in 'NS'
                lo, hi = (to['x'], to['x'] + to['w']) if flat else (to['y'], to['y'] + to['h'])
                line = {'N': house['y'], 'S': house['y'] + house['h'], 'W': house['x'], 'E': house['x'] + house['w']}[road]
                if abs(side_of(to, road)[1] - line) > SLACK or got['entry'] is None or not lo + MAIN_DOOR / 2 + END - EPS <= got['entry'] <= hi - MAIN_DOOR / 2 - END + EPS:
                    add('main-door', to['id'])
                else:
                    doors.append((not flat, line, got['entry'], MAIN_DOOR))
                into.setdefault(None, []).append(to['id'])
                continue
            width, place = BATH_DOOR if to['kind'] in BATHS else DOOR, None
            place = door_place(by[d['from']], to, to['kind'] in OPEN, width, outer)
            if place is None:
                add('door', to['id'])
            else:
                doors.append((*place, width))
            into.setdefault(d['from'], []).append(to['id'])
        # Two openings never take the same piece of wall.
        for k, (v, at, c, w) in enumerate(doors):
            if any(v == v2 and abs(at - a2) < SLACK and abs(c - c2) < (w + w2) / 2 for v2, a2, c2, w2 in doors[k + 1:]):
                add('door-overlap', '')
        # Windows, with the doors standing where they stand.
        for q in walled:
            if q['id'] in asked and asked[q['id']]['needsOuterWall'] and max(free_wall(q, s, walled, doors, outer) for s in SIDES) < WINDOW - EPS:
                add('window', q['id'])
        # A way in to every space, never through a bedroom, a bathroom or a kitchen except to what only opens from there.
        ways = {}
        for d in floor['doors']:
            if d['from'] is not None:
                ways.setdefault(d['from'], set()).add(d['to']), ways.setdefault(d['to'], set()).add(d['from'])
        start = into.get(None, []) if f == 0 else [q['id'] for q in boxes if q['kind'] == 'stairs']
        if f == 0 and len(start) != 1:
            add('main-door', '')
        reached, queue = set(start), list(start)
        while queue:
            n = queue.pop(0)
            for to in ways.get(n, ()):
                if to not in reached and (n in start or n not in by or by[n]['kind'] not in BEDS + BATHS + ('kitchen',) or len(ways[to]) == 1):
                    reached.add(to), queue.append(to)
        for q in boxes:
            if q['kind'] not in ('porch', 'yard') and q['id'] not in reached:
                add('access', q['id'])
            if (q['kind'] == 'attached_bathroom' or asked.get(q['id'], {}).get('door') == 'bedroom') and not any(d['to'] == q['id'] and d['from'] in by and by[d['from']]['kind'] in BEDS for d in floor['doors']):
                add('bath', q['id'])
        for l in req['links']:
            if l['kind'] == 'required' and l['a'] in by and l['b'] in by:
                s = shared(by[l['a']], by[l['b']])
                if not s or s[3] - s[2] < 1:
                    add('link', l['a'])
    out += [('missing', r['floor'], r['id']) for r in req['rooms'] if r['id'] not in seen]
    if req['floors'] > 1 and (len(stairs) != req['floors'] or any(abs(p - q) > SLACK for s in stairs for p, q in zip(s, stairs[0]))):
        out.append(('stairs', 0, ''))
    if req.get('lift') and req['floors'] > 1 and (len(lifts) != req['floors'] or any(abs(p - q) > SLACK for s in lifts for p, q in zip(s, lifts[0]))):
        out.append(('lift', 0, ''))
    if req['parking']['cars'] and 'parking' not in drop:
        p = next((q for q in levels[0][0] if q['kind'] == 'porch'), None)
        if not p or abs(side_of(p, road)[1] - side_of(house, road)[1]) > SLACK or min(p['w'], p['h']) < BAY[0] - EPS or max(p['w'], p['h']) < BAY[1] - EPS or req['parking']['cars'] > 1 and ((p['w'], p['h']) if road in 'NS' else (p['h'], p['w']))[0] < GARAGE[0] - EPS:
            out.append(('parking', 0, 'porch'))
    if req['vastu'] == 'strict' and 'vastu' not in drop and req.get('rules'):
        out += [('vastu', 0, n) for n in vastu_broken(req, got, levels)]
    return out


def vastu_broken(req, got, levels):
    """The checks of the planner's Vastu review that fail (vastuOf in the judge)."""
    rules, house, out = req['rules'], got['footprint'], []
    for name, kinds in (('kitchen', ('kitchen',)), ('master_bedroom', ('master_bedroom',)), ('common_bathroom', BATHS), ('stairs', ('stairs',))):
        rule = rules.get(name)
        for boxes, _ in levels:
            for q in boxes:
                if rule and q['kind'] in kinds:
                    col, row = ninth(q, house)
                    if ZONE[row][col] not in rule['good'] + rule['acceptable']:
                        out.append(q['id'])
    p, n = ('x', 'w') if req['roadSide'] in 'NS' else ('y', 'h')
    t = (got['entry'] - house[p]) / house[n]
    if (0 if t < 1 / 3 else 1 if t < 2 / 3 else 2) in rules.get('entrance', {}).get('bad', []):
        out.append('entrance')
    mid = {'x': house['x'] + house['w'] / 3, 'y': house['y'] + house['h'] / 3, 'w': house['w'] / 3, 'h': house['h'] / 3}
    if any(sum(common(q, mid) for q in boxes if q['kind'] in BATHS + ('kitchen', 'stairs', 'lift')) > 0.25 * mid['w'] * mid['h'] + 1e-6 for boxes, _ in levels):
        out.append('centre')
    return out


def alignment(req, got):
    asked = {r['id']: r['type'] for r in req['rooms']}
    return aligned([[q for q in f['rooms'] if asked.get(q['id']) != 'balcony'] + [q for q in f['extras'] if q['role'] not in OPEN] for f in got['floors']])
