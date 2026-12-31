// Court case status by CNR number, and case search, from eCourtsIndia (ecourtsindia.com, a private service, not the government eCourts site).
// Each successful call is paid for (about ₹1.50 + GST), so answers are kept for a day and the key stays on the server.
// Set ECOURTSINDIA_API_KEY on the server to turn it on.
// Names of parties, advocates and judges are never returned or stored.
import type { CourtCase, CourtSearch, CourtSearchKind } from '../../../frontend/shared/court-case';
import type { IprFetch } from './property-register';
import { legalList, legalObject, legalText } from './legal-check';

const ecourtsBase = 'https://webapi.ecourtsindia.com/api/partner';

export function ecourtsKey() { return (typeof process !== 'undefined' && process.env?.ECOURTSINDIA_API_KEY?.trim()) || ''; }

const ecourtsError = (message: string, status: number) => Object.assign(new Error(message), { status });
const ecourtsDate = (value: unknown) => legalText(value)?.slice(0, 10);
const ecourtsWords = (value: unknown) => { const s = legalText(value)?.replace(/_/g, ' ').toLowerCase(); return s && s.charAt(0).toUpperCase() + s.slice(1); };

export function readCourtCase(data: unknown, cnr: string): Omit<CourtCase, 'fetchedAt'> {
  const c = legalObject(legalObject(legalObject(data).data).courtCaseData);
  if (!Object.keys(c).length) throw ecourtsError('Court case lookup gave an unreadable answer. Try again later.', 502);
  const hearings = legalList(c.historyOfCaseHearings)
    .map(x => ({ date: ecourtsDate(x.hearingDate) || ecourtsDate(x.businessOnDate) || '', purpose: legalText(x.purposeOfListing) }))
    .filter(x => x.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
  return {
    cnr, court: legalText(c.courtName), district: legalText(c.district), state: legalText(c.state), type: legalText(c.caseTypeRaw, c.caseType),
    status: ecourtsWords(c.caseStatus), outcome: ecourtsWords(c.disposalType), purpose: legalText(c.purpose),
    filed: ecourtsDate(c.filingDate), registered: ecourtsDate(c.registrationDate), nextHearing: ecourtsDate(c.nextHearingDate), decided: ecourtsDate(c.decisionDate),
    hearings, orders: legalList(c.judgmentOrders).length + legalList(c.interimOrders).length, source: 'eCourtsIndia (ecourtsindia.com)',
  };
}

export function readCourtSearch(data: unknown): Omit<CourtSearch, 'fetchedAt'> {
  const d = legalObject(legalObject(data).data);
  if (!Array.isArray(d.results)) throw ecourtsError('Court case search gave an unreadable answer. Try again later.', 502);
  // Tribunal numbers have another shape than a CNR: they are listed, but only a CNR can be opened.
  const cases = legalList(d.results).map(c => ({
    cnr: legalText(c.cnr) || '', court: legalText(c.courtCode), type: legalText(c.caseType),
    status: ecourtsWords(c.caseStatus), filed: ecourtsDate(c.filingDate), nextHearing: ecourtsDate(c.nextHearingDate),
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
