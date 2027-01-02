// Vastu mode in the 2D editor: the zones and grids laid over the building by true north, each room tinted by how its direction
// rates, and a sign where tradition disagrees. Only drawn while Vastu mode is on; nothing here changes the plan.
import { cellPts, padaAt, type Zone } from '../../buyer/src/planner/compass.ts';
import type { Pt } from '../../buyer/src/planner/model.ts';
import { buildingFrame, reviewVastu, spotOf, zoneCells, type VastuFinding, type VastuReview } from '../../buyer/src/planner/vastu.ts';
import type { Level } from '../../buyer/src/planner/vastu-rules.ts';
import { toScreen, type Studio } from './state.ts';

export type VastuMode = { on: boolean; colours: 'rooms' | 'zones' | 'none'; grid: 0 | 3 | 9; marks: boolean; auto: boolean; pick: { floor: number; room: string } | null };
export const vastuMode = (): VastuMode => ({ on: false, colours: 'rooms', grid: 3, marks: true, auto: true, pick: null });
export const LEVEL_COLOR: Record<Level, string> = { preferred: '#1E9467', acceptable: '#86B84E', less: '#E0A030', conflict: '#D0433B' };
export const ZONE_COLOR: Record<Zone, string> = { N: '#4FA3D8', NE: '#57C4C0', E: '#6CBF6A', SE: '#F0883E', S: '#DE5B5B', SW: '#B98A4E', W: '#7E8FC9', NW: '#A9B3C4', C: '#EBC94B' };
// One colour for a room judged by several rules: its own place in the house, not the bed or the door in it.
export const roomLevels = (v: VastuReview, floor: number) => { const out = new Map<string, VastuFinding>(); for (const x of v.findings) if (x.floor === floor && x.room && x.shares.length && x.rule !== 'display' && !out.has(x.room)) out.set(x.room, x); return out; };

const path = (ctx: CanvasRenderingContext2D, pts: Pt[]) => { ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); };
let drawn: VastuReview | null = null; // the review of the frame being drawn
// Under the walls and furniture, in plan coordinates.
export function drawZones(ctx: CanvasRenderingContext2D, st: Studio, px: (n: number) => number) {
  const m = st.vastu; drawn = null; if (!m.on) return;
  const frame = buildingFrame(st.doc); if (!frame) return;
  drawn = reviewVastu(st.doc, true);
  ctx.save();
  if (m.colours === 'zones') { ctx.globalAlpha = 0.3; for (const z of zoneCells(frame)) { path(ctx, z.pts); ctx.fillStyle = ZONE_COLOR[z.zone]; ctx.fill(); } }
  if (m.colours === 'rooms') { ctx.globalAlpha = 0.34; const levels = roomLevels(drawn, st.fi); for (const r of st.doc.floors[st.fi].rooms) { const x = levels.get(r.id); if (x) { path(ctx, r.pts); ctx.fillStyle = LEVEL_COLOR[x.level]; ctx.fill(); } } }
  ctx.globalAlpha = 1;
  if (m.grid) for (let n = 0; n < m.grid * m.grid; n++) {
    path(ctx, cellPts(frame, m.grid, n % m.grid, Math.floor(n / m.grid)));
    ctx.strokeStyle = m.grid === 9 ? 'rgba(101,52,220,0.35)' : 'rgba(101,52,220,0.6)'; ctx.lineWidth = px(m.grid === 9 ? 0.8 : 1.4); ctx.setLineDash(m.grid === 9 ? [] : [px(7), px(5)]); ctx.stroke(); ctx.setLineDash([]);
  }
  if (m.grid === 9) for (const z of zoneCells(frame)) { path(ctx, z.pts); ctx.strokeStyle = 'rgba(101,52,220,0.75)'; ctx.lineWidth = px(1.8); ctx.stroke(); }
  ctx.restore();
}
// Over everything, in screen pixels: the zone names, the padas when there is room for them, and the warning signs.
export function drawSigns(ctx: CanvasRenderingContext2D, st: Studio) {
  const m = st.vastu, frame = m.on ? buildingFrame(st.doc) : null; if (!frame || !drawn) return;
  const tr = (s: string) => window.STUDIO_TR?.(s) ?? s;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const middle = (pts: Pt[]) => toScreen(st, { x: pts.reduce((n, p) => n + p.x, 0) / 4, y: pts.reduce((n, p) => n + p.y, 0) / 4 });
  if (m.grid === 9 && Math.min(frame.w, frame.h) / 9 * st.view.s > 46) for (let n = 0; n < 81; n++) { const pada = padaAt(n % 9, Math.floor(n / 9)), p = middle(cellPts(frame, 9, n % 9, Math.floor(n / 9))); if (!pada.outer) continue; ctx.font = '600 8px system-ui, sans-serif'; ctx.fillStyle = pada.door ? '#4B2BB0' : 'rgba(75,43,176,0.6)'; ctx.fillText(pada.name, p.x, p.y); }
  if (m.grid || m.colours === 'zones') for (const z of zoneCells(frame)) {
    // In the cell's north-west corner, away from the room names.
    const c = middle(z.pts), a = toScreen(st, z.pts[0]), p = { x: a.x + (c.x - a.x) * 0.24, y: a.y + (c.y - a.y) * 0.2 };
    if (Math.hypot(c.x - a.x, c.y - a.y) < 26) continue;
    ctx.font = '800 10px system-ui, sans-serif'; const text = tr(z.zone === 'C' ? 'Centre' : z.zone), w = ctx.measureText(text).width + 10;
    ctx.fillStyle = 'rgba(101,52,220,0.82)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(p.x - w / 2, p.y - 8, w, 16, 8); else ctx.rect(p.x - w / 2, p.y - 8, w, 16); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(text, p.x, p.y + 0.5);
  }
  if (!m.marks) return;
  const used: Pt[] = [];
  for (const x of drawn.findings) {
    if (x.floor !== st.fi || (x.level !== 'conflict' && x.level !== 'less')) continue;
    const at = spotOf(st.doc, x); if (!at) continue;
    const p = toScreen(st, at); if (x.room) p.y -= 34;
    while (used.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 18)) p.x += 19;
    used.push({ ...p });
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = LEVEL_COLOR[x.level]; ctx.beginPath(); ctx.arc(p.x, p.y, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '800 12px system-ui, sans-serif'; ctx.fillText('!', p.x, p.y + 0.5);
  }
}
