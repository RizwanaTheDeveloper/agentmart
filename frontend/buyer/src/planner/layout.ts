// Constraint-based layout generator for the automatic Indian house (1 to 4 BHK, one to three floors).
// It never places rooms at random and never uses one fixed plan. Instead it lists real arrangements of the requested rooms
// (front living with service rooms in the middle and bedrooms at the back, a side bedroom column with a passage, a
// bedroom beside the living room, kitchen at the back for small homes, mirrored, with the main bedroom and bathrooms in
// different places), sizes each one from the Indian room presets (rooms.ts), and keeps only those that meet every hard
// rule: each room at least its minimum clear size, a door path to every room, the kitchen next to the dining, each
// attached bathroom off its own bedroom, an outer wall with a window for every bedroom, living room and kitchen.
// What is left is scored on how close rooms are to their ideal size and shape, on Vastu (when wanted) and on keeping
// bathrooms and the kitchen together for plumbing; the best come first.
// Rooms are sized, never squeezed: when an arrangement needs more room than the plot has it is dropped, and when none fits
// the least bad one is returned marked as not fitting, so the planner can show it with the reasons.
// Pure functions, no UI. Feet. Local frame: x across the frontage (left to right seen from the road), y from the road back.
import { ROOM_PRESETS, HABITABLE_MIN, houseMinimum, type PresetKey } from './rooms.ts';
import { sideContact, type Contact, type Rect, type Zone } from './walls.ts';

export type LayoutConfig = { extWall: number; intWall: number; door: number; bathDoor: number; mainDoor: number; bayW: number; bayLen: number };
export type LayoutInput = { bedrooms: number; bathrooms: number; levels: number; parking: boolean; utility?: boolean; balcony?: boolean; terraceStairs?: boolean; vastu?: boolean; openPlan?: boolean };
// A placed room in the local frame. attach: the bedroom an attached bathroom opens from. common: a bathroom reached only
// from a hall or passage. transit: people walk through it. entry: the main door opens into it.
export type LRoom = { name: string; kind: string; x: number; y: number; w: number; h: number; transit?: boolean; outdoor?: boolean; outside?: boolean; entry?: boolean; attach?: string; common?: boolean };
export type HouseCandidate = { id: number; title: string; floors: LRoom[][]; house: Rect; fits: boolean; score: number; problems: string[] };

// ---- Rooms and arrangement trees ----
type Spec = { name: string; key: PresetKey | null; kind: string; flex: number; transit?: boolean; entry?: boolean; attach?: string; common?: boolean; porch?: boolean; passage?: boolean; outdoor?: boolean; dress?: boolean; store?: boolean; combined?: boolean };
type Leaf = { t: 'leaf'; id: number; spec: Spec };
type Split = { t: 'x' | 'y'; kids: Node[] };
type Node = Leaf | Split;
let leafIds = 0;
const leaf = (spec: Spec): Leaf => ({ t: 'leaf', id: leafIds++, spec });
const split = (t: 'x' | 'y', kids: (Node | null | false | undefined)[]): Node | null => { const k = kids.filter((n): n is Node => !!n); return k.length === 0 ? null : k.length === 1 ? k[0] : { t, kids: k }; };

const S = {
  living: (combined: boolean, entry = true): Spec => ({ name: combined ? 'Living / dining' : 'Living room', key: 'living', kind: 'living', flex: 3, transit: true, entry, ...(combined ? { combined: true } : {}) }),
  dining: (): Spec => ({ name: 'Dining', key: 'dining', kind: 'living', flex: 2, transit: true }),
  kitchen: (): Spec => ({ name: 'Kitchen', key: 'kitchen', kind: 'kitchen', flex: 1 }),
  utility: (): Spec => ({ name: 'Utility', key: 'utility', kind: 'room', flex: 0 }),
  bed: (name: string, key: PresetKey): Spec => ({ name, key, kind: 'bed', flex: key === 'master' ? 2.5 : 2 }),
  bath: (name: string, attach?: string): Spec => ({ name, key: attach ? 'attachedBath' : 'commonBath', kind: 'bath', flex: 0, attach, common: !attach }),
  porch: (): Spec => ({ name: 'Car porch', key: 'parking', kind: 'parking', flex: 0, porch: true }),
  // The passage the main door opens into, with the kitchen or living room on one side of it and the bedrooms on the other.
  foyer: (): Spec => ({ name: 'Foyer', key: 'passage', kind: 'open', flex: 0.2, transit: true, passage: true, entry: true }),
  passage: (): Spec => ({ name: 'Passage', key: 'passage', kind: 'open', flex: 0, transit: true, passage: true }),
  stairs: (): Spec => ({ name: 'Stairs', key: 'stairs', kind: 'stairs', flex: 0, transit: true }),
  // A dressing area behind an attached bathroom, opening from the same bedroom: it takes the length a bathroom beside a
  // deep bedroom would otherwise stretch into.
  dress: (name: string, attach: string): Spec => ({ name, key: null, kind: 'room', flex: 0.5, attach, dress: true }),
  // A store behind a staircase that would otherwise run the whole depth of its row.
  store: (): Spec => ({ name: 'Store', key: null, kind: 'room', flex: 0.5, store: true }),
  // A small lobby off the passage with the attached bathroom beside it and the bedroom behind, on the outer wall.
  lobby: (): Spec => ({ name: 'Lobby', key: 'passage', kind: 'open', flex: 0, transit: true, passage: true }),
};
const DRESS = { w: 3, area: 0 };
const minOf = (s: Spec) => (s.dress || s.store ? DRESS : s.key ? houseMinimum(s.key) : HABITABLE_MIN);

