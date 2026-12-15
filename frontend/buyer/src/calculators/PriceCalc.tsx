import { useState } from 'react';
import { View } from 'react-native';
import { t } from '../i18n';
import { areaUnits, formatInr, formatNumber, rateFromTotal, totalFromRate, type AreaUnitId } from './math';
import { Actions, Field, read, Results, Segment, UnitChips } from './ui';

type Out = { total: number; rate: number; areaInRateUnit: number; mode: 'total' | 'rate' };
const short = (id: AreaUnitId) => areaUnits.find(u => u.id === id)!.short;

// Property price: total = area × rate (area first converted into the rate's unit), or rate = total ÷ area.
export default function PriceCalc({ area, unit, price }: { area?: number; unit?: AreaUnitId | null; price?: number }) {
  const initial = { mode: 'total' as 'total' | 'rate', area: area ? String(area) : '', areaUnit: (unit || 'sqft') as AreaUnitId, rate: '', total: price ? String(Math.round(price)) : '', rateUnit: (unit || 'sqft') as AreaUnitId };
  const [f, setF] = useState(initial), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<Out | null>(null);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setOut(null); };
  function calculate() {
    const a = read(f.area, 'Area', { required: true, positive: true }), r = read(f.mode === 'total' ? f.rate : f.total, f.mode === 'total' ? 'Price per unit' : 'Total price', { required: true });
    setErrors({ area: a.error, other: r.error });
    if (a.error || r.error || a.value === null || r.value === null) { setOut(null); return; }
    const res = f.mode === 'total' ? totalFromRate(a.value, f.areaUnit, r.value, f.rateUnit) : rateFromTotal(r.value, a.value, f.areaUnit, f.rateUnit);
    if ('error' in res) { setErrors({ area: t(res.error) }); setOut(null); return; }
    setOut({ ...res, mode: f.mode });
  }
  const areaNum = read(f.area, 'Area').value ?? 0;
  const breakdown = out ? (out.mode === 'total'
    ? `${formatNumber(areaNum, 6)} ${short(f.areaUnit)} = ${formatNumber(out.areaInRateUnit, 6)} ${short(f.rateUnit)}; ${formatNumber(out.areaInRateUnit, 6)} ${short(f.rateUnit)} × ${formatInr(out.rate)} per ${short(f.rateUnit)} = ${formatInr(out.total)}`
    : `${formatNumber(areaNum, 6)} ${short(f.areaUnit)} = ${formatNumber(out.areaInRateUnit, 6)} ${short(f.rateUnit)}; ${formatInr(out.total)} ÷ ${formatNumber(out.areaInRateUnit, 6)} ${short(f.rateUnit)} = ${formatInr(out.rate)} per ${short(f.rateUnit)}`) : '';
  return <View style={{ gap: 14 }}>
    <Segment options={[{ value: 'total', label: 'Find total price' }, { value: 'rate', label: 'Find price per unit' }]} value={f.mode} onChange={mode => set({ mode })} />
    <Field label="Area" value={f.area} onChangeText={v => set({ area: v })} error={errors.area} hint={area && unit ? 'Filled from this listing; you can change it. The listing itself is not changed.' : undefined} />
    <UnitChips label="Area unit" value={f.areaUnit} onChange={areaUnit => set({ areaUnit })} />
    {f.mode === 'total'
      ? <Field label="Price per unit" value={f.rate} onChangeText={v => set({ rate: v })} error={errors.other} suffix={`INR / ${short(f.rateUnit)}`} />
      : <Field label="Total price" value={f.total} onChangeText={v => set({ total: v })} error={errors.other} suffix="INR" hint={price ? 'Filled from this listing; you can change it. The listing itself is not changed.' : undefined} />}
    <UnitChips label={f.mode === 'total' ? 'Price is per' : 'Show price per'} value={f.rateUnit} onChange={rateUnit => set({ rateUnit })} />
    <Actions onCalculate={calculate} onReset={() => { setF(initial); setErrors({}); setOut(null); }} />
    {out && <Results title="Arithmetic result" summary={`${t('Property price calculation')}\n${breakdown}`}
      rows={[{ label: 'Total property price', value: formatInr(out.total), strong: out.mode === 'total' }, { label: `Price per ${short(f.rateUnit)}`, value: formatInr(out.rate), strong: out.mode === 'rate' }, { label: `Area used (${short(f.rateUnit)})`, value: formatNumber(out.areaInRateUnit, 6) }]}
      notes={['Calculation: ' + breakdown, 'This is arithmetic on the numbers you entered, not a market valuation. The listing’s own price is not changed.']} />}
  </View>;
}
