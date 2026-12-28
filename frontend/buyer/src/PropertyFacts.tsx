import Ionicons from '@expo/vector-icons/Ionicons';
import { gradients } from './palette';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import type { BuyerListing } from './data/listings';
import { colors, themed } from './theme';
import { hasValue, propertyDetailGroups, propertyDetailLabels, rentalTermKeys } from '../../shared/property-fields';
import { t } from './i18n';

export default function PropertyFacts({ property: p }: { property: BuyerListing }) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [error, setError] = useState('');
  // A fact the seller did not provide is not shown at all: no label, no placeholder, no empty space.
  const show = (value: unknown) => typeof value === 'number' ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : String(value);
  const row = (label: string, value: unknown) => hasValue(value) ? <View key={label} style={s.row}><Text style={s.label}>{t(label)}</Text><Text style={s.value}>{show(value)}</Text></View> : null;
  const groups = propertyDetailGroups.map(group => ({ ...group, keys: group.keys.filter(key => hasValue(p.insights?.[key]) && !(p.purpose === 'Rent' && rentalTermKeys.includes(key))) })).filter(group => group.keys.length > 0);
  // Key facts as icon tiles, only for what the seller provided.
  const i = p.insights || {};
  const tiles = ([
    [p.bedrooms ? t('{count} BHK', { count: p.bedrooms }) : '', 'bed-outline'], [hasValue(i.baths) ? t('{count} Bathrooms', { count: i.baths as number }) : '', 'water-outline'],
    [`${p.area.toLocaleString('en-IN')} ${p.unit}`, 'expand-outline'], [hasValue(p.facing) ? t('{facing} facing', { facing: t(p.facing as string) }) : '', 'compass-outline'],
    [hasValue(i.furnishing) ? String(i.furnishing) : '', 'cube-outline'], [hasValue(i.parking) ? t('{count} Parking', { count: i.parking as number }) : '', 'car-outline'],
    [hasValue(i.floor) ? t('Floor {count}', { count: i.floor as number }) : '', 'layers-outline'], [hasValue(i.constructionStatus) ? String(i.constructionStatus) : '', 'construct-outline'],
  ] as [string, React.ComponentProps<typeof Ionicons>['name']][]).filter(([label]) => label);
  return <View style={s.section}>
    <View style={s.titleRow}><View style={s.titleIcon}><Ionicons name="home-outline" size={18} color={colors.green} /></View><Text style={s.heading}>{t('Property facts')}</Text></View>
    {tiles.length > 0 && <View style={s.tiles}>{tiles.map(([label, icon]) => <View key={label} style={s.tile}><View style={s.tileIcon}><Ionicons name={icon} size={18} color="#fff" /></View><Text numberOfLines={2} style={s.tileText}>{label}</Text></View>)}</View>}
    <Text style={s.note}>{t('Seller-supplied information. References and certificate statements require independent review.')}</Text>
    <View style={s.card}>
      {row('Listed area', `${p.area.toLocaleString('en-IN')} ${p.unit}`)}
      {row(p.purpose === 'Rent' ? t('Monthly rent per {unit}', { unit: p.unit }) : t('Asking price per {unit}', { unit: p.unit }), p.area > 0 ? `INR ${(p.price / p.area).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : undefined)}
      {row('Bedrooms', p.bedrooms)}{row('District', p.district)}{row('Mandal', p.mandal)}{row('Village / locality', p.locality)}{row('CRDA plot code', p.plotCode)}{row('Survey / subdivision', p.survey)}{row('Approval reference', p.approval)}{row('Road width (m)', p.road)}{row('Seller / business name', p.seller)}
      {row('Latitude', p.latitude?.toFixed(6))}{row('Longitude', p.longitude?.toFixed(6))}
      {p.latitude !== undefined && p.longitude !== undefined && <Pressable accessibilityRole="button" accessibilityLabel={t('Open property location')} onPress={() => { void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`).catch(() => setError(t('Could not open the map.'))); }} style={({ pressed }) => [s.mapButton, pressed && { opacity: 0.85 }]}><Ionicons name="map-outline" size={18} color={colors.green} /><Text style={s.mapButtonText}>{t('Open property location')}</Text></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="Get the Encumbrance Certificate" onPress={() => router.push('/ec')} style={({ pressed }) => [s.ecButton, pressed && { opacity: 0.85 }]}><Text style={s.ecButtonText}>{t('Get Encumbrance Certificate (EC)')}</Text></Pressable>
    </View>
    {groups.map(group => {
      const open = expanded.includes(group.title);
      return <View key={group.title} style={s.card}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setExpanded(old => open ? old.filter(value => value !== group.title) : [...old, group.title])} style={s.toggle}><Text style={s.heading}>{t(group.title)}</Text><View style={s.chev}><Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.green} /></View></Pressable>{open && group.keys.map(key => row(propertyDetailLabels[key], p.insights?.[key]))}</View>;
    })}
    {!!p.amenities?.filter(hasValue).length && <View style={s.card}><Text style={s.heading}>{t('Amenities')}</Text><Text style={s.note}>{p.amenities.filter(hasValue).join(' · ')}</Text></View>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  section: { gap: 14 }, card: { borderWidth: 1, borderColor: 'rgba(237,227,241,0.9)', backgroundColor: colors.surface, borderRadius: 22, padding: 18, gap: 14, boxShadow: '0 10px 28px rgba(101,52,220,0.09)' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, titleIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, tile: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 26, backgroundColor: colors.soft },
  tileIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center' }, tileText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.ink },
  chev: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 16, alignItems: 'flex-start', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.soft }, label: { flex: 1, fontSize: 13, color: colors.muted, lineHeight: 20 }, value: { flex: 1, fontSize: 13, color: colors.ink, lineHeight: 20 },
  heading: { fontSize: 16, color: colors.ink, fontWeight: '600', flexShrink: 1 }, note: { color: colors.muted, fontSize: 13, lineHeight: 21 },
  toggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, action: { color: colors.green, fontWeight: '600' }, mapButton: { minHeight: 46, borderRadius: 12, borderWidth: 1.5, borderColor: colors.green, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 }, mapButtonText: { color: colors.green, fontWeight: '700', fontSize: 15 }, ecButton: { minHeight: 46, borderRadius: 12, backgroundColor: colors.green, backgroundImage: gradients.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, ecButtonText: { color: 'white', fontWeight: '700', fontSize: 15 }, error: { color: colors.danger },
}));