// The rooms one floor needs: bedrooms (main first), each with its attached bathroom while bathrooms last, extra common ones.
function bedrooms(i: LayoutInput) {
  const beds = Math.min(4, Math.max(1, Math.round(i.bedrooms))), baths = Math.min(5, Math.max(1, Math.round(i.bathrooms)));
  const names = ['Main bedroom', 'Bedroom 2', 'Bedroom 3', 'Bedroom 4'].slice(0, beds);
  let n = 0;
  const units = names.map((name, k) => ({ bed: S.bed(name, k === 0 ? 'master' : 'children'), bath: k < baths ? S.bath(`Bath ${++n}`, name) : null }));
  const common: Spec[] = []; for (let k = beds; k < baths; k++) common.push(S.bath(`Bath ${++n}`));
  return { units, common };
}

// The choices that make one arrangement. Every combination is tried; each gets a stable id from its place in the list.
// kitchen: beside the dining or living on the outer side of the middle row, on its inner side, at the back beside the
// bedrooms (no dining), or in the front row beside the living room (small plots).
// stack: the small rooms of the middle row (common bathrooms, stairs) one behind another instead of side by side.
// lobby: (back row, bathroom not beside the bedroom) the bathroom and a lobby at the front of the pair, the bedroom behind.
// frontSolo: (rows, one bedroom) the bedroom in the front row beside the living room, the kitchen and dining behind: the main
// bedroom in the south-west on a south- or west-facing plot. Its bathroom is on the living room side, the bedroom at the corner.
// foyer (topo): the main door opens into a passage running the depth of the house, the bedrooms along one side of it and the kitchen at
// the front of the other, the living room behind. On a south- or west-facing plot that puts the main bedroom in the south-west, the
// kitchen in the south-east or north-west and the living room to the east or north. stack: the living room last, not in the middle.
type Opt = { topo: 'rows' | 'side' | 'foyer'; mirror: boolean; dining: boolean; passage: boolean; kitchen: 'outer' | 'inner' | 'back' | 'front'; frontSolo?: boolean; frontBed: boolean; pair: boolean; masterFirst: boolean; unitAcross: boolean; dress: boolean; stack: boolean; lobby: boolean; porchEnd: boolean };

function unitNode(bed: Spec, bath: Spec | null, bathFirst: boolean, across: boolean, dress: boolean, lobby = false): Node {
  // Beside the bedroom: a bathroom and a lobby to the passage, so that the bedroom itself keeps the outer wall.
  if (lobby && bath && across) return split('x', [leaf(bed), split('y', bathFirst ? [leaf(S.lobby()), leaf(bath)] : [leaf(bath), leaf(S.lobby())])])!;
  if (lobby && bath) return split('y', [split('x', bathFirst ? [leaf(S.lobby()), leaf(bath)] : [leaf(bath), leaf(S.lobby())]), leaf(bed)])!;
  // Beside the bedroom the bathroom shares its column with a dressing area, so it keeps a bathroom's size.
  const b = bath && (across && dress && bath.attach ? split('y', [leaf(bath), leaf(S.dress(bath.name.replace('Bath', 'Dress'), bath.attach))]) : leaf(bath));
  return split(across ? 'x' : 'y', b ? (bathFirst ? [b, leaf(bed)] : [leaf(bed), b]) : [leaf(bed)])!;
}

// The ground floor of one arrangement, as a guillotine tree (split across x or along y).
function groundTree(i: LayoutInput, o: Opt): Node | null {
  const { units, common } = bedrooms(i), ordered = o.masterFirst ? units : [...units.slice(1), units[0]];
  const stairs = i.levels > 1 || i.terraceStairs ? leaf(S.stairs()) : null;
  const kitchenCol = () => split('y', [leaf(S.kitchen()), i.utility && leaf(S.utility())]);
  if (o.topo === 'rows') {
    const front = (o.frontBed && ordered.length >= 2) || o.frontSolo ? ordered[ordered.length - 1] : null, back = front ? ordered.slice(0, -1) : ordered;
    // Front row: the car porch at one end, a front kitchen at the corner beside the living room.
    const frontRow = split('x', [i.parking && !o.porchEnd && leaf(S.porch()), o.kitchen === 'front' && kitchenCol(), leaf(S.living(!o.dining)), front && unitNode(front.bed, front.bath, !!o.frontSolo, true, o.dress), i.parking && o.porchEnd && leaf(S.porch())]);
    // Kitchen at the back corner beside the bedrooms (south-east or north-west for Vastu on many plots): with a dining room
    // it sits right behind the dining, which then takes the same side of the middle row.
    const kitchenBack = o.kitchen === 'back', inMiddle = o.kitchen === 'outer' || o.kitchen === 'inner';
    const small = [...common.map(leaf), stairs].filter((n): n is Leaf => !!n);
    const middleRest = o.stack && small.length ? [split('y', small)] : small;
    const middle = !inMiddle ? split('x', kitchenBack ? [...middleRest.reverse(), o.dining && leaf(S.dining())] : [o.dining && leaf(S.dining()), ...middleRest]) : split('x', o.dining ? (o.kitchen === 'outer' ? [kitchenCol(), leaf(S.dining()), ...middleRest] : [leaf(S.dining()), kitchenCol(), ...middleRest]) : (o.kitchen === 'outer' ? [kitchenCol(), ...middleRest] : [...middleRest, kitchenCol()]));
    // Bathrooms beside their bedrooms (neighbouring ones back to back, one plumbing wall, or each on the same side), or
    // behind them on the outer wall, which keeps each bedroom-and-bath pair as narrow as the bedroom.
    const backUnits: Node[] = back.map((u, k) => unitNode(u.bed, u.bath, o.pair ? k % 2 === 1 : false, o.unitAcross, o.dress, o.lobby));
    if (kitchenBack) backUnits.push(kitchenCol()!);
    return split('y', [frontRow, middle, o.passage && leaf(S.passage()), split('x', backUnits)]);
  }
  if (o.topo === 'foyer') {
    const beds = split('y', [i.parking && !o.porchEnd && leaf(S.porch()), ...ordered.map((u, k) => unitNode(u.bed, u.bath, o.pair ? k % 2 === 1 : false, o.unitAcross, false, o.lobby))]);
    const dining = o.dining && leaf(S.dining()), living = leaf(S.living(!o.dining, false)), rest = [stairs, common.length > 0 && split('x', common.map(leaf))];
    return split('x', [beds, leaf(S.foyer()), split('y', [i.parking && o.porchEnd && leaf(S.porch()), kitchenCol(), dining, ...(o.stack ? [...rest, living] : [living, ...rest])])]);
  }
  // Side column: the bedrooms one behind another along one side, opening onto a passage beside them; the living room at the
  // front of the other side, then dining and kitchen. A car porch takes the front of the bedroom side.
  const stack = split('y', ordered.map((u, k) => unitNode(u.bed, u.bath, o.pair ? k % 2 === 1 : false, o.unitAcross, o.dress)));
  const privSide = split('y', [i.parking && leaf(S.porch()), o.passage ? split('x', [stack, leaf(S.passage())]) : stack]);
  const pubSide = split('y', [leaf(S.living(!o.dining)), stairs, o.dining && leaf(S.dining()), split('x', [kitchenCol(), ...common.map(leaf)])]);
  return split('x', [privSide, pubSide]);
}

