import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, View, type ViewStyle } from 'react-native';
import { AppText as Text } from './AppText';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fragment, useState, type PropsWithChildren, type ReactNode } from 'react';
import { listings, type BuyerListing } from './data/listings';
import { useBuyer } from './state';
import { colors, styles as s } from './theme';
import { isDarkTheme } from './palette';
import { useResponsive } from './responsive';
import { ScrollLock } from './scroll-lock';
import { t } from './i18n';
import { getAppPrefs } from './app-preferences';
import { formatMoney } from './currency';
import { bankLoanAvailable, hasValue } from '../../shared/property-fields';
import PropertyGallery from './PropertyGallery';

// A price (stored in rupees) in the currency chosen in Settings → Currency: ₹25L / ₹1.3Cr in rupees, $32.5K / $1.2M and so on elsewhere.
export function money(value: number) { return formatMoney(value, getAppPrefs().currency); }
// Property cards: rupee amounts in the thousands are shortened to K (₹15,000 → ₹15K, ₹12,500 → ₹12.5K), like lakhs and crores already are (L, Cr).
// Other currencies already shorten thousands. Exact amounts stay on the property page.
export function moneyShort(value: number) {
  const n = Math.abs(value);
  if (getAppPrefs().currency !== 'INR' || n < 1000 || n >= 100000) return money(value);
  return `${value < 0 ? '-' : ''}₹${Math.round(n / 100) / 10}K`;
}
export function Screen({ children }: PropsWithChildren) { const r = useResponsive(), [locked, setLocked] = useState(false); return <SafeAreaView style={s.screen} edges={['left', 'right']}><ScrollLock.Provider value={setLocked}><ScrollView scrollEnabled={!locked} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { padding: r.pad, paddingBottom: r.pad + 16, gap: r.gap }]}>{children}</ScrollView></ScrollLock.Provider></SafeAreaView>; }
export function Intro({ title, subtitle, noEyebrow }: { title: string; subtitle: string; noEyebrow?: boolean }) {
  const store = useBuyer();
  return <>
    {!!store.connectionError && <Text accessibilityRole="alert" style={s.subtitle}>{store.connectionError}</Text>}
    <View style={{ gap: 9 }}><Text accessibilityRole="header" style={s.title}>{title}</Text>{!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}</View></>;
}
export function Chip({ label, active, onPress, small }: { label: string; active?: boolean; onPress: () => void; small?: boolean }) { return <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress} style={({ pressed }) => [s.chip, { minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 }, small && { minHeight: 30, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 }, active && s.chipActive, pressed && { opacity: 0.8 }]}><Text style={[s.chipText, small && { fontSize: 12 }, active && s.chipTextActive]}>{label}</Text></Pressable>; }
export function Primary({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) { return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.primary, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }, disabled && s.disabled]}><Text style={s.primaryText}>{label}</Text></Pressable>; }
export function Empty({ title, message }: { title: string; message: string }) { return <View style={s.empty}><Ionicons name="home-outline" size={36} color={colors.green} /><Text style={s.heading}>{title}</Text><Text style={[s.subtitle, { textAlign: 'center' }]}>{message}</Text><Primary label={t('Explore properties')} onPress={() => router.navigate('/discover')} /></View>; }

export function PropertyArt({ property }: { property: BuyerListing }) {
  if (property.photo) return <Image source={{ uri: property.photo }} accessibilityLabel={property.title} style={{ width: '100%', height: '100%' }} resizeMode="cover" />;
  const variant = Math.max(0, listings.indexOf(property)) % 4;
  const palette = [['#d9e0e8', '#7d8a98'], ['#eae4d8', '#ab9578'], ['#E0DCE8', '#8C7FA3'], ['#e9e2ed', '#a08aa8']][variant];
  const land = property.type === 'Plot' || property.type === 'Farm land';
  return <Svg width="100%" height="100%" viewBox="0 0 600 320" accessibilityLabel={t('{v0} illustration, not a property photograph', { v0: property.type })} role="img"><Rect width="600" height="320" fill={palette[0]} /><Circle cx="492" cy="60" r="30" fill="#ffffff88" /><Path d="M0 240Q150 155 320 220T600 195V320H0" fill={palette[1]} opacity={0.35} /><Path d="M0 290Q170 225 340 270T600 255V320H0" fill={palette[1]} opacity={0.45} />{land ? <><Path d="m95 222 212-105 199 104-204 103Z" fill="#e4ebf2" stroke="white" strokeWidth={5} /><Path d="m120 221 186-90 174 90-178 88Z" fill={palette[1]} stroke="white" strokeWidth={3} strokeDasharray="10 7" /><Path d="M302 170v-47" stroke={colors.green} strokeWidth={5} /><Circle cx="302" cy="118" r="14" fill={colors.peach} /><Circle cx="100" cy="143" r="28" fill={colors.green} /><Path d="M100 165v40" stroke={colors.green} strokeWidth={7} /></> : <><Path d="m180 235 0-137 128-47 140 65v145l-130 45Z" fill="#faf6eb" /><Path d="m308 51 140 65v145l-130 45Z" fill={palette[1]} /><Path d="m167 99 140-59 154 69-14 18-139-57-129 47Z" fill={colors.green} />{[0, 1, 2, 3].map(row => [0, 1, 2, 3].map(col => <Path key={`${row}-${col}`} d={`m${197 + col * 25} ${119 + row * 31 - col * 9} 14-5v21l-14 5Z`} fill="#a0abb7" />))}{[0, 1, 2].map(row => [0, 1, 2].map(col => <Path key={`r-${row}-${col}`} d={`m${334 + col * 32} ${100 + row * 43 + col * 14} 19 8v25l-19-8Z`} fill="#dae1e9" />))}<Path d="m263 232 25-9v60l-25-6Z" fill={colors.peach} /><Circle cx="490" cy="218" r="32" fill={colors.green} /></>}</Svg>;
}

