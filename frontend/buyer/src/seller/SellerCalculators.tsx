// Seller calculators in the native app: six tools that run on the device. The arithmetic is shared with the Buyer app
// (shared/calculators-math.ts) and the form pieces come from the Buyer calculators. Nothing typed here is saved or sent.
// Results are estimates, not valuations, offers or tax advice.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '../AppText';
import { CalculatorScreen } from '../calculators/CalculatorScreen';
import { Actions, Field, Results, UnitChips, read, st, type ResultRow } from '../calculators/ui';
import Dropdown from '../Dropdown';
import { colors, isDarkTheme } from '../theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pills } from './studio/common';
import type { IconName } from './studio/model';
import {
  areaUnits, computeAppreciation, computeCommission, computeFutureValue, computeProfit, computeSelling, convertArea,
  formatInr, formatNumber, formatPercent, totalFromRate, type AreaUnitId, type SellingCharge,
} from '../../../shared/calculators-math';

type Tool = 'price' | 'area' | 'selling' | 'profit' | 'commission' | 'appreciation';
const tools: { id: Tool; label: string; blurb: string }[] = [
  { id: 'price', label: 'Property Price', blurb: 'Calculate the total selling price of your property.' },
  { id: 'area', label: 'Land Area', blurb: 'Convert land area between acres, sq ft, sq yd, sq m and hectares.' },
  { id: 'selling', label: 'Selling Cost', blurb: 'Estimate your selling expenses and what you take home.' },
  { id: 'profit', label: 'Profit & ROI', blurb: 'Calculate your profit or loss on sale and the return on what you invested.' },
  { id: 'commission', label: 'Commission', blurb: 'Calculate the agent commission on a sale.' },
  { id: 'appreciation', label: 'Price Appreciation', blurb: 'See how much a property has grown, or what it could grow to.' },
];
const propertyTypes = ['Residential Plot', 'Agricultural Land', 'Commercial Plot', 'Flat / Apartment', 'Independent House / Villa'];
const unitShort = (id: AreaUnitId) => areaUnits.find(u => u.id === id)!.short;
const unitSingular: Record<AreaUnitId, string> = { sqft: 'sq. ft', sqyd: 'sq. yard', sqm: 'sq. metre', acre: 'acre', hectare: 'hectare' };
const pair = { flexDirection: 'row' as const, gap: 10 };
const half = { flex: 1 };
const addCost = { alignSelf: 'flex-start' as const };
// The web's tool cards: an icon in a white bubble on a soft tint, one tint per tool.
const toolIcons: Record<Tool, IconName> = {
  price: 'pricetag-outline', area: 'resize-outline', selling: 'cash-outline', profit: 'trending-up-outline', commission: 'people-outline', appreciation: 'analytics-outline',
};
const toolTints = ['#F1EBFE', '#FDEAF6', '#E6F1FD', '#EAF7EE', '#FFF3E0', '#F3E8FF'];

function PriceTool() {
  const blank = { type: propertyTypes[0], area: '', unit: 'sqyd' as AreaUnitId, rate: '' };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [out, setOut] = useState<{ total: number; area: number; rate: number; type: string; unit: AreaUnitId } | null>(null);
  const set = (patch: Partial<typeof blank>) => { setF(c => ({ ...c, ...patch })); setOut(null); };
  const land = /plot|land/i.test(f.type), u = unitSingular[f.unit];
  // The rate is always per the same unit as the area, so a square-foot area is never multiplied by a square-yard rate.
  function calculate() {
    const a = read(f.area, land ? 'Land area' : 'Area', { required: true, positive: true }), r = read(f.rate, `Selling price per ${u}`, { required: true });
    setErrors({ area: a.error, rate: r.error });
    if (a.error || r.error || a.value === null || r.value === null) { setOut(null); return; }
    const res = totalFromRate(a.value, f.unit, r.value, f.unit);
    if ('error' in res) { setErrors({ area: res.error }); setOut(null); return; }
    setOut({ total: res.total, area: a.value, rate: r.value, type: f.type, unit: f.unit });
  }
  return <>
    <Dropdown title="Property type" value={f.type} onChange={type => set({ type })} options={propertyTypes.map(t => ({ value: t, label: t }))} />
    <Field label={land ? 'Land area' : 'Area'} value={f.area} onChangeText={area => set({ area })} error={errors.area} />
    <UnitChips label="Unit" value={f.unit} onChange={unit => set({ unit })} />
    <Field label={`Selling price per ${u}`} suffix="INR" value={f.rate} onChangeText={rate => set({ rate })} error={errors.rate} />
    <Actions calculateLabel="Calculate Property Price" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {out && <Results title="Total Selling Price" summary={`Property price calculation\n${out.type}: ${formatNumber(out.area, 6)} ${unitShort(out.unit)} × ${formatInr(out.rate)} per ${unitSingular[out.unit]} = ${formatInr(out.total)}\nArithmetic on the numbers entered, not a market valuation.`}
      rows={[{ label: 'Property type', value: out.type }, { label: 'Area', value: `${formatNumber(out.area, 6)} ${unitShort(out.unit)}` }, { label: `Price per ${unitSingular[out.unit]}`, value: formatInr(out.rate) }, { label: 'Total selling price', value: formatInr(out.total), strong: true }]} />}
  </>;
}

