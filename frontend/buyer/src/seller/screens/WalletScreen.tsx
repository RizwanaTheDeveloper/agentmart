// Seller Studio's Wallet in React Native, with the same coin drawings as the Buyer's Wallet. Whoever draws it gives it the
// wallet's words and handles refreshing and buying: the web page underneath, or the web-free route.
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CoinPair } from '../../CoinArt';
import { clickNth } from '../lib/chat-scripts';
import { scrollMemory } from '../lib/kept';
import type { Wallet } from '../lib/slot';
import { font, palettes } from '../lib/theme';

type Actions = { refresh: () => void; buy: (index: number) => void };
type Props = { wallet: Wallet; userId: string; theme: 'light' | 'dark'; actions: Actions };

const colours = {
  light: { violet: '#6534DC', ink: '#2E2945', muted: '#716B82', line: '#EDE3F1', surface: '#FFFFFF', soft: '#EFE7FB', danger: '#AA354D', dangerSoft: '#FCE8EE', emerald: '#187D68', emeraldSoft: '#DDF5EC', tints: ['#FFD9EC', '#E2D6FF', '#CFF3E4'], hero: 'linear-gradient(105deg, #6534DC, #C923C3)' },
  dark: { violet: '#B894F6', ink: '#F5EFFA', muted: '#BCACC8', line: '#46364F', surface: '#251D2D', soft: '#37264B', danger: '#EF9BAE', dangerSoft: '#452432', emerald: '#7CCDB2', emeraldSoft: '#1F3B31', tints: ['#5A2A46', '#443063', '#22493D'], hero: 'linear-gradient(105deg, #7445BA, #A83CA4)' },
};
const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = { 'Starting coins': 'gift-outline', 'Manual grant': 'gift-outline', 'Airaa reply': 'sparkles-outline', Refund: 'arrow-undo-outline' };

// The wallet over the web page: its buttons press the web page's own, so purchases work as before.
export function WebWalletScreen({ run, ...props }: Omit<Props, 'actions'> & { run: (script: string) => void }) {
  return <WalletScreen {...props} actions={{ refresh: () => run(clickNth('.sw-hero-top button')), buy: index => run(clickNth('.sw-pack button', index)) }} />;
}

