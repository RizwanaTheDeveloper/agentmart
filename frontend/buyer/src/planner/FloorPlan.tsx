import { t } from '../i18n';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { AppText as Text } from '../AppText';
import { colors } from '../theme';
import { plotLabel, type ArchStyle, type Door, type Floor, type Opening, type Plan, type PlanInput, type Room } from './engine';

// Room colours per style: cool greys and glass blues for modern, the app's lavender for present-day, terracotta and earth for old / traditional.
const OUTSIDE = { garden: '#D7F0DA', pool: '#BFE6FF' };
const PALETTES: Record<ArchStyle, Record<Room['kind'], string>> = {
  contemporary: { room: '#F6F0FC', bath: '#DDEEFF', bed: '#E6DCFB', kitchen: '#FFE3CF', pooja: '#FFE08A', stairs: '#D8D0EE', open: '#FFFFFF', living: '#FBDDF3', parking: '#ECEAF1', hall: '#EDE2FF', unit: '#E4ECFF', lift: '#D8D0EE', ...OUTSIDE },
  modern: { room: '#F2F4F7', bath: '#DCEFF7', bed: '#E3E8EF', kitchen: '#F4EDE4', pooja: '#FBE9B5', stairs: '#D5DAE1', open: '#FFFFFF', living: '#E7EEF6', parking: '#ECEDEF', hall: '#E1E7F0', unit: '#E6F0F7', lift: '#D5DAE1', ...OUTSIDE },
  traditional: { room: '#FBF1E4', bath: '#E3EEF0', bed: '#F6E2CC', kitchen: '#F9D9C0', pooja: '#FFE08A', stairs: '#E8D7C3', open: '#FFFFFF', living: '#F7E6D3', parking: '#EFE9E2', hall: '#F3DFC8', unit: '#F5E9DA', lift: '#E8D7C3', ...OUTSIDE },
};
const SHORT: Record<string, string> = { 'Main bedroom': 'Master', 'Dining / lounge': 'Dining', 'Living room': 'Living', 'Family lounge': 'Lounge', 'Lounge / study': 'Lounge', 'Foyer / sit-out': 'Foyer', 'Foyer / living': 'Foyer', 'Foyer / family room': 'Foyer', 'Study / store': 'Study', 'Study / sit-out': 'Study', 'Family room': 'Family', 'Front balcony': 'Balcony', 'Linen store': 'Store', Bedroom: 'Bed' };
const WALL = '#2E2945', DOOR = '#C923C3';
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

const MIN_ZOOM = 1, MAX_ZOOM = 5;
const FURN = '#7A6FA3';