function AreaTool() {
  const blank = { value: '', from: 'sqft' as AreaUnitId, to: 'sqyd' as AreaUnitId };
  const [f, setF] = useState(blank), [shown, setShown] = useState(false);
  const parsed = read(f.value, 'Land area', { required: shown }), out = parsed.value === null ? null : convertArea(parsed.value, f.from, f.to);
  const fmt = (v: number) => formatNumber(v, 6);
  return <>
    <Field label="Land area" value={f.value} onChangeText={value => { setF({ ...f, value }); setShown(false); }} error={parsed.error} />
    <UnitChips label="From" value={f.from} onChange={from => setF({ ...f, from })} />
    <UnitChips label="Convert to" value={f.to} onChange={to => setF({ ...f, to })} />
    <Actions onReset={() => { setF(blank); setShown(false); }} />
    {out !== null && <Results title="Converted Area" summary={`${fmt(parsed.value!)} ${unitShort(f.from)} = ${fmt(out)} ${unitShort(f.to)}`}
      rows={[{ label: 'Converted area', value: `${fmt(out)} ${unitShort(f.to)}`, strong: true }, ...areaUnits.filter(u => u.id !== f.from && u.id !== f.to).map(u => ({ label: u.label, value: `${fmt(convertArea(parsed.value!, f.from, u.id))} ${u.short}` }))]} />}
  </>;
}

type CostRow = { label: string; mode: 'amount' | 'percent'; value: string };
const costStarter = (): CostRow[] => [{ label: 'Brokerage', mode: 'percent', value: '' }, { label: 'Legal / documentation', mode: 'amount', value: '' }, { label: 'Registration and other charges', mode: 'amount', value: '' }];
function SellingTool() {
  const blank = { price: '', loan: '', rows: costStarter() };
  const [f, setF] = useState(blank), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<ReturnType<typeof computeSelling> | null>(null);
  const setRow = (i: number, patch: Partial<CostRow>) => { setF(c => ({ ...c, rows: c.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) })); setOut(null); };
  function calculate() {
    const e: Record<string, string> = {};
    const p = read(f.price, 'Expected sale price', { required: true, positive: true }); e.price = p.error;
    const l = read(f.loan, 'Outstanding loan'); e.loan = l.error;
    const charges: SellingCharge[] = f.rows.map((r, i) => { const v = read(r.value, r.label || 'Cost'); if (v.error) e[`row${i}`] = v.error; return { label: r.label, mode: r.mode, value: v.value }; });
    setErrors(e);
    if (Object.values(e).some(Boolean) || p.value === null) { setOut(null); return; }
    const res = computeSelling(p.value, charges, l.value);
    if ('error' in res) { setErrors({ price: res.error }); setOut(null); return; }
    setOut(res);
  }
  const ok = out && !('error' in out) ? out : null;
  const summary = ok ? ['Selling cost estimate', `Expected sale price: ${formatInr(ok.price)}`, ...ok.lines.map(l => `${l.label}: ${l.amount === null ? 'not entered' : formatInr(l.amount)}`), `Total selling costs: ${formatInr(ok.costs)}${ok.partial ? ' (partial)' : ''}`, `Net proceeds: ${formatInr(ok.netProceeds)}`, ...(ok.loanEntered ? [`Outstanding loan: ${formatInr(ok.loan)}`, `Cash in hand after the loan: ${formatInr(ok.cashInHand)}`] : []), 'Costs are user-entered estimates; taxes are not included.'].join('\n') : '';
  const rows: ResultRow[] = ok ? [{ label: 'Expected sale price', value: formatInr(ok.price) }, ...ok.lines.map(l => ({ label: l.label, value: l.amount === null ? 'not entered' : formatInr(l.amount) })), { label: 'Total selling costs', value: formatInr(ok.costs), strong: true }, ...(ok.loanEntered ? [{ label: 'Outstanding loan', value: formatInr(ok.loan) }, { label: 'Cash in hand after the loan', value: formatInr(ok.cashInHand), strong: true }] : [])] : [];
  return <>
    <Field label="Expected sale price" suffix="INR" value={f.price} onChangeText={price => { setF({ ...f, price }); setOut(null); }} error={errors.price} />
    {f.rows.map((r, i) => <View key={i} style={[pair, { alignItems: 'flex-start' }]}>
      <View style={half}><Field label={r.label} suffix={r.mode === 'amount' ? 'INR' : '% of price'} value={r.value} onChangeText={value => setRow(i, { value })} error={errors[`row${i}`]} /></View>
      <View style={half}><Dropdown title="Type" value={r.mode} onChange={mode => setRow(i, { mode: mode as 'amount' | 'percent' })} options={[{ value: 'amount', label: 'Amount' }, { value: 'percent', label: '% of price' }]} /></View>
    </View>)}
    <Pressable accessibilityRole="button" onPress={() => setF(c => ({ ...c, rows: [...c.rows, { label: `Other cost ${c.rows.length - 2}`, mode: 'amount', value: '' }] }))} style={[st.share, addCost]}>
      <Text style={st.shareText}>+ Add another cost</Text>
    </Pressable>
    <Field label="Outstanding loan to repay (optional)" suffix="INR" value={f.loan} onChangeText={loan => { setF({ ...f, loan }); setOut(null); }} error={errors.loan} />
    <Actions calculateLabel="Calculate Selling Cost" onCalculate={calculate} onReset={() => { setF({ ...blank, rows: costStarter() }); setErrors({}); setOut(null); }} />
    {ok && <Results title={ok.partial ? 'Net Proceeds (partial)' : 'Net Proceeds'} summary={summary}
      rows={[{ label: 'Net proceeds', value: formatInr(ok.netProceeds), strong: true }, ...rows]} />}
  </>;
}

