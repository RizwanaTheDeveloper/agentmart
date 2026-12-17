// Single-record checks from India Property Register: a RERA agent, a building plan approval, a city property-tax record and a city's housing societies.
// Owner, applicant and taxpayer names, home addresses and source files (which list other people) are never returned or stored.
import type { LookupAnswer, LookupEntry, LookupKind } from '../../../frontend/shared/record-lookup';
import { legalList, legalMissing, legalObject, legalText, type LegalCall, type registerCache } from './legal-check';
import { iprStateNames } from './property-register';

const lookupDay = 86400000;
const lookupPlain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
// An amount the source does not publish stays unknown; it is never shown as zero.
const lookupAmount = (v: unknown) => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v);

export function readAgent(data: Record<string, unknown>): LookupEntry[] {
  const a = legalObject(data.agent);
  return a.reg_no ? [{ name: legalText(a.name), place: legalText(legalObject(a.district).name), status: legalText(a.status), date: legalText(a.registered_on, legalObject(a.other).approved_on), validTo: legalText(a.valid_to) }] : [];
}
export function readBuildings(data: Record<string, unknown>): LookupEntry[] {
  return legalList(data.plans).slice(0, 10).map(x => ({ status: legalText(x.status), type: legalText(x.building_type, x.document_kind), place: legalText(x.locality, x.zone), date: legalText(x.approved_on) }));
}
export function readTaxes(data: Record<string, unknown>): LookupEntry[] {
  return legalList(data.properties).slice(0, 10).map(x => ({ place: legalText(legalObject(x.city).name), type: legalText(x.usage), tax: lookupAmount(x.annual_tax), dues: lookupAmount(x.dues), date: legalText(x.as_of) }));
}

// A city by name: the exact name first, else the largest one containing it ("Hyderabad" is "Greater Hyderabad").
export function pickCity(cities: { code: string; name: string; properties: number }[], name: string) {
  const want = lookupPlain(name);
  return cities.find(c => lookupPlain(c.name) === want) || cities.filter(c => want.length >= 4 && lookupPlain(c.name).includes(want)).sort((a, b) => b.properties - a.properties)[0];
}

export async function recordLookup(input: { kind: LookupKind; state: number; number: string }, tools: { call: LegalCall; cached: ReturnType<typeof registerCache>; now: number }): Promise<LookupAnswer> {
  const { kind, state, number } = input, { call, cached, now } = tools;
  const answer = (entries: LookupEntry[] | null, fetchedAt?: string, place?: string): LookupAnswer => ({ kind, number, state: iprStateNames[state], place, entries: entries || [], fetchedAt, source: 'India Property Register (indiapropertyregister.com)' });
  if (kind === 'society') {
    const cities = await cached(`cities:${state}`, 30 * lookupDay, () => legalMissing(async () => legalList((await call('/cities', { state })).cities)
      .map(c => ({ code: String(c.code ?? ''), name: legalText(c.name) || '', properties: Number(c.properties) || 0 })).filter(c => /^[A-Za-z0-9_-]{1,40}$/.test(c.code) && c.name)));
    const city = pickCity(cities.data || [], number);
    if (!city) return answer([], cities.fetchedAt);
    const found = await cached(`societies:${city.code}`, 30 * lookupDay, () => legalMissing(async () => legalList((await call(`/city/${city.code}/societies`)).societies).slice(0, 50)
      .map((x): LookupEntry => ({ name: legalText(x.name), flats: lookupAmount(x.flats) })).filter(x => x.name)));
    return answer(found.data, found.fetchedAt, city.name);
  }
  const load = async () => kind === 'agent' ? readAgent(await call('/rera/agents', { state, reg_no: number }))
    : kind === 'building' ? readBuildings(await call('/building-plans/lookup', { state, no: number })) : readTaxes(await call('/tax/lookup', { state, id: number }));
  const found = await cached(`lookup-${kind}:${state}:${number.toUpperCase()}`, 7 * lookupDay, () => legalMissing(load));
  // Whether a registration has run out depends on today, so it is not part of the kept answer.
  return answer((found.data || []).map(x => x.validTo && Date.parse(x.validTo) + lookupDay < now ? { ...x, expired: true } : x), found.fetchedAt);
}
