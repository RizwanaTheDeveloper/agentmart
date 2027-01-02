import { t } from '../i18n';
import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, PixelRatio, Platform, Pressable, useWindowDimensions, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Polygon, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { AppText as Text } from '../AppText';
import { ScrollLock } from '../scroll-lock';
import { colors } from '../theme';
import { cleanNorth } from './compass';
import Compass from './CompassRose';
import { planToDoc } from './convert';
import { plotLabel, secondRoad, type ArchStyle, type Door, type Floor, type Opening, type Plan, type PlanInput, type Room } from './engine';
import { bounds, CM_PER_FT, floorWalls, gardenTrees, railings, type DocItem, type PlanDoc } from './model';
import { drawnSize, follow, maxDrawnZoom, redrawAt, settle, wholePlan, zoomOf, type Frame, type Gesture, type PlanView } from './pinch';
import { roomStairs } from './stairs';
import { outsideStairs } from './outside-stairs';
import { FURN_LINE as FURN, symbolOf } from './symbols';
import { boxCorners, isFlat, itemBoxes } from './validate';

// Room colours per style: cool greys and glass blues for modern, the app's lavender for present-day, terracotta and earth for old / traditional.
const PAVED = '#EFEAE2'; // open floors people walk on: terraces, balconies
const OUTSIDE = { garden: '#D7F0DA', pool: '#BFE6FF' };
const PALETTES: Record<ArchStyle, Record<Room['kind'], string>> = {
  contemporary: { room: '#F6F0FC', bath: '#DDEEFF', bed: '#E6DCFB', kitchen: '#FFE3CF', pooja: '#FFE08A', stairs: '#D8D0EE', open: '#FFFFFF', living: '#FBDDF3', parking: '#ECEAF1', hall: '#EDE2FF', unit: '#E4ECFF', lift: '#D8D0EE', ...OUTSIDE },
  modern: { room: '#F2F4F7', bath: '#DCEFF7', bed: '#E3E8EF', kitchen: '#F4EDE4', pooja: '#FBE9B5', stairs: '#D5DAE1', open: '#FFFFFF', living: '#E7EEF6', parking: '#ECEDEF', hall: '#E1E7F0', unit: '#E6F0F7', lift: '#D5DAE1', ...OUTSIDE },
  traditional: { room: '#FBF1E4', bath: '#E3EEF0', bed: '#F6E2CC', kitchen: '#F9D9C0', pooja: '#FFE08A', stairs: '#E8D7C3', open: '#FFFFFF', living: '#F7E6D3', parking: '#EFE9E2', hall: '#F3DFC8', unit: '#F5E9DA', lift: '#E8D7C3', ...OUTSIDE },
};
const SHORT: Record<string, string> = { 'Main bedroom': 'Master', 'Dining / lounge': 'Dining', 'Living room': 'Living', 'Family lounge': 'Lounge', 'Lounge / study': 'Lounge', 'Foyer / sit-out': 'Foyer', 'Foyer / living': 'Foyer', 'Foyer / family room': 'Foyer', 'Study / store': 'Study', 'Study / sit-out': 'Study', 'Family room': 'Family', 'Front balcony': 'Balcony', 'Linen store': 'Store', Bedroom: 'Bed' };
const WALL = '#2E2945', DOOR = '#C923C3', EXIT = '#0B7A45';
// The rooms keep their light colours in the dark theme (it is a drawing on paper), so what is drawn on them stays dark too.
const PAPER_INK = '#2E2945', PAPER_MUTED = '#5E5872', PAPER_DANGER = '#AA354D';
const WALL_BY_STYLE: Record<ArchStyle, string> = { modern: '#2B3340', contemporary: WALL, traditional: '#6B4A33' };
const textWidth = (text: string, size: number) => text.length * size * 0.56;
const ft = (v: number) => `${Math.round(v * 10) / 10}`;
const feetInches = (v: number) => { const total = Math.round(v * 12), f = Math.floor(total / 12), i = total % 12; return i ? `${f}'${i}"` : `${f}'`; };

// Picks a label that fits inside a room of the given pixel size: full name, short name, rotated, then null (numbered instead).
function fitLabel(name: string, w: number, h: number): { text: string; size: number; rotate: boolean } | null {
  const pad = 6, candidates = [t(name), t(SHORT[name] || name.replace(/^Bedroom /, 'Bed '))];
  for (const size of [10, 9, 8]) for (const text of candidates) if (textWidth(text, size) <= w - pad && size + 2 <= h) return { text, size, rotate: false };
  for (const size of [9, 8]) for (const text of candidates) if (textWidth(text, size) <= h - pad && size + 2 <= w) return { text, size, rotate: true };
  return null;
}

// Where a label may go in its room, from the middle (0, 0) to the edges (±1), nearest first.
const LABEL_SPOTS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].flatMap(u => [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map(v => [u, v])).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));

