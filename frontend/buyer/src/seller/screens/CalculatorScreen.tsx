// Seller Studio's Calculator page in React Native. It follows seller/app/calculators.tsx and uses the same arithmetic
// (shared/calculators-math.ts). Nothing typed here is saved or sent anywhere. Results are estimates only.
import { useEffect, useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo';
import { areaUnits, computeAppreciation, computeCommission, computeFutureValue, computeProfit, computeSelling, convertArea, formatInr, formatNumber, formatPercent, parseNumber, totalFromRate, type AreaUnitId, type SellingCharge } from '../../../../shared/calculators-math';
import { loadTranslations, translateText } from '../../../../shared/seller-lib/seller-i18n';
import PageHeading from '../components/PageHeading';
import Select, { inputColors } from '../components/Select';
import { forget, useKept } from '../lib/kept';
import { font, palettes } from '../lib/theme';

type Theme = 'light' | 'dark';
type Props = { userId: string; theme: Theme; language: string };
type Ui = { theme: Theme; t: (text: string) => string; base: string };
type Row = { label: string; value: string; strong?: boolean };

// Colours only this page uses.
const extra = {
  light: { blurb: '#7C7791', soft: '#F3EDFF', stripe: '#F7F3FF', onSoft: '#6534DC', iconBack: '#FFFFFF', fade: '#FFFFFF' },
  dark: { blurb: '#B7AFC8', soft: '#302442', stripe: '#2C2239', onSoft: '#B894F6', iconBack: '#211B27', fade: '#2A202F' },
};
const tools = [
  { id: 'price', label: 'Property Price', blurb: 'Calculate the total selling price of your property.', icon: 'circle-multiple-outline', tint: '#EFE7FF', tintDark: '#3D2749', color: '#6534DC' },
  { id: 'area', label: 'Land Area', blurb: 'Convert land area between acres, sq ft, sq yd, sq m and hectares.', icon: 'ruler', tint: '#FDE7F5', tintDark: '#49273B', color: '#C02B9E' },
  { id: 'selling', label: 'Selling Cost', blurb: 'Estimate your selling expenses and what you take home.', icon: 'receipt-text-outline', tint: '#E4F0FE', tintDark: '#263A4A', color: '#2F7BD6' },
  { id: 'profit', label: 'Profit & ROI', blurb: 'Calculate your profit or loss on sale and the return on what you invested.', icon: 'trending-up', tint: '#E3F7EE', tintDark: '#233E34', color: '#1E9467' },
  { id: 'commission', label: 'Commission', blurb: 'Calculate the agent commission on a sale.', icon: 'percent-outline', tint: '#FFF0E0', tintDark: '#443222', color: '#D2731E' },
  { id: 'appreciation', label: 'Price Appreciation', blurb: 'See how much a property has grown, or what it could grow to.', icon: 'chart-timeline-variant', tint: '#F1E8FF', tintDark: '#412849', color: '#8A2FD0' },
] as const;

const unitOptions = areaUnits.map(u => ({ value: u.id, label: u.label }));
const unitShort = (id: AreaUnitId) => areaUnits.find(u => u.id === id)!.short;
const unitSingular: Record<AreaUnitId, string> = { sqft: 'sq. ft', sqyd: 'sq. yard', sqm: 'sq. metre', acre: 'acre', hectare: 'hectare' };

// Reads a number field: the number, null when blank, or a message to show under the field.
function read(text: string, label: string, options: { required?: boolean; positive?: boolean } = {}): { value: number | null; error: string } {
  const parsed = parseNumber(text);
  if ('error' in parsed) return { value: null, error: parsed.error };
  if ('empty' in parsed) return { value: null, error: options.required ? `Enter ${label.toLowerCase()}.` : '' };
  if (options.positive && parsed.value <= 0) return { value: null, error: `${label} must be greater than zero.` };
  return { value: parsed.value, error: '' };
}

export default function CalculatorScreen({ userId, theme, language }: Props) {
  const c = palettes[theme], x = extra[theme];
  const [, setLoaded] = useState('');
  useEffect(() => { void loadTranslations(language).then(() => setLoaded(language)); }, [language]);
  const t = (text: string) => translateText(text, language) ?? text;
  const [tool, setTool] = useKept(`${userId}:calc`, 'price');
  const open = tools.find(item => item.id === tool)!;
  const ui: Ui = { theme, t, base: `${userId}:calc:${tool}:` };
  const Form = { price: Price, area: Area, selling: Selling, profit: Profit, commission: Commission, appreciation: Appreciation }[open.id];
  // As on the web page, moving to another tool starts it afresh.
  function choose(id: typeof tool) { if (id !== tool) { forget(ui.base); setTool(id); } }

  return <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={[s.page, { backgroundImage: c.page, backgroundColor: c.pageColor }]} contentContainerStyle={s.content}>
    <PageHeading title={t('Seller Calculator')} theme={theme} />
    <View style={s.tiles}>{tools.map(item => {
      const on = item.id === tool;
      return <View key={item.id} style={s.tileCell}><Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => choose(item.id)}
        style={[s.tile, { borderColor: c.line, boxShadow: on ? '0 16px 28px -14px rgba(214,58,189,0.85)' : c.shadow, backgroundColor: on ? '#6534DC' : x.fade, backgroundImage: on ? 'linear-gradient(135deg, #6534DC, #D63ABD)' : `linear-gradient(160deg, ${theme === 'dark' ? item.tintDark : item.tint}, ${x.fade} 75%)` }]}>
        <View style={[s.tileIcon, { backgroundColor: on ? 'rgba(255,255,255,0.25)' : x.iconBack }]}><MaterialCommunityIcons name={item.icon as ComponentProps<typeof MaterialCommunityIcons>['name']} size={18} color={on ? '#FFFFFF' : item.color} /></View>
        <Text style={[s.tileText, { color: on ? '#FFFFFF' : c.ink }]}>{t(item.label)}</Text>
      </Pressable></View>;
    })}</View>
    <Text style={[s.blurb, { color: x.blurb }]}>✨  {t(open.blurb)}</Text>
    <View style={[s.card, { backgroundColor: c.card, borderColor: c.line, boxShadow: c.shadow }]}>
      <View style={s.h2Row}><View style={[s.h2Dot, { backgroundImage: c.fill, backgroundColor: c.violet }]} /><Text style={[s.h2, { color: c.ink }]}>{t(open.id === 'area' ? 'Land Details' : 'Property Details')}</Text></View>
      <Form key={open.id} {...ui} />
    </View>
  </ScrollView>;
}

