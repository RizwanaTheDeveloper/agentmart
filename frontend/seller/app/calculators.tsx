'use client';
import { useState, type ReactNode } from 'react';
import { Coins, Percent, ReceiptText, Ruler, TrendingUp, TrendingUpDown } from 'lucide-react';
import './calculators.css';
import { areaUnits, computeAppreciation, computeCommission, computeFutureValue, computeProfit, computeSelling, convertArea, formatInr, formatNumber, formatPercent, parseNumber, totalFromRate, type AreaUnitId, type SellingCharge } from '../../shared/calculators-math';

// Seller Calculator: six tools that run in the browser. The arithmetic is shared with the Buyer app (shared/calculators-math.ts).
// Nothing typed here is saved or sent anywhere. Results are estimates, not valuations, offers or tax advice.

// Reads a number field: the number, null when blank, or a message to show under the field.
function read(text: string, label: string, options: { required?: boolean; positive?: boolean } = {}): { value: number | null; error: string } {
  const parsed = parseNumber(text);
  if ('error' in parsed) return { value: null, error: parsed.error };
  if ('empty' in parsed) return { value: null, error: options.required ? `Enter ${label.toLowerCase()}.` : '' };
  if (options.positive && parsed.value <= 0) return { value: null, error: `${label} must be greater than zero.` };
  return { value: parsed.value, error: '' };
}

function NumberField({ label, value, onChange, error, suffix }: { label: string; value: string; onChange: (text: string) => void; error?: string; suffix?: string }) {
  return <label className="field"><span>{label}{suffix ? ` (${suffix})` : ''}</span><input aria-label={label} inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} placeholder="0" aria-invalid={!!error} />{error && <small className="error" role="alert">{error}</small>}</label>;
}
function Choice({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (next: string) => void }) {
  return <label className="field"><span>{label}</span><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}
