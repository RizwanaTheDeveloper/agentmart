// Mouse, touch, pinch, wheel and keyboard handling of the Planner Studio canvas.
// A drag works on a copy of the floor taken when it began and is one undo step.
import { dist, type DocFloor, type Pt } from '../../buyer/src/planner/model.ts';
import { addDim, addItem, addLabel, addOpening, addRoom, addWall, carried, clone, copy, entity, hitTest, inRect, paste, remove, resizeItem, resizeRoom, rotateItems, rotationToward, slideOpening, snapItemToWall, snapPoint, translate, type Handle } from './ops.ts';
import { handles } from './render.ts';
import { floor, toWorld, zoomAt, type Studio, type Tool } from './state.ts';

export type App = {
  st: Studio; canvas: HTMLCanvasElement;
  redraw(): void; // repaint only
  changed(): void; // the document changed: repaint, refresh the panel, tell the app
  selectionChanged(): void; // repaint and refresh the panel
  edit(fn: () => void): void; // one undoable change
  setTool(t: Tool): void; toast(message: string): void; askText(title: string, value?: string): Promise<string | null>;
  undo(): void; redo(): void;
  setMode(m: '2d' | '3d'): void; update3d(): void; camera3d(view: 'corner' | 'top'): void;
};

type Gesture =
  | { kind: 'pan'; x: number; y: number; ox: number; oy: number; tapClear?: boolean } // tapClear: a tap on empty space clears the selection
  | { kind: 'pinch'; ids: [number, number]; d: number; mid: Pt; view: { s: number; ox: number; oy: number } }
  | { kind: 'move'; start: Pt; ref: Pt; orig: DocFloor; ids: Set<string>; before: string; moved: boolean; slide: string | null }
  | { kind: 'resize'; orig: DocFloor; id: string; h: Handle; before: string; moved: boolean }
  | { kind: 'wallEnd'; orig: DocFloor; id: string; end: 'a' | 'b'; before: string; moved: boolean }
  | { kind: 'item'; orig: DocFloor; id: string; h: string; before: string; moved: boolean } // turning or resizing a piece
  | { kind: 'rect' } | { kind: 'marquee'; base: Set<string> }
  | { kind: 'tap'; x: number; y: number; moved: boolean };

const ORTHO = 10 * Math.PI / 180;
// Straightens a line from `from` to `p` to horizontal or vertical when it is within 10°.
function ortho(from: Pt, p: Pt): Pt {
  const a = Math.abs(Math.atan2(p.y - from.y, p.x - from.x));
  if (a < ORTHO || Math.PI - a < ORTHO) return { x: p.x, y: from.y };
  if (Math.abs(a - Math.PI / 2) < ORTHO) return { x: from.x, y: p.y };
  return p;
}

