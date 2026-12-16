import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { gradients } from '../../palette';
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
    <View style={st.top}>
      {fromListing && <Pressable accessibilityRole="button" accessibilityLabel={t('Back to property')} hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))}><Ionicons name="arrow-back" size={22} color={colors.green} /></Pressable>}
      <Text accessibilityRole="header" style={st.heading}>{t('Property Calculator')}</Text>
    </View>
    <View style={st.grid}>{tools.map(item => {
      const on = item.id === tool;
      return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t(item.title)} onPress={() => setTool(item.id)} style={[st.tile, on && st.tileOn]}>
        <Ionicons name={item.icon} size={20} color={on ? 'white' : colors.green} />
        <Text numberOfLines={2} style={[st.tileText, on && st.tileTextOn]}>{t(item.title)}</Text>
      </Pressable>;
    })}</View>
    <Text style={st.blurb}>{t(open.blurb)}</Text>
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
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { fontSize: 22, fontWeight: '800', color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, flexBasis: '30%', minHeight: 66, alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 6, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.green, backgroundColor: colors.surface },
  tileOn: { backgroundColor: colors.green, backgroundImage: gradients.primary },
  tileText: { fontSize: 12, fontWeight: '700', color: colors.green, textAlign: 'center' },
  tileTextOn: { color: 'white' },
  blurb: { fontSize: 15, color: colors.muted },
  panel: { gap: 14, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18 },
}));
