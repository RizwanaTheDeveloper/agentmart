// Draws the plan on a canvas: plot, road and setbacks, rooms, walls, doors and windows, furniture, labels, dimensions and the selection.
import { CATALOG_BY_ID, type Shape } from '../../buyer/src/planner/catalog.ts';
import { bounds, centroid, compoundGates, dist, GATE, roadEdge, floorWalls, formatArea, formatLength, isRect, roomClear, type DocDim, type DocFloor, type DocItem, type DocOpening, type DocRoom, type Pt, type WallSeg } from '../../buyer/src/planner/model.ts';
import { roomStairs, type StairPlan } from '../../buyer/src/planner/stairs.ts';
import { buildingDims, dimOffset, entity, itemCorners, itemRotateHandle, labelBox, roomHandles, type AutoDim } from './ops.ts';
import { floor, toScreen, type Studio } from './state.ts';

export const BRAND = '#6534DC';
const INK = '#2E2A3D', SOFT = '#8C87A0', WALL = '#34304A', FURN = '#5B5670';
const ROOM_FILL: Record<string, string> = {
  bed: '#EFE9FD', living: '#F4F0FF', hall: '#F1ECFC', unit: '#EEE8FD', kitchen: '#FFF4E3', bath: '#E4F1FC', pooja: '#FFF8E2', stairs: '#ECEEF3',
  lift: '#E3E4EA', parking: '#EDEDF0', open: '#F6F5F8', room: '#F8F6FC', garden: '#E2F3E0', pool: '#D5ECFA',
};
export const roomFill = (r: DocRoom) => r.outdoor && r.kind !== 'pool' ? ROOM_FILL.garden : ROOM_FILL[r.kind] || ROOM_FILL.room;