// Furniture symbols drawn to real size (feet) inside the clear room, so the plan reads like an architect's sketch. Purely decorative: they scale with the room.
function furniture(r: Room, x: number, y: number, w: number, h: number, s: number) {
  const fw = w / s, fh = h / s, sw = 0.8, el: React.ReactNode[] = [];
  const rect = (k: string, ax: number, ay: number, aw: number, ah: number, rx = 0.2, fill = 'none') => <Rect key={k} x={x + ax * s} y={y + ay * s} width={aw * s} height={ah * s} rx={rx * s} fill={fill} stroke={FURN} strokeWidth={sw} />;
  const dot = (k: string, cx: number, cy: number, rr: number, fill = 'none') => <Circle key={k} cx={x + cx * s} cy={y + cy * s} r={rr * s} fill={fill} stroke={FURN} strokeWidth={sw} />;
  if (r.kind === 'bed' && fw >= 6.5 && fh >= 6.5) {
    const bw = Math.min(r.name === 'Main bedroom' ? 6 : 5, fw - 2), bh = Math.min(6.5, fh - 1.5), bx = (fw - bw) / 2;
    el.push(rect('bed', bx, 0.4, bw, bh, 0.3), rect('p1', bx + 0.4, 0.7, bw / 2 - 0.6, 1.2, 0.3), rect('p2', bx + bw / 2 + 0.2, 0.7, bw / 2 - 0.6, 1.2, 0.3), rect('blanket', bx, 0.4 + bh * 0.45, bw, bh * 0.55, 0.3));
  } else if (r.kind === 'bath' && fw >= 3.2 && fh >= 4) {
    el.push(rect('cistern', 0.4, 0.3, 1.3, 0.6, 0.1), dot('wc', 1.05, 1.9, 0.75), rect('sink', fw - 1.6, 0.4, 1.2, 1.0, 0.4));
    if (fh >= 6 && fw >= 4) el.push(rect('shower', fw - 2.6, fh - 2.6, 2.4, 2.4, 0.1), Line_({ k: 'sh', x1: x + (fw - 2.6) * s, y1: y + (fh - 2.6) * s, x2: x + (fw - 0.2) * s, y2: y + (fh - 0.2) * s }));
  } else if (r.kind === 'kitchen' && fw >= 5 && fh >= 5) {
    el.push(rect('c1', 0, 0, fw, 1.9, 0.05), rect('c2', 0, 1.9, 1.9, Math.min(fh - 1.9, 6), 0.05), rect('sink', fw * 0.2, 0.4, 1.8, 1.1, 0.3), dot('h1', fw * 0.6, 0.65, 0.35), dot('h2', fw * 0.6 + 0.9, 0.65, 0.35), dot('h3', fw * 0.6, 1.4, 0.3), dot('h4', fw * 0.6 + 0.9, 1.4, 0.3));
  } else if ((r.kind === 'living' || r.kind === 'room' || r.kind === 'open') && /living/i.test(r.name) && fw >= 9 && fh >= 8) {
    const sw2 = Math.min(7, fw - 3);
    el.push(rect('sofa', (fw - sw2) / 2, fh - 2.8, sw2, 2.4, 0.4), rect('back', (fw - sw2) / 2, fh - 3.1, sw2, 0.5, 0.2), rect('table', fw / 2 - 1.5, fh - 5.8, 3, 1.8, 0.2), rect('tv', fw / 2 - 2, 0.2, 4, 0.6, 0.1));
    if (/dining/i.test(r.name) && fw >= 12 && fh >= 12) el.push(rect('dt', fw / 2 - 2.5, 3.2, 5, 3, 0.2), ...[-1.6, 0, 1.6].flatMap((o, k) => [dot(`ca${k}`, fw / 2 + o, 2.7, 0.4), dot(`cb${k}`, fw / 2 + o, 6.7, 0.4)]));
  } else if (/dining/i.test(r.name) && fw >= 6 && fh >= 6) {
    el.push(rect('dt', fw / 2 - 2.2, fh / 2 - 1.4, 4.4, 2.8, 0.2), ...[-1.3, 1.3].flatMap((o, k) => [dot(`ca${k}`, fw / 2 + o, fh / 2 - 1.9, 0.4), dot(`cb${k}`, fw / 2 + o, fh / 2 + 1.9, 0.4)]));
  } else if (r.kind === 'stairs' && fw >= 3 && fh >= 5) {
    const along = fh >= fw, n = Math.max(4, Math.floor((along ? fh : fw) / 0.9));
    for (let k = 1; k < n; k++) el.push(along ? Line_({ k: `s${k}`, x1: x, y1: y + (fh * k / n) * s, x2: x + w, y2: y + (fh * k / n) * s }) : Line_({ k: `s${k}`, x1: x + (fw * k / n) * s, y1: y, x2: x + (fw * k / n) * s, y2: y + h }));
  } else if (r.kind === 'pooja' && fw >= 3 && fh >= 3) {
    el.push(rect('m', fw / 2 - 1, 0.2, 2, 1.1, 0.1, '#FFF4C2'));
  } else if (r.kind === 'hall' && /^(Auditorium|Balcony seating)/.test(r.name) && fw >= 12 && fh >= 12) {
    // Rows of seats facing the screen, with a centre aisle.
    const rows = Math.min(40, Math.floor((fh - 3) / 3)), seats = Math.max(1, Math.floor((fw / 2 - 3) / 1.8));
    for (let k = 0; k < rows; k++) for (const side of [0, 1]) el.push(rect(`s${k}-${side}`, side ? fw / 2 + 1.5 : fw / 2 - 1.5 - seats * 1.8, 1.5 + k * 3, seats * 1.8, 1.6, 0.4));
  } else if (r.kind === 'hall' && /stage|screen/i.test(r.name) && fw >= 8) {
    el.push(rect('screen', fw * 0.1, 0.6, fw * 0.8, 0.6, 0.1, '#CFC6E8'));
  } else if ((r.kind === 'hall' || /^(Restaurant|Café)/.test(r.name)) && fw >= 10 && fh >= 10) {
    // Round tables with chairs.
    for (let tx = 4; tx < fw - 2; tx += 7) for (let ty = 4; ty < fh - 2; ty += 7) el.push(dot(`t${tx}-${ty}`, tx, ty, 1.4), dot(`a${tx}-${ty}`, tx - 2.2, ty, 0.5), dot(`b${tx}-${ty}`, tx + 2.2, ty, 0.5));
  } else if (r.kind === 'unit' && /shop/i.test(r.name) && fw >= 6 && fh >= 6) {
    el.push(rect('counter', 1, fh - 3, fw - 2, 1.4, 0.2), rect('rack', 0.3, 0.3, fw - 0.6, 1.2, 0.1));
  } else if (r.kind === 'lift' && fw >= 3 && fh >= 3) {
    el.push(Line_({ k: 'l1', x1: x, y1: y, x2: x + w, y2: y + h }), Line_({ k: 'l2', x1: x + w, y1: y, x2: x, y2: y + h }));
  } else if (r.kind === 'pool' && fw >= 6 && fh >= 6) {
    el.push(<Rect key="water" x={x + 0.8 * s} y={y + 0.8 * s} width={(fw - 1.6) * s} height={(fh - 1.6) * s} rx={0.8 * s} fill="#7CC8F2" stroke="#4A90D9" strokeWidth={0.8} />);
    for (let k = 1; k < Math.floor((fw - 1.6) / 4); k++) el.push(<Line key={`ln${k}`} x1={x + (0.8 + k * 4) * s} y1={y + 1.5 * s} x2={x + (0.8 + k * 4) * s} y2={y + (fh - 1.5) * s} stroke="#fff" strokeWidth={0.6} strokeDasharray="3 3" />);
  } else if (r.kind === 'garden' && fw >= 4 && fh >= 4) {
    // A few trees along the lawn.
    const n = Math.min(12, Math.max(1, Math.floor(Math.max(fw, fh) / 9))), rr = Math.min(2.2, Math.min(fw, fh) / 3);
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; el.push(<Circle key={`tree${k}`} cx={x + (fw >= fh ? fw * t : fw / 2) * s} cy={y + (fw >= fh ? fh / 2 : fh * t) * s} r={rr * s} fill="#A8DDB0" stroke="#5FAE6B" strokeWidth={0.7} />); }
  } else if (r.kind === 'parking') {
    const vertical = fh >= fw, cw = Math.min(vertical ? fw - 1 : fh - 1, 6), cl = Math.min(vertical ? fh - 1 : fw - 1, 14.5);
    if (cw >= 4.5 && cl >= 10) el.push(vertical ? rect('car', (fw - cw) / 2, (fh - cl) / 2, cw, cl, 1.2) : rect('car', (fw - cl) / 2, (fh - cw) / 2, cl, cw, 1.2), vertical ? rect('ws', (fw - cw) / 2 + 0.6, (fh - cl) / 2 + cl * 0.2, cw - 1.2, cl * 0.18, 0.3) : rect('ws', (fw - cl) / 2 + cl * 0.62, (fh - cw) / 2 + 0.6, cl * 0.18, cw - 1.2, 0.3));
  }
  return el;
}
const Line_ = ({ k, x1, y1, x2, y2 }: { k: string; x1: number; y1: number; x2: number; y2: number }) => <Line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={FURN} strokeWidth={0.7} />;

