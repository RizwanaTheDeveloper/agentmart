// Walls over walls in homes of several floors. program.ts lays every floor out as rooms standing in a stack beside one corridor. Here the rooms of each
// upper floor are put on the wall lines of the floor below: which room stands over which, and how long every room is, on all floors together.
// A room is never shorter than it needs to be, and none stands over an open terrace or court. Lengths are in feet, along the corridor.
// With a judge (Vastu) the ground floor's rooms are put in order here too, and a terrace upstairs may lie between rooms: direction, walls and lengths are
// weighed together, so a room is never moved to a better direction first and off its walls afterwards. The judge is a wish, never a rule.

// A room, or a band of small rooms side by side. lo: the least length; want: a good one; small: bathrooms, stores and the like, which should not grow; widths: its rooms across the stack; least: their smallest widths.
export type Block<C> = { cell: C | null; open?: boolean; small?: boolean; lo: number; want: number; widths: number[]; least: number[]; loFor?: (widths: number[]) => number };
export type Placed<C> = { cell: C | null; open: boolean; h: number; widths: number[] };
type Row<C> = { b: Block<C>; a: number; z: number; w: number[] }; // from line a to line z
type Side<C> = { lines: number[]; end: number; rows: Row<C>[][] }; // rows of every floor done so far; end: the line at the back of the house
type Option<C> = { cost: number; rows: { b: Block<C>; a: number; z: number; za: number; w: number[] }[] }; // a, z: lines, or -1 for a new line at za
export type StackInput<C> = {
  start: number[]; full: number; most: number; // per side, where the rooms start (behind stairs and lift); the length of the stacks now, and the most it may be
  base: Block<C>[][]; // the ground floor's blocks, per side, want being the length they have now
  upper: C[][][][]; // floor, side, groups of cells that belong together
  make: (cell: C, side: number) => Block<C> | null; // null: too wide for that side
  across: number[]; // ft across each stack
  // What the place of a block costs, in feet of a room's length: p to q along the corridor, in a stack of the given length. ground: the ground floor's groups, per side, to be put in order.
  judge?: (cell: C, side: number, p: number, q: number, widths: number[], full: number) => number; ground?: C[][][];
};

const LONG = 1.4; // how much longer than a good length a bathroom or store may be, to reach a wall line
const BETWEEN = 2; // for a terrace between rooms instead of at the back
const TERRACE = 6, NEW = -1, EPS = 1e-6; // ft: the least length of an open terrace
const same = (a: number, b: number) => Math.abs(a - b) < EPS;
const cuts = (w: number[]) => { let u = 0; return w.slice(0, -1).map(v => (u += v)); };
const BARE = 1.5, GROWN = 5; // against a foot of a room's length: a foot of wall with no wall below it, and a foot added to the whole house
// How far a length is from a good one: short rooms weigh more than long ones, and a bathroom as long as a bedroom is no bathroom.
const off = (len: number, b: { want: number; small?: boolean }) => len < b.want ? b.want - len : b.small ? 2.5 * Math.max(0, len - 1.2 * b.want) : 0.4 * Math.max(0, len - 1.15 * b.want) + 1.2 * Math.max(0, len - 1.5 * b.want);

// The widths of a band over the rows below it, so that the walls inside it stand on walls where they can.
function widthsOver<C>(b: Block<C>, below: Row<C>[]): number[] {
  const m = b.widths.length;
  if (m < 2) return b.widths;
  const total = b.widths.reduce((n, v) => n + v, 0);
  for (const r of below) {
    if (r.w.length < m) continue;
    const at = cuts(r.w);
    for (const pick of at.length === m - 1 ? [at] : at.map(v => [v])) {
      if (pick.length !== m - 1) continue;
      const w = [...pick, total].map((v, k) => v - (k ? pick[k - 1] : 0));
      if (w.every((v, k) => v >= b.least[k] - EPS)) return w;
    }
  }
  return b.widths;
}
const loOf = <C>(b: Block<C>, w: number[]) => b.loFor && w !== b.widths ? b.loFor(w) : b.lo;