export default function WalletScreen({ wallet, userId, theme, actions }: Props) {
  const c = palettes[theme], x = colours[theme];
  const scroll = scrollMemory(`${userId}:wallet`);
  const card = [s.card, { backgroundColor: x.surface, borderColor: x.line }];

  return <ScrollView contentOffset={{ x: 0, y: scroll.get() }} onScroll={e => scroll.set(e.nativeEvent.contentOffset.y)} scrollEventThrottle={100}
    style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <Text accessibilityRole="header" style={[s.heading, { color: x.ink }]}>Wallet</Text>

    <View style={[s.hero, { backgroundImage: x.hero, backgroundColor: '#6534DC' }]}>
      <View style={[s.bubble, { width: 190, height: 190, right: -50, top: -80 }]} />
      <View style={[s.bubble, { width: 110, height: 110, left: -30, bottom: -60 }]} />
      <Ionicons name="sparkles" size={18} color="#FFE98A" style={s.sparkle} />
      <View style={s.heroTop}>
        <Ionicons name="wallet-outline" size={18} color="#FFFFFF" />
        <Text style={s.heroLabel}>Your balance</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Refresh balance" hitSlop={6} disabled={wallet.loading} onPress={actions.refresh} style={[s.refresh, wallet.loading && { opacity: 0.6 }]}><Ionicons name="refresh" size={19} color="#FFFFFF" /></Pressable>
      </View>
      <View style={s.heroMain}>
        <View style={s.figures}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[s.balance, !wallet.balance && s.balanceLoading]}>{wallet.balance || 'Loading…'}</Text>
          <Text style={s.unit}>iSmart coins</Text>
        </View>
        <CoinPair size={72} stacked={4} />
      </View>
    </View>
    {!!wallet.error && <Text accessibilityRole="alert" style={[s.error, { color: x.danger, paddingHorizontal: 6 }]}>{wallet.error}</Text>}
    {!!wallet.tip && <View style={[s.tip, { backgroundColor: x.surface, borderColor: x.line }]}><Ionicons name="sparkles-outline" size={18} color={x.violet} /><Text style={[s.tipText, { color: x.muted }]}>{wallet.tip}</Text></View>}

    <View style={card}>
      <Text accessibilityRole="header" style={[s.title, { color: x.ink }]}>Top up</Text>
      <Text style={[s.text, { color: x.muted }]}>Pick a coin pack. Coins are added to your wallet once the purchase is confirmed.</Text>
      <View style={s.packs}>{wallet.packs.map((pack, i) => {
        const coins = Number(pack.coins.replace(/\D/g, ''));
        return <View key={pack.coins} style={[s.pack, { borderColor: x.line, backgroundColor: x.surface, backgroundImage: `linear-gradient(180deg, ${x.tints[i % 3]}, ${x.surface})` }]}>
          <CoinPair size={34} stacked={coins >= 1000 ? 6 : coins >= 500 ? 4 : 2} faces={coins >= 500 ? 2 : 1} />
          <View style={s.packBody}><Text style={[s.packNumber, { color: x.ink }]}>{pack.coins}</Text><Text style={[s.packUnit, { color: x.muted }]}>coins</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Buy ${pack.coins} coins`} disabled={pack.disabled} onPress={() => actions.buy(i)}
            style={[s.buy, pack.disabled ? { backgroundColor: x.soft } : { backgroundColor: '#6534DC', backgroundImage: x.hero, boxShadow: '0 10px 18px -10px rgba(214,58,189,0.8)' }]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.buyText, { color: pack.disabled ? x.muted : '#FFFFFF' }]}>{pack.label}</Text>
          </Pressable>
        </View>;
      })}</View>
      {!!wallet.note && <View style={s.note}><Ionicons name="phone-portrait-outline" size={16} color={x.violet} /><Text style={[s.tipText, { color: x.muted }]}>{wallet.note}</Text></View>}
      {!!wallet.notice && <Text style={[s.text, { color: x.emerald, fontWeight: '600' }]}>{wallet.notice}</Text>}
      {!!wallet.purchaseError && <Text accessibilityRole="alert" style={[s.error, { color: x.danger }]}>{wallet.purchaseError}</Text>}
    </View>

    <View style={card}>
      <Text accessibilityRole="header" style={[s.title, { color: x.ink }]}>History</Text>
      {!!wallet.empty && <Text style={[s.text, { color: x.muted }]}>{wallet.empty}</Text>}
      {wallet.history.length > 0 && <View>{wallet.history.map((entry, i) => <View key={i} style={[s.entry, i > 0 && { borderTopWidth: 1, borderTopColor: x.line }]}>
        <View style={[s.entryIcon, { backgroundColor: entry.added ? x.emeraldSoft : x.soft }]}><Ionicons name={icons[entry.title] || (entry.added ? 'arrow-down' : 'arrow-up')} size={20} color={entry.added ? x.emerald : x.violet} /></View>
        <View style={s.entryBody}><Text style={[s.entryTitle, { color: x.ink }]}>{entry.title}</Text><Text style={[s.entryDate, { color: x.muted }]}>{entry.when}</Text></View>
        <Text style={[s.delta, entry.added ? { color: x.emerald, backgroundColor: x.emeraldSoft } : { color: x.danger, backgroundColor: x.dangerSoft }]}>{entry.amount}</Text>
      </View>)}</View>}
    </View>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 14, paddingBottom: 100 },
  heading: { fontFamily: font, fontSize: 24, lineHeight: 32, fontWeight: '700', marginBottom: 6 },
  hero: { overflow: 'hidden', borderRadius: 28, padding: 20, gap: 14, boxShadow: '0 18px 32px -16px rgba(140,45,205,0.75)' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' },
  sparkle: { position: 'absolute', right: 100, bottom: 88 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroLabel: { flex: 1, fontFamily: font, color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  refresh: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  heroMain: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  figures: { flex: 1, minWidth: 0 },
  balance: { fontFamily: font, color: '#FFFFFF', fontSize: 54, lineHeight: 62, fontWeight: '700' },
  balanceLoading: { fontSize: 15, fontWeight: '400' },
  unit: { fontFamily: font, color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderRadius: 20 },
  tipText: { flex: 1, fontFamily: font, fontSize: 13, lineHeight: 19 },
  card: { gap: 10, padding: 16, borderWidth: 1, borderRadius: 28, boxShadow: '0 14px 30px -18px rgba(101,52,220,0.45)' },
  title: { fontFamily: font, fontSize: 19, lineHeight: 26, fontWeight: '700' },
  text: { fontFamily: font, fontSize: 14, lineHeight: 21 },
  error: { fontFamily: font, fontSize: 14 },
  packs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  pack: { flexGrow: 1, flexBasis: '30%', minWidth: 0, alignItems: 'center', gap: 10, paddingTop: 18, paddingHorizontal: 7, paddingBottom: 8, borderWidth: 1, borderRadius: 22 },
  packBody: { alignItems: 'center' },
  packNumber: { fontFamily: font, fontSize: 23, lineHeight: 28, fontWeight: '700' },
  packUnit: { fontFamily: font, fontSize: 12, lineHeight: 16 },
  buy: { alignSelf: 'stretch', minHeight: 42, paddingVertical: 9, paddingHorizontal: 4, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  buyText: { fontFamily: font, fontSize: 14, fontWeight: '700' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  entryIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  entryBody: { flex: 1, minWidth: 0, gap: 2 },
  entryTitle: { fontFamily: font, fontSize: 15, fontWeight: '600' },
  entryDate: { fontFamily: font, fontSize: 12 },
  delta: { fontFamily: font, fontSize: 15, fontWeight: '700', paddingVertical: 5, paddingHorizontal: 12, borderRadius: 999, overflow: 'hidden' },
});
