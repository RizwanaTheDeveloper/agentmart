// Legal check of any plot: restricted land (such as AP's Section 22A list), land acquisition, court cases, master plan, deeds and charges,
// from India Property Register. Every call is paid for, so answers are cached, and only a trimmed copy is kept.
// People's names (owners, buyers and sellers in deeds, parties in court cases) are never returned or stored.
import type { Database } from '../types';
import type { LegalAnswer, LegalCase, LegalEntry, LegalReport, LegalRestriction } from '../../../frontend/shared/legal-report';
import { iprPickPlot, iprRates, iprRera, iprStateNames, iprVillages, type IprVillage } from './property-register';

type LegalJson = Record<string, unknown>;
export type LegalCall = (route: string, params?: Record<string, string | number | undefined>) => Promise<LegalJson>;
const legalDay = 86400000;

// A kept answer is reused until it is older than maxAge. "Nothing found" (null) is kept too, since that call was paid for.
export function registerCache(database: Database, now: number) {
  return async function cached<T>(key: string, maxAge: number, load: () => Promise<T>) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))).map(x => x.toString(16).padStart(2, '0')).join('');
    const id = `ipr_${hash.slice(0, 40)}`;
    const stored = await database.prepare("SELECT payload FROM seller_records WHERE id=? AND kind='register'").bind(id).first<{ payload: string }>();
    if (stored) {
      const saved = JSON.parse(stored.payload);
      if (now - Date.parse(saved.fetchedAt) < maxAge) return { data: saved.data as T, fetchedAt: saved.fetchedAt as string };
    }
    const data = await load(), fetchedAt = new Date(now).toISOString();
    await database.prepare("INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,'register-cache','register',?,1,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated")
      .bind(id, JSON.stringify({ key, fetchedAt, data }), fetchedAt, fetchedAt).run();
    return { data, fetchedAt };
  };
}

export const legalText = (...values: unknown[]) => { for (const v of values) if ((typeof v === 'string' && v.trim()) || typeof v === 'number') return String(v).trim().slice(0, 160); return undefined; };
export const legalList = (v: unknown): LegalJson[] => Array.isArray(v) ? v.filter((x): x is LegalJson => !!x && typeof x === 'object' && !Array.isArray(x)) : [];
export const legalObject = (v: unknown): LegalJson => v && typeof v === 'object' && !Array.isArray(v) ? v as LegalJson : {};

// "269" covers 269/1 and 269-A, and 269/1 is part of 269; 26 and 2691 are other plots.
export function surveyMatches(listed: unknown, survey: string) {
  const plain = (s: string) => s.toUpperCase().replace(/\s+/g, '').replace(/-/g, '/');
  const want = plain(survey), all = Array.isArray(listed) ? listed : String(listed ?? '').split(/[,;&]|\band\b/i);
  return all.map(x => plain(String(x))).some(x => !!x && (x === want || x.startsWith(want + '/') || want.startsWith(x + '/')));
}

type VillageLayers = { restricted: (LegalRestriction & { numbers: string })[]; acquisitions: (LegalEntry & { numbers: string })[] };
export function readLayers(data: LegalJson): VillageLayers {
  const numbers = (v: unknown) => Array.isArray(v) ? v.map(String).join(', ') : typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  return {
    restricted: [...legalList(data.notified_land).filter(x => x.closed !== true), ...legalList(data.restricted_land)].slice(0, 2000).map(x => {
      const d = legalObject(x.detail), list = numbers(d.survey_numbers ?? x.survey_numbers);
      // The authority field sometimes runs on into a document number.
      return { kind: legalText(x.kind) || 'restricted', reference: legalText(x.reference), authority: legalText(String(d.authority ?? '').split(/\s*DOCT/i)[0]), surveys: list.slice(0, 120) || undefined, date: legalText(d.notification_date), numbers: list };
    }),
    acquisitions: legalList(data.land_acquisition).slice(0, 200).map(x => ({ title: legalText(x.title) || 'Notice', date: legalText(x.published_on), numbers: numbers(x.survey_numbers) })),
  };
}

// The restricted-list entries (22A and others) of a village that cover a listing's survey number, which may name several plots.
export function restrictedFor(layers: VillageLayers | null, surveys: string): LegalRestriction[] {
  const wanted = surveys.split(/[,;&]|\band\b/i).map(x => x.trim()).filter(x => /\d/.test(x));
  return (layers?.restricted || []).filter(x => wanted.some(s => surveyMatches(x.numbers, s))).slice(0, 20).map(({ numbers: _, ...x }) => x);
}