// The margin round the plot (dimensions, road) and the strip below it (scale bar), in pixels at any zoom.
const PAD = 46, FOOT = 18;
// The largest drawing kept in memory on a phone, in screen pixels (4 bytes each). Android stops the app near 100 MB.
const MAX_PIXELS = 12e6;
// How the plan fits a window: by its width, and also by its height when `fitH` is given.
function frameOf(plan: Plan, w: number, h: number, fitH?: number): Frame {
  const size = { plotE: plan.plotE, plotN: plan.plotN, pad: PAD, foot: FOOT, fit: Math.max(1, Math.min((w - PAD * 2) / plan.plotE, fitH ? (fitH - PAD * 2 - FOOT) / plan.plotN : Infinity)) };
  return { ...size, w, h, maxDrawn: Platform.OS === 'web' ? Infinity : maxDrawnZoom(size, PixelRatio.get(), MAX_PIXELS) };
}
// The rooms too small for a name at this scale: the drawing numbers them and the list below it names them.
const labelFor = (r: Room, scale: number) => fitLabel(r.kind === 'open' ? 'Open' : r.name, r.inner.w * scale - 4, r.inner.h * scale - 4);
const numbered = (floor: Floor, scale: number) => floor.rooms.filter(r => r.kind !== 'open' && !labelFor(r, scale));

// The floor as the 2D editor and the 3D view know it: the preview draws the same furniture, stairs, railings and trees, at the
// same places and sizes. k: pixels per centimetre; the pieces are drawn in centimetres from the plot's corner.
function piece(it: Pick<DocItem, 'cat' | 'x' | 'y' | 'rot' | 'w' | 'd'>, key: string, k: number) {
  const line = 0.8 / k;
  return <G key={key} transform={`translate(${it.x} ${it.y}) rotate(${it.rot})`}>{symbolOf(it).map((m, n) => {
    const look = { fill: m.fill ?? 'none', stroke: m.stroke ?? FURN, strokeWidth: m.heavy ? line * 2 : line, strokeDasharray: m.dash ? `${2 / k} ${2 / k}` : undefined };
    return m.t === 'rect' ? <Rect key={n} x={m.x} y={m.y} width={m.w} height={m.h} rx={m.r ?? 0} {...look} />
      : m.t === 'oval' ? <Ellipse key={n} cx={m.x} cy={m.y} rx={m.rx} ry={m.ry} {...look} />
      : m.t === 'line' ? <Line key={n} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} {...look} />
      : <Polygon key={n} points={m.pts.map(q => q.join(',')).join(' ')} {...look} />;
  })}</G>;
}
const Contents = memo(function Contents({ doc, level, k }: { doc: PlanDoc; level: number; k: number }) {
  const f = doc.floors[level], line = 0.7 / k;
  if (!f) return null;
  const segs = floorWalls(f), outer = outsideStairs(doc);
  const arrow = (up: { x: number; y: number }[]) => {
    const a = up[up.length - 2], b = up[up.length - 1], ang = a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0, hd = 6 / k;
    return !!a && !!b && <G><Polyline points={up.map(q => `${q.x},${q.y}`).join(' ')} fill="none" stroke={PAPER_INK} strokeWidth={1 / k} /><Polygon points={[[b.x, b.y], [b.x - hd * Math.cos(ang - 0.4), b.y - hd * Math.sin(ang - 0.4)], [b.x - hd * Math.cos(ang + 0.4), b.y - hd * Math.sin(ang + 0.4)]].map(q => q.join(',')).join(' ')} fill={PAPER_INK} /></G>;
  };
  return <G>
    {/* Stairs outside the house: this floor's flights, on their whole footprint. */}
    {!!outer && <G>
      <Rect x={outer.rect.x} y={outer.rect.y} width={outer.rect.w} height={outer.rect.h} fill={PAVED} stroke={FURN} strokeWidth={line} />
      {[...outer.landings, ...outer.steps].filter(q => q.storey === level).map((q, n) => <Rect key={n} x={q.x} y={q.y} width={q.w} height={q.h} fill="#fff" stroke={FURN} strokeWidth={line} />)}
      {arrow(outer.ups[level] ?? [])}
    </G>}
    {f.rooms.map(r => {
      const sp = roomStairs(doc, level, r); if (!sp) return null;
      return <G key={r.id}>
        {[...sp.steps, ...(sp.landing ? [sp.landing] : [])].map((q, n) => <Rect key={n} x={q.x} y={q.y} width={q.w} height={q.h} fill="none" stroke={FURN} strokeWidth={line} />)}
        {arrow(sp.up)}
      </G>;
    })}
    {f.rooms.filter(r => r.kind === 'lift').map(r => { const b = bounds(r.pts), m = f.int; return <G key={r.id}><Line x1={b.x + m} y1={b.y + m} x2={b.x + b.w - m} y2={b.y + b.h - m} stroke={FURN} strokeWidth={line} /><Line x1={b.x + b.w - m} y1={b.y + m} x2={b.x + m} y2={b.y + b.h - m} stroke={FURN} strokeWidth={line} /></G>; })}
    {f.rooms.flatMap(r => gardenTrees(f, r).map((q, n) => piece({ cat: 'tree', x: q.x, y: q.y, w: q.r * 2, d: q.r * 2, rot: 0 }, `${r.id}t${n}`, k)))}
    {railings(doc, level, segs).map((q, n) => <G key={`rail${n}`}><Line x1={q.a.x} y1={q.a.y} x2={q.b.x} y2={q.b.y} stroke={PAPER_INK} strokeWidth={8} /><Line x1={q.a.x} y1={q.a.y} x2={q.b.x} y2={q.b.y} stroke="#fff" strokeWidth={4} /></G>)}
    {[...f.items.filter(isFlat), ...f.items.filter(it => !isFlat(it))].map(it => piece(it, it.id, k))}
  </G>;
});