function ProfitTool() {
  const blank = { purchase: '', purchaseCosts: '', improvements: '', selling: '', sellingCosts: '', years: '' };
  const [f, setF] = useState(blank), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<ReturnType<typeof computeProfit> | null>(null);
  const set = (patch: Partial<typeof blank>) => { setF(c => ({ ...c, ...patch })); setOut(null); };
  function calculate() {
    const a = read(f.purchase, 'Purchase price', { required: true, positive: true }), b = read(f.purchaseCosts, 'Purchase costs'), c = read(f.improvements, 'Improvement costs'), d = read(f.selling, 'Selling price', { required: true }), e = read(f.sellingCosts, 'Selling costs'), y = read(f.years, 'Years held', { positive: true });
    setErrors({ purchase: a.error, purchaseCosts: b.error, improvements: c.error, selling: d.error, sellingCosts: e.error, years: y.error });
    if ([a, b, c, d, e, y].some(x => x.error) || a.value === null || d.value === null) { setOut(null); return; }
    const res = computeProfit({ purchasePrice: a.value, purchaseCosts: b.value ?? 0, improvements: c.value ?? 0, sellingPrice: d.value, sellingCosts: e.value ?? 0, years: y.value });
    if ('error' in res) { setErrors({ years: res.error }); setOut(null); return; }
    setOut(res);
  }
  const ok = out && !('error' in out) ? out : null;
  const word = ok && ok.profit < 0 ? 'Loss' : 'Profit', money = ok ? `${ok.profit < 0 ? '−' : ''}${formatInr(Math.abs(ok.profit))}` : '';
  const summary = ok ? [`${word} and ROI estimate`, `Total invested: ${formatInr(ok.invested)}`, `Net sale amount: ${formatInr(ok.netSale)}`, `${word}: ${money}`, `ROI: ${formatPercent(ok.returnPct)}`, ...(ok.annualPct !== null ? [`Return per year over ${ok.years} years: ${formatPercent(ok.annualPct)}`] : []), 'Excludes income tax and capital-gains tax. An estimate only.'].join('\n') : '';
  return <>
    <Field label="Purchase price" suffix="INR" value={f.purchase} onChangeText={purchase => set({ purchase })} error={errors.purchase} />
    <View style={pair}>
      <View style={half}><Field label="Purchase costs (duty, registration, brokerage)" suffix="INR" value={f.purchaseCosts} onChangeText={purchaseCosts => set({ purchaseCosts })} error={errors.purchaseCosts} /></View>
      <View style={half}><Field label="Improvement and holding costs" suffix="INR" value={f.improvements} onChangeText={improvements => set({ improvements })} error={errors.improvements} /></View>
    </View>
    <View style={pair}>
      <View style={half}><Field label="Selling price" suffix="INR" value={f.selling} onChangeText={selling => set({ selling })} error={errors.selling} /></View>
      <View style={half}><Field label="Selling costs" suffix="INR" value={f.sellingCosts} onChangeText={sellingCosts => set({ sellingCosts })} error={errors.sellingCosts} /></View>
    </View>
    <Field label="Years held (optional)" value={f.years} onChangeText={years => set({ years })} error={errors.years} />
    <Actions calculateLabel="Calculate Profit & ROI" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {ok && <Results title={word} summary={summary}
      rows={[{ label: word, value: money, strong: true }, { label: 'ROI', value: formatPercent(ok.returnPct), strong: true }, { label: 'Total invested', value: formatInr(ok.invested) }, { label: 'Net sale amount', value: formatInr(ok.netSale) }, ...(ok.annualPct !== null ? [{ label: `Return per year (${ok.years} years)`, value: formatPercent(ok.annualPct) }] : [])]} />}
  </>;
}

