// Court case status by CNR number, and case search, from eCourtsIndia (ecourtsindia.com, a private service, not the government eCourts site).
// Each successful call is paid for (about ₹1.50 + GST), so answers are kept for a day and the key stays on the server.
// Set ECOURTSINDIA_API_KEY on the server to turn it on.
// Cases and search results carry people's names (the two sides, their advocates and the judge), so kept answers are removed after their day (buyer.ts).
import type { CourtCase, CourtSearch, CourtSearchKind } from '../../../frontend/shared/court-case';
import type { IprFetch } from './property-register';
import { legalList, legalObject, legalText } from './legal-check';

const ecourtsBase = 'https://webapi.ecourtsindia.com/api/partner';

export function ecourtsKey() { return (typeof process !== 'undefined' && process.env?.ECOURTSINDIA_API_KEY?.trim()) || ''; }

const ecourtsError = (message: string, status: number) => Object.assign(new Error(message), { status });
const ecourtsDate = (value: unknown) => legalText(value)?.slice(0, 10);
const ecourtsWords = (value: unknown) => { const s = legalText(value)?.replace(/_/g, ' ').toLowerCase(); return s && s.charAt(0).toUpperCase() + s.slice(1); };

const ecourtsNames = (value: unknown) => (Array.isArray(value) ? value : []).map(x => legalText(x)).filter((x): x is string => !!x).slice(0, 20);
// The acts can be a long line, or only be listed one by one.
const ecourtsActs = (c: Record<string, unknown>) => ((typeof c.actsAndSections === 'string' ? c.actsAndSections.trim() : ecourtsNames(c.actsAndSections).join('; '))
  || [...new Set(legalList(c.provisions).map(x => [legalText(x.act), legalText(x.unit), legalText(x.number)].filter(Boolean).join(' ')).filter(Boolean))].join('; ')).slice(0, 500) || undefined;

// "Criminal Law/Other Criminal Matters", or a list of such paths.
const ecourtsCategory = (c: Record<string, unknown>) => legalText(c.caseCategoryFacetPath, Array.isArray(c.caseCategoryFacetPath) ? c.caseCategoryFacetPath[0] : undefined)?.replace(/\//g, ' / ');
// Their answers explain short codes such as APGN01 or RFA in words, for most codes.
const ecourtsLookup = (lookup: unknown, field: string, code: unknown) => legalText(legalObject(legalObject(lookup)[field])[String(code)], code);

export function readCourtCase(data: unknown, cnr: string): Omit<CourtCase, 'fetchedAt'> {
  const d = legalObject(legalObject(data).data), c = legalObject(d.courtCaseData), lookup = legalObject(d.descriptions).enumLookup;
  if (!Object.keys(c).length) throw ecourtsError('Court case lookup gave an unreadable answer. Try again later.', 502);
  // What was recorded on each day, shown once with the hearing of that day.
  const notes = new Map<string, string>();
  for (const x of legalList(c.businessOnDateEntries)) {
    const date = ecourtsDate(x.date), note = typeof x.business === 'string' ? x.business.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
    if (date && /[\p{L}\p{N}]/u.test(note)) notes.set(date, note);
  }
  const noteOf = (date: string) => { const note = notes.get(date); notes.delete(date); return note; };
  const rows = legalList(c.historyOfCaseHearings);
  const hearings: CourtCase['hearings'] = rows
    .map(x => ({ date: ecourtsDate(x.hearingDate) || ecourtsDate(x.businessOnDate) || '', purpose: legalText(x.purposeOfListing) }))
    .filter(x => x.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60)
    .map(x => { const note = noteOf(x.date); return note ? { ...x, note } : x; });
  const judges = ecourtsNames(c.judges), lastJudge = [...rows].reverse().map(x => legalText(x.judge)).find(Boolean), fir = legalObject(c.firDetails);
  const orderList = [
    ...legalList(c.judgmentOrders).map(x => ({ date: ecourtsDate(x.orderDate), type: ecourtsWords(x.orderType) || 'Judgment' })),
    ...legalList(c.interimOrders).map(x => ({ date: ecourtsDate(x.orderDate), type: 'Interim order' })),
  ].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 60);
  return {
    petitioners: ecourtsNames(c.petitioners), respondents: ecourtsNames(c.respondents), acts: ecourtsActs(c), orderList,
    petitionerAdvocates: ecourtsNames(c.petitionerAdvocates), respondentAdvocates: ecourtsNames(c.respondentAdvocates), judges: judges.length ? judges : lastJudge ? [lastJudge] : [],
    courtNo: legalText(c.courtNo), category: ecourtsCategory(c), contested: ecourtsWords(c.contestedStatus), lastHearing: ecourtsDate(c.lastHearingDate),
    fir: [[legalText(fir.caseNumber), legalText(fir.year)].filter(Boolean).join('/'), legalText(fir.policeStation)].filter(Boolean).join(', ') || undefined,
    days: Number(c.caseDurationDays) > 0 ? String(c.caseDurationDays) : undefined, applications: Number(c.iaCount) > 0 ? String(c.iaCount) : undefined,
    linked: [...new Set([...ecourtsNames(c.linkCases), ...[...legalList(c.linkCases), ...legalList(c.taggedMatters)].map(x => legalText(x.caseNumber, x.cnr)).filter((x): x is string => !!x)])].slice(0, 20),
    caseNumber: legalText(c.caseNumber), filingNumber: legalText(c.filingNumber), registrationNumber: legalText(c.registrationNumber), firstHearing: ecourtsDate(c.firstHearingDate),
    cnr, court: legalText(c.courtName), district: legalText(c.district), state: legalText(c.state), type: legalText(c.caseTypeRaw) || ecourtsLookup(lookup, 'caseType', c.caseType ?? ''),
    status: ecourtsWords(c.caseStatus), outcome: ecourtsWords(c.disposalType), purpose: legalText(c.purpose),
    filed: ecourtsDate(c.filingDate), registered: ecourtsDate(c.registrationDate), nextHearing: ecourtsDate(c.nextHearingDate), decided: ecourtsDate(c.decisionDate),
    hearings, orders: legalList(c.judgmentOrders).length + legalList(c.interimOrders).length, source: 'eCourtsIndia (ecourtsindia.com)',
  };
}