function NumberField({ ui, label, value, onChange, error, suffix }: { ui: Ui; label: string; value: string; onChange: (text: string) => void; error?: string; suffix?: string }) {
  const x = inputColors[ui.theme];
  return <View style={s.field}>
    <Text style={[s.fieldLabel, { color: x.field }]}>{ui.t(label)}{suffix ? ` (${suffix})` : ''}</Text>
    <TextInput accessibilityLabel={label} keyboardType="decimal-pad" value={value} onChangeText={onChange} placeholder="0" placeholderTextColor={x.icon} style={[s.input, { backgroundColor: x.input, borderColor: error ? '#B3261E' : x.line, color: x.text }]} />
    {!!error && <Text accessibilityRole="alert" style={s.error}>{ui.t(error)}</Text>}
  </View>;
}
function Choice({ ui, label, options, value, onChange }: { ui: Ui; label: string; options: { value: string; label: string }[]; value: string; onChange: (next: string) => void }) {
  return <Select label={ui.t(label)} theme={ui.theme} radius={14} value={value} options={options.map(o => ({ value: o.value, label: ui.t(o.label) }))} onChange={onChange} />;
}
function SoftButton({ ui, label, onPress }: { ui: Ui; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[s.soft, { backgroundColor: extra[ui.theme].soft }]}><Text style={[s.softText, { color: extra[ui.theme].onSoft }]}>{ui.t(label)}</Text></Pressable>;
}
function Actions({ ui, label, onCalculate, onReset }: { ui: Ui; label: string; onCalculate?: () => void; onReset: () => void }) {
  return <>
    {onCalculate && <Pressable accessibilityRole="button" onPress={onCalculate} style={s.primary}><Text style={s.primaryText}>{ui.t(label)}</Text></Pressable>}
    <Pressable accessibilityRole="button" onPress={onReset} style={s.reset}><Text style={[s.resetText, { color: extra[ui.theme].onSoft }]}>{ui.t('Reset')}</Text></Pressable>
  </>;
}
// The result bar, then the working in a small table, then a copy button.
function Result({ ui, label, value, tone, rows, summary }: { ui: Ui; label: string; value: string; tone?: 'gain' | 'loss'; rows?: Row[]; summary: string }) {
  const c = palettes[ui.theme];
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      // An app build made before the clipboard module was added offers the share sheet instead.
      if (!requireOptionalNativeModule('ExpoClipboard')) { await Share.share({ message: summary }); return; }
      const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
      await Clipboard.setStringAsync(summary); setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* Clipboard is not available here. */ }
  }
  return <>
    <View accessibilityLiveRegion="polite" style={[s.result, tone === 'loss' ? { backgroundColor: '#B3261E', backgroundImage: 'linear-gradient(115deg, #E2466B, #B3261E)' } : { backgroundColor: '#6534DC', backgroundImage: 'linear-gradient(115deg, #6534DC, #D63ABD)' }]}>
      <View style={s.bubbleLarge} /><View style={s.bubbleSmall} />
      <Text style={s.resultLabel}>{ui.t(label)}</Text><Text style={s.resultValue}>{value}</Text>
    </View>
    {!!rows?.length && <View style={[s.details, { backgroundColor: c.card, boxShadow: `0 0 0 1px ${c.line}` }]}>{rows.map((r, i) => <View key={r.label} style={[s.detailRow, i % 2 === 0 && { backgroundColor: extra[ui.theme].stripe }]}>
      <Text style={[s.detailText, { color: r.strong ? c.violet : c.ink }, r.strong && s.strong]}>{ui.t(r.label)}</Text><Text style={[s.detailText, s.detailValue, { color: r.strong ? c.violet : c.ink }, r.strong && s.strong]}>{r.value}</Text>
    </View>)}</View>}
    <SoftButton ui={ui} label={copied ? 'Copied' : 'Copy result'} onPress={() => void copy()} />
  </>;
}

