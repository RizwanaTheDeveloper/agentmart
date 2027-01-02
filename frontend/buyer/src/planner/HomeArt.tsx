import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { isDarkTheme } from '../palette';
import { BUILDING_TYPES, type ArchStyle, type BuildingType, type Facing } from './engine';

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

// The open margins around the house, drawn with the road at the top. The four margin boxes of the plot step sit around it.
export function MarginSketch({ ink, size = 96 }: { ink: string; size?: number }) {
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"><Svg width={size} height={size} viewBox="0 0 100 100">
    <Rect x="2" y="3" width="96" height="11" rx="3" fill={isDarkTheme() ? '#6B6180' : '#B9B2CB'} /><Path d="M7 8.5 H94" stroke="#FFFFFF" strokeWidth={1.4} strokeDasharray="5 4" />
    <Rect x="10" y="19" width="80" height="78" rx="8" fill="#A9DFC0" stroke={ink} strokeWidth={2} strokeDasharray="5 3" />
    <Path d="M50 21.5 V35 M50 81 V94.5 M12.5 58 H26 M74 58 H87.5" stroke={ink} strokeWidth={2.4} strokeLinecap="round" />
    <Rect x="29" y="38" width="42" height="40" rx="6" fill="#FFFFFF" /><Path d="M35 58 L50 45 L65 58Z" fill={ink} /><Rect x="39" y="57" width="22" height="14" rx="2" fill={ink} opacity={0.3} /><Rect x="46.5" y="61" width="7" height="10" rx="1.5" fill={ink} />
  </Svg></View>;
}

// The symbol of a building type. Villa and mansion have their own drawings, in the line style of the icons beside them.
export function BuildingIcon({ type, color, size = 21 }: { type: BuildingType; color: string; size?: number }) {
  if (type !== 'villa' && type !== 'mansion') return <Ionicons name={BUILDING_TYPES[type].icon as 'home-outline'} size={size} color={color} />;
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    {type === 'villa'
      // A modern two-storey villa with flat roofs, and its pool in front.
      ? <Path d="M8 4 H22 M10 4 V9.5 M20 4 V17.5 M2 9.5 H22 M4 9.5 V17.5 M2 17.5 H22 M13 6.8 H17 M7 17.5 V12.8 H11 V17.5 M14 13 H17 M3 21.3 q1.5 -1.5 3 0 t3 0 t3 0 t3 0 t3 0 t3 0" />
      // A mansion: a pillared front under a pediment and flag, with a wing on each side.
      : <Path d="M7 9 L12 5 L17 9 Z M12 5 V1.5 H15 M8 9 V21 M16 9 V21 M8 11.5 H2.5 V21 M16 11.5 H21.5 V21 M1 21 H23 M10.3 21 V15.5 a1.7 1.7 0 0 1 3.4 0 V21 M5.2 14.5 V17 M18.8 14.5 V17" />}
  </Svg>;
}

// A common plot size: the plot in its own proportions with the building on it, drawn larger for each size up the list.
export function PlotSizeArt({ type, width, depth, rank, of, color }: { type: BuildingType; width: number; depth: number; rank: number; of: number; color: string }) {
  const grow = of > 1 ? rank / (of - 1) : 1, h = 32 + 20 * grow, w = Math.max(22, h * Math.min(1, width / Math.max(depth, 1)));
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{ width: 60, height: 58, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={60} height={58} viewBox="0 0 60 58" style={{ position: 'absolute' }}><Rect x={30 - w / 2} y={29 - h / 2} width={w} height={h} rx={5} fill="#A9DFC0" fillOpacity={isDarkTheme() ? 0.25 : 0.55} stroke={color} strokeWidth={1.5} strokeDasharray="4 3" /></Svg>
    <View><BuildingIcon type={type} color={color} size={Math.round(15 + 11 * grow)} /></View>
  </View>;
}

// The three house styles: a flat-roofed modern home with wide glass, a present-day pitched-roof home, and an old tiled house
// with a pillared verandah.
export function StyleArt({ arch, ink, width = 80 }: { arch: ArchStyle; ink: string; width?: number }) {
  const wall = isDarkTheme() ? '#F2EAFB' : '#FFFFFF', glass = '#BFE0FB';
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none"><Svg width={width} height={width * 0.7} viewBox="0 0 100 70">
    <Ellipse cx="50" cy="64" rx="45" ry="4.5" fill={ink} opacity={0.16} />
    {arch === 'modern' ? <G>
      <Rect x="36" y="14" width="44" height="24" rx="2" fill={wall} /><Rect x="32" y="10" width="52" height="5" rx="2" fill={ink} /><Rect x="42" y="20" width="32" height="13" rx="2" fill={glass} /><Path d="M58 20 V33" stroke={wall} strokeWidth={2} />
      <Rect x="18" y="38" width="62" height="26" rx="2" fill={wall} /><Rect x="13" y="35" width="71" height="5" rx="2" fill={ink} /><Rect x="24" y="45" width="26" height="13" rx="2" fill={glass} /><Path d="M37 45 V58" stroke={wall} strokeWidth={2} /><Rect x="60" y="45" width="12" height="19" rx="1.5" fill={ink} />
    </G> : arch === 'contemporary' ? <G>
      <Rect x="24" y="31" width="52" height="33" rx="3" fill={wall} /><Path d="M17 34 L48 9 Q50 7.5 52 9 L83 34 Q84 37 81 37 H19 Q16 37 17 34Z" fill={ink} />
      <Circle cx="50" cy="24" r="4.5" fill={wall} /><Rect x="30" y="43" width="11" height="11" rx="2.5" fill={glass} /><Rect x="59" y="43" width="11" height="11" rx="2.5" fill={glass} /><Path d="M44.5 64 V49 a5.5 5.5 0 0 1 11 0 V64Z" fill={ink} />
    </G> : <G>
      <Rect x="25" y="26" width="50" height="38" fill={wall} /><Path d="M30 9 H70 L82 27 H18Z" fill={ink} /><Path d="M35 14 H65 M31 20 H69" stroke={wall} strokeWidth={1.3} opacity={0.6} />
      <Path d="M16 31 H84 L92 41 H8Z" fill={ink} opacity={0.85} /><G fill={ink} opacity={0.75}><Rect x="14" y="41" width="4" height="21" /><Rect x="32" y="41" width="4" height="21" /><Rect x="64" y="41" width="4" height="21" /><Rect x="82" y="41" width="4" height="21" /></G>
      <Rect x="44" y="45" width="12" height="17" rx="1" fill={ink} /><Rect x="10" y="61" width="80" height="4" rx="1" fill={ink} opacity={0.5} />
    </G>}
    <Circle cx="93" cy="59" r="5" fill="#7CCBA0" /><Circle cx="6" cy="60" r="4" fill="#94D8B3" />
  </Svg></View>;
}