// Every arrangement, in a fixed order: the id of each is its place in the list and a saved project keeps the arrangement it
// picked by that id, so options added later come after all the earlier ones (the second pass).
function* options(i: LayoutInput): Generator<Opt> {
  yield* optionPass(i);
  if (Math.round(i.bedrooms) <= 1) yield* optionPass(i, true);
  if (i.vastu !== false) yield* foyerPass(i);
}
function* foyerPass(i: LayoutInput): Generator<Opt> {
  const several = Math.round(i.bedrooms) >= 2, b = [false, true], rest = i.levels > 1 || i.terraceStairs || i.bathrooms > i.bedrooms;
  for (const mirror of b) for (const dining of i.openPlan ? [false] : b) for (const pair of several ? b : [false]) for (const masterFirst of several ? b : [true]) for (const lobby of b) for (const porchEnd of i.parking ? b : [false]) for (const stack of rest ? b : [false])
    yield { topo: 'foyer', mirror, dining, passage: true, kitchen: 'front', frontBed: false, pair, masterFirst, unitAcross: lobby, dress: false, stack, lobby, porchEnd };
}
function* optionPass(i: LayoutInput, frontSolo = false): Generator<Opt> {
  const beds = Math.min(4, Math.max(1, Math.round(i.bedrooms))), b = [false, true];
  for (const topo of ['rows', 'side'] as const) for (const mirror of b) for (const dining of i.openPlan ? [false] : b) for (const passage of b) for (const kitchen of ['outer', 'inner', 'back', 'front'] as const)
    for (const frontBed of topo === 'rows' && beds >= 2 ? b : [false]) for (const pair of beds >= 2 ? b : [false]) for (const masterFirst of beds >= 2 ? b : [true]) for (const unitAcross of b) for (const dress of b) for (const lobby of topo === 'rows' && !unitAcross ? b : [false]) for (const porchEnd of topo === 'rows' && i.parking ? b : [false]) for (const stack of topo === 'rows' && (i.levels > 1 || i.terraceStairs || i.bathrooms > i.bedrooms) ? b : [false]) {
      if (kitchen === 'back' && (topo === 'side' || passage)) continue; // a passage would part the kitchen from the dining
      if (topo === 'side' && kitchen !== 'outer' && kitchen !== 'inner') continue;
      if (topo === 'side' && !passage && beds >= 2) continue; // stacked bedrooms each need the passage to reach them
      if (!unitAcross && topo === 'rows' && (dress || (pair && !lobby))) continue; // behind the bedroom: no dressing column
      if (dress && topo === 'side' && !unitAcross) continue;
      if (frontSolo && (topo !== 'rows' || passage || (kitchen !== 'back' && !dining))) continue; // nothing behind for a passage to serve
      yield { topo, mirror, dining, passage, kitchen, frontBed, pair, masterFirst, unitAcross, dress, stack, lobby, porchEnd, ...(frontSolo ? { frontSolo } : {}) };
    }
}

function describe(o: Opt): string {
  const side = (left: boolean) => (left !== o.mirror ? 'left' : 'right');
  const parts = o.topo === 'foyer' ? [`Bedrooms along the ${side(true)} side`, 'kitchen at the front', 'living room behind it'] : o.topo === 'rows'
    ? [o.kitchen === 'front' ? 'Living room and kitchen at the front' : 'Living room at the front', o.kitchen === 'back' ? 'kitchen at the back' : o.kitchen === 'front' ? (o.dining ? 'dining in the middle' : '') : o.dining ? 'kitchen and dining in the middle' : 'kitchen in the middle', o.passage ? 'bedrooms off a passage at the back' : 'bedrooms at the back', ...(o.frontBed || o.frontSolo ? ['one bedroom beside the living room'] : [])]
    : [`Bedrooms along the ${side(true)} side`, 'living room at the front', o.dining ? 'dining and kitchen behind it' : 'kitchen behind it'];
  if (o.topo === 'rows' && !o.unitAcross) parts.push(o.lobby ? 'each bedroom through a lobby beside its bathroom' : 'bathrooms behind the bedrooms');
  if (o.dress) parts.push('dressing beside the bathrooms');
  if (o.stack) parts.push('small rooms stacked');
  return parts.filter(Boolean).join(', ');
}

