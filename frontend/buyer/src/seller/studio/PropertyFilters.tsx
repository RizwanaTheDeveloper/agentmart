// The Filters panel on the Properties page: location, type, budget, possession, builder, categories, locality, size and listing type.
// The same rules as the web (shared/property-filters.ts). Changes are kept as a draft until "Show results" is pressed.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../../AppText';
import Dropdown, { type Option } from '../../Dropdown';
import { colors } from '../../theme';
import {
  activeFilterCount, bhkOptions, bookingOptions, builderGradeOptions, categoryOptions, distinct, emptyFilters, field, localityCategoryOptions,
  possessionOptions, priceSegmentOptions, ratingOptions, timelineOptions, typeOptions, type PropertyFilters,
} from '../../../../shared/property-filters';
import { Button, Field, Section } from './common';
import { st } from './styles';
import type { IconName, Item } from './model';

type ChipKey = 'types' | 'bhk' | 'categories';

const choices = (list: string[], any = 'Any'): Option[] => [{ label: any, value: '' }, ...list.map(item => ({ label: item, value: item }))];

export function FilterPanel({ value, onApply, onClose, properties }: { value: PropertyFilters; onApply: (next: PropertyFilters) => void; onClose: () => void; properties: Item[] }) {
  const [draft, setDraft] = useState<PropertyFilters>(value);
  const set = <K extends keyof PropertyFilters>(key: K, next: PropertyFilters[K]) => setDraft(current => ({ ...current, [key]: next }));
  const toggle = (key: ChipKey, item: string) => setDraft(current => ({
    ...current, [key]: current[key].includes(item) ? current[key].filter(entry => entry !== item) : [...current[key], item],
  }));
  const chips = (key: ChipKey, list: string[]) => <View style={st.wrap}>
    {list.map(item => {
      const on = draft[key].includes(item);
      return <Pressable key={item} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(key, item)}
        style={{ paddingHorizontal: 12, minHeight: 36, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.green : colors.surface, borderWidth: on ? 0 : 1, borderColor: colors.line }}>
        <Text style={{ color: on ? colors.onPrimary : colors.ink, fontWeight: '600', fontSize: 13 }}>{item}</Text>
      </Pressable>;
    })}
  </View>;
  const select = (key: keyof PropertyFilters, label: string, options: Option[]) => <Dropdown title={label} value={String(draft[key] ?? '')} options={options} onChange={next => set(key, next as never)} />;
  const text = (key: keyof PropertyFilters, label: string, numeric = false) => <Field label={label} value={String(draft[key] ?? '')} placeholder={label}
    keyboardType={numeric ? 'numeric' : 'default'} onChangeText={next => set(key, (numeric ? next.replace(/[^\d.]/g, '') : next) as never)} />;
  const group = (icon: IconName, title: string, body: ReactNode) => <View style={{ gap: 10 }}>
    <View style={st.row}><Ionicons name={icon} size={16} color={colors.green} /><Text style={st.label}>{title}</Text></View>
    {body}
  </View>;
  const count = activeFilterCount(draft);
  return <Section title={count ? `Filters (${count} selected)` : 'Filters'} action={<Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={onClose} hitSlop={8}><Ionicons name="close" size={20} color={colors.muted} /></Pressable>}>
    {group('location-outline', 'Location', <View style={{ gap: 10 }}>
      {select('city', 'City', choices(distinct(properties, p => p.city)))}
      {text('locality', 'Locality')}{text('project', 'Project')}{text('landmark', 'Landmark')}
    </View>)}
    {group('business-outline', 'Property type', chips('types', typeOptions))}
    {group('bed-outline', 'BHK configuration', chips('bhk', bhkOptions))}
    {group('cash-outline', 'Budget (₹)', <View style={{ gap: 10 }}>{text('minPrice', 'Minimum price', true)}{text('maxPrice', 'Maximum price', true)}</View>)}
    {group('calendar-outline', 'Possession', <View style={{ gap: 10 }}>
      {select('possession', 'Possession status', choices(possessionOptions))}{select('timeline', 'Possession timeline', choices(timelineOptions))}
    </View>)}
    {group('construct-outline', 'Builder / developer', <View style={{ gap: 10 }}>{text('builder', 'Search builder name')}{select('builderGrade', 'Builder grade', choices(builderGradeOptions))}</View>)}
    {group('sparkles-outline', 'Property categories', chips('categories', categoryOptions))}
    {group('map-outline', 'Locality', <View style={{ gap: 10 }}>
      {select('localityCategory', 'Locality category', choices(localityCategoryOptions))}
      {select('microMarket', 'Micro market', choices(distinct(properties, p => field(p, 'microMarket'))))}
      {select('rating', 'Locality rating', choices(ratingOptions))}{select('priceSegment', 'Price segment', choices(priceSegmentOptions))}
    </View>)}
    {group('resize-outline', 'Property size (sq ft)', <View style={{ gap: 10 }}>{text('minArea', 'Minimum area', true)}{text('maxArea', 'Maximum area', true)}</View>)}
    {group('pricetag-outline', 'New booking / resale', select('booking', 'Listing type', choices(bookingOptions)))}
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}><Button label="Clear all" variant="ghost" icon="refresh-outline" onPress={() => { setDraft({ ...emptyFilters, search: value.search }); onApply({ ...emptyFilters, search: value.search }); }} /></View>
      <View style={{ flex: 1 }}><Button label="Show results" onPress={() => { onApply(draft); onClose(); }} /></View>
    </View>
  </Section>;
}