// Compass-aligned drawing generated from the plan geometry: north is up unless the plot is turned (input.north). Plot, margins, road, walls with thickness,
// doors with their swing, windows, dimension chains, clear room sizes, compass and scale bar.
// scale: pixels per foot. Memoised, because drawing it is slow: a pinch enlarges the drawing it has and draws once at the end.
const Drawing = memo(function Drawing({ plan, input, doc, floor, scale }: { plan: Plan; input: PlanInput; doc: PlanDoc; floor: Floor; scale: number }) {
  const road = plan.roadSide, ink = colors.ink, muted = colors.muted, b = plan.shell || plan.build;
  const arch: ArchStyle = input.arch || 'contemporary', FILL = PALETTES[arch], wall = WALL_BY_STYLE[arch];
  const pad = PAD, drawW = pad * 2 + plan.plotE * scale;
  const sx = (v: number) => pad + v * scale, sy = (v: number) => pad + v * scale;
  const plotW = plan.plotE * scale, plotH = plan.plotN * scale, height = pad * 2 + plotH + FOOT;
  const bandOf = (side: typeof road) => side === 'N' ? { x: pad, y: 4, w: plotW, h: 14 } : side === 'S' ? { x: pad, y: pad + plotH + 28, w: plotW, h: 14 }
    : side === 'W' ? { x: 4, y: pad, w: 14, h: plotH } : { x: pad + plotW + 28, y: pad, w: 14, h: plotH };
  const roadRect = bandOf(road), road2 = secondRoad(input), band2 = road2 && bandOf(road2), north = cleanNorth(input.north);
  // Dimension chains go on the sides that do not carry the road band.
  const chainTop = road !== 'N' && road2 !== 'N', chainLeft = road !== 'W' && road2 !== 'W';
  const yChain = (level: number) => chainTop ? pad - 10 - level * 14 : pad + plotH + 10 + level * 14;
  const xChain = (level: number) => chainLeft ? pad - 10 - level * 14 : pad + plotW + 10 + level * 14;
  const margin = (v: number) => `${ft(v)} ft`;
  // Margin labels for a rectangular plot; an irregular one shows its boundary and its area inside the setbacks instead.
  const marks = plan.outline ? [] : (['N', 'S', 'E', 'W'] as const).filter(s => plan.setbacks[s] * scale >= 24);
  const poly = (pts: { x: number; y: number }[]) => pts.map(p => `${sx(p.x)},${sy(p.y)}`).join(' ');

  const dimH = (x1: number, x2: number, y: number, label: string, key: string, size = 8.5) => <G key={key}>
    <Line x1={sx(x1)} y1={y} x2={sx(x2)} y2={y} stroke={ink} strokeWidth={0.8} />
    {[x1, x2].map((x, k) => <Line key={k} x1={sx(x) - 3} y1={y + 3} x2={sx(x) + 3} y2={y - 3} stroke={ink} strokeWidth={1.2} />)}
    {textWidth(label, size) < (x2 - x1) * scale - 2 && <SvgText x={(sx(x1) + sx(x2)) / 2} y={y - 3} fontSize={size} fill={ink} textAnchor="middle">{label}</SvgText>}
  </G>;
  const dimV = (y1: number, y2: number, x: number, label: string, key: string, size = 8.5) => <G key={key}>
    <Line x1={x} y1={sy(y1)} x2={x} y2={sy(y2)} stroke={ink} strokeWidth={0.8} />
    {[y1, y2].map((y, k) => <Line key={k} x1={x - 3} y1={sy(y) + 3} x2={x + 3} y2={sy(y) - 3} stroke={ink} strokeWidth={1.2} />)}
    {textWidth(label, size) < (y2 - y1) * scale - 2 && <SvgText x={x - 3} y={(sy(y1) + sy(y2)) / 2} fontSize={size} fill={ink} textAnchor="middle" transform={`rotate(-90 ${x - 3} ${(sy(y1) + sy(y2)) / 2})`}>{label}</SvgText>}
  </G>;

  // The EXIT sign beside the emergency exit, just outside the wall.
  const exitSign = (d: Door, cx: number, cy: number, w: number, thick: number) => {
    const text = t('EXIT'), long = textWidth(text, 8) + 10, high = 12, flat = d.wall === 'h', out = (flat ? d.y < b.y + b.h / 2 : d.x < b.x + b.w / 2) ? -1 : 1;
    const end = (flat ? cx : cy) + w / 2 + 3 + long <= (flat ? sx(b.x + b.w) : sy(b.y + b.h)) ? 1 : -1, along = end * (w / 2 + 3 + long / 2), off = out * (thick / 2 + 2 + high / 2), x = cx + (flat ? along : off), y = cy + (flat ? off : along);
    return <G transform={flat ? undefined : `rotate(-90 ${x} ${y})`}><Rect x={x - long / 2} y={y - high / 2} width={long} height={high} rx={3} fill={EXIT} /><SvgText x={x} y={y + 3} fontSize={8} fontWeight="700" fill="#fff" textAnchor="middle">{text}</SvgText></G>;
  };
  const doorEl = (d: Door) => {
    const t = d.t * scale, w = d.width * scale, cx = sx(d.x), cy = sy(d.y), horizontal = d.wall === 'h';
    const slides = drawn?.openings[floor.doors.findIndex(q => q.id === d.id)]?.style === 'sliding';
    const gap = horizontal ? { x: cx - w / 2, y: cy - t / 2, w, h: t } : { x: cx - t / 2, y: cy - w / 2, w: t, h: w };
    const plain = <Rect x={gap.x} y={gap.y} width={gap.w} height={gap.h} fill="#fff" />;
    // An open way through has no leaf; some doors slide (a lift, a small dressing room); the main door has two leaves.
    if (d.open) return <G key={d.id}>{plain}</G>;
    if (slides) return <G key={d.id}>{plain}<Line x1={horizontal ? gap.x : cx} y1={horizontal ? cy : gap.y} x2={horizontal ? gap.x + w : cx} y2={horizontal ? cy : gap.y + w} stroke={PAPER_INK} strokeWidth={1.1} /></G>;
    if (d.entry) return <G key={d.id}>{plain}{[-1, 1].map(e => {
      const hx = horizontal ? cx + e * w / 2 : cx, hy = horizontal ? cy : cy + e * w / 2, tx = hx + d.swing.x * w / 2, ty = hy + d.swing.y * w / 2, turn = (tx - hx) * (cy - hy) - (ty - hy) * (cx - hx) > 0 ? 1 : 0;
      return <G key={e}><Line x1={hx} y1={hy} x2={tx} y2={ty} stroke={DOOR} strokeWidth={1.8} /><Path d={`M ${tx} ${ty} A ${w / 2} ${w / 2} 0 0 ${turn} ${cx} ${cy}`} stroke={DOOR} strokeWidth={0.7} fill="none" opacity={0.75} /></G>;
    })}</G>;
    const sign = d.hinge === 'lo' ? -1 : 1;
    const hinge = horizontal ? { x: cx + sign * w / 2, y: cy } : { x: cx, y: cy + sign * w / 2 };
    const closed = horizontal ? { x: cx - sign * w / 2, y: cy } : { x: cx, y: cy - sign * w / 2 };
    const leaf = { x: hinge.x + d.swing.x * w, y: hinge.y + d.swing.y * w };
    const v1 = { x: leaf.x - hinge.x, y: leaf.y - hinge.y }, v2 = { x: closed.x - hinge.x, y: closed.y - hinge.y };
    const sweep = v1.x * v2.y - v1.y * v2.x > 0 ? 1 : 0, line = d.exit ? EXIT : PAPER_INK;
    return <G key={d.id}>
      {plain}
      <Line x1={hinge.x} y1={hinge.y} x2={leaf.x} y2={leaf.y} stroke={line} strokeWidth={d.exit ? 2 : 1.1} />
      <Path d={`M ${leaf.x} ${leaf.y} A ${w} ${w} 0 0 ${sweep} ${closed.x} ${closed.y}`} stroke={line} strokeWidth={0.7} strokeDasharray="2 2" fill="none" opacity={0.75} />
      {d.exit && exitSign(d, cx, cy, w, t)}
    </G>;
  };
  const windowEl = (o: Opening) => {
    if (o.type === 'vent') { const x = sx(o.x), y = sy(o.y), s = 4; return <G key={o.id}><Rect x={x - s} y={y - s} width={s * 2} height={s * 2} fill="none" stroke={PAPER_MUTED} strokeWidth={0.8} /><Line x1={x - s} y1={y - s} x2={x + s} y2={y + s} stroke={PAPER_MUTED} strokeWidth={0.8} /><Line x1={x - s} y1={y + s} x2={x + s} y2={y - s} stroke={PAPER_MUTED} strokeWidth={0.8} /></G>; }
    const t = o.t * scale, w = o.width * scale, cx = sx(o.x), cy = sy(o.y), horizontal = o.wall === 'h';
    return horizontal
      ? <G key={o.id}><Rect x={cx - w / 2} y={cy - t / 2} width={w} height={t} fill="#fff" stroke={PAPER_INK} strokeWidth={0.8} /><Line x1={cx - w / 2} y1={cy} x2={cx + w / 2} y2={cy} stroke="#4A90D9" strokeWidth={1.4} /></G>
      : <G key={o.id}><Rect x={cx - t / 2} y={cy - w / 2} width={t} height={w} fill="#fff" stroke={PAPER_INK} strokeWidth={0.8} /><Line x1={cx} y1={cy - w / 2} x2={cx} y2={cy + w / 2} stroke="#4A90D9" strokeWidth={1.4} /></G>;
  };

  // Doors and windows sit in the middle of their wall, as in the editor (the generator measures outer walls on their outside face).
  const drawn = doc.floors[plan.floors.indexOf(floor)], onWall = <T extends { x: number; y: number }>(o: T, k: number): T => { const q = drawn?.openings[k]; return q ? { ...o, x: q.x / CM_PER_FT, y: q.y / CM_PER_FT } : o; };
  const doors = floor.doors.map(onWall), glass = floor.windows.filter(o => o.type === 'window').map((o, k) => onWall(o, floor.doors.length + k)), vents = floor.windows.filter(o => o.type !== 'window');
  const pieces = (drawn?.items ?? []).filter(it => !isFlat(it)).flatMap(itemBoxes).map(q => { const c = boxCorners(q), xs = c.map(p => sx(p.x / CM_PER_FT)), ys = c.map(p => sy(p.y / CM_PER_FT)); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });

  // Label placement: names and clear sizes sit in the middle of the clear room; rooms too small for any label get a number.
  const small = numbered(floor, scale);
  const labels = floor.rooms.map(r => {
    const w = r.inner.w * scale, h = r.inner.h * scale, x = sx(r.inner.x), y = sy(r.inner.y), cx = x + w / 2, cy = y + h / 2;
    const open = r.kind === 'open', fit = labelFor(r, scale);
    const dimText = `${feetInches(r.inner.w)} × ${feetInches(r.inner.h)}`;
    const showDim = !open && !!fit && !fit.rotate && textWidth(dimText, 8) <= w - 6 && h >= 36;
    const n = small.indexOf(r) + 1;
    // Keep the label clear of the furniture and of the door swings that open into this room: try places from the middle outwards, take the least overlap.
    let lx = cx, ly = cy;
    if (fit && !open) {
      const tw = Math.max(textWidth(fit.text, fit.size), showDim ? textWidth(dimText, 8) : 0), th = showDim ? fit.size + 14 : fit.size + 2;
      const bw = fit.rotate ? th : tw, bh = fit.rotate ? tw : th, mx = Math.max(0, (w - bw) / 2), my = Math.max(0, (h - bh) / 2);
      const boxes = doors.filter(d => d.room === r.id).map(d => {
        const dw = d.width * scale, dx = sx(d.x), dy = sy(d.y);
        return d.wall === 'h' ? { x0: dx - dw / 2 - 2, x1: dx + dw / 2 + 2, y0: Math.min(dy, dy + d.swing.y * dw) - 2, y1: Math.max(dy, dy + d.swing.y * dw) + 2 }
          : { x0: Math.min(dx, dx + d.swing.x * dw) - 2, x1: Math.max(dx, dx + d.swing.x * dw) + 2, y0: dy - dw / 2 - 2, y1: dy + dw / 2 + 2 };
      }).concat(pieces.filter(q => q.x1 > x && q.x0 < x + w && q.y1 > y && q.y0 < y + h));
      let best = Infinity;
      for (const [ox, oy] of LABEL_SPOTS.map(([u, v]) => [u * mx, v * my])) {
        const bx0 = cx + ox - bw / 2, bx1 = cx + ox + bw / 2, by0 = cy + oy - bh / 2, by1 = cy + oy + bh / 2;
        const hit = boxes.reduce((a, q) => a + Math.max(0, Math.min(bx1, q.x1) - Math.max(bx0, q.x0)) * Math.max(0, Math.min(by1, q.y1) - Math.max(by0, q.y0)), 0);
        if (hit < best - 0.5) { best = hit; lx = cx + ox; ly = cy + oy; }
        if (best === 0) break;
      }
    }
    return { r, w, h, x, y, cx: lx, cy: ly, fit, open, showDim, dimText, n };
  });
  const barFt = plan.plotE >= 40 ? 10 : 5;

  return <Svg width={drawW} height={height} accessibilityLabel={north ? t('Floor plan, {v0}, north turned {v2}°, road on the {v1} side', { v0: floor.label, v1: input.facing.toLowerCase(), v2: north }) : t('Floor plan, {v0}, north up, road on the {v1} side', { v0: floor.label, v1: input.facing.toLowerCase() })}>
          <Defs><LinearGradient id="plot" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#EFE7FB" /><Stop offset="1" stopColor="#FDE6F3" /></LinearGradient></Defs>
          {plan.outline ? <G><Polygon points={poly(plan.outline)} fill="url(#plot)" stroke="#B9A4E6" strokeWidth={1.2} />{!!plan.buildOutline?.length && <Polygon points={poly(plan.buildOutline)} fill="none" stroke="#E0A3B8" strokeDasharray="5 4" />}</G>
            : <Rect x={pad} y={pad} width={plotW} height={plotH} fill="url(#plot)" stroke="#B9A4E6" strokeDasharray="5 4" />}
          <Rect x={roadRect.x} y={roadRect.y} width={roadRect.w} height={roadRect.h} rx={3} fill={colors.deep} />
          {band2 && <><Rect x={band2.x} y={band2.y} width={band2.w} height={band2.h} rx={3} fill={colors.deep} /><SvgText x={band2.x + band2.w / 2} y={band2.y + band2.h / 2 + 3} fontSize={9} fill="#fff" textAnchor="middle" transform={road2 === 'E' || road2 === 'W' ? `rotate(${road2 === 'E' ? 90 : -90} ${band2.x + band2.w / 2} ${band2.y + band2.h / 2})` : undefined}>{t('SECOND ROAD').toUpperCase()}</SvgText></>}
          <SvgText x={roadRect.x + roadRect.w / 2} y={roadRect.y + roadRect.h / 2 + 3} fontSize={9} fill="#fff" textAnchor="middle" transform={road === 'E' || road === 'W' ? `rotate(${road === 'E' ? 90 : -90} ${roadRect.x + roadRect.w / 2} ${roadRect.y + roadRect.h / 2})` : undefined}>{t('ROAD · {v0} FACING', { v0: input.facing }).toUpperCase()}</SvgText>
          {marks.map(s => {
            const v = plan.setbacks[s], horizontal = s === 'N' || s === 'S';
            const cx = horizontal ? sx(plan.plotE / 2) : s === 'W' ? pad + v * scale / 2 : pad + plotW - v * scale / 2;
            const cy = !horizontal ? sy(plan.plotN / 2) : s === 'N' ? pad + v * scale / 2 : pad + plotH - v * scale / 2;
            return <SvgText key={s} x={cx} y={cy + 3} fontSize={8} fill={PAPER_MUTED} textAnchor="middle" transform={horizontal ? undefined : `rotate(-90 ${cx} ${cy})`}>{margin(v)}</SvgText>;
          })}
          {plan.parking && !floor.rooms.some(q => q.kind === 'parking') && <G>
            <Rect x={sx(plan.parking.x)} y={sy(plan.parking.y)} width={plan.parking.w * scale} height={plan.parking.h * scale} fill={plan.parking.fits ? 'rgba(101,52,220,0.10)' : 'rgba(217,54,54,0.10)'} stroke={plan.parking.fits ? PAPER_INK : PAPER_DANGER} strokeDasharray="4 3" />
            <SvgText x={sx(plan.parking.x + plan.parking.w / 2)} y={sy(plan.parking.y + plan.parking.h / 2) + 3} fontSize={8} fill={plan.parking.fits ? PAPER_INK : PAPER_DANGER} textAnchor="middle">{t(plan.parking.fits ? 'Car bay' : 'Car bay: too shallow')}</SvgText>
          </G>}
          {/* Walls: the building footprint is wall colour; each clear room is painted over it, so the gaps left are the real wall thickness. */}
          {labels.filter(({ r }) => r.outside).map(({ r, w, h, x, y }) => <Rect key={r.id} x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} fill={FILL[r.kind]} />)}
          <Rect x={sx(b.x)} y={sy(b.y)} width={b.w * scale} height={b.h * scale} fill={wall} />
          {labels.filter(({ r }) => !r.outside).map(({ r, w, h, x, y }) => <Rect key={r.id} x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} fill={r.outdoor && /terrace|balcony|sit-out/i.test(r.name) ? PAVED : FILL[r.kind]} />)}
          <G transform={`translate(${pad} ${pad}) scale(${scale / CM_PER_FT})`}><Contents doc={doc} level={plan.floors.indexOf(floor)} k={scale / CM_PER_FT} /></G>
          {[...glass, ...vents].map(windowEl)}
          {doors.map(doorEl)}
          {labels.map(({ r, cx, cy, fit, open, showDim, dimText, n, w, h }) => <G key={`l-${r.id}`}>
            {!!fit && !open && <SvgText x={cx} y={cy + (showDim ? -2 : fit.size * 0.35)} fontSize={fit.size} fontWeight="600" stroke="#fff" strokeWidth={3} strokeOpacity={0.85} fill="#fff" textAnchor="middle" transform={fit.rotate ? `rotate(-90 ${cx} ${cy})` : undefined}>{fit.text}</SvgText>}
            {!!fit && <SvgText x={cx} y={cy + (showDim ? -2 : fit.size * 0.35)} fontSize={fit.size} fontWeight="600" fill={PAPER_INK} textAnchor="middle" transform={fit.rotate ? `rotate(-90 ${cx} ${cy})` : undefined}>{open ? '' : fit.text}</SvgText>}
            {showDim && <SvgText x={cx} y={cy + 10} fontSize={8} fill={PAPER_MUTED} textAnchor="middle">{dimText}</SvgText>}
            {!!n && <G><Circle cx={cx} cy={cy} r={7} fill="#fff" stroke={PAPER_INK} strokeWidth={0.8} /><SvgText x={cx} y={cy + 3} fontSize={8} fontWeight="700" fill={PAPER_INK} textAnchor="middle">{n}</SvgText></G>}
          </G>)}
          {/* Dimension chains: column widths, then overall building width; row heights, then overall building depth (centre-line sizes). */}
          {plan.cols.slice(0, -1).map((x, k) => dimH(x, plan.cols[k + 1], yChain(0), ft(plan.cols[k + 1] - x), `c${k}`))}
          {dimH(b.x, b.x + b.w, yChain(1), t('{v0} overall', { v0: feetInches(b.w) }), 'cw', 9)}
          {plan.rows.slice(0, -1).map((y, k) => dimV(y, plan.rows[k + 1], xChain(0), ft(plan.rows[k + 1] - y), `r${k}`))}
          {dimV(b.y, b.y + b.h, xChain(1), t('{v0} overall', { v0: feetInches(b.h) }), 'rh', 9)}
          <SvgText x={sx(plan.plotE / 2)} y={chainTop ? height - 6 : 14} fontSize={9} fill={muted} textAnchor="middle">{t(plan.outline ? `Plot: ${plotLabel(input)}` : `Plot ${ft(plan.plotE)} × ${ft(plan.plotN)} ft`)}</SvgText>
          {/* Scale bar */}
          <G transform={`translate(${pad} ${height - 10})`}><Line x1={0} y1={0} x2={barFt * scale} y2={0} stroke={ink} strokeWidth={2} /><Line x1={0} y1={-3} x2={0} y2={3} stroke={ink} /><Line x1={barFt * scale} y1={-3} x2={barFt * scale} y2={3} stroke={ink} /><SvgText x={barFt * scale + 5} y={3} fontSize={8} fill={muted}>{`${barFt} ft`}</SvgText></G>
        </Svg>;
});

