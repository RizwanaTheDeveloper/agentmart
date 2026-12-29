import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Empty, Intro, PropertyArt, Screen, money } from '../../components';
import { useBuyer } from '../../state';
import { styles as s } from '../../theme';
import { colors } from '../../palette';
import { useResponsive } from '../../responsive';
import { t } from '../../i18n';
import { rentalMoveIn } from '../../rental';
import { hasValue } from '../../../../shared/property-fields';
import { areaSqFt } from '../../../../shared/property-filters';

export default function Compare() {
  const r = useResponsive();
  const store = useBuyer(), properties = store.listings.filter(p => store.compared.includes(p.id));
  // Price and area values are coloured by rank: best green, worst red, anything in between amber. The lowest price and the largest area are the best.
  // Prices are only judged when every property has the same purpose, since sale prices and monthly rents are not comparable.
  const shade = (values: number[], i: number, higherIsBetter: boolean) => {
    const lo = Math.min(...values), hi = Math.max(...values);
    if (values.length < 2 || lo === hi) return undefined;
    const best = higherIsBetter ? hi : lo, worst = higherIsBetter ? lo : hi;
    return values[i] === best ? colors.green : values[i] === worst ? colors.danger : '#C98A00';
  };
  // Two properties always fit side by side, each fully readable; a third one scrolls in, one card at a time.
  const gap = 10, shown = Math.min(Math.max(properties.length, 1), 2), colW = Math.floor((r.width - r.pad * 2 - gap * (shown - 1)) / shown);
  const samePurpose = properties.every(p => p.purpose === properties[0]?.purpose);
  const prices = properties.map(p => p.price), areas = properties.map(p => areaSqFt(p)); // in square feet, because listings use different units
  // Optional rows (bedrooms, facing) appear only when at least one compared property has a value; a property without one leaves a blank space, never a placeholder.
  const rentals = properties.map(rentalMoveIn), totals = rentals.flatMap(r => r ? [r.total] : []);
  const hasBedrooms = properties.some(p => !!p.bedrooms), hasFacing = properties.some(p => hasValue(p.facing));
  return <Screen><Intro noEyebrow title={t('See the bigger picture.')} subtitle={t('Compare up to three properties side by side.')} />{properties.length ? <><ScrollView horizontal contentContainerStyle={{ gap }} snapToInterval={colW + gap} decelerationRate="fast" showsHorizontalScrollIndicator={properties.length > 2}>{properties.map((p, i) => <View key={p.id} style={[s.compareColumn, { width: colW }]}><View style={{ height: 120 }}><PropertyArt property={p} /></View><View style={{ padding: 12, minHeight: 100, gap: 6 }}><Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/property/[id]', params: { id: p.id } })}><Text style={s.cardTitle}>{p.title}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={t('Remove {title} from comparison', { title: p.title })} onPress={() => store.compare(p.id)} style={s.textButton}><Text style={s.textButtonText}>{t('Remove')}</Text></Pressable></View>{[['Price', `${money(p.price)}${p.purpose === 'Rent' ? ` ${t('/ month')}` : ''}`, samePurpose ? shade(prices, i, false) : undefined], ['Purpose', t(p.purpose)], ...(rentals.some(Boolean) ? [['Move-in cost', rentals[i] ? money(rentals[i]!.total) : undefined, rentals[i] && samePurpose ? shade(totals, rentals.slice(0, i).filter(Boolean).length, false) : undefined]] : []), ['Location', `${p.locality}, ${p.city}`], ['Type', t(p.type)], ['Area', `${p.area} ${p.unit}`, shade(areas, i, true)], ...(hasBedrooms ? [['Bedrooms', p.bedrooms ? String(p.bedrooms) : undefined]] : []), ...(hasFacing ? [['Facing', hasValue(p.facing) ? t(p.facing as string) : undefined]] : [])].map(([label, value, tone]: (string | undefined)[]) => <View key={label} style={[s.comparisonValue, { padding: 12, minHeight: 72 }]}>{value ? <><Text style={s.location}>{t(label as string)}</Text><Text style={[s.facts, tone ? { color: tone, fontWeight: '700' } : null]}>{value}</Text></> : <Text style={s.facts}> </Text>}</View>)}</View>)}</ScrollView><Text style={s.subtitle}>{t('Sale prices and monthly rents use different time periods. Check the listing purpose when comparing.')}</Text></> : <Empty title={t('Find your best fit.')} message={t('Use Compare on a property card to add it here.')} />}</Screen>;
}
