import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';
import { dim, type Floor, type Plan, type PlanInput, type Room } from './engine';

const FILL: Record<Room['kind'], string> = { room: '#F6F0FC', bath: '#DDEEFF', bed: '#E6DCFB', kitchen: '#FFE3CF', pooja: '#FFE08A', stairs: '#D8D0EE', open: '#FFFFFF', living: '#FBDDF3' };
const EDGE: Record<Room['kind'], string> = { room: '#B9A8DC', bath: '#7FB3E6', bed: '#8E6FE0', kitchen: '#F0A36B', pooja: '#E0B020', stairs: '#9A8CC4', open: '#6534DC', living: '#D77FC9' };

// Compass-aligned concept drawing: north is always up. Plot, margins, road, entrance and every room with its size.
export default function FloorPlan({ plan, input, floor }: { plan: Plan; input: PlanInput; floor: Floor }) {
  const [width, setWidth] = useState(0);
  const pad = 26, scale = width ? (width - pad * 2) / plan.plotE : 1, sx = (v: number) => pad + v * scale, sy = (v: number) => pad + v * scale;
  const height = pad * 2 + plan.plotN * scale;
  const road = plan.roadSide, ink = colors.ink, muted = colors.muted;
  const roadRect = road === 'N' ? { x: pad, y: 4, w: plan.plotE * scale, h: pad - 8 } : road === 'S' ? { x: pad, y: height - pad + 4, w: plan.plotE * scale, h: pad - 8 }
    : road === 'W' ? { x: 4, y: pad, w: pad - 8, h: plan.plotN * scale } : { x: width - pad + 4, y: pad, w: pad - 8, h: plan.plotN * scale };
  const b = plan.build, ent = plan.entrance;
  const doorX = road === 'N' || road === 'S' ? sx(b.x + b.w * (ent.includes('W') ? 0.17 : 0.83)) : road === 'W' ? sx(b.x) : sx(b.x + b.w);
  const doorY = road === 'W' || road === 'E' ? sy(b.y + b.h * (ent.includes('N') ? 0.17 : 0.83)) : road === 'N' ? sy(b.y) : sy(b.y + b.h);
  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
    {width > 0 && <Svg width={width} height={height} accessibilityLabel="Concept floor plan, north up">
      <Defs><LinearGradient id="plot" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#EFE7FB" /><Stop offset="1" stopColor="#FDE6F3" /></LinearGradient></Defs><Rect x={pad} y={pad} width={plan.plotE * scale} height={plan.plotN * scale} rx={10} fill="url(#plot)" stroke="#D9C9F2" strokeDasharray="5 4" />
      <Rect x={roadRect.x} y={roadRect.y} width={roadRect.w} height={roadRect.h} rx={4} fill={colors.deep} />
      <SvgText x={roadRect.x + roadRect.w / 2} y={roadRect.y + roadRect.h / 2 + 3} fontSize={9.5} fill="#fff" textAnchor="middle" transform={road === 'E' || road === 'W' ? `rotate(90 ${roadRect.x + roadRect.w / 2} ${roadRect.y + roadRect.h / 2})` : undefined}>{`ROAD · ${input.facing.toUpperCase()} FACING`}</SvgText>
      <Rect x={sx(b.x) - 2} y={sy(b.y) - 2} width={b.w * scale + 4} height={b.h * scale + 4} rx={8} fill="#FFFFFF" stroke={colors.deep} strokeWidth={3} />
      {floor.rooms.map(r => {
        const w = r.w * scale, h = r.h * scale, cx = sx(r.x) + w / 2, cy = sy(r.y) + h / 2, small = w < 46 || h < 30, fs = small ? 8 : 10;
        return <G key={r.id}>
          <Rect x={sx(r.x) + 1.5} y={sy(r.y) + 1.5} width={Math.max(0, w - 3)} height={Math.max(0, h - 3)} rx={6} fill={FILL[r.kind]} stroke={EDGE[r.kind]} strokeWidth={r.kind === 'open' ? 1.4 : 1} strokeDasharray={r.kind === 'open' ? '4 3' : undefined} />
          <SvgText x={cx} y={cy - (small ? 0 : 2)} fontSize={fs} fontWeight="600" fill={ink} textAnchor="middle">{r.kind === 'open' ? 'OPEN CENTRE' : r.name}</SvgText>
          {!small && r.kind !== 'open' && <SvgText x={cx} y={cy + 9} fontSize={8.5} fill={muted} textAnchor="middle">{dim(r.w, r.h)}</SvgText>}
          {r.kind === 'open' && <SvgText x={cx} y={cy + 10} fontSize={8.5} fill={muted} textAnchor="middle">Brahmasthan</SvgText>}
        </G>;
      })}
      <Circle cx={doorX} cy={doorY} r={9} fill="rgba(201,35,195,0.25)" /><Circle cx={doorX} cy={doorY} r={5} fill="#C923C3" stroke="#fff" strokeWidth={1.5} />
      <SvgText x={sx(b.x + b.w / 2)} y={pad - 6} fontSize={9.5} fill={muted} textAnchor="middle">{`${Math.round(plan.plotE * 10) / 10} ft  (E–W)`}</SvgText>
      <SvgText x={8} y={pad + plan.plotN * scale / 2} fontSize={9.5} fill={muted} textAnchor="middle" transform={`rotate(-90 8 ${pad + plan.plotN * scale / 2})`}>{`${Math.round(plan.plotN * 10) / 10} ft  (N–S)`}</SvgText>
      <G transform={`translate(${width - 14} 14)`}><Path d="M0 -9 L5 3 L0 0 L-5 3 Z" fill={ink} /><SvgText x={0} y={14} fontSize={9.5} fontWeight="700" fill={ink} textAnchor="middle">N</SvgText></G>
      
    </Svg>}
  </View>;
}
