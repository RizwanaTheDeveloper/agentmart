// Coins: the buyer's balance and the coin packs. The server keeps every balance and checks every Google Play purchase.
// Packs are bought with Google Play on Android (coin-purchase.native.tsx). Other platforms show the Buy buttons and explain that purchases are set up in the Android app.
import { dateLocale, t } from '../i18n';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { buyerApi } from '../api';
import { gradients } from '../palette';
import { useBuyer } from '../state';
import { colors, isDarkTheme, themed } from '../theme';
import { useCoinPurchase } from '../coin-purchase';

type CoinsResponse = { balance: number; packs: Record<string, number> };
type CoinPack = { productId: string; coins: number };
type CoinEntry = { id: string; delta: number; reason: string; ref: string; created: string };
// What each kind of movement is called in the history. Unknown kinds are shown as they are.
const reasonLabels: Record<string, string> = { purchase: 'Coins bought', trends: 'Future price trends', airaa: 'Airaa reply', manual: 'Manual grant', 'register-view': 'Government record view', 'chat-unlock': 'Seller enquiry', refund: 'Refund' };

// The icon in front of each kind of movement in the history.
const reasonIcons: Record<string, keyof typeof Ionicons.glyphMap> = { purchase: 'bag-add', trends: 'trending-up', airaa: 'sparkles', manual: 'gift', 'register-view': 'document-text', 'chat-unlock': 'chatbubbles', refund: 'arrow-undo' };

