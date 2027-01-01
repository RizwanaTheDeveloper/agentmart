"""Small checks of the parts of solve.py that homes of several floors depend on. Seconds, not minutes: no whole search is run.
    .python/python.exe -m unittest test_solve        (from backend/solver; any Python that has OR-Tools)
"""
import copy
import unittest

import check
import solve as S

ROOM = lambda id, type, floor, w, l, **more: {'id': id, 'type': type, 'name': type, 'floor': floor, 'minWidth': w, 'minArea': w * l, 'needsOuterWall': type in ('living', 'bedroom', 'master_bedroom', 'kitchen', 'dining'), 'zones': ['W'], 'windowSides': [], 'target': {'width': w + 2, 'length': l + 2}, **more}
AT = lambda role, x, y, w, h, id=None: {'role': role, 'x': x, 'y': y, 'w': w, 'h': h, **({'id': id} if id else {})}


def home(**more):
    """Two floors round a passage, 40 by 30 ft, road to the north. Upstairs two walls stand 2 ft off the walls below them."""
    return {
        'version': 1, 'seed': 1, 'floors': 2, 'roadSide': 'N', 'buildable': {'x': 3, 'y': 3, 'w': 40, 'h': 30}, 'blocked': [], 'walls': {'outer': 0.75, 'inner': 0.375}, 'links': [], 'parking': {'cars': 0}, 'vastu': 'off',
        'stairs': {'zones': ['S'], 'minWidth': 6.4, 'minArea': 64}, 'lift': {'minWidth': 5, 'minArea': 25},
        'rooms': [ROOM('living', 'living', 0, 10, 11), ROOM('kitchen', 'kitchen', 0, 7, 8), ROOM('bed-0', 'bedroom', 0, 9, 9), ROOM('bath-0', 'common_bathroom', 0, 4, 7.6),
                  ROOM('bed-1', 'bedroom', 1, 9, 9), ROOM('bed-2', 'bedroom', 1, 9, 9), ROOM('bed-3', 'bedroom', 1, 9, 9), ROOM('bath-1', 'common_bathroom', 1, 4, 7.6)],
        'start': {'house': {'x': 3, 'y': 3, 'w': 40, 'h': 30}, 'floors': [
            [AT('room', 3, 3, 20, 13, 'living'), AT('room', 23, 3, 20, 13, 'kitchen'), AT('passage', 3, 16, 40, 4), AT('room', 3, 20, 12, 13, 'bed-0'), AT('room', 15, 20, 8, 13, 'bath-0'), AT('stairs', 23, 20, 12, 13), AT('lift', 35, 20, 8, 6.5), AT('yard', 35, 26.5, 8, 6.5)],
            [AT('room', 3, 3, 18, 13, 'bed-1'), AT('room', 21, 3, 22, 13, 'bed-2'), AT('passage', 3, 16, 40, 4), AT('room', 3, 20, 14, 13, 'bed-3'), AT('room', 17, 20, 6, 13, 'bath-1'), AT('stairs', 23, 20, 12, 13), AT('lift', 35, 20, 8, 6.5), AT('yard', 35, 26.5, 8, 6.5)]]},
        'halls': 1, 'dressing': 0, 'yards': 1, **more}


CLOCK = lambda: S.Clock(20, 1, 1, 0)


class SeveralFloors(unittest.TestCase):
    def begin(self, **more):
        req = home(**more)
        got = S.from_start(req, CLOCK(), [])
        self.assertIsNotNone(got, 'a sound layout is a place to begin from')
        return req, got

    def test_walls_come_to_stand_on_walls(self):
        req, (model, solver) = self.begin()
        before = S.share_of(req, S.places(model, solver), model.g)
        self.assertLess(before, 90)
        m, s = S.line_up(req, CLOCK(), [], model, solver, to=S.G)
        self.assertEqual(m.g, S.G, 'on the half-foot grid')
        self.assertGreaterEqual(S.share_of(req, S.places(m, s), m.g), 90)
        answer = S.answer(m, s)
        self.assertEqual(check.problems(req, answer), [])
        for role in ('stairs', 'lift'):
            at = [[tuple(q[k] for k in 'xywh') for q in f['extras'] if q['role'] == role] for f in answer['floors']]
            self.assertEqual(at[0], at[1], f'the {role} over itself')
            self.assertEqual(len(at[0]), 1)

    def test_trading_places_moves_no_wall(self):
        req, (model, solver) = self.begin()
        m, s = S.trade_places(req, CLOCK(), [], model, solver)
        rects = lambda a, b: [sorted(r.values()) for r in S.places(a, b).values()]
        self.assertEqual(rects(m, s), rects(model, solver))
        self.assertGreaterEqual(S.worth(m, s), S.worth(model, solver) - 1)

    def test_walls_are_as_thick_as_they_are(self):
        """The size the model gives a room is the size the finished layout has: neither smaller nor larger."""
        req, (model, solver) = self.begin()
        for f, floor in enumerate(S.answer(model, solver)['floors']):
            kinds = {r['id']: r['type'] for r in req['rooms']}
            boxes = [{**q, 'kind': kinds[q['id']]} for q in floor['rooms']] + [{**q, 'kind': q['role']} for q in floor['extras']]
            walled = [q for q in boxes if q['kind'] not in check.OPEN]
            for q in boxes:
                if q['id'] in kinds:
                    cut = {side: check.wall_lost(q, side, walled, 0.375, 0.75) for side in S.SIDES}
                    self.assertAlmostEqual(solver.value(model.clear[q['id']][2]) / S.F ** 2, (q['w'] - cut['W'] - cut['E']) * (q['h'] - cut['N'] - cut['S']), delta=1.5, msg=q['id'])

    def test_no_bathroom_the_size_of_a_hall(self):
        most = S.largest({**home(), 'start': None})
        self.assertAlmostEqual(most['bath-1'], max(100, 2.2 * 6 * 9.6), delta=0.1)
        self.assertNotIn('bed-1', most)
        self.assertGreater(S.largest(home(start={'house': {}, 'floors': [[AT('room', 0, 0, 10, 15, 'bath-0')]]}))['bath-0'], 150)      # the planner's own may stay

    def test_the_last_look_knows_lifts_and_garages(self):
        req, (model, solver) = self.begin()
        answer = S.answer(model, solver)
        moved = copy.deepcopy(answer)
        next(q for q in moved['floors'][1]['extras'] if q['role'] == 'lift')['y'] += 1
        self.assertIn('lift', {p[0] for p in check.problems(req, moved)})
        two = {**req, 'parking': {'cars': 2}}
        self.assertIn('parking', {p[0] for p in check.problems(two, answer)})
        self.assertEqual(S.supported({**req, 'parking': {'cars': 3}})[0][:8], 'Only two')

    def test_a_wardrobe_opens_from_a_bedroom_only(self):
        req = home()
        req['rooms'] = [*req['rooms'][:3], {**req['rooms'][3], 'id': 'wardrobe', 'type': 'store', 'door': 'bedroom'}, *req['rooms'][4:]]
        req['start']['floors'][0][4]['id'] = 'wardrobe'
        model, solver = S.from_start(req, CLOCK(), [])
        answer = S.answer(model, solver)
        self.assertEqual([d['from'] for d in answer['floors'][0]['doors'] if d['to'] == 'wardrobe'], ['bed-0'])
        for d in answer['floors'][0]['doors']:
            if d['to'] == 'wardrobe':
                d['from'] = 'passage-00'
        self.assertIn('bath', {p[0] for p in check.problems(req, answer)})


if __name__ == '__main__':
    unittest.main()
