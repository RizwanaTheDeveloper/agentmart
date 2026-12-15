import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { t } from '../i18n';
import { colors, themed } from '../theme';
import { computePurchase, formatInr, type Charge, type PurchaseResult } from './math';
import { Actions, Field, read, Results, Segment } from './ui';

type Row = { label: string; mode: 'amount' | 'percent'; value: string; base: 'price' | 'loan' };
const starter = (): Row[] => ['Stamp duty', 'Registration fee', 'Brokerage', 'Legal / documentation'].map(label => ({ label, mode: 'amount', value: '', base: 'price' }));

// Total purchase cost: the price plus charges the person types in. No tax or fee rate is assumed. A blank charge is "unknown", not zero.
export default function Purchase({ price }: { price?: number }) {
  const initial = { price: price ? String(Math.round(price)) : '', loan: '', rows: starter() };
  const [f, setF] = useState(initial), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<Exclude<PurchaseResult, { error: string }> | null>(null);
  const setRow = (i: number, patch: Partial<Row>) => { setF({ ...f, rows: f.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }); setOut(null); };
  function calculate() {
    const e: Record<string, string> = {};
    const p = read(f.price, 'Property price', { required: true, positive: true }); e.price = p.error;
    const l = read(f.loan, 'Planned loan'); e.loan = l.error;
    const charges: Charge[] = f.rows.map((r, i) => { const v = read(r.value, r.label || 'Charge'); if (v.error) e[`row${i}`] = v.error; return { label: r.label, mode: r.mode, value: v.value, base: r.base }; });
    setErrors(e);
    if (Object.values(e).some(Boolean) || p.value === null) { setOut(null); return; }
    const res = computePurchase(p.value, charges, l.value);
    if ('error' in res) { setErrors({ loan: t(res.error) }); setOut(null); return; }
    setOut(res);
  }
  const summary = out ? [t('Purchase cost estimate'), `${t('Property price')}: ${formatInr(out.price)}`, ...out.lines.map(l => `${l.label}: ${l.amount === null ? t('not entered') : formatInr(l.amount)}`), `${t('Total additional costs')}: ${formatInr(out.additional)}${out.partial ? ` (${t('partial')})` : ''}`, `${t('Estimated total purchase cost')}: ${formatInr(out.totalCost)}`, `${t('Planned loan')}: ${formatInr(out.loan)}`, `${t('Own funds required')}: ${formatInr(out.ownFunds)}`].join('\n') : '';
  return <View style={{ gap: 14 }}>
    <Field label="Property purchase price" value={f.price} onChangeText={v => { setF({ ...f, price: v }); setOut(null); }} error={errors.price} suffix="INR" hint={price ? 'Filled from this listing; you can change it. The listing itself is not changed.' : undefined} />
    <Text style={st.sub}>{t('Additional charges (enter only what applies)')}</Text>
    {f.rows.map((r, i) => <View key={i} style={st.row}>
      <Field label={r.label || 'Other charge'} value={r.value} onChangeText={v => setRow(i, { value: v })} error={errors[`row${i}`]} suffix={r.mode === 'amount' ? 'INR' : '%'} />
      <Segment options={[{ value: 'amount', label: 'Amount' }, { value: 'percent', label: '% of …' }]} value={r.mode} onChange={mode => setRow(i, { mode })} />
      {r.mode === 'percent' && <Segment options={[{ value: 'price', label: 'Property price' }, { value: 'loan', label: 'Planned loan' }]} value={r.base} onChange={base => setRow(i, { base })} />}
      {i >= 4 && <Pressable accessibilityRole="button" onPress={() => { setF({ ...f, rows: f.rows.filter((_, j) => j !== i) }); setOut(null); }}><Text style={st.remove}>{t('Remove')}</Text></Pressable>}
    </View>)}
    <Pressable accessibilityRole="button" onPress={() => setF({ ...f, rows: [...f.rows, { label: `${t('Other charge')} ${f.rows.length - 3}`, mode: 'amount', value: '', base: 'price' }] })}><Text style={st.add}>+ {t('Add another charge')}</Text></Pressable>
    <Field label="Planned loan (optional)" value={f.loan} onChangeText={v => { setF({ ...f, loan: v }); setOut(null); }} error={errors.loan} suffix="INR" hint="Only what you plan to borrow. This is not a loan approval." />
    <Actions onCalculate={calculate} onReset={() => { setF({ ...initial, rows: starter() }); setErrors({}); setOut(null); }} />
    {out && <Results title={out.partial ? 'Partial estimate' : 'Purchase cost estimate'} summary={summary}
      rows={[{ label: 'Property price', value: formatInr(out.price) }, ...out.lines.map(l => ({ label: l.label, value: l.amount === null ? t('not entered') : formatInr(l.amount) })), { label: 'Total additional costs', value: formatInr(out.additional) }, { label: 'Estimated total purchase cost', value: formatInr(out.totalCost), strong: true }, { label: 'Planned loan', value: out.loanEntered ? formatInr(out.loan) : t('not entered') }, { label: 'Own funds required', value: formatInr(out.ownFunds), strong: true }]}
      notes={[...(out.partial ? ['Some charges were left blank, so this total is partial: blank is treated as unknown, not zero.'] : []), 'Charges are user-entered estimates, not official payable amounts. Stamp duty, registration and other taxes depend on the location and type of transaction: confirm them with the registration office or your advisor.']} />}
  </View>;
}

const st = themed(() => StyleSheet.create({
  sub: { fontSize: 13, fontWeight: '700', color: colors.ink },
  row: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  remove: { color: '#c0392b', fontWeight: '600', fontSize: 13 },
  add: { color: colors.green, fontWeight: '700' },
}));