// Pastel tints for the pack tiles: pink, lavender and mint, fading to the card colour at the bottom.
const packTints = () => isDarkTheme() ? ['#5A2A46', '#443063', '#22493D'] : ['#FFD9EC', '#E2D6FF', '#CFF3E4'];
const when = (iso: string) => new Date(iso).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// The iSmart coin: a polished gold coin. A metal rim, a bright face, an engraved iS and a sparkle,
// so it looks like a shiny game coin.
function CoinLogo({ size }: { size: number }) {
  const rim = Math.max(2, size * 0.09);
  return <View accessibilityLabel={t('Smart coin')} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E0A100', backgroundImage: 'linear-gradient(145deg, #FFF6BF 0%, #F7C21A 45%, #B97700 100%)', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 16px -6px rgba(185,119,0,0.9)' }}>
    <View style={{ width: size - rim * 2, height: size - rim * 2, borderRadius: size, backgroundColor: '#FFD94A', backgroundImage: 'linear-gradient(160deg, #FFF3A6 0%, #FFD23F 50%, #E8A000 100%)', borderWidth: Math.max(1, size * 0.03), borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: size * 0.6, height: size * 0.6, borderRadius: size * 0.3, borderWidth: Math.max(1, size * 0.03), borderColor: 'rgba(160,95,0,0.35)' }} />
      <Text style={{ color: '#FFF9DC', fontSize: size * 0.34, letterSpacing: -size * 0.01, textShadowColor: '#A8640A', textShadowOffset: { width: 0, height: size * 0.03 }, textShadowRadius: 0 }}>iS</Text>
    </View>
    <View style={{ position: 'absolute', top: size * 0.12, left: size * 0.22, width: size * 0.2, height: size * 0.1, borderRadius: size * 0.05, backgroundColor: 'rgba(255,255,255,0.9)', transform: [{ rotate: '-30deg' }] }} />
    <View style={{ position: 'absolute', bottom: size * 0.14, right: size * 0.16, width: size * 0.08, height: size * 0.08, borderRadius: size * 0.04, backgroundColor: 'rgba(255,255,255,0.8)' }} />
  </View>;
}

// One coin standing up, with two coins stacked on the table beside it. Seen from the side, each coin is a rounded
// gold edge with a shine on top and fine ridges, and the lower one peeks out a little so the stack looks real.
function CoinEdge({ width, height }: { width: number; height: number }) {
  const ridges = [0.18, 0.3, 0.42, 0.54, 0.66, 0.78];
  return <View style={{ width, height, borderRadius: height / 2, overflow: 'hidden', backgroundColor: '#F7C21A', backgroundImage: 'linear-gradient(145deg, #FFF6BF 0%, #F7C21A 45%, #B97700 100%)', borderWidth: 1, borderColor: '#B97700', boxShadow: '0 3px 6px -2px rgba(120,70,0,0.55)' }}>
    <View style={{ position: 'absolute', left: width * 0.08, right: width * 0.08, top: height * 0.14, height: height * 0.22, borderRadius: height, backgroundColor: 'rgba(255,255,255,0.85)' }} />
    {ridges.map(x => <View key={x} style={{ position: 'absolute', left: width * x, top: height * 0.1, bottom: height * 0.1, width: 1, backgroundColor: 'rgba(140,85,0,0.22)' }} />)}
  </View>;
}

function CoinPair({ size, stacked = 2, faces = 1 }: { size: number; stacked?: number; faces?: number }) {
  // The standing coin is on the left and covers 80% of the stack, which sits on the right. A bigger pack has more coins in the stack,
  // and some packs have more than one standing coin side by side.
  const width = size * 0.86, edge = size * 0.3, gap = size * 0.02;
  const stackW = width + size * 0.05;
  const step = stacked > 2 ? edge * 0.6 : edge + gap;
  const stackH = edge + step * (stacked - 1);
  const shift = size * 0.2 * (faces - 1);
  const stackLeft = size - stackW * 0.8 + shift;
  return <View accessibilityLabel={t('iSmart coins')} style={{ width: size + stackW * 0.2 + shift, height: size }}>
    <View style={{ position: 'absolute', left: stackLeft, top: size - stackH, width: stackW, height: stackH }}>
      {Array.from({ length: stacked }, (_, i) => <View key={i} style={{ position: 'absolute', left: i % 2 ? size * 0.05 : 0, top: (stacked - 1 - i) * step }}><CoinEdge width={width} height={edge} /></View>)}
    </View>
    {Array.from({ length: faces }, (_, i) => <View key={`face${i}`} style={{ position: 'absolute', left: size * 0.2 * i, top: 0 }}><CoinLogo size={size} /></View>)}
  </View>;
}

// Tap a history row to see what it was for. A refund says why the feature failed (the reason is saved with the refund).
function explain(entry: { delta: number; reason: string; ref: string }) {
  const amount = Math.abs(entry.delta);
  if (entry.reason !== 'refund') return entry.delta > 0 ? 'Coins added to your wallet.' : `${amount} coins were spent on this.`;
  const why: Record<string, string> = {
    'trends:not-set-up': 'Future price trends are not set up on this server yet, so nothing could be made. The coins were given back.',
    'trends:service-error': 'The forecast service could not make the forecast. The coins were given back.',
    'trends:unreachable': 'The forecast service did not answer. The coins were given back.',
    'register-view': 'The government record service did not answer. The coins were given back.',
  };
  return why[entry.ref] || 'This feature did not finish, so the coins were given back.';
}

// The wallet as it was last loaded, for this sign-in: shown at once when the Wallet is opened again, while fresh figures load.
let saved: { token: string; balance: number; packs: CoinPack[]; entries?: CoinEntry[] } | null = null;

export default function Coins() {
  const [openId, setOpenId] = useState<string | null>(null);
  const token = useBuyer().session?.token || '';
  const last = saved?.token === token ? saved : null;
  const [balance, setBalance] = useState<number | null>(last?.balance ?? null);
  const [packs, setPacks] = useState<CoinPack[]>(last?.packs ?? []);
  const [entries, setEntries] = useState<CoinEntry[]>(last?.entries ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError('');
    try {
      // The balance and packs show as soon as they arrive, without waiting for the history.
      let loaded: CoinEntry[] | undefined = saved?.token === token ? saved.entries : undefined;
      await Promise.all([
        buyerApi<CoinsResponse>('coins', { token }).then(data => {
          const list = Object.entries(data.packs).map(([productId, coins]) => ({ productId, coins })).sort((a, b) => a.coins - b.coins);
          saved = { token, balance: data.balance, packs: list, entries: loaded };
          setBalance(data.balance);
          setPacks(list);
        }),
        buyerApi<{ entries: CoinEntry[] }>('coins/history', { token }).then(history => {
          loaded = history.entries;
          if (saved?.token === token) saved.entries = loaded;
          setEntries(history.entries);
        }),
      ]);
    } catch (e) {
      setError((e as Error).message || 'Could not load your coins. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  // Reload the balance and history every time the Wallet is opened, so coins spent elsewhere show up at once.
  useFocusEffect(useCallback(() => { void Promise.resolve().then(load); }, [load]));

  const purchase = useCoinPurchase({ token, productIds: packs.map(p => p.productId), onCredited: () => void load() });

  // No top inset here: the coloured strip behind the status bar (WorkspaceSwitch) already takes that space.
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={s.screen}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={() => router.back()} style={s.back}><Ionicons name="chevron-back" size={24} color={colors.ink} /></Pressable>
      <Text accessibilityRole="header" style={s.headerTitle}>Wallet</Text>
    </View>
    <ScrollView contentContainerStyle={s.content}>
      <>
        <View style={s.hero}>
          <View style={[s.bubble, { width: 190, height: 190, right: -50, top: -80 }]} />
          <View style={[s.bubble, { width: 110, height: 110, left: -30, bottom: -60 }]} />
          <Ionicons name="sparkles" size={18} color="#FFE98A" style={{ position: 'absolute', right: 100, bottom: 88 }} />
          <View style={s.heroTop}>
            <Ionicons name="wallet" size={18} color="#FFFFFF" />
            <Text style={s.heroLabel}>Your balance</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Refresh balance')} hitSlop={6} disabled={loading} onPress={() => void load()} style={({ pressed }) => [s.refresh, (loading || pressed) && { opacity: 0.6 }]}><Ionicons name="refresh" size={19} color="#FFFFFF" /></Pressable>
          </View>
          <View style={s.heroMain}>
            <View style={s.heroFigures}>
              {loading && balance === null ? <ActivityIndicator color="#FFFFFF" style={s.heroLoading} accessibilityLabel={t('Loading your coins')} />
                : <Text numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={t('Coin balance: {v0}', { v0: balance ?? 0 })} style={s.balance}>{(balance ?? 0).toLocaleString()}</Text>}
              <Text style={s.heroUnit}>iSmart coins</Text>
            </View>
            <CoinPair size={72} stacked={4} />
          </View>
        </View>
        {!!error && <Text accessibilityRole="alert" style={[s.error, s.heroError]}>{error}</Text>}

        <View style={s.card}>
          <Text accessibilityRole="header" style={s.title}>Top up</Text>
          <Text style={s.text}>Pick a coin pack. Coins are added to your wallet once the purchase is confirmed.</Text>
          <View style={s.packRow}>{packs.map((pack, index) => {
            const price = purchase.priceOf(pack.productId);
            // Buy stays tappable everywhere except while a purchase is starting, or while Android is still loading prices.
            const canBuy = !purchase.buying && (purchase.status === 'unavailable' || (purchase.status === 'ready' && !!price));
            const label = purchase.buying === pack.productId ? 'Buying…'
              : price ? price
              : purchase.status === 'unavailable' ? 'Buy' : 'Loading…';
            return <View key={pack.productId} style={[s.packTile, { backgroundImage: `linear-gradient(180deg, ${packTints()[index % 3]}, ${colors.surface})` }]}>
              <CoinPair size={34} stacked={pack.coins >= 1000 ? 6 : pack.coins >= 500 ? 4 : 2} faces={pack.coins >= 500 ? 2 : 1} />
              <View style={s.packTileBody}>
                <Text style={s.packNumber}>{pack.coins.toLocaleString()}</Text>
                <Text style={s.packUnit}>coins</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`${t('Buy {count} coins', { count: pack.coins })}${price ? `, ${price}` : ''}`} disabled={!canBuy} onPress={() => purchase.buy(pack.productId)} style={({ pressed }) => [s.buy, !canBuy && s.buyOff, pressed && canBuy && s.pressed]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[s.buyText, !canBuy && s.buyOffText]}>{label}</Text>
              </Pressable>
            </View>;
          })}</View>
          {!!token && !packs.length && !loading && !error && <Text style={s.text}>No coin packs are available right now.</Text>}
          {!!purchase.error && <Text accessibilityRole="alert" style={s.error}>{purchase.error}</Text>}
          {!!purchase.notice && <Text style={s.text}>{purchase.notice}</Text>}
        </View>

        <View style={s.card}>
          <Text accessibilityRole="header" style={s.title}>History</Text>
          {entries.map((entry, index) => { const added = entry.delta > 0; return <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{ expanded: openId === entry.id }} onPress={() => setOpenId(openId === entry.id ? null : entry.id)} style={({ pressed }) => [s.entry, index > 0 && s.entryLine, pressed && { opacity: 0.7 }]}>
            <View style={[s.entryIcon, { backgroundColor: added ? s.added.backgroundColor : colors.soft }]}>
              <Ionicons name={reasonIcons[entry.reason] || (added ? 'arrow-down' : 'arrow-up')} size={20} color={added ? colors.emerald : colors.green} />
            </View>
            <View style={s.entryBody}>
              <Text style={s.entryTitle}>{reasonLabels[entry.reason] || entry.reason}</Text>
              <Text style={s.entryDate}>{when(entry.created)}</Text>
            </View>
            <View style={[s.delta, added ? s.added : s.spent]}><Text accessibilityLabel={t('{v0} {v1} coins', { v0: added ? 'Added' : 'Spent', v1: Math.abs(entry.delta) })} style={[s.deltaText, { color: added ? colors.emerald : colors.danger }]}>{added ? '+' : '−'}{Math.abs(entry.delta).toLocaleString()}</Text></View>
            {openId === entry.id && <Text style={s.entryNote}>{explain(entry)}</Text>}
          </Pressable>; })}
          {loading && !entries.length && <ActivityIndicator color={colors.green} accessibilityLabel={t('Loading your history')} />}
          {!!token && !entries.length && !loading && !error && <Text style={s.text}>No coins bought or spent yet.</Text>}
        </View>
      </>
    </ScrollView>
  </SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  // Seller Studio's Wallet (seller/app/seller-wallet.tsx) has the same design: keep the two alike.
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: '0 6px 14px -8px rgba(101,52,220,0.45)' },
  headerTitle: { color: colors.ink, fontSize: 24, fontWeight: '700' },
  content: { paddingHorizontal: 14, paddingTop: 4, gap: 14, paddingBottom: 32 },
  // The balance: a glossy purple card with white text and big gold coins.
  hero: { width: '100%', maxWidth: 560, alignSelf: 'center', overflow: 'hidden', borderRadius: 28, padding: 20, gap: 14, backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 18px 32px -16px rgba(140,45,205,0.75)' },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroLabel: { flex: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  refresh: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  heroMain: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  heroFigures: { flex: 1, minWidth: 0 },
  heroLoading: { height: 62, alignSelf: 'flex-start' },
  balance: { color: '#FFFFFF', fontSize: 54, lineHeight: 62, fontWeight: '700' },
  heroUnit: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  heroError: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 6 },
  card: { width: '100%', maxWidth: 560, alignSelf: 'center', borderRadius: 28, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16, gap: 10, boxShadow: '0 14px 30px -18px rgba(101,52,220,0.45)' },
  title: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  text: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 14 },
  // Pack tiles sit side by side, each with its coins, amount and button.
  packRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  packTile: { flexGrow: 1, flexBasis: '30%', minWidth: 0, alignItems: 'center', gap: 10, paddingHorizontal: 5, paddingTop: 18, paddingBottom: 6, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  packTileBody: { alignItems: 'center' },
  packNumber: { color: colors.ink, fontSize: 23, lineHeight: 28, fontWeight: '700', textAlign: 'center' },
  packUnit: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  // The button fills its tile and shows only the price, so a long price stays on one line.
  buy: { alignSelf: 'stretch', borderRadius: 999, backgroundColor: colors.fill, backgroundImage: gradients.primary, paddingHorizontal: 2, paddingVertical: 9, minHeight: 42, alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 18px -10px rgba(214,58,189,0.8)' },
  buyOff: { backgroundColor: colors.soft, backgroundImage: 'none', boxShadow: 'none' },
  buyText: { color: 'white', fontSize: 13, fontWeight: '700' },
  buyOffText: { color: colors.muted },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  // History: plain rows with a thin line between them. A tapped row shows its explanation underneath.
  entry: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 10 },
  entryLine: { borderTopWidth: 1, borderTopColor: colors.line },
  entryIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  entryBody: { flex: 1, minWidth: 0, gap: 2 },
  entryTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  entryDate: { color: colors.muted, fontSize: 12 },
  entryNote: { flexBasis: '100%', color: colors.muted, fontSize: 13, lineHeight: 19 },
  delta: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  added: { backgroundColor: isDarkTheme() ? '#1F3B31' : '#DDF5EC' },
  spent: { backgroundColor: colors.dangerSoft },
  deltaText: { fontSize: 15, fontWeight: '700' },
}));