// ---- Property price ----------------------------------------------------------------------------------------------
const propertyTypes = ['Residential Plot', 'Agricultural Land', 'Commercial Plot', 'Flat / Apartment', 'Independent House / Villa'];
function Price(ui: Ui) {
  const blank = { type: propertyTypes[0], area: '', unit: 'sqyd' as AreaUnitId, rate: '' };
  const [f, setF] = useKept(ui.base + 'f', blank);
  const [errors, setErrors] = useKept<Record<string, string>>(ui.base + 'errors', {});
  const [out, setOut] = useKept<{ total: number; area: number; rate: number; type: string; unit: AreaUnitId } | null>(ui.base + 'out', null);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setOut(null); };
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
    <Choice ui={ui} label="Property type" value={f.type} onChange={type => set({ type })} options={propertyTypes.map(v => ({ value: v, label: v }))} />
    <NumberField ui={ui} label={land ? 'Land area' : 'Area'} value={f.area} onChange={area => set({ area })} error={errors.area} />
    <Choice ui={ui} label="Unit" value={f.unit} onChange={unit => set({ unit: unit as AreaUnitId })} options={unitOptions} />
    <NumberField ui={ui} label={`Selling price per ${u}`} suffix="INR" value={f.rate} onChange={rate => set({ rate })} error={errors.rate} />
    <Actions ui={ui} label="Calculate Property Price" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {out && <Result ui={ui} label="Total Selling Price" value={formatInr(out.total)} summary={`Property price calculation\n${out.type}: ${formatNumber(out.area, 6)} ${unitShort(out.unit)} × ${formatInr(out.rate)} per ${unitSingular[out.unit]} = ${formatInr(out.total)}\nArithmetic on the numbers entered, not a market valuation.`}
      rows={[{ label: 'Property type', value: out.type }, { label: 'Area', value: `${formatNumber(out.area, 6)} ${unitShort(out.unit)}` }, { label: `Price per ${unitSingular[out.unit]}`, value: formatInr(out.rate) }, { label: 'Total selling price', value: formatInr(out.total), strong: true }]} />}
  </>;
}