function Modes<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (next: T) => void }) {
  return <div className="sc-modes" role="group">{options.map(o => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>;
}

const unitOptions = areaUnits.map(u => ({ value: u.id, label: u.label }));
const unitShort = (id: AreaUnitId) => areaUnits.find(u => u.id === id)!.short;
const unitSingular: Record<AreaUnitId, string> = { sqft: 'sq. ft', sqyd: 'sq. yard', sqm: 'sq. metre', acre: 'acre', hectare: 'hectare' };

type Row = { label: string; value: string; strong?: boolean };
// The result bar (label left, big value right), then the working in a small table, then a copy button.
function Result({ label, value, tone, rows, summary }: { label: string; value: string; tone?: 'gain' | 'loss'; rows?: Row[]; summary: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() { try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* Clipboard is not available here. */ } }
  return <>
    <div className={`sc-result ${tone || ''}`} aria-live="polite"><span>{label}</span><strong>{value}</strong></div>
    {!!rows?.length && <div className="sc-details">{rows.map(r => <div key={r.label} className={r.strong ? 'strong' : ''}><span>{r.label}</span><span>{r.value}</span></div>)}</div>}
    <button type="button" className="sc-copy" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy result'}</button>
  </>;
}
function Actions({ label, onCalculate, onReset }: { label: string; onCalculate?: () => void; onReset: () => void }) {
  return <>{onCalculate && <button type="button" className="sc-primary" onClick={onCalculate}>{label}</button>}<button type="button" className="sc-reset" onClick={onReset}>Reset</button></>;
}

// ---- Property price ----------------------------------------------------------------------------------------------
const propertyTypes = ['Residential Plot', 'Agricultural Land', 'Commercial Plot', 'Flat / Apartment', 'Independent House / Villa'];
function Price() {
  const blank = { type: propertyTypes[0], area: '', unit: 'sqyd' as AreaUnitId, rate: '' };
  const [f, setF] = useState(blank), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<{ total: number; area: number; rate: number; type: string; unit: AreaUnitId } | null>(null);
  const set = (patch: Partial<typeof f>) => { setF(c => ({ ...c, ...patch })); setOut(null); };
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
    <Choice label="Property type" value={f.type} onChange={type => set({ type })} options={propertyTypes.map(t => ({ value: t, label: t }))} />
    <div className="sc-pair"><NumberField label={land ? 'Land area' : 'Area'} value={f.area} onChange={area => set({ area })} error={errors.area} /><Choice label="Unit" value={f.unit} onChange={unit => set({ unit: unit as AreaUnitId })} options={unitOptions} /></div>
    <NumberField label={`Selling price per ${u}`} suffix="INR" value={f.rate} onChange={rate => set({ rate })} error={errors.rate} />
    <Actions label="Calculate Property Price" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {out && <Result label="Total Selling Price" value={formatInr(out.total)} summary={`Property price calculation\n${out.type}: ${formatNumber(out.area, 6)} ${unitShort(out.unit)} × ${formatInr(out.rate)} per ${unitSingular[out.unit]} = ${formatInr(out.total)}\nArithmetic on the numbers entered, not a market valuation.`}
      rows={[{ label: 'Property type', value: out.type }, { label: 'Area', value: `${formatNumber(out.area, 6)} ${unitShort(out.unit)}` }, { label: `Price per ${unitSingular[out.unit]}`, value: formatInr(out.rate) }, { label: 'Total selling price', value: formatInr(out.total), strong: true }]} />}
  </>;
}

// ---- Land area ---------------------------------------------------------------------------------------------------
function Area() {
  const blank = { value: '', from: 'sqft' as AreaUnitId, to: 'sqyd' as AreaUnitId };
  const [f, setF] = useState(blank), [shown, setShown] = useState(false);
  const parsed = read(f.value, 'Land area', { required: shown }), out = parsed.value === null ? null : convertArea(parsed.value, f.from, f.to);
  const fmt = (v: number) => formatNumber(v, 6);
  return <>
    <div className="sc-pair"><NumberField label="Land area" value={f.value} onChange={value => { setF({ ...f, value }); setShown(false); }} error={parsed.error} /><Choice label="From" value={f.from} onChange={from => setF({ ...f, from: from as AreaUnitId })} options={unitOptions} /></div>
    <Choice label="Convert to" value={f.to} onChange={to => setF({ ...f, to: to as AreaUnitId })} options={unitOptions} />
    <Actions label="Convert Area" onReset={() => { setF(blank); setShown(false); }} />
    {out !== null && <Result label="Converted Area" value={`${fmt(out)} ${unitShort(f.to)}`} summary={`${fmt(parsed.value!)} ${unitShort(f.from)} = ${fmt(out)} ${unitShort(f.to)}`}
      rows={areaUnits.filter(u => u.id !== f.from && u.id !== f.to).map(u => ({ label: u.label, value: `${fmt(convertArea(parsed.value!, f.from, u.id))} ${u.short}` }))} />}
  </>;
}

// ---- Selling cost ------------------------------------------------------------------------------------------------
type CostRow = { label: string; mode: 'amount' | 'percent'; value: string };
const costStarter = (): CostRow[] => [{ label: 'Brokerage', mode: 'percent', value: '' }, { label: 'Legal / documentation', mode: 'amount', value: '' }, { label: 'Registration and other charges', mode: 'amount', value: '' }];
function Selling() {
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
  return <>
    <NumberField label="Expected sale price" suffix="INR" value={f.price} onChange={price => { setF({ ...f, price }); setOut(null); }} error={errors.price} />
    {f.rows.map((r, i) => <div key={i} className="sc-pair">
      <NumberField label={r.label} suffix={r.mode === 'amount' ? 'INR' : '% of sale price'} value={r.value} onChange={value => setRow(i, { value })} error={errors[`row${i}`]} />
      <Choice label="Type" value={r.mode} onChange={mode => setRow(i, { mode: mode as 'amount' | 'percent' })} options={[{ value: 'amount', label: 'Amount' }, { value: 'percent', label: '% of price' }]} />
    </div>)}
    <button type="button" className="sc-copy" onClick={() => setF(c => ({ ...c, rows: [...c.rows, { label: `Other cost ${c.rows.length - 2}`, mode: 'amount', value: '' }] }))}>+ Add another cost</button>
    <NumberField label="Outstanding loan to repay (optional)" suffix="INR" value={f.loan} onChange={loan => { setF({ ...f, loan }); setOut(null); }} error={errors.loan} />
    <Actions label="Calculate Selling Cost" onCalculate={calculate} onReset={() => { setF({ ...blank, rows: costStarter() }); setErrors({}); setOut(null); }} />
    {ok && <Result label={ok.partial ? 'Net Proceeds (partial)' : 'Net Proceeds'} value={formatInr(ok.netProceeds)} summary={summary}
      rows={[{ label: 'Expected sale price', value: formatInr(ok.price) }, ...ok.lines.map(l => ({ label: l.label, value: l.amount === null ? 'not entered' : formatInr(l.amount) })), { label: 'Total selling costs', value: formatInr(ok.costs), strong: true }, ...(ok.loanEntered ? [{ label: 'Outstanding loan', value: formatInr(ok.loan) }, { label: 'Cash in hand after the loan', value: formatInr(ok.cashInHand), strong: true }] : [])]} />}
  </>;
}

// ---- Profit & ROI ------------------------------------------------------------------------------------------------
function Profit() {
  const blank = { purchase: '', purchaseCosts: '', improvements: '', selling: '', sellingCosts: '', years: '' };
  const [f, setF] = useState(blank), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<ReturnType<typeof computeProfit> | null>(null);
  const set = (patch: Partial<typeof f>) => { setF(c => ({ ...c, ...patch })); setOut(null); };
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
    <NumberField label="Purchase price" suffix="INR" value={f.purchase} onChange={purchase => set({ purchase })} error={errors.purchase} />
    <div className="sc-pair" style={{ gridTemplateColumns: '1fr 1fr' }}><NumberField label="Purchase costs (duty, registration, brokerage)" suffix="INR" value={f.purchaseCosts} onChange={purchaseCosts => set({ purchaseCosts })} error={errors.purchaseCosts} />
      <NumberField label="Improvement and holding costs" suffix="INR" value={f.improvements} onChange={improvements => set({ improvements })} error={errors.improvements} /></div>
    <div className="sc-pair" style={{ gridTemplateColumns: '1fr 1fr' }}><NumberField label="Selling price" suffix="INR" value={f.selling} onChange={selling => set({ selling })} error={errors.selling} />
      <NumberField label="Selling costs" suffix="INR" value={f.sellingCosts} onChange={sellingCosts => set({ sellingCosts })} error={errors.sellingCosts} /></div>
    <NumberField label="Years held (optional)" value={f.years} onChange={years => set({ years })} error={errors.years} />
    <Actions label="Calculate Profit & ROI" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {ok && <Result label={word} value={money} tone={ok.profit < 0 ? 'loss' : 'gain'} summary={summary}
      rows={[{ label: 'Total invested', value: formatInr(ok.invested) }, { label: 'Net sale amount', value: formatInr(ok.netSale) }, { label: word, value: money, strong: true }, { label: 'ROI', value: formatPercent(ok.returnPct), strong: true }, ...(ok.annualPct !== null ? [{ label: `Return per year (${ok.years} years)`, value: formatPercent(ok.annualPct) }] : [])]} />}
  </>;
}

// ---- Commission --------------------------------------------------------------------------------------------------
function Commission() {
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
    <NumberField label="Sale price" suffix="INR" value={f.price} onChange={price => { setF({ ...f, price }); setOut(null); }} error={errors.price} />
    <NumberField label="Commission rate" suffix="%" value={f.rate} onChange={rate => { setF({ ...f, rate }); setOut(null); }} error={errors.rate} />
    <Actions label="Calculate Commission" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {ok && <Result label="Commission Amount" value={formatInr(ok.commission)} summary={`Commission estimate\nSale price: ${formatInr(ok.price)}\nCommission at ${formatPercent(ok.ratePct)}: ${formatInr(ok.commission)}\nAmount after commission: ${formatInr(ok.afterCommission)}\nTaxes on the commission are not included.`}
      rows={[{ label: 'Sale price', value: formatInr(ok.price) }, { label: `Commission at ${formatPercent(ok.ratePct)}`, value: formatInr(ok.commission) }, { label: 'Amount after commission', value: formatInr(ok.afterCommission), strong: true }]} />}
  </>;
}

// ---- Price appreciation ------------------------------------------------------------------------------------------
function Appreciation() {
  const blank = { mode: 'past', cost: '', value: '', years: '', rate: '' };
  const [f, setF] = useState(blank), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<{ past?: ReturnType<typeof computeAppreciation>; future?: ReturnType<typeof computeFutureValue> } | null>(null);
  const set = (patch: Partial<typeof f>) => { setF(c => ({ ...c, ...patch })); setOut(null); };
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
    <Modes options={[{ value: 'past', label: 'Past appreciation' }, { value: 'future', label: 'Future value' }]} value={f.mode} onChange={mode => set({ mode })} />
    {f.mode === 'past'
      ? <div className="sc-pair" style={{ gridTemplateColumns: '1fr 1fr' }}><NumberField label="Purchase price" suffix="INR" value={f.cost} onChange={cost => set({ cost })} error={errors.cost} /><NumberField label="Current value" suffix="INR" value={f.value} onChange={value => set({ value })} error={errors.value} /></div>
      : <div className="sc-pair" style={{ gridTemplateColumns: '1fr 1fr' }}><NumberField label="Current value" suffix="INR" value={f.value} onChange={value => set({ value })} error={errors.value} /><NumberField label="Growth rate you assume" suffix="% a year" value={f.rate} onChange={rate => set({ rate })} error={errors.rate} /></div>}
    <NumberField label={f.mode === 'past' ? 'Years held' : 'Years ahead'} value={f.years} onChange={years => set({ years })} error={errors.years} />
    <Actions label="Calculate Appreciation" onCalculate={calculate} onReset={() => { setF(blank); setErrors({}); setOut(null); }} />
    {past && <Result label="Total Appreciation" value={`${past.gain < 0 ? '−' : ''}${formatInr(Math.abs(past.gain))}`} tone={past.gain < 0 ? 'loss' : 'gain'} summary={`Price appreciation\nPurchase price: ${formatInr(past.cost)}\nCurrent value: ${formatInr(past.value)}\nChange: ${formatInr(past.gain)} (${formatPercent(past.totalPct)}) over ${past.years} years${past.annualPct !== null ? `\nPer year: ${formatPercent(past.annualPct)}` : ''}`}
      rows={[{ label: 'Purchase price', value: formatInr(past.cost) }, { label: 'Current value', value: formatInr(past.value) }, { label: 'Total change', value: formatPercent(past.totalPct), strong: true }, ...(past.annualPct !== null ? [{ label: `Per year over ${past.years} years`, value: formatPercent(past.annualPct), strong: true }] : [])]} />}
    {future && <Result label="Estimated Future Value" value={formatInr(future.future)} summary={`Future value at an assumed growth rate\nCurrent value: ${formatInr(future.value)}\nAssumed growth: ${formatPercent(future.ratePct)} a year for ${future.years} years\nEstimated value: ${formatInr(future.future)}\nThe growth rate is your own assumption, not a forecast.`}
      rows={[{ label: 'Current value', value: formatInr(future.value) }, { label: 'Assumed growth', value: `${formatPercent(future.ratePct)} a year` }, { label: 'Estimated change', value: formatInr(future.gain), strong: true }]} />}
    {future && <p className="sc-foot" style={{ margin: 0 }}>The growth rate is your own assumption, not a forecast.</p>}
  </>;
}

const tools: { id: string; label: string; blurb: string; icon: ReactNode; form: () => ReactNode }[] = [
  { id: 'price', label: 'Property Price', blurb: 'Calculate the total selling price of your property.', icon: <Coins size={17} />, form: () => <Price /> },
  { id: 'area', label: 'Land Area', blurb: 'Convert land area between acres, sq ft, sq yd, sq m and hectares.', icon: <Ruler size={17} />, form: () => <Area /> },
  { id: 'selling', label: 'Selling Cost', blurb: 'Estimate your selling expenses and what you take home.', icon: <ReceiptText size={17} />, form: () => <Selling /> },
  { id: 'profit', label: 'Profit & ROI', blurb: 'Calculate your profit or loss on sale and the return on what you invested.', icon: <TrendingUp size={17} />, form: () => <Profit /> },
  { id: 'commission', label: 'Commission', blurb: 'Calculate the agent commission on a sale.', icon: <Percent size={17} />, form: () => <Commission /> },
  { id: 'appreciation', label: 'Price Appreciation', blurb: 'See how much a property has grown, or what it could grow to.', icon: <TrendingUpDown size={17} />, form: () => <Appreciation /> },
];

export default function Calculators() {
  const [tool, setTool] = useState('price');
  const open = tools.find(t => t.id === tool)!;
  return <div>
    <div className="page-heading"><div><h1>Seller Calculator</h1></div></div>
    <div className="sc-tiles">{tools.map(t => <button key={t.id} type="button" className="sc-tile" aria-pressed={t.id === tool} onClick={() => setTool(t.id)}>{t.icon}<span>{t.label}</span></button>)}</div>
    <p className="sc-blurb">{open.blurb}</p>
    <section className="sc-card" key={open.id}><h2>{open.id === 'area' ? 'Land Details' : 'Property Details'}</h2>{open.form()}</section>
  </div>;
}