export function attachInput(app: App) {
  const { st, canvas } = app, pointers = new Map<number, Pt>();
  let g: Gesture | null = null, selBefore = new Set<string>(), spaceDown = false, lastTap = { t: 0, x: 0, y: 0 };
  const local = (e: { clientX: number; clientY: number }) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const tolFor = (e: PointerEvent) => (e.pointerType === 'touch' ? 16 : 8) / st.view.s;
  const snap = (p: Pt, e: PointerEvent, skip?: Set<string>) => { const r = snapPoint(st.doc, floor(st), p, tolFor(e), st.snap && !e.altKey, skip); st.snapAt = r.vertex ? r.p : null; return r.p; };
  const setFloor = (f: DocFloor) => { st.doc.floors[st.fi] = f; };
  const json = () => JSON.stringify(st.doc);
  const finishDrag = (before: string, moved: boolean) => { if (moved) { st.history.record(before); app.changed(); } else app.redraw(); };

  // Cancels a drag in progress, putting the floor back (used when a second finger lands).
  function cancel() {
    if (g && (g.kind === 'move' || g.kind === 'resize' || g.kind === 'wallEnd' || g.kind === 'item') && g.moved) setFloor(clone(g.orig));
    if (g?.kind === 'rect' || g?.kind === 'marquee') st.draft = null;
    g = null; st.snapAt = null;
  }

  // Follows the first two fingers down, starting from what is on screen now.
  function startPinch() {
    const [[i, a], [j, b]] = [...pointers];
    g = { kind: 'pinch', ids: [i, j], d: Math.max(1, dist(a, b)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: { ...st.view } };
  }
  // A finger left during a pinch: go on with the two that are down, or pan with the one.
  function fingerLeft() {
    if (pointers.size >= 2) { startPinch(); return; }
    const left = [...pointers.values()][0];
    g = left ? { kind: 'pan', x: left.x, y: left.y, ox: st.view.ox, oy: st.view.oy } : null;
  }
  // The system took a finger away (a notification, the palm) without lifting it.
  function lost(id: number) {
    if (!pointers.delete(id)) return;
    if (g?.kind === 'pinch') fingerLeft(); else cancel();
    app.redraw();
  }

  function down(e: PointerEvent) {
    // The first finger of a new touch: any still listed was lifted without the page being told.
    if (e.pointerType === 'touch' && e.isPrimary && pointers.size) { pointers.clear(); cancel(); }
    canvas.setPointerCapture(e.pointerId);
    const s = local(e); pointers.set(e.pointerId, s);
    if (pointers.size === 1) selBefore = new Set(st.sel);
    if (pointers.size === 2) {
      cancel(); startPinch();
      // The first finger may have picked what it landed on: a pinch only zooms, so put the selection back.
      if (selBefore.size !== st.sel.size || [...selBefore].some(id => !st.sel.has(id))) { st.sel = selBefore; app.selectionChanged(); } else app.redraw();
      return;
    }
    if (pointers.size > 2) return;
    if (e.button === 1 || e.button === 2 || spaceDown) { g = { kind: 'pan', x: s.x, y: s.y, ox: st.view.ox, oy: st.view.oy }; return; }
    const p = toWorld(st, s.x, s.y), f = floor(st);
    if (st.tool === 'select') {
      // A handle of the selected room or wall first.
      const hd = handles(st, f).find(h => dist(h.p, p) <= tolFor(e) * 1.4);
      if (hd) {
        const id = [...st.sel][0];
        if (id.startsWith('f_')) { g = { kind: 'item', orig: clone(f), id, h: hd.h, before: json(), moved: false }; return; }
        g = id.startsWith('w_') ? { kind: 'wallEnd', orig: clone(f), id, end: hd.h as 'a' | 'b', before: json(), moved: false } : { kind: 'resize', orig: clone(f), id, h: hd.h as Handle, before: json(), moved: false };
        return;
      }
      const hit = hitTest(f, p, tolFor(e)), additive = e.shiftKey || e.ctrlKey || e.metaKey || st.multi;
      if (hit) {
        if (additive) { if (st.sel.has(hit)) st.sel.delete(hit); else st.sel.add(hit); app.selectionChanged(); if (!st.sel.has(hit)) return; }
        else if (!st.sel.has(hit)) { st.sel = new Set([hit]); app.selectionChanged(); }
        const ids = new Set([...st.sel, ...carried(f, st.sel)]), only = st.sel.size === 1 && hit.startsWith('o_') ? hit : null;
        const e0 = entity(f, hit), ref: Pt = e0 && 'pts' in e0 ? { ...e0.pts[0] } : e0 && 'a' in e0 ? { ...e0.a } : e0 && 'x' in e0 ? { x: e0.x, y: e0.y } : p;
        g = { kind: 'move', start: p, ref, orig: clone(f), ids, before: json(), moved: false, slide: only };
        return;
      }
      if (e.pointerType === 'touch' && !st.multi) { g = { kind: 'pan', x: s.x, y: s.y, ox: st.view.ox, oy: st.view.oy, tapClear: true }; return; }
      if (!additive && st.sel.size) { st.sel = new Set(); app.selectionChanged(); }
      st.draft = { kind: 'marquee', a: p, b: p }; g = { kind: 'marquee', base: new Set(st.sel) }; return;
    }
    if (st.tool === 'room') { const a = snap(p, e); st.draft = { kind: 'rect', a, b: a }; g = { kind: 'rect' }; return; }
    g = { kind: 'tap', x: s.x, y: s.y, moved: false };
  }

  function move(e: PointerEvent) {
    const s = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, s);
    const p = toWorld(st, s.x, s.y);
    if (!g) {
      // Hover: previews for the drawing tools.
      if (st.tool === 'wall' && st.draft?.kind === 'wall') { const last = st.draft.pts[st.draft.pts.length - 1]; st.draft.hover = last && !e.shiftKey ? ortho(last, snap(p, e)) : snap(p, e); app.redraw(); }
      else if (st.tool === 'dim' && st.draft?.kind === 'dim') { st.draft.hover = snap(p, e); app.redraw(); }
      else if (st.tool === 'room' || st.tool === 'wall' || st.tool === 'dim') { const had = st.snapAt; snap(p, e); if (had || st.snapAt) app.redraw(); }
      return;
    }
    if (g.kind === 'pinch') {
      const a = pointers.get(g.ids[0]), b = pointers.get(g.ids[1]); if (!a || !b) return;
      const d = Math.max(1, dist(a, b)), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const sNew = Math.max(0.03, Math.min(12, g.view.s * d / g.d)), k = sNew / g.view.s;
      st.view = { s: sNew, ox: mid.x - (g.mid.x - g.view.ox) * k, oy: mid.y - (g.mid.y - g.view.oy) * k }; app.redraw(); return;
    }
    if (g.kind === 'pan') { st.view.ox = g.ox + s.x - g.x; st.view.oy = g.oy + s.y - g.y; if (Math.hypot(s.x - g.x, s.y - g.y) > 6) g.tapClear = false; app.redraw(); return; }
    if (g.kind === 'tap') { if (Math.hypot(s.x - g.x, s.y - g.y) > 8) g.moved = true; return; }
    if (g.kind === 'rect' && st.draft?.kind === 'rect') { st.draft.b = snap(p, e); app.redraw(); return; }
    if (g.kind === 'marquee' && st.draft?.kind === 'marquee') { st.draft.b = p; st.sel = new Set([...g.base, ...inRect(floor(st), st.draft.a, p)]); app.redraw(); return; }
    if (g.kind === 'move') {
      if (!g.moved && dist(p, g.start) * st.view.s < 4) return;
      g.moved = true;
      const f = clone(g.orig);
      if (g.slide) slideOpening(f, g.slide, p);
      else {
        const target = snap({ x: g.ref.x + p.x - g.start.x, y: g.ref.y + p.y - g.start.y }, e, g.ids);
        translate(f, g.ids, target.x - g.ref.x, target.y - g.ref.y);
        // One piece of furniture on its own backs onto a wall it is brought close to (Alt or snapping off: it does not).
        const one = g.ids.size === 1 && [...g.ids][0].startsWith('f_') ? f.items.find(x => g!.kind === 'move' && g!.ids.has(x.id)) : null;
        if (one && st.snap && !e.altKey) { const hit = snapItemToWall(f, one, tolFor(e) * 1.5); if (hit) st.snapAt = null; }
      }
      setFloor(f); app.redraw(); return;
    }
    if (g.kind === 'item') {
      g.moved = true; const f = clone(g.orig), id = g.id, o = g.orig.items.find(x => x.id === id), it = f.items.find(x => x.id === id);
      if (o && it) { if (g.h === 'rot') it.rot = rotationToward(o, p, e.shiftKey || !st.snap); else resizeItem(o, it, Number(g.h.slice(1)), p, st.snap && !e.altKey ? 5 : 0); }
      setFloor(f); app.redraw(); return;
    }
    if (g.kind === 'resize') { g.moved = true; const f = clone(g.orig); resizeRoom(g.orig, f, g.id, g.h, snap(p, e, new Set([g.id]))); setFloor(f); app.redraw(); return; }
    if (g.kind === 'wallEnd') {
      g.moved = true; const f = clone(g.orig), w = f.walls.find(x => x.id === (g as { id: string }).id);
      if (w) { const other = g.end === 'a' ? w.b : w.a, q = snap(p, e, new Set([w.id])), r = e.shiftKey ? q : ortho(other, q); w[g.end] = r; }
      setFloor(f); app.redraw();
    }
  }

  async function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    const cur = g; if (!cur) return;
    if (cur.kind === 'pinch') { fingerLeft(); return; }
    g = null;
    const s = local(e), p = toWorld(st, s.x, s.y), f = floor(st);
    if (cur.kind === 'pan') { if (cur.tapClear && st.sel.size) { st.sel = new Set(); app.selectionChanged(); } return; }
    if (cur.kind === 'move' || cur.kind === 'resize' || cur.kind === 'wallEnd' || cur.kind === 'item') { st.snapAt = null; finishDrag(cur.before, cur.moved); return; }
    if (cur.kind === 'marquee') { st.draft = null; app.selectionChanged(); return; }
    if (cur.kind === 'rect' && st.draft?.kind === 'rect') {
      const { a, b } = st.draft; st.draft = null; st.snapAt = null;
      let id: string | null = null; app.edit(() => { id = addRoom(floor(st), a, b); });
      if (id) { st.sel = new Set([id]); app.setTool('select'); } else { app.toast('Drag to draw a room at least 1½ ft each way.'); app.redraw(); }
      return;
    }
    if (cur.kind !== 'tap' || cur.moved) return;
    // Taps of the placing tools.
    if (st.tool === 'door' || st.tool === 'window') {
      let id: string | null = null; app.edit(() => { id = addOpening(f, st.tool as 'door' | 'window', p, Math.max(80, tolFor(e) * 3)); });
      if (id) { st.sel = new Set([id]); app.selectionChanged(); } else app.toast(`Tap on a wall to place the ${st.tool}.`);
      return;
    }
    if (st.tool === 'item') { let id: string | null = null; app.edit(() => { id = addItem(f, st.itemCat, snap(p, e)); }); st.snapAt = null; if (id) { st.sel = new Set([id]); app.setTool('select'); } return; }
    if (st.tool === 'label') {
      const text = await app.askText('Label text'); if (!text) return;
      let id: string | null = null; app.edit(() => { id = addLabel(floor(st), p, text); }); if (id) { st.sel = new Set([id]); app.setTool('select'); } return;
    }
    if (st.tool === 'dim') {
      const q = snap(p, e), d = st.draft?.kind === 'dim' ? st.draft : null;
      if (!d?.a) { st.draft = { kind: 'dim', a: q, hover: q }; app.redraw(); return; }
      const a = d.a; st.draft = { kind: 'dim', a: null, hover: null }; st.snapAt = null;
      let id: string | null = null; app.edit(() => { id = addDim(floor(st), a, q); }); if (id) { st.sel = new Set([id]); app.selectionChanged(); }
      return;
    }
    if (st.tool === 'wall') {
      const now = Date.now(), dbl = now - lastTap.t < 350 && Math.hypot(s.x - lastTap.x, s.y - lastTap.y) < 12; lastTap = { t: now, x: s.x, y: s.y };
      const d = st.draft?.kind === 'wall' ? st.draft : { kind: 'wall' as const, pts: [] as Pt[], hover: null };
      if (dbl) { finishWall(); return; }
      const last = d.pts[d.pts.length - 1]; let q = snap(p, e); if (last && !e.shiftKey) q = ortho(last, q);
      if (last) {
        if (dist(last, q) < 10) return;
        app.edit(() => { addWall(floor(st), last, q); });
        if (d.pts.length >= 2 && dist(q, d.pts[0]) < 1) { finishWall(); return; } // closed the loop
      }
      st.draft = { kind: 'wall', pts: [...d.pts, q], hover: q }; app.redraw();
    }
  }
  function finishWall() { st.draft = null; st.snapAt = null; app.redraw(); }

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', e => { void up(e); });
  canvas.addEventListener('pointercancel', e => lost(e.pointerId));
  canvas.addEventListener('lostpointercapture', e => lost(e.pointerId)); // after a normal lift the finger is already off the list
  canvas.addEventListener('pointerleave', () => { if (!g && st.snapAt) { st.snapAt = null; app.redraw(); } });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); const s = local(e);
    if (e.ctrlKey || !e.deltaX) zoomAt(st, s.x, s.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    else { st.view.ox -= e.deltaX; st.view.oy -= e.deltaY; }
    app.redraw();
  }, { passive: false });

  window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });
  window.addEventListener('keydown', e => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), f = floor(st);
    if (st.mode === '3d' && !(mod && (k === 'z' || k === 'y'))) return; // the 3D view only looks; editing is in 2D
    if (e.code === 'Space') { spaceDown = true; e.preventDefault(); return; }
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) app.redo(); else app.undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); app.redo(); return; }
    if (mod && k === 'a') { e.preventDefault(); st.sel = new Set(inRect(f, { x: -1e7, y: -1e7 }, { x: 1e7, y: 1e7 })); app.selectionChanged(); return; }
    if (mod && k === 'c' && st.sel.size) { st.clip = copy(f, st.sel); app.toast('Copied'); return; }
    if (mod && (k === 'v' || k === 'd') && (k === 'd' ? st.sel.size : st.clip)) {
      e.preventDefault(); const clip = k === 'd' ? copy(f, st.sel) : st.clip!; let ids: string[] = [];
      app.edit(() => { ids = paste(floor(st), clip, 50, 50); }); st.sel = new Set(ids); app.selectionChanged(); return;
    }
    if ((k === 'delete' || k === 'backspace') && st.sel.size) { e.preventDefault(); const ids = new Set(st.sel); app.edit(() => remove(floor(st), ids)); st.sel = new Set(); app.selectionChanged(); return; }
    if (k === 'escape') { if (st.draft) { st.draft = null; st.snapAt = null; app.redraw(); } else if (st.tool !== 'select') app.setTool('select'); else if (st.sel.size) { st.sel = new Set(); app.selectionChanged(); } return; }
    if (k === 'enter' && st.draft?.kind === 'wall') { finishWall(); return; }
    if (k === 'r' && !mod && [...st.sel].some(id => id.startsWith('f_'))) { const ids = new Set(st.sel); app.edit(() => rotateItems(floor(st), ids, e.shiftKey ? -90 : 90)); return; }
    if (k.startsWith('arrow') && st.sel.size) {
      e.preventDefault(); const step = e.shiftKey ? st.doc.grid * 4 : st.doc.grid, ids = new Set([...st.sel, ...carried(f, st.sel)]);
      const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0, dy = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0;
      app.edit(() => translate(floor(st), ids, dx, dy)); return;
    }
    const tools: Record<string, Tool> = { v: 'select', b: 'room', w: 'wall', d: 'door', n: 'window', f: 'item', t: 'label', m: 'dim' };
    if (!mod && tools[k]) app.setTool(tools[k]);
  });
}