// ---- Land area ---------------------------------------------------------------------------------------------------
function Area(ui: Ui) {
  const blank = { value: '', from: 'sqft' as AreaUnitId, to: 'sqyd' as AreaUnitId };
  const [f, setF] = useKept(ui.base + 'f', blank);
  const parsed = read(f.value, 'Land area'), out = parsed.value === null ? null : convertArea(parsed.value, f.from, f.to);
  const fmt = (v: number) => formatNumber(v, 6);
  return <>
    <NumberField ui={ui} label="Land area" value={f.value} onChange={value => setF({ ...f, value })} error={parsed.error} />
    <Choice ui={ui} label="From" value={f.from} onChange={from => setF({ ...f, from: from as AreaUnitId })} options={unitOptions} />
    <Choice ui={ui} label="Convert to" value={f.to} onChange={to => setF({ ...f, to: to as AreaUnitId })} options={unitOptions} />
    <Actions ui={ui} label="Convert Area" onReset={() => setF(blank)} />
    {out !== null && <Result ui={ui} label="Converted Area" value={`${fmt(out)} ${unitShort(f.to)}`} summary={`${fmt(parsed.value!)} ${unitShort(f.from)} = ${fmt(out)} ${unitShort(f.to)}`}
      rows={areaUnits.filter(u => u.id !== f.from && u.id !== f.to).map(u => ({ label: u.label, value: `${fmt(convertArea(parsed.value!, f.from, u.id))} ${u.short}` }))} />}
  </>;
}

// ---- Selling cost ------------------------------------------------------------------------------------------------
type CostRow = { label: string; mode: 'amount' | 'percent'; value: string };
const costStarter = (): CostRow[] => [{ label: 'Brokerage', mode: 'percent', value: '' }, { label: 'Legal / documentation', mode: 'amount', value: '' }, { label: 'Registration and other charges', mode: 'amount', value: '' }];
function Selling(ui: Ui) {
  const blank = () => ({ price: '', loan: '', rows: costStarter() });
  const [f, setF] = useKept(ui.base + 'f', blank());
  const [errors, setErrors] = useKept<Record<string, string>>(ui.base + 'errors', {});
  const [out, setOut] = useKept<ReturnType<typeof computeSelling> | null>(ui.base + 'out', null);
  const setRow = (i: number, patch: Partial<CostRow>) => { setF({ ...f, rows: f.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }); setOut(null); };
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
  return <>
    <NumberField ui={ui} label="Expected sale price" suffix="INR" value={f.price} onChange={price => { setF({ ...f, price }); setOut(null); }} error={errors.price} />
    {f.rows.map((r, i) => <View key={i} style={s.pair}>
      <NumberField ui={ui} label={r.label} suffix={r.mode === 'amount' ? 'INR' : '% of sale price'} value={r.value} onChange={value => setRow(i, { value })} error={errors[`row${i}`]} />
      <Choice ui={ui} label="Type" value={r.mode} onChange={mode => setRow(i, { mode: mode as 'amount' | 'percent' })} options={[{ value: 'amount', label: 'Amount' }, { value: 'percent', label: '% of price' }]} />
    </View>)}
    <SoftButton ui={ui} label="+ Add another cost" onPress={() => setF({ ...f, rows: [...f.rows, { label: `Other cost ${f.rows.length - 2}`, mode: 'amount', value: '' }] })} />
    <NumberField ui={ui} label="Outstanding loan to repay (optional)" suffix="INR" value={f.loan} onChange={loan => { setF({ ...f, loan }); setOut(null); }} error={errors.loan} />
    <Actions ui={ui} label="Calculate Selling Cost" onCalculate={calculate} onReset={() => { setF(blank()); setErrors({}); setOut(null); }} />
    {ok && <Result ui={ui} label={ok.partial ? 'Net Proceeds (partial)' : 'Net Proceeds'} value={formatInr(ok.netProceeds)} summary={summary}
      rows={[{ label: 'Expected sale price', value: formatInr(ok.price) }, ...ok.lines.map(l => ({ label: l.label, value: l.amount === null ? 'not entered' : formatInr(l.amount) })), { label: 'Total selling costs', value: formatInr(ok.costs), strong: true }, ...(ok.loanEntered ? [{ label: 'Outstanding loan', value: formatInr(ok.loan) }, { label: 'Cash in hand after the loan', value: formatInr(ok.cashInHand), strong: true }] : [])]} />}
  </>;
}

