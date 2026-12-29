// The Properties page's searching, filtering and sorting (seller/app/studio.tsx), done in the app.
import { useState } from 'react';
import { types, type WorkspaceData } from '../../../../seller/lib/model';
import {
  activeFilterCount, bhkOptions, buildContext, categoryOptions, emptyFilters, matchesFilters, typeOptions, type PropertyFilters,
} from '../../../../shared/property-filters';
import { filterLists } from '../modules/filter-lists';
import type { PropertyActions } from '../modules/property-actions';
import type { Filters, PropertyList } from '../modules/slot';

const sorts = ['Recently updated', 'Price: low to high', 'Price: high to low'];
const statuses: ((p: any) => boolean)[] = [() => true, p => !!p.published, p => !p.published, p => p.status === 'Available', p => p.status !== 'Available'];
type TextKey = 'city' | 'locality' | 'project' | 'landmark' | 'minPrice' | 'maxPrice' | 'possession' | 'timeline' | 'builder' | 'builderGrade' | 'localityCategory' | 'microMarket' | 'rating' | 'priceSegment' | 'minArea' | 'maxArea' | 'booking';
// The typing boxes and drop-downs in the order the panel numbers them.
const inputs: TextKey[] = ['locality', 'project', 'landmark', 'minPrice', 'maxPrice', 'builder', 'minArea', 'maxArea'];
const selects: TextKey[] = ['city', 'possession', 'timeline', 'builderGrade', 'localityCategory', 'microMarket', 'rating', 'priceSegment', 'booking'];
const chipKeys: ['types' | 'bhk' | 'categories', string[]][] = [['types', typeOptions], ['bhk', bhkOptions], ['categories', categoryOptions]];
const chips = chipKeys.flatMap(([key, list]) => list.map(value => ({ key, value })));

export type PropertyState = { status: number; search: string; type: number; sort: number; layout: number; applied: PropertyFilters; draft: PropertyFilters | null };
const start: PropertyState = { status: 0, search: '', type: 0, sort: 0, layout: 0, applied: emptyFilters, draft: null };
// Kept while the app is open, so coming back to the page finds it as it was, one seller at a time.
const kept = new Map<string, PropertyState>();

function panel(f: PropertyFilters, t: (text: string) => string): Filters {
  const count = activeFilterCount(f);
  const input = (label: string, key: TextKey, numeric = false) => ({ kind: 'input' as const, label: t(label), value: String(f[key]), numeric, index: inputs.indexOf(key) });
  const select = (label: string, key: TextKey) => ({ kind: 'select' as const, label: t(label), value: t(String(f[key]) || 'Any'), index: selects.indexOf(key) });
  const group = (title: string, fields: Filters['groups'][number]['fields'], pair = false, key?: 'types' | 'bhk' | 'categories') => ({
    title: t(title), pair, fields,
    chips: chips.flatMap((chip, index) => chip.key === key ? [{ label: t(chip.value), on: f[chip.key].includes(chip.value), index }] : []),
  });
  return {
    title: t('Filters'), summary: count ? `${count} ${t(count === 1 ? 'filter selected' : 'filters selected')}` : t('Find exactly what you need'),
    close: t('Close'), clear: t('Clear all'), apply: t('Show results'),
    groups: [
      group('Location', [select('City', 'city'), input('Locality', 'locality'), input('Project', 'project'), input('Landmark', 'landmark')]),
      group('Property type', [], false, 'types'),
      group('BHK configuration', [], false, 'bhk'),
      group('Budget (₹)', [input('Minimum price', 'minPrice', true), input('Maximum price', 'maxPrice', true)], true),
      group('Possession', [select('Possession status', 'possession'), select('Possession timeline', 'timeline')]),
      group('Builder / developer', [input('Search builder name', 'builder'), select('Builder grade', 'builderGrade')]),
      group('Property categories', [], false, 'categories'),
      group('Locality', [select('Locality category', 'localityCategory'), select('Micro market', 'microMarket'), select('Locality rating', 'rating'), select('Price segment', 'priceSegment')]),
      group('Property size (sq ft)', [input('Minimum area', 'minArea', true), input('Maximum area', 'maxArea', true)], true),
      group('New booking / resale', [select('Listing type', 'booking')]),
    ],
  };
}

export function useProperties(data: WorkspaceData, t: (text: string) => string, add: () => void, open: (id: string) => void) {
  const key = String(data.user.userId || '');
  const [state, setState] = useState<PropertyState>(() => kept.get(key) ?? start);
  const change = (next: (old: PropertyState) => Partial<PropertyState>) => setState(old => { const result = { ...old, ...next(old) }; kept.set(key, result); return result; });
  const draft = (next: (old: PropertyFilters) => Partial<PropertyFilters>) => change(old => old.draft ? { draft: { ...old.draft, ...next(old.draft) } } : {});

  const all = (data.records || []).filter(r => r.kind === 'property') as any[];
  const context = buildContext(all);
  const typeName = ['All types', ...types][state.type];
  const person = (id: string) => (data.members.find((m: any) => m.userId === id) as any)?.name || 'Unassigned';
  const shown = all.filter(p => (typeName === 'All types' || p.type === typeName) && matchesFilters(p, state.applied, context) && statuses[state.status](p)
    && [p.title, p.city, p.village, p.district, p.mandal, p.plotCode, p.survey, p.type, p.purpose, p.status, p.description, p.facing, p.price, person(p.assignedTo)].join(' ').toLowerCase().includes(state.search.toLowerCase()))
    .sort((a, b) => state.sort === 1 ? a.price - b.price : state.sort === 2 ? b.price - a.price : String(b.updated).localeCompare(String(a.updated)));

  const list: PropertyList = {
    ids: shown.map(p => p.id), newViews: [], status: state.status, search: state.search, type: t(typeName), sort: t(sorts[state.sort]),
    layout: state.layout ? 'list' : 'grid', filters: activeFilterCount(state.applied), panel: state.draft ? panel(state.draft, t) : null,
  };
  const actions: PropertyActions = {
    add, open: id => open(id),
    status: status => change(() => ({ status })),
    search: search => change(() => ({ search })),
    pickType: type => change(() => ({ type })),
    pickSort: sort => change(() => ({ sort })),
    layout: layout => change(() => ({ layout })),
    filters: () => change(old => ({ draft: old.draft ? null : old.applied })),
    close: () => change(() => ({ draft: null })),
    clear: () => change(old => ({ applied: { ...emptyFilters, search: old.applied.search }, draft: { ...emptyFilters, search: old.applied.search } })),
    apply: () => change(old => ({ applied: old.draft ?? old.applied, draft: null })),
    chip: index => draft(old => { const { key: group, value } = chips[index]; return { [group]: old[group].includes(value) ? old[group].filter(x => x !== value) : [...old[group], value] }; }),
    type: (index, value) => draft(() => ({ [inputs[index]]: value })),
    // The panel's lists start with "Any"; the screen passes the place picked in them.
    choose: (index, option) => draft(() => ({ [selects[index]]: option ? filterLists(all)[index]?.[option - 1] ?? '' : '' })),
  };
  return { list, actions };
}