export function render(ctx: CanvasRenderingContext2D, st: Studio, dpr: number) {
  const f = floor(st), { s } = st.view, px = (n: number) => n / s; // px(n): n screen pixels in world units
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#F4F2FA'; ctx.fillRect(0, 0, st.width, st.height);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * st.view.ox, dpr * st.view.oy);

  drawPlot(ctx, st, px);
  drawGrid(ctx, st, px);
  if (st.ghost && st.fi > 0) {
    const below = st.doc.floors[st.fi - 1];
    ctx.setLineDash([px(4), px(4)]); ctx.strokeStyle = 'rgba(101,52,220,0.35)'; ctx.lineWidth = px(1);
    for (const r of below.rooms) { path(ctx, r.pts); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  for (const r of f.rooms) { path(ctx, r.pts); ctx.fillStyle = roomFill(r); ctx.fill(); if (r.walls === false || r.outdoor) { ctx.setLineDash([px(5), px(4)]); ctx.strokeStyle = r.outdoor ? '#7DB37A' : SOFT; ctx.lineWidth = px(1.2); ctx.stroke(); ctx.setLineDash([]); } }
  for (const r of f.rooms) { const sp = roomStairs(st.doc, st.fi, r); if (sp) drawStairs(ctx, sp, px); }
  const segs = floorWalls(f);
  ctx.lineCap = 'square';
  for (const w of segs) { ctx.strokeStyle = w.manual ? '#4A4566' : WALL; ctx.lineWidth = w.t; ctx.beginPath(); ctx.moveTo(w.a.x, w.a.y); ctx.lineTo(w.b.x, w.b.y); ctx.stroke(); }
  ctx.lineCap = 'butt';
  for (const o of f.openings) drawOpening(ctx, o, segs.reduce((t, w) => Math.max(t, dist(w.a, w.b) && distToSeg(o, w.a, w.b) < 3 ? w.t : t), f.int), px);
  for (const it of f.items) drawItem(ctx, it, px);
  if (st.dims) for (const d of buildingDims(f, px(26), segs, st.doc.plot.road)) drawDim(ctx, st, d, px, true);
  for (const d of f.dims) drawDim(ctx, st, d, px);
  for (const l of f.labels) { ctx.fillStyle = INK; ctx.font = `600 ${l.size || 28}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(l.text, l.x, l.y); }
  drawSelection(ctx, st, f, px);
  drawDraft(ctx, st, px);

  // Screen-space text and overlays.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const r of f.rooms) roomText(ctx, st, f, r, segs);
  if (st.snapAt) { const p = toScreen(st, st.snapAt); ctx.strokeStyle = BRAND; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.stroke(); }
  draftText(ctx, st);
  scaleBar(ctx, st);
  compass(ctx, st);
}

// The stair's treads and half landing (the same geometry the 3D view builds), with the walking line and an arrow going up.
function drawStairs(ctx: CanvasRenderingContext2D, sp: StairPlan, px: (n: number) => number) {
  ctx.lineWidth = px(1); ctx.strokeStyle = '#8C8FA0'; ctx.fillStyle = '#E4E6EC';
  for (const s of sp.steps) { ctx.fillRect(s.x, s.y, s.w, s.h); ctx.strokeRect(s.x, s.y, s.w, s.h); }
  if (sp.landing) { const l = sp.landing; ctx.fillStyle = '#EDEEF2'; ctx.fillRect(l.x, l.y, l.w, l.h); ctx.strokeRect(l.x, l.y, l.w, l.h); }
  const u = sp.up; if (u.length < 2) return;
  ctx.strokeStyle = INK; ctx.lineWidth = px(1.3); ctx.beginPath(); u.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
  const a = u[u.length - 2], b = u[u.length - 1], ang = Math.atan2(b.y - a.y, b.x - a.x), hd = px(9);
  ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - hd * Math.cos(ang - 0.4), b.y - hd * Math.sin(ang - 0.4)); ctx.lineTo(b.x - hd * Math.cos(ang + 0.4), b.y - hd * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(u[0].x, u[0].y, px(2.5), 0, Math.PI * 2); ctx.fill();
  ctx.font = `700 ${px(10)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('UP', u[0].x, u[0].y + px(5));
}

function path(ctx: CanvasRenderingContext2D, pts: Pt[]) { ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); }
function distToSeg(p: Pt, a: Pt, b: Pt) { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0; return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); }

function drawPlot(ctx: CanvasRenderingContext2D, st: Studio, px: (n: number) => number) {
  const { w, h, setbacks: sb, road } = st.doc.plot, roadW = 300;
  // Road along its side of the plot.
  ctx.fillStyle = '#D9D6E3';
  const r = road === 'N' ? [0, -roadW - 60, w, roadW] : road === 'S' ? [0, h + 60, w, roadW] : road === 'E' ? [w + 60, 0, roadW, h] : [-roadW - 60, 0, roadW, h];
  ctx.fillRect(r[0], r[1], r[2], r[3]);
  ctx.save(); ctx.translate(r[0] + r[2] / 2, r[1] + r[3] / 2); if (road === 'E' || road === 'W') ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#77738A'; ctx.font = `600 ${px(12)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ROAD', 0, 0); ctx.restore();
  const pts = st.doc.plot.pts, inset = st.doc.plot.inset;
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#B9B4CC'; ctx.lineWidth = px(1.5);
  if (pts) { path(ctx, pts); ctx.fill(); ctx.stroke(); } else { ctx.fillRect(0, 0, w, h); ctx.strokeRect(0, 0, w, h); }
  ctx.setLineDash([px(6), px(5)]); ctx.strokeStyle = '#E0A3B8'; ctx.lineWidth = px(1);
  if (pts) { if (inset?.length) { path(ctx, inset); ctx.stroke(); } }
  else if (sb.N || sb.E || sb.S || sb.W) ctx.strokeRect(sb.W, sb.N, w - sb.W - sb.E, h - sb.N - sb.S);
  ctx.setLineDash([]);
  drawCompound(ctx, st, px);
  if (pts) plotSides(ctx, st, pts, px);
}

// The compound wall on the plot edge, open on the road side for the gates (the same ones the 3D view builds).
// An irregular plot: each boundary's length beside it, outside the plot.
function plotSides(ctx: CanvasRenderingContext2D, st: Studio, pts: Pt[], px: (n: number) => number) {
  const c = centroid(pts);
  ctx.fillStyle = '#77738A'; ctx.font = `600 ${px(11)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  pts.forEach((a, k) => {
    const b = pts[(k + 1) % pts.length], len = dist(a, b); if (len < 1) return;
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, n0 = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len }, s = (m.x - c.x) * n0.x + (m.y - c.y) * n0.y > 0 ? 1 : -1;
    let ang = Math.atan2(b.y - a.y, b.x - a.x); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
    ctx.save(); ctx.translate(m.x + n0.x * s * px(26), m.y + n0.y * s * px(26)); ctx.rotate(ang); ctx.fillText(formatLength(len, st.doc.unit), 0, 0); ctx.restore();
  });
}

function drawCompound(ctx: CanvasRenderingContext2D, st: Studio, px: (n: number) => number) {
  const doc = st.doc, { w, h } = doc.plot, [ra, rb] = roadEdge(doc.plot), len = dist(ra, rb), ux = (rb.x - ra.x) / len, uy = (rb.y - ra.y) / len, nx = -uy, ny = ux;
  const at = (t: number, inward = 0): Pt => ({ x: ra.x + ux * t + nx * inward, y: ra.y + uy * t + ny * inward });
  const t = Math.max(12, px(3)), gates = compoundGates(doc), P = GATE.pillar;
  ctx.strokeStyle = '#A79C8B'; ctx.lineWidth = t; ctx.lineCap = 'butt';
  // Three closed sides, drawn just inside the plot line.
  const corners: Pt[] = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }], k = corners.findIndex(c => c.x === ra.x && c.y === ra.y);
  ctx.beginPath();
  const pts = doc.plot.pts;
  if (pts) {
    // An irregular plot: every boundary but the road one, just inside it.
    const c = centroid(pts);
    pts.forEach((a, j) => {
      const b = pts[(j + 1) % pts.length], l = dist(a, b); if (l < 1 || (dist(a, ra) < 1 && dist(b, rb) < 1) || (dist(a, rb) < 1 && dist(b, ra) < 1)) return;
      let n0 = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }; if ((c.x - a.x) * n0.x + (c.y - a.y) * n0.y < 0) n0 = { x: -n0.x, y: -n0.y };
      ctx.moveTo(a.x + n0.x * t / 2, a.y + n0.y * t / 2); ctx.lineTo(b.x + n0.x * t / 2, b.y + n0.y * t / 2);
    });
  } else for (let j = 1; j <= 4; j++) { const c = corners[(k + j) % 4], q = { x: c.x === 0 ? t / 2 : w - t / 2, y: c.y === 0 ? t / 2 : h - t / 2 }; if (j === 1) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); }
  ctx.stroke();
  // The road side, between the gates.
  const seg = (a: number, b: number) => { if (b - a < 1) return; const p = at(a, t / 2), q = at(b, t / 2); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); };
  let from = 0;
  for (const g of gates) { seg(from, g.from - P); from = g.to + P; }
  seg(from, len);
  for (const g of gates) {
    ctx.fillStyle = '#8F8473';
    for (const c of [g.from - P / 2, g.to + P / 2]) { const q = at(c, P / 2); ctx.fillRect(q.x - P / 2, q.y - P / 2, P, P); }
    const a = at(g.from, P / 2), b = at(g.to, P / 2);
    ctx.strokeStyle = BRAND; ctx.lineWidth = px(1.5);
    if (g.kind === 'car') { ctx.setLineDash([px(5), px(4)]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }
    else { const r = g.to - g.from, start = Math.atan2(uy, ux), end = Math.atan2(ny, nx); ctx.beginPath(); ctx.moveTo(a.x + nx * r, a.y + ny * r); ctx.lineTo(a.x, a.y); ctx.arc(a.x, a.y, r, end, start, Math.sin(end - start) > 0); ctx.stroke(); }
    // Label on the road side of the gap.
    const m = at((g.from + g.to) / 2, -px(12));
    ctx.save(); ctx.translate(m.x, m.y); if (Math.abs(ux) < 0.5) ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = BRAND; ctx.font = `700 ${px(10)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g.kind === 'car' ? 'CAR GATE' : 'GATE', 0, 0); ctx.restore();
    ctx.strokeStyle = '#A79C8B'; ctx.lineWidth = t;
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, st: Studio, px: (n: number) => number) {
  const g = st.doc.grid || 15.24, { w, h } = st.doc.plot, s = st.view.s;
  const major = st.doc.unit === 'm' ? 100 : 152.4; // 1 m or 5 ft
  const line = (step: number, color: string) => {
    ctx.strokeStyle = color; ctx.lineWidth = px(1); ctx.beginPath();
    for (let x = 0; x <= w + 0.01; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = 0; y <= h + 0.01; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  };
  if (g * s >= 7) line(g, 'rgba(101,52,220,0.06)');
  if (major * s >= 6) line(major, 'rgba(101,52,220,0.13)');
}

function drawOpening(ctx: CanvasRenderingContext2D, o: DocOpening, t: number, px: (n: number) => number) {
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.angle * Math.PI / 180);
  const half = o.width / 2;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-half, -t / 2 - px(1), o.width, t + px(2)); // the gap in the wall
  ctx.strokeStyle = WALL; ctx.lineWidth = px(1.2);
  if (o.kind === 'window') {
    ctx.strokeRect(-half, -t / 2, o.width, t);
    ctx.beginPath(); ctx.moveTo(-half, 0); ctx.lineTo(half, 0); ctx.stroke();
    ctx.strokeStyle = '#6FA8DC'; ctx.beginPath(); ctx.moveTo(-half, -t / 6); ctx.lineTo(half, -t / 6); ctx.moveTo(-half, t / 6); ctx.lineTo(half, t / 6); ctx.stroke();
  } else {
    const dir = o.flip ? -1 : 1, leaves = o.style === 'double' || o.style === 'main' ? 2 : 1;
    if (o.style === 'sliding') { ctx.lineWidth = px(2.5); ctx.beginPath(); ctx.moveTo(-half, -t / 4); ctx.lineTo(half * 0.1, -t / 4); ctx.moveTo(-half * 0.1, t / 4); ctx.lineTo(half, t / 4); ctx.stroke(); }
    else {
      const leaf = (hx: number, len: number, sign: number) => {
        // Leaf drawn open at 90° to the wall, with its swing arc.
        // sign: the closed leaf runs from the hinge towards +x (1) or -x (-1); dir: the side of the wall it opens to.
        ctx.lineWidth = px(2); ctx.beginPath(); ctx.moveTo(hx, 0); ctx.lineTo(hx, dir * len); ctx.stroke();
        ctx.lineWidth = px(1); ctx.setLineDash([px(3), px(3)]); ctx.beginPath();
        ctx.arc(hx, 0, len, sign > 0 ? 0 : Math.PI, dir > 0 ? Math.PI / 2 : -Math.PI / 2, (sign > 0) !== (dir > 0)); ctx.stroke(); ctx.setLineDash([]);
      };
      if (leaves === 2) { leaf(-half, half, 1); leaf(half, half, -1); }
      else if (o.hingeEnd) leaf(half, o.width, -1); else leaf(-half, o.width, 1);
    }
  }
  ctx.restore();
}

// Top-view furniture symbols, drawn in the item's own frame: x across its width, y along its depth, the back at -d/2.
function drawItem(ctx: CanvasRenderingContext2D, it: DocItem, px: (n: number) => number) {
  const shape: Shape = CATALOG_BY_ID.get(it.cat)?.shape ?? 'box', w = it.w, d = it.d, x0 = -w / 2, y0 = -d / 2;
  ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.rot * Math.PI / 180);
  ctx.lineWidth = px(1.2); ctx.strokeStyle = FURN; ctx.fillStyle = '#FFFFFF';
  const box = (x: number, y: number, bw: number, bh: number, r = 0) => { ctx.beginPath(); if (r && ctx.roundRect) ctx.roundRect(x, y, bw, bh, r); else ctx.rect(x, y, bw, bh); ctx.fill(); ctx.stroke(); };
  const circle = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  const lineSeg = (a: number, b: number, c: number, e: number) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, e); ctx.stroke(); };
  switch (shape) {
    case 'bed': { box(x0, y0, w, d, 6); const pw = w > 120 ? w / 2 - 12 : w - 16; box(x0 + 8, y0 + 8, pw, 32, 8); if (w > 120) box(x0 + w / 2 + 4, y0 + 8, pw, 32, 8); ctx.fillStyle = '#F1ECFC'; box(x0 + 3, y0 + d * 0.32, w - 6, d * 0.66, 4); break; }
    case 'sofa': box(x0, y0, w, d, 8); box(x0 + 2, y0 + 2, w - 4, d * 0.28, 6); box(x0 + 2, y0 + d * 0.28, 16, d * 0.7, 5); box(x0 + w - 18, y0 + d * 0.28, 16, d * 0.7, 5); break;
    case 'chair': box(x0, y0, w, d, 6); box(x0 + 3, y0 + 2, w - 6, d * 0.22, 4); break;
    case 'table': box(x0, y0, w, d, 4); break;
    case 'dining': { const n = Math.max(2, Math.round(w / 60)); for (let k = 0; k < n; k++) { const cx = x0 + (k + 0.5) * w / n; box(cx - 18, y0 - 26, 36, 30, 5); box(cx - 18, y0 + d - 4, 36, 30, 5); } box(x0, y0, w, d, 4); break; }
    case 'round': circle(0, 0, Math.min(w, d) / 2); break;
    case 'wc': box(x0 + 2, y0, w - 4, d * 0.28, 3); ctx.beginPath(); ctx.ellipse(0, y0 + d * 0.62, w / 2 - 2, d * 0.36, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break;
    case 'basin': box(x0, y0, w, d, 4); ctx.beginPath(); ctx.ellipse(0, 4, w * 0.34, d * 0.3, 0, 0, Math.PI * 2); ctx.stroke(); break;
    case 'shower': box(x0, y0, w, d); lineSeg(x0, y0, x0 + w, y0 + d); lineSeg(x0 + w, y0, x0, y0 + d); circle(0, 0, 5); break;
    case 'tub': box(x0, y0, w, d, 10); box(x0 + 8, y0 + 8, w - 16, d - 16, 18); break;
    case 'counter': box(x0, y0, w, d); lineSeg(x0, y0 + d - 6, x0 + w, y0 + d - 6); break;
    case 'stove': box(x0, y0, w, d, 3); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) circle(a * w / 4, b * d / 4, Math.min(w, d) / 7); break;
    case 'fridge': box(x0, y0, w, d, 3); lineSeg(x0, y0 + d - 10, x0 + w, y0 + d - 10); break;
    case 'sink': box(x0, y0, w, d, 3); box(x0 + 6, y0 + 8, w / 2 - 9, d - 16, 5); box(3, y0 + 8, w / 2 - 9, d - 16, 5); break;
    case 'wardrobe': box(x0, y0, w, d); lineSeg(0, y0, 0, y0 + d); ctx.setLineDash([px(3), px(3)]); lineSeg(x0, y0 + d / 2, x0 + w, y0 + d / 2); ctx.setLineDash([]); break;
    case 'desk': box(x0, y0, w, d, 3); break;
    case 'shelf': { box(x0, y0, w, d); const n = Math.max(2, Math.round(w / 30)); for (let k = 1; k < n; k++) lineSeg(x0 + k * w / n, y0, x0 + k * w / n, y0 + d); break; }
    case 'tv': box(x0, y0, w, d, 3); ctx.lineWidth = px(3); lineSeg(x0 + w * 0.15, y0 + d * 0.35, x0 + w * 0.85, y0 + d * 0.35); break;
    case 'plant': ctx.fillStyle = '#DDF0DA'; ctx.strokeStyle = '#6C9E68'; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; circle(Math.cos(a) * w * 0.2, Math.sin(a) * d * 0.2, Math.min(w, d) * 0.22); } circle(0, 0, Math.min(w, d) * 0.15); break;
    case 'car': box(x0, y0, w, d, 30); ctx.fillStyle = '#E6E3F0'; box(x0 + 14, y0 + d * 0.22, w - 28, d * 0.16, 10); box(x0 + 14, y0 + d * 0.62, w - 28, d * 0.12, 10); break;
    case 'pooja': box(x0, y0, w, d, 3); ctx.beginPath(); ctx.moveTo(0, y0 + 6); ctx.lineTo(w * 0.22, y0 + d - 8); ctx.lineTo(-w * 0.22, y0 + d - 8); ctx.closePath(); ctx.stroke(); break;
    case 'washer': box(x0, y0, w, d, 4); circle(0, 4, Math.min(w, d) * 0.3); break;
    case 'rug': ctx.fillStyle = '#F1EAFB'; box(x0, y0, w, d, 10); ctx.setLineDash([px(3), px(3)]); box(x0 + 8, y0 + 8, w - 16, d - 16, 6); ctx.setLineDash([]); break;
    default: box(x0, y0, w, d, 3);
  }
  ctx.restore();
}