// ---- Profit & ROI ------------------------------------------------------------------------------------------------
function Profit(ui: Ui) {
  const blank = { purchase: '', purchaseCosts: '', improvements: '', selling: '', sellingCosts: '', years: '' };
  const [f, setF] = useKept(ui.base + 'f', blank);
  const [errors, setErrors] = useKept<Record<string, string>>(ui.base + 'errors', {});
  const [out, setOut] = useKept<ReturnType<typeof computeProfit> | null>(ui.base + 'out', null);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setOut(null); };
  function calculate() {
    const a = read(f.purchase, 'Purchase price', { required: true, positive: true }), b = read(f.purchaseCosts, 'Purchase costs'), c = read(f.improvements, 'Improvement costs'), d = read(f.selling, 'Selling price', { required: true }), e = read(f.sellingCosts, 'Selling costs'), y = read(f.years, 'Years held', { positive: true });
    setErrors({ purchase: a.error, purchaseCosts: b.error, improvements: c.error, selling: d.error, sellingCosts: e.error, years: y.error });
    if ([a, b, c, d, e, y].some(v => v.error) || a.value === null || d.value === null) { setOut(null); return; }
    const res = computeProfit({ purchasePrice: a.value, purchaseCosts: b.value ?? 0, improvements: c.value ?? 0, sellingPrice: d.value, sellingCosts: e.value ?? 0, years: y.value });
    if ('error' in res) { setErrors({ years: res.error }); setOut(null); return; }
    setOut(res);
  }
  const ok = out && !('error' in out) ? out : null;
  const word = ok && ok.profit < 0 ? 'Loss' : 'Profit', money = ok ? `${ok.profit < 0 ? '−' : ''}${formatInr(Math.abs(ok.profit))}` : '';
  const summary = ok ? [`${word} and ROI estimate`, `Total invested: ${formatInr(ok.invested)}`, `Net sale amount: ${formatInr(ok.netSale)}`, `${word}: ${money}`, `ROI: ${formatPercent(ok.returnPct)}`, ...(ok.annualPct !== null ? [`Return per year over ${ok.years} years: ${formatPercent(ok.annualPct)}`] : []), 'Excludes income tax and capital-gains tax. An estimate only.'].join('\n') : '';
  const field = (label: string, key: keyof typeof f, suffix?: string) => <NumberField ui={ui} label={label} suffix={suffix} value={f[key]} onChange={v => set({ [key]: v })} error={errors[key]} />;
  return <>
    {field('Purchase price', 'purchase', 'INR')}
    {field('Purchase costs (duty, registration, brokerage)', 'purchaseCosts', 'INR')}
    {field('Improvement and holding costs', 'improvements', 'INR')}
    {field('Selling price', 'selling', 'INR')}
    {field('Selling costs', 'sellingCosts', 'INR')}
    {field('Years held (optional)', 'years')}
    <Actions ui={ui} label="Calculate Profit & ROI" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {ok && <Result ui={ui} label={word} value={money} tone={ok.profit < 0 ? 'loss' : 'gain'} summary={summary}
      rows={[{ label: 'Total invested', value: formatInr(ok.invested) }, { label: 'Net sale amount', value: formatInr(ok.netSale) }, { label: word, value: money, strong: true }, { label: 'ROI', value: formatPercent(ok.returnPct), strong: true }, ...(ok.annualPct !== null ? [{ label: `Return per year (${ok.years} years)`, value: formatPercent(ok.annualPct) }] : [])]} />}
  </>;
}