// The best ways to stand each choice of groups on one side, for every line they can end at.
function waysOver<C>(groups: C[][], side: number, s: Side<C>, o: StackInput<C>): Map<number, Option<C>[]> {
  const below = s.rows[s.rows.length - 1], S = o.across[side], at = s.lines, ends = below.map(r => r.z), first = below.length ? below[0].a : s.end;
  type State = { mask: number; line: number; p: number; cost: number; rows: Option<C>['rows']; gap?: boolean };
  const over = (p: number, q: number) => below.filter(r => at[r.a] < q - EPS && at[r.z] > p + EPS);
  // One block from a place to every place it can end at.
  const place = (b: Block<C>, from: State): State[] => {
    const out: State[] = [], go = (z: number, q: number) => {
      const rows = over(from.p, q), len = q - from.p;
      if (!rows.length || rows.some(r => r.b.open)) return;
      const w = widthsOver(b, rows), lo = loOf(b, w);
      if (len < 0.55 * lo || b.small && len > LONG * Math.max(lo, b.want)) return;
      let cost = 1.3 * Math.max(0, lo - len) + off(len, b) + (z === NEW ? BARE * S : 0);
      for (const c of cuts(w)) cost += BARE * (len - rows.reduce((n, r) => n + (cuts(r.w).some(v => same(v, c)) ? Math.min(q, at[r.z]) - Math.max(from.p, at[r.a]) : 0), 0));
      if (o.judge && b.cell) cost += o.judge(b.cell, side, from.p, q, w, at[s.end]);
      out.push({ ...from, line: z, p: q, cost: from.cost + cost, rows: [...from.rows, { b, a: from.line, z, za: q, w }] });
    };
    for (const z of ends) if (at[z] > from.p + EPS) go(z, at[z]);
    if (from.line !== NEW) { const q = from.p + Math.max(b.lo, b.want); if (q < at[s.end] - 3 && !at.some(v => Math.abs(v - q) < 0.5)) go(NEW, q); }
    return out;
  };
  const blocks = groups.map(g => { const list = g.map(c => o.make(c, side)); return list.every(b => b) ? list as Block<C>[] : null; });
  let layer: State[] = [{ mask: 0, line: first, p: at[first], cost: 0, rows: [] }];
  const done = new Map<number, Option<C>[]>([[0, [{ cost: 0, rows: [] }]]]);
  for (let n = 0; n < groups.length; n++) {
    const best = new Map<string, State>();
    // A terrace between rooms, or before the first: once on a side, from wall line to wall line.
    const spaced = !o.judge ? layer : layer.flatMap(x => x.gap || x.line === NEW ? [x] : [x, ...ends.filter(z => at[z] - x.p >= TERRACE - 2 && z !== s.end).map((z): State => ({ ...x, gap: true, line: z, p: at[z], cost: x.cost + BETWEEN, rows: [...x.rows, { b: terrace<C>(), a: x.line, z, za: at[z], w: [0] }] }))]);
    for (const st of spaced) blocks.forEach((g, k) => {
      if (!g || st.mask & (1 << k)) return;
      for (const list of g.length > 1 ? [g, [...g].reverse()] : [g]) {
        let here = [st];
        for (const b of list) here = here.flatMap(x => place(b, x)).sort((a, b2) => a.cost - b2.cost).slice(0, 24);
        for (const x of here) { const y = { ...x, mask: st.mask | (1 << k) }, key = `${y.mask}|${y.line}|${y.p.toFixed(2)}|${y.gap ? 1 : 0}`, had = best.get(key); if (!had || y.cost < had.cost) best.set(key, y); }
      }
    });
    layer = [...best.values()];
    for (const x of layer) {
      const rest = at[s.end] - x.p;
      if (x.line === NEW || rest > EPS && (rest < TERRACE - 2 || x.gap)) continue;
      done.set(x.mask, [...(done.get(x.mask) ?? []), { cost: x.cost, rows: x.rows }].sort((a, b) => a.cost - b.cost).slice(0, 3));
    }
  }
  return done;
}