// Compass-aligned drawing generated from the plan geometry: north is always up. Plot, margins, road, walls with thickness,
// doors with their swing, windows, dimension chains, clear room sizes, compass and scale bar.
// viewW/viewH is the space the drawing may use at 100% zoom; with viewH the whole plot fits both ways (full-screen), without it the plot fits the width.
function Drawing({ plan, input, floor, viewW, viewH, zoom }: { plan: Plan; input: PlanInput; floor: Floor; viewW: number; viewH?: number; zoom: number }) {
  const road = plan.roadSide, ink = colors.ink, muted = colors.muted, b = plan.shell || plan.build;
  const arch: ArchStyle = input.arch || 'contemporary', FILL = PALETTES[arch], wall = WALL_BY_STYLE[arch];
  const pad = 46, fit = Math.max(1, Math.min((viewW - pad * 2) / plan.plotE, viewH ? (viewH - pad * 2 - 18) / plan.plotN : Infinity)), scale = fit * zoom, drawW = pad * 2 + plan.plotE * scale;
  const sx = (v: number) => pad + v * scale, sy = (v: number) => pad + v * scale;
  const plotW = plan.plotE * scale, plotH = plan.plotN * scale, height = pad * 2 + plotH + 18;
  const roadRect = road === 'N' ? { x: pad, y: 4, w: plotW, h: 14 } : road === 'S' ? { x: pad, y: pad + plotH + 28, w: plotW, h: 14 }
    : road === 'W' ? { x: 4, y: pad, w: 14, h: plotH } : { x: pad + plotW + 28, y: pad, w: 14, h: plotH };
  // Dimension chains go on the sides that do not carry the road band.
  const chainTop = road !== 'N', chainLeft = road !== 'W';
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

  const doorEl = (d: Door) => {
    const t = d.t * scale, w = d.width * scale, cx = sx(d.x), cy = sy(d.y), horizontal = d.wall === 'h';
    const gap = horizontal ? { x: cx - w / 2, y: cy - t / 2, w, h: t } : { x: cx - t / 2, y: cy - w / 2, w: t, h: w };
    const sign = d.hinge === 'lo' ? -1 : 1;
    const hinge = horizontal ? { x: cx + sign * w / 2, y: cy } : { x: cx, y: cy + sign * w / 2 };
    const closed = horizontal ? { x: cx - sign * w / 2, y: cy } : { x: cx, y: cy - sign * w / 2 };
    const leaf = { x: hinge.x + d.swing.x * w, y: hinge.y + d.swing.y * w };
    const v1 = { x: leaf.x - hinge.x, y: leaf.y - hinge.y }, v2 = { x: closed.x - hinge.x, y: closed.y - hinge.y };
    const sweep = v1.x * v2.y - v1.y * v2.x > 0 ? 1 : 0, colour = d.entry ? DOOR : PAPER_INK;
    return <G key={d.id}>
      <Rect x={gap.x} y={gap.y} width={gap.w} height={gap.h} fill="#fff" />
      <Line x1={hinge.x} y1={hinge.y} x2={leaf.x} y2={leaf.y} stroke={colour} strokeWidth={d.entry ? 1.8 : 1.1} />
      <Path d={`M ${leaf.x} ${leaf.y} A ${w} ${w} 0 0 ${sweep} ${closed.x} ${closed.y}`} stroke={colour} strokeWidth={0.7} strokeDasharray={d.entry ? undefined : '2 2'} fill="none" opacity={0.75} />
    </G>;
  };
  const windowEl = (o: Opening) => {
    if (o.type === 'vent') { const x = sx(o.x), y = sy(o.y), s = 4; return <G key={o.id}><Rect x={x - s} y={y - s} width={s * 2} height={s * 2} fill="none" stroke={PAPER_MUTED} strokeWidth={0.8} /><Line x1={x - s} y1={y - s} x2={x + s} y2={y + s} stroke={PAPER_MUTED} strokeWidth={0.8} /><Line x1={x - s} y1={y + s} x2={x + s} y2={y - s} stroke={PAPER_MUTED} strokeWidth={0.8} /></G>; }
    const t = o.t * scale, w = o.width * scale, cx = sx(o.x), cy = sy(o.y), horizontal = o.wall === 'h';
    return horizontal
      ? <G key={o.id}><Rect x={cx - w / 2} y={cy - t / 2} width={w} height={t} fill="#fff" stroke={PAPER_INK} strokeWidth={0.8} /><Line x1={cx - w / 2} y1={cy} x2={cx + w / 2} y2={cy} stroke="#4A90D9" strokeWidth={1.4} /></G>
      : <G key={o.id}><Rect x={cx - t / 2} y={cy - w / 2} width={t} height={w} fill="#fff" stroke={PAPER_INK} strokeWidth={0.8} /><Line x1={cx} y1={cy - w / 2} x2={cx} y2={cy + w / 2} stroke="#4A90D9" strokeWidth={1.4} /></G>;
  };

  // Label placement: names and clear sizes sit in the middle of the clear room; rooms too small for any label get a number.
  const unlabeled: { n: number; room: Room }[] = [];
  const labels = floor.rooms.map(r => {
    const w = r.inner.w * scale, h = r.inner.h * scale, x = sx(r.inner.x), y = sy(r.inner.y), cx = x + w / 2, cy = y + h / 2;
    const open = r.kind === 'open', fit = fitLabel(open ? 'Open' : r.name, w - 4, h - 4);
    const dimText = `${feetInches(r.inner.w)} × ${feetInches(r.inner.h)}`;
    const showDim = !open && !!fit && !fit.rotate && textWidth(dimText, 8) <= w - 6 && h >= 36;
    let n = 0;
    if (!fit && !open) { n = unlabeled.length + 1; unlabeled.push({ n, room: r }); }
    // Keep the label clear of the door swings that open into this room: try the centre and the room's corners, take the least overlap.
    let lx = cx, ly = cy;
    if (fit && !open) {
      const tw = Math.max(textWidth(fit.text, fit.size), showDim ? textWidth(dimText, 8) : 0), th = showDim ? fit.size + 14 : fit.size + 2;
      const bw = fit.rotate ? th : tw, bh = fit.rotate ? tw : th, mx = Math.max(0, (w - bw) / 2), my = Math.max(0, (h - bh) / 2);
      const boxes = floor.doors.filter(d => d.room === r.id).map(d => {
        const dw = d.width * scale, dx = sx(d.x), dy = sy(d.y);
        return d.wall === 'h' ? { x0: dx - dw / 2 - 2, x1: dx + dw / 2 + 2, y0: Math.min(dy, dy + d.swing.y * dw) - 2, y1: Math.max(dy, dy + d.swing.y * dw) + 2 }
          : { x0: Math.min(dx, dx + d.swing.x * dw) - 2, x1: Math.max(dx, dx + d.swing.x * dw) + 2, y0: dy - dw / 2 - 2, y1: dy + dw / 2 + 2 };
      });
      let best = Infinity;
      for (const [ox, oy] of [[0, 0], [0, -my], [0, my], [-mx, 0], [mx, 0], [-mx, -my], [mx, -my], [-mx, my], [mx, my]]) {
        const bx0 = cx + ox - bw / 2, bx1 = cx + ox + bw / 2, by0 = cy + oy - bh / 2, by1 = cy + oy + bh / 2;
        const hit = boxes.reduce((a, q) => a + Math.max(0, Math.min(bx1, q.x1) - Math.max(bx0, q.x0)) * Math.max(0, Math.min(by1, q.y1) - Math.max(by0, q.y0)), 0);
        if (hit < best - 0.5) { best = hit; lx = cx + ox; ly = cy + oy; }
        if (best === 0) break;
      }
    }
    return { r, w, h, x, y, cx: lx, cy: ly, fit, open, showDim, dimText, n };
  });
  const barFt = plan.plotE >= 40 ? 10 : 5;

  return <View style={{ width: drawW }}>
    <View>
      <View>
        <Svg width={drawW} height={height} accessibilityLabel={t('Floor plan, {v0}, north up, road on the {v1} side', { v0: floor.label, v1: input.facing.toLowerCase() })}>
          <Defs><LinearGradient id="plot" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#EFE7FB" /><Stop offset="1" stopColor="#FDE6F3" /></LinearGradient></Defs>
          {plan.outline ? <G><Polygon points={poly(plan.outline)} fill="url(#plot)" stroke="#B9A4E6" strokeWidth={1.2} />{!!plan.buildOutline?.length && <Polygon points={poly(plan.buildOutline)} fill="none" stroke="#E0A3B8" strokeDasharray="5 4" />}</G>
            : <Rect x={pad} y={pad} width={plotW} height={plotH} fill="url(#plot)" stroke="#B9A4E6" strokeDasharray="5 4" />}
          <Rect x={roadRect.x} y={roadRect.y} width={roadRect.w} height={roadRect.h} rx={3} fill={colors.deep} />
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
          {labels.filter(({ r }) => !r.outside).map(({ r, w, h, x, y }) => <Rect key={r.id} x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} fill={FILL[r.kind]} />)}
          {labels.map(({ r, w, h, x, y }) => <G key={`f-${r.id}`} opacity={0.75}>{furniture(r, x, y, w, h, scale)}</G>)}
          {floor.windows.map(windowEl)}
          {floor.doors.map(doorEl)}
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
        </Svg>
      </View>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
      {[['Door (swing shown)', DOOR], ['Window', '#4A90D9'], ['Wall', wall], ['Furniture (indicative)', FURN], ...(floor.rooms.some(r => r.outside) ? [['Garden / open', '#A8DDB0']] : [])].map(([label, c]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 12, height: 5, borderRadius: 2, backgroundColor: c, borderWidth: 0.5, borderColor: colors.muted }} /><Text style={{ fontSize: 11, color: muted }}>{label}</Text></View>)}
    </View>
    {unlabeled.length > 0 && <Text style={{ fontSize: 11, color: muted, marginTop: 4 }}>{unlabeled.map(u => `${u.n} = ${t(u.room.name)}`).join(' · ')}</Text>}
  </View>;
}