// What the colours mean, and the names of the numbered rooms.
function Legend({ floor, arch, scale }: { floor: Floor; arch: ArchStyle; scale: number }) {
  const small = numbered(floor, scale), wall = WALL_BY_STYLE[arch], muted = colors.muted;
  return <View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {[['Door (swing shown)', DOOR], ...(floor.doors.some(d => d.exit) ? [['Emergency exit', EXIT]] : []), ['Window', '#4A90D9'], ['Wall', wall], ['Furniture (indicative)', FURN], ...(floor.rooms.some(r => r.outside) ? [['Garden / open', '#A8DDB0']] : [])].map(([label, c]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 12, height: 5, borderRadius: 2, backgroundColor: c, borderWidth: 0.5, borderColor: colors.muted }} /><Text style={{ fontSize: 11, color: muted }}>{label}</Text></View>)}
    </View>
    {small.length > 0 && <Text style={{ fontSize: 11, color: muted, marginTop: 4 }}>{small.map((r, k) => `${k + 1} = ${t(r.name)}`).join(' · ')}</Text>}
  </View>;
}

const iconBtn = () => ({ width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' } as const);

function Controls({ setZoom, onExpand }: { setZoom: (f: (z: number) => number) => void; onExpand?: () => void }) {
  const btns: [React.ComponentProps<typeof Ionicons>['name'], () => void, string][] = [['remove', () => setZoom(z => z - 0.5), 'Zoom out'], ['scan-outline', () => setZoom(() => 1), 'Fit to screen'], ['add', () => setZoom(z => z + 0.5), 'Zoom in']];
  if (onExpand) btns.push(['expand-outline', onExpand, 'Open full screen']);
  return <>{btns.map(([icon, onPress, label]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} style={iconBtn()}><Ionicons name={icon} size={18} color={colors.ink} /></Pressable>)}</>;
}

// The zoom and place of a plan in its window. During a gesture only the drawing's position and size change; when the fingers
// lift it is drawn once more, sharp, at the zoom reached.
function usePlanView(frame: Frame, about: unknown) {
  const [state, setState] = useState<{ about: unknown; view: PlanView } | null>(null);
  const view = state && state.about === about ? settle(frame, state.view) : wholePlan(frame);
  const setView = (v: PlanView) => setState({ about, view: v });
  return { frame, view, zoom: zoomOf(view), setView, setZoom: (f: (z: number) => number) => setView(redrawAt(frame, view, f(zoomOf(view)), { x: frame.w / 2, y: frame.h / 2 })) };
}

// The window the plan is seen through. Two fingers always belong to the plan. One finger moves it when it is zoomed in, and
// otherwise scrolls the page; on a card nearly as tall as the screen it still scrolls the page once the plan's edge is reached.
function PlanWindow({ pane, plan, input, doc, floor, tall }: { pane: ReturnType<typeof usePlanView>; plan: Plan; input: PlanInput; doc: PlanDoc; floor: Floor; tall?: boolean }) {
  const { frame, view, zoom, setView } = pane, lockScroll = useContext(ScrollLock);
  const gesture = useRef<Gesture | null>(null), began = useRef({ x: 0, y: 0 });
  useEffect(() => () => lockScroll(false), [lockScroll]);
  const zoomed = zoom > 1.001, size = drawnSize(frame, view.drawn);
  const two = (e: GestureResponderEvent) => e.nativeEvent.touches.length > 1;
  const canMove = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent, dx = locationX - began.current.x, dy = locationY - began.current.y;
    if (!zoomed || Math.hypot(dx, dy) < 2) return false;
    return Math.abs(dx) >= Math.abs(dy) || (dy > 0 ? view.y < -1 : view.y > frame.h - size.h * view.scale + 1);
  };
  const end = () => {
    const g = gesture.current; gesture.current = null; lockScroll(false);
    if (g) setView(redrawAt(frame, g.last, zoomOf(g.last), g.mid));
  };
  // The browser must leave the fingers to the plan too (web only; there is no such style on a phone).
  const web = Platform.OS === 'web' ? { touchAction: zoomed && !tall ? 'none' : 'pan-y', cursor: zoomed ? 'grab' : 'auto', userSelect: 'none' } as unknown as ViewStyle : null;
  return <View testID="plan-window" style={[{ width: frame.w, height: frame.h, overflow: 'hidden' }, web]}
    onTouchStart={e => { if (!two(e)) began.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY }; }}
    onStartShouldSetResponderCapture={two} onMoveShouldSetResponderCapture={two}
    onStartShouldSetResponder={e => two(e) || (zoomed && !tall)} onMoveShouldSetResponder={e => two(e) || canMove(e)}
    onResponderGrant={() => { gesture.current = null; lockScroll(true); return true; /* keeps the page's own scrolling out of it */ }}
    onResponderMove={e => {
      const { touches } = e.nativeEvent; if (!touches.length || (touches.length < 2 && !zoomed && !gesture.current)) return;
      gesture.current = follow(frame, gesture.current, touches, view); setView(gesture.current.last);
    }}
    onResponderTerminationRequest={() => false} onResponderRelease={end} onResponderTerminate={end}>
    <View style={{ pointerEvents: 'none', position: 'absolute', left: 0, top: 0, width: size.w, height: size.h, transformOrigin: 'left top', transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.scale }] }}>
      <Drawing plan={plan} input={input} doc={doc} floor={floor} scale={frame.fit * view.drawn} />
    </View>
  </View>;
}

