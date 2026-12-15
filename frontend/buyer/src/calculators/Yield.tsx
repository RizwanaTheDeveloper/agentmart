import { useState } from 'react';
import { View } from 'react-native';
import { t } from '../i18n';
import { computeYield, formatInr, formatPercent, type YieldResult } from './math';
import { Actions, Field, read, Results } from './ui';

// Rental yield: rent against what the property cost to acquire. Excludes loan interest, income tax and appreciation.
export default function Yield({ price, rent }: { price?: number; rent?: number }) {
  const initial = { acquisition: price ? String(Math.round(price)) : '', additional: '', rent: rent ? String(Math.round(rent)) : '', vacant: '0', operating: '' };
  const [f, setF] = useState(initial), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<Exclude<YieldResult, { error: string }> | null>(null);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setOut(null); };
  function calculate() {
    const a = read(f.acquisition, 'Property acquisition cost', { required: true, positive: true }), b = read(f.additional, 'Additional acquisition costs'), r = read(f.rent, 'Monthly rent', { required: true }), v = read(f.vacant, 'Vacant months'), o = read(f.operating, 'Annual operating expenses');
    setErrors({ acquisition: a.error, additional: b.error, rent: r.error, vacant: v.error, operating: o.error });
    if ([a, b, r, v, o].some(x => x.error) || a.value === null || r.value === null) { setOut(null); return; }
    const res = computeYield({ acquisition: a.value, additional: b.value ?? 0, monthlyRent: r.value, vacantMonths: v.value ?? 0, operating: o.value ?? 0 });
    if ('error' in res) { setErrors({ vacant: t(res.error) }); setOut(null); return; }
    setOut(res);
  }
  const summary = out ? [t('Rental yield estimate'), `${t('Total acquisition cost')}: ${formatInr(out.totalAcquisition)}`, `${t('Potential annual rent')}: ${formatInr(out.potentialRent)}`, `${t('Expected collected annual rent')}: ${formatInr(out.collectedRent)}`, `${t('Annual operating expenses')}: ${formatInr(out.operating)}`, `${t('Estimated net operating income')}: ${formatInr(out.netIncome)}`, `${t('Gross rental yield')}: ${formatPercent(out.grossYieldPct)}`, `${t('Net operating yield')}: ${formatPercent(out.netYieldPct)}`].join('\n') : '';
  return <View style={{ gap: 14 }}>
    <Field label="Property acquisition cost" value={f.acquisition} onChangeText={v => set({ acquisition: v })} error={errors.acquisition} suffix="INR" hint={price ? 'Filled from this listing; you can change it. The listing itself is not changed.' : undefined} />
    <Field label="Additional acquisition costs" value={f.additional} onChangeText={v => set({ additional: v })} error={errors.additional} suffix="INR" hint="Duty, registration, brokerage and similar. Counted in the cost the yield is measured against." />
    <Field label="Monthly rent" value={f.rent} onChangeText={v => set({ rent: v })} error={errors.rent} suffix="INR" />
    <Field label="Expected vacant months per year" value={f.vacant} onChangeText={v => set({ vacant: v })} error={errors.vacant} hint="0 to 12" />
    <Field label="Annual maintenance and other operating expenses" value={f.operating} onChangeText={v => set({ operating: v })} error={errors.operating} suffix="INR" />
    <Actions onCalculate={calculate} onReset={() => { setF(initial); setErrors({}); setOut(null); }} />
    {out && <Results title="Rental yield estimate" summary={summary}
      rows={[{ label: 'Total acquisition cost', value: formatInr(out.totalAcquisition) }, { label: 'Potential annual rent', value: formatInr(out.potentialRent) }, { label: 'Expected collected annual rent', value: formatInr(out.collectedRent) }, { label: 'Annual operating expenses', value: formatInr(out.operating) }, { label: 'Estimated net operating income', value: formatInr(out.netIncome) }, { label: 'Gross rental yield', value: formatPercent(out.grossYieldPct), strong: true }, { label: 'Net operating yield', value: formatPercent(out.netYieldPct), strong: true }]}
      notes={['Gross yield = potential annual rent ÷ total acquisition cost. Net operating yield = (collected rent − operating expenses) ÷ total acquisition cost.', 'These figures exclude loan financing, income tax and property appreciation. They are estimates, not guaranteed returns, and not advice to buy or sell.']} />}
  </View>;
}