// A property that is no longer available shows a Sold (or Rented) tag instead of For sale / For rent.
export const closedLabel = (p: { status?: string }) => p.status === 'Sold' ? 'Sold' : p.status === 'Rented' ? 'Rented' : '';
import { rentalMoveIn } from './rental';
export function PropertyCard({ property: p, style, compact }: { property: BuyerListing; style?: ViewStyle; compact?: boolean }) {
  const store = useBuyer();
  const saved = store.saved.includes(p.id), compared = store.compared.includes(p.id);
  const open = () => router.push({ pathname: '/property/[id]', params: { id: p.id } });
  const c = compact;
  // Sizes follow Seller Studio's phone cards (redesign.css): 2:1 cover, tight body, small text, 16px price.
  // Tapping anywhere on the card opens the property; the heart and Compare buttons inside keep their own action.
  return <Pressable testID="property-card" accessible={false} onPress={open} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.92 }]}><View style={[s.art, { aspectRatio: 1 }]}><PropertyGallery property={p} fallback={<PropertyArt property={p} />} onPress={open} overlay={<>{p.video ? <View accessibilityLabel={t('Has video')} style={{ position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(46,41,69,0.78)' }}><Ionicons name="videocam" size={13} color="#fff" /><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{t('Video')}</Text></View> : null}{bankLoanAvailable(p) ? <View testID="bank-loan-badge" accessibilityLabel={typeof p.insights?.loanBanks === 'string' && hasValue(p.insights.loanBanks) ? t('Bank loan available from {banks}', { banks: p.insights.loanBanks }) : t('Bank loan available')} style={{ position: 'absolute', left: c ? 8 : 12, top: c ? 38 : 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: c ? 7 : 8, paddingVertical: c ? 3 : 5, borderRadius: 6, backgroundColor: 'rgba(24,125,104,0.94)' }}><Ionicons name="cash-outline" size={c ? 12 : 14} color="#fff" /><Text style={{ color: '#fff', fontSize: c ? 11 : 12, fontWeight: '700' }}>{t('Bank loan')}</Text></View> : null}<View style={[s.cardBadge, c && { left: 8, top: 8, paddingHorizontal: 8, paddingVertical: 5 }, isDarkTheme() && { backgroundColor: 'hsla(280, 18%, 15.5%, 0.94)' }, closedLabel(p) && { backgroundColor: '#D93636' }]}><Text style={[s.badgeText, { color: closedLabel(p) ? '#fff' : isDarkTheme() ? 'hsl(212.5, 13.6%, 69%)' : '#2E2945' }, c && { fontSize: 11 }]}>{t(closedLabel(p) || (p.purpose === 'Rent' ? 'For rent' : 'For sale'))}</Text></View></>} /></View><View style={[s.cardBody, { padding: c ? 10 : 18, gap: c ? 2 : 12, flex: 1 }]}><View style={[s.between, c && { minHeight: 0, gap: 2, marginTop: -2 }]}><Text style={[s.eyebrowSmall, { color: colors.muted, fontSize: c ? 11 : 13, letterSpacing: c ? 0.25 : 0.5 }]} numberOfLines={1}>{t(p.type)} / {t(p.purpose)}</Text><Pressable accessibilityRole="button" accessibilityLabel={`${t(saved ? 'Unsave' : 'Save')} ${p.title}`} accessibilityState={{ selected: saved, disabled: !store.ready }} disabled={!store.ready} style={[s.heartInline, c && { width: 32, height: 32, marginVertical: -4 }]} onPress={() => store.save(p.id)}><Ionicons name={saved ? 'heart' : 'heart-outline'} size={c ? 20 : 24} color={saved ? colors.saved : colors.muted} /></Pressable></View><Pressable accessibilityRole="button" onPress={open} style={{ marginBottom: 3 }}><Text style={[s.cardTitle, c ? { fontSize: 15, lineHeight: 20, minHeight: 40 } : { minHeight: 46 }]} numberOfLines={2}>{p.title}</Text></Pressable><View style={[s.row, { alignItems: 'flex-start', flexWrap: 'nowrap', gap: c ? 3 : 6, paddingTop: 0 }]}><Ionicons name="location-outline" size={c ? 14 : 16} color={colors.muted} style={{ marginTop: 2 }} /><Text numberOfLines={1} style={[s.location, c && { fontSize: 12 }, { flex: 1 }]}>{p.locality}, {p.city}</Text></View><View style={[s.row, { gap: 4, paddingVertical: c ? 6 : 0, flexWrap: 'nowrap', alignItems: 'center' }]}><Text numberOfLines={1} style={[s.facts, c && { fontSize: 12 }, { flexShrink: 1 }]}>{p.area} {p.unit}</Text>{(p.bedrooms || hasValue(p.facing)) && <><View style={{ width: 1, height: c ? 10 : 12, backgroundColor: colors.line }} /><Text numberOfLines={1} style={[s.facts, c && { fontSize: 12 }, { flexShrink: 1 }]}>{p.bedrooms ? t('{count} BHK', { count: p.bedrooms }) : t(p.facing as string)}</Text></>}{!!p.views && <><View style={{ width: 1, height: c ? 10 : 12, backgroundColor: colors.line }} /><View accessibilityLabel={t(p.views === 1 ? '{count} view' : '{count} views', { count: p.views })} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Ionicons name="eye-outline" size={c ? 13 : 15} color={colors.muted} /><Text style={[s.facts, c && { fontSize: 12 }]}>{p.views.toLocaleString('en-IN')}</Text></View></>}</View><View style={[s.divider, { marginTop: 'auto' }]} /><View style={[s.between, { flexWrap: 'wrap', gap: 4, paddingTop: c ? 6 : 0 }]}><Text style={[s.price, { fontSize: c ? 18 : 21 }]}>{moneyShort(p.price)}{p.purpose === 'Rent' && <Text style={[s.location, c && { fontSize: 12 }]}> {t('/ month')}</Text>}{rentalMoveIn(p) && <Text style={[s.location, { fontSize: c ? 11 : 12, fontWeight: '600' }]}>{'\n'}{t('Move-in')} {moneyShort(rentalMoveIn(p)!.total)}</Text>}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Compare {v0}', { v0: p.title })} accessibilityState={{ selected: compared, disabled: !store.ready }} disabled={!store.ready} style={{ minHeight: c ? 30 : 36, paddingHorizontal: c ? 9 : 12, borderRadius: 999, backgroundColor: compared ? colors.fill : colors.soft, justifyContent: 'center' }} onPress={() => store.compare(p.id)}><Text style={{ fontSize: c ? 11 : 13, fontWeight: '600', color: compared ? 'white' : colors.green }}>{compared ? t('✓ Added') : t('+ Compare')}</Text></Pressable></View></View></Pressable>;
}

// renderAfterPair adds something full-width, such as an ad, after every complete row of two cards.
export function PropertyGrid({ properties, renderAfterPair }: { properties: BuyerListing[]; renderAfterPair?: (pair: number) => ReactNode }) {
  const [width, setWidth] = useState(0);
  // Always two cards per row; phones get the compact card like Seller Studio.
  const compact = !width || width < 520, gap = compact ? 8 : 16;
  const columns = 2;
  // Before the width is measured the cards are already drawn two to a row (a share of the row), then set to exact sizes, so nothing flashes big or blank.
  const cardWidth = width ? Math.floor((width - gap * (columns - 1)) / columns) : '48.5%';
  return <View style={[s.grid, { gap }]} onLayout={event => setWidth(event.nativeEvent.layout.width)}>{properties.map((p, i) => <Fragment key={p.id}><PropertyCard property={p} compact={compact} style={{ width: cardWidth }} />{i % 2 === 1 && renderAfterPair?.((i - 1) / 2)}</Fragment>)}</View>;
}
