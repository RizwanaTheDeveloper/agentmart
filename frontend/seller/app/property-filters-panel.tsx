'use client';
import { useState, type ReactNode } from 'react';
import { BedDouble, Building2, CalendarClock, Check, HardHat, IndianRupee, MapPin, MapPinned, RotateCcw, Ruler, SlidersHorizontal, Sparkles, Tag, X } from 'lucide-react';
import { PillSelect } from './pill-select';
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

// Styles: property-toolbar.css (Filters panel). Each group is a soft card with an icon; drop-downs use PillSelect.
export function FilterPanel({ value: applied, onChange: apply, onClose, properties, t }: { value: PropertyFilters; onChange: (next: PropertyFilters) => void; onClose: () => void; properties: any[]; t: (text: string) => string }) {
  const [value, setDraft] = useState<PropertyFilters>(applied);
  const onChange = setDraft;
  const set = <K extends keyof PropertyFilters>(key: K, next: PropertyFilters[K]) => { onChange({ ...value, [key]: next }) ; };
  const toggle = (key: 'types' | 'bhk' | 'categories', item: string) => set(key, value[key].includes(item) ? value[key].filter(x => x !== item) : [...value[key], item]);
  const select = (key: keyof PropertyFilters, label: string, list: string[]) => (
    <div className="fp-field"><span>{t(label)}</span>
      <PillSelect label={t(label)} value={String(value[key])} onChange={next => set(key, next as never)} options={[{ value: '', label: t('Any') }, ...list.map(x => ({ value: x, label: t(x) }))]} />
    </div>);
  const input = (key: keyof PropertyFilters, label: string, numeric?: boolean) => (
    <label className="fp-field"><span>{t(label)}</span>
      <input value={String(value[key])} inputMode={numeric ? 'numeric' : 'text'} placeholder={t(label)} onChange={e => set(key, (numeric ? e.target.value.replace(/[^\d.]/g, '') : e.target.value) as never)} />
    </label>);
  const chips = (key: 'types' | 'bhk' | 'categories', list: string[]) => <div className="fp-chips">{list.map(x => { const on = value[key].includes(x); return <button type="button" key={x} className={on ? 'active' : ''} aria-pressed={on} onClick={() => toggle(key, x)}>{on && <Check size={14} strokeWidth={3} aria-hidden="true" />}{t(x)}</button>; })}</div>;
  const group = (icon: ReactNode, title: string, body: ReactNode) => <div className="fp-group"><h4><span className="fp-icon" aria-hidden="true">{icon}</span>{t(title)}</h4>{body}</div>;
  const n = activeFilterCount(value);
  return <section className="panel padded filter-panel" aria-label="Property filters">
    <div className="fp-head">
      <span className="fp-head-icon" aria-hidden="true"><SlidersHorizontal size={19} /></span>
      <div className="fp-head-text"><h3>{t('Filters')}</h3><small>{n ? `${n} ${t(n === 1 ? 'filter selected' : 'filters selected')}` : t('Find exactly what you need')}</small></div>
      <button type="button" className="fp-close" aria-label={t('Close')} onClick={onClose}><X size={18} /></button>
    </div>
    {group(<MapPin size={16} />, 'Location', <div className="fp-grid">
      {select('city', 'City', distinct(properties, p => p.city))}{input('locality', 'Locality')}{input('project', 'Project')}{input('landmark', 'Landmark')}
    </div>)}
    {group(<Building2 size={16} />, 'Property type', chips('types', typeOptions))}
    {group(<BedDouble size={16} />, 'BHK configuration', chips('bhk', bhkOptions))}
    {group(<IndianRupee size={16} />, 'Budget (₹)', <div className="fp-grid fp-pair">{input('minPrice', 'Minimum price', true)}{input('maxPrice', 'Maximum price', true)}</div>)}
    {group(<CalendarClock size={16} />, 'Possession', <div className="fp-grid">{select('possession', 'Possession status', possessionOptions)}{select('timeline', 'Possession timeline', timelineOptions)}</div>)}
    {group(<HardHat size={16} />, 'Builder / developer', <div className="fp-grid">{input('builder', 'Search builder name')}{select('builderGrade', 'Builder grade', builderGradeOptions)}</div>)}
    {group(<Sparkles size={16} />, 'Property categories', chips('categories', categoryOptions))}
    {group(<MapPinned size={16} />, 'Locality', <div className="fp-grid">
      {select('localityCategory', 'Locality category', localityCategoryOptions)}{select('microMarket', 'Micro market', distinct(properties, p => field(p, 'microMarket')))}
      {select('rating', 'Locality rating', ratingOptions)}{select('priceSegment', 'Price segment', priceSegmentOptions)}
    </div>)}
    {group(<Ruler size={16} />, 'Property size (sq ft)', <div className="fp-grid fp-pair">{input('minArea', 'Minimum area', true)}{input('maxArea', 'Maximum area', true)}</div>)}
    {group(<Tag size={16} />, 'New booking / resale', <div className="fp-grid">{select('booking', 'Listing type', bookingOptions)}</div>)}
    <div className="fp-actions"><button type="button" className="fp-clear" onClick={() => { setDraft({ ...emptyFilters, search: applied.search }); apply({ ...emptyFilters, search: applied.search }); }}><RotateCcw size={16} aria-hidden="true" />{t('Clear all')}</button><button type="button" className="fp-apply" onClick={() => { apply(value); onClose(); }}>{t('Show results')}</button></div>
  </section>;
}
