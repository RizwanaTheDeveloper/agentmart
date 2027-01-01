import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import { Empty, Intro, PropertyArt, Screen, closedLabel, money } from '../../components';
import { useBuyer } from '../../state';
import { colors, isDarkTheme, themed } from '../../theme';
import { gradients } from '../../palette';
import { recordTones, type Tone } from '../../record-tones';
import { useResponsive } from '../../responsive';
import { t } from '../../i18n';
import { rentalMoveIn } from '../../rental';
import type { BuyerListing } from '../../data/listings';
import { hasValue, propertyDetailGroups, propertyDetailLabels } from '../../../../shared/property-fields';
import { areaSqFt } from '../../../../shared/property-filters';

type Look = { ink: string; tint: string };
type Cell = { value?: string; look?: Look; label?: string };
// One detail, with a cell for each compared property in card order.
type Row = { key: string; label: string; cells: Cell[] };

// Each property has its own pastel colour, in this order.
const cardTones: Tone[] = ['violet', 'pink', 'sky'];
const show = (value: unknown) => !hasValue(value) ? undefined : typeof value === 'number' ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : t(String(value));

export default function Compare() {
  const r = useResponsive();
  const store = useBuyer(), properties = store.listings.filter(p => store.compared.includes(p.id)), count = properties.length;
  const tones = recordTones(isDarkTheme());
  // The natural height of every block, by block and property. Each block is then as tall as the tallest one, so the same detail sits at the same height on every card.
  const [heights, setHeights] = useState<Record<string, number>>({});
  const even = (key: string, p: BuyerListing, children: ReactNode) => <View style={{ minHeight: Math.max(0, ...properties.map(x => heights[`${key}|${x.id}`] ?? 0)) }}>
    <View onLayout={event => { const id = `${key}|${p.id}`, height = Math.ceil(event.nativeEvent.layout.height); setHeights(old => old[id] === height ? old : { ...old, [id]: height }); }}>{children}</View>
  </View>;

  // Every property is on screen at once, side by side, with nothing to swipe. Narrow cards put each label above its value, and three on a phone also use smaller text.
  const gap = r.width < 600 ? 8 : 16, cardW = Math.min(Math.floor((r.width - r.pad * 2 - gap * (count - 1)) / Math.max(count, 1)), 460);
  const narrow = cardW < 300, tiny = cardW < 150;

  // Price and area are coloured by rank: best purple, worst red, anything in between amber. The lowest price and the largest area are the best.
  // Prices are only judged when every property has the same purpose, since sale prices and monthly rents are not comparable.
  const shade = (values: number[], value: number, higherIsBetter: boolean): Look | undefined => {
    const lo = Math.min(...values), hi = Math.max(...values);
    if (values.length < 2 || lo === hi) return undefined;
    const best = higherIsBetter ? hi : lo, worst = higherIsBetter ? lo : hi;
    return value === best ? tones.violet : value === worst ? { ink: colors.danger, tint: colors.dangerSoft } : tones.orange;
  };
  const samePurpose = properties.every(p => p.purpose === properties[0]?.purpose);
  const prices = properties.map(p => p.price), areas = properties.map(p => areaSqFt(p)); // in square feet, because listings use different units
  const rentals = properties.map(rentalMoveIn), totals = rentals.flatMap(x => x ? [x.total] : []);

  // A detail is listed when at least one compared property has it. A property without it keeps a faded label and no value, never a placeholder.
  const row = (key: string, label: string, cell: (p: BuyerListing, i: number) => Cell): Row => ({ key, label, cells: properties.map(cell) });
  const plain = (key: string, label: string, pick: (p: BuyerListing) => unknown) => row(key, label, p => ({ value: show(pick(p)) }));
  const sections = [
    { title: '', rows: [
      row('price', 'Price', (p, i) => ({ value: `${money(p.price)}${p.purpose === 'Rent' ? ` ${t('/ month')}` : ''}`, look: samePurpose ? shade(prices, prices[i], false) : undefined })),
      row('moveIn', 'Move-in cost', (_, i) => { const total = rentals[i]?.total; return total === undefined ? {} : { value: money(total), look: samePurpose ? shade(totals, total, false) : undefined }; }),
      row('area', 'Area', (p, i) => ({ value: `${p.area.toLocaleString('en-IN')} ${p.unit}`, look: shade(areas, areas[i], true) })),
      row('rate', '', p => ({ label: t(p.purpose === 'Rent' ? 'Monthly rent per {unit}' : 'Asking price per {unit}', { unit: p.unit }), value: p.area > 0 ? `₹${(p.price / p.area).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : undefined })),
      plain('purpose', 'Purpose', p => p.purpose), plain('type', 'Type', p => p.type),
      plain('bedrooms', 'Bedrooms', p => p.bedrooms || undefined), plain('facing', 'Facing', p => p.facing),
      plain('district', 'District', p => p.district), plain('mandal', 'Mandal', p => p.mandal),
      // Codes and references are shown exactly as the seller wrote them.
      row('plotCode', 'CRDA plot code', p => ({ value: hasValue(p.plotCode) ? p.plotCode : undefined })),
      row('survey', 'Survey / subdivision', p => ({ value: hasValue(p.survey) ? p.survey : undefined })),
      row('approval', 'Approval reference', p => ({ value: hasValue(p.approval) ? p.approval : undefined })),
      plain('road', 'Road width (m)', p => p.road),
      row('seller', 'Seller / business name', p => ({ value: hasValue(p.seller) ? p.seller : undefined })),
    ] },
    ...propertyDetailGroups.map(group => ({ title: group.title, rows: group.keys.map(key => plain(key, propertyDetailLabels[key], p => p.insights?.[key])) })),
    { title: 'Amenities', rows: [row('amenities', '', p => ({ value: p.amenities?.filter(hasValue).map(x => t(x)).join(' · ') || undefined }))] },
  ].map(section => ({ ...section, rows: section.rows.filter(x => x.cells.some(cell => cell.value)) })).filter(section => section.rows.length);

  return <Screen>
    <Intro noEyebrow title={t('See the bigger picture.')} subtitle={t('Compare up to three properties side by side.')} />
    {count ? <>
      <View testID="compare-cards" style={[s.cards, { gap }]}>
        {properties.map((p, i) => {
          const own = tones[cardTones[i % cardTones.length]], saved = store.saved.includes(p.id);
          const open = () => router.push({ pathname: '/property/[id]', params: { id: p.id } });
          return <View key={p.id} style={[s.card, narrow && s.cardNarrow, tiny && s.cardTiny, { width: cardW }]}>
            <View>
              <Pressable accessibilityRole="button" accessibilityLabel={p.title} onPress={open} style={({ pressed }) => [s.photo, narrow && s.photoNarrow, { height: Math.round(cardW * (tiny ? 1.3 : narrow ? 1.1 : 0.76)) }, pressed && { opacity: 0.9 }]}><PropertyArt property={p} /></Pressable>
              <View pointerEvents="none" style={[s.badge, narrow && s.badgeNarrow, { backgroundColor: own.tint }]}><Text style={[s.badgeText, narrow && { fontSize: 11 }, { color: own.ink }]}>{t(closedLabel(p) || (p.purpose === 'Rent' ? 'For rent' : 'For sale'))}</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel={`${t(saved ? 'Saved' : 'Save')}: ${p.title}`} accessibilityState={{ selected: saved }} hitSlop={6} onPress={() => store.save(p.id)} style={({ pressed }) => [s.heart, narrow && s.heartNarrow, tiny && s.heartTiny, pressed && { opacity: 0.75 }]}><Ionicons name={saved ? 'heart' : 'heart-outline'} size={narrow ? 18 : 22} color={tones.pink.ink} /></Pressable>
            </View>
            <View style={[s.body, narrow && { paddingHorizontal: tiny ? 2 : 4 }]}>
              {even('title', p, <View style={s.heading}>
                <Text numberOfLines={narrow ? 3 : 2} style={[s.name, narrow && s.nameNarrow, tiny && s.nameTiny]}>{p.title}</Text>
                <View style={s.place}>{!tiny && <Ionicons name="location" size={15} color={own.ink} style={{ marginTop: 2 }} />}<Text numberOfLines={3} style={[s.placeText, narrow && { fontSize: 12.5, lineHeight: 18 }]}>{p.locality}, {p.city}</Text></View>
              </View>)}
              <View style={[s.buttons, narrow && s.buttonsNarrow]}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('Remove {title} from comparison', { title: p.title })} onPress={() => store.compare(p.id)} style={({ pressed }) => [s.button, narrow && s.buttonNarrow, s.outline, pressed && { opacity: 0.7 }]}><Text numberOfLines={1} style={[s.buttonText, narrow && { fontSize: 13 }, { color: colors.green }]}>{t('Remove')}</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`${t('Details')}: ${p.title}`} onPress={open} style={({ pressed }) => [s.button, narrow && s.buttonNarrow, s.filled, pressed && { opacity: 0.85 }]}><Text numberOfLines={1} style={[s.buttonText, narrow && { fontSize: 13 }, { color: '#fff' }]}>{t('Details')}</Text></Pressable>
              </View>
              {sections.map(section => <View key={section.title}>
                {!!section.title && even(`section-${section.title}`, p, <View style={[s.section, narrow && s.sectionNarrow, { backgroundColor: own.tint }]}><Text style={[s.sectionText, narrow && { fontSize: 12.5, lineHeight: 17 }, { color: own.ink }]}>{t(section.title)}</Text></View>)}
                {section.rows.map((x, n) => { const cell = x.cells[i], label = cell.label ?? (x.label && t(x.label)); return <View key={x.key} style={n > 0 && s.divider}>{even(x.key, p, <View style={[s.row, narrow && s.rowNarrow]}>
                  {!!label && <Text style={[s.label, narrow && s.labelNarrow, !cell.value && { opacity: 0.45 }]}>{label}</Text>}
                  {!!cell.value && <View style={[s.valueBox, narrow && s.valueBoxNarrow, !label && { alignItems: 'flex-start' }]}>{cell.look
                    ? <View style={[s.mark, narrow && s.markNarrow, { backgroundColor: cell.look.tint }]}><Text style={[s.value, narrow && s.valueNarrow, x.key === 'price' && (tiny ? s.priceTiny : s.price), { color: cell.look.ink, fontWeight: '800' }]}>{cell.value}</Text></View>
                    : <Text style={[s.value, narrow && s.valueNarrow, x.key === 'price' && (tiny ? s.priceTiny : s.price), !label && { textAlign: 'left' }]}>{cell.value}</Text>}</View>}
                </View>)}</View>; })}
              </View>)}
            </View>
          </View>;
        })}
      </View>
      <View style={s.note}><Ionicons name="information-circle" size={20} color={colors.green} /><Text style={s.noteText}>{t('Sale prices and monthly rents use different time periods. Check the listing purpose when comparing.')}</Text></View>
    </> : <Empty title={t('Find your best fit.')} message={t('Use Compare on a property card to add it here.')} />}
  </Screen>;
}

const s = themed(() => StyleSheet.create({
  cards: { flexDirection: 'row', alignItems: 'flex-start', paddingBottom: 12 },
  card: { padding: 10, borderRadius: 30, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, boxShadow: '0 16px 30px -16px rgba(101,52,220,0.5)' },
  photo: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.soft },
  badge: { position: 'absolute', left: 12, top: 12, paddingHorizontal: 13, paddingVertical: 6, borderRadius: 999 },
  badgeText: { fontSize: 12.5, fontWeight: '800' },
  heart: { position: 'absolute', right: 12, top: 12, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: '0 4px 12px rgba(46,41,69,0.22)' },
  body: { paddingHorizontal: 8, paddingBottom: 6 },
  heading: { paddingTop: 14, gap: 5 },
  name: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: colors.ink },
  place: { flexDirection: 'row', gap: 5 },
  placeText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.muted },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 10 },
  button: { flex: 1, minHeight: 46, paddingHorizontal: 10, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: 1.5, borderColor: colors.green },
  filled: { backgroundColor: colors.fill, backgroundImage: gradients.primary },
  buttonText: { fontSize: 14.5, fontWeight: '800' },
  section: { marginTop: 12, marginBottom: 2, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 14 },
  sectionText: { fontSize: 13.5, lineHeight: 18, fontWeight: '800' },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 9, paddingHorizontal: 4 },
  label: { flex: 1, fontSize: 13.5, lineHeight: 19, fontWeight: '700', color: colors.ink },
  valueBox: { flex: 1, alignItems: 'flex-end' },
  value: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: colors.ink, textAlign: 'right' },
  price: { fontSize: 17, lineHeight: 23, fontWeight: '800' },
  mark: { paddingHorizontal: 11, paddingVertical: 3, borderRadius: 14 },
  cardNarrow: { padding: 7, borderRadius: 24 },
  cardTiny: { padding: 5, borderRadius: 20 },
  photoNarrow: { borderRadius: 17 },
  badgeNarrow: { left: 8, top: 8, paddingHorizontal: 9, paddingVertical: 4 },
  heartNarrow: { right: 8, top: 8, width: 32, height: 32, borderRadius: 16 },
  // Three cards on a phone leave no room beside the badge, so the heart goes to the photo's bottom corner.
  heartTiny: { top: 'auto', bottom: 8 },
  nameNarrow: { fontSize: 16, lineHeight: 21 },
  nameTiny: { fontSize: 14, lineHeight: 18 },
  buttonsNarrow: { flexDirection: 'column', gap: 7, marginTop: 12 },
  buttonNarrow: { flex: 0, minHeight: 40, paddingHorizontal: 6 },
  sectionNarrow: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 12 },
  rowNarrow: { flexDirection: 'column', alignItems: 'flex-start', gap: 3, minHeight: 54, paddingHorizontal: 3 },
  labelNarrow: { flex: 0, fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.muted },
  valueBoxNarrow: { flex: 0, alignItems: 'flex-start', maxWidth: '100%' },
  valueNarrow: { fontSize: 13.5, lineHeight: 18, fontWeight: '700', textAlign: 'left' },
  priceTiny: { fontSize: 14.5, lineHeight: 20, fontWeight: '800' },
  markNarrow: { marginLeft: -3, paddingHorizontal: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 20, backgroundColor: colors.soft },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.muted },
}));