const iconBtn = () => ({ width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' } as const);

function Controls({ zoom, setZoom, onExpand }: { zoom: number; setZoom: (f: (z: number) => number) => void; onExpand?: () => void }) {
  const btns: [React.ComponentProps<typeof Ionicons>['name'], () => void, string][] = [['remove', () => setZoom(z => Math.max(MIN_ZOOM, z - 0.5)), 'Zoom out'], ['scan-outline', () => setZoom(() => 1), 'Fit to screen'], ['add', () => setZoom(z => Math.min(MAX_ZOOM, z + 0.5)), 'Zoom in']];
  if (onExpand) btns.push(['expand-outline', onExpand, 'Open full screen']);
  return <>{btns.map(([icon, onPress, label]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} style={iconBtn()}><Ionicons name={icon} size={18} color={colors.ink} /></Pressable>)}</>;
}

const Compass = () => <Svg width={44} height={44} viewBox="-22 -22 44 44" accessibilityLabel={t('Compass, north is up')}><Circle cx={0} cy={2} r={14} fill="#fff" stroke={PAPER_INK} strokeWidth={0.8} /><Path d="M0 -9 L4 4 L0 1 L-4 4 Z" fill={PAPER_INK} /><Path d="M0 13 L4 0 L0 3 L-4 0 Z" fill="#CFC6E8" /><SvgText x={0} y={-12} fontSize={8} fontWeight="700" fill={colors.ink} textAnchor="middle">N</SvgText></Svg>;

// Full-screen viewer: the whole plot fits the screen at 100%; pinch with two fingers or use +/- to zoom, drag to pan in both directions.
function FullScreen({ plan, input, startFloor, onClose }: { plan: Plan; input: PlanInput; startFloor: number; onClose: () => void }) {
  const [zoom, setZoom] = useState(1), [fi, setFi] = useState(startFloor), [box, setBox] = useState({ w: 0, h: 0 }), [pinching, setPinching] = useState(false);
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const dist = (t: readonly { pageX: number; pageY: number }[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
  const floor = plan.floors[Math.min(fi, plan.floors.length - 1)];
  const onMove = (e: { nativeEvent: { touches: readonly { pageX: number; pageY: number }[] } }) => {
    const t = e.nativeEvent.touches;
    if (t.length < 2) return;
    if (!pinch.current) { pinch.current = { d: dist(t), z: zoom }; setPinching(true); return; }
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, pinch.current.z * dist(t) / pinch.current.d)));
  };
  const end = (e: { nativeEvent: { touches: readonly unknown[] } }) => { if (e.nativeEvent.touches.length < 2 && pinch.current) { pinch.current = null; setPinching(false); } };
  return <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <Compass />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }} numberOfLines={1}>{`Floor plan · ${floor.label}`}</Text>
          <Text style={{ fontSize: 11, color: colors.muted }} numberOfLines={1}>{`${Math.round(zoom * 100)}% · pinch or use +/− · drag to pan`}</Text>
        </View>
        <Controls zoom={zoom} setZoom={setZoom} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close full screen')} onPress={onClose} style={[iconBtn(), { backgroundColor: colors.fill, borderColor: colors.fill }]}><Ionicons name="close" size={20} color="#fff" /></Pressable>
      </View>
      {plan.floors.length > 1 && <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
        {plan.floors.map((f, k) => <Pressable key={f.label} accessibilityRole="button" accessibilityState={{ selected: k === fi }} onPress={() => { setFi(k); setZoom(1); }} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: k === fi ? colors.fill : colors.line, backgroundColor: k === fi ? colors.fill : colors.surface }}><Text style={{ fontSize: 12, fontWeight: '600', color: k === fi ? '#fff' : colors.ink }}>{f.label}</Text></Pressable>)}
      </View>}
      <View style={{ flex: 1 }} onLayout={e => setBox({ w: Math.floor(e.nativeEvent.layout.width), h: Math.floor(e.nativeEvent.layout.height) })} onTouchMove={onMove} onTouchEnd={end} onTouchCancel={end}>
        {box.w > 0 && <ScrollView scrollEnabled={!pinching} showsVerticalScrollIndicator={zoom > 1} contentContainerStyle={{ flexGrow: 1 }}>
          <ScrollView horizontal scrollEnabled={!pinching} showsHorizontalScrollIndicator={zoom > 1} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <View style={{ minWidth: box.w, minHeight: box.h, justifyContent: 'center' }}><Drawing plan={plan} input={input} floor={floor} viewW={box.w} viewH={box.h - 40} zoom={zoom} /></View>
          </ScrollView>
        </ScrollView>}
      </View>
    </SafeAreaView>
  </Modal>;
}

// Inline plan card: compass, zoom controls, a full-screen button, and the drawing at the width of the card.
export default function FloorPlan({ plan, input, floor }: { plan: Plan; input: PlanInput; floor: Floor }) {
  const [width, setWidth] = useState(0), [zoom, setZoom] = useState(1), [full, setFull] = useState(false);
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Compass />
      <Text style={{ flex: 1, fontSize: 12, color: colors.muted }} numberOfLines={2}>{`Zoom ${Math.round(zoom * 100)}% · scroll sideways to pan`}</Text>
      <Controls zoom={zoom} setZoom={setZoom} onExpand={() => setFull(true)} />
    </View>
    <View onLayout={e => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ width: '100%' }}>
      {width > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={zoom > 1} scrollEnabled={zoom > 1} nestedScrollEnabled><Drawing plan={plan} input={input} floor={floor} viewW={width} zoom={zoom} /></ScrollView>}
    </View>
    {full && <FullScreen plan={plan} input={input} startFloor={Math.max(0, plan.floors.indexOf(floor))} onClose={() => setFull(false)} />}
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