// Full-screen viewer: the whole plot fits the screen at 100%; pinch with two fingers or use +/- to zoom, drag to pan in both directions.
function FullScreen({ plan, input, doc, startFloor, onClose }: { plan: Plan; input: PlanInput; doc: PlanDoc; startFloor: number; onClose: () => void }) {
  const [fi, setFi] = useState(startFloor), [box, setBox] = useState({ w: 0, h: 0 }), [legendH, setLegendH] = useState(0);
  const floor = plan.floors[Math.min(fi, plan.floors.length - 1)];
  const pane = usePlanView(useMemo(() => frameOf(plan, box.w, box.h, box.h), [plan, box]), floor);
  return <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <Compass north={cleanNorth(input.north)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }} numberOfLines={1}>{`Floor plan · ${floor.label}`}</Text>
          <Text style={{ fontSize: 11, color: colors.muted }} numberOfLines={1}>{`${Math.round(pane.zoom * 100)}% · pinch or use +/− · drag to pan`}</Text>
        </View>
        <Controls setZoom={pane.setZoom} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close full screen')} onPress={onClose} style={[iconBtn(), { backgroundColor: colors.fill, borderColor: colors.fill }]}><Ionicons name="close" size={20} color="#fff" /></Pressable>
      </View>
      {plan.floors.length > 1 && <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
        {plan.floors.map((f, k) => <Pressable key={f.label} accessibilityRole="button" accessibilityState={{ selected: k === fi }} onPress={() => setFi(k)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: k === fi ? colors.fill : colors.line, backgroundColor: k === fi ? colors.fill : colors.surface }}><Text style={{ fontSize: 12, fontWeight: '600', color: k === fi ? '#fff' : colors.ink }}>{f.label}</Text></Pressable>)}
      </View>}
      <View style={{ flex: 1 }} onLayout={e => { const { width, height } = e.nativeEvent.layout; setBox({ w: Math.floor(width), h: Math.floor(height) }); }}>
        {box.w > 0 && <PlanWindow pane={pane} plan={plan} input={input} doc={doc} floor={floor} />}
      </View>
      {/* Never shrinks again: the list gets shorter as names fit, and the plan must not shift for it. */}
      <View onLayout={e => { const h = Math.ceil(e.nativeEvent.layout.height); setLegendH(v => Math.max(v, h)); }} style={{ minHeight: legendH, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }}><Legend floor={floor} arch={input.arch || 'contemporary'} scale={pane.frame.fit * pane.view.drawn} /></View>
    </SafeAreaView>
  </Modal>;
}