// A furniture symbol fitted into a small canvas, for the palette.
export function itemPreview(canvas: HTMLCanvasElement, cat: string, dpr: number) {
  const c = CATALOG_BY_ID.get(cat), ctx = canvas.getContext('2d'); if (!c || !ctx) return;
  const size = canvas.width / dpr, extra = c.shape === 'dining' ? 60 : 0, k = (size - 8) / Math.max(c.w, c.d + extra);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * size / 2, dpr * size / 2);
  drawItem(ctx, { id: 'preview', cat, x: 0, y: 0, rot: 0, w: c.w, d: c.d }, n => n / k);
}

// auto: a dimension line the planner draws around the building (grey, with extension lines back to the wall).
function drawDim(ctx: CanvasRenderingContext2D, st: Studio, d: DocDim | AutoDim, px: (n: number) => number, auto = false) {
  const o = dimOffset({ id: '', ...d }), tick = px(auto ? 4 : 6), color = auto ? '#77738A' : BRAND;
  if (auto) {
    ctx.strokeStyle = 'rgba(119,115,138,0.45)'; ctx.lineWidth = px(0.8); ctx.beginPath();
    for (const [p, q] of [[d.a, o.a], [d.b, o.b]]) { ctx.moveTo(p.x + o.n.x * Math.sign(d.off) * px(4), p.y + o.n.y * Math.sign(d.off) * px(4)); ctx.lineTo(q.x + o.n.x * Math.sign(d.off) * px(3), q.y + o.n.y * Math.sign(d.off) * px(3)); }
    ctx.stroke();
  }
  ctx.strokeStyle = color; ctx.lineWidth = px(auto ? 1 : 1.2); ctx.beginPath();
  ctx.moveTo(o.a.x, o.a.y); ctx.lineTo(o.b.x, o.b.y);
  // Architect's ticks: a short slash at each end.
  for (const p of [o.a, o.b]) { const ux = (o.b.x - o.a.x) / (dist(o.a, o.b) || 1), uy = (o.b.y - o.a.y) / (dist(o.a, o.b) || 1); ctx.moveTo(p.x - (o.n.x + ux) * tick * 0.7, p.y - (o.n.y + uy) * tick * 0.7); ctx.lineTo(p.x + (o.n.x + ux) * tick * 0.7, p.y + (o.n.y + uy) * tick * 0.7); }
  ctx.stroke();
  if (auto && dist(d.a, d.b) * st.view.s < 38) return; // too short to label at this zoom
  const m = { x: (o.a.x + o.b.x) / 2, y: (o.a.y + o.b.y) / 2 }, text = formatLength(dist(d.a, d.b), st.doc.unit);
  ctx.save(); ctx.translate(m.x, m.y); let a = Math.atan2(o.b.y - o.a.y, o.b.x - o.a.x); if (a > Math.PI / 2 || a < -Math.PI / 2) a += Math.PI; ctx.rotate(a);
  ctx.font = `${'overall' in d && d.overall ? 700 : 600} ${px(auto ? 10.5 : 12)}px system-ui, sans-serif`; const tw = ctx.measureText(text).width + px(8);
  ctx.fillStyle = auto ? '#F4F2FA' : '#FFFFFF'; ctx.fillRect(-tw / 2, -px(8), tw, px(16)); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 0); ctx.restore();
}