type PlotFacts = Pick<LegalReport, 'area' | 'landClass' | 'planning' | 'courtCases' | 'revenueCases' | 'deeds' | 'mutations' | 'charges' | 'url'> & { kinds: string[] };
export function readPlot(p: LegalJson): PlotFacts {
  const cases = (v: unknown): LegalCase[] => legalList(v).slice(0, 20).map(x => ({ court: legalText(x.court), status: legalText(x.status), date: legalText(x.next_hearing, x.hearing_on, x.filed_on) }));
  const entries = (v: unknown, kind: string[], date: string[]): LegalEntry[] => legalList(v).slice(0, 20).map(x => ({ title: (legalText(...kind.map(k => x[k])) || 'Record').replace(/_/g, ' '), date: legalText(...date.map(k => x[k])) }));
  const url = legalText(p.url), area = Number(p.area_sqm);
  return {
    area: area > 0 ? `${area.toLocaleString('en-IN')} sq m` : undefined, landClass: legalText(p.land_class),
    planning: legalList(p.planning).slice(0, 5).map(x => [legalText(x.name), legalText(x.plan), legalText(x.plan_status)].filter(Boolean).join(' · ')).filter(Boolean),
    courtCases: cases(p.court_cases), revenueCases: cases(p.revenue_court_cases),
    deeds: entries(p.deeds, ['deed_type', 'type'], ['registered_on', 'doc_date', 'date']), mutations: entries(p.mutations, ['kind', 'type'], ['mutation_date', 'date']), charges: entries(p.charges, ['kind', 'type'], ['date', 'registered_on', 'on_date']),
    kinds: [...new Set(legalList(p.restricted_land).map(x => legalText(x.kind)).filter((x): x is string => !!x))],
    url: url && /^https:\/\/indiapropertyregister\.com\//.test(url) ? url : undefined,
  };
}

export const legalMissing = <T>(load: () => Promise<T>) => load().catch((error: { status?: number }) => { if (error?.status === 404) return null; throw error; });

export async function legalCheck(input: { state: number; village: string; lgd?: number; survey?: string; rera?: string }, tools: { call: LegalCall; cached: ReturnType<typeof registerCache> }): Promise<LegalAnswer> {
  const { call, cached } = tools, same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
  const stateName = iprStateNames[input.state];
  const named = (await cached(`villages:${input.state}:${input.village.toLowerCase()}`, 30 * legalDay, async () =>
    iprVillages(await call('/search', { q: `${input.village}`, limit: 50 })).filter(v => (v.stateLgd ?? 0) === input.state || (v.state || '').toLowerCase() === stateName.toLowerCase()))).data;
  const exact = named.filter(v => same(v.name, input.village)), options = exact.length ? exact : named;
  const place: IprVillage | undefined = input.lgd ? named.find(v => v.lgd === input.lgd) : exact.length === 1 ? exact[0] : undefined;
  if (!place) return { choices: options.slice(0, 20).map(v => ({ lgd: v.lgd, name: v.name, mandal: v.tehsil, district: v.district })) };

  const survey = input.survey;
  const [layers, rates, plot, rera] = await Promise.all([
    cached(`legal-layers:${place.lgd}`, 7 * legalDay, () => legalMissing(async () => readLayers(await call(`/village/${place.lgd}/layers`)))),
    cached(`rates:v${place.lgd}`, 30 * legalDay, () => legalMissing(async () => iprRates(await call(`/village/${place.lgd}/rates`)))),
    survey ? cached(`legal-plot:${place.lgd}:${survey.toUpperCase()}`, legalDay, () => legalMissing(async () => {
      const id = iprPickPlot(await call(`/village/${place.lgd}/plots`, { plot: survey }), survey);
      return id ? readPlot(await call(`/plot/${id}`)) : null;
    })) : undefined,
    input.rera ? cached(`legal-rera:${input.state}:${input.rera.toUpperCase()}`, 7 * legalDay, () => legalMissing(async () => {
      const data = await call('/rera/project', { state: input.state, reg_no: input.rera }), p = iprRera(data, input.rera!), raw = legalObject(data.project ?? data);
      return { name: p.name, promoter: p.promoter, status: p.status, builderCases: legalList(raw.court_cases).length, orders: legalList(raw.rera_orders).length };
    })) : undefined,
  ]);
  const listed = layers.data?.restricted || [], notices = layers.data?.acquisitions || [], facts = plot?.data;
  const restricted: LegalRestriction[] = survey ? listed.filter(x => surveyMatches(x.numbers, survey)).map(({ numbers: _, ...x }) => x) : [];
  for (const kind of facts?.kinds || []) if (!restricted.some(x => x.kind === kind)) restricted.push({ kind });
  return { report: {
    village: place.name, mandal: place.tehsil, district: place.district, state: stateName, survey,
    plotFound: survey ? !!facts : undefined, area: facts?.area, landClass: facts?.landClass, url: facts?.url,
    restricted: restricted.slice(0, 20), villageRestricted: listed.length,
    acquisitions: survey ? notices.filter(x => surveyMatches(x.numbers, survey)).map(({ numbers: _, ...x }) => x).slice(0, 20) : [], villageAcquisitions: notices.length,
    planning: facts?.planning || [], courtCases: facts?.courtCases || [], revenueCases: facts?.revenueCases || [], deeds: facts?.deeds || [], mutations: facts?.mutations || [], charges: facts?.charges || [],
    rates: (rates.data || []).slice(0, 8).map(({ use, rate, low, high, per, year }) => ({ use, rate, low, high, per, year })),
    rera: input.rera && rera ? { regNo: input.rera, found: !!rera.data, builderCases: 0, orders: 0, ...(rera.data || {}) } : undefined,
    fetchedAt: plot?.fetchedAt || layers.fetchedAt, source: 'India Property Register (indiapropertyregister.com)',
  } };
}