// ---- Commission --------------------------------------------------------------------------------------------------
function Commission(ui: Ui) {
  const blank = { price: '', rate: '' };
  const [f, setF] = useKept(ui.base + 'f', blank);
  const [errors, setErrors] = useKept<Record<string, string>>(ui.base + 'errors', {});
  const [out, setOut] = useKept<ReturnType<typeof computeCommission> | null>(ui.base + 'out', null);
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
    <NumberField ui={ui} label="Sale price" suffix="INR" value={f.price} onChange={price => { setF({ ...f, price }); setOut(null); }} error={errors.price} />
    <NumberField ui={ui} label="Commission rate" suffix="%" value={f.rate} onChange={rate => { setF({ ...f, rate }); setOut(null); }} error={errors.rate} />
    <Actions ui={ui} label="Calculate Commission" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {ok && <Result ui={ui} label="Commission Amount" value={formatInr(ok.commission)} summary={`Commission estimate\nSale price: ${formatInr(ok.price)}\nCommission at ${formatPercent(ok.ratePct)}: ${formatInr(ok.commission)}\nAmount after commission: ${formatInr(ok.afterCommission)}\nTaxes on the commission are not included.`}
      rows={[{ label: 'Sale price', value: formatInr(ok.price) }, { label: `Commission at ${formatPercent(ok.ratePct)}`, value: formatInr(ok.commission) }, { label: 'Amount after commission', value: formatInr(ok.afterCommission), strong: true }]} />}
  </>;
}

