import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { AppText as Text } from '../AppText';
import { colors } from '../theme';
import { type Door, type Floor, type Opening, type Plan, type PlanInput, type Room } from './engine';

const FILL: Record<Room['kind'], string> = { room: '#F6F0FC', bath: '#DDEEFF', bed: '#E6DCFB', kitchen: '#FFE3CF', pooja: '#FFE08A', stairs: '#D8D0EE', open: '#FFFFFF', living: '#FBDDF3' };
const SHORT: Record<string, string> = { 'Main bedroom': 'Master', 'Dining / lounge': 'Dining', 'Living room': 'Living', 'Family lounge': 'Lounge', 'Lounge / study': 'Lounge', 'Foyer / sit-out': 'Foyer', 'Foyer / living': 'Foyer', 'Foyer / family room': 'Foyer', 'Study / store': 'Study', 'Study / sit-out': 'Study', 'Family room': 'Family', 'Front balcony': 'Balcony', 'Linen store': 'Store', Bedroom: 'Bed' };
const WALL = '#2E2945', DOOR = '#C923C3';
const textWidth = (text: string, size: number) => text.length * size * 0.56;
const ft = (v: number) => `${Math.round(v * 10) / 10}`;
const feetInches = (v: number) => { const total = Math.round(v * 12), f = Math.floor(total / 12), i = total % 12; return i ? `${f}'${i}"` : `${f}'`; };

// Picks a label that fits inside a room of the given pixel size: full name, short name, rotated, then null (numbered instead).
function fitLabel(name: string, w: number, h: number): { text: string; size: number; rotate: boolean } | null {
  const pad = 6, candidates = [name, SHORT[name] || name.replace(/^Bedroom /, 'Bed ')];
  for (const size of [10, 9, 8]) for (const text of candidates) if (textWidth(text, size) <= w - pad && size + 2 <= h) return { text, size, rotate: false };
  for (const size of [9, 8]) for (const text of candidates) if (textWidth(text, size) <= h - pad && size + 2 <= w) return { text, size, rotate: true };
  return null;
}

const MIN_ZOOM = 1, MAX_ZOOM = 4;

