// India Property Register (indiapropertyregister.com, an independent service, not a government website).
// Used for: RERA checks, government land rates, the land record of a listed plot, and bank auctions.
// It is prepaid: ₹0.40 per successful call, so every answer is cached (see the buyer routes) and the key stays on the server.
// Set INDIAPROPERTYREGISTER_API_KEY on the server to turn it on; without it the app hides these features.
// The API publishes no response schemas, so the readers below accept the field names its documentation shows and a few
// likely alternatives, and keep only the fields the app displays. Records are not proof of title.

export const iprBase = 'https://indiapropertyregister.com/api/v1';
export const iprSite = 'https://indiapropertyregister.com';
// LGD codes of all states and union territories (from the API's /states), named as in the Seller Studio state list.
export const iprStateNames: Record<number, string> = { 1: 'Jammu and Kashmir', 2: 'Himachal Pradesh', 3: 'Punjab', 4: 'Chandigarh', 5: 'Uttarakhand', 6: 'Haryana', 7: 'Delhi', 8: 'Rajasthan', 9: 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 27: 'Maharashtra', 28: 'Andhra Pradesh', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Ladakh', 38: 'Dadra and Nagar Haveli and Daman and Diu' };
const iprHomeStates = [28, 36];
// "Jammu & Kashmir", "Andaman & Nicobar" and "Dadra, Nagar Haveli, Daman & Diu" are how the API writes three of them.
const iprStateKey = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/\b(and|the|islands?|state|nct of|ut of)\b/g, '').replace(/[^a-z]/g, '');
const iprStateCodes = new Map(Object.entries(iprStateNames).map(([code, name]) => [iprStateKey(name), Number(code)]));
for (const [old, code] of [['Orissa', 21], ['Uttaranchal', 5], ['Pondicherry', 34], ['New Delhi', 7]] as const) iprStateCodes.set(iprStateKey(old), code);
export const iprStateCode = (name: unknown) => typeof name === 'string' ? iprStateCodes.get(iprStateKey(name)) : undefined;
const iprTelangana = ['hyderabad', 'secunderabad', 'warangal', 'hanamkonda', 'karimnagar', 'nizamabad', 'khammam', 'nalgonda', 'mahbubnagar', 'mahabubnagar', 'adilabad', 'siddipet', 'medak', 'sangareddy', 'rangareddy', 'ranga reddy', 'medchal', 'suryapet', 'mancherial', 'ramagundam', 'kothagudem', 'miryalaguda', 'jagtial', 'vikarabad', 'shamshabad', 'gachibowli', 'kukatpally', 'telangana'];

type Json = Record<string, unknown>;
export type IprFetch = (url: string, init: RequestInit) => Promise<Response>;

export function iprKey() { return (typeof process !== 'undefined' && process.env?.INDIAPROPERTYREGISTER_API_KEY?.trim()) || ''; }

// The state of a listing. Old listings without one are in Telangana (a known place) or Andhra Pradesh. A state that is not recognised gives
// undefined, so the records of another state are never shown for it.
export function iprStateOf(listing: { state?: unknown; city?: unknown; district?: unknown; locality?: unknown }): number | undefined {
  if (String(listing.state || '').trim()) return iprStateCode(listing.state);
  const places = [listing.city, listing.district, listing.locality].map(x => String(x || '').toLowerCase());
  return places.some(place => iprTelangana.some(name => place.includes(name))) ? 36 : 28;
}

