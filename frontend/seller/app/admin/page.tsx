'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import './admin.css';

type Plan = { id: string; name: string; pricePaise: number; months: number; benefits: string[]; active: boolean; recommended: boolean };
type Buyer = { id: string; name: string; email: string; coins: number | null; subscriptionExpires: number; active: boolean; viewed: number; freeUsed: number };
type Detail = {
  transactions: { id: string; amount: number; balanceAfter: number; note: string; created: number }[];
  subscriptions: { id: string; planName: string; starts: number; expires: number; status: string }[];
  payments: Payment[]; access: { propertyId: string; method: string; coins: number; firstAt: number }[];
};
type Payment = { id: string; email?: string; planName: string; amountPaise: number; status: string; paymentId: string; orderId: string; error: string; created: number };
type Overview = { buyers: number; coins: number; subscribers: number; payments: number; revenuePaise: number; unlockCost: number; access: Record<string, number>; topProperties: { id: string; title: string; buyers: number; coins: number }[] };
type Entry = { id: string; actor: string; action: string; target: string; detail: string; created: number };
type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;
const when = (at: number) => at ? new Date(at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const tabs = ['Overview', 'Buyers', 'Payments', 'Plans', 'Audit log'] as const;

export default function Admin() {
  // The key is held in memory only: closing or reloading the page signs out.
  const [key, setKey] = useState(''), [actor, setActor] = useState(''), [signedIn, setSignedIn] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview'), [error, setError] = useState('');

  const api = useCallback<Api>(async (path, method = 'GET', body) => {
    const response = await fetch(`/api/buyer/admin/${path}`, { method, cache: 'no-store', headers: { 'X-Admin-Key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await response.json().catch(() => ({ error: 'The server did not answer.' }));
    if (!response.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }, [key]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setError('');
    try { await api('overview'); setSignedIn(true); }
    catch (e) { setError((e as Error).message); }
  }

  if (!signedIn) return <main className="admin">
    <form className="panel" onSubmit={signIn}>
      <h1>Plans and coins admin</h1>
      <label>Your name (recorded on every change)<input value={actor} onChange={e => setActor(e.target.value)} required maxLength={80} autoComplete="name" /></label>
      <label>Admin key<input type="password" value={key} onChange={e => setKey(e.target.value)} required autoComplete="current-password" /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <button>Sign in</button>
    </form>
  </main>;

  return <main className="admin">
    <h1>Plans and coins admin</h1>
    <nav>{tabs.map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}<button onClick={() => { setSignedIn(false); setKey(''); }}>Sign out</button></nav>
    {tab === 'Overview' && <OverviewTab api={api} actor={actor} />}
    {tab === 'Buyers' && <BuyersTab api={api} actor={actor} />}
    {tab === 'Payments' && <PaymentsTab api={api} />}
    {tab === 'Plans' && <PlansTab api={api} actor={actor} />}
    {tab === 'Audit log' && <AuditTab api={api} />}
  </main>;
}

function useLoad<T>(api: Api, path: string) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState(''), [round, setRound] = useState(0);
  useEffect(() => {
    let active = true;
    api<T>(path).then(next => { if (active) { setData(next); setError(''); } }).catch(e => { if (active) setError((e as Error).message); });
    return () => { active = false; };
  }, [api, path, round]);
  return { data, error, reload: () => setRound(n => n + 1) };
}
const Status = ({ error, data }: { error: string; data: unknown }) => error ? <p role="alert" className="error">{error}</p> : data ? null : <p>Loading…</p>;

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return <div className="scroll"><table><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>) : <tr><td colSpan={head.length}>Nothing yet.</td></tr>}</tbody></table></div>;
}

function OverviewTab({ api, actor }: { api: Api; actor: string }) {
  const { data, error, reload } = useLoad<Overview>(api, 'overview');
  const [cost, setCost] = useState(''), [message, setMessage] = useState('');
  async function save(event: FormEvent) {
    event.preventDefault();
    try { await api('settings', 'PUT', { actor, unlockCost: Number(cost) }); setCost(''); setMessage('Saved.'); reload(); }
    catch (e) { setMessage((e as Error).message); }
  }
  if (!data) return <Status error={error} data={data} />;
  return <>
    <div className="stats">{[['Buyers with a wallet', data.buyers], ['Active subscribers', data.subscribers], ['Paid orders', data.payments], ['Revenue', rupees(data.revenuePaise)], ['Coins held', data.coins]].map(([label, value]) => <div key={label} className="panel"><strong>{value}</strong><span>{label}</span></div>)}</div>
    <form className="panel row" onSubmit={save}>
      <label>Coins to unlock one property (now {data.unlockCost})<input type="number" min={1} max={10000} value={cost} onChange={e => setCost(e.target.value)} required /></label>
      <button>Save</button>{message && <span role="status">{message}</span>}
    </form>
    <h2>Property access</h2>
    <p>Free views: {data.access.free || 0} · Unlocked with coins: {data.access.coins || 0} · Opened on a plan: {data.access.subscription || 0}</p>
    <Table head={['Property', 'Buyers', 'Coins spent']} rows={data.topProperties.map(p => [p.title, p.buyers, p.coins])} />
  </>;
}

function BuyersTab({ api, actor }: { api: Api; actor: string }) {
  const [search, setSearch] = useState(''), [query, setQuery] = useState(''), [selected, setSelected] = useState<Buyer | null>(null);
  const { data, error, reload } = useLoad<{ buyers: Buyer[]; more: boolean }>(api, `buyers?q=${encodeURIComponent(query)}`);
  return <>
    <form className="row" onSubmit={e => { e.preventDefault(); setQuery(search); }}><input aria-label="Search buyers" placeholder="Name or email" value={search} onChange={e => setSearch(e.target.value)} /><button>Search</button></form>
    <Status error={error} data={data} />
    {data && <Table head={['Buyer', 'Coins', 'Free views used', 'Properties opened', 'Plan', '']} rows={data.buyers.map(b => [
      <span key="b">{b.name}<br /><small>{b.email}</small></span>, b.coins ?? 'Not set up', b.freeUsed, b.viewed,
      b.active ? `Active until ${when(b.subscriptionExpires)}` : b.subscriptionExpires ? 'Expired' : 'None',
      <button key="o" onClick={() => setSelected(b)}>Open</button>,
    ])} />}
    {data?.more && <p>Showing the newest 50. Search to narrow the list.</p>}
    {selected && <BuyerDetail key={selected.id} api={api} actor={actor} buyer={selected} onChange={reload} />}
  </>;
}

function BuyerDetail({ api, actor, buyer, onChange }: { api: Api; actor: string; buyer: Buyer; onChange: () => void }) {
  const { data, error, reload } = useLoad<Detail>(api, `buyers/${buyer.id}`);
  const [amount, setAmount] = useState(''), [reason, setReason] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  // One ID per intended change, so a retry or a double click cannot apply it twice.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  async function adjust(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await api<{ coins: number }>('coins', 'POST', { userId: buyer.id, amount: Number(amount), reason, actor, requestId });
      setMessage(`Done. The balance is now ${result.coins} coins.`); setAmount(''); setReason(''); setRequestId(crypto.randomUUID()); reload(); onChange();
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  }
  const change = (set: (value: string) => void) => (value: string) => { set(value); setRequestId(crypto.randomUUID()); };
  return <section className="panel">
    <h2>{buyer.name} <small>{buyer.email}</small></h2>
    <form className="row" onSubmit={adjust}>
      <label>Coins (use − to debit)<input type="number" value={amount} onChange={e => change(setAmount)(e.target.value)} required /></label>
      <label>Reason<input value={reason} onChange={e => change(setReason)(e.target.value)} required maxLength={200} /></label>
      <button disabled={busy}>Apply</button>
    </form>
    {message && <p role="status">{message}</p>}
    <Status error={error} data={data} />
    {data && <>
      <h3>Subscriptions</h3><Table head={['Plan', 'From', 'To', 'Status']} rows={data.subscriptions.map(s => [s.planName, when(s.starts), when(s.expires), s.status])} />
      <h3>Coin history</h3><Table head={['When', 'Coins', 'Balance', 'Note']} rows={data.transactions.map(x => [when(x.created), x.amount, x.balanceAfter, x.note])} />
      <h3>Payments</h3><Table head={['When', 'Plan', 'Amount', 'Status', 'Order']} rows={data.payments.map(p => [when(p.created), p.planName, rupees(p.amountPaise), p.error ? `${p.status}: ${p.error}` : p.status, p.orderId])} />
      <h3>Properties opened</h3><Table head={['When', 'Property', 'How', 'Coins']} rows={data.access.map(a => [when(a.firstAt), a.propertyId, a.method, a.coins])} />
    </>}
  </section>;
}