function CommissionTool() {
  const blank = { price: '', rate: '' };
  const [f, setF] = useState(blank), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<ReturnType<typeof computeCommission> | null>(null);
  function calculate() {
    const p = read(f.price, 'Sale price', { required: true, positive: true }), r = read(f.rate, 'Commission rate', { required: true });
    setErrors({ price: p.error, rate: r.error });
    if (p.error || r.error || p.value === null || r.value === null) { setOut(null); return; }
    const res = computeCommission(p.value, r.value);
    if ('error' in res) { setErrors({ rate: res.error }); setOut(null); return; }
    setOut(res);
  }
  const ok = out && !('error' in out) ? out : null;
  return <>
    <Field label="Sale price" suffix="INR" value={f.price} onChangeText={price => { setF({ ...f, price }); setOut(null); }} error={errors.price} />
    <Field label="Commission rate" suffix="%" value={f.rate} onChangeText={rate => { setF({ ...f, rate }); setOut(null); }} error={errors.rate} />
    <Actions calculateLabel="Calculate Commission" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {ok && <Results title="Commission Amount" summary={`Commission estimate\nSale price: ${formatInr(ok.price)}\nCommission at ${formatPercent(ok.ratePct)}: ${formatInr(ok.commission)}\nAmount after commission: ${formatInr(ok.afterCommission)}\nTaxes on the commission are not included.`}
      rows={[{ label: 'Commission', value: formatInr(ok.commission), strong: true }, { label: 'Sale price', value: formatInr(ok.price) }, { label: `Commission at ${formatPercent(ok.ratePct)}`, value: formatInr(ok.commission) }, { label: 'Amount after commission', value: formatInr(ok.afterCommission), strong: true }]} />}
  </>;
}