export function readCourtSearch(data: unknown): Omit<CourtSearch, 'fetchedAt'> {
  const d = legalObject(legalObject(data).data);
  if (!Array.isArray(d.results)) throw ecourtsError('Court case search gave an unreadable answer. Try again later.', 502);
  const lookup = legalObject(d.enumDescriptions).enumLookup;
  // Tribunal numbers have another shape than a CNR: they are listed, but only a CNR can be opened.
  const cases = legalList(d.results).map(c => ({
    cnr: legalText(c.cnr) || '', court: ecourtsLookup(lookup, 'courtCode', c.courtCode ?? ''), type: ecourtsLookup(lookup, 'caseType', c.caseType ?? ''),
    status: ecourtsWords(c.caseStatus), filed: ecourtsDate(c.filingDate), nextHearing: ecourtsDate(c.nextHearingDate),
    petitioners: ecourtsNames(c.petitioners), respondents: ecourtsNames(c.respondents), petitionerAdvocates: ecourtsNames(c.petitionerAdvocates), respondentAdvocates: ecourtsNames(c.respondentAdvocates),
    judges: ecourtsNames(c.judges), acts: ecourtsActs(c), category: legalText(c.caseCategory) ? ecourtsWords(c.caseCategory) : ecourtsCategory(c),
    registrationNumber: legalText(c.registrationNumber), registered: ecourtsDate(c.registrationDate), decided: ecourtsDate(c.decisionDate),
  })).filter(c => c.cnr);
  return { total: Number(d.totalHits) || cases.length, cases };
}

const searchFields: Record<CourtSearchKind, string> = { party: 'litigants', advocate: 'advocates', judge: 'judges', act: 'actsAndSections', text: 'query' };

// The first ten matching cases (about ₹0.60 a search).
export async function ecourtsSearch(by: CourtSearchKind, words: string, state: string, options: { key: string; fetcher?: IprFetch }) {
  const query = new URLSearchParams({ [searchFields[by]]: words, pageSize: '10', ...(state ? { stateCodes: state } : {}) });
  let response: Response;
  try {
    response = await (options.fetcher || fetch)(`${ecourtsBase}/v2/search?${query.toString()}`,
      { headers: { Authorization: `Bearer ${options.key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  }
  catch { throw ecourtsError('Court case search is not responding. Try again later.', 503); }
  if (!response.ok) {
    console.error('eCourtsIndia refused the search:', response.status);
    throw ecourtsError('Court case search is unavailable right now. Try again later.', 503);
  }
  return readCourtSearch(await response.json().catch(() => undefined));
}

export async function ecourtsCase(cnr: string, options: { key: string; fetcher?: IprFetch }) {
  let response: Response;
  try {
    response = await (options.fetcher || fetch)(`${ecourtsBase}/case/${encodeURIComponent(cnr)}`,
      { headers: { Authorization: `Bearer ${options.key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  }
  catch { throw ecourtsError('Court case lookup is not responding. Try again later.', 503); }
  let data: unknown;
  try { data = await response.json(); } catch { data = undefined; }
  if (response.status === 404) throw ecourtsError('This case is not in eCourtsIndia yet. Check the CNR number, or search the official eCourts site.', 404);
  if (response.status === 400) throw ecourtsError('That CNR number was not accepted. Check it and try again.', 400);
  if (!response.ok) {
    // The key, credit or call limit is the server owner's problem; the person only needs to know it is unavailable.
    if ([401, 402, 403, 429].includes(response.status)) console.error('eCourtsIndia refused the call:', response.status, legalObject(legalObject(data).error).code);
    throw ecourtsError('Court case lookup is unavailable right now. Try again later.', 503);
  }
  return readCourtCase(data, cnr);
}