// ---- Sizing: minimum, wanted and largest length of a tree along x or y, then sharing the available length out ----
type Axis = 'x' | 'y';
type Bump = Map<number, { x?: number; y?: number }>;
function leafRange(s: Spec, a: Axis, cfg: LayoutConfig, bump: Bump, id: number) {
  const ti = cfg.intWall;
  let lo: number, want: number, hi: number;
  // A car porch at least 10 ft across: a car with its doors open, and the width of the car gate in front of it.
  if (s.porch) { lo = a === 'x' ? cfg.bayW + 1 : cfg.bayLen; want = a === 'x' ? 10.5 : 16; hi = a === 'x' ? 12.5 : 18; }
  else if (s.passage) { lo = s.entry ? cfg.mainDoor + 1.5 : ROOM_PRESETS.passage.min.w + ti; want = lo; hi = lo + 0.75; }
  else if (s.dress || s.store) { lo = DRESS.w + ti; want = 4.5 + ti; hi = 7 + ti; }
  else {
    const p = s.key ? ROOM_PRESETS[s.key] : null, min = p ? p.min : HABITABLE_MIN;
    lo = min.w + ti;
    // A living room that is also the dining room wants the room of both (its ideal area half as much again).
    want = p ? Math.sqrt(p.ideal.w * p.ideal.l * (s.combined ? 1.5 : 1)) + ti : lo + 2;
    hi = p ? p.max.l + ti : want + 4;
  }
  const b = bump.get(id)?.[a];
  if (b !== undefined && b > lo) { lo = b; want = Math.max(want, lo); hi = Math.max(hi, lo); }
  return { lo, want, hi, flex: s.flex };
}
type Range = { lo: number; want: number; hi: number; flex: number };
// Within one sizing pass the ranges do not change, so they are kept (place asks for them at every level of the tree).
let memo: { x: Map<Node, Range>; y: Map<Node, Range> } | null = null;
function range(n: Node, a: Axis, cfg: LayoutConfig, bump: Bump): Range {
  const hit = memo?.[a].get(n); if (hit) return hit;
  const r = rangeOf(n, a, cfg, bump);
  memo?.[a].set(n, r);
  return r;
}
function rangeOf(n: Node, a: Axis, cfg: LayoutConfig, bump: Bump): Range {
  if (n.t === 'leaf') return leafRange(n.spec, a, cfg, bump, n.id);
  const rs = n.kids.map(k => range(k, a, cfg, bump));
  if (n.t === a) return { lo: rs.reduce((s, r) => s + r.lo, 0), want: rs.reduce((s, r) => s + r.want, 0), hi: rs.reduce((s, r) => s + r.hi, 0), flex: rs.reduce((s, r) => s + r.flex, 0) };
  return { lo: Math.max(...rs.map(r => r.lo)), want: Math.max(...rs.map(r => r.want)), hi: Math.max(...rs.map(r => r.hi)), flex: Math.max(...rs.map(r => r.flex)) };
}
// Shares length L out: everyone gets their minimum, then up to what they want, then up to their largest, then the rest by flex.
// When even the minimums do not fit, the shares are scaled down so the arrangement can still be drawn, and over is set.
function share(L: number, rs: Range[]): { sizes: number[]; over: boolean } {
  const lo = rs.reduce((s, r) => s + r.lo, 0);
  if (lo > L + 1e-9) return { sizes: rs.map(r => r.lo * L / lo), over: true };
  const size = rs.map(r => r.lo);
  let slack = L - lo;
  for (const target of [rs.map(r => r.want), rs.map(r => r.hi)]) {
    const need = size.map((s, k) => Math.max(0, target[k] - s)), tot = need.reduce((a, b) => a + b, 0);
    if (tot <= 0 || slack <= 0) continue;
    const take = Math.min(slack, tot);
    need.forEach((n, k) => { size[k] += n * take / tot; }); slack -= take;
  }
  if (slack > 1e-9) { const w = rs.map(r => r.flex), tw = w.reduce((a, b) => a + b, 0); size.forEach((_, k) => { size[k] += slack * (tw ? w[k] / tw : 1 / rs.length); }); }
  return { sizes: size, over: false };
}
type Placed = { id: number; spec: Spec; r: Rect; axis: Axis };
// A staircase given far more length than it can use (its row is deep, or its column wide) keeps what it
// can use and the rest becomes a store behind it: the store under the stairs.
const CARVE = new Set<PresetKey>(['stairs']);
function place(n: Node, r: Rect, cfg: LayoutConfig, bump: Bump, out: Placed[], axis: Axis = 'x'): boolean {
  if (n.t === 'leaf') {
    const s = n.spec;
    if (s.key && CARVE.has(s.key)) for (const a of ['y', 'x'] as const) {
      const len = a === 'x' ? r.w : r.h, keep = leafRange(s, a, cfg, bump, n.id).hi, rest = len - keep;
      if (rest < DRESS.w + cfg.intWall + 0.5) continue;
      const own = a === 'x' ? { ...r, w: keep } : { ...r, h: keep }, store = a === 'x' ? { ...r, x: r.x + keep, w: rest } : { ...r, y: r.y + keep, h: rest };
      out.push({ id: n.id, spec: s, r: own, axis }, { id: -1 - n.id, spec: S.store(), r: store, axis: a });
      return true;
    }
    out.push({ id: n.id, spec: s, r, axis }); return true;
  }
  const a = n.t, rs = n.kids.map(k => range(k, a, cfg, bump)), { sizes, over } = share(a === 'x' ? r.w : r.h, rs);
  let at = a === 'x' ? r.x : r.y, ok = !over;
  n.kids.forEach((k, j) => { const sub = a === 'x' ? { x: at, y: r.y, w: sizes[j], h: r.h } : { x: r.x, y: at, w: r.w, h: sizes[j] }; at += sizes[j]; ok = place(k, sub, cfg, bump, out, a) && ok; });
  return ok;
}