// Sizes are the clear room inside its walls (carpet size), the same figures the planner screen shows.
function roomText(ctx: CanvasRenderingContext2D, st: Studio, f: DocFloor, r: DocRoom, segs: WallSeg[]) {
  const b = bounds(r.pts), sw = b.w * st.view.s, sh = b.h * st.view.s;
  if (sw < 46 || sh < 26) return;
  const c = toScreen(st, isRect(r.pts) ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : centroid(r.pts)), unit = st.doc.unit;
  const lines: [string, string][] = [[`700 12px system-ui, sans-serif`, r.name]], clear = roomClear(f, r, segs);
  if (sh >= 44) lines.push(['11px system-ui, sans-serif', clear.rect ? `${formatLength(clear.rect.w, unit)} × ${formatLength(clear.rect.h, unit)}` : formatArea(clear.area, unit)]);
  if (sh >= 60 && clear.rect) lines.push(['11px system-ui, sans-serif', formatArea(clear.area, unit)]);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach(([font, text], k) => {
    ctx.font = font; ctx.fillStyle = k ? SOFT : INK;
    let t = window.STUDIO_TR?.(text) ?? text; while (t.length > 3 && ctx.measureText(t).width > sw - 8) t = t.slice(0, -2) + '…';
    const y = c.y + (k - (lines.length - 1) / 2) * 15;
    // A soft halo keeps the text readable over furniture.
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.strokeText(t, c.x, y); ctx.fillText(t, c.x, y);
  });
}

