"""House layout solver (Google OR-Tools CP-SAT). Started by backend/src/lib/layout-solver.ts for the Home Planner.

Reads a SolveRequest (frontend/shared/layout-contract.ts, version 1) as JSON and answers with a SolveResult. See README.md.
    python solve.py < request.json > result.json
    python solve.py --time 20 --workers 4 --no-extras ...

Every room is a rectangle on a half-foot grid. The rectangles of a floor fill the house exactly, so nothing is left as sealed dead space.
Hard rules are constraints. Wishes (zone, size, window sides, neighbours, Vastu when "preferred") are only the objective, with the weights the
Phase 1 selection uses. A hard rule is never dropped: when the rules cannot all hold, the answer is "infeasible" with what stands in the way.
Planning aid only: this says nothing about structure or local building rules.
"""
import argparse
import json
import math
import ctypes
import os
import random
import subprocess
import threading
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check
from ortools.sat.python import cp_model

G = 2            # grid steps in a foot
START_G = 4      # the finer grid for a layout that was made elsewhere
F = 16           # clear sizes are counted in 1/16 ft, so that walls (0.75, 0.375 ft) are whole numbers
STEP = F // G    # 1/16 ft in one grid step
SIDES = 'NESW'
ZONES = {'NW': (0, 0), 'N': (1, 0), 'NE': (2, 0), 'W': (0, 1), 'C': (1, 1), 'E': (2, 1), 'SW': (0, 2), 'S': (1, 2), 'SE': (2, 2)}
WEIGHT = {'zone': 3, 'size': 1.5, 'window': 1, 'link': 1, 'vastu': 1.5}   # as ai-layout.ts
SIZE_CLOSE, CLOSE = 0.15, 0.8                      # a wished size is met when the area is this near to it (ai-layout.ts), and what that is worth besides
FEWER = 6.0                                        # what each wished size costs that the layout it began from meets and this one does not: the app offers no such layout
AGAINST = 2.5                                      # with Vastu "preferred": what it is worth that no room of a kind stands in a zone against it
PRIVATE = 0.6                                      # worth of each bedroom and bathroom door that is not in a living or dining room
PIPES = 0.7                                        # worth of each upper bathroom over a bathroom or utility room: one run of pipes, and none over a living room
DOOR, BATH_DOOR, MAIN_DOOR = 4.0, 3.5, 4.5        # wall a door needs: its width and half a foot at each end, clear of the walls that meet there
AIR_DOOR = 4.5                                     # onto a balcony, between outer walls
WINDOW_WALL = 4.5                                  # outer wall a window needs: 3 ft clear between the outer walls (layout.ts)
LINK_WALL = 1.0                                    # layout-contract.ts
BESIDE_DOOR = 4.25                                 # and with a door in the same stretch: the door, its clearances and the outer walls at the ends
MIN_ALIGN = 90                                     # percent of the upper walls that must stand on lower ones (`minAligned` in the request)
ALIGN, UNDER, SHORT = 5, 15, 3                     # worth of all walls over walls; the cost of being under the minimum at all, and of each percent under it
EXPLORE = 0.6                                      # several floors: the part of the time for whole new plans, before single parts are improved
PASSAGE_WIDTH, PASSAGE_MAX = 3.28, 6.5
MANY_ROOMS = 14                                    # asked rooms in the whole home from which nearly every search begins from a given layout
CHOOSE = 0.45                                      # the part of the time after which only the best searches go on
BAY = (9.5, 15.0, 12.5, 18.0)                      # car porch: least and most width (along the road) and length (engine.ts, layout.ts)
GARAGE = (18.5, 15.0, 22.0, 20.0)                  # the same for two cars side by side
LIFT_MAX = 9.0                                     # the largest side of a lift shaft
# Longest side to shortest that still works as the room (validate.ts); others 3 to 1.
RATIO = {'living': 2.2, 'dining': 2.2, 'kitchen': 2.4, 'master_bedroom': 1.9, 'bedroom': 1.9, 'guest_bedroom': 1.9, 'attached_bathroom': 2.2, 'common_bathroom': 2.2, 'study': 1.9, 'store': 2.0, 'utility': 2.0, 'balcony': 4.5, 'foyer': 2.0, 'stairs': 2.4}
BEDS = ('master_bedroom', 'bedroom', 'guest_bedroom')
BATHS = ('attached_bathroom', 'common_bathroom')
SERVICE, LARGEST = BATHS + ('utility', 'store', 'dress'), 2.2      # rooms that are no better for being larger: at most this many times the wished size (or 100 sq ft), or as large as they were given
TRANSIT = ('living', 'dining', 'foyer', 'stairs', 'passage')      # rooms people walk through
# Vastu zones that count as kept or acceptable, for the rooms the planner's Vastu review judges (room-rules.ts, engine.ts).
# The caller passes them in `rules`, so the numbers live in one place; these are only the names.
VASTU_ROOMS = {'kitchen': 'Kitchen', 'master_bedroom': 'Main bedroom', 'attached_bathroom': 'Bathroom', 'common_bathroom': 'Bathroom', 'stairs': 'Stairs'}


class Box:
    """One rectangle: x, y, w, h in grid steps from the house plan's north-west corner of the buildable area."""

    def __init__(self, m, name, kind, floor, W, H, optional=False, lo=(1, 1), hi=None):
        self.name, self.kind, self.floor = name, kind, floor
        hw, hh = hi or (W, H)
        self.on = m.new_bool_var(f'{name}.on') if optional else None
        self.x, self.y = m.new_int_var(0, W, f'{name}.x'), m.new_int_var(0, H, f'{name}.y')
        self.w, self.h = m.new_int_var(0 if optional else lo[0], min(W, hw), f'{name}.w'), m.new_int_var(0 if optional else lo[1], min(H, hh), f'{name}.h')
        self.x2, self.y2 = m.new_int_var(0, W, f'{name}.x2'), m.new_int_var(0, H, f'{name}.y2')
        m.add(self.x2 == self.x + self.w)
        m.add(self.y2 == self.y + self.h)
        if optional:
            m.add(self.w >= lo[0]).only_enforce_if(self.on)
            m.add(self.h >= lo[1]).only_enforce_if(self.on)
            for v in (self.w, self.h, self.x, self.y):
                m.add(v == 0).only_enforce_if(~self.on)
            self.ix = m.new_optional_interval_var(self.x, self.w, self.x2, self.on, f'{name}.ix')
            self.iy = m.new_optional_interval_var(self.y, self.h, self.y2, self.on, f'{name}.iy')
        else:
            self.ix = m.new_interval_var(self.x, self.w, self.x2, f'{name}.ix')
            self.iy = m.new_interval_var(self.y, self.h, self.y2, f'{name}.iy')
        self.area = m.new_int_var(0, W * H, f'{name}.a')
        m.add_multiplication_equality(self.area, [self.w, self.h])
        self.open = kind in ('porch', 'yard', 'balcony')   # no walls towards the outside

    def edge(self, side):
        return {'N': self.y, 'S': self.y2, 'W': self.x, 'E': self.x2}[side]


