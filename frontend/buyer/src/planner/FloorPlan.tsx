import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';
import { dim, type Floor, type Plan, type PlanInput, type Room } from './engine';

const FILL: Record<Room['kind'], string> = { room: '#F6F0FC', bath: '#DDEEFF', bed: '#E6DCFB', kitchen: '#FFE3CF', pooja: '#FFE08A', stairs: '#D8D0EE', open: '#FFFFFF', living: '#FBDDF3' };
const EDGE: Record<Room['kind'], string> = { room: '#B9A8DC', bath: '#7FB3E6', bed: '#8E6FE0', kitchen: '#F0A36B', pooja: '#E0B020', stairs: '#9A8CC4', open: '#6534DC', living: '#D77FC9' };
const SHORT: Record<string, string> = { 'Main bedroom': 'Master', 'Dining / lounge': 'Dining', 'Living room': 'Living', 'Family lounge': 'Lounge', 'Lounge / study': 'Lounge', 'Foyer / sit-out': 'Foyer', 'Study / store': 'Study', 'Family room': 'Family', 'Front balcony': 'Balcony', 'Linen store': 'Store', Bedroom: 'Bed' };
const textWidth = (text: string, size: number) => text.length * size * 0.56;

// Picks a label that fits inside a room of the given pixel size: full name, short name, rotated, then truncated.
function fitLabel(name: string, w: number, h: number): { text: string; size: number; rotate: boolean } | null {
  const pad = 6, candidates = [name, SHORT[name] || name.replace(/^Bedroom /, 'Bed ')];
  for (const size of [10, 9, 8]) for (const text of candidates) {
    if (textWidth(text, size) <= w - pad && size + 2 <= h) return { text, size, rotate: false };
  }
  for (const size of [9, 8]) for (const text of candidates) {
    if (textWidth(text, size) <= h - pad && size + 2 <= w) return { text, size, rotate: true };
  }
  const rotate = h > w * 1.4, room = (rotate ? h : w) - pad, size = 8, chars = Math.floor(room / (size * 0.56));
  if (chars < 3 || (rotate ? w : h) < size + 2) return null;
  return { text: candidates[candidates.length - 1].slice(0, chars - 1) + '…', size, rotate };
}

