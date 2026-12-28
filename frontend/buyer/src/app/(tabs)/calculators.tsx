import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { gradients, isDarkTheme } from '../../palette';
import { AppText as Text } from '../../AppText';
import Area from '../../calculators/Area';
import Emi from '../../calculators/Emi';
import { areaUnitFromListing } from '../../../../shared/calculators-math';
import PriceCalc from '../../calculators/PriceCalc';
import Purchase from '../../calculators/Purchase';
import Yield from '../../calculators/Yield';
import { CalculatorScreen } from '../../calculators/CalculatorScreen';
import CurrencyConverter from '../../CurrencyConverter';
import { t } from '../../i18n';
import { colors, themed } from '../../theme';

// Each tool's own pastel colour: [tile tint, icon colour].
const tint = (k: number) => (isDarkTheme()
  ? [['#3A2C5C', '#C3AEFF'], ['#4A2443', '#F3A3E1'], ['#21354D', '#9CC8F7'], ['#1D3B30', '#86DDB5'], ['#45301E', '#F4B77E'], ['#3F2650', '#E0A8F5']]
  : [['#EFE7FF', '#6534DC'], ['#FDE7F5', '#C02B9E'], ['#E4F0FE', '#2F7BD6'], ['#E3F7EE', '#1E9467'], ['#FFF0E0', '#D2731E'], ['#F3E6FF', '#8A2FD0']])[k % 6];

type Tool = 'emi' | 'area' | 'price' | 'cost' | 'yield' | 'currency';
const tools: { id: Tool; title: string; blurb: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'emi', title: 'Loan EMI', blurb: 'Estimate your monthly loan payment.', icon: 'card-outline' },
  { id: 'area', title: 'Land Area', blurb: 'Convert plot measurements between units.', icon: 'resize-outline' },
  { id: 'price', title: 'Property Price', blurb: 'Calculate total price or price per unit.', icon: 'pricetag-outline' },
  { id: 'cost', title: 'Purchase Cost', blurb: 'Estimate the full amount needed to buy.', icon: 'wallet-outline' },
  { id: 'yield', title: 'Rental Yield', blurb: 'Estimate rental income relative to property cost.', icon: 'trending-up-outline' },
  { id: 'currency', title: 'Currency', blurb: 'Convert amounts using available exchange rates.', icon: 'cash-outline' },
];

// Property calculators: a row of tool tiles (the chosen one filled), a one-line description, then that tool's form.
// Opened from the menu (starts on Loan EMI) or from a property's page with that listing's figures filled in (all editable).
// The listing is only read: nothing typed here changes it, and nothing typed here is saved.
export default function Calculators() {
  const params = useLocalSearchParams<{ tool?: string; price?: string; area?: string; unit?: string; purpose?: string }>();
  const [tool, setTool] = useState<Tool>(tools.find(item => item.id === params.tool)?.id ?? 'emi');
  const price = Number(params.price) > 0 ? Number(params.price) : undefined, area = Number(params.area) > 0 ? Number(params.area) : undefined;
  const unit = areaUnitFromListing(params.unit);
  const rent = params.purpose === 'Rent' ? price : undefined;
  const fromListing = !!(price || area);
  const open = tools.find(item => item.id === tool)!;
  return <CalculatorScreen>
    {/* A soft gradient header card with a calculator bubble */}
    <View style={st.top}>
      <View style={st.orb} />
      {fromListing && <Pressable accessibilityRole="button" accessibilityLabel={t('Back to property')} hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} style={st.back}><Ionicons name="arrow-back" size={20} color={colors.green} /></Pressable>}
      <View style={st.bubble}><Ionicons name="calculator" size={22} color="#fff" /></View>
      <Text accessibilityRole="header" style={[st.heading, { flex: 1 }]}>{t('Property Calculator')}</Text>
    </View>
    {/* Tool tiles, each in its own pastel colour; the chosen one turns into the gradient */}
    <View style={st.grid}>{tools.map((item, k) => {
      const on = item.id === tool, [bg, ink] = tint(k);
      return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t(item.title)} onPress={() => setTool(item.id)} style={({ pressed }) => [st.tile, { backgroundColor: bg }, on && st.tileOn, pressed && { transform: [{ scale: 0.96 }] }]}>
        <View style={[st.tileIcon, on && st.tileIconOn]}><Ionicons name={item.icon} size={19} color={on ? 'white' : ink} /></View>
        <Text numberOfLines={2} style={[st.tileText, on && st.tileTextOn]}>{t(item.title)}</Text>
      </Pressable>;
    })}</View>
    <View style={st.blurbRow}><Ionicons name="sparkles" size={14} color={colors.green} /><Text style={st.blurb}>{t(open.blurb)}</Text></View>
    <View style={st.panel} key={tool}>
      {tool === 'emi' && <Emi price={price} />}
      {tool === 'area' && <Area area={area} unit={unit} />}
      {tool === 'price' && <PriceCalc area={area} unit={unit} price={price} />}
      {tool === 'cost' && <Purchase price={price} />}
      {tool === 'yield' && <Yield price={rent ? undefined : price} rent={rent} />}
      {tool === 'currency' && <CurrencyConverter bare amountInr={price} />}
    </View>
  </CalculatorScreen>;
}

const st = themed(() => StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 26, overflow: 'hidden', backgroundColor: colors.soft, backgroundImage: gradients.soft, borderWidth: 1, borderColor: colors.line, boxShadow: '0 12px 28px -18px rgba(101,52,220,0.5)' },
  orb: { position: 'absolute', right: -30, top: -40, width: 110, height: 110, borderRadius: 55, backgroundColor: isDarkTheme() ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.45)' },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  bubble: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, backgroundImage: gradients.primary, boxShadow: '0 8px 16px -8px rgba(214,58,189,0.7)' },
  heading: { fontSize: 22, fontWeight: '900', color: colors.ink, letterSpacing: -0.3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '30%', minHeight: 92, alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 6, paddingVertical: 10, borderRadius: 22, borderWidth: 1, borderColor: isDarkTheme() ? colors.line : 'rgba(101,52,220,0.10)', boxShadow: '0 10px 22px -16px rgba(101,52,220,0.55)' },
  tileOn: { backgroundColor: colors.fill, backgroundImage: gradients.primary, borderColor: 'transparent', boxShadow: '0 14px 26px -12px rgba(214,58,189,0.8)' },
  tileIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: '0 6px 12px -8px rgba(101,52,220,0.6)' },
  tileIconOn: { backgroundColor: 'rgba(255,255,255,0.25)', boxShadow: 'none' },
  tileText: { fontSize: 12.5, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  tileTextOn: { color: 'white' },
  blurbRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  blurb: { flex: 1, fontSize: 14, color: colors.muted },
  panel: { gap: 14, backgroundColor: colors.surface, borderRadius: 26, borderWidth: 1, borderColor: isDarkTheme() ? colors.line : 'rgba(101,52,220,0.10)', padding: 18, boxShadow: '0 14px 34px -18px rgba(101,52,220,0.45)' },
}));