class Model:
    def __init__(self, req, drop=(), levels=None, house=None, stairs=None, fill=True, g=G, most=None, ground=None, wishes=True, below=None, above=None, pairs=None, snap=None, straight=False, loose=False):
        self.loose = loose                           # a given car space may be smaller than it has to be, and a room a little: only on the way to `line_up`, which makes them large enough
        self.snap, self.straight, self.under = snap, straight, None
        self.whole_wall = [1]                        # more than `under` can be: a broken rule always counts more
        # snap: walls only on these lines; straight: only walls over walls count, up to the minimum
        self.below, self.above, self.pairs_kept, self.over_walls = below, above, pairs, 0
        self.min_align, self.repair, self.faults = req.get('minAligned', MIN_ALIGN), bool(req.get('repair')) and wishes, []
        self.g, self.step, self.most, self.ground, self.wanted = g, F // g, most, ground, wishes
        self.req, self.drop, self.m, self.fill = req, set(drop), cp_model.CpModel(), fill
        self.given = bool(req.get('start'))
        ti = req['walls']['inner']          # how long and narrow a room was given: it may stay so. Inside its walls, one of them an outer wall, after rounding
        self.was_long = {q.get('id') or f'stairs-{f}': (max(q['w'], q['h']) - ti) / max(1, min(q['w'], q['h']) - req['walls']['outer'] - ti / 2 - 1 / g) for f, floor in enumerate(req['start']['floors']) for q in floor if q['role'] in ('room', 'stairs')} if self.given else {}
        self.rough = not wishes and g < G
        self.levels, self.fixed_house, self.fixed_stairs = list(range(req['floors'])) if levels is None else levels, house, (stairs or {}).get('stairs')
        self.fixed_lift = (stairs or {}).get('lift')
        b = req['buildable']
        self.W, self.H = math.floor(b['w'] * self.g + 1e-6), math.floor(b['h'] * self.g + 1e-6)
        self.road, self.floors = req['roadSide'], req['floors']
        self.outer, self.inner = round(req['walls']['outer'] * F), round(req['walls']['inner'] * F / 2)
        self.rooms = [r for r in req['rooms'] if r['floor'] in self.levels]
        here = {r['id'] for r in self.rooms}
        self.door_from = {r['id']: r['door'] for r in self.rooms if r.get('door')}      # 'bedroom': opens from a bedroom only; 'any': from a bedroom too
        self.pairs = [l for l in req['links'] if l['a'] in here and l['b'] in here]
        self.contacts, self.voids, self.cuts = {}, [], {}
        self.build()

    # ---- Pieces ----
    def build(self):
        m, W, H = self.m, self.W, self.H
        least = min(15 * self.g, W, H)
        self.hx, self.hy = m.new_int_var(0, W, 'hx'), m.new_int_var(0, H, 'hy')
        self.hx2, self.hy2 = m.new_int_var(0, W, 'hx2'), m.new_int_var(0, H, 'hy2')
        self.hw, self.hh = m.new_int_var(least, W, 'hw'), m.new_int_var(least, H, 'hh')
        m.add(self.hx2 == self.hx + self.hw)
        m.add(self.hy2 == self.hy + self.hh)
        # The house stands at the road edge of the buildable area, as the planner's do.
        m.add({'N': self.hy == 0, 'W': self.hx == 0, 'S': self.hy2 == H, 'E': self.hx2 == W}[self.road])
        if not self.given:      # which side the spare ground is on makes no difference
            m.add({'N': self.hx == 0, 'S': self.hx == 0, 'W': self.hy == 0, 'E': self.hy == 0}[self.road])
        if self.fixed_house:
            for v, n in zip((self.hx, self.hy, self.hw, self.hh), self.fixed_house):
                m.add(v == n)
        self.house = m.new_int_var(least * least, W * H, 'house')
        m.add_multiplication_equality(self.house, [self.hw, self.hh])
        if self.most:
            m.add(self.house <= round(self.most * self.g * self.g))
        self.boxes = [[] for _ in range(self.floors)]
        self.room, self.clear = {}, {}
        for r in self.rooms:
            lo = max(1, math.ceil((r['minWidth'] + (0 if r['type'] == 'balcony' else self.req['walls']['inner'])) * self.g - 1e-6))
            kind = r['type']
            box = Box(m, r['id'], kind, r['floor'], W, H, lo=(lo, lo))
            self.room[r['id']] = box
            self.boxes[r['floor']].append(box)
        self.lifts = []
        lift = self.req.get('lift')
        if lift and self.floors > 1:    # one shaft, in the same place on every floor
            lo, hi = math.ceil((lift['minWidth'] + self.req['walls']['inner']) * self.g - 1e-6), math.floor(LIFT_MAX * self.g)
            for f in self.levels:
                box = Box(m, f'lift-{f}', 'lift', f, W, H, lo=(lo, lo), hi=(hi, hi))
                self.lifts.append(box)
                self.boxes[f].append(box)
                first = self.fixed_lift or (self.lifts[0].x, self.lifts[0].y, self.lifts[0].w, self.lifts[0].h)
                if self.fixed_lift or len(self.lifts) > 1:
                    for v, n in zip((box.x, box.y, box.w, box.h), first):
                        m.add(v == n)
        self.stairs = []
        s = self.req.get('stairs')
        if s and self.floors > 1:
            lo = math.ceil((s['minWidth'] + self.req['walls']['inner']) * self.g - 1e-6)
            long = max([17.0] + [max(q['w'], q['h']) + 0.25 for q in self.req['start']['floors'][0] if q['role'] == 'stairs']) if self.given else 17.0      # the staircase of a given layout may stay as long as it is
            for f in self.levels:
                box = Box(m, f'stairs-{f}', 'stairs', f, W, H, lo=(lo, lo), hi=(math.floor(long * self.g), math.floor(long * self.g)))
                self.stairs.append(box)
                self.boxes[f].append(box)
                if self.fixed_stairs:
                    for v, n in zip((box.x, box.y, box.w, box.h), self.fixed_stairs):
                        m.add(v == n)
                if len(self.stairs) > 1:   # one staircase, over itself on every floor
                    m.add(box.x == self.stairs[0].x), m.add(box.y == self.stairs[0].y), m.add(box.w == self.stairs[0].w), m.add(box.h == self.stairs[0].h)
        self.porch = None
        if self.req['parking']['cars'] > 0 and 'parking' not in self.drop and 0 in self.levels:
            given = [q for q in self.req['start']['floors'][0] if q['role'] == 'porch'] if self.given else []
            size = GARAGE if self.req['parking']['cars'] > 1 else BAY
            bay = size if not given else (*size[:2], *(max(a, b) for a, b in zip(size[2:], (given[0]['w'], given[0]['h']) if self.road in 'NS' else (given[0]['h'], given[0]['w']))))
            across, along, most, longest = (math.ceil(n * self.g) for n in bay)
            flip = self.road in 'EW'
            self.bay = [(along, longest), (across, most)] if flip else [(across, most), (along, longest)]      # the sizes it may have, along x and along y
            if self.loose:
                across, along = (math.ceil(6 * self.g),) * 2
            self.porch = Box(m, 'porch', 'porch', 0, W, H, lo=(along, across) if flip else (across, along), hi=(longest, most) if flip else (most, longest))
            m.add(self.porch.edge(self.road) == {'N': self.hy, 'S': self.hy2, 'W': self.hx, 'E': self.hx2}[self.road])
            self.boxes[0].append(self.porch)
        self.passages, self.yards = [], []
        for f in self.levels:       # rooms of the caller's own layout that nobody asked for: they may stay, or go
            for k in range(self.req.get('dressing', 0)):
                box = Box(m, f'dress-{f}{k}', 'dress', f, W, H, optional=True, lo=(3 * self.g, 3 * self.g))
                self.passages.append(box)      # counts as spent floor, like a passage
                self.boxes[f].append(box)
        self.widest = max([PASSAGE_MAX] + [min(q['w'], q['h']) + 0.25 for f in self.req['start']['floors'] for q in f if q['role'] == 'passage']) if self.given else PASSAGE_MAX      # a hall of the given layout may stay as wide as it is
        width = math.ceil((PASSAGE_WIDTH + self.req['walls']['inner']) * self.g - 1e-6)
        for f in self.levels:
            rooms = len(self.boxes[f])
            for k in range(max(1 if rooms < 6 else 2, self.req.get('halls', 0))):
                p = Box(m, f'passage-{f}{k}', 'passage', f, W, H, optional=True, lo=(width, width))
                m.add_min_equality(self.short(p), [p.w, p.h])
                m.add(self.short(p) <= math.ceil(self.widest * self.g))
                self.passages.append(p)
                self.boxes[f].append(p)
            for k in range(max(1, self.req.get('yards', 0))):      # open ground beside the rooms, or open terraces above
                y = Box(m, f'yard-{f}' + 'b' * k, 'yard', f, W, H, optional=True, lo=(3 * self.g, 3 * self.g))
                self.yards.append(y)
                m.add_bool_or([~y.on] + [self.on_edge(y, side) for side in SIDES])      # outside, never a hole in the middle of the house
                self.boxes[f].append(y)
        for a, b2 in zip(self.passages, self.passages[1:]):   # two passages of a floor: the second only after the first
            if a.floor == b2.floor and a.kind == b2.kind and not self.given:
                m.add_implication(b2.on, a.on)
        for f in self.levels[1:]:      # no room of an upper floor hangs over open ground or over the terrace of the floor below
            for yard in (y for y in self.yards if y.floor == f - 1):
                for q in self.boxes[f]:
                    if q.kind != 'yard':
                        m.add_no_overlap_2d([yard.ix, q.ix], [yard.iy, q.iy])
        if self.ground and 0 not in self.levels:
            for f in self.levels:
                solid = [q for q in self.boxes[f] if q.kind != 'yard']
                for x, y, w, h in self.ground:
                    m.add_no_overlap_2d([q.ix for q in solid] + [m.new_fixed_size_interval_var(x, w, 'gyx')], [q.iy for q in solid] + [m.new_fixed_size_interval_var(y, h, 'gyy')])
        if self.snap:               # an upper floor on the wall lines of the floor below: few places to try, and walls over walls by themselves
            lines = {axis: {t[0] for t in self.snap[axis]} for axis in 'xy'}
            if self.fixed_house and any(b.kind == 'balcony' for f in self.levels for b in self.boxes[f]):      # the room behind a balcony stands back from the front, where no wall is below
                hx, hy, hw, hh = self.fixed_house
                for deep in {math.ceil(r['minWidth'] * self.g) for r in self.rooms if r['type'] == 'balcony'} | {math.ceil(4.5 * self.g)}:
                    lines['x'] |= {hx + deep, hx + hw - deep}
                    lines['y'] |= {hy + deep, hy + hh - deep}
            across, down = (cp_model.Domain.from_values(sorted(lines[axis])) for axis in 'xy')
            for b in (b for f in self.levels for b in self.boxes[f] if not b.open and b.on is None):
                for v, lines in ((b.x, across), (b.x2, across), (b.y, down), (b.y2, down)):
                    m.add_linear_expression_in_domain(v, lines)
        self.pack()
        self.sizes()
        self.windows()
        self.access()
        self.wishes()

    def short(self, box):
        if not hasattr(box, '_short'):
            box._short = self.m.new_int_var(0, max(self.W, self.H), f'{box.name}.short')
        return box._short

    def on_edge(self, box, side):
        """True when this side of the box lies on the edge of the house."""
        key = ('edge', box.name, side)
        if key not in self.contacts:
            v = self.m.new_bool_var(f'{box.name}.edge{side}')
            e, line = box.edge(side), {'N': self.hy, 'S': self.hy2, 'W': self.hx, 'E': self.hx2}[side]
            self.m.add(e == line).only_enforce_if(v)
            (self.m.add(e >= line + 1) if side in 'NW' else self.m.add(e <= line - 1)).only_enforce_if(~v) if box.on is None else None
            if box.on is not None:
                self.m.add_implication(v, box.on)
            self.contacts[key] = v
        return self.contacts[key]

    def touch(self, a, b, need):
        """True only when a and b share at least `need` feet of wall."""
        if a.name > b.name:
            a, b = b, a
        key = (a.name, b.name, need)
        if key not in self.contacts:
            m, n, ways = self.m, math.ceil(need * self.g - 1e-6), []
            for name, e1, e2, lo1, hi1, lo2, hi2 in (('E', a.x2, b.x, a.y, a.y2, b.y, b.y2), ('W', b.x2, a.x, a.y, a.y2, b.y, b.y2), ('S', a.y2, b.y, a.x, a.x2, b.x, b.x2), ('N', b.y2, a.y, a.x, a.x2, b.x, b.x2)):
                v = m.new_bool_var(f'{a.name}|{b.name}{name}{need}')
                m.add(e1 == e2).only_enforce_if(v)
                m.add(hi1 >= lo2 + n).only_enforce_if(v)
                m.add(hi2 >= lo1 + n).only_enforce_if(v)
                m.add(hi1 >= lo1 + n).only_enforce_if(v)         # a strip shorter than that cannot share it, wherever it lies
                m.add(hi2 >= lo2 + n).only_enforce_if(v)
                ways.append(v)
            t = m.new_bool_var(f'{a.name}|{b.name}{need}')
            m.add_exactly_one(ways + [~t])
            for box in (a, b):
                if box.on is not None:
                    m.add_implication(t, box.on)
            self.contacts[key] = t
        return self.contacts[key]

    # ---- Hard rules ----
    def pack(self):
        m = self.m
        for boxes in (self.boxes[f] for f in self.levels):
            m.add_no_overlap_2d([b.ix for b in boxes], [b.iy for b in boxes])
            m.add(sum(b.area for b in boxes) + (0 if self.fill else self.void(boxes)) == self.house)   # they fill the house: no sealed gaps
            for side in SIDES:      # the rooms along each side of the house add up to that side
                along = []
                for b in boxes:
                    part, edge = m.new_int_var(0, max(self.W, self.H), f'{b.name}.len{side}'), self.on_edge(b, side)
                    m.add(part == (b.w if side in 'NS' else b.h)).only_enforce_if(edge)
                    m.add(part == 0).only_enforce_if(~edge)
                    along.append(part)
                m.add(sum(along) == (self.hw if side in 'NS' else self.hh))
            for b in boxes:
                on = [] if b.on is None else [b.on]
                m.add(b.x >= self.hx).only_enforce_if(on), m.add(b.y >= self.hy).only_enforce_if(on)
                m.add(b.x2 <= self.hx2).only_enforce_if(on), m.add(b.y2 <= self.hy2).only_enforce_if(on)
            # Seen from the side, no line across the house can hold more than its width.
            m.add_cumulative([b.ix for b in boxes], [b.h for b in boxes], self.hh)
            m.add_cumulative([b.iy for b in boxes], [b.w for b in boxes], self.hw)
        for i, block in enumerate(self.req.get('blocked', [])):
            b = self.req['buildable']
            x, y = math.floor((block['x'] - b['x']) * self.g), math.floor((block['y'] - b['y']) * self.g)
            x2, y2 = math.ceil((block['x'] + block['w'] - b['x']) * self.g), math.ceil((block['y'] + block['h'] - b['y']) * self.g)
            for f in self.levels:
                solid = [q for q in self.boxes[f] if q.kind != 'yard']
                fx, fy = m.new_fixed_size_interval_var(x, x2 - x, f'block{i}x'), m.new_fixed_size_interval_var(y, y2 - y, f'block{i}y')
                m.add_no_overlap_2d([q.ix for q in solid] + [fx], [q.iy for q in solid] + [fy])

    def void(self, boxes):
        v = self.m.new_int_var(0, self.W * self.H, f'void{len(self.voids)}')
        self.voids.append(v)
        return v

    def cut(self, box, side):
        """The wall lost on a side, 1/16 ft: a whole outer wall on the edge of the house or against an open space, half an inner wall otherwise."""
        if (box.name, side) in self.cuts:
            return self.cuts[box.name, side]
        m = self.m
        v, p = m.new_bool_var(f'{box.name}.out{side}'), 0 if self.rough else m.new_bool_var(f'{box.name}.half{side}')
        m.add_implication(self.on_edge(box, side), v)
        why = [self.on_edge(box, side)]              # and only there: a wall is never taken to be thicker than it is, which would make a room look as small as it wishes to be
        back, beside = {'N': 'S', 'S': 'N', 'E': 'W', 'W': 'E'}[side], []
        for o in self.boxes[box.floor]:
            if o is box or not o.open:
                continue
            apart, by = [m.new_bool_var(f'{box.name}.{side}.{o.name}{k}') for k in range(4)], m.new_bool_var(f'{box.name}.{side}.{o.name}')
            e, q = box.edge(side), o.edge(back)
            m.add(q <= e - 1).only_enforce_if(apart[0]), m.add(q >= e + 1).only_enforce_if(apart[1])
            lo, hi, lo2, hi2 = (box.x, box.x2, o.x, o.x2) if side in 'NS' else (box.y, box.y2, o.y, o.y2)
            m.add(hi2 <= lo).only_enforce_if(apart[2]), m.add(lo2 >= hi).only_enforce_if(apart[3])
            m.add_bool_or(apart + [by] + ([] if o.on is None else [~o.on]))
            m.add(e == q).only_enforce_if(by), m.add(hi2 >= lo + 1).only_enforce_if(by), m.add(lo2 <= hi - 1).only_enforce_if(by)
            if o.on is not None:
                m.add_implication(by, o.on)
            why.append(by)
            if self.rough:            # the first coarse search: always the whole outer wall, which is stricter and quicker
                m.add_bool_or([~by, v])
                continue
            # Half only when this one open space leaves a stretch of the side to a room.
            before, after = m.new_bool_var(f'{box.name}.{side}.{o.name}.a'), m.new_bool_var(f'{box.name}.{side}.{o.name}.b')
            m.add(lo2 >= lo + 1).only_enforce_if(before), m.add(hi2 <= hi - 1).only_enforce_if(after)
            m.add_bool_or([~by, v, p]), m.add_bool_or([~by, v, before, after])
            beside.append(by)
        if len(beside) > 1:
            m.add(sum(beside) <= 1 + len(beside) * v)
        m.add_bool_or([~v, *why])
        if not self.rough:
            m.add_bool_or([~p, *why[1:]]), m.add_bool_or([~p, ~v])
        self.cuts[box.name, side] = self.inner + (self.outer - self.inner) * v + (self.outer // 2 - self.inner) * p
        return self.cuts[box.name, side]

    def sizes(self):
        m = self.m
        spec, most = {r['id']: (r['minWidth'], r['minArea']) for r in self.req['rooms']}, largest(self.req)
        for s in self.lifts:
            spec[s.name] = (self.req['lift']['minWidth'], self.req['lift']['minArea'])
        for s in self.stairs:           # on every floor: a terrace beside the stairs upstairs makes that wall thicker
            spec[s.name] = (self.req['stairs']['minWidth'], self.req['stairs']['minArea'])
        for f, boxes in enumerate(self.boxes):
            for b in boxes:
                if b.kind in ('porch', 'yard'):
                    continue
                if b.kind == 'dress':
                    m.add(b.area <= math.floor(most[f'dress-{f}'] * self.g * self.g))
                    continue
                if b.kind == 'passage':
                    for size, one, two in ((b.w, 'W', 'E'), (b.h, 'N', 'S')):
                        m.add(self.step * size - self.cut(b, one) - self.cut(b, two) >= math.ceil(PASSAGE_WIDTH * F)).only_enforce_if(b.on)
                    continue
                width, area = (n * (0.92 if self.loose else 1) for n in spec[b.name])
                cw = m.new_int_var(0, self.W * self.step, f'{b.name}.cw')
                ch = m.new_int_var(0, self.H * self.step, f'{b.name}.ch')
                if b.kind == 'balcony':
                    m.add(cw == self.step * b.w), m.add(ch == self.step * b.h)
                else:
                    m.add(cw == self.step * b.w - self.cut(b, 'W') - self.cut(b, 'E')), m.add(ch == self.step * b.h - self.cut(b, 'N') - self.cut(b, 'S'))
                m.add(cw >= math.ceil(width * F)), m.add(ch >= math.ceil(width * F))
                ca = m.new_int_var(math.ceil(area * F * F), self.W * self.step * self.H * self.step, f'{b.name}.ca')
                m.add_multiplication_equality(ca, [cw, ch])
                if b.name in most:
                    m.add(ca <= math.floor(most[b.name] * F * F))
                ratio = math.ceil(max(RATIO.get(b.kind, 3), self.was_long.get(b.name, 0)) * 10)
                m.add(10 * cw <= ratio * ch), m.add(10 * ch <= ratio * cw)
                self.clear[b.name] = (cw, ch, ca)

    def windows(self):
        m = self.m
        self.window, self.onto, n = {}, {}, math.ceil(WINDOW_WALL * self.g)
        for r in self.rooms:
            box = self.room[r['id']]
            if box.open:
                continue
            for side in SIDES:
                v = m.new_bool_var(f'{box.name}.win{side}')
                m.add_implication(v, self.on_edge(box, side))
                m.add((box.w if side in 'NS' else box.h) >= n).only_enforce_if(v)
                self.window[box.name, side] = v
            if r['needsOuterWall'] and 'windows' not in self.drop:
                # Or it looks onto an open porch, terrace, balcony or yard.
                ways = [self.window[box.name, s] for s in SIDES]
                for o in self.boxes[r['floor']]:
                    if o.open:
                        v = self.onto[box.name, o.name] = m.new_bool_var(f'{box.name}.onto.{o.name}')
                        m.add_implication(v, self.touch(box, o, WINDOW_WALL))
                        ways.append(v)
                self.must(ways, f'{box.name}.window')

    def entry_kind(self):
        ground = {r['type'] for r in self.req['rooms'] if r['floor'] == 0}
        return 'foyer' if 'foyer' in ground else 'living' if 'living' in ground else None

    def access(self):
        """Every space has a door from a space nearer the entrance (the stairs, above), through spaces people may walk through."""
        m = self.m
        self.doors = {}
        for f, boxes in ((f, self.boxes[f]) for f in self.levels):
            spaces = [b for b in boxes if b.kind not in ('porch', 'yard')]
            through = [b for b in spaces if b.kind in TRANSIT]
            depth = {b.name: m.new_int_var(0, len(through), f'{b.name}.depth') for b in through}
            if f == 0:
                kind = self.entry_kind()
                roots = [b for b in through if b.kind == kind] if kind else [b for b in through if b.kind == 'passage']
                root = [m.new_bool_var(f'{b.name}.root') for b in roots]
                m.add_exactly_one(root)
                need = math.ceil(MAIN_DOOR * self.g)
                for b, v in zip(roots, root):
                    m.add_implication(v, self.on_edge(b, self.road))
                    m.add((b.w if self.road in 'NS' else b.h) >= need).only_enforce_if(v)
                    m.add(depth[b.name] == 0).only_enforce_if(v)
                    self.main_door(b, v)
                is_root = {b.name: v for b, v in zip(roots, root)}
            else:
                is_root = {f'stairs-{f}': True}
                m.add(depth[f'stairs-{f}'] == 0)
            self.root = getattr(self, 'root', {}) | is_root
            for b in spaces:
                if is_root.get(b.name) is True:
                    continue
                ways, wall = [], BATH_DOOR if b.kind in BATHS else AIR_DOOR if b.open else DOOR
                # An attached bathroom opens from a bedroom; a utility room may open from the kitchen, a balcony from any room but a bathroom.
                extra = {'attached_bathroom': BEDS, 'utility': ('kitchen',), 'store': ('kitchen',), 'balcony': BEDS + ('study',), 'dress': BEDS}.get(b.kind, ())
                own = self.door_from.get(b.name)
                if own:
                    extra = BEDS if own == 'bedroom' else tuple(extra) + BEDS
                froms = [p for p in spaces if p is not b and (p.kind in extra if b.kind in ('attached_bathroom', 'dress') or own == 'bedroom' else p.kind in TRANSIT + tuple(extra))]
                for p in froms:
                    v = m.new_bool_var(f'{p.name}>{b.name}')
                    m.add_implication(v, self.touch(p, b, wall))
                    if b.name in depth and p.name in depth:
                        m.add(depth[b.name] >= depth[p.name] + 1).only_enforce_if(v)
                    self.doors[p.name, b.name] = v
                    ways.append(v)
                known = is_root.get(b.name)
                m.add_exactly_one(ways + ([] if known is None else [known]) + ([] if b.on is None else [~b.on]))
            # A bedroom keeps at most one bathroom of its own.
            for bed in (b for b in spaces if b.kind in BEDS):
                own = [v for (p, c), v in self.doors.items() if p == bed.name and c in self.room and self.room[c].kind == 'attached_bathroom']
                if len(own) > 1:
                    m.add_at_most_one(own)
        for (room, o), v in self.onto.items():      # a door to the balcony and a window beside it need more wall
            if (room, o) in self.doors:
                m.add_bool_or([~v, ~self.doors[room, o], self.touch(self.room[room], self.room[o], WINDOW_WALL + BESIDE_DOOR)])
        for l in self.pairs:
            if l['kind'] == 'required':
                m.add(self.touch(self.room[l['a']], self.room[l['b']], LINK_WALL) == 1)

    def main_door(self, b, v):
        """Where the main door stands in the road wall of the entry room b, clear of its corners and of a window beside it."""
        m, lo, hi = self.m, *((b.x, b.x2) if self.road in 'NS' else (b.y, b.y2))
        if not hasattr(self, 'door'):
            self.door = m.new_int_var(0, max(self.W, self.H) * 4 // self.g, 'door')      # in quarter feet
        k = 4 // self.g
        m.add(self.door >= k * lo + 9).only_enforce_if(v)
        m.add(self.door <= k * hi - 9).only_enforce_if(v)
        if (b.name, self.road) in self.window:
            beside, room = m.new_bool_var(f'{b.name}.beside'), 27
            m.add(self.door >= k * lo + room).only_enforce_if([v, self.window[b.name, self.road], beside])
            m.add(self.door <= k * hi - room).only_enforce_if([v, self.window[b.name, self.road], ~beside])

    def on_wall(self, name, met, lo, hi, lo2, hi2):
        """The length two pieces of wall have in common while `met` holds (they are on one line), else 0."""
        part = self.m.new_int_var(0, max(self.W, self.H), name)
        for a, b in ((lo, hi), (lo2, hi2), (lo, hi2), (lo2, hi)):
            if isinstance(a, int) and isinstance(b, int):
                self.m.add(part <= max(0, b - a))
            else:
                self.m.add(part <= b - a).only_enforce_if(met)
        self.m.add(part == 0).only_enforce_if(~met)
        return part

    def align(self):
        m, S, parts, whole = self.m, 1000, [], []
        solid = {f: [b for b in self.boxes[f] if not b.open] for f in self.levels}
        sides = lambda b: (('x', b.x, b.y, b.y2), ('x', b.x2, b.y, b.y2), ('y', b.y, b.x, b.x2), ('y', b.y2, b.x, b.x2))
        if self.below:                          # this floor's walls on the fixed walls of the floor below
            for b in solid[self.levels[0]]:
                for k, (axis, at, lo, hi) in enumerate(sides(b)):
                    whole.append(hi - lo)
                    ways = []
                    for n, (line, l, h) in enumerate(self.below[axis]):
                        v = m.new_bool_var(f'{b.name}.over{k}.{n}')
                        m.add(at == line).only_enforce_if(v)
                        parts.append(self.on_wall(f'{b.name}.over{k}.{n}l', v, lo, hi, l, h))
                        ways.append(v)
                    if len(ways) > 1:
                        m.add_at_most_one(ways)
        if self.above:                          # the fixed walls of the floor above on this floor's walls: each inner one is a side of two rooms
            for axis in 'xy':
                for n, (line, l, h) in enumerate(self.above[axis]):
                    whole.append(2 * (h - l))
                    for b in solid[self.levels[0]]:
                        _, at, lo, hi = sides(b)[0 if axis == 'x' else 2]
                        v = m.new_bool_var(f'{b.name}.under{axis}{n}')
                        m.add(at == line).only_enforce_if(v)
                        parts.append(2 * self.on_wall(f'{b.name}.under{axis}{n}l', v, lo, hi, l, h))
                    edge = m.new_bool_var(f'edge.under{axis}{n}')            # the far side of the house
                    at, lo, hi = (self.hx2, self.hy, self.hy2) if axis == 'x' else (self.hy2, self.hx, self.hx2)
                    m.add(at == line).only_enforce_if(edge)
                    parts.append(2 * self.on_wall(f'edge.under{axis}{n}l', edge, lo, hi, l, h))
        if self.pairs_kept:                     # both floors may move: the walls that meet now
            by_name = {b.name: b for f in self.levels for b in self.boxes[f]}
            for f in self.levels[1:]:
                whole += [n for b in solid[f] for n in (2 * b.w, 2 * b.h)]
            met = {}
            for n, (one, k, two, l) in enumerate(self.pairs_kept):
                (_, at, lo, hi), (_, at2, lo2, hi2) = sides(by_name[one])[k], sides(by_name[two])[l]
                key = (one, k, two, l)
                met[key] = m.new_bool_var(f'kept{n}')
                m.add(at == at2).only_enforce_if(met[key])
                parts.append(self.on_wall(f'kept{n}l', met[key], lo, hi, lo2, hi2))
        now = max(1, self.walls_now())
        under, any_under = m.new_int_var(0, 100 * now * 4, 'under'), m.new_bool_var('under.any')
        m.add(under >= self.min_align * sum(whole) - 100 * sum(parts))
        m.add(under == 0).only_enforce_if(~any_under)
        self.under, self.whole_wall = under, [8 * now]
        self.over_walls = round(ALIGN * S / now) * sum(parts) - math.ceil(SHORT * S / now) * under - UNDER * S * any_under

    def walls_now(self):
        """About how much wall there is, in grid steps, to turn lengths into percent."""
        return sum(2 * (h - l) for walls in (self.below, self.above) if walls for axis in 'xy' for _, l, h in walls[axis]) or 24 * self.g * sum(len(self.boxes[f]) for f in self.levels[1:])

    def must(self, ways, name):
        """One of these has to hold (a window, a strict Vastu rule). While a plan that breaks such a rule is being put right, what is still broken
        is counted instead (`faults`), and nothing else matters. Such a plan is never offered: see `put_right` and `tell`."""
        if self.repair:
            bad = self.m.new_bool_var(f'{name}.broken')
            self.m.add_bool_or([*ways, bad])
            self.faults.append(bad)
        else:
            self.m.add_bool_or(ways)

    # ---- Wishes ----
    def thirds(self, box):
        """The third of the house, west to east and north to south, that holds most of the box, as the planner's zoneOfRect finds it."""
        if hasattr(box, '_thirds'):
            return box._thirds
        m, out = self.m, []
        for side, lo, hi, start, size in (('W', box.x, box.x2, self.hx, self.hw), ('N', box.y, box.y2, self.hy, self.hh)):
            c, t = 3 * (lo + hi - 2 * start), [m.new_bool_var(f'{box.name}.third{side}{k}') for k in range(3)]
            m.add_exactly_one(t)
            corner = self.on_edge(box, side)        # from this edge past the middle third, the first third holds as much as the middle one
            m.add(c <= 2 * size).only_enforce_if([t[0], ~corner])
            m.add(c >= 2 * size + 1).only_enforce_if(t[1]), m.add(c <= 4 * size).only_enforce_if(t[1]), m.add_implication(t[1], ~corner)
            m.add(c >= 4 * size + 1).only_enforce_if(t[2])
            out.append(t)
        box._thirds = out
        return out

    def in_zone(self, box, zones):
        key = (box.name, 'zones', tuple(sorted(zones)))
        if key not in self.contacts:
            m, (tx, ty), each = self.m, self.thirds(box), []
            for z in zones:
                v, (cx, cy) = m.new_bool_var(f'{box.name}@{z}'), ZONES[z]
                m.add_implication(v, tx[cx]), m.add_implication(v, ty[cy])
                m.add_bool_or([v, ~tx[cx], ~ty[cy]])
                each.append(v)
            t = m.new_bool_var(f'{box.name}@{"/".join(zones)}')
            m.add_exactly_one(each + [~t])
            self.contacts[key] = t
        return self.contacts[key]

    def wishes(self):
        m, S, gain, close = self.m, 1000, [], []
        near = lambda z: [q for q in ZONES if max(abs(ZONES[q][0] - ZONES[z][0]), abs(ZONES[q][1] - ZONES[z][1])) == 1]
        def zone(box, z):
            gain.append(WEIGHT['zone'] * S * self.in_zone(box, [z]))
            gain.append(round(WEIGHT['zone'] * 0.4 * S) * self.in_zone(box, near(z)))
        for r in self.rooms:
            box = self.room[r['id']]
            for z in (r.get('zones') or [])[:1]:
                zone(box, z)
            if r.get('target'):
                want = round(r['target']['width'] * r['target']['length'] * F * F / 64)      # quarter square feet
                got = m.new_int_var(0, self.W * self.H * self.step * self.step // 64 + 1, f'{box.name}.q')
                m.add_division_equality(got, self.clear[box.name][2], 64)
                off = m.new_int_var(0, want, f'{box.name}.off')     # beyond twice the size it costs no more
                cap = m.new_bool_var(f'{box.name}.huge')
                m.add(off >= want - got)
                m.add(off >= got - want).only_enforce_if(~cap)
                m.add(off == want).only_enforce_if(cap)
                gain.append(-math.ceil(WEIGHT['size'] * S / want) * off)
                near_size = m.new_bool_var(f'{box.name}.close')
                m.add(off <= math.floor(SIZE_CLOSE * want)).only_enforce_if(near_size)
                gain.append(round(CLOSE * S) * near_size)
                close.append(near_size)
            sides = r.get('windowSides') or []
            for s in sides:
                gain.append(round(WEIGHT['window'] * S / len(sides)) * self.window[box.name, s]) if (box.name, s) in self.window else None
        if close and self.req.get('sizesMet') and len(self.levels) == self.req['floors']:
            fewer = m.new_int_var(0, len(close), 'sizes.fewer')
            m.add(fewer >= self.req['sizesMet'] - sum(close))
            gain.append(-round(FEWER * S) * fewer)
        for s in self.stairs[:1]:
            zone(s, self.req['stairs']['zones'][0])
        for l in self.pairs:
            if l['kind'] == 'preferred':
                gain.append(WEIGHT['link'] * S * self.touch(self.room[l['a']], self.room[l['b']], LINK_WALL))
        kind = {b.name: b.kind for f in self.levels for b in self.boxes[f]}
        gain += [-round(PRIVATE * S) * v for (a, b), v in self.doors.items() if kind[a] in ('living', 'dining') and kind[b] in BEDS + BATHS]
        for f in self.levels[1:]:       # pipes run straight down
            wet = [q for q in self.boxes[f - 1] if q.kind in BATHS + ('utility',)] if f - 1 in self.levels else []
            for b in (q for q in self.boxes[f] if q.kind in BATHS and wet):
                ways = []
                for q in wet:
                    v, n = m.new_bool_var(f'{b.name}^{q.name}'), math.ceil(2.5 * self.g)
                    for one, two in ((b.x2, q.x), (q.x2, b.x), (b.y2, q.y), (q.y2, b.y)):
                        m.add(one >= two + n).only_enforce_if(v)
                    ways.append(v)
                over = m.new_bool_var(f'{b.name}.pipes')
                m.add_bool_or([*ways, ~over])
                gain.append(round(PIPES * S) * over)
        # Vastu: each check of the planner's review, kept (good zones) or acceptable. "strict" makes "not against" a hard rule.
        rules = self.req.get('rules', {})
        if self.req['vastu'] != 'off':
            groups = {}
            for box in list(self.room.values()) + self.stairs[:1]:
                if box.kind in VASTU_ROOMS and box.kind in rules:
                    groups.setdefault('bath' if box.kind in BATHS else box.kind, []).append(box)
            for name, boxes in groups.items():
                rule = rules[boxes[0].kind]
                good = m.new_bool_var(f'vastu.{name}')
                for b in boxes:
                    m.add_implication(good, self.in_zone(b, rule['good']))
                    if self.req['vastu'] == 'strict' and 'vastu' not in self.drop:
                        self.must([self.in_zone(b, rule['good'] + rule['acceptable'])], f'{b.name}.vastu')
                gain.append(round(WEIGHT['vastu'] * S) * good)
                if self.req['vastu'] != 'strict':
                    fair = m.new_bool_var(f'vastu.{name}.fair')
                    for b in boxes:
                        m.add_implication(fair, self.in_zone(b, rule['good'] + rule['acceptable']))
                    gain.append(round(AGAINST * S) * fair)
            strict = self.req['vastu'] == 'strict' and 'vastu' not in self.drop
            if 0 in self.levels and 'entrance' in rules:       # the third of the road wall the main door stands in
                start, size = (self.hx, self.hw) if self.road in 'NS' else (self.hy, self.hh)
                third = [m.new_bool_var(f'door.third{k}') for k in range(3)]
                m.add_exactly_one(third)
                k = 4 // self.g
                at, size = 3 * (self.door - k * start), k * size
                m.add(at <= size - 1).only_enforce_if(third[0])
                m.add(at >= size + 1).only_enforce_if(third[1]), m.add(at <= 2 * size - 1).only_enforce_if(third[1])
                m.add(at >= 2 * size + 1).only_enforce_if(third[2])
                gain += [round(WEIGHT['vastu'] * S) * third[k] for k in rules['entrance']['good']]
                gain += [-round(AGAINST * S) * third[k] for k in rules['entrance']['bad']]
                if strict:
                    for k in rules['entrance']['bad']:
                        self.must([~third[k]], f'entrance{k}')
            free = m.new_bool_var('centre.free')              # the middle ninth without kitchen, bathroom or stairs
            for f in self.levels:
                over = []
                for b in self.boxes[f]:
                    if b.kind in BATHS + ('kitchen', 'stairs', 'lift'):
                        apart = [m.new_bool_var(f'{b.name}.off{k}') for k in range(4)]
                        m.add(3 * b.x2 <= 3 * self.hx + self.hw).only_enforce_if(apart[0]), m.add(3 * b.x >= 3 * self.hx + 2 * self.hw).only_enforce_if(apart[1])
                        m.add(3 * b.y2 <= 3 * self.hy + self.hh).only_enforce_if(apart[2]), m.add(3 * b.y >= 3 * self.hy + 2 * self.hh).only_enforce_if(apart[3])
                        m.add_bool_or(apart + [~free])
                        if strict or self.fixed_house:         # no more than a quarter of it (engine.ts)
                            clear, sx, sy = m.new_bool_var(f'{b.name}.clear'), m.new_int_var(0, self.W, f'{b.name}.inx'), m.new_int_var(0, self.H, f'{b.name}.iny')
                            m.add_bool_or(apart + [~clear])
                            for part, a, a2, start, size in ((sx, b.x, b.x2, self.hx, self.hw), (sy, b.y, b.y2, self.hy, self.hh)):
                                # At least the overlap: the smallest of the four spans it can be.
                                spans = [a2 - a, a2 - start, start + size - a]
                                pick = [m.new_bool_var(f'{part.name}.{k}') for k in range(4)]
                                m.add_exactly_one(pick)
                                m.add(part >= spans[0]).only_enforce_if(pick[0])
                                m.add(3 * part >= 3 * a2 - 3 * start - size).only_enforce_if(pick[1])
                                m.add(3 * part >= 3 * start + 2 * size - 3 * a).only_enforce_if(pick[2])
                                m.add(3 * part >= size).only_enforce_if(pick[3])
                            both = m.new_int_var(0, self.W * self.H, f'{b.name}.in')
                            m.add_multiplication_equality(both, [sx, sy])
                            part = m.new_int_var(0, self.W * self.H, f'{b.name}.over')
                            m.add(part == 0).only_enforce_if(clear), m.add(part >= both).only_enforce_if(~clear)
                            over.append(part)
                if over:
                    ok = m.new_bool_var(f'centre{f}.ok')
                    m.add(36 * sum(over) <= self.house).only_enforce_if(ok)
                    if strict:
                        self.must([ok], f'centre{f}')
                    else:
                        gain.append(round(AGAINST * S / len(self.levels)) * ok)
            gain.append(round(WEIGHT['vastu'] * S) * free)
        # Upper walls over lower walls, by length. One floor at a time: against the walls of the floors next to it. All floors together: the walls that meet now.
        if self.req['floors'] > 1 and (self.below or self.above or self.pairs_kept):
            self.align()
        gain.append(self.over_walls)
        # A little for a compact plan: passages and open yards are not free. Too small to outweigh any wish.
        waste = sum(p.area for p in self.passages) + sum(y.area for y in self.yards)
        gain.append(round(-4 / (self.g * self.g)) * waste)
        gain += [-240 // (self.g * self.g) * v for v in self.voids]
        under = self.under if self.straight and self.under is not None else 0
        m.maximize(-100 * sum(self.whole_wall) * sum(self.faults) - under if self.repair else -under if self.straight else sum(gain) if self.wanted else sum(-v for v in self.voids))


def largest(req):
    """The largest clear area of each service room, sq ft: without one, a bathroom could be given the floor nobody else has a use for."""
    ti, given, out = req['walls']['inner'], {}, {}
    for f, floor in enumerate(req['start']['floors'] if req.get('start') else []):
        for q in floor:
            n = q.get('id') if q['role'] == 'room' else f'dress-{f}' if q['role'] == 'dress' else None
            if n:
                given[n] = max(given.get(n, 0), q['w'] * q['h'] * 1.02 + 1)      # with its share of the walls, and room for rounding
    for room in req['rooms']:
        if room['type'] in SERVICE:
            t = room.get('target')
            out[room['id']] = max(100.0, LARGEST * (t['width'] * t['length'] if t else room['minArea']), given.get(room['id'], 0))
    for f in range(req['floors']):
        out[f'dress-{f}'] = max(100.0, given.get(f'dress-{f}', 0))
    return out


def capacity(req):
    """What can be shown not to fit without a search: the smallest rooms, with half an inner wall round each, against the floor."""
    b, out, ti, te = req['buildable'], [], req['walls']['inner'], req['walls']['outer']
    names = ['the ground floor', 'the first floor', 'the second floor', 'the third floor']
    bay = GARAGE if req['parking']['cars'] > 1 else BAY
    for f in range(req['floors']):
        need = 0
        for r in req['rooms']:
            if r['floor'] == f:
                side = max(r['minWidth'], math.sqrt(r['minArea']))
                need += r['minArea'] if r['type'] == 'balcony' else (side + ti) ** 2
        if req.get('stairs') and req['floors'] > 1:
            need += (math.sqrt(req['stairs']['minArea']) + ti) ** 2
        open_edge = 0
        if req.get('lift') and req['floors'] > 1:
            need += (math.sqrt(req['lift']['minArea']) + ti) ** 2
        if f == 0 and req['parking']['cars'] > 0:
            need += bay[0] * bay[1]
            open_edge = 2 * (bay[0] + bay[1])
        need += (te - ti / 2) * max(0, 2 * 2 * math.sqrt(need) - open_edge)      # the outer wall of the smallest house that could hold them
        if need > b['w'] * b['h']:
            out.append(f"The rooms of {names[f]} need at least {math.ceil(need)} sq ft at their smallest sizes, but only {math.floor(b['w'] * b['h'])} sq ft can be built on.")
    if req['parking']['cars'] > 0:
        across, deep = (b['w'], b['h']) if req['roadSide'] in 'NS' else (b['h'], b['w'])
        if across < bay[0] or deep < bay[1]:
            out.append(f'A covered car space needs {bay[0]} by {bay[1]:g} ft; the buildable area is {across:g} by {deep:g} ft.')
    return out


def supported(req):
    out = []
    if req.get('version') != 1:
        out.append('Only version 1 of the layout request is supported.')
    if req['parking']['cars'] > 2:
        out.append(f"Only two covered car spaces can be placed; {req['parking']['cars']} were asked for.")
    if req['floors'] > 3:
        out.append('Only homes of up to three floors are supported.')
    for f in range(req['floors']):
        beds = sum(r['type'] in BEDS for r in req['rooms'] if r['floor'] == f)
        if sum(r['type'] == 'attached_bathroom' for r in req['rooms'] if r['floor'] == f) > beds:
            out.append('There are more attached bathrooms than bedrooms on a floor.')
    return out


def places(model, solver):
    return {f: {b.name: tuple(solver.value(v) for v in (b.x, b.y, b.w, b.h)) for b in model.boxes[f] if b.on is None or solver.value(b.on)} for f in model.levels}


def values(model, solver):
    return {v.name: solver.value(v) for v in (model.m.get_int_var_from_proto_index(i) for i in range(len(model.m.proto.variables))) if v.name}


def add_hints(model, known):
    for i in range(len(model.m.proto.variables)):
        v = model.m.get_int_var_from_proto_index(i)
        if v.name in known:
            model.m.add_hint(v, known[v.name])


def begin_from(model, clock, known):
    """Gives a search the plan it has to better as a complete solution, all the helper variables worked out, so that no time goes into finding it again."""
    whole = model.m.clone()
    for b in (b for f in model.levels for b in model.boxes[f]):
        for v in (b.x, b.y, b.w, b.h):
            if v.name in known:
                whole.add(whole.get_int_var_from_proto_index(v.index) == known[v.name])
    for v in (model.hx, model.hy, model.hw, model.hh):
        if v.name in known:
            whole.add(whole.get_int_var_from_proto_index(v.index) == known[v.name])
    solver = cp_model.CpSolver()
    p = solver.parameters
    p.num_workers, p.random_seed, p.max_time_in_seconds = 1, clock.seed, max(0.05, clock.left() if clock.steady else min(1.0, clock.left()))
    if clock.steady:
        p.max_deterministic_time = clock.steady
    if solver.solve(whole) not in FOUND:
        return add_hints(model, known)
    for i in range(len(model.m.proto.variables)):
        v = model.m.get_int_var_from_proto_index(i)
        model.m.add_hint(v, solver.value(whole.get_int_var_from_proto_index(i)))


class Clock:
    """The time left, and how each search is limited."""

    def __init__(self, seconds, workers, seed, steady):
        self.start, self.seconds, self.workers, self.seed, self.steady = time.perf_counter(), seconds, workers, seed, steady

    def left(self):
        return self.seconds - (time.perf_counter() - self.start)

    def ms(self):
        return round((time.perf_counter() - self.start) * 1000)


def close_gaps(model, solver):
    """Moves walls outwards into the gaps a search has left on a floor. None when that does not close them all."""
    f, (hx, hy, hw, hh) = model.levels[0], box_of(model, solver)
    spots = places(model, solver)[f]
    free = {(x, y) for x in range(hx, hx + hw) for y in range(hy, hy + hh)}
    for x, y, w, h in spots.values():
        free -= {(i, j) for i in range(x, x + w) for j in range(y, y + h)}
    kinds = {b.name: b.kind for b in model.boxes[f]}
    fixed = {'porch'} | ({'stairs', 'lift'} if model.fixed_stairs else set())
    moved = True
    while free and moved:
        moved = False
        for name, (x, y, w, h) in list(spots.items()):
            if kinds[name] in fixed:
                continue
            for strip, new in (([(i, y - 1) for i in range(x, x + w)], (x, y - 1, w, h + 1)), ([(i, y + h) for i in range(x, x + w)], (x, y, w, h + 1)), ([(x - 1, j) for j in range(y, y + h)], (x - 1, y, w + 1, h)), ([(x + w, j) for j in range(y, y + h)], (x, y, w + 1, h))):
                if free.issuperset(strip):
                    free -= set(strip)
                    spots[name], moved = new, True
                    break
    return None if free else {f: spots}


class Watch(cp_model.CpSolverSolutionCallback):
    def __init__(self, model, tell):
        super().__init__()
        self.model, self.tell, self.filled = model, tell, None

    def on_solution_callback(self):
        if self.model.voids:
            void = sum(self.value(v) for v in self.model.voids)
            if void <= 0.12 * self.value(self.model.house):
                self.filled = close_gaps(self.model, self) if void else places(self.model, self)
                if self.filled:
                    self.stop_search()       # no gap left: a complete floor
        if self.tell:
            self.tell(self.model, self)


def run(model, clock, seconds, tell=None, first=False, extra=0, workers=None):
    """One bounded search. `steady` runs count CP-SAT's own work units instead of seconds, so they repeat exactly."""
    solver = cp_model.CpSolver()
    p = solver.parameters
    p.max_time_in_seconds = max(0.05, clock.left() if clock.steady else min(seconds, clock.left()))
    p.num_workers, p.random_seed = 1 if clock.steady else workers or clock.workers, (clock.seed + extra) % 2147483647
    p.max_memory_in_mb = 1500
    p.stop_after_first_solution = first
    if clock.steady:
        p.max_deterministic_time = seconds * clock.steady
    watch = Watch(model, tell)
    status = solver.solve(model.m, watch)
    solver.filled = watch.filled
    return solver, status


FOUND = (cp_model.OPTIMAL, cp_model.FEASIBLE)


def core_of(rooms):
    """The place of the staircase and the lift, from the plan of the ground floor: the floors above have them there too."""
    return {'stairs': rooms.get('stairs-0'), 'lift': rooms.get('lift-0')}


def yards_of(spots, f):
    return [at for n, at in spots.get(f, {}).items() if n.startswith('yard')]


def solid_of(req, rooms):
    """The places of the rooms with walls of their own."""
    airy = {r['id'] for r in req['rooms'] if r['type'] == 'balcony'}
    return {n: q for n, q in rooms.items() if n not in airy and not n.startswith(('yard', 'porch'))}


def sides_of(q):
    x, y, w, h = q
    return ('x', x, y, y + h), ('x', x + w, y, y + h), ('y', y, x, x + w), ('y', y + h, x, x + w)


def wall_runs(req, spots, f):
    """The walls of a floor as unbroken pieces: {'x': [(line, from, to)], 'y': ...}. None when there is no such floor."""
    if f not in spots:
        return None
    out = {}
    for axis in 'xy':
        runs = []
        for line, lo, hi in sorted((at, lo, hi) for q in solid_of(req, spots[f]).values() for a, at, lo, hi in sides_of(q) if a == axis):
            if runs and runs[-1][0] == line and lo <= runs[-1][2]:
                runs[-1][2] = max(runs[-1][2], hi)
            else:
                runs.append([line, lo, hi])
        out[axis] = [tuple(q) for q in runs]
    return out


def share_of(req, spots, g):
    """Percent of the upper walls over lower ones, by the count that decides whether a plan may be offered."""
    return check.aligned([[dict(zip('xywh', (v / g for v in q))) for q in solid_of(req, spots[f]).values()] for f in sorted(spots)])


def aligned_worth(req, spots, g):
    """What the walls over walls of a whole house are worth, by the count that decides whether it may be offered."""
    share, least = share_of(req, spots, g), req.get('minAligned', MIN_ALIGN)
    return 1000 * (ALIGN * share / 100 - (UNDER + SHORT * (least - share) if share < least else 0))


def pairs_over(req, spots):
    """Which room sides stand over which now: (room above, side, room below, side). For each upper side the lower rooms on one side of the wall only, so no piece counts twice."""
    out = []
    for f in range(1, len(spots)):
        low = [(b, l, t) for b, q in solid_of(req, spots[f - 1]).items() for l, t in enumerate(sides_of(q))]
        for a, p in solid_of(req, spots[f]).items():
            for k, (axis, at, lo, hi) in enumerate(sides_of(p)):
                found = {}
                for b, l, (ax, at2, l2, h2) in low:
                    n = min(hi, h2) - max(lo, l2)
                    if ax == axis and at2 == at and n > 0:
                        found.setdefault(l, []).append((n, b))
                if found:
                    l = max(found, key=lambda l: (sum(n for n, _ in found[l]), l))
                    out += [(a, k, b, l) for _, b in found[l]]
    return out


def worth(model, solver):
    """The objective with the walls that really stand on walls, whatever the model could count while it searched."""
    value = solver.objective_value
    if model.req['floors'] > 1 and len(model.levels) == model.req['floors']:
        value += aligned_worth(model.req, places(model, solver), model.g) - (solver.value(model.over_walls) if not isinstance(model.over_walls, int) else 0)
    return value


def finer(model, spots, house):
    """Half-foot places of a floor found on the coarse grid. A house at the south or east edge keeps to that edge."""
    k = G // model.g
    dx, dy = (math.floor(model.req['buildable'][n] * G + 1e-6) - k * size if side else 0 for n, size, side in (('w', model.W, model.road == 'E'), ('h', model.H, model.road == 'S')))
    move = lambda q: (q[0] * k + dx, q[1] * k + dy, q[2] * k, q[3] * k)
    return {f: {n: move(q) for n, q in rooms.items()} for f, rooms in spots.items()}, move(house)


def box_of(model, solver, b=None):
    return tuple(solver.value(v) for v in ((model.hx, model.hy, model.hw, model.hh) if b is None else (b.x, b.y, b.w, b.h)))


def upper_floor(req, clock, drop, g, spots, house, f, attempt, known=None, quick=False):
    """A plan for floor f in the house and round the stairs of the floors below it, added to `spots`. False when none was found."""
    given = dict(levels=[f], house=house, stairs=core_of(spots[0]), g=g, ground=yards_of(spots, f - 1), wishes=False)
    m = Model(req, drop, snap=wall_runs(req, spots, f - 1), **given)
    add_hints(m, known or {})
    s, st = run(m, clock, 1.5, first=True, extra=attempt)
    if st in FOUND:
        spots.update(places(m, s))
        for straight, seconds in ((True, 1.2), (False, 1.6)):       # on the same lines: first enough walls over walls, then the wishes
            if not straight and (clock.left() < clock.seconds * 0.45):
                break
            better = Model(req, drop, snap=wall_runs(req, spots, f - 1), below=wall_runs(req, spots, f - 1), straight=straight, **{**given, 'wishes': True})
            begin_from(better, clock, dict(zip(('hx', 'hy', 'hw', 'hh'), house)) | {f'{n}.{k}': v for n, at in spots[f].items() for k, v in zip('xywh', at)})
            s, st = run(better, clock, seconds, extra=attempt)
            if st in FOUND:
                spots.update(places(better, s))
        return True
    for more in range(0 if quick else 2):
        m = Model(req, drop, fill=False, **given)
        add_hints(m, known or {})
        s, st = run(m, clock, 4, extra=attempt + 50 * more)
        if s.filled:
            spots.update(s.filled)
            return True
    return False


def stack(req, clock, drop, g, spots, house, attempt, known=None, quick=False):
    """Plans for all the floors above the ground floor in `spots`. A floor with the same rooms as the one below it begins as the same floor."""
    kinds = lambda k: sorted((r['type'], r['minWidth'], r['minArea'], r['id']) for r in req['rooms'] if r['floor'] == k)
    for f in range(1, req['floors']):
        if f > 1 and [k[:3] for k in kinds(f)] == [k[:3] for k in kinds(f - 1)]:
            name = {a[3]: b[3] for a, b in zip(kinds(f - 1), kinds(f))}
            spots[f] = {name.get(n, n.replace(f'-{f - 1}', f'-{f}', 1)): at for n, at in spots[f - 1].items()}
        elif not upper_floor(req, clock, drop, g, spots, house, f, attempt, known, quick):
            return False
    return True


def broken(model, solver):
    return [v.name for v in model.faults if solver.value(v)]


def keep_yards(model, spots, f):
    """The open ground of a floor with rooms above it stays as it is."""
    for q in model.yards:
        for v, n in zip((q.x, q.y, q.w, q.h), spots[f].get(q.name, (0, 0, 0, 0))):
            model.m.add(v == n)


def put_right(req, clock, drop, model, solver, way):
    """A complete plan that breaks a window rule or a strict Vastu rule is put right with nothing else in mind. First each floor that breaks one, in
    the same house round the same stairs; then in turns the ground floor alone with the floors above planned again on it, and all floors together.
    Returns (model, solver) with every rule hard again, or None."""
    g, known, hard, floors = model.g, values(model, solver), {**req, 'repair': False}, req['floors']

    def done(spots, house):
        m = settle(hard, drop, g, spots, house)
        s, st = run(m, clock, 3)
        return (m, s) if st in FOUND else None
    if floors > 1:
        spots, house = places(model, solver), box_of(model, solver)
        for f in range(floors):
            near = dict(below=wall_runs(req, spots, f - 1), above=wall_runs(req, spots, f + 1), straight=True) if way % 2 == 0 else {}      # half of the searches keep walls over walls in mind here already
            m = Model(req, drop, levels=[f], house=house, stairs=core_of(spots[0]), ground=yards_of(spots, f - 1), g=g, **near)
            if f < floors - 1:
                keep_yards(m, spots, f)
            begin_from(m, clock, known)
            s, st = run(m, clock, 2.5, extra=200 + f)
            if st not in FOUND or broken(m, s):
                break
            spots.update(places(m, s))
        else:
            got = done(spots, house)
            if got:
                return got
    turn = 0
    while clock.left() > 1.5 and turn < 12:
        turn += 1
        whole = floors == 1 or (turn + way) % 3 == 0
        m = Model(req, drop, levels=None if whole else [0], g=g)
        begin_from(m, clock, known)
        s, st = run(m, clock, 7 if whole else 3, extra=300 + turn)
        if st not in FOUND:
            continue
        if whole:
            known = values(m, s)            # further along, also when something is left
        if broken(m, s):
            continue
        spots, house = places(m, s), box_of(m, s)
        if whole or stack(hard, clock, drop, g, spots, house, 300 + turn, known, quick=turn % 3 != 0):      # mostly the quick way: another ground floor is the better second try
            got = done(spots, house)
            if got:
                return got
    return None


def line_up(req, clock, drop, model, solver, reach=6.0, to=None, sizes=False):
    """The quick way to walls over walls. The rooms stay where they are, side by side as before, and only the wall lines move, on all floors together,
    until enough upper walls stand on lower ones and no further. Rooms that share a wall share its line, and a staircase or lift has the same lines on
    every floor, so there are a few dozen unknowns where the whole model has thousands. The whole model then checks the result, as it checks every plan.
    to: a coarser grid for the result. Rounding each wall by itself breaks rules; here every wall is rounded with all of them in mind, and the searches
    that follow have far fewer places to try. sizes: the walls already stand well; they move towards the sizes the rooms wish for. Returns (model, solver), unchanged when that does not help."""
    g, spots, house, step = model.g, places(model, solver), box_of(model, solver), model.step
    to = to or g
    was, least = share_of(req, spots, g), req.get('minAligned', MIN_ALIGN)
    if to == g and not model.loose and not sizes and (was is None or was >= least):
        return model, solver
    # Places on the coarser grid: a house at the south or east edge keeps to that edge, as in `finer`.
    k_, b_ = g // to, req['buildable']
    W, H = math.floor(b_['w'] * to + 1e-6), math.floor(b_['h'] * to + 1e-6)
    shift = {'x': model.W - k_ * W if model.road == 'E' else 0, 'y': model.H - k_ * H if model.road == 'S' else 0}
    boxes = {(f, b.name): b for f in spots for b in model.boxes[f] if b.name in spots[f]}
    parent = {}

    def line(k):
        while parent.setdefault(k, k) != k:
            k = parent[k]
        return k
    edge = lambda f, n, side: (f, n, side)
    for f, rooms in spots.items():              # sides that lie on each other, or go on from each other, are one line
        sides = [(n, k, *t) for n, q in rooms.items() for k, t in enumerate(sides_of(q))]
        for i, (n, k, axis, at, lo, hi) in enumerate(sides):
            for n2, k2, axis2, at2, lo2, hi2 in sides[i + 1:]:
                if axis == axis2 and at == at2 and min(hi, hi2) >= max(lo, lo2):
                    parent[line(edge(f, n, k))] = line(edge(f, n2, k2))
        for n in rooms:
            if f and boxes[f, n].kind in ('stairs', 'lift'):
                for k in range(4):
                    parent[line(edge(f, n, k))] = line(edge(0, n.replace(f'-{f}', '-0'), k))
    m, at, var = cp_model.CpModel(), {}, {}
    hx, hy, hw, hh = house
    for (f, n), b in boxes.items():
        for k, (axis, pos, _, _) in enumerate(sides_of(spots[f][n])):
            at[line(edge(f, n, k))] = (axis, pos)
    far = math.ceil(reach * g)
    steps, outer = {}, {}
    for k, (axis, pos) in at.items():
        lo, hi, most, back = (hx, hx + hw, W, shift['x']) if axis == 'x' else (hy, hy + hh, H, shift['y'])
        if pos in (lo, hi):             # an outer wall: the same line on every floor, moved only to come to the grid
            if (axis, pos) not in outer:
                outer[axis, pos] = m.new_int_var(max(0, (pos - back) // k_ - 1), min(most, -((back - pos) // k_) + 1), '') if k_ > 1 else m.new_int_var(pos, pos, '')
            steps[k] = outer[axis, pos]
        else:
            steps[k] = m.new_int_var(max(0, (max(lo, pos - far) - back) // k_), min(most, -((back - min(hi, pos + far)) // k_)), '')
        var[k] = k_ * steps[k] + back
    for side_, axis, pos, edge_ in (('N', 'y', hy, 0), ('S', 'y', hy + hh, H), ('W', 'x', hx, 0), ('E', 'x', hx + hw, W)):
        if model.road == side_ and k_ > 1:
            m.add(outer[axis, pos] == edge_)
    var_at = lambda axis, pos: k_ * outer[axis, pos] + shift[axis]       # an outer wall of the house
    side = lambda f, n, k: var[line(edge(f, n, k))]         # k: 0 west, 1 east, 2 north, 3 south
    spec, wanted, cost = {r['id']: (r['minWidth'], r['minArea']) for r in req['rooms']}, {r['id']: r['target']['width'] * r['target']['length'] * F * F for r in req['rooms'] if r.get('target')}, []
    most, misses = largest(req), []
    for (f, n), b in boxes.items():
        w, h = side(f, n, 1) - side(f, n, 0), side(f, n, 3) - side(f, n, 2)
        for v, size, bay in ((b.w, w, 0), (b.h, h, 1)):       # the sizes the whole model allows; the stairs and the porch have a largest one
            least_size, *_, most_size = list(v.proto.domain) if b.kind != 'porch' else model.bay[bay]
            m.add_linear_constraint(size, max(1, least_size), most_size)
        if b.kind in ('yard', 'dress'):         # the model has no wall thickness for these, so there is none to read
            m.add(w >= 3 * g), m.add(h >= 3 * g)
            if b.kind == 'dress':
                vw, vh, va = (m.new_int_var(0, v, '') for v in (hw, hh, math.floor(most[f'dress-{f}'] * g * g)))
                m.add(vw == w), m.add(vh == h), m.add_multiplication_equality(va, [vw, vh])
            continue
        if b.kind == 'porch':
            continue
        lost = [0, 0] if b.kind == 'balcony' else [solver.value(model.cut(b, one)) + solver.value(model.cut(b, two)) for one, two in ('WE', 'NS')]
        cw, ch = step * w - lost[0], step * h - lost[1]
        if b.kind == 'passage':
            x, y, pw, ph = spots[f][n]
            m.add(cw >= math.ceil(PASSAGE_WIDTH * F)), m.add(ch >= math.ceil(PASSAGE_WIDTH * F))
            m.add((w if pw <= ph else h) <= math.ceil(model.widest * g))
            if sizes:                   # floor spent on passages, as in `wishes`
                vw, vh, va = (m.new_int_var(0, most, '') for most in (hw, hh, hw * hh))
                m.add(vw == w), m.add(vh == h), m.add_multiplication_equality(va, [vw, vh])
                cost.append(math.ceil(4096 / (g * g)) * va)
            continue
        width, area = spec.get(n) or ((req['stairs']['minWidth'], req['stairs']['minArea']) if b.kind == 'stairs' else (req['lift']['minWidth'], req['lift']['minArea']))
        m.add(cw >= math.ceil(width * F)), m.add(ch >= math.ceil(width * F))
        vw, vh, va = m.new_int_var(0, hw * step, ''), m.new_int_var(0, hh * step, ''), m.new_int_var(math.ceil(area * F * F), hw * step * hh * step, '')
        m.add(vw == cw), m.add(vh == ch), m.add_multiplication_equality(va, [vw, vh])
        if n in most:
            m.add(va <= math.floor(most[n] * F * F))
        if sizes and n in wanted:
            want = round(wanted[n])
            off = m.new_int_var(0, hw * step * hh * step, '')
            m.add(off >= va - want), m.add(off >= want - va)
            cost.append(math.ceil(WEIGHT['size'] * 1000 * 1024 / want) * off)
            missed = m.new_bool_var('')
            m.add(off <= math.floor(SIZE_CLOSE * want)).only_enforce_if(~missed)
            misses.append(missed)
        ratio = math.ceil(max(RATIO.get(b.kind, 3), model.was_long.get(n, 0)) * 10)
        m.add(10 * cw <= ratio * ch), m.add(10 * ch <= ratio * cw)
    # Doors, and windows onto open spaces, keep the wall they need.
    need = {}
    for (p, c), v in model.doors.items():
        if solver.value(v) and any((f, p) in boxes and (f, c) in boxes for f in spots):
            kind = next(boxes[f, c].kind for f in spots if (f, c) in boxes)
            need[p, c] = BATH_DOOR if kind in BATHS else AIR_DOOR if kind == 'balcony' else DOOR
    for (room, o), v in model.onto.items():
        if solver.value(v):
            need[room, o] = WINDOW_WALL + (BESIDE_DOOR if need.get((room, o)) else 0)
    for (p, c), feet in need.items():
        f = next(f for f in spots if (f, p) in boxes and (f, c) in boxes)
        (x, y, w, h), (x2, y2, w2, h2) = spots[f][p], spots[f][c]
        lo, hi = (2, 3) if x + w == x2 or x2 + w2 == x else (0, 1)
        n = math.ceil(feet * g - 1e-6)
        for a, b in ((p, c), (c, p), (p, p), (c, c)):
            m.add(side(f, a, hi) >= side(f, b, lo) + n)
    # What stands clear of something below it, or of ground that must stay free, stays clear of it on the same side.
    def apart(f, n, q, line_of):
        x, y, w, h = spots[f][n]
        ways = [(x + w <= q[0], side(f, n, 1), line_of(0), 1), (q[0] + q[2] <= x, side(f, n, 0), line_of(1), -1), (y + h <= q[1], side(f, n, 3), line_of(2), 1), (q[1] + q[3] <= y, side(f, n, 2), line_of(3), -1)]
        for ok, mine, other, way in ways:
            if ok:
                m.add(mine <= other) if way > 0 else m.add(mine >= other)
                return
    buildable = req['buildable']
    for (f, n), b in boxes.items():
        if b.kind == 'yard':
            continue
        for z in req.get('blocked', []):
            grid = lambda g: [cut((z[a] + z.get(n, 0) - buildable[a]) * g) for a, n, cut in (('x', '', math.floor), ('x', 'w', math.ceil), ('y', '', math.floor), ('y', 'h', math.ceil))]
            now, then = grid(g), [k_ * v + shift['x' if i < 2 else 'y'] for i, v in enumerate(grid(to))]
            apart(f, n, (now[0], now[2], now[1] - now[0], now[3] - now[2]), lambda k, q=then: q[k])
        for yard in (y for (l, y), o in boxes.items() if l == f - 1 and o.kind == 'yard'):
            apart(f, n, spots[f - 1][yard], lambda k, y=yard: side(f - 1, y, k))
    # Strict Vastu: each room it judges stays in the third of the house it is in now, both ways (the rule of `thirds`).
    if req['vastu'] == 'strict' and 'vastu' not in drop:
        for (f, n), b in boxes.items():
            if b.kind in VASTU_ROOMS and hasattr(b, '_thirds'):
                for t, one, two, way in zip(b._thirds, (0, 2), (1, 3), 'WN'):
                    start, end = (var_at('x', hx), var_at('x', hx + hw)) if way == 'W' else (var_at('y', hy), var_at('y', hy + hh))
                    c, length = 3 * (side(f, n, one) + side(f, n, two) - 2 * start), end - start
                    k = next(i for i in range(3) if solver.value(t[i]))
                    if k == 0 and not solver.value(model.on_edge(b, way)):
                        m.add(c <= 2 * length)
                    if k == 1:
                        m.add(c >= 2 * length + 1), m.add(c <= 4 * length)
                    if k == 2:
                        m.add(c >= 4 * length + 1)
        # And what stands clear of the middle of the house, the kitchen, bathrooms, stairs and lift, stays clear of it.
        for (f, n), b in boxes.items():
            if b.kind in BATHS + ('kitchen', 'stairs', 'lift'):
                x, y, w, h = spots[f][n]
                for clear, k, axis, lo, size, part in ((3 * (x + w) <= 3 * hx + hw, 1, 'x', hx, hw, 1), (3 * x >= 3 * hx + 2 * hw, 0, 'x', hx, hw, 2), (3 * (y + h) <= 3 * hy + hh, 3, 'y', hy, hh, 1), (3 * y >= 3 * hy + 2 * hh, 2, 'y', hy, hh, 2)):
                    if clear:
                        start = var_at(axis, lo)
                        line_ = 3 * start + part * (var_at(axis, lo + size) - start)
                        m.add(3 * side(f, n, k) <= line_) if part == 1 else m.add(3 * side(f, n, k) >= line_)
                        break
    # Upper walls over the lines below, by length.
    parts, whole, size, meets = [], [], max(hw, hh), {}
    solid = {f: [n for n in solid_of(req, spots[f])] for f in spots}
    for f in list(spots)[1:]:
        below = {}
        for n in solid[f - 1]:
            for k, (axis, pos, lo, hi) in enumerate(sides_of(spots[f - 1][n])):
                below.setdefault(line(edge(f - 1, n, k)), []).append((lo, hi, n, k))
        runs = []       # each unbroken stretch of a line: its ends are the ends of its outermost rooms
        for l, pieces in below.items():
            for lo, hi, n, k in sorted(pieces):
                if runs and runs[-1][0] == l and lo <= runs[-1][2]:
                    runs[-1][2:] = [hi, runs[-1][3], (n, k)] if hi > runs[-1][2] else runs[-1][2:]
                else:
                    runs.append([l, lo, hi, (n, k), (n, k)])
        for n in solid[f]:
            for k, (axis, pos, lo, hi) in enumerate(sides_of(spots[f][n])):
                a, b = (2, 3) if k < 2 else (0, 1)
                whole.append(side(f, n, b) - side(f, n, a))
                own, here = line(edge(f, n, k)), []
                for l, lo2, hi2, (first, k1), (final, k2) in runs:
                    if at[l][0] != axis or abs(at[l][1] - pos) > 2 * far or min(hi, hi2) <= max(lo, lo2) - far:
                        continue
                    if (own, l) not in meets:       # one answer for a pair of lines, whatever rooms lie along them
                        meets[own, l] = m.new_bool_var('')
                        if own != l:
                            m.add(var[own] == var[l]).only_enforce_if(meets[own, l])
                    part, met = m.new_int_var(0, size, ''), meets[own, l]
                    m.add(part == 0).only_enforce_if(~met)
                    for end, start in ((side(f, n, b), side(f, n, a)), (side(f - 1, final, b), side(f, n, a)), (side(f, n, b), side(f - 1, first, a)), (side(f - 1, final, b), side(f - 1, first, a))):
                        m.add(part <= end - start).only_enforce_if(met)
                    here.append(part)
                if here:
                    m.add(sum(here) <= whole[-1])
                    parts += here
    margin = 0.2 if sizes else 0.7
    under = m.new_int_var(0, 1000 * size * max(1, len(whole)), '') if whole else m.new_constant(0)
    if whole:
        m.add(under >= math.ceil((least + margin) * 10) * sum(whole) - 1000 * sum(parts))       # a little more than the minimum: the final count is by half feet
    moves = []
    for k, (axis, pos) in at.items():
        d = m.new_int_var(0, far + k_, '')
        m.add(d >= var[k] - pos), m.add(d >= pos - var[k])
        moves.append(d)
    if misses:
        fewer = m.new_int_var(0, len(misses), '')
        m.add(fewer >= sum(misses) - (len(misses) - req.get('sizesMet', 0)))
        cost += [round(CLOSE * 1000 * 1024) * sum(misses), round(FEWER * 1000 * 1024) * fewer]
    m.minimize(sum(cost) + 100 * under if sizes else sum(moves) + under)

    class Enough(cp_model.CpSolverSolutionCallback):        # the minimum is reached: what is left is only how far walls move
        def on_solution_callback(self):
            if not sizes and self.value(under) == 0 and self.user_time > 0.8:
                self.stop_search()
    s = cp_model.CpSolver()
    s.parameters.num_workers, s.parameters.random_seed, s.parameters.max_time_in_seconds = clock.workers, clock.seed, max(0.05, min(1.5 if sizes else 2.5, clock.left()))
    if clock.steady:
        s.parameters.num_workers, s.parameters.max_deterministic_time = 1, 2.5 * clock.steady
    for v, n in {steps[k].index: (steps[k], (pos - shift[axis]) // k_) for k, (axis, pos) in at.items()}.values():
        m.add_hint(v, n)
    if s.solve(m, Enough()) not in FOUND:
        return model, solver
    spot = lambda f, n, k: s.value(steps[line(edge(f, n, k))])
    new = {f: {n: (spot(f, n, 0), spot(f, n, 2), spot(f, n, 1) - spot(f, n, 0), spot(f, n, 3) - spot(f, n, 2)) for n in rooms} for f, rooms in spots.items()}
    if to == g and not model.loose and not sizes and share_of(req, new, to) <= was:
        return model, solver
    x, y, x2, y2 = (s.value(outer[a, p]) if k_ > 1 else p for a, p in (('x', hx), ('y', hy), ('x', hx + hw), ('y', hy + hh)))
    house = (x, y, x2 - x, y2 - y)
    m2 = settle(req, drop, to, new, house)
    s2, st = run(m2, clock, 2)
    if os.environ.get('TRACE'):
        print('line_up', was, share_of(req, new, to), len(var), st in FOUND, file=sys.stderr)
    return (m2, s2) if st in FOUND else (model, solver)


def trade_places(req, clock, drop, model, solver, seconds=2.0):
    """No wall moves: the rooms of each floor change places with each other where that answers the wishes better, every rule kept. Halls, stairs, lift,
    car space and open spaces stay. All places are known, so the whole model is small, and walls stand over walls as before."""
    g, spots, house, known = model.g, places(model, solver), box_of(model, solver), values(model, solver)
    m = Model(req, drop, house=house, g=g)
    for f in spots:
        free = [q for q in m.boxes[f] if q.name in spots[f] and q.kind not in ('passage', 'stairs', 'lift', 'porch', 'yard', 'balcony')]
        slots, takes = [spots[f][q.name] for q in free], {}
        for q in free:
            for k, at in enumerate(slots):
                takes[q.name, k] = v = m.m.new_bool_var(f'{q.name}#{k}')
                for var, n in zip((q.x, q.y, q.w, q.h), at):
                    m.m.add(var == n).only_enforce_if(v)
            m.m.add_exactly_one(takes[q.name, k] for k in range(len(slots)))
        for k in range(len(slots)):
            m.m.add_exactly_one(takes[q.name, k] for q in free)
        for q in m.boxes[f]:
            if q not in free:
                for var, n in zip((q.x, q.y, q.w, q.h), spots[f].get(q.name, (0, 0, 0, 0))):
                    m.m.add(var == n)
    begin_from(m, clock, known)
    s, st = run(m, clock, seconds, extra=600)
    return (m, s) if st in FOUND else (model, solver)


def polish(req, clock, drop, model, solver, tell):
    """A sound plan made better without taking it apart: rooms trade places, then walls move towards the wished sizes, in turns while that helps."""
    for turn in range(4):
        before = worth(model, solver)
        for way in (trade_places, lambda *a: line_up(*a, sizes=True)):
            if clock.left() < 1.5:
                return model, solver
            m, s = way(req, clock, drop, model, solver)
            if worth(m, s) > worth(model, solver):
                model, solver = m, s
                tell(model, solver)
        if worth(model, solver) < before + 200:
            break
    return model, solver


def stands(req, spots, f, name, g):
    """Percent of one upper room's walls that have a wall of the floor below under them."""
    if name not in solid_of(req, {name: spots[f][name]}):
        return 100
    low = [dict(zip('xywh', (v / g for v in q))) for q in solid_of(req, spots[f - 1]).values()]
    return check.aligned([low, [dict(zip('xywh', (v / g for v in spots[f][name])))]])


def over_lines(req, clock, drop, model, solver, tries=((90, 2.5), (None, 5))):
    """Where moving walls is not enough, the rooms upstairs need another order: each upper floor, from the lowest up, is planned again in the same house
    round the same stairs, with its walls only on the wall lines of the floor below. That leaves a handful of places for each wall, so it is quick even
    for many rooms. The rooms that stand well already stay at first (mostly the halls and the front of the house), which leaves separate small groups to
    arrange; only when that is not enough does the whole floor move. Returns (model, solver), unchanged when it does not help."""
    g, floors, least = model.g, req['floors'], req.get('minAligned', MIN_ALIGN)
    spots, house, known = places(model, solver), box_of(model, solver), values(model, solver)
    was = share_of(req, spots, g)
    if was >= least:
        return model, solver
    for f in range(1, floors):
        if clock.left() < 1.5:
            return model, solver
        if share_of(req, {k: spots[k] for k in (f - 1, f)}, g) >= least + 2:     # this pair of floors is fine as it is
            continue
        lines = wall_runs(req, spots, f - 1)
        pair = lambda: share_of(req, {k: spots[k] for k in (f - 1, f)}, g)
        done = False
        for stay, seconds in tries:
            m = Model(req, drop, levels=[f], house=house, stairs=core_of(spots[0]), ground=yards_of(spots, f - 1), g=g, snap=None if stay else lines, below=lines, straight=True)
            if stay:
                for q in m.boxes[f]:
                    if q.name in spots[f] and q.kind != 'yard' and stands(req, spots, f, q.name, g) >= stay:
                        for v, n in zip((q.x, q.y, q.w, q.h), spots[f][q.name]):
                            m.m.add(v == n)
            begin_from(m, clock, known) if stay or done else add_hints(m, known)
            s, st = run(m, clock, seconds, extra=470 + f)
            if st in FOUND:
                before = pair()
                new = {**spots, **places(m, s)}
                if share_of(req, {k: new[k] for k in (f - 1, f)}, g) > before:
                    spots, done = new, True
                    known.update(values(m, s))
            if pair() >= least + 0.5:
                break
    if share_of(req, spots, g) <= was:
        return model, solver
    m = settle(req, drop, g, spots, house)
    s, st = run(m, clock, 2)
    return (m, s) if st in FOUND else (model, solver)


def over_lines_first(req, clock, drop, model, solver, tries):
    return (req, clock, drop, *over_lines(req, clock, drop, model, solver, tries))


def straighten(req, clock, drop, model, solver, rounds=3):
    """A plan with too few upper walls over lower ones: one floor after another is planned against its neighbours with only that in mind."""
    g, floors = model.g, req['floors']
    spots, house, known = places(model, solver), box_of(model, solver), values(model, solver)
    share = lambda: share_of(req, spots, g)
    was, turn = share(), 0
    while share() < req.get('minAligned', MIN_ALIGN) and clock.left() > 1.5 and turn < 2 * rounds * (floors - 1):
        f = [*range(1, floors), *range(floors - 2, -1, -1)][turn % (2 * floors - 2)]
        m = Model(req, drop, levels=[f], house=house, stairs=core_of(spots[0]), ground=yards_of(spots, f - 1), g=g, below=wall_runs(req, spots, f - 1), above=wall_runs(req, spots, f + 1), straight=True)
        if f < floors - 1:
            keep_yards(m, spots, f)
        begin_from(m, clock, known)
        s, st = run(m, clock, 1.8, extra=500 + turn)
        if st in FOUND:
            before, old = share(), spots[f]
            spots.update(places(m, s))
            if share() < before:
                spots[f] = old
            else:
                known.update(values(m, s))
        turn += 1
    if share() > was:
        m = settle(req, drop, g, spots, house)
        s, st = run(m, clock, 3)
        if st in FOUND:
            return m, s
    return model, solver


def first_floors(req, clock, attempt, drop):
    """A complete plan: the ground floor with the staircase, then each floor above it in the same house.
    Returns (grid, places, house) or None, and whether the ground floor was proved impossible."""
    size = lambda r: (r['target']['width'] + 0.4) * (r['target']['length'] + 0.4) if r.get('target') else 1.3 * (math.sqrt(r['minArea']) + 0.4) ** 2
    need = max(sum(size(r) for r in req['rooms'] if r['floor'] == f) + (90 if req['floors'] > 1 else 0) + (160 * req['parking']['cars'] if f == 0 else 0) for f in range(req['floors']))
    # The coarse grid finds an answer fast; every third try uses the full grid and any house size, which is also what can prove a home impossible.
    g, most = [(1, need * 1.35), (1, None), (2, None)][attempt % 3]
    ground = Model(req, drop, levels=[0], fill=False, g=g, most=most, wishes=False)
    solver, status = run(ground, clock, 9 if req['floors'] == 1 else 5, extra=attempt)
    if status not in FOUND or not solver.filled:
        return None, status == cp_model.INFEASIBLE and g == G and not most
    spots, house = solver.filled, box_of(ground, solver)
    # The stairs and the ground floor where they are wished, before the floors above are fitted to them.
    better = settle(req, drop, g, spots, house, [0])
    solver, status = run(better, clock, 2)
    if status not in FOUND:             # closing the gaps has made a wall thicker or a room too long: put that right, beginning from this plan
        for ordered in (True, False):
            better = Model(req, drop, levels=[0], g=g, most=most)
            if ordered:
                keep_order(better.m, better.boxes[0], spots[0])
            add_hints(better, {f'{n}.{k}': v for n, at in spots[0].items() for k, v in zip('xywh', at)})
            solver, status = run(better, clock, 1.5 if ordered else 3, first=not ordered, extra=attempt)
            if status in FOUND:
                break
        if status not in FOUND:
            return None, False
        spots, house = places(better, solver), box_of(better, solver)
    if req['floors'] > 1 and clock.seed % 2 and req['vastu'] != 'strict':
        ground = Model(req, drop, levels=[0], g=g, most=most)
        add_hints(ground, values(better, solver))
        s, st = run(ground, clock, 2, extra=attempt)
        if st in FOUND:
            better, solver, spots, house = ground, s, places(ground, s), box_of(ground, s)
    if not stack(req, clock, drop, g, spots, house, attempt):
        return None, False
    return (g, spots, house), False


def keep_order(m, boxes, spots):
    """The rooms of a floor may grow, shrink and move, but what lies beside or behind what stays as it is in `spots`. Such a search is quick."""
    here = [q for q in boxes if q.name in spots]
    for q in boxes:
        if q.on is not None:
            m.add(q.on == (q.name in spots))
    for i, p in enumerate(here):
        for q in here[i + 1:]:
            (ax, ay, aw, ah), (bx, by, bw, bh) = spots[p.name], spots[q.name]
            for ok, one, two in ((ax + aw <= bx, p.x2, q.x), (bx + bw <= ax, q.x2, p.x), (ay + ah <= by, p.y2, q.y), (by + bh <= ay, q.y2, p.y)):
                if ok:
                    m.add(one <= two)
                    break


def from_start(req, clock, drop):
    """The caller's own layout (`start`) on the half-foot grid, as a first plan. Walls move at most a few inches at first; when a rule of
    this model is then broken, they may move further while the rooms keep their order. None when that does not help either."""
    b, spots, g = req['buildable'], {}, START_G
    W, H = math.floor(b['w'] * g + 1e-6), math.floor(b['h'] * g + 1e-6)
    # A wall along ground that must stay free (a pool) is rounded away from it, like that ground itself in the model.
    beside = {'x': [], 'y': []}
    for z in req.get('blocked', []):
        for axis, size in (('x', 'w'), ('y', 'h')):
            beside[axis] += [(z[axis], math.floor((z[axis] - b[axis]) * g)), (z[axis] + z[size], math.ceil((z[axis] + z[size] - b[axis]) * g))]
    def snap(v, axis, most):
        near = [n for at, n in beside[axis] if abs(at - v) < 0.05]
        return min(most, max(0, near[0] if near else math.floor((v - b[axis]) * g + 0.5)))
    def cell(q):
        x, y, x2, y2 = snap(q['x'], 'x', W), snap(q['y'], 'y', H), snap(q['x'] + q['w'], 'x', W), snap(q['y'] + q['h'], 'y', H)
        return x, y, x2 - x, y2 - y
    for f, rooms in enumerate(req['start']['floors']):
        halls, dressing, yards, spots[f] = 0, 0, 0, {}
        for q in rooms:
            name = {'room': q.get('id'), 'stairs': f'stairs-{f}', 'porch': 'porch', 'yard': f'yard-{f}' + 'b' * yards, 'passage': f'passage-{f}{halls}', 'dress': f'dress-{f}{dressing}', 'lift': f'lift-{f}'}[q['role']]
            halls, dressing, yards = halls + (q['role'] == 'passage'), dressing + (q['role'] == 'dress'), yards + (q['role'] == 'yard')
            if name in spots[f]:
                return None
            spots[f][name] = cell(q)
    house = cell(req['start']['house'])
    model = settle({**req, 'repair': False}, drop, g, spots, house)
    solver, status = run(model, clock, 2)
    if status in FOUND:
        return model, solver
    # As it stands it breaks a rule. Strict Vastu is put right afterwards (`finish`); a car space that is too small, or a room the rounding made too small, gets its size here, by moving walls.
    for repair in (False, True) if req['vastu'] == 'strict' else (False,):
        for loose in (False, True):
            if repair or loose:
                own = {**req, 'repair': repair}
                model = settle(own, drop, g, spots, house, loose=loose)
                solver, status = run(model, clock, 2)
                if status in FOUND:
                    if loose:
                        model, solver = line_up(own, clock, drop, model, solver, to=G)
                    if not model.loose:
                        return model, solver
    for repair in (False, True):        # every rule kept, the wishes in mind; and only where that cannot be, the nearest plan that breaks one
        model = Model({**req, 'repair': repair}, drop, g=g, pairs=pairs_over(req, spots) if req['floors'] > 1 else None)      # its walls over walls are kept in mind
        m = model.m
        for f, boxes in enumerate(model.boxes):
            keep_order(m, boxes, spots[f]) if boxes else None
        add_hints(model, {f'{n}.{k}': v for f in spots for n, at in spots[f].items() for k, v in zip('xywh', at)})
        solver, status = run(model, clock, 2 if repair else 3)
        if status in FOUND:
            return model, solver
    return None


def impossible(req, clock, drop):
    """A floor that cannot be arranged in any house on this plot, on the full grid."""
    for f in range(req['floors']):
        if clock.left() > 1 and run(Model(req, drop, levels=[f], fill=False, wishes=False), clock, 3)[1] == cp_model.INFEASIBLE:
            return True
    return False


def settle(req, drop, g, spots, house, levels=None, loose=False):
    """The whole model with every place given: checks all rules together and fills in doors and scores."""
    model = Model(req, drop, house=house, g=g, levels=levels, loose=loose)
    for f in model.levels:
        for b in model.boxes[f]:
            for v, n in zip((b.x, b.y, b.w, b.h), spots[f].get(b.name, (0, 0, 0, 0))):
                model.m.add(v == n)
    return model


def answer(model, solver):
    b, feet = model.req['buildable'], lambda n: n / model.g
    rect = lambda q: {'x': b['x'] + feet(solver.value(q.x)), 'y': b['y'] + feet(solver.value(q.y)), 'w': feet(solver.value(q.w)), 'h': feet(solver.value(q.h))}
    floors = []
    for f, boxes in enumerate(model.boxes):
        used = [q for q in boxes if q.on is None or solver.value(q.on)]
        names = {q.name for q in used}
        floors.append({'floor': f, 'rooms': [{'id': q.name, **rect(q)} for q in used if q.name in model.room],
                       'extras': [{'id': q.name, 'role': {'stairs': 'stairs', 'passage': 'passage', 'porch': 'porch', 'yard': 'yard', 'dress': 'dress', 'lift': 'lift'}[q.kind], **rect(q)} for q in used if q.name not in model.room],
                       'doors': [{'from': None, 'to': n} for n, v in model.root.items() if f == 0 and n in names and v is not True and solver.value(v)] + [{'from': p, 'to': c} for (p, c), v in model.doors.items() if c in names and p in names and solver.value(v)]})
    entry = None if not hasattr(model, 'door') else solver.value(model.door) / 4 + (b['x'] if model.road in 'NS' else b['y'])
    return {'entry': entry, 'footprint': {'x': b['x'] + feet(solver.value(model.hx)), 'y': b['y'] + feet(solver.value(model.hy)), 'w': feet(solver.value(model.hw)), 'h': feet(solver.value(model.hh))}, 'floors': floors}


GROUPS = {'vastu': 'strict Vastu', 'parking': 'the covered car space', 'windows': 'a window for every living room, dining room, kitchen and bedroom'}


def region(req, clock, drop, g, model, solver, dice, part, extra, tell, lines=False):
    """One part of the house is planned again on all floors together, so that walls can move with the walls over them; the rest stays.
    lines: walls only move to where some wall of the house stands already, which makes a larger part possible. Returns (model, solver, status)."""
    spots, house, known = places(model, solver), box_of(model, solver), values(model, solver)
    hx, hy, hw, hh = house
    w, h = (hw, hh * part) if dice.random() < 0.35 else (hw * part, hh) if dice.random() < 0.5 else (hw * math.sqrt(part), hh * math.sqrt(part))
    x, y = hx + dice.random() * (hw - w), hy + dice.random() * (hh - h)
    inside = lambda q: x <= q[0] + q[2] / 2 <= x + w and y <= q[1] + q[3] / 2 <= y + h
    free = {f: {n for n, q in spots[f].items() if inside(q)} for f in spots}
    pairs, solid = pairs_over(req, spots), {f: solid_of(req, spots[f]) for f in spots}
    pairs = [t for t in pairs if not any(t[0] in free[f] and t[2] in solid[f - 1] for f in range(1, len(spots)))]
    for f in range(1, len(spots)):          # a room that may move: each of its sides over the same side of any room below it
        pairs += [(a, k, b, k) for a in solid[f] if a in free[f] for b in solid[f - 1] if inside(solid[f - 1][b]) or b not in free[f - 1] for k in range(4)]
    snap = {axis: [t for f in spots for t in wall_runs(req, spots, f)[axis]] for axis in 'xy'} if lines else None
    m = Model(req, drop, g=g, house=house, pairs=pairs, snap=snap)
    for f in spots:
        for q in m.boxes[f]:
            if q.name in spots[f] and q.name not in free[f]:
                for v, n in zip((q.x, q.y, q.w, q.h), spots[f][q.name]):
                    m.m.add(v == n)
    begin_from(m, clock, known)
    s, st = run(m, clock, 1.2, tell, extra=extra)
    return m, s, st


def explore(req, clock, drop, g, model, solver, tell):
    """Several floors, the first part of the time: the ground floor is improved with its own wishes only in mind, and the floors above are planned again
    on its wall lines. A whole new plan each time; the best is kept."""
    turn = 0
    ground, house = places(model, solver)[0], box_of(model, solver)
    while clock.left() > clock.seconds * (1 - EXPLORE) and turn < 6:
        turn += 1
        spots, known = places(model, solver), values(model, solver)
        known = {n: v for n, v in known.items() if '-0' not in n.split('.')[0]} | {f'{n}.{k}': v for n, at in ground.items() for k, v in zip('xywh', at)} | dict(zip(('hx', 'hy', 'hw', 'hh'), house))
        # Every other time the house and the stairs may change too.
        m = Model(req, drop, levels=[0], g=g, **(dict(house=house, stairs=core_of(ground)) if turn % 2 else {}))
        begin_from(m, clock, known)
        s, st = run(m, clock, 2, extra=700 + turn)
        if st not in FOUND:
            continue
        new, box = places(m, s), box_of(m, s)
        if not stack(req, clock, drop, g, new, box, 700 + turn, known, quick=True):
            continue
        ground, house = new[0], box
        m = settle(req, drop, g, new, box)
        s, st = run(m, clock, 2)
        if st not in FOUND:
            continue
        if share_of(req, new, g) < req.get('minAligned', MIN_ALIGN):
            m, s = straighten(req, clock, drop, m, s, 1)
        tell(m, s)
        if worth(m, s) > worth(model, solver):
            model, solver = m, s
    return model, solver


def improve(req, clock, drop, g, model, solver, tell):
    """Better answers to the wishes, every hard rule kept, until the time is up: on the coarse grid first, then on half feet."""
    floors, turn, dice, part = req['floors'], 0, random.Random(clock.seed), [0.4, 0.6]

    def search(m, seconds, known, tell=None):
        nonlocal turn
        turn += 1
        begin_from(m, clock, known) if known else None
        return run(m, clock, seconds, tell, extra=100 * turn)

    while clock.left() > 1 and turn < 60:
        rest, before = clock.left() if not clock.steady else 12, worth(model, solver)
        if floors > 1:
            for _ in range(8 if g >= G else 3):
                if clock.left() < 1:
                    return
                turn += 1
                kind = turn % 2
                m, s, st = region(req, clock, drop, g, model, solver, dice, part[kind], 100 * turn, tell, kind == 1)
                part[kind] = min(0.9, part[kind] * 1.15) if st == cp_model.OPTIMAL else max(0.2, part[kind] * 0.9)      # as large as can be searched well in the time
                if st in FOUND and worth(m, s) >= worth(model, solver):
                    model, solver = m, s
        if floors > 1:                  # one floor at a time in the same house, round the same stairs
            spots, house, known = places(model, solver), box_of(model, solver), values(model, solver)
            for f in range(floors):
                m = Model(req, drop, levels=[f], house=house, stairs=core_of(spots[0]), ground=yards_of(spots, f - 1), g=g, below=wall_runs(req, spots, f - 1), above=wall_runs(req, spots, f + 1))
                if f < floors - 1:      # the open ground stays as it is: there may be rooms above the rest
                    keep_yards(m, spots, f)
                s, st = search(m, min(2.5, rest / (floors + 2)), known)
                if st in FOUND:
                    spots.update(places(m, s))
            m = settle(req, drop, g, spots, house)
            s, st = search(m, 2, {}, tell)
            if st in FOUND and worth(m, s) > worth(model, solver):
                model, solver = m, s
        m = Model(req, drop, g=g, pairs=pairs_over(req, places(model, solver)) if floors > 1 else None)
        rest = clock.left() if not clock.steady else 12
        s, st = search(m, (rest * 0.5 if g < G else rest) if floors == 1 else min(5, rest * 0.5), values(model, solver), tell)
        if st in FOUND and worth(m, s) >= worth(model, solver):
            model, solver = m, s
        if g >= G and st == cp_model.OPTIMAL and floors == 1:
            tell(model, solver, True)
            return
        if g < G and (floors == 1 or clock.steady or clock.left() < 6 or worth(model, solver) < before + 300):
            spots, house = finer(model, places(model, solver), box_of(model, solver))
            m = settle(req, drop, G, spots, house)
            s, st = search(m, 2, {}, tell)
            if st not in FOUND:
                return
            model, solver, g = m, s, G
        elif clock.steady and g >= G:
            return


def sizes_met(req, start):
    """How many rooms of a given layout have about the size they wish for, measured inside their walls as the app does."""
    asked, met = {r['id']: r for r in req['rooms']}, 0
    for floor in start['floors']:
        kinds = [(q, asked[q['id']]['type'] if q['role'] == 'room' else q['role']) for q in floor]
        walled = [q for q, kind in kinds if kind not in check.OPEN]
        for q, kind in kinds:
            t = asked[q['id']].get('target') if q['role'] == 'room' else None
            if t:
                cut = {s: 0 if kind in check.OPEN else check.wall_lost(q, s, walled, req['walls']['inner'], req['walls']['outer']) for s in SIDES}
                want = t['width'] * t['length']
                met += abs((q['w'] - cut['W'] - cut['E']) * (q['h'] - cut['N'] - cut['S']) - want) <= SIZE_CLOSE * want
    return met


def search(req, clock, drop, say):
    """One line of search, run in a process of its own. It reports every better plan as it finds it."""
    best, tries, refused = [None], [0], [0]

    def tell(model, solver, done=False):
        value = worth(model, solver)
        if done or best[0] is None or value > best[0] + 1:
            got = answer(model, solver)
            wrong = [f'{code}:{f}:{name}' for code, f, name in check.problems(req, got, drop)]
            share = check.alignment(req, got)
            if share is not None and share < req.get('minAligned', MIN_ALIGN):
                wrong.append(f'aligned:{share}')
            if wrong:                       # not finished: it is worked on further, but never offered
                refused[0] += 1
                if refused[0] <= 3 or os.environ.get('TRACE'):
                    say({'status': 'refused', 'why': wrong[:4]})
                return
            best[0] = value
            say({'status': 'optimal' if done else 'feasible', 'score': round(best[0] / 1000, 3), 'tries': tries[0], 'aligned': share, **got})
    hard, soft = {**req, 'repair': False}, {**req, 'repair': True}

    def finish(model, solver, g):
        if broken(model, solver):       # the quick way first: on the half-foot grid, no wall moved, the rooms change places until no rule is broken
            if g > G:
                model, solver = line_up(soft, clock, drop, model, solver, to=G)
                g = model.g
            m, s = trade_places(soft, clock, drop, model, solver, 3.0)
            if len(broken(m, s)) < len(broken(model, solver)):
                model, solver = m, s
            if not broken(model, solver):
                m = settle(hard, drop, g, places(model, solver), box_of(model, solver))
                s, st = run(m, clock, 3)
                if st in FOUND:
                    model, solver = m, s
        if broken(model, solver):
            got = put_right(soft, clock, drop, model, solver, req.get('way', 0))
            if not got:
                return
            model, solver = got
        if g > G:                       # a given layout: on to the half-foot grid, where there is less to search
            model, solver = line_up(hard, clock, drop, model, solver, to=G)
            g = model.g
        if req['floors'] > 1:           # walls over walls: the quickest way first, each only when the one before it was not enough
            enough = lambda: share_of(req, places(model, solver), model.g) >= req.get('minAligned', MIN_ALIGN)
            for way in (line_up, *(lambda *a, t=t: line_up(*over_lines_first(*a, t)) for t in (((90, 1.5),), ((70, 1.5),), ((90, 2.5), (None, 5)))), straighten):
                if enough():
                    break
                model, solver = way(hard, clock, drop, model, solver)
        tell(model, solver)
        model, solver = polish(hard, clock, drop, model, solver, tell)
        if req['floors'] > 1:
            if g < G:
                m = settle(hard, drop, G, *finer(model, places(model, solver), box_of(model, solver)))
                s, st = run(m, clock, 2)
                if st in FOUND:
                    model, solver, g = m, s, G
            if len(req['rooms']) <= MANY_ROOMS:        # with more rooms another ground floor is found, but hardly ever the floors that fit it
                model, solver = explore(hard, clock, drop, g, model, solver, tell)
        improve(hard, clock, drop, g, model, solver, tell)
    for given in [req, *req.get('others', [])] if req.get('start') and not drop else []:      # its own layout to begin from, and the next one when that cannot be used
        hard, soft = {**req, **given, 'repair': False}, {**req, **given, 'repair': True}
        got = from_start({**req, **given}, clock, drop)
        if got:
            return finish(*got, got[0].g)
    if req.get('start'):                # from here on without one
        req = {**req, 'start': None, 'halls': 0, 'dressing': 0, 'yards': 0}
        hard, soft = {**req, 'repair': False}, {**req, 'repair': True}
    early = [*drop, 'vastu'] if req['vastu'] == 'strict' and req.get('way', 0) == 5 else drop      # a first plan without strict Vastu, to be put right afterwards
    while clock.left() > 0.5 and tries[0] < (6 if clock.steady else 99):
        found, never = first_floors(hard, clock, tries[0], early)
        tries[0] += 1
        if found:
            model = settle(soft if early != drop else hard, drop, *found)
            solver, status = run(model, clock, 5)
            if status in FOUND:
                return finish(model, solver, found[0])
        if never and early == drop or (tries[0] == 2 and impossible(hard, clock, drop)):
            return say({'status': 'infeasible'})


# ---- The caller's side: several searches side by side, and a deadline that holds even when a search ignores its own ----

class Memory(ctypes.Structure):
    _fields_ = [('cb', ctypes.c_uint32), ('faults', ctypes.c_uint32)] + [(n, ctypes.c_size_t) for n in ('peak', 'now', 'a', 'b', 'c', 'd', 'e', 'f')]


def peak_mb(process):
    if os.name != 'nt':
        return None
    m, api = Memory(), ctypes.WinDLL('psapi').GetProcessMemoryInfo
    api.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_uint32]
    m.cb = ctypes.sizeof(m)
    return round(m.peak / 1048576) if api(int(process._handle), ctypes.byref(m), m.cb) else None


def race(req, seconds, searches, workers, seed, steady, drop=(), patience=None, keep=3):
    """Starts the searches and returns (best answer or None, details). Every process is stopped on the way out."""
    start, answers, wake, order = time.perf_counter(), [], threading.Condition(), []
    now = lambda: time.perf_counter() - start
    if req.get('starts'):               # the first one is the layout the person has now: what it does well should not get lost
        req = {**req, 'sizesMet': sizes_met(req, req['starts'][0]['start'])}
    children = [subprocess.Popen([sys.executable, '-X', 'utf8', os.path.abspath(__file__), '--child', '--time', str(seconds), '--workers', str(workers), '--seed', str((seed + 7919 * k) % 2147483647), '--steady', str(steady), '--drop', ','.join(drop)],
                                 stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) for k in range(searches)]
    errors, closed, refused = [], [0], {}

    def task(k):
        """The first searches begin from the caller's layouts, one each, the others look for plans of their own. `way` sets which way of putting a plan right each tries first."""
        starts = req.get('starts') or ([{n: req[n] for n in ('start', 'halls', 'dressing', 'yards') if n in req}] if req.get('start') else [])
        given = bool(starts) and k < (2 if req['floors'] == 1 or req['vastu'] == 'strict' else 3)
        if starts and len(req['rooms']) > MANY_ROOMS:      # a plan of its own takes longer to find than there is time: every search begins from a layout
            given = True
        turned = [starts[(k + i) % len(starts)] for i in range(len(starts))] if given else []
        own = {**req, 'start': None, 'halls': 0, 'dressing': 0, 'yards': 0, **(turned[0] if given else {}), 'others': turned[1:], 'starts': None}
        return {**own, 'way': k}

    def listen(k, child):
        try:
            child.stdin.write(json.dumps(task(k)))
            child.stdin.close()
            for line in child.stdout:
                with wake:
                    answers.append((round(now() * 1000), k, json.loads(line)))
                    wake.notify()
            errors.append(child.stderr.read()[-600:])
        except (OSError, ValueError) as error:
            errors.append(str(error))
        with wake:
            closed[0] += 1
            wake.notify()
    for k, child in enumerate(children):
        threading.Thread(target=listen, args=(k, child), daemon=True).start()
    best, first, last, done, seen, going, peaks = None, None, 0, False, 0, {}, {}
    with wake:
        while not done and closed[0] < searches and now() < seconds:
            wake.wait(min(0.25, max(0.01, seconds - now())))
            for ms, k, got in answers[seen:]:
                if got['status'] == 'refused':
                    for why in got['why']:
                        code = why.split(':')[0]
                        refused[code] = refused.get(code, 0) + 1
                    continue
                if got['status'] == 'infeasible':
                    best, done = best or got, True
                elif best is None or best['status'] == 'infeasible' or (got['score'], got['status'] == 'optimal') > (best['score'], best['status'] == 'optimal'):
                    if best is None or got['score'] > best.get('score', -1e9) + 0.05:
                        last = now()
                    best, first = got, first or ms
                done = done or got['status'] == 'optimal'
                order.append([ms, k, got.get('score')])
                going[k] = max(going.get(k, -1e9), got.get('score', -1e9))
            seen = len(answers)
            if now() > seconds * CHOOSE and len(going) >= keep and len(children) - len(peaks) > keep:      # enough plans to improve: the best go on, the others make room
                good = sorted(going, key=going.get, reverse=True)[:keep]
                for k, c in enumerate(children):
                    if k not in good and k not in peaks:
                        peaks[k] = peak_mb(c)
                        c.kill()
            if patience and best and now() > seconds * (0.5 if req['floors'] == 1 else 0.75) and now() - last > patience:
                done = True
    if closed[0] == searches:      # they all ended by themselves: wait for their exit codes before saying how
        for c in children:
            c.wait(5)
    crashed = sum(c.poll() not in (None, 0) for k, c in enumerate(children) if k not in peaks)
    peaks = {**{k: peak_mb(c) for k, c in enumerate(children)}, **peaks}
    for c in children:
        c.kill()
    for c in children:
        c.wait()
    return best, {'firstMs': first, 'bestMs': round(last * 1000) if last else None, 'peakMb': sum(p or 0 for p in peaks.values()) or None, 'crashed': crashed, 'errors': [e for e in errors if e.strip()][:1] if crashed else [], 'better': len(order), 'refused': refused}


def solve(req, seconds=19.0, searches=None, workers=2, seed=None, steady=0, patience=5):
    start, seed = time.perf_counter(), req.get('seed', 0) if seed is None else seed
    ms = lambda: round((time.perf_counter() - start) * 1000)
    no = supported(req)
    if no:
        return {'status': 'infeasible', 'proof': 'not supported', 'conflicts': no, 'ms': ms()}
    no = capacity(req)
    if no:
        return {'status': 'infeasible', 'proof': 'capacity', 'conflicts': no, 'ms': ms()}
    # More searches where a first plan is harder to find. With layouts to begin from there is one already, and searches that share too few processors
    # only hold each other up: then no more threads than the computer has.
    begun = bool(req.get('starts') or req.get('start'))
    searches = searches or (3 if req['floors'] == 1 else max(3, min(6, (os.cpu_count() or 8) // workers)) if begun else 6)
    best, stats = race(req, seconds - 0.3, 1 if steady else searches, workers, seed, steady, patience=None if steady or req['floors'] > 1 or len(req['rooms']) > MANY_ROOMS else patience)
    if best is None:
        return {'status': 'error' if stats['crashed'] == (1 if steady else searches) else 'timeout', 'ms': ms(), 'stats': stats}
    if best['status'] != 'infeasible':
        return {**{k: best[k] for k in ('status', 'entry', 'footprint', 'floors', 'aligned')}, 'relaxed': [], 'score': best['score'], 'ms': ms(), 'stats': stats}
    # Which rule stands in the way: would it work without it? Told to the user; the rule itself is never dropped.
    tests = [n for n in GROUPS if (n != 'vastu' or req['vastu'] == 'strict') and (n != 'parking' or req['parking']['cars'])]
    found, other = [], None
    for name in tests:
        left = seconds - ms() / 1000
        got = race(req, left if name == 'vastu' else min(5, left), searches, workers, seed, steady, [name], patience=2 if name == 'vastu' else 0.01)[0] if left > 1.5 else None
        if got and got['status'] != 'infeasible':
            found.append(f'The rooms fit, but not together with {GROUPS[name]}.')
            if name == 'vastu':
                other = {**{k: got[k] for k in ('entry', 'footprint', 'floors', 'aligned')}, 'relaxed': [GROUPS[name]], 'score': got['score']}
                break
    return {'status': 'infeasible', 'proof': 'search', 'conflicts': found or ['No arrangement of these rooms on this plot keeps every rule.'], **({'without': other} if other else {}), 'ms': ms(), 'stats': stats}


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    a.add_argument('--time', type=float, default=None, help='seconds in all; default: timeLimitMs of the request, or 19')
    a.add_argument('--searches', type=int, default=None, help='searches side by side, each in its own process; default 3, or 6 for more than one floor')
    a.add_argument('--workers', type=int, default=2, help='CP-SAT threads in each search')
    a.add_argument('--seed', type=int, default=None)
    a.add_argument('--steady', type=float, default=0, help="limit one search by CP-SAT's own work units (this many for a second), so that repeated runs give the same answer")
    a.add_argument('--child', action='store_true', help=argparse.SUPPRESS)
    a.add_argument('--drop', default='', help=argparse.SUPPRESS)
    args = a.parse_args()
    request = json.load(sys.stdin)
    if args.child:
        search(request, Clock(args.time, args.workers, args.seed or 0, args.steady), [d for d in args.drop.split(',') if d], lambda got: print(json.dumps(got), flush=True))
        os._exit(0)
    json.dump(solve(request, args.time or min(60, (request.get('timeLimitMs') or 19000) / 1000), args.searches, args.workers, args.seed, args.steady), sys.stdout)