const terrace = <C>(): Block<C> => ({ cell: null, open: true, lo: TERRACE, want: 0, widths: [0], least: [0] });
// Adds a floor to a side; the lines move later.
function withFloor<C>(s: Side<C>, way: Option<C>): Side<C> {
  const lines = [...s.lines], rows: Row<C>[] = [], first = s.rows[0].length ? s.rows[0][0].a : s.end;
  let a = first;
  for (const r of way.rows) { let z = r.z; if (z === NEW) { z = lines.length; lines.push(r.za); } rows.push({ b: r.b, a, z, w: r.w }); a = z; }
  if (a !== s.end) rows.push({ b: terrace(), a, z: s.end, w: [0] });
  return { lines, end: s.end, rows: [...s.rows, rows] };
}
// Puts the lines where every room of every floor keeps its least length, as near to good lengths as they come. null: longer than `most`.
function settle<C>(sides: Side<C>[], full: number, most: number): { sides: Side<C>[]; full: number } | null {
  const plans = sides.map(s => {
    const all = s.rows.flat(), edges = all.map(r => ({ a: r.a, z: r.z, lo: loOf(r.b, r.w), want: r.b.want, open: !!r.b.open, small: r.b.small })), early = s.lines.map(() => s.lines[0]);
    for (let n = 0; n <= s.lines.length; n++) { let moved = false; for (const e of edges) if (early[e.a] + e.lo > early[e.z] + EPS) { early[e.z] = early[e.a] + e.lo; moved = true; } if (!moved) break; }
    return { edges, early };
  });
  const end = Math.max(full, ...plans.map((p, k) => p.early[sides[k].end]));
  if (end > most + EPS) return null;
  return { full: end, sides: sides.map((s, k) => {
    const { edges, early } = plans[k], order = s.lines.map((_, n) => n).sort((a, b) => early[a] - early[b] || a - b), late = s.lines.map(() => end), p = [...early], scale = (end - s.lines[0]) / Math.max(1, s.lines[s.end] - s.lines[0]);
    for (const n of [...order].reverse()) for (const e of edges) if (e.a === n) late[n] = Math.min(late[n], late[e.z] - e.lo);
    p[s.end] = end;
    for (const n of order) if (n !== 0 && n !== s.end) p[n] = Math.min(late[n], Math.max(s.lines[0] + (s.lines[n] - s.lines[0]) * scale, ...edges.filter(e => e.z === n).map(e => p[e.a] + e.lo)));
    // Each line in turn goes to the best place between its neighbours.
    for (let turn = 0; turn < 40; turn++) for (const n of order) {
      if (n === 0 || n === s.end) continue;
      let lo = -Infinity, hi = Infinity, sum = 0, weight = 0;
      for (const e of edges) {
        const w = e.open ? 0 : (e.small ? 3 : 1) / Math.max(3, e.want);
        if (e.z === n) { lo = Math.max(lo, p[e.a] + e.lo); sum += w * (p[e.a] + e.want); weight += w; }
        if (e.a === n) { hi = Math.min(hi, p[e.z] - e.lo); sum += w * (p[e.z] - e.want); weight += w; }
      }
      if (weight) p[n] = Math.max(lo, Math.min(hi, sum / weight));
    }
    return { ...s, lines: p };
  }) };
}
// Feet of wall on the top floor with no wall below it; and for all floors how far rooms are from good lengths and good places.
function worth<C>(sides: Side<C>[], o: StackInput<C>, full: number) {
  let bare = 0, size = 0;
  sides.forEach((s, k) => {
    const p = s.lines, top = s.rows[s.rows.length - 1], below = s.rows[s.rows.length - 2], on = new Set(below.flatMap(r => r.b.open ? [] : [r.a, r.z]));
    top.forEach((r, n) => {
      if (r.b.open) return;
      if (n < top.length - 1 && !on.has(r.z)) bare += o.across[k];
      for (const c of cuts(r.w)) bare += p[r.z] - p[r.a] - below.reduce((m, q) => m + (cuts(q.w).some(v => same(v, c)) ? Math.max(0, Math.min(p[r.z], p[q.z]) - Math.max(p[r.a], p[q.a])) : 0), 0);
    });
    for (const r of s.rows.flat()) if (!r.b.open) size += off(p[r.z] - p[r.a], r.b) + (o.judge && r.b.cell ? o.judge(r.b.cell, k, p[r.a], p[r.z], r.w, full) : 0);
  });
  return { bare: BARE * bare, rest: size };
}

// The ground floor's rooms in the orders and on the sides that suit their directions best.
function groundOrders<C>(o: StackInput<C>): Block<C>[][][] {
  const groups = o.ground!.flat(), home = o.ground!.flatMap((g, k) => g.map(() => k)), n = groups.length, all = (1 << n) - 1;
  if (!n || n > 6 || n < o.start.length) return [];
  type Way = { cost: number; list: Block<C>[] };
  const best = o.start.map((start, side) => {
    const blocks = groups.map(g => { const list = g.map(c => o.make(c, side)); return list.every(b => b) ? list as Block<C>[] : null; }), ways = new Map<number, Way>(), room = o.full - start;
    for (let set = 1; set <= all; set++) {
      const in_ = groups.flatMap((_, k) => set & (1 << k) ? [k] : []);
      if (in_.some(k => !blocks[k])) continue;
      const list = in_.flatMap(k => blocks[k]!), want = list.reduce((m, b) => m + b.want, 0);
      if (list.reduce((m, b) => m + b.lo, 0) > o.most - start + EPS) continue;
      const scale = room / want, done = new Map<number, Way & { p: number }>([[0, { cost: 0, list: [], p: start }]]);
      for (let sub = 0; sub < set; sub++) {
        const from = done.get(sub);
        if (!from) continue;
        for (const k of in_) if (!(sub & (1 << k))) for (const g of blocks[k]!.length > 1 ? [blocks[k]!, [...blocks[k]!].reverse()] : [blocks[k]!]) {
          let p = from.p, cost = from.cost;
          for (const b of g) { const q = p + b.want * scale; cost += off(q - p, b) + o.judge!(b.cell!, side, p, q, b.widths, o.full); p = q; }
          const had = done.get(sub | (1 << k));
          if (!had || cost < had.cost - EPS) done.set(sub | (1 << k), { cost, p, list: [...from.list, ...g.map(b => ({ ...b, want: b.want * scale }))] });
        }
      }
      ways.set(set, done.get(set)!);
    }
    return ways;
  });
  if (o.start.length === 1) { const w = best[0].get(all); return w ? [[w.list]] : []; }
  const out: { cost: number; base: Block<C>[][] }[] = [];
  for (let set = 1; set < all; set++) { const a = best[0].get(set), b = best[1].get(all & ~set); if (a && b) out.push({ cost: a.cost + b.cost + home.filter((k, m) => (set & (1 << m) ? 0 : 1) !== k).length, base: [a.list, b.list] }); }
  return out.sort((a, b) => a.cost - b.cost).slice(0, GROUNDS).map(x => x.base);
}
const GROUNDS = 5; // orders of the ground floor that the floors above are tried on

