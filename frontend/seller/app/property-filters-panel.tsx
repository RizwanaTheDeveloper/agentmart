'use client';
import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import {
  type PropertyFilters, emptyFilters, activeFilterCount, bhkOptions, bookingOptions, builderGradeOptions, categoryOptions, distinct, field, localityCategoryOptions,
  possessionOptions, priceSegmentOptions, ratingOptions, timelineOptions, typeOptions,
} from '../../shared/property-filters';

// Every search filter for the Properties page. The seller's own records are searched, so lists come from the inventory itself.
export function FilterToggle({ value, onClick }: { value: PropertyFilters; onClick: () => void }) {
  const n = activeFilterCount(value);
  // Only the icon shows; the name is the tooltip and the screen-reader label, and a badge counts the filters in use.
  return <button type="button" className="filter-toggle filter-icon" onClick={onClick} aria-label={n ? `More filters (${n})` : 'More filters'} title="More filters"><SlidersHorizontal size={19} />{n>0&&<span className="filter-badge" aria-hidden="true">{n}</span>}</button>;
}

export function FilterPanel({ value: applied, onChange: apply, onClose, properties, t }: { value: PropertyFilters; onChange: (next: PropertyFilters) => void; onClose: () => void; properties: any[]; t: (text: string) => string }) {
  const [value, setDraft] = useState<PropertyFilters>(applied);
  const onChange = setDraft;
  const set = <K extends keyof PropertyFilters>(key: K, next: PropertyFilters[K]) => { onChange({ ...value, [key]: next }) ; };
  const toggle = (key: 'types' | 'bhk' | 'categories', item: string) => set(key, value[key].includes(item) ? value[key].filter(x => x !== item) : [...value[key], item]);
  const select = (key: keyof PropertyFilters, label: string, list: string[]) => (
    <label className="fp-field"><span>{t(label)}</span>
      <select value={String(value[key])} onChange={e => set(key, e.target.value as never)}><option value="">{t('Any')}</option>{list.map(x => <option key={x} value={x}>{t(x)}</option>)}</select>
    </label>);
  const input = (key: keyof PropertyFilters, label: string, numeric?: boolean) => (
    <label className="fp-field"><span>{t(label)}</span>
      <input value={String(value[key])} inputMode={numeric ? 'numeric' : 'text'} placeholder={t(label)} onChange={e => set(key, (numeric ? e.target.value.replace(/[^\d.]/g, '') : e.target.value) as never)} />
    </label>);
  const chips = (key: 'types' | 'bhk' | 'categories', list: string[]) => <div className="fp-chips">{list.map(x => <button type="button" key={x} className={value[key].includes(x) ? 'active' : ''} aria-pressed={value[key].includes(x)} onClick={() => toggle(key, x)}>{t(x)}</button>)}</div>;
  return <section className="panel padded filter-panel" aria-label="Property filters">
    <div className="fp-group"><h4>{t('Location')}</h4><div className="fp-grid">
      {select('city', 'City', distinct(properties, p => p.city))}{input('locality', 'Locality')}{input('project', 'Project')}{input('landmark', 'Landmark')}
    </div></div>
    <div className="fp-group"><h4>{t('Property type')}</h4>{chips('types', typeOptions)}</div>
    <div className="fp-group"><h4>{t('BHK configuration')}</h4>{chips('bhk', bhkOptions)}</div>
    <div className="fp-group"><h4>{t('Budget (₹)')}</h4><div className="fp-grid">{input('minPrice', 'Minimum price', true)}{input('maxPrice', 'Maximum price', true)}</div></div>
    <div className="fp-group"><h4>{t('Possession')}</h4><div className="fp-grid">{select('possession', 'Possession status', possessionOptions)}{select('timeline', 'Possession timeline', timelineOptions)}</div></div>
    <div className="fp-group"><h4>{t('Builder / developer')}</h4><div className="fp-grid">{input('builder', 'Search builder name')}{select('builderGrade', 'Builder grade', builderGradeOptions)}</div></div>
    <div className="fp-group"><h4>{t('Property categories')}</h4>{chips('categories', categoryOptions)}</div>
    <div className="fp-group"><h4>{t('Locality')}</h4><div className="fp-grid">
      {select('localityCategory', 'Locality category', localityCategoryOptions)}{select('microMarket', 'Micro market', distinct(properties, p => field(p, 'microMarket')))}
      {select('rating', 'Locality rating', ratingOptions)}{select('priceSegment', 'Price segment', priceSegmentOptions)}
    </div></div>
    <div className="fp-group"><h4>{t('Property size (sq ft)')}</h4><div className="fp-grid">{input('minArea', 'Minimum area', true)}{input('maxArea', 'Maximum area', true)}</div></div>
    <div className="fp-group"><h4>{t('New booking / resale')}</h4><div className="fp-grid">{select('booking', 'Listing type', bookingOptions)}</div></div>
    <div className="fp-actions"><button type="button" className="fp-clear" onClick={() => { setDraft({ ...emptyFilters, search: applied.search }); apply({ ...emptyFilters, search: applied.search }); }}>{t('Clear all')}</button><button type="button" className="fp-apply" onClick={() => { apply(value); onClose(); }}>{t('Show results')}</button></div>
  </section>;
}
