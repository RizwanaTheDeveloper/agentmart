// Seller Studio's Overview, drawn at once while the page underneath loads. With nothing kept yet (a seller's first visit
// on this phone) it is the same frame with empty cards, which fill in when the records arrive.
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { cachedRates } from '../../currency';
import { t } from '../../i18n';
import { isDarkTheme } from '../../theme';
import OverviewScreen from '../screens/OverviewScreen';
import { scrollMemory } from '../lib/kept';
import type { Chrome } from '../lib/slot';
import type { StartView } from '../lib/start-view';
import { palettes } from '../lib/theme';
import ChromeBars from './ChromeBars';

const HEADER = 58, NAV = 69;
const tabs = [['Overview', 'layout-dashboard'], ['Properties', 'building2'], ['Map', 'map-pin'], ['Chats', 'messages-square'], ['Settings', 'settings']];

type Props = { start: StartView | null; origin: string; busy: boolean; press: (selector: string, index?: number) => void };

export default function SellerStart({ start, origin, busy, press }: Props) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  // Seller Studio opens at the top of Overview.
  useState(() => { if (start?.data) scrollMemory(`${start.data.user.userId}:overview`).set(0); });
  const theme = start?.chrome?.theme ?? (isDarkTheme() ? 'dark' : 'light'), c = palettes[theme];
  const header = start?.chrome?.top?.height ?? HEADER, nav = start?.chrome?.nav?.height ?? NAV;
  const { width, height } = size;
  // The bars sit where this screen's own size puts them, in case the phone was turned since.
  const chrome: Chrome = {
    theme, drawer: null,
    top: { height: header, label: start?.chrome?.top?.label ?? 'Workspace', bell: start?.chrome?.top?.bell ?? 'Open notifications', dot: start?.chrome?.top?.dot ?? false },
    nav: height ? { top: height - nav, height: nav, items: start?.chrome?.nav?.items ?? tabs.map(([label, icon], i) => ({ label, icon, active: i === 0 })) } : null,
    assistant: height ? { x: width - 92, y: height - nav - 73, width: 72, height: 72 } : null,
  };
  const block = (style: object, key?: number) => <View key={key} style={[{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 20 }, style]} />;
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: c.pageColor }]} onLayout={e => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
    <View style={{ position: 'absolute', left: 0, right: 0, top: header, bottom: nav }}>
      {start?.data
        ? <OverviewScreen data={start.data} origin={origin} theme={theme} language={start.language} currency={start.currency} rates={cachedRates()} newViews={[]} press={press} />
        : <View accessible accessibilityLabel={t('Loading…')} style={[s.frame, { backgroundImage: c.page }]}>
          {block({ height: 40, width: '55%' })}
          <View style={s.row}>{[0, 1, 2].map(i => block({ flex: 1, height: 112 }, i))}</View>
          <View style={s.row}>{[0, 1].map(i => block({ flex: 1, height: 230 }, i))}</View>
          {block({ height: 180 })}
        </View>}
    </View>
    <ChromeBars chrome={chrome} press={press} />
    {busy && <View pointerEvents="none" style={s.busy}><View style={[s.spinner, { backgroundColor: c.card, boxShadow: c.shadow }]}><ActivityIndicator accessibilityLabel={t('Loading…')} size="large" color={c.violet} /></View></View>}
  </View>;
}

const s = StyleSheet.create({
  frame: { flex: 1, padding: 16, gap: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 9 },
  busy: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  spinner: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
