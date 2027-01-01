// Coins: the buyer's balance and the coin packs. The server keeps every balance and checks every Google Play purchase.
// Packs are bought with Google Play on Android (coin-purchase.native.tsx). Other platforms show the Buy buttons and explain that purchases are set up in the Android app.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '../AppText';
import { buyerApi } from '../api';
import { authClient } from '../auth/client';
import { gradients } from '../palette';
import { useBuyer } from '../state';
import { colors, themed } from '../theme';
import { useCoinPurchase } from '../coin-purchase';

type CoinsResponse = { balance: number; packs: Record<string, number> };
type CoinPack = { productId: string; coins: number };
type CoinEntry = { id: string; delta: number; reason: string; ref: string; created: string };
// What each kind of movement is called in the history. Unknown kinds are shown as they are.
const reasonLabels: Record<string, string> = { starter: 'Starting coins', purchase: 'Coins bought', trends: 'Future price trends', airaa: 'Airaa reply', manual: 'Manual grant', 'register-view': 'Government record view', 'chat-unlock': 'Seller enquiry', refund: 'Refund' };

// Pastel tints for the pack tiles, so each pack looks like a little sticker.
import { packStack, packTints } from '../../../shared/coin-packs';

// The iSmart coin: a polished gold coin. A metal rim, a bright face, an engraved iS and a sparkle,
// so it looks like a shiny game coin.
function CoinLogo({ size }: { size: number }) {
  const rim = Math.max(2, size * 0.09);
  return <View accessibilityLabel="Smart coin" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E0A100', backgroundImage: 'linear-gradient(145deg, #FFF6BF 0%, #F7C21A 45%, #B97700 100%)', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 16px -6px rgba(185,119,0,0.9)' }}>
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
  return <View accessibilityLabel="iSmart coins" style={{ width: size + stackW * 0.2 + shift, height: size }}>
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

export default function Coins({ seller = false }: { seller?: boolean } = {}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const buyerToken = useBuyer().session?.token || '';
  // The seller wallet uses the seller's account login; the buyer wallet uses the buyer login.
  const [sellerToken, setSellerToken] = useState('');
  useEffect(() => { if (seller) void authClient.freshToken().then(value => setSellerToken(value || '')); }, [seller]);
  const token = seller ? sellerToken : buyerToken;
  const path = (name: string) => (seller ? `seller/${name}` : name);
  // Phones narrower than 400px: the Buy button moves under each pack name, and the cards get less padding.
  const compact = useWindowDimensions().width < 400;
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
        buyerApi<CoinsResponse>(path('coins'), { token }).then(data => {
          const list = Object.entries(data.packs).map(([productId, coins]) => ({ productId, coins })).sort((a, b) => a.coins - b.coins);
          saved = { token, balance: data.balance, packs: list, entries: loaded };
          setBalance(data.balance);
          setPacks(list);
        }),
        buyerApi<{ entries: CoinEntry[] }>(path('coins/history'), { token }).then(history => {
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

  const purchase = useCoinPurchase({ token, productIds: packs.map(p => p.productId), onCredited: () => void load(), creditPath: path('coins/purchase') });

  // Inside Seller Studio the Studio header and bottom bar already frame the page, so there is no Back button and no top inset.
  return <SafeAreaView edges={seller ? ['left', 'right', 'bottom'] : ['top', 'left', 'right', 'bottom']} style={s.screen}>
    {seller
      ? <Text accessibilityRole="header" style={s.sellerTitle}>Wallet</Text>
      : <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={s.back}><Ionicons name="chevron-back" size={24} color={colors.ink} /></Pressable>
        <Text accessibilityRole="header" style={s.headerTitle}>Wallet</Text>
      </View>}
    <ScrollView contentContainerStyle={s.content}>
      <>
        <View style={[s.card, s.balanceCard]}>
          <View style={s.balanceTop}>
            <Text style={s.balanceLabel}>Your balance</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Refresh balance" disabled={loading} onPress={() => void load()} style={({ pressed }) => [s.refresh, (loading || pressed) && { opacity: 0.6 }]}><Ionicons name="refresh" size={18} color={colors.green} /></Pressable>
          </View>
          {loading && balance === null ? <ActivityIndicator color={colors.green} accessibilityLabel="Loading your coins" />
            : <View style={s.balanceCenter}>
              <CoinPair size={40} />
              <Text accessibilityLabel={`Coin balance: ${balance ?? 0}`} style={s.balance}>{balance ?? 0}</Text>
              <View style={s.balancePill}><Text style={s.balancePillText}>iSmart coins</Text></View>
            </View>}
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        </View>

        <View style={s.card}>
          <Text accessibilityRole="header" style={s.title}>Top up</Text>
          <Text style={s.text}>Pick a coin pack. Coins are added to your wallet once the purchase is confirmed.</Text>
          <View style={s.packRow}>{packs.map((pack, index) => {
            const price = purchase.priceOf(pack.productId);
            // Buy stays tappable everywhere except while a purchase is starting, or while Android is still loading prices.
            const canBuy = !purchase.buying && (purchase.status === 'unavailable' || (purchase.status === 'ready' && !!price));
            const label = purchase.buying === pack.productId ? 'Buying…'
              : price ? `Buy · ${price}`
              : purchase.status === 'connecting' ? 'Connecting…'
              : purchase.status === 'ready' ? 'Loading price…' : 'Buy';
            return <View key={pack.productId} style={[s.pack, s.packTile, { backgroundColor: packTints[index % packTints.length] }]}>
              <CoinPair size={26} {...packStack(pack.coins)} />
              <View style={[s.packBody, s.packTileBody]}>
                <Text style={s.packNumber}>{pack.coins}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Buy ${pack.coins} coins`} disabled={!canBuy} onPress={() => purchase.buy(pack.productId)} style={({ pressed }) => [s.buy, !canBuy && s.buyOff, pressed && canBuy && s.pressed]}>
                <Text style={[s.buyText, !canBuy && s.buyOffText]}>{label}</Text>
              </Pressable>
            </View>;
          })}</View>
          {!!token && !packs.length && !loading && !error && <Text style={s.text}>No coin packs are available right now.</Text>}
          {!!purchase.error && <Text accessibilityRole="alert" style={s.error}>{purchase.error}</Text>}
          {!!purchase.notice && <Text style={s.text}>{purchase.notice}</Text>}
        </View>

        <View style={s.card}>
          <Text accessibilityRole="header" style={s.title}>History</Text>
          {entries.map(entry => <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{ expanded: openId === entry.id }} onPress={() => setOpenId(openId === entry.id ? null : entry.id)} style={[s.pack, { flexWrap: 'wrap' }]}>
            <View style={[s.packIcon, { backgroundColor: entry.delta > 0 ? colors.soft : colors.dangerSoft }]}>
              <Ionicons name={entry.delta > 0 ? 'arrow-down-outline' : 'arrow-up-outline'} size={20} color={entry.delta > 0 ? colors.green : colors.danger} />
            </View>
            <View style={s.packBody}>
              <Text style={s.packTitle}>{reasonLabels[entry.reason] || entry.reason}</Text>
              <Text style={s.packCaption}>{new Date(entry.created).toLocaleString()}</Text>
            </View>
            <Text accessibilityLabel={`${entry.delta > 0 ? 'Added' : 'Spent'} ${Math.abs(entry.delta)} coins`} style={[s.delta, { color: entry.delta > 0 ? colors.green : colors.danger }]}>{entry.delta > 0 ? '+' : '−'}{Math.abs(entry.delta)}</Text>
            {openId === entry.id && <Text style={[s.packCaption, { flexBasis: '100%', fontSize: 13, lineHeight: 19, marginTop: 4 }]}>{explain(entry)}</Text>}
          </Pressable>)}
          {loading && !entries.length && <ActivityIndicator color={colors.green} accessibilityLabel="Loading your history" />}
          {!!token && !entries.length && !loading && !error && <Text style={s.text}>No coins bought or spent yet.</Text>}
        </View>
      </>
    </ScrollView>
  </SafeAreaView>;
}

const s = themed(() => StyleSheet.create({
  // A soft, cute wallet: pastel lavender cards with big rounded corners, bouncy pill buttons and friendly type.
  screen: { flex: 1, backgroundColor: colors.background, backgroundImage: gradients.page },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 0, paddingBottom: 0, marginTop: -8 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: '0 6px 14px -8px rgba(101,52,220,0.45)' },
  headerTitle: { color: colors.deep, fontSize: 26 },
  // The seller wallet's title matches the other Seller Studio pages: purple, heavy, no Back button.
  sellerTitle: { color: colors.green, fontSize: 28, fontWeight: '800', paddingHorizontal: 14, paddingTop: 4 },
  content: { paddingHorizontal: 14, paddingTop: 2, gap: 12, paddingBottom: 32 },
  // Every card is a rounded, soft-shadowed panel.
  card: { width: '100%', maxWidth: 560, alignSelf: 'center', borderRadius: 26, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 18, paddingVertical: 14, gap: 8, boxShadow: '0 12px 26px -16px rgba(101,52,220,0.4)' },
  // The balance card has a soft pastel background so it stands out from the rest.
  balanceCard: { backgroundColor: colors.soft, backgroundImage: gradients.soft },
  title: { color: colors.ink, fontSize: 22 },
  text: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  // The balance is centred: the coin, the big number, then a small pill with the coin name.
  balanceTop: { flexDirection: 'row', alignItems: 'center' },
  refresh: { marginLeft: 'auto', width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: '0 4px 10px -6px rgba(101,52,220,0.5)' },
  balanceLabel: { color: colors.muted, fontSize: 14, letterSpacing: 0.4 },
  balanceCenter: { alignItems: 'center', gap: 4, paddingVertical: 6 },
  balance: { color: colors.deep, fontSize: 52, lineHeight: 60 },
  balancePill: { marginTop: 4, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5, borderWidth: 1, borderColor: colors.line },
  balancePillText: { color: colors.green, fontSize: 14 },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  balanceUnit: { color: colors.green, fontSize: 18, marginLeft: 4 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14 },
  primary: { backgroundColor: colors.green, backgroundImage: gradients.primary, borderRadius: 999, minHeight: 50, padding: 12, justifyContent: 'center', alignItems: 'center', boxShadow: '0 12px 22px -12px rgba(214,58,189,0.8)' },
  primaryText: { color: 'white', fontSize: 16 },
  secondary: { borderWidth: 1.5, borderColor: colors.green, borderRadius: 999, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center', alignSelf: 'center' },
  secondaryText: { color: colors.green, fontSize: 15 },
  // Pack tiles: soft pastel rows with a coin and a bouncy pill button.
  pack: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors.soft },
  packIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px -6px rgba(101,52,220,0.5)' },
  packBody: { flex: 1, minWidth: 0, gap: 2 },
  // Pack tiles sit side by side, each with its coin, name and button stacked in the middle.
  packRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  packTile: { flexGrow: 1, flexBasis: '30%', minWidth: 0, flexDirection: 'column', alignItems: 'center', gap: 8, paddingVertical: 16, borderRadius: 22, borderWidth: 0, boxShadow: '0 10px 20px -14px rgba(101,52,220,0.5)' },
  packTileBody: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', alignItems: 'center', gap: 0 },
  packNumber: { color: colors.deep, fontSize: 24, textAlign: 'center' },
  packTitle: { color: colors.ink, fontSize: 16 },
  packCaption: { color: colors.muted, fontSize: 12 },
  delta: { fontSize: 17 },
  packCompact: { flexWrap: 'wrap' },
  buyCompact: { flexBasis: '100%', alignItems: 'center' },
  buy: { flexShrink: 0, borderRadius: 999, backgroundColor: colors.green, backgroundImage: gradients.primary, paddingHorizontal: 16, paddingVertical: 9, minHeight: 40, justifyContent: 'center', boxShadow: '0 10px 18px -10px rgba(214,58,189,0.8)' },
  buyOff: { backgroundColor: colors.surface, backgroundImage: 'none', boxShadow: 'none' },
  buyText: { color: 'white', fontSize: 14 },
  buyOffText: { color: colors.muted },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
}));