// Compass-aligned concept drawing: north is always up. Plot, margins, road, entrance and every room with its size.
export default function FloorPlan({ plan, input, floor }: { plan: Plan; input: PlanInput; floor: Floor }) {
  const [width, setWidth] = useState(0);
  const pad = 30, scale = width ? Math.max(0.5, (width - pad * 2) / plan.plotE) : 1, sx = (v: number) => pad + v * scale, sy = (v: number) => pad + v * scale;
  const plotW = plan.plotE * scale, plotH = plan.plotN * scale, height = pad * 2 + plotH;
  const road = plan.roadSide, ink = colors.ink, muted = colors.muted;
  const roadRect = road === 'N' ? { x: pad, y: 5, w: plotW, h: pad - 12 } : road === 'S' ? { x: pad, y: pad + plotH + 7, w: plotW, h: pad - 12 }
    : road === 'W' ? { x: 5, y: pad, w: pad - 12, h: plotH } : { x: pad + plotW + 7, y: pad, w: pad - 12, h: plotH };
  const b = plan.build, doorX = sx(plan.door.x), doorY = sy(plan.door.y);
  // Dimension labels go on the sides that do not carry the road band.
  const ewAtTop = road !== 'N', nsAtLeft = road !== 'W';
  const ewY = ewAtTop ? pad - 8 : pad + plotH + 18, nsX = nsAtLeft ? 12 : pad + plotW + 20;
  const margin = (v: number) => `${Math.round(v * 10) / 10} ft`;
  const sbN = plan.setbacks.N * scale, sbS = plan.setbacks.S * scale, sbW = plan.setbacks.W * scale, sbE = plan.setbacks.E * scale;
  const marks = (['N', 'S', 'E', 'W'] as const).filter(s => plan.setbacks[s] * scale >= 13);
  return <View onLayout={e => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ width: '100%' }}>
    {width > 0 && <Svg width={width} height={height} accessibilityLabel="Concept floor plan, north up">
      <Defs><LinearGradient id="plot" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#EFE7FB" /><Stop offset="1" stopColor="#FDE6F3" /></LinearGradient></Defs>
      <Rect x={pad} y={pad} width={plotW} height={plotH} rx={10} fill="url(#plot)" stroke="#D9C9F2" strokeDasharray="5 4" />
      <Rect x={roadRect.x} y={roadRect.y} width={roadRect.w} height={roadRect.h} rx={4} fill={colors.deep} />
      <SvgText x={roadRect.x + roadRect.w / 2} y={roadRect.y + roadRect.h / 2 + 3} fontSize={9} fill="#fff" textAnchor="middle" transform={road === 'E' || road === 'W' ? `rotate(${road === 'E' ? 90 : -90} ${roadRect.x + roadRect.w / 2} ${roadRect.y + roadRect.h / 2})` : undefined}>{`ROAD · ${input.facing.toUpperCase()} FACING`}</SvgText>
      {marks.map(s => {
        const v = plan.setbacks[s], horizontal = s === 'N' || s === 'S';
        const cx = horizontal ? sx(plan.plotE / 2) : s === 'W' ? pad + sbW / 2 : pad + plotW - sbE / 2;
        const cy = !horizontal ? sy(plan.plotN / 2) : s === 'N' ? pad + sbN / 2 : pad + plotH - sbS / 2;
        return <SvgText key={s} x={cx} y={cy + 3} fontSize={8} fill={muted} textAnchor="middle" transform={horizontal ? undefined : `rotate(-90 ${cx} ${cy})`}>{margin(v)}</SvgText>;
      })}
      <Rect x={sx(b.x) - 2} y={sy(b.y) - 2} width={b.w * scale + 4} height={b.h * scale + 4} rx={8} fill="#FFFFFF" stroke={colors.deep} strokeWidth={3} />
      {floor.rooms.map(r => {
        const w = r.w * scale, h = r.h * scale, x = sx(r.x), y = sy(r.y), cx = x + w / 2, cy = y + h / 2;
        const open = r.kind === 'open', fit = fitLabel(open ? 'Open' : r.name, w - 3, h - 3);
        const showDim = !open && !!fit && !fit.rotate && w >= 54 && h >= 34 && fit.size >= 9;
        const label = open ? (w >= 78 && h >= 34 ? 'OPEN CENTRE' : fit?.text || '') : fit?.text || '';
        return <G key={r.id}>
          <Rect x={x + 1.5} y={y + 1.5} width={Math.max(0, w - 3)} height={Math.max(0, h - 3)} rx={5} fill={FILL[r.kind]} stroke={EDGE[r.kind]} strokeWidth={open ? 1.4 : 1} strokeDasharray={open ? '4 3' : undefined} />
          {!!fit && <SvgText x={cx} y={cy + (showDim ? -2 : fit.size * 0.35)} fontSize={fit.size} fontWeight="600" fill={ink} textAnchor="middle" transform={fit.rotate ? `rotate(-90 ${cx} ${cy})` : undefined}>{label}</SvgText>}
          {showDim && <SvgText x={cx} y={cy + 10} fontSize={8} fill={muted} textAnchor="middle">{open ? 'Brahmasthan' : dim(r.w, r.h)}</SvgText>}
        </G>;
      })}
      <Circle cx={doorX} cy={doorY} r={9} fill="rgba(201,35,195,0.25)" /><Circle cx={doorX} cy={doorY} r={5} fill="#C923C3" stroke="#fff" strokeWidth={1.5} />
      <SvgText x={sx(plan.plotE / 2)} y={ewY} fontSize={9} fill={muted} textAnchor="middle">{`${Math.round(plan.plotE * 10) / 10} ft  (E–W)`}</SvgText>
      <SvgText x={nsX} y={pad + plotH / 2} fontSize={9} fill={muted} textAnchor="middle" transform={`rotate(-90 ${nsX} ${pad + plotH / 2})`}>{`${Math.round(plan.plotN * 10) / 10} ft  (N–S)`}</SvgText>
      <G transform={`translate(${width - 13} ${road === 'N' ? height - 24 : 14})`}><Path d="M0 -9 L5 3 L0 0 L-5 3 Z" fill={ink} /><SvgText x={0} y={14} fontSize={9} fontWeight="700" fill={ink} textAnchor="middle">N</SvgText></G>
    </Svg>}
  </View>;
}
