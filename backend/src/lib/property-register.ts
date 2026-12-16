// India Property Register (indiapropertyregister.com, an independent service, not a government website).
// Used for: RERA checks, government land rates, the land record of a listed plot, and bank auctions.
// It is prepaid: ₹0.40 per successful call, so every answer is cached (see the buyer routes) and the key stays on the server.
// Set INDIAPROPERTYREGISTER_API_KEY on the server to turn it on; without it the app hides these features.
// The API publishes no response schemas, so the readers below accept the field names its documentation shows and a few
// likely alternatives, and keep only the fields the app displays. Records are not proof of title.

export const iprBase = 'https://indiapropertyregister.com/api/v1';
export const iprSite = 'https://indiapropertyregister.com';
// LGD state codes. The app's listings are in Andhra Pradesh and Telangana.
export const iprStates = { ap: 28, ts: 36 } as const;
const iprTelangana = ['hyderabad', 'secunderabad', 'warangal', 'hanamkonda', 'karimnagar', 'nizamabad', 'khammam', 'nalgonda', 'mahbubnagar', 'mahabubnagar', 'adilabad', 'siddipet', 'medak', 'sangareddy', 'rangareddy', 'ranga reddy', 'medchal', 'suryapet', 'mancherial', 'ramagundam', 'kothagudem', 'miryalaguda', 'jagtial', 'vikarabad', 'shamshabad', 'gachibowli', 'kukatpally', 'telangana'];

type Json = Record<string, unknown>;
export type IprFetch = (url: string, init: RequestInit) => Promise<Response>;

export function iprKey() { return (typeof process !== 'undefined' && process.env?.INDIAPROPERTYREGISTER_API_KEY?.trim()) || ''; }

// The state of a listing: a stated state wins, then a known Telangana place; otherwise Andhra Pradesh.
export function iprStateOf(listing: { state?: unknown; city?: unknown; district?: unknown; locality?: unknown }) {
  const said = String(listing.state || '').toLowerCase();
  if (said.includes('telangana')) return iprStates.ts;
  if (said.includes('andhra')) return iprStates.ap;
  const places = [listing.city, listing.district, listing.locality].map(x => String(x || '').toLowerCase());
  return places.some(place => iprTelangana.some(name => place.includes(name))) ? iprStates.ts : iprStates.ap;
}

