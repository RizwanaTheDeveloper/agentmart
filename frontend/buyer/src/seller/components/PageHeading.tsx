// The gradient page title and its button, as on Seller Studio's pages.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { font, palettes } from '../lib/theme';

type Props = { title: string; theme: 'light' | 'dark'; action?: { label: string; icon: React.ComponentProps<typeof Feather>['name']; onPress: () => void } };

export default function PageHeading({ title, theme, action }: Props) {
  const c = palettes[theme];
  const [width, setWidth] = useState(0);
  return <View style={s.row}>
    <View style={s.title}>
      <Text numberOfLines={1} onLayout={e => setWidth(e.nativeEvent.layout.width)} style={s.measure}>{title}</Text>
      {width > 0 && <Svg style={StyleSheet.absoluteFill} width={width} height={31}>
        <Defs><LinearGradient id="title" x1="0" y1="0" x2="1" y2="0"><Stop offset="0.1" stopColor={c.violet} /><Stop offset="0.95" stopColor={c.pink} /></LinearGradient></Defs>
        <SvgText x="0" y="25" fill="url(#title)" fontSize="28" fontWeight="800" letterSpacing="-0.56" fontFamily={font}>{title}</SvgText>
      </Svg>}
    </View>
    {action && <Pressable accessibilityRole="button" onPress={action.onPress} style={[s.button, { backgroundImage: c.fill, backgroundColor: c.violet }]}>
      <Feather name={action.icon} size={17} color="#FFFFFF" /><Text style={s.buttonText}>{action.label}</Text>
    </Pressable>}
  </View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 10, marginBottom: 18, minHeight: 40 },
  title: { flexShrink: 1 },
  measure: { fontFamily: font, fontSize: 28, fontWeight: '800', lineHeight: 31, letterSpacing: -0.56, opacity: 0 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 13 },
  buttonText: { fontFamily: font, color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
