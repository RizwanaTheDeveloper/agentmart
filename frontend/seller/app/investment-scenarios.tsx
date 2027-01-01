'use client';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Calculator, ChartColumn, ChartLine, CircleArrowDown, CircleArrowUp, TrendingDown, TrendingUp } from 'lucide-react';
import { calculateScenarios } from '../lib/investment';
import { money } from '../lib/model';

const fields = [
  { key: 'price', label: 'Purchase price (INR)', min: 1000, max: 1e12, step: .01 },
  { key: 'acquisition', label: 'Acquisition costs (%)', min: 0, max: 30, step: .01 },
  { key: 'selling', label: 'Sale costs (%)', min: 0, max: 30, step: .01 },
  { key: 'holding', label: 'Annual holding cost (INR)', min: 0, max: 1e8, step: .01 },
  { key: 'monthlyRent', label: 'Monthly rental income (INR)', min: 0, max: 1e8, step: .01 },
  { key: 'inflation', label: 'Inflation assumption (%)', min: 0, max: 20, step: .1 },
  { key: 'years', label: 'Years', min: 1, max: 30, step: 1 },
  { key: 'rate0', label: 'Downside rate (%)', min: -20, max: 40, step: .1 },
  { key: 'rate1', label: 'Moderate rate (%)', min: -20, max: 40, step: .1 },
  { key: 'rate2', label: 'Higher-growth rate (%)', min: -20, max: 40, step: .1 },
] as const;

// Each scenario keeps its own colour in its rate box, its bar and its card.
const looks = [{ tone: 'orange', Icon: TrendingDown }, { tone: 'sky', Icon: ChartLine }, { tone: 'violet', Icon: TrendingUp }];
const fieldClass = (key: string) => key === 'price' ? 'field wide' : key.startsWith('rate') ? `field rate ${looks[Number(key.slice(4))].tone}` : 'field';

// What each box starts with. The seller enters the price; any other box left empty goes back to this value when comparing.
const assumptions: Record<string, string> = { price: '', acquisition: '0', holding: '0', selling: '0', inflation: '0', rate0: '-2', rate1: '5', rate2: '8', monthlyRent: '0', years: '10' };
const wrong = (from: Record<string, string>) => fields.filter(({ key, min, max }) => from[key].trim() === '' || !(Number(from[key]) >= min && Number(from[key]) <= max) || (key === 'years' && !Number.isInteger(Number(from[key])))).map(field => field.key as string);

export default function InvestmentScenarios() {
  const [values, setValues] = useState(assumptions);
  // The comparison shows only after the button is pressed, and only for the values it was made with.
  const [compared, setCompared] = useState<Record<string, string> | null>(null), [tried, setTried] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const invalid = tried ? wrong(values) : [];
  const results = useMemo(() => {
    if (!compared || fields.some(({ key }) => compared[key] !== values[key])) return [];
    const n = (key: string) => Number(compared[key]);
    return calculateScenarios({ price: n('price'), acquisition: n('acquisition'), holding: n('holding'), selling: n('selling'), inflation: n('inflation'), years: n('years'), monthlyRent: n('monthlyRent'), rates: [n('rate0'), n('rate1'), n('rate2')] });
  }, [compared, values]);
  useEffect(() => { if (compared) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [compared]);
  function compare(event: FormEvent) {
    event.preventDefault();
    if (!values.price.trim()) return;
    const filled = Object.fromEntries(fields.map(({ key }) => [key, values[key].trim() || assumptions[key]]));
    setValues(filled);
    if (wrong(filled).length) { setTried(true); return; }
    setTried(false); setCompared(filled);
  }
  const highest = Math.max(0, ...results.map(result => result.gross));
  return <div className="scenario-grid scn">
    <form className="panel padded scn-card" noValidate onSubmit={compare}>
      <div className="scn-head pink"><span><Calculator size={21} /></span><h2>Your investment assumptions</h2></div>
      <div className="scn-fields">{fields.map(field => <label className={fieldClass(field.key)} key={field.key}><span>{field.label}</span><input aria-label={field.label} type="number" required placeholder={field.key === 'price' ? 'e.g. 5000000' : assumptions[field.key]} aria-invalid={invalid.includes(field.key)} min={field.min} max={field.max} step={field.step} value={values[field.key]} onChange={event => setValues({ ...values, [field.key]: event.target.value })} /></label>)}</div>
      {invalid.length > 0 && <p className="error" role="alert">Complete the assumptions within the displayed limits.</p>}
      {values.price.trim() && !results.length ? <button className="btn"><ChartColumn size={18} />Compare the scenarios</button> : null}
    </form>
    {results.length > 0 && <div className="scn-results" ref={resultsRef}>
      <section className="panel padded scn-card">
        <div className="scn-head violet"><span><ChartColumn size={21} /></span><h2>Compare the scenarios</h2></div>
        <div className="scn-bars"><p>Gross exit price</p>{results.map((result, index) => <div key={result.label} className={looks[index].tone}><span>{result.label}</span><b>{money(result.gross)}</b><i aria-hidden="true"><u style={{ width: `${Math.max(result.gross / highest * 100, 1)}%` }} /></i></div>)}</div>
        <p className="footnote">Illustrative outcomes, not forecasts. Nearby landmarks and plot codes do not determine these rates.</p>
      </section>
      {results.map((result, index) => { const { tone, Icon } = looks[index], Arrow = result.profit < 0 ? CircleArrowDown : CircleArrowUp; return <section key={result.label} className={`panel padded scn-card ${tone}`}>
        <div className="scn-head"><span><Icon size={21} /></span><h3>{`${result.label} · ${result.rate}% annually`}</h3></div>
        <div className="scn-net"><span>Net gain / loss before tax</span><b className={result.profit < 0 ? 'loss' : 'gain'}><Arrow size={25} aria-hidden="true" /><em>{money(result.profit)}</em></b></div>
        <div className="fact"><span>Gross exit price</span><b>{money(result.gross)}</b></div>
        <div className="fact"><span>Purchase plus acquisition costs</span><b>{money(result.upfront)}</b></div>
        <div className="fact"><span>Total holding costs</span><b>{money(result.holdingCosts)}</b></div>
        <div className="fact"><span>Total rental income</span><b>{money(result.rent)}</b></div>
        <div className="fact"><span>Selling costs</span><b>{money(result.sellingCosts)}</b></div>
        <div className="fact"><span>Net sale proceeds in today&apos;s money</span><b>{money(result.realNetSale)}</b></div>
      </section>; })}
    </div>}
  </div>;
}