function drawSelection(ctx: CanvasRenderingContext2D, st: Studio, f: DocFloor, px: (n: number) => number) {
  ctx.strokeStyle = BRAND; ctx.lineWidth = px(2);
  for (const id of st.sel) {
    const e = entity(f, id); if (!e) continue;
    ctx.beginPath();
    if ('pts' in e) { path(ctx, e.pts); ctx.fillStyle = 'rgba(101,52,220,0.08)'; ctx.fill(); }
    else if ('cat' in e) path(ctx, itemCorners(e));
    else if ('kind' in e) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.angle * Math.PI / 180); ctx.rect(-e.width / 2, -18, e.width, 36); ctx.restore(); }
    else if ('text' in e) { const b = labelBox(e); ctx.rect(b.x, b.y, b.w, b.h); }
    else if ('off' in e) { const o = dimOffset(e); ctx.moveTo(o.a.x, o.a.y); ctx.lineTo(o.b.x, o.b.y); ctx.lineWidth = px(4); ctx.strokeStyle = 'rgba(101,52,220,0.35)'; }
    else { ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); ctx.lineWidth = e.t + px(4); ctx.strokeStyle = 'rgba(101,52,220,0.45)'; }
    ctx.stroke(); ctx.strokeStyle = BRAND; ctx.lineWidth = px(2);
  }
  for (const h of handles(st, f)) {
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = BRAND; ctx.lineWidth = px(2); const r = px(6);
    if (h.h === 'rot') {
      // The turn handle: a round knob on a stem from the back of the piece.
      const it = entity(f, [...st.sel][0]) as DocItem, base = itemRotateHandle(it, 0);
      ctx.lineWidth = px(1.5); ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(h.p.x, h.p.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(h.p.x, h.p.y, r * 1.15, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = px(2); ctx.stroke();
      ctx.beginPath(); ctx.arc(h.p.x, h.p.y, r * 0.5, -Math.PI * 0.9, Math.PI * 0.4); ctx.stroke();
      continue;
    }
    ctx.fillRect(h.p.x - r, h.p.y - r, r * 2, r * 2); ctx.strokeRect(h.p.x - r, h.p.y - r, r * 2, r * 2);
  }
}
// Drag handles of a single selected room (corners and sides), drawn wall (its ends) or piece of furniture (corners to
// resize it, and a knob behind it to turn it).
export function handles(st: Studio, f: DocFloor): { h: string; p: Pt }[] {
  if (st.sel.size !== 1 || st.tool !== 'select') return [];
  const e = entity(f, [...st.sel][0]);
  if (e && 'pts' in e) return roomHandles(e);
  if (e && 'cat' in e) return [...itemCorners(e).map((p, k) => ({ h: `c${k}`, p })), { h: 'rot', p: itemRotateHandle(e, 34 / st.view.s) }];
  if (e && 't' in e && 'a' in e) return [{ h: 'a', p: e.a }, { h: 'b', p: e.b }];
  return [];
}

function drawDraft(ctx: CanvasRenderingContext2D, st: Studio, px: (n: number) => number) {
  const d = st.draft; if (!d) return;
  ctx.strokeStyle = BRAND; ctx.lineWidth = px(2);
  if (d.kind === 'rect' || d.kind === 'marquee') {
    const x = Math.min(d.a.x, d.b.x), y = Math.min(d.a.y, d.b.y), w = Math.abs(d.a.x - d.b.x), h = Math.abs(d.a.y - d.b.y);
    ctx.fillStyle = d.kind === 'rect' ? 'rgba(101,52,220,0.12)' : 'rgba(101,52,220,0.06)'; ctx.fillRect(x, y, w, h);
    if (d.kind === 'marquee') ctx.setLineDash([px(5), px(4)]); ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
  } else if (d.kind === 'wall') {
    const pts = d.hover ? [...d.pts, d.hover] : d.pts;
    ctx.globalAlpha = 0.7; ctx.strokeStyle = WALL; ctx.lineWidth = floor(st).int; ctx.lineCap = 'square'; ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
    for (const p of d.pts) { ctx.fillStyle = BRAND; ctx.beginPath(); ctx.arc(p.x, p.y, px(4), 0, Math.PI * 2); ctx.fill(); }
  } else if (d.kind === 'dim' && d.a) {
    const b = d.hover || d.a; ctx.setLineDash([px(4), px(3)]); ctx.beginPath(); ctx.moveTo(d.a.x, d.a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
  }
}
// The live length or size next to what is being drawn.
function draftText(ctx: CanvasRenderingContext2D, st: Studio) {
  const d = st.draft, unit = st.doc.unit; let text = '', at: Pt | null = null;
  if (d?.kind === 'rect') { const w = Math.abs(d.a.x - d.b.x), h = Math.abs(d.a.y - d.b.y); text = `${formatLength(w, unit)} × ${formatLength(h, unit)}`; at = { x: Math.max(d.a.x, d.b.x), y: Math.max(d.a.y, d.b.y) }; }
  else if (d?.kind === 'wall' && d.hover && d.pts.length) { const a = d.pts[d.pts.length - 1]; text = formatLength(dist(a, d.hover), unit); at = d.hover; }
  else if (d?.kind === 'dim' && d.a && d.hover) { text = formatLength(dist(d.a, d.hover), unit); at = d.hover; }
  if (!text || !at) return;
  const p = toScreen(st, at); ctx.font = '600 12px system-ui, sans-serif'; const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = BRAND; if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(p.x + 10, p.y + 10, w, 22, 11); ctx.fill(); } else ctx.fillRect(p.x + 10, p.y + 10, w, 22);
  ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, p.x + 17, p.y + 21);
}

function scaleBar(ctx: CanvasRenderingContext2D, st: Studio) {
  const unitCm = st.doc.unit === 'm' ? 100 : 30.48, steps = [1, 2, 5, 10, 20, 50, 100];
  const n = steps.find(k => k * unitCm * st.view.s >= 60) ?? 100, len = n * unitCm * st.view.s, x = 16, y = st.height - 22;
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + len, y); ctx.lineTo(x + len, y - 5); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(`${n} ${st.doc.unit === 'm' ? 'm' : 'ft'}`, x + len / 2, y - 4);
}
function compass(ctx: CanvasRenderingContext2D, st: Studio) {
  const x = st.width - 30, y = 30;
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(x, y, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = BRAND; ctx.beginPath(); ctx.moveTo(x, y - 13); ctx.lineTo(x + 6, y + 4); ctx.lineTo(x, y); ctx.lineTo(x - 6, y + 4); ctx.closePath(); ctx.fill();
  ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', x, y + 11);
}
