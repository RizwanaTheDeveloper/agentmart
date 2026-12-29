import { t } from './i18n';
// The coin drawings shared by the Buyer's Wallet (app/coins.tsx) and the Seller's (seller/modules/WalletScreen.tsx).
import { View } from 'react-native';
import { AppText as Text } from './AppText';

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

export function CoinPair({ size, stacked = 2, faces = 1 }: { size: number; stacked?: number; faces?: number }) {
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
