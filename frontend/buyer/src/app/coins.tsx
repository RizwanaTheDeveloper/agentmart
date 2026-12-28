// Coins: the buyer's balance and the coin packs. The server keeps every balance and checks every Google Play purchase.
// Packs are bought with Google Play on Android (coin-purchase.native.tsx). Other platforms show the Buy buttons and explain that purchases are set up in the Android app.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { buyerApi } from '../api';
import { gradients } from '../palette';
import { useBuyer } from '../state';
import { colors, themed } from '../theme';
import { useCoinPurchase } from '../coin-purchase';

type CoinsResponse = { balance: number; packs: Record<string, number> };
type CoinPack = { productId: string; coins: number };
type CoinEntry = { id: string; delta: number; reason: string; ref: string; created: string };
// What each kind of movement is called in the history. Unknown kinds are shown as they are.
const reasonLabels: Record<string, string> = { purchase: 'Coins bought', airaa: 'Airaa reply', manual: 'Manual grant', 'register-view': 'Government record view', 'chat-unlock': 'Seller chat', refund: 'Refund' };

export default function Coins() {
  const token = useBuyer().session?.token || '';
  // Phones narrower than 400px: the Buy button moves under each pack name, and the cards get less padding.
  const compact = useWindowDimensions().width < 400;
  const [balance, setBalance] = useState<number | null>(null);
  const [packs, setPacks] = useState<CoinPack[]>([]);
  const [entries, setEntries] = useState<CoinEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError('');
    try {
      const [data, history] = await Promise.all([
        buyerApi<CoinsResponse>('coins', { token }),
        buyerApi<{ entries: CoinEntry[] }>('coins/history', { token }),
      ]);
      setBalance(data.balance);
      setEntries(history.entries);
      setPacks(Object.entries(data.packs).map(([productId, coins]) => ({ productId, coins })).sort((a, b) => a.coins - b.coins));
    } catch (e) {
      setError((e as Error).message || 'Could not load your coins. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const purchase = useCoinPurchase({ token, productIds: packs.map(p => p.productId), onCredited: () => void load() });

  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={s.screen}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={s.back}><Ionicons name="chevron-back" size={24} color={colors.ink} /></Pressable>
      <Text accessibilityRole="header" style={s.headerTitle}>Wallet</Text>
    </View>
    <ScrollView contentContainerStyle={s.content}>
      <>
        <View style={s.card}>
          <Text style={s.text}>Your balance</Text>
          {loading && balance === null ? <ActivityIndicator color={colors.green} accessibilityLabel="Loading your coins" />
            : <Text accessibilityLabel={`Coin balance: ${balance ?? 0}`} style={s.balance}>{balance ?? 0} <Text style={s.balanceUnit}>coins</Text></Text>}
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          {!loading && <Pressable accessibilityRole="button" onPress={() => void load()} style={s.secondary}><Text style={s.secondaryText}>Refresh balance</Text></Pressable>}
        </View>

        <View style={s.card}>
          <Text accessibilityRole="header" style={s.title}>Top up</Text>
          <Text style={s.text}>Pick a coin pack. Coins are added to your wallet once the purchase is confirmed.</Text>
          {packs.map(pack => {
            const price = purchase.priceOf(pack.productId);
            // Buy stays tappable everywhere except while a purchase is starting, or while Android is still loading prices.
            const canBuy = !purchase.buying && (purchase.status === 'unavailable' || (purchase.status === 'ready' && !!price));
            const label = purchase.buying === pack.productId ? 'Buying…'
              : price ? `Buy · ${price}`
              : purchase.status === 'connecting' ? 'Connecting…'
              : purchase.status === 'ready' ? 'Loading price…' : 'Buy';
            return <View key={pack.productId} style={[s.pack, compact && s.packCompact]}>
              <View style={s.packIcon}><Ionicons name="wallet-outline" size={22} color={colors.green} /></View>
              <View style={s.packBody}>
                <Text style={s.packTitle}>{pack.coins} coins</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Buy ${pack.coins} coins`} disabled={!canBuy} onPress={() => purchase.buy(pack.productId)} style={({ pressed }) => [s.buy, compact && s.buyCompact, !canBuy && s.buyOff, pressed && canBuy && s.pressed]}>
                <Text style={[s.buyText, !canBuy && s.buyOffText]}>{label}</Text>
              </Pressable>
            </View>;
          })}
          {!!token && !packs.length && !loading && !error && <Text style={s.text}>No coin packs are available right now.</Text>}
          {!!purchase.error && <Text accessibilityRole="alert" style={s.error}>{purchase.error}</Text>}
          {!!purchase.notice && <Text style={s.text}>{purchase.notice}</Text>}
        </View>

        <View style={s.card}>
          <Text accessibilityRole="header" style={s.title}>History</Text>
          {entries.map(entry => <View key={entry.id} style={s.pack}>
            <View style={[s.packIcon, { backgroundColor: entry.delta > 0 ? colors.soft : colors.dangerSoft }]}>
              <Ionicons name={entry.delta > 0 ? 'arrow-down-outline' : 'arrow-up-outline'} size={20} color={entry.delta > 0 ? colors.green : colors.danger} />
            </View>
            <View style={s.packBody}>
              <Text style={s.packTitle}>{reasonLabels[entry.reason] || entry.reason}</Text>
              <Text style={s.packCaption}>{new Date(entry.created).toLocaleString()}</Text>
            </View>
            <Text accessibilityLabel={`${entry.delta > 0 ? 'Added' : 'Spent'} ${Math.abs(entry.delta)} coins`} style={[s.delta, { color: entry.delta > 0 ? colors.green : colors.danger }]}>{entry.delta > 0 ? '+' : '−'}{Math.abs(entry.delta)}</Text>
          </View>)}
          {!!token && !entries.length && !loading && !error && <Text style={s.text}>No coins bought or spent yet.</Text>}
        </View>
      </>
    </ScrollView>
  </SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: colors.ink, fontSize: 22, fontWeight: '600' },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  card: { width: '100%', maxWidth: 560, alignSelf: 'center', borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 22, gap: 14 },
  title: { color: colors.ink, fontSize: 20, fontWeight: '600' },
  text: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  balance: { color: colors.ink, fontSize: 40, fontWeight: '700' },
  balanceUnit: { color: colors.muted, fontSize: 18, fontWeight: '500' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14 },
  primary: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderRadius: 10, minHeight: 48, padding: 12, justifyContent: 'center', alignItems: 'center' },
  primaryText: { color: 'white', fontWeight: '600', fontSize: 15 },
  secondary: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, minHeight: 44, padding: 10, justifyContent: 'center', alignItems: 'center' },
  secondaryText: { color: colors.green, fontSize: 15, fontWeight: '500' },
  pack: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14 },
  packIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  packBody: { flex: 1, minWidth: 0, gap: 2 },
  packTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  packCaption: { color: colors.muted, fontSize: 12 },
  delta: { fontSize: 16, fontWeight: '700' },
  packCompact: { flexWrap: 'wrap' },
  buyCompact: { flexBasis: '100%', alignItems: 'center' },
  buy: { flexShrink: 0, borderRadius: 10, backgroundColor: colors.green, backgroundImage: gradients.primary, paddingHorizontal: 12, paddingVertical: 9, minHeight: 40, justifyContent: 'center' },
  buyOff: { backgroundColor: colors.soft, backgroundImage: 'none' },
  buyText: { color: 'white', fontSize: 13, fontWeight: '600' },
  buyOffText: { color: colors.muted, fontWeight: '500' },
  pressed: { opacity: 0.8 },
}));
