import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { AppText as Text } from '../AppText';
import { colors } from '../theme';

// Circular score: how many placement checks passed.
export function ScoreRing({ passed, total, size = 84, text }: { passed: number; total: number; size?: number; text?: string }) {
  const r = (size - 12) / 2, c = 2 * Math.PI * r, frac = total ? passed / total : 0;
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Defs><LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFFFFF" /><Stop offset="1" stopColor="#FFB8EC" /></LinearGradient></Defs>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.28)" strokeWidth={8} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </Svg>
    <Text style={{ color: '#fff', fontSize: text ? 27 : 20, fontWeight: '800' }}>{text ?? `${passed}/${total}`}</Text>
  </View>;
}

// Donut chart of where the construction money goes.
export function Donut({ slices, size = 150, center, sub }: { slices: { amount: number; color: string }[]; size?: number; center: string; sub: string }) {
  const r = (size - 24) / 2, c = 2 * Math.PI * r, total = slices.reduce((n, s) => n + s.amount, 0) || 1;
  const starts = slices.map((_, k) => slices.slice(0, k).reduce((n, x) => n + x.amount / total * c, 0));
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.soft} strokeWidth={20} fill="none" />
      {slices.map((s, k) => <Circle key={k} cx={size / 2} cy={size / 2} r={r} stroke={s.color} strokeWidth={20} fill="none" strokeDasharray={`${Math.max(0, s.amount / total * c - 2)} ${c}`} strokeDashoffset={-starts[k]} transform={`rotate(-90 ${size / 2} ${size / 2})`} />)}
    </Svg>
    <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '800' }}>{center}</Text><Text style={{ color: colors.muted, fontSize: 11 }}>{sub}</Text>
  </View>;
}