// Inline plan card: compass, zoom controls, a full-screen button, and the drawing at the width of the card.
export default function FloorPlan({ plan, input, floor }: { plan: Plan; input: PlanInput; floor: Floor }) {
  const doc = useMemo(() => planToDoc(plan, input), [plan, input]);
  const [width, setWidth] = useState(0), [full, setFull] = useState(false), screen = useWindowDimensions();
  const frame = useMemo(() => { const f = frameOf(plan, width, 0); return { ...f, h: Math.ceil(drawnSize(f, 1).h) }; }, [plan, width]), pane = usePlanView(frame, plan);
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Compass north={cleanNorth(input.north)} />
      <Text style={{ flex: 1, fontSize: 12, color: colors.muted }} numberOfLines={2}>{`${Math.round(pane.zoom * 100)}% · pinch or use +/− · drag to pan`}</Text>
      <Controls setZoom={pane.setZoom} onExpand={() => setFull(true)} />
    </View>
    <View onLayout={e => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ width: '100%' }}>
      {width > 0 && <PlanWindow pane={pane} plan={plan} input={input} doc={doc} floor={floor} tall={frame.h > screen.height * 0.7} />}
    </View>
    <Legend floor={floor} arch={input.arch || 'contemporary'} scale={frame.fit * pane.view.drawn} />
    {full && <FullScreen plan={plan} input={input} doc={doc} startFloor={Math.max(0, plan.floors.indexOf(floor))} onClose={() => setFull(false)} />}
  </View>;
}