// ---- Exact clear sizes and the hard rules ----
const walledSpec = (s: Spec) => !s.porch && !s.outdoor;
// How each side of a room meets the others (outer wall, inner wall, or mostly outer), by the same rule as the editor.
// Kept per list of placed rooms (a list is never changed once its rooms are placed).
const contactCache = new WeakMap<Placed[], { rects: (Rect & { kind: string; outdoor?: boolean })[]; at: Map<Placed, number>; got: Map<Placed, Record<'N' | 'E' | 'S' | 'W', Contact>> }>();
function contacts(p: Placed, all: Placed[]) {
  let c = contactCache.get(all);
  if (!c) { c = { rects: all.map(q => ({ ...q.r, kind: q.spec.kind, outdoor: q.spec.outdoor || q.spec.porch })), at: new Map(all.map((q, k) => [q, k])), got: new Map() }; contactCache.set(all, c); }
  let r = c.got.get(p);
  if (!r) { const k = c.at.get(p); r = sideContact(k === undefined ? p.r : c.rects[k], c.rects); c.got.set(p, r); }
  return r;
}
function inner(p: Placed, all: Placed[], cfg: LayoutConfig): Rect {
  if (!walledSpec(p.spec)) return p.r;
  const c = contacts(p, all), cut = (x: Contact) => x === 'outer' ? cfg.extWall : x === 'partial' ? cfg.extWall / 2 : cfg.intWall / 2;
  return { x: p.r.x + cut(c.W), y: p.r.y + cut(c.N), w: Math.max(0, p.r.w - cut(c.W) - cut(c.E)), h: Math.max(0, p.r.h - cut(c.N) - cut(c.S)) };
}
const sharedLen = (a: Rect, b: Rect) => {
  const t = 1e-5;
  if (Math.abs(a.x + a.w - b.x) < t || Math.abs(b.x + b.w - a.x) < t) return Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  if (Math.abs(a.y + a.h - b.y) < t || Math.abs(b.y + b.h - a.y) < t) return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  return 0;
};

// Sizes every room; where one is below its minimum, asks for more and sizes again. A room short of area grows along its
// row (mode 'along'), across it ('cross'), or both ways ('both'); the next mode is tried only when one leaves a room short.
type Sized = { placed: Placed[]; over: boolean; small: string[] };
function sizeTree(tree: Node, house: Rect, cfg: LayoutConfig): Sized {
  let first: Sized | null = null;
  for (const mode of ['along', 'cross', 'both'] as const) {
    const r = sizeOnce(tree, house, cfg, mode);
    if (!r.over && !r.small.length) return r;
    first ??= r;
  }
  return first!;
}
function sizeOnce(tree: Node, house: Rect, cfg: LayoutConfig, mode: 'along' | 'cross' | 'both'): Sized {
  const bump: Bump = new Map();
  let placed: Placed[] = [], over = false, small: string[] = [];
  for (let pass = 0; pass < 8; pass++) {
    placed = []; memo = { x: new Map(), y: new Map() };
    try { over = !place(tree, house, cfg, bump, placed); } finally { memo = null; }
    small = [];
    let grew = false;
    for (const p of placed) {
      const s = p.spec;
      if (s.porch) {
        if (p.r.w < cfg.bayW + 0.5 - 1e-6 || p.r.h < cfg.bayLen - 1e-6) small.push(`${s.name} is ${r1(p.r.w)} × ${r1(p.r.h)} ft; a car needs ${cfg.bayW + 0.5} × ${cfg.bayLen} ft.`);
        continue;
      }
      const c = inner(p, placed, cfg), min = minOf(s);
      const want = (a: Axis, clear: number) => { const cur = a === 'x' ? p.r.w : p.r.h, have = a === 'x' ? c.w : c.h; const b = bump.get(p.id) || {}; b[a] = Math.max(b[a] ?? 0, cur + (clear - have) + 0.01); bump.set(p.id, b); grew = true; };
      if (s.passage) { const narrow: Axis = s.name === 'Lobby' ? 'x' : p.axis; if ((narrow === 'x' ? c.w : c.h) < min.w - 1e-6) { want(narrow, min.w); small.push(`${s.name} is narrower than ${r1(min.w)} ft.`); } continue; }
      let bad = false;
      if (c.w < min.w - 1e-6) { want('x', min.w); bad = true; }
      if (c.h < min.w - 1e-6) { want('y', min.w); bad = true; }
      if (!bad && min.area && c.w * c.h < min.area - 1e-6) {
        const a = mode === 'cross' ? (p.axis === 'x' ? 'y' : 'x') : p.axis, other = a === 'x' ? c.h : c.w;
        if (mode === 'both') { const f = Math.sqrt(min.area / Math.max(0.01, c.w * c.h)); want('x', c.w * f); want('y', c.h * f); }
        else want(a, min.area / Math.max(0.1, other));
        bad = true;
      }
      if (bad) small.push(`${s.name} cannot reach its smallest usable size here.`);
    }
    if (!grew || over) break;
  }
  return { placed, over, small };
}