// One API call. Errors become messages a buyer can read; 401/402/403/429 mean the service is unavailable to the app.
export async function iprCall(path: string, params: Record<string, string | number | undefined>, options: { key?: string; fetcher?: IprFetch } = {}): Promise<Json> {
  const key = options.key ?? iprKey();
  if (!key) throw Object.assign(new Error('Government records are not set up on this server.'), { status: 503 });
  const url = new URL(iprBase + path);
  for (const [name, value] of Object.entries(params)) if (value !== undefined && value !== '') url.searchParams.set(name, String(value));
  let response: Response;
  try { response = await (options.fetcher || fetch)(url.toString(), { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); }
  catch { throw Object.assign(new Error('India Property Register is not responding. Try again later.'), { status: 503 }); }
  let data: unknown;
  try { data = await response.json(); } catch { data = undefined; }
  if (response.status === 404) throw Object.assign(new Error('No record was found.'), { status: 404 });
  if (!response.ok || !data || typeof data !== 'object' || Array.isArray(data)) {
    // The wallet, key or daily cap is the server owner's problem; the buyer only needs to know it is unavailable.
    if ([401, 402, 403, 429].includes(response.status)) console.error('India Property Register refused the call:', response.status, (data as Json | undefined)?.error);
    throw Object.assign(new Error(response.status === 400 ? 'India Property Register could not read that request.' : 'Government records are unavailable right now. Try again later.'), { status: response.status === 400 ? 400 : 503 });
  }
  return data as Json;
}

// Readers that tolerate the documented field names and close alternatives.
const iprStr = (...values: unknown[]) => { for (const v of values) if ((typeof v === 'string' && v.trim()) || (typeof v === 'number' && Number.isFinite(v))) return String(v).trim().slice(0, 300); return undefined; };
const iprNum = (...values: unknown[]) => { for (const v of values) { const n = typeof v === 'string' ? Number(v.replace(/[,₹\s]/g, '')) : v; if (typeof n === 'number' && Number.isFinite(n)) return n; } return undefined; };
const iprName = (v: unknown) => iprStr(typeof v === 'object' && v ? (v as Json).name : v);
const iprList = (data: unknown, ...keys: string[]): Json[] => {
  if (Array.isArray(data)) return data.filter((x): x is Json => !!x && typeof x === 'object');
  if (!data || typeof data !== 'object') return [];
  for (const key of keys) { const v = (data as Json)[key]; if (Array.isArray(v)) return v.filter((x): x is Json => !!x && typeof x === 'object'); }
  return [];
};
const iprLink = (v: unknown) => { const s = iprStr(v); if (!s) return undefined; if (/^https:\/\//.test(s)) return s; return s.startsWith('/') ? iprSite + s : undefined; };
const iprSame = (a?: string, b?: string) => !!a && !!b && a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
const iprLgd = (v: unknown) => { const n = iprNum(typeof v === 'object' && v ? (v as Json).lgd ?? (v as Json).code : v); return n && Number.isInteger(n) && n > 0 ? n : undefined; };

export type IprVillage = { lgd: number; name: string; tehsil?: string; district?: string; districtLgd?: number; state?: string; stateLgd?: number };
export function iprVillages(data: unknown): IprVillage[] {
  return iprList(data, 'villages', 'results').map(v => ({ lgd: iprLgd(v.lgd ?? v.code) || 0, name: iprStr(v.name) || '', tehsil: iprName(v.tehsil), district: iprName(v.district), districtLgd: iprLgd(v.district), state: iprName(v.state), stateLgd: iprLgd(v.state) })).filter(v => v.lgd && v.name);
}
export function iprDistricts(data: unknown) {
  return iprList(data, 'districts').map(d => ({ lgd: iprLgd(d.lgd ?? d.code) || 0, name: iprStr(d.name) || '', state: iprName(d.state), stateLgd: iprLgd(d.state) })).filter(d => d.lgd && d.name);
}
const iprStateNames: Record<number, string> = { 28: 'andhra pradesh', 36: 'telangana' };
const iprInState = (x: { state?: string; stateLgd?: number }, state: number) => x.stateLgd ? x.stateLgd === state : !x.state || x.state.toLowerCase().includes(iprStateNames[state] || '#');

// The village a listing is in: its locality by name, preferring the same mandal and district. No name match, no village.
export function iprPickVillage(villages: IprVillage[], want: { locality?: string; mandal?: string; district?: string; city?: string }, state: number) {
  const named = villages.filter(v => iprInState(v, state) && (iprSame(v.name, want.locality) || (!want.locality && iprSame(v.name, want.city))));
  const score = (v: IprVillage) => (iprSame(v.tehsil, want.mandal) ? 2 : 0) + (iprSame(v.district, want.district) || iprSame(v.district, want.city) ? 1 : 0);
  return named.sort((a, b) => score(b) - score(a))[0];
}
// The district for a city name: a district of that name, else the district of a village of that name.
export function iprPickDistrict(data: unknown, city: string, state: number) {
  const d = iprDistricts(data).find(x => iprInState(x, state) && iprSame(x.name, city));
  if (d) return { lgd: d.lgd, name: d.name };
  const v = iprVillages(data).find(x => iprInState(x, state) && iprSame(x.name, city) && x.districtLgd);
  return v ? { lgd: v.districtLgd!, name: v.district || city } : undefined;
}

export type IprRera = { regNo: string; name?: string; promoter?: string; status?: string; place?: string; registered?: string; completion?: string; url?: string };
export function iprRera(data: Json, regNo: string): IprRera {
  const p = (data.project && typeof data.project === 'object' ? data.project : data) as Json;
  return { regNo: iprStr(p.reg_no, p.registration_no, p.rera_no) || regNo, name: iprStr(p.name, p.project_name, p.title), promoter: iprName(p.promoter) || iprStr(p.promoter_name, p.builder),
    status: iprStr(p.status, p.project_status), place: [iprName(p.village), iprName(p.town) || iprName(p.city), iprName(p.district)].filter(Boolean).join(', ') || undefined,
    registered: iprStr(p.registered_on, p.registration_date, p.approved_on), completion: iprStr(p.completion_date, p.proposed_completion, p.end_date, p.valid_upto), url: iprLink(p.url) };
}

export type IprRate = { use: string; zone?: string; locality?: string; rate?: number; low?: number; median?: number; high?: number; per?: string; year?: string; source?: string };
export function iprRates(data: unknown): IprRate[] {
  return iprList(data, 'rates').map(r => ({ use: iprStr(r.land_use, r.use, r.category) || 'Land', zone: iprStr(r.zone), locality: iprStr(r.locality), rate: iprNum(r.rate_inr, r.rate),
    low: iprNum(r.low_inr), median: iprNum(r.median_inr), high: iprNum(r.high_inr), per: iprStr(r.per, r.unit), year: iprStr(r.year), source: iprStr(r.source) }))
    .filter(r => r.rate !== undefined || r.median !== undefined).slice(0, 40);
}

// A plot's record, trimmed to what a buyer needs to start a title check. Never contact details.
export type IprEvent = { title: string; date?: string; status?: string };
export type IprLand = { plotNo: string; village: string; area?: string; holders: { name: string; relation?: string; share?: string; area?: string }[]; mutations: IprEvent[]; deeds: IprEvent[]; charges: IprEvent[]; courtCases: IprEvent[]; asOf?: string; note?: string; url?: string };
const iprEvents = (list: unknown, ...title: string[]): IprEvent[] => iprList(list).slice(0, 10).map(e => ({
  title: iprStr(...title.map(k => e[k])) || 'Record', date: iprStr(e.date, e.registered_on, e.doc_date, e.filed_on, e.order_date, e.next_hearing, e.year), status: iprStr(e.status) }));
export function iprLand(plot: Json, plotNo: string, village: string): IprLand {
  const holders = iprList(plot.holders).slice(0, 30).map(h => ({ name: iprStr(h.name) || '', relation: iprStr(h.relation), share: iprStr(h.share), area: typeof h.area === 'object' && h.area ? [iprStr((h.area as Json).value), iprStr((h.area as Json).unit)].filter(Boolean).join(' ') || undefined : iprStr(h.area) })).filter(h => h.name);
  const fresh = plot.freshness && typeof plot.freshness === 'object' ? plot.freshness as Json : {};
  return { plotNo: iprStr(plot.plot_no) || plotNo, village, area: iprStr(plot.area_sqm) ? `${iprStr(plot.area_sqm)} sq m` : undefined, holders,
    mutations: iprEvents(plot.mutations, 'type', 'kind', 'title', 'mutation_no'), deeds: iprEvents(plot.deeds, 'deed_type', 'type', 'title', 'doc_no'),
    charges: iprEvents(plot.charges, 'title', 'type', 'lender', 'bank'), courtCases: iprEvents(plot.court_cases, 'title', 'case_no', 'cnr'),
    asOf: iprStr(fresh.read_on, fresh.as_of, plot.read_on, plot.as_of), note: iprStr(plot.note), url: iprLink(plot.url) };
}
// The plot matching a survey number in a village search: an exact plot number first.
export function iprPickPlot(data: unknown, survey: string) {
  const matches = iprList(data, 'matches', 'plots');
  const exact = matches.find(m => iprSame(iprStr(m.plot_no), survey));
  const chosen = exact || (matches.length === 1 ? matches[0] : undefined);
  const id = iprStr(chosen?.ipr_id);
  return id && /^P[0-9A-Fa-f]{16}$/.test(id) ? id : undefined;
}

export type IprAuction = { id: string; title: string; reserve?: number; emd?: number; date?: string; issuer?: string; place?: string; kind?: string; url?: string };
export function iprAuctions(data: unknown): IprAuction[] {
  return iprList(data, 'auctions', 'results').map(a => ({ id: iprStr(a.id) || '', title: iprStr(a.title, a.property, a.description, a.asset) || 'Property auction',
    reserve: iprNum(a.reserve_price_inr, a.reserve_price), emd: iprNum(a.emd_inr, a.emd), date: iprStr(a.auction_date, a.event_date, a.date),
    issuer: iprName(a.issuer) || iprStr(a.bank), place: iprStr(a.address, a.location) || [iprName(a.district), iprName(a.state)].filter(Boolean).join(', ') || undefined, kind: iprStr(a.kind), url: iprLink(a.url) }))
    .filter(a => a.id).slice(0, 50);
}