function PaymentsTab({ api }: { api: Api }) {
  const { data, error } = useLoad<{ payments: Payment[] }>(api, 'payments');
  return <><Status error={error} data={data} />{data && <Table head={['When', 'Buyer', 'Plan', 'Amount', 'Status', 'Order', 'Payment']} rows={data.payments.map(p => [when(p.created), p.email, p.planName, rupees(p.amountPaise), p.error ? `${p.status}: ${p.error}` : p.status, p.orderId, p.paymentId || '—'])} />}</>;
}

function PlansTab({ api, actor }: { api: Api; actor: string }) {
  const { data, error, reload } = useLoad<{ plans: Plan[] }>(api, 'plans');
  return <><Status error={error} data={data} /><p>Changes apply to new orders. Subscriptions already bought keep their dates.</p>{data?.plans.map(plan => <PlanForm key={JSON.stringify(plan)} api={api} actor={actor} plan={plan} onSaved={reload} />)}</>;
}

function PlanForm({ api, actor, plan, onSaved }: { api: Api; actor: string; plan: Plan; onSaved: () => void }) {
  const [name, setName] = useState(plan.name), [price, setPrice] = useState(String(plan.pricePaise / 100)), [months, setMonths] = useState(String(plan.months));
  const [benefits, setBenefits] = useState(plan.benefits.join('\n')), [active, setActive] = useState(plan.active), [recommended, setRecommended] = useState(plan.recommended);
  const [message, setMessage] = useState('');
  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      await api(`plans/${plan.id}`, 'PUT', { actor, name, pricePaise: Math.round(Number(price) * 100), months: Number(months), benefits: benefits.split('\n'), active, recommended });
      setMessage('Saved.'); onSaved();
    } catch (e) { setMessage((e as Error).message); }
  }
  return <form className="panel" onSubmit={save}>
    <h2>{plan.name}</h2>
    <label>Name<input value={name} onChange={e => setName(e.target.value)} required maxLength={40} /></label>
    <label>Price in ₹<input type="number" min={1} step="0.01" value={price} onChange={e => setPrice(e.target.value)} required /></label>
    <label>Months<input type="number" min={1} max={36} value={months} onChange={e => setMonths(e.target.value)} required /></label>
    <label>Benefits, one per line<textarea rows={4} value={benefits} onChange={e => setBenefits(e.target.value)} required /></label>
    <label className="check"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />On sale</label>
    <label className="check"><input type="checkbox" checked={recommended} onChange={e => setRecommended(e.target.checked)} />Recommended</label>
    <button>Save plan</button>{message && <span role="status">{message}</span>}
  </form>;
}

function AuditTab({ api }: { api: Api }) {
  const { data, error } = useLoad<{ entries: Entry[] }>(api, 'audit');
  return <><Status error={error} data={data} />{data && <Table head={['When', 'By', 'Change', 'On', 'Detail']} rows={data.entries.map(e => [when(e.created), e.actor, e.action, e.target, e.detail])} />}</>;
}