// The hard rules beyond size: doors, kitchen beside dining, windows. Returns what is broken.
function rules(placed: Placed[], cfg: LayoutConfig, entryOnFront: boolean): string[] {
  const out: string[] = [], by = (pred: (s: Spec) => boolean) => placed.filter(p => pred(p.spec));
  const doorOK = (a: Placed, b: Placed, w: number) => sharedLen(a.r, b.r) >= w + 0.5 - 1e-6;
  const entry = placed.find(p => p.spec.entry) || placed.find(p => p.spec.transit && p.spec.kind === 'living');
  if (!entry) return ['There is no room for the main door.'];
  if (entryOnFront && !(entry.r.y < 1e-6 && entry.r.w >= cfg.mainDoor + 0.5 - 1e-6)) out.push(`The ${entry.spec.name.toLowerCase()} is not on the road side for the main door.`);
  // Halls and passages people walk through, connected from the entry by door-wide openings.
  const transit = by(s => !!s.transit), reached = new Set([entry.id]), queue = [entry];
  while (queue.length) { const cur = queue.shift()!; for (const t of transit) if (!reached.has(t.id) && doorOK(cur, t, cfg.door)) { reached.add(t.id); queue.push(t); } }
  const halls = transit.filter(t => reached.has(t.id));
  for (const t of transit) if (!reached.has(t.id)) out.push(`${t.spec.name} cannot be reached from the entrance.`);
  for (const p of placed) {
    const s = p.spec;
    if (s.transit || s.porch) continue;
    const fromHall = (w: number) => halls.some(h => doorOK(h, p, w));
    if (s.kind === 'bed' && !fromHall(cfg.door)) out.push(`${s.name} has no door to a hall or passage.`);
    if (s.dress) { const bed = placed.find(q => q.spec.name === s.attach); if (!bed || !doorOK(bed, p, cfg.bathDoor)) out.push(`${s.name} is not next to ${s.attach!.toLowerCase()}.`); continue; }
    if (s.kind === 'bath' && s.attach) { const bed = placed.find(q => q.spec.name === s.attach); if (!bed || !doorOK(bed, p, cfg.bathDoor)) out.push(`${s.name} is not next to ${s.attach.toLowerCase()}.`); }
    if (s.kind === 'bath' && !s.attach && !fromHall(cfg.bathDoor)) out.push(`${s.name} has no door to a hall or passage.`);
    if (s.kind === 'kitchen' && !fromHall(cfg.door)) out.push('The kitchen has no door to the dining or living room.');
    if (s.store && !fromHall(cfg.bathDoor)) out.push('The store has no door to a hall.');
    if (s.key === 'utility' && !placed.some(q => q.spec.kind === 'kitchen' && doorOK(q, p, cfg.bathDoor))) out.push('The utility room is not next to the kitchen.');
  }
  // Small rooms keep a small room's shape: a bathroom, utility, store or dressing area no longer than its preset
  // allows (plus 1.5 ft), never a strip running the width of the house.
  for (const p of placed) {
    const s = p.spec, maxL = s.dress ? 8 : s.store ? 12 : s.key === 'attachedBath' || s.key === 'commonBath' || s.key === 'utility' || s.key === 'stairs' ? ROOM_PRESETS[s.key].max.l : 0;
    if (maxL && Math.max(p.r.w, p.r.h) > maxL + 1.5 + cfg.extWall) out.push(`${s.name} would be a long strip (${r1(Math.max(p.r.w, p.r.h))} ft).`);
  }
  const kitchen = placed.find(p => p.spec.kind === 'kitchen'), dining = placed.find(p => p.spec.key === 'dining');
  if (kitchen && dining && sharedLen(kitchen.r, dining.r) < 3 - 1e-6) out.push('The kitchen is not next to the dining room.');
  // Light and air: bedrooms, the living room and the kitchen need an outer wall long enough for a window.
  for (const p of placed) {
    const s = p.spec, need = s.key ? ROOM_PRESETS[s.key].window : 'none';
    if (need !== 'full' || s.key === 'dining') continue;
    const c = contacts(p, placed), sides: [Contact, number][] = [[c.N, p.r.w], [c.S, p.r.w], [c.W, p.r.h], [c.E, p.r.h]];
    if (!sides.some(([k, len]) => k !== 'shared' && len - 2 * cfg.extWall >= 3)) out.push(`${s.name} has no outer wall for a window.`);
  }
  return out;
}

// ---- Scoring (lower is better) ----
type Ctx = { cfg: LayoutConfig; vastu: boolean; zoneOf: (r: Rect, house: Rect) => Zone; doorZone: (x: number, house: Rect) => { good: boolean; bad: boolean } };
function score(placed: Placed[], house: Rect, ctx: Ctx): number {
  let sc = 0;
  for (const p of placed) {
    const s = p.spec;
    if (s.porch || s.passage) continue;
    const c = inner(p, placed, ctx.cfg), pre = s.key ? ROOM_PRESETS[s.key] : null;
    if (!pre) continue;
    const big = s.combined ? 1.5 : 1, area = c.w * c.h, ideal = pre.ideal.w * (pre.ideal.l || pre.ideal.w) * big, maxA = pre.max.w * (pre.max.l || pre.max.w) * big, wt = s.kind === 'bed' || s.kind === 'living' ? 2 : 1;
    sc += wt * ((area - ideal) / ideal) ** 2 * (area < ideal ? 3 : 1);
    if (area > maxA) sc += 4 * ((area - maxA) / maxA) ** 2 + 1;
    const ratio = Math.max(c.w, c.h) / Math.max(0.1, Math.min(c.w, c.h)), okRatio = s.kind === 'bath' ? 2.2 : s.kind === 'stairs' ? 2.4 : s.key === 'utility' ? 3 : 1.7;
    if (ratio > okRatio) sc += (ratio - okRatio) * 6 * wt;
    if (Math.max(c.w, c.h) > pre.max.l + 1e-6) sc += 1;
    // Vastu: each room in its preferred zone, bathrooms never in the north-east, centre or south-west.
    if (ctx.vastu && pre.vastu.length) {
      // The main rules (kitchen, main bedroom, entrance) weigh most, as buyers ask about them first.
      const z = ctx.zoneOf(p.r, house), at = pre.vastu.indexOf(z), w = s.kind === 'kitchen' ? 6 : s.key === 'master' ? 4 : s.kind === 'bath' || s.kind === 'stairs' ? 2 : 0.5;
      sc += w * (at === 0 ? 0 : at > 0 ? 0.5 : 1.5);
      if (s.kind === 'bath' && (z === 'NE' || z === 'C' || z === 'SW')) sc += 4;
    }
  }
  // Plumbing: a bathroom or kitchen with no other wet room beside it needs its own drain run.
  const wet = placed.filter(p => p.spec.kind === 'bath' || p.spec.kind === 'kitchen' || p.spec.key === 'utility');
  for (const p of wet) if (!wet.some(q => q !== p && sharedLen(p.r, q.r) > 1)) sc += 0.6;
  // A dining room with no outer wall is dark.
  const dining = placed.find(p => p.spec.key === 'dining');
  if (dining) { const c = contacts(dining, placed); if (![c.N, c.S, c.W, c.E].some(k => k !== 'shared')) sc += 1; }
  // Vastu: the centre ninth (Brahmasthan) kept free of the kitchen, bathrooms and stairs.
  if (ctx.vastu) {
    const c = { x: house.x + house.w / 3, y: house.y + house.h / 3, w: house.w / 3, h: house.h / 3 };
    const ov = (r: Rect) => Math.max(0, Math.min(r.x + r.w, c.x + c.w) - Math.max(r.x, c.x)) * Math.max(0, Math.min(r.y + r.h, c.y + c.h) - Math.max(r.y, c.y));
    const heavy = placed.filter(p => p.spec.kind === 'kitchen' || p.spec.kind === 'bath' || p.spec.kind === 'stairs').reduce((n, p) => n + ov(p.r), 0) / (c.w * c.h);
    sc += heavy <= 0.1 ? 0 : heavy <= 0.25 ? 2 : 6;
  }
  if (ctx.vastu) { const e = placed.find(p => p.spec.entry); if (e) { const d = ctx.doorZone(e.r.x + e.r.w / 2, house); sc += d.good ? 0 : d.bad ? 6 : 2; } }
  return sc;
}