// ---- Price appreciation ------------------------------------------------------------------------------------------
function Appreciation(ui: Ui) {
  const c = palettes[ui.theme];
  const blank = { mode: 'past', cost: '', value: '', years: '', rate: '' };
  const [f, setF] = useKept(ui.base + 'f', blank);
  const [errors, setErrors] = useKept<Record<string, string>>(ui.base + 'errors', {});
  const [out, setOut] = useKept<{ past?: ReturnType<typeof computeAppreciation>; future?: ReturnType<typeof computeFutureValue> } | null>(ui.base + 'out', null);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setOut(null); };
  function calculate() {
    const years = read(f.years, 'Years', { required: true, positive: true });
    if (f.mode === 'past') {
      const cost = read(f.cost, 'Purchase price', { required: true, positive: true }), v = read(f.value, 'Current value', { required: true });
      setErrors({ cost: cost.error, value: v.error, years: years.error });
      if (cost.error || v.error || years.error || cost.value === null || v.value === null || years.value === null) { setOut(null); return; }
      const res = computeAppreciation(cost.value, v.value, years.value);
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
  const field = (label: string, key: 'cost' | 'value' | 'rate' | 'years', suffix?: string) => <NumberField ui={ui} label={label} suffix={suffix} value={f[key]} onChange={v => set({ [key]: v })} error={errors[key]} />;
  return <>
    <View style={[s.modes, { backgroundColor: extra[ui.theme].soft }]}>{[['past', 'Past appreciation'], ['future', 'Future value']].map(([value, label]) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: f.mode === value }} onPress={() => set({ mode: value })} style={[s.mode, f.mode === value && { backgroundColor: '#6534DC' }]}>
      <Text style={[s.modeText, { color: f.mode === value ? '#FFFFFF' : c.ink }]}>{ui.t(label)}</Text>
    </Pressable>)}</View>
    {f.mode === 'past' ? <>{field('Purchase price', 'cost', 'INR')}{field('Current value', 'value', 'INR')}</> : <>{field('Current value', 'value', 'INR')}{field('Growth rate you assume', 'rate', '% a year')}</>}
    {field(f.mode === 'past' ? 'Years held' : 'Years ahead', 'years')}
    <Actions ui={ui} label="Calculate Appreciation" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {past && <Result ui={ui} label="Total Appreciation" value={`${past.gain < 0 ? '−' : ''}${formatInr(Math.abs(past.gain))}`} tone={past.gain < 0 ? 'loss' : 'gain'} summary={`Price appreciation\nPurchase price: ${formatInr(past.cost)}\nCurrent value: ${formatInr(past.value)}\nChange: ${formatInr(past.gain)} (${formatPercent(past.totalPct)}) over ${past.years} years${past.annualPct !== null ? `\nPer year: ${formatPercent(past.annualPct)}` : ''}`}
      rows={[{ label: 'Purchase price', value: formatInr(past.cost) }, { label: 'Current value', value: formatInr(past.value) }, { label: 'Total change', value: formatPercent(past.totalPct), strong: true }, ...(past.annualPct !== null ? [{ label: `Per year over ${past.years} years`, value: formatPercent(past.annualPct), strong: true }] : [])]} />}
    {future && <Result ui={ui} label="Estimated Future Value" value={formatInr(future.future)} summary={`Future value at an assumed growth rate\nCurrent value: ${formatInr(future.value)}\nAssumed growth: ${formatPercent(future.ratePct)} a year for ${future.years} years\nEstimated value: ${formatInr(future.future)}\nThe growth rate is your own assumption, not a forecast.`}
      rows={[{ label: 'Current value', value: formatInr(future.value) }, { label: 'Assumed growth', value: `${formatPercent(future.ratePct)} a year` }, { label: 'Estimated change', value: formatInr(future.gain), strong: true }]} />}
    {future && <Text style={[s.foot, { color: extra[ui.theme].blurb }]}>{ui.t('The growth rate is your own assumption, not a forecast.')}</Text>}
  </>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 90 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 12 },
  tileCell: { width: '33.333%', paddingHorizontal: 6 },
  tile: { flex: 1, minHeight: 84, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 4, borderWidth: 1, borderRadius: 18 },
  tileIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: font, fontSize: 11.84, fontWeight: '700', textAlign: 'center' },
  blurb: { fontFamily: font, fontSize: 14.4, lineHeight: 24, marginTop: 14, marginBottom: 10, marginHorizontal: 2 },
  card: { borderWidth: 1, borderRadius: 26, padding: 22, gap: 12 },
  h2Row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 4 },
  h2Dot: { width: 10, height: 10, borderRadius: 5, boxShadow: '0 0 0 4px rgba(101,52,220,0.14)' },
  h2: { fontFamily: font, fontSize: 17.6, fontWeight: '800' },
  field: { gap: 6 },
  fieldLabel: { fontFamily: font, fontSize: 14, fontWeight: '500' },
  input: { fontFamily: font, fontSize: 16, minHeight: 44, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderRadius: 14 },
  error: { fontFamily: font, fontSize: 13, color: '#B3261E' },
  pair: { gap: 8 },
  primary: { minHeight: 52, marginTop: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: '#6534DC', backgroundImage: 'linear-gradient(90deg, #6534DC, #C026B4)' },
  primaryText: { fontFamily: font, fontSize: 16.32, fontWeight: '700', color: '#FFFFFF' },
  reset: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 14 },
  resetText: { fontFamily: font, fontSize: 14, fontWeight: '600' },
  soft: { alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999 },
  softText: { fontFamily: font, fontSize: 13.6, fontWeight: '600' },
  result: { paddingVertical: 18, paddingHorizontal: 20, gap: 4, borderRadius: 22, overflow: 'hidden', boxShadow: '0 16px 30px -16px rgba(214,58,189,0.8)' },
  bubbleLarge: { position: 'absolute', right: -30, top: -60, width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(255,255,255,0.14)' },
  bubbleSmall: { position: 'absolute', right: 90, bottom: -40, width: 70, height: 70, borderRadius: 35, backgroundColor: 'rgba(255,255,255,0.14)' },
  resultLabel: { fontFamily: font, fontSize: 13.6, fontWeight: '600', color: '#FFFFFF', opacity: 0.9, letterSpacing: 0.3 },
  resultValue: { fontFamily: font, fontSize: 27.2, fontWeight: '900', color: '#FFFFFF' },
  details: { padding: 6, borderRadius: 18 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12 },
  detailText: { fontFamily: font, fontSize: 14.4, flexShrink: 1 },
  detailValue: { textAlign: 'right' },
  strong: { fontWeight: '700' },
  modes: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12 },
  mode: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  modeText: { fontFamily: font, fontSize: 14, fontWeight: '600' },
  foot: { fontFamily: font, fontSize: 12.8, textAlign: 'center' },
});