function AppreciationTool() {
  const blank = { mode: 'past' as 'past' | 'future', cost: '', value: '', years: '', rate: '' };
  const [f, setF] = useState(blank), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<{ past?: ReturnType<typeof computeAppreciation>; future?: ReturnType<typeof computeFutureValue> } | null>(null);
  const set = (patch: Partial<typeof blank>) => { setF(c => ({ ...c, ...patch })); setOut(null); };
  function calculate() {
    const years = read(f.years, 'Years', { required: true, positive: true });
    if (f.mode === 'past') {
      const c = read(f.cost, 'Purchase price', { required: true, positive: true }), v = read(f.value, 'Current value', { required: true });
      setErrors({ cost: c.error, value: v.error, years: years.error });
      if (c.error || v.error || years.error || c.value === null || v.value === null || years.value === null) { setOut(null); return; }
      const res = computeAppreciation(c.value, v.value, years.value);
      if ('error' in res) { setErrors({ years: res.error }); setOut(null); return; }
      setOut({ past: res });
    } else {
      const v = read(f.value, 'Current value', { required: true, positive: true }), r = read(f.rate, 'Growth rate', { required: true });
      setErrors({ value: v.error, rate: r.error, years: years.error });
      if (v.error || r.error || years.error || v.value === null || r.value === null || years.value === null) { setOut(null); return; }
      const res = computeFutureValue(v.value, r.value, years.value);
      if ('error' in res) { setErrors({ rate: res.error }); setOut(null); return; }
      setOut({ future: res });
    }
  }
  const past = out?.past && !('error' in out.past) ? out.past : null, future = out?.future && !('error' in out.future) ? out.future : null;
  return <>
    <Pills label="Appreciation mode" options={[{ value: 'past', label: 'Past appreciation' }, { value: 'future', label: 'Future value' }]} value={f.mode} onChange={mode => set({ mode })} />
    {f.mode === 'past'
      ? <View style={pair}><View style={half}><Field label="Purchase price" suffix="INR" value={f.cost} onChangeText={cost => set({ cost })} error={errors.cost} /></View><View style={half}><Field label="Current value" suffix="INR" value={f.value} onChangeText={value => set({ value })} error={errors.value} /></View></View>
      : <View style={pair}><View style={half}><Field label="Current value" suffix="INR" value={f.value} onChangeText={value => set({ value })} error={errors.value} /></View><View style={half}><Field label="Growth rate you assume" suffix="% a year" value={f.rate} onChangeText={rate => set({ rate })} error={errors.rate} /></View></View>}
    <Field label={f.mode === 'past' ? 'Years held' : 'Years ahead'} value={f.years} onChangeText={years => set({ years })} error={errors.years} />
    <Actions calculateLabel="Calculate Appreciation" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {past && <Results title="Total Appreciation" summary={`Price appreciation\nPurchase price: ${formatInr(past.cost)}\nCurrent value: ${formatInr(past.value)}\nChange: ${formatInr(past.gain)} (${formatPercent(past.totalPct)}) over ${past.years} years${past.annualPct !== null ? `\nPer year: ${formatPercent(past.annualPct)}` : ''}`}
      rows={[{ label: 'Total change', value: `${past.gain < 0 ? '−' : ''}${formatInr(Math.abs(past.gain))}`, strong: true }, { label: 'Purchase price', value: formatInr(past.cost) }, { label: 'Current value', value: formatInr(past.value) }, { label: 'Total change (%)', value: formatPercent(past.totalPct) }, ...(past.annualPct !== null ? [{ label: `Per year over ${past.years} years`, value: formatPercent(past.annualPct), strong: true }] : [])]} />}
    {future && <Results title="Estimated Future Value" summary={`Future value at an assumed growth rate\nCurrent value: ${formatInr(future.value)}\nAssumed growth: ${formatPercent(future.ratePct)} a year for ${future.years} years\nEstimated value: ${formatInr(future.future)}\nThe growth rate is your own assumption, not a forecast.`}
      rows={[{ label: 'Estimated value', value: formatInr(future.future), strong: true }, { label: 'Current value', value: formatInr(future.value) }, { label: 'Assumed growth', value: `${formatPercent(future.ratePct)} a year` }, { label: 'Estimated change', value: formatInr(future.gain), strong: true }]} />}
    {future && <Text style={{ color: colors.muted, fontSize: 13 }}>The growth rate is your own assumption, not a forecast.</Text>}
  </>;
}

// The seller's calculator tab: a row of tools, then the chosen tool's form and results.
export default function SellerCalculators() {
  const [tool, setTool] = useState<Tool>('price');
  const open = tools.find(t => t.id === tool)!;
  return <CalculatorScreen>
    <Text style={{ color: colors.green, fontSize: 28, fontWeight: '800' }}>Seller Calculator</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }} accessibilityRole="tablist">
      {tools.map((item, index) => {
        const on = item.id === tool;
        return <Pressable key={item.id} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: on }} onPress={() => setTool(item.id)}
          style={{ width: '48.5%', minHeight: 92, borderRadius: 20, padding: 12, gap: 8, borderWidth: on ? 2 : 1, borderColor: on ? colors.green : colors.line,
            backgroundColor: isDarkTheme() ? colors.surface : toolTints[index % toolTints.length] }}>
          <View style={{ width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: isDarkTheme() ? colors.soft : '#FFFFFF' }}>
            <Ionicons name={toolIcons[item.id]} size={18} color={colors.green} />
          </View>
          <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '700' }}>{item.label}</Text>
        </Pressable>;
      })}
    </View>
    <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{open.blurb}</Text>
    {tool === 'price' && <PriceTool />}
    {tool === 'area' && <AreaTool />}
    {tool === 'selling' && <SellingTool />}
    {tool === 'profit' && <ProfitTool />}
    {tool === 'commission' && <CommissionTool />}
    {tool === 'appreciation' && <AppreciationTool />}
  </CalculatorScreen>;
}