export function stackFloors<C>(o: StackInput<C>): { full: number; cost: number; floors: Placed<C>[][][] } | null {
  type Plan = { sides: Side<C>[]; full: number; cost: number; bare: number; ground: number };
  let plans: Plan[] = (o.judge && o.ground ? groundOrders(o) : [o.base]).map((base, ground): Plan => ({ full: o.full, cost: 0, bare: 0, ground, sides: base.map((list, k) => { const lines = [o.start[k]]; for (const b of list) lines.push(lines[lines.length - 1] + b.want); return { lines, end: lines.length - 1, rows: [list.map((b, n) => ({ b, a: n, z: n + 1, w: b.widths }))] }; }) }));
  for (const floor of o.upper) {
    const groups = floor.flat(), home = floor.flatMap((g, k) => g.map(() => k)), all = (1 << groups.length) - 1, next = new Map<string, Plan>();
    if (groups.length > 7) return null;
    for (const { sides, full, bare: before, ground } of plans) {
      const ways = sides.map((s, k) => waysOver(groups, k, s, o)), tries: { cost: number; pick: Option<C>[] }[] = [];
      for (let mask = 0; mask <= all; mask++) {
        const moved = home.filter((k, n) => (mask & (1 << n) ? 0 : 1) !== k).length; // rooms that change sides
        if (sides.length === 1) { if (mask === all) for (const a of ways[0].get(all) ?? []) tries.push({ cost: a.cost, pick: [a] }); continue; }
        for (const a of ways[0].get(mask) ?? []) for (const b of ways[1].get(all & ~mask) ?? []) tries.push({ cost: a.cost + b.cost + moved, pick: [a, b] });
      }
      // The best few, and the best for each place the floor can end at: the floor above needs something to stand on.
      const seen = new Map<string, number>(), ends = (t: { pick: Option<C>[] }) => t.pick.map(w => [w.rows[w.rows.length - 1]?.z ?? -2, ...w.rows.filter(r => r.b.open).map(r => r.z)].join('-')).join();
      for (const t of tries.sort((a, b) => a.cost - b.cost).filter((t, n) => { const key = ends(t), had = seen.get(key) ?? 0; seen.set(key, had + 1); return n < 10 || had < 1; }).slice(0, 24)) {
        const got = settle(sides.map((s, k) => withFloor(s, t.pick[k])), full, o.most);
        if (!got) continue;
        const w = worth(got.sides, o, got.full), bare = before + w.bare, cost = bare + w.rest + GROWN * (got.full - o.full), key = `${ground}|${ends(t)}`, had = next.get(key);
        if (!had || cost < had.cost - EPS) next.set(key, { ...got, cost, bare, ground });
      }
    }
    if (!next.size) return null;
    plans = [...next.values()].sort((a, b) => a.cost - b.cost).slice(0, o.judge ? 12 : 8);
  }
  if (!plans.length) return null;
  const { sides, full, cost } = plans[0];
  return { full, cost, floors: o.upper.reduce<Placed<C>[][][]>((out, _, f) => [...out, sides.map(s => placed(s, f + 1))], [sides.map(s => placed(s, 0))]) };
}
const placed = <C>(s: Side<C>, f: number): Placed<C>[] => s.rows[f].map(r => ({ cell: r.b.cell, open: !!r.b.open, h: s.lines[r.z] - s.lines[r.a], widths: r.w }));
