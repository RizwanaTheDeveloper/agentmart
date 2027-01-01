import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { isDarkTheme } from '../palette';
import type { Facing } from './engine';

// Small drawings for the Home Planner's first page. They are decoration, so screen readers skip them.

// A friendly house with as many floors as the plan has (three at most). `ink` is the roof and door colour.
export function CuteHouse({ ink, floors = 1, width = 120 }: { ink: string; floors?: number; width?: number }) {
  const n = Math.min(3, Math.max(1, floors)), tall = n === 3 ? 20 : 26, top = 88 - n * tall - (n === 1 ? 6 : 0), wall = isDarkTheme() ? '#F2EAFB' : '#FFFFFF', glass = '#BFE0FB';
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"><Svg width={width} height={width * 0.8} viewBox="0 0 120 96">
    <Circle cx="34" cy="15" r="8" fill="#FFC95C" />
    <G fill="#FFFFFF" opacity={isDarkTheme() ? 0.45 : 0.95}><Circle cx="17" cy="25" r="6" /><Circle cx="25" cy="21" r="8" /><Circle cx="33" cy="26" r="5.5" /><Rect x="12" y="24" width="26" height="7.5" rx="3.7" /></G>
    <Ellipse cx="60" cy="89" rx="52" ry="5.5" fill={ink} opacity={0.16} />
    <Rect x="76" y={top - 19} width="8" height="17" rx="2" fill={ink} opacity={0.75} />
    <Rect x="32" y={top} width="56" height={88 - top} rx="5" fill={wall} />
    <Path d={`M26 ${top + 3} L57 ${top - 23} Q60 ${top - 25.5} 63 ${top - 23} L94 ${top + 3} Q96 ${top + 6} 92 ${top + 6} H28 Q24 ${top + 6} 26 ${top + 3}Z`} fill={ink} />
    <Path d={`M60 ${top - 3} l-5 -5 a3.2 3.2 0 0 1 5 -4.2 a3.2 3.2 0 0 1 5 4.2Z`} fill="#FFFFFF" />
    {Array.from({ length: n - 1 }, (_, i) => <G key={i}><Rect x="40" y={top + 9 + i * tall} width="12" height="11" rx="3" fill={glass} /><Rect x="54" y={top + 9 + i * tall} width="12" height="11" rx="3" fill={glass} /><Rect x="68" y={top + 9 + i * tall} width="12" height="11" rx="3" fill={glass} /></G>)}
    <Rect x="38" y="68" width="11" height="11" rx="3" fill={glass} /><Rect x="71" y="68" width="11" height="11" rx="3" fill={glass} />
    <Path d="M53 88 V73 a7 7 0 0 1 14 0 V88Z" fill={ink} /><Circle cx="63.5" cy="79" r="1.3" fill="#FFFFFF" />
    <Circle cx="22" cy="80" r="8" fill="#7CCBA0" /><Rect x="20.8" y="80" width="2.4" height="9" rx="1" fill="#A9795B" /><Circle cx="98" cy="83" r="6" fill="#94D8B3" /><Circle cx="105" cy="85" r="4.5" fill="#7CCBA0" />
  </Svg></View>;
}

// The plot in its true proportions with north at the top, and the road along the side it faces. `width` is the road frontage.
export function PlotSketch({ width, depth, facing, ink, size = 92 }: { width: number; depth: number; facing: Facing; ink: string; size?: number }) {
  const side = facing === 'East' || facing === 'West', across = side ? depth : width, down = side ? width : depth;
  const k = 60 / Math.max(across, down, 1), w = Math.max(18, across * k), h = Math.max(18, down * k), x = 50 - w / 2, y = 50 - h / 2, road = 9, off = 4;
  const strip = facing === 'North' ? { x: 6, y: y - off - road, width: 88, height: road } : facing === 'South' ? { x: 6, y: y + h + off, width: 88, height: road }
    : facing === 'East' ? { x: x + w + off, y: 6, width: road, height: 88 } : { x: x - off - road, y: 6, width: road, height: 88 };
  const line = side ? `M${strip.x + road / 2} 10 V90` : `M10 ${strip.y + road / 2} H90`, house = Math.min(w, h) * 0.5;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"><Svg width={size} height={size} viewBox="0 0 100 100">
    <Rect {...strip} rx={3} fill={isDarkTheme() ? '#6B6180' : '#B9B2CB'} /><Path d={line} stroke="#FFFFFF" strokeWidth={1.4} strokeDasharray="5 4" />
    <Rect x={x} y={y} width={w} height={h} rx={5} fill="#A9DFC0" stroke={ink} strokeWidth={2} strokeDasharray="5 3" />
    <G transform={`translate(${50 - house / 2}, ${50 - house / 2})`}><Path d={`M0 ${house * 0.5} L${house / 2} ${house * 0.04} L${house} ${house * 0.5}Z`} fill={ink} /><Rect x={house * 0.14} y={house * 0.48} width={house * 0.72} height={house * 0.46} rx={1.5} fill="#FFFFFF" /><Rect x={house * 0.4} y={house * 0.64} width={house * 0.2} height={house * 0.3} fill={ink} /></G>
  </Svg></View>;
}