// Compass-aligned drawing generated from the plan geometry: north is always up. Plot, margins, road, walls with thickness,
// doors with their swing, windows, dimension chains, clear room sizes, compass and scale bar.
export default function FloorPlan({ plan, input, floor }: { plan: Plan; input: PlanInput; floor: Floor }) {
  const [width, setWidth] = useState(0), [zoom, setZoom] = useState(1);
  const road = plan.roadSide, ink = colors.ink, muted = colors.muted, b = plan.build;
  const pad = 46, drawW = width * zoom, scale = drawW ? Math.max(1, (drawW - pad * 2) / plan.plotE) : 1;
  const sx = (v: number) => pad + v * scale, sy = (v: number) => pad + v * scale;
  const plotW = plan.plotE * scale, plotH = plan.plotN * scale, height = pad * 2 + plotH + 18;
  const roadRect = road === 'N' ? { x: pad, y: 4, w: plotW, h: 14 } : road === 'S' ? { x: pad, y: pad + plotH + 28, w: plotW, h: 14 }
    : road === 'W' ? { x: 4, y: pad, w: 14, h: plotH } : { x: pad + plotW + 28, y: pad, w: 14, h: plotH };
  // Dimension chains go on the sides that do not carry the road band.
  const chainTop = road !== 'N', chainLeft = road !== 'W';
  const yChain = (level: number) => chainTop ? pad - 10 - level * 14 : pad + plotH + 10 + level * 14;
  const xChain = (level: number) => chainLeft ? pad - 10 - level * 14 : pad + plotW + 10 + level * 14;
  const margin = (v: number) => `${ft(v)} ft`;
  const marks = (['N', 'S', 'E', 'W'] as const).filter(s => plan.setbacks[s] * scale >= 24);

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
    const sweep = v1.x * v2.y - v1.y * v2.x > 0 ? 1 : 0, colour = d.entry ? DOOR : ink;
    return <G key={d.id}>
      <Rect x={gap.x} y={gap.y} width={gap.w} height={gap.h} fill="#fff" />
      <Line x1={hinge.x} y1={hinge.y} x2={leaf.x} y2={leaf.y} stroke={colour} strokeWidth={d.entry ? 1.8 : 1.1} />
      <Path d={`M ${leaf.x} ${leaf.y} A ${w} ${w} 0 0 ${sweep} ${closed.x} ${closed.y}`} stroke={colour} strokeWidth={0.7} strokeDasharray={d.entry ? undefined : '2 2'} fill="none" opacity={0.75} />
    </G>;
  };
  const windowEl = (o: Opening) => {
    if (o.type === 'vent') { const x = sx(o.x), y = sy(o.y), s = 4; return <G key={o.id}><Rect x={x - s} y={y - s} width={s * 2} height={s * 2} fill="none" stroke={muted} strokeWidth={0.8} /><Line x1={x - s} y1={y - s} x2={x + s} y2={y + s} stroke={muted} strokeWidth={0.8} /><Line x1={x - s} y1={y + s} x2={x + s} y2={y - s} stroke={muted} strokeWidth={0.8} /></G>; }
    const t = o.t * scale, w = o.width * scale, cx = sx(o.x), cy = sy(o.y), horizontal = o.wall === 'h';
    return horizontal
      ? <G key={o.id}><Rect x={cx - w / 2} y={cy - t / 2} width={w} height={t} fill="#fff" stroke={ink} strokeWidth={0.8} /><Line x1={cx - w / 2} y1={cy} x2={cx + w / 2} y2={cy} stroke="#4A90D9" strokeWidth={1.4} /></G>
      : <G key={o.id}><Rect x={cx - t / 2} y={cy - w / 2} width={t} height={w} fill="#fff" stroke={ink} strokeWidth={0.8} /><Line x1={cx} y1={cy - w / 2} x2={cx} y2={cy + w / 2} stroke="#4A90D9" strokeWidth={1.4} /></G>;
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

  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Svg width={44} height={44} viewBox="-22 -22 44 44" accessibilityLabel="Compass, north is up"><Circle cx={0} cy={2} r={14} fill="#fff" stroke={ink} strokeWidth={0.8} /><Path d="M0 -9 L4 4 L0 1 L-4 4 Z" fill={ink} /><Path d="M0 13 L4 0 L0 3 L-4 0 Z" fill="#CFC6E8" /><SvgText x={0} y={-12} fontSize={8} fontWeight="700" fill={ink} textAnchor="middle">N</SvgText></Svg>
      <Text style={{ flex: 1, fontSize: 12, color: muted }} numberOfLines={2}>{`Zoom ${Math.round(zoom * 100)}% · scroll sideways to pan`}</Text>
      {([['remove', () => setZoom(z => Math.max(MIN_ZOOM, z - 0.5)), 'Zoom out'], ['scan-outline', () => setZoom(1), 'Fit to screen'], ['add', () => setZoom(z => Math.min(MAX_ZOOM, z + 0.5)), 'Zoom in']] as const).map(([icon, onPress, label]) =>
        <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={18} color={colors.ink} /></Pressable>)}
    </View>
    <View onLayout={e => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ width: '100%' }}>
      {width > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={zoom > 1} scrollEnabled={zoom > 1} nestedScrollEnabled>
        <Svg width={drawW} height={height} accessibilityLabel={`Floor plan, ${floor.label}, north up, road on the ${input.facing.toLowerCase()} side`}>
          <Defs><LinearGradient id="plot" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#EFE7FB" /><Stop offset="1" stopColor="#FDE6F3" /></LinearGradient></Defs>
          <Rect x={pad} y={pad} width={plotW} height={plotH} fill="url(#plot)" stroke="#B9A4E6" strokeDasharray="5 4" />
          <Rect x={roadRect.x} y={roadRect.y} width={roadRect.w} height={roadRect.h} rx={3} fill={colors.deep} />
          <SvgText x={roadRect.x + roadRect.w / 2} y={roadRect.y + roadRect.h / 2 + 3} fontSize={9} fill="#fff" textAnchor="middle" transform={road === 'E' || road === 'W' ? `rotate(${road === 'E' ? 90 : -90} ${roadRect.x + roadRect.w / 2} ${roadRect.y + roadRect.h / 2})` : undefined}>{`ROAD · ${input.facing.toUpperCase()} FACING`}</SvgText>
          {marks.map(s => {
            const v = plan.setbacks[s], horizontal = s === 'N' || s === 'S';
            const cx = horizontal ? sx(plan.plotE / 2) : s === 'W' ? pad + v * scale / 2 : pad + plotW - v * scale / 2;
            const cy = !horizontal ? sy(plan.plotN / 2) : s === 'N' ? pad + v * scale / 2 : pad + plotH - v * scale / 2;
            return <SvgText key={s} x={cx} y={cy + 3} fontSize={8} fill={muted} textAnchor="middle" transform={horizontal ? undefined : `rotate(-90 ${cx} ${cy})`}>{margin(v)}</SvgText>;
          })}
          {plan.parking && <G>
            <Rect x={sx(plan.parking.x)} y={sy(plan.parking.y)} width={plan.parking.w * scale} height={plan.parking.h * scale} fill={plan.parking.fits ? 'rgba(101,52,220,0.10)' : 'rgba(217,54,54,0.10)'} stroke={plan.parking.fits ? colors.deep : colors.danger} strokeDasharray="4 3" />
            <SvgText x={sx(plan.parking.x + plan.parking.w / 2)} y={sy(plan.parking.y + plan.parking.h / 2) + 3} fontSize={8} fill={plan.parking.fits ? colors.deep : colors.danger} textAnchor="middle">{plan.parking.fits ? 'Car bay' : 'Car bay: too shallow'}</SvgText>
          </G>}
          {/* Walls: the building footprint is wall colour; each clear room is painted over it, so the gaps left are the real wall thickness. */}
          <Rect x={sx(b.x)} y={sy(b.y)} width={b.w * scale} height={b.h * scale} fill={WALL} />
          {labels.map(({ r, w, h, x, y }) => <Rect key={r.id} x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} fill={FILL[r.kind]} />)}
          {floor.windows.map(windowEl)}
          {floor.doors.map(doorEl)}
          {labels.map(({ r, cx, cy, fit, open, showDim, dimText, n, w, h }) => <G key={`l-${r.id}`}>
            {!!fit && <SvgText x={cx} y={cy + (showDim ? -2 : fit.size * 0.35)} fontSize={fit.size} fontWeight="600" fill={ink} textAnchor="middle" transform={fit.rotate ? `rotate(-90 ${cx} ${cy})` : undefined}>{open ? (w >= 70 && h >= 30 ? 'OPEN CENTRE' : '') : fit.text}</SvgText>}
            {showDim && <SvgText x={cx} y={cy + 10} fontSize={8} fill={muted} textAnchor="middle">{dimText}</SvgText>}
            {!!n && <G><Circle cx={cx} cy={cy} r={7} fill="#fff" stroke={ink} strokeWidth={0.8} /><SvgText x={cx} y={cy + 3} fontSize={8} fontWeight="700" fill={ink} textAnchor="middle">{n}</SvgText></G>}
          </G>)}
          {/* Dimension chains: column widths, then overall building width; row heights, then overall building depth (centre-line sizes). */}
          {plan.cols.slice(0, -1).map((x, k) => dimH(x, plan.cols[k + 1], yChain(0), ft(plan.cols[k + 1] - x), `c${k}`))}
          {dimH(b.x, b.x + b.w, yChain(1), `${feetInches(b.w)} overall`, 'cw', 9)}
          {plan.rows.slice(0, -1).map((y, k) => dimV(y, plan.rows[k + 1], xChain(0), ft(plan.rows[k + 1] - y), `r${k}`))}
          {dimV(b.y, b.y + b.h, xChain(1), `${feetInches(b.h)} overall`, 'rh', 9)}
          <SvgText x={sx(plan.plotE / 2)} y={chainTop ? height - 6 : 14} fontSize={9} fill={muted} textAnchor="middle">{`Plot ${ft(plan.plotE)} × ${ft(plan.plotN)} ft`}</SvgText>
          {/* Scale bar */}
          <G transform={`translate(${pad} ${height - 10})`}><Line x1={0} y1={0} x2={barFt * scale} y2={0} stroke={ink} strokeWidth={2} /><Line x1={0} y1={-3} x2={0} y2={3} stroke={ink} /><Line x1={barFt * scale} y1={-3} x2={barFt * scale} y2={3} stroke={ink} /><SvgText x={barFt * scale + 5} y={3} fontSize={8} fill={muted}>{`${barFt} ft`}</SvgText></G>
        </Svg>
      </ScrollView>}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {[['Door (swing shown)', DOOR], ['Window', '#4A90D9'], ['Wall', WALL]].map(([label, c]) => <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 12, height: 5, borderRadius: 2, backgroundColor: c }} /><Text style={{ fontSize: 11, color: muted }}>{label}</Text></View>)}
    </View>
    {unlabeled.length > 0 && <Text style={{ fontSize: 11, color: muted }}>{unlabeled.map(u => `${u.n} = ${u.room.name}`).join(' · ')}</Text>}
  </View>;
}
