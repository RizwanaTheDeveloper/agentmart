import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { Chip } from '../components';
import { t } from '../i18n';
import { colors, themed } from '../theme';
import { computeEmi, formatInr, formatNumber, formatPercent, splitDownPayment, type EmiResult } from './math';
import { Actions, Field, read, Results, Segment } from './ui';

// Loan EMI: from a loan amount, or from the property price minus a down payment. Nothing is assumed: every figure is typed in.
export default function Emi({ price }: { price?: number }) {
  const initial = { mode: price ? 'price' : 'loan' as 'loan' | 'price', price: price ? String(Math.round(price)) : '', loan: '', downAmount: '', downPercent: '', last: 'percent' as 'amount' | 'percent', rate: '', tenure: '', unit: 'years' as 'years' | 'months' };
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({}), [result, setResult] = useState<Exclude<EmiResult, { error: string }> | null>(null), [down, setDown] = useState(0), [showMonths, setShowMonths] = useState(false);
  const set = (patch: Partial<typeof f>) => { setF(current => ({ ...current, ...patch })); setResult(null); };
  // The two down-payment fields are kept in step by hand (no effects): the one just typed is the truth, the other is worked out from it.
  const priceValue = read(f.price, 'Property price').value;
  const typeAmount = (text: string) => { const amount = read(text, 'Down payment').value; set({ downAmount: text, last: 'amount', downPercent: amount !== null && priceValue ? String(Math.round((amount / priceValue) * 10000) / 100) : '' }); };
  const typePercent = (text: string) => { const percent = read(text, 'Down payment').value; set({ downPercent: text, last: 'percent', downAmount: percent !== null && priceValue ? String(Math.round(priceValue * percent) / 100) : '' }); };
  const typePrice = (text: string) => {
    const next = read(text, 'Property price').value;
    const patch: Partial<typeof f> = { price: text };
    if (next) { if (f.last === 'percent' && f.downPercent) patch.downAmount = String(Math.round(next * (read(f.downPercent, 'Down payment').value ?? 0)) / 100); else if (f.downAmount) patch.downPercent = String(Math.round(((read(f.downAmount, 'Down payment').value ?? 0) / next) * 10000) / 100); }
    set(patch);
  };

  function calculate() {
    const e: Record<string, string> = {};
    let principal: number | null = null, downPaid = 0;
    if (f.mode === 'loan') { const r = read(f.loan, 'Loan amount', { required: true }); e.loan = r.error; principal = r.value; }
    else {
      const p = read(f.price, 'Property price', { required: true, positive: true }); e.price = p.error;
      const a = read(f.downAmount, 'Down payment'), c = read(f.downPercent, 'Down payment'); e.down = a.error || c.error;
      if (p.value !== null && !e.down) {
        const split = splitDownPayment(p.value, f.last === 'amount' ? { amount: a.value ?? 0 } : { percent: c.value ?? 0 });
        if ('error' in split) e.down = t(split.error); else { principal = split.loan; downPaid = split.downAmount; }
      }
    }
    const rate = read(f.rate, 'Interest rate', { required: true }); e.rate = rate.error;
    const tenure = read(f.tenure, 'Tenure', { required: true, positive: true }); e.tenure = tenure.error;
    const months = tenure.value === null ? null : f.unit === 'years' ? tenure.value * 12 : tenure.value;
    if (!e.tenure && months !== null && !Number.isInteger(months)) e.tenure = t('Tenure must come to a whole number of months.');
    setErrors(e);
    if (Object.values(e).some(Boolean) || principal === null || rate.value === null || months === null) { setResult(null); return; }
    const computed = computeEmi(principal, rate.value, months);
    if ('error' in computed) { setErrors({ tenure: t(computed.error) }); setResult(null); return; }
    setDown(downPaid); setResult(computed);
  }
  const reset = () => { setF(initial); setErrors({}); setResult(null); setShowMonths(false); };

  const yearly = result ? Array.from({ length: Math.ceil(result.months / 12) }, (_, y) => {
    const rows = result.schedule.slice(y * 12, y * 12 + 12);
    return { year: y + 1, principal: rows.reduce((s, r) => s + r.principal, 0), interest: rows.reduce((s, r) => s + r.interest, 0), balance: rows[rows.length - 1].balance };
  }) : [];
  const share = result ? Math.round((result.principal / Math.max(result.totalRepayment, 1)) * 100) : 0;
  const summary = result ? (result.noLoan ? t('No loan required.') : `${t('Loan EMI estimate')}\n${t('Monthly EMI')}: ${formatInr(result.emi)}\n${t('Loan amount')}: ${formatInr(result.principal)}\n${t('Interest rate')}: ${formatPercent(result.annualRatePct)} / ${t('year')}, ${result.months} ${t('months')}\n${t('Total interest')}: ${formatInr(result.totalInterest)}\n${t('Total repayment')}: ${formatInr(result.totalRepayment)}${down ? `\n${t('Down payment')}: ${formatInr(down)}` : ''}`) : '';

  return <View style={{ gap: 14 }}>
    <Segment options={[{ value: 'loan', label: 'Loan amount' }, { value: 'price', label: 'Price − down payment' }]} value={f.mode} onChange={mode => set({ mode })} />
    {f.mode === 'loan'
      ? <Field label="Loan amount" value={f.loan} onChangeText={loan => set({ loan })} error={errors.loan} suffix="INR" />
      : <>
        <Field label="Property price" value={f.price} onChangeText={typePrice} error={errors.price} suffix="INR" hint={price ? 'Filled from this listing; you can change it. The listing itself is not changed.' : undefined} />
        <View style={st.two}><View style={{ flex: 1 }}><Field label="Down payment (amount)" value={f.downAmount} onChangeText={typeAmount} suffix="INR" /></View><View style={{ flex: 1 }}><Field label="Down payment (%)" value={f.downPercent} onChangeText={typePercent} suffix="%" /></View></View>
        {!!errors.down && <Text accessibilityRole="alert" style={st.err}>{errors.down}</Text>}
      </>}
    <Field label="Interest rate" value={f.rate} onChangeText={rate => set({ rate })} error={errors.rate} suffix={t('% a year')} hint="Use the rate your lender quotes; none is assumed here." />
    <View style={st.two}><View style={{ flex: 1 }}><Field label="Tenure" value={f.tenure} onChangeText={tenure => set({ tenure })} error={errors.tenure} keyboardType="decimal-pad" /></View>
      <View style={st.tenureUnits}><Segment options={[{ value: 'years', label: 'Years' }, { value: 'months', label: 'Months' }]} value={f.unit} onChange={unit => set({ unit })} /></View></View>
    <Actions onCalculate={calculate} onReset={reset} />
    {result && (result.noLoan ? <Results title="Result" rows={[{ label: 'Loan', value: t('No loan required.'), strong: true }]} summary={summary} />
      : <Results title="Loan EMI estimate" summary={summary}
        rows={[{ label: 'Monthly EMI', value: formatInr(result.emi), strong: true }, { label: 'Loan amount', value: formatInr(result.principal) }, ...(down ? [{ label: 'Down payment', value: formatInr(down) }] : []), { label: 'Total interest', value: formatInr(result.totalInterest) }, { label: 'Total repayment', value: formatInr(result.totalRepayment) }, ...(result.finalPayment !== result.emi ? [{ label: `Final instalment (adjusted to clear the balance)`, value: formatInr(result.finalPayment) }] : [])]}
        notes={['Rounding: the EMI and each month’s interest are rounded to the nearest paisa; the last instalment is adjusted so the balance ends at exactly zero.', 'This estimate assumes a constant interest rate and regular monthly payments. Actual lender terms, fees, and floating-rate changes may affect repayment.']}>
        <View accessibilityLabel={`${share}% principal, ${100 - share}% interest`} style={st.bar}><View style={{ flex: share, backgroundColor: colors.green }} /><View style={{ flex: Math.max(100 - share, 0.01), backgroundColor: '#e0a3c9' }} /></View>
        <Text style={st.legend}>{t('Principal')} {share}% · {t('Interest')} {100 - share}%</Text>
        <Text style={st.sub}>{t('Year by year')}</Text>
        {yearly.map(row => <View key={row.year} style={st.tr}><Text style={st.td}>{t('Year')} {row.year}</Text><Text style={st.td}>{t('Principal')} {formatNumber(row.principal, 0)}</Text><Text style={st.td}>{t('Interest')} {formatNumber(row.interest, 0)}</Text><Text style={st.td}>{t('Balance')} {formatNumber(row.balance, 0)}</Text></View>)}
        <Chip small label={showMonths ? t('Hide monthly schedule') : t('Show monthly schedule')} active={showMonths} onPress={() => setShowMonths(!showMonths)} />
        {showMonths && result.schedule.map(row => <View key={row.month} style={st.tr}><Text style={st.td}>{row.month}</Text><Text style={st.td}>{formatNumber(row.payment)}</Text><Text style={st.td}>{formatNumber(row.interest)}</Text><Text style={st.td}>{formatNumber(row.balance)}</Text></View>)}
      </Results>)}
  </View>;
}

const st = themed(() => StyleSheet.create({
  two: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  tenureUnits: { paddingTop: 26 },
  err: { fontSize: 12, color: '#c0392b' },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 4 },
  legend: { fontSize: 12, color: colors.muted },
  sub: { fontSize: 13, fontWeight: '700', color: colors.ink, marginTop: 6 },
  tr: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 3 },
  td: { fontSize: 12, color: colors.ink, minWidth: 70, flexGrow: 1 },
}));