// A small preview of one floor (ground by default): plot, walls, rooms in the style's colours and the entry. Used to compare layout options.
export function MiniPlan({ plan, input, width = 150, floorIndex = 0 }: { plan: Plan; input: PlanInput; width?: number; floorIndex?: number }) {
  const floor = plan.floors[Math.min(floorIndex, plan.floors.length - 1)], arch: ArchStyle = input.arch || 'contemporary', FILL = PALETTES[arch], b = plan.shell || plan.build;
  const s = width / Math.max(plan.plotE, plan.plotN), w = plan.plotE * s, h = plan.plotN * s;
  return <Svg width={w} height={h} accessibilityLabel={t('Preview of {v0} floor', { v0: floor.label.toLowerCase() })}>
    {plan.outline ? <Polygon points={plan.outline.map(p => `${p.x * s},${p.y * s}`).join(' ')} fill="#F4EFFB" stroke="#CFC2EA" /> : <Rect x={0} y={0} width={w} height={h} fill="#F4EFFB" stroke="#CFC2EA" strokeDasharray="3 2" />}
    {floor.rooms.filter(r => r.outside).map(r => <Rect key={r.id} x={r.x * s} y={r.y * s} width={r.w * s} height={r.h * s} fill={FILL[r.kind]} />)}
    <Rect x={b.x * s} y={b.y * s} width={b.w * s} height={b.h * s} fill={WALL_BY_STYLE[arch]} />
    {floor.rooms.filter(r => !r.outside).map(r => <Rect key={r.id} x={r.inner.x * s} y={r.inner.y * s} width={Math.max(0, r.inner.w * s)} height={Math.max(0, r.inner.h * s)} fill={FILL[r.kind]} />)}
    {floor.doors.filter(d => d.entry).map(d => <Circle key={d.id} cx={d.x * s} cy={d.y * s} r={3} fill={DOOR} />)}
  </Svg>;
}