// ---- Upper floors: the same walls as the ground floor (so walls and columns stand on each other), rooms given new uses ----
function upperFloor(ground: Placed[], cfg: LayoutConfig, i: LayoutInput): { placed: Placed[]; problems: string[] } {
  const out: Placed[] = [];
  for (const p of ground) {
    const s = p.spec, keep = (spec: Partial<Spec>) => out.push({ ...p, spec: { ...s, ...spec } });
    if (s.porch) { out.push({ ...p, spec: { name: 'Open terrace', key: null, kind: 'garden', flex: 0, outdoor: true } }); continue; }
    if (s.passage && s.entry) { keep({ name: 'Passage' }); continue; }
    if (s.key === 'living' && !s.entry) {
      // A living room at the back has its balcony there.
      const end = Math.max(...ground.map(q => q.r.y + q.r.h)), at = p.r.y + p.r.h;
      if (i.balcony !== false && at > end - 1e-6 && p.r.h >= 4.5 + cfg.extWall + cfg.intWall + Math.max(ROOM_PRESETS.living.min.w, ROOM_PRESETS.living.min.area / Math.max(1, p.r.w - cfg.extWall - cfg.intWall))) out.push({ ...p, r: { ...p.r, y: at - 4.5, h: 4.5 }, spec: { name: 'Balcony', key: 'balcony', kind: 'room', flex: 0, outdoor: true, attach: 'Family lounge' } }, { ...p, r: { ...p.r, h: p.r.h - 4.5 }, spec: { ...s, name: 'Family lounge' } });
      else keep({ name: 'Family lounge' });
      continue;
    }
    if (s.entry) {
      // The front of the family lounge becomes a balcony when the lounge stays a usable size.
      if (i.balcony !== false && p.r.y < 1e-6 && p.r.h >= 4.5 + ROOM_PRESETS.living.min.w + cfg.extWall + cfg.intWall) {
        out.push({ ...p, r: { ...p.r, h: 4.5 }, spec: { name: 'Balcony', key: 'balcony', kind: 'room', flex: 0, outdoor: true, attach: 'Family lounge' } });
        out.push({ ...p, r: { ...p.r, y: p.r.y + 4.5, h: p.r.h - 4.5 }, spec: { ...s, name: 'Family lounge', entry: true } });
      } else keep({ name: 'Family lounge' });
      continue;
    }
    if (s.key === 'dining') { keep({ name: 'Lounge' }); continue; }
    if (s.kind === 'kitchen' || s.key === 'utility') { keep({ name: s.kind === 'kitchen' ? 'Study' : 'Store', key: null, kind: 'room', transit: false }); continue; }
    keep({});
  }
  // The lounge over the dining room needs an outer wall for a window; one boxed in by other rooms is an upper lobby (the
  // landing hall the bedrooms open from), not a room to sit in. Worked out on a copy, so the list's contact cache stays clean.
  const snapshot = [...out];
  for (const p of out) if (p.spec.name === 'Lounge') {
    const c = contacts(p, snapshot), sides: [Contact, number][] = [[c.N, p.r.w], [c.S, p.r.w], [c.W, p.r.h], [c.E, p.r.h]];
    if (!sides.some(([k, len]) => k !== 'shared' && len - 2 * cfg.extWall >= 3)) p.spec = { ...p.spec, name: 'Upper lobby', key: null, kind: 'open', transit: true };
  }
  // A study too small to live in becomes a store.
  for (const p of out) if (p.spec.name === 'Study') { const c = inner(p, out, cfg); if (Math.min(c.w, c.h) < HABITABLE_MIN.w || c.w * c.h < HABITABLE_MIN.area) p.spec = { ...p.spec, name: 'Store' }; }
  const problems = out.filter(p => p.spec.key === 'living' || p.spec.key === 'balcony').flatMap(p => { const c = inner(p, out, cfg), m = houseMinimum(p.spec.key!); return Math.min(c.w, c.h) < m.w - 1e-6 || c.w * c.h < m.area - 1e-6 ? [`${p.spec.name} upstairs is too small.`] : []; });
  return { placed: out, problems: [...problems, ...rules(out, cfg, false)] };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const toL = (p: Placed, W: number, mirror: boolean, x0: number): LRoom => ({
  name: p.spec.name, kind: p.spec.kind, x: mirror ? x0 + (W - (p.r.x - x0) - p.r.w) : p.r.x, y: p.r.y, w: p.r.w, h: p.r.h,
  ...(p.spec.transit ? { transit: true } : {}), ...(p.spec.entry ? { entry: true } : {}), ...(p.spec.attach ? { attach: p.spec.attach } : {}), ...(p.spec.common ? { common: true } : {}), ...(p.spec.outdoor ? { outdoor: true } : {}),
});

// Every arrangement for this plot, best first: those that fit, then the rest (least broken first).
// W × D: the buildable area in the local frame. zoneOf and doorZone answer Vastu questions in compass terms.
const cache = new Map<string, HouseCandidate[]>();
export function houseCandidates(i: LayoutInput, cfg: LayoutConfig, W: number, D: number, zoneOf: Ctx['zoneOf'], doorZone: Ctx['doorZone'], tag = ''): HouseCandidate[] {
  const key = JSON.stringify([i, cfg, r1(W * 100), r1(D * 100), tag]);
  const hit = cache.get(key); if (hit) return hit;
  const ctx: Ctx = { cfg, vastu: i.vastu !== false, zoneOf, doorZone }, sizedCache = new Map<string, Sized>();
  // One arrangement with the house Wb × Db (at the road edge; on the mirrored side when narrower than the plot).
  const build = (o: Opt, id: number, Wb: number, Db: number): HouseCandidate => {
    // Sizes depend only on the room tree and the house size: an arrangement and its mirror image, and the many options
    // that build the same tree, are sized once.
    leafIds = 0;
    const tree = groundTree(i, o)!, sk = JSON.stringify(tree) + '|' + Wb + '|' + Db;
    let sized = sizedCache.get(sk);
    if (!sized) { sized = sizeTree(tree, { x: 0, y: 0, w: Wb, h: Db }, cfg); sizedCache.set(sk, sized); }
    const { placed, over, small } = sized, x0 = Wb < W && o.mirror ? W - Wb : 0, house = { x: x0, y: 0, w: Wb, h: Db };
    // Mirror within the house and move it into place, then check and score in the final position.
    const mir = placed.map(p => ({ ...p, r: { ...p.r, x: x0 + (o.mirror ? Wb - p.r.x - p.r.w : p.r.x) } }));
    const broken = [...(over ? ['The rooms need more width or depth than the plot has.'] : []), ...small, ...rules(mir, cfg, true)];
    const floors: LRoom[][] = [mir.map(p => toL(p, Wb, false, x0))];
    for (let level = 1; level < Math.max(1, Math.round(i.levels)); level++) { const up = upperFloor(mir, cfg, i); floors.push(up.placed.map(p => toL(p, Wb, false, x0))); broken.push(...up.problems.map(m => `Floor ${level}: ${m}`)); }
    // Garden on the ground floor: behind the house, and at the side it leaves free.
    if (D - Db > 1e-6) floors[0].push({ name: 'Back lawn', kind: 'garden', x: 0, y: Db, w: W, h: D - Db, outdoor: true, outside: true });
    if (W - Wb > 1e-6) floors[0].push({ name: 'Side lawn', kind: 'garden', x: x0 > 0 ? 0 : Wb, y: 0, w: W - Wb, h: Db, outdoor: true, outside: true });
    return { id, title: describe(o), floors, house, fits: broken.length === 0, score: broken.length ? 1000 + broken.length * 10 + (over ? 100 : 0) : score(mir, house, ctx), problems: broken };
  };
  // First every arrangement on the whole buildable area, or (on a plot much larger than its rooms want) at most 30% past
  // what they want, the rest left as lawn.
  const cap = (full: number, r: Range) => { const c = Math.max(r.lo, r.want * 1.3); return full - c >= 4 ? c : full; };
  const snug = (full: number, r: Range) => { const c = Math.max(r.lo, r.want); return full - c >= 4 ? c : full; };
  const opts: Opt[] = [], out: HouseCandidate[] = [];
  let id = -1;
  // An arrangement whose smallest room sizes already add up to more than the plot (plus the outer walls the size ranges
  // leave out) cannot fit: it is only built when nothing else is left to show.
  const hopeless: number[] = [], slack = 2 * cfg.extWall;
  for (const o of options(i)) {
    id++; opts[id] = o; leafIds = 0;
    const t = groundTree(i, o);
    if (!t) continue;
    const rx = range(t, 'x', cfg, new Map()), ry = range(t, 'y', cfg, new Map());
    if (rx.lo > W + slack || ry.lo > D + slack) { hopeless.push(id); continue; }
    // One that breaks a rule at that size (a bathroom stretched into a strip beside a deep room) is tried once more near the
    // size its rooms want.
    let c = build(o, id, cap(W, rx), cap(D, ry));
    if (!c.fits && c.problems.every(m => m.includes('long strip'))) { const Wb = snug(W, rx), Db = snug(D, ry); if (Wb !== c.house.w || Db !== c.house.h) { const c2 = build(o, id, Wb, Db); if (c2.fits || c2.score < c.score) c = c2; } }
    out.push(c);
  }
  if (!out.length) for (const k of hopeless.slice(0, 24)) out.push(build(opts[k], k, W, D)); // enough to show why it does not fit
  const order = (x: HouseCandidate, y: HouseCandidate) => Number(y.fits) - Number(x.fits) || x.score - y.score || x.id - y.id;
  out.sort(order);
  // Then the best that fit also at compact sizes near what their rooms want, the rest of the plot left as lawn behind and
  // beside the house (at least 4 ft, never at the road). Rooms then stay near their ideal size instead of growing into the slack.
  for (let k = 0; k < Math.min(12, out.length) && out[k].fits; k++) {
    const o = opts[out[k].id]; leafIds = 0;
    const t = groundTree(i, o)!, rx = range(t, 'x', cfg, new Map()), ry = range(t, 'y', cfg, new Map());
    const sizes = (full: number, r: Range) => [full, ...[1, 1.15, 1.3].map(f => Math.max(r.lo, r.want * f)).filter(c => full - c >= 4)];
    for (const Wb of sizes(W, rx)) for (const Db of sizes(D, ry)) {
      if (Wb === out[k].house.w && Db === out[k].house.h) continue;
      const c = build(o, out[k].id, Wb, Db);
      if (c.fits && c.score < out[k].score - 1e-9) out[k] = c;
    }
  }
  out.sort(order);
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}