// One API call. Errors become messages a buyer can read; 401/402/403/429 mean the service is unavailable to the app.
// A POST (the fresh-read request) sends the values as a JSON body instead.
export async function iprCall(path: string, params: Record<string, string | number | undefined>, options: { key?: string; fetcher?: IprFetch; method?: 'GET' | 'POST' } = {}): Promise<Json> {
  const key = options.key ?? iprKey();
  if (!key) throw Object.assign(new Error('Government records are not set up on this server.'), { status: 503 });
  const url = new URL(iprBase + path), post = options.method === 'POST';
  const values = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ''));
  if (!post) for (const [name, value] of Object.entries(values)) url.searchParams.set(name, String(value));
  let response: Response;
  try {
    response = await (options.fetcher || fetch)(url.toString(), post
      ? { method: 'POST', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(values), signal: AbortSignal.timeout(20000) }
      : { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  }
  catch { throw Object.assign(new Error('India Property Register is not responding. Try again later.'), { status: 503 }); }
  let data: unknown;
  try { data = await response.json(); } catch { data = undefined; }
  if (response.status === 404) throw Object.assign(new Error('No record was found.'), { status: 404 });
  if (!response.ok || !data || typeof data !== 'object' || Array.isArray(data)) {
    // The wallet, key or daily cap is the server owner's problem; the buyer only needs to know it is unavailable.
    if ([401, 402, 403, 429].includes(response.status)) console.error('India Property Register refused the call:', response.status, (data as Json | undefined)?.error);
    throw Object.assign(new Error(response.status === 400 ? 'India Property Register could not read that request.' : 'Government records are unavailable right now. Try again later.'), { status: response.status === 400 ? 400 : 503, candidates: (data as Json | undefined)?.candidates });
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
const iprInState = (x: { state?: string; stateLgd?: number }, state: number) => x.stateLgd ? x.stateLgd === state : !x.state || iprStateCode(x.state) === state;

// The village a listing is in: its locality by name, preferring the same mandal and district. No name match, no village.
export function iprPickVillage(villages: IprVillage[], want: { locality?: string; mandal?: string; district?: string; city?: string }, state: number) {
  const named = villages.filter(v => iprInState(v, state) && (iprSame(v.name, want.locality) || (!want.locality && iprSame(v.name, want.city))));
  const score = (v: IprVillage) => (iprSame(v.tehsil, want.mandal) ? 2 : 0) + (iprSame(v.district, want.district) || iprSame(v.district, want.city) ? 1 : 0);
  return named.sort((a, b) => score(b) - score(a))[0];
}
// A district by name from the list of a state's districts. Official names can be longer ("Sri Potti Sriramulu Nellore"), so one that contains the name also counts.
export function iprPickDistrict(districts: { lgd: number; name: string }[], name: string) {
  const plain = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const longer = plain.length >= 4 ? districts.filter(x => x.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(plain)) : [];
  return districts.find(x => iprSame(x.name, name)) || (longer.length === 1 ? longer[0] : undefined);
}
// The name of the district a town is in, from a search for the town. Search results name the district but leave out its LGD code.
export function iprDistrictOf(data: unknown, town: string, state: number) {
  const tehsils = iprList((data as Json | undefined)?.tehsils).map(t => ({ name: iprStr(t.name), district: iprName(t.district), state: iprName(t.state), stateLgd: iprLgd(t.state) }));
  const found = [...tehsils, ...iprVillages(data)].filter(x => x.district && iprInState(x, state));
  return (found.find(x => iprSame(x.name, town)) || found.find(x => x.name?.toLowerCase().startsWith(town.toLowerCase() + ' ')))?.district;
}

// Where in India a typed place is, from a search for it: a district or state of that name first, then a tehsil, then a village.
// When several states have one, Andhra Pradesh and Telangana come first.
export function iprLocate(data: unknown, place: string): { state: number; district?: string } | undefined {
  const own = iprStateCode(place);
  if (own) return { state: own };
  const read = (key: string, isDistrict = false) => iprList((data as Json | undefined)?.[key]).map(x => ({ name: iprStr(x.name) || '', district: isDistrict ? iprStr(x.name) : iprName(x.district), state: iprStateCode(iprName(x.state)) }))
    .filter((x): x is { name: string; district: string | undefined; state: number } => !!x.state).sort((a, b) => Number(iprHomeStates.includes(b.state)) - Number(iprHomeStates.includes(a.state)));
  const districts = read('districts', true), tehsils = read('tehsils'), villages = read('villages');
  const exact = (x: { name: string }) => iprSame(x.name, place), longer = (x: { name: string }) => x.name.toLowerCase().startsWith(place.toLowerCase() + ' ');
  const hit = districts.find(exact) || tehsils.find(exact) || districts.find(longer) || tehsils.find(longer) || villages.find(exact) || villages.find(longer);
  return hit && { state: hit.state, district: hit.district };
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

// "Verify seller": does a name a buyer typed match an owner in one plot's land record? Only the verdict leaves the server, never the
// names, so it cannot be used to find out who owns land. Spellings differ between records ("K. Ramesh Kumar", "Kolli Rameshkumar"), so
// initials and titles are ignored, and a word matches when it is the same, one starts with the other (4+ letters), or differs by one letter.
export type IprNameMatch = 'match' | 'partial' | 'nomatch' | 'unknown';
const iprTitles = new Set(['sri', 'shri', 'smt', 'srimathi', 'sreemathi', 'kumari', 'mr', 'mrs', 'ms', 'dr', 'late', 'so', 'wo', 'do', 'co', 'son', 'wife', 'daughter', 'of', 'garu']);
export function iprNameWords(name: string) {
  return name.toLowerCase().replace(/\b[sdwc]\s*\/\s*o\b.*$/, ' ').split(/[^a-z]+/).filter(w => w.length > 1 && !iprTitles.has(w));
}
function iprSameWord(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  // One letter added, missing or changed.
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
export function iprNameMatch(typed: string, holders: string[]): IprNameMatch {
  const want = iprNameWords(typed);
  // Owner names written only in Telugu, Hindi or another script cannot be compared with English letters.
  const owners = holders.map(iprNameWords).filter(w => w.length);
  if (!want.length || !owners.length) return 'unknown';
  let best = 0;
  for (const words of owners) {
    const found = want.filter(w => words.some(o => iprSameWord(w, o))).length;
    // Every typed word is in this owner's name, and the name was not a single common word ("Kumar").
    if (found === want.length && (want.length >= 2 || words.length === 1)) return 'match';
    best = Math.max(best, found);
  }
  return best ? 'partial' : 'nomatch';
}
