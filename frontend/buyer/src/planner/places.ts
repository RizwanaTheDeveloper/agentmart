// Looks up a typed village, town or city (Photon, built on OpenStreetMap) and returns its mandal and state, so the Planner's
// plot form can fill them in. The district is worked out from the shared mandal list, because Photon does not return it.
// Free public service: callers must debounce. (Nominatim is not used: it rejects apps that do not identify themselves.)
export type PlaceDetails = { village: string; mandal: string; state: string };

// Every state and union territory, for the State drop-down. Only Andhra Pradesh and Telangana have district and mandal lists
// (shared/mandals.ts); for the others the Planner lets the person type the district and mandal.
export const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal',
];

type Feature ={ properties?: { name?: string; county?: string; state?: string; countrycode?: string } };

const clean = (s?: string) => (s || '').replace(/\s+(Mandal|District|Division)$/i, '').trim();

// Finds the entry in a list that names the same place, ignoring case, spaces, punctuation and words like "Urban" or "District".
const exact = (s: string) => s.toLowerCase().replace(/\b(mandal|district|division)\b/g, '').replace(/[^a-z0-9]/g, '');
const loose = (s: string) => exact(s.replace(/\b(urban|rural)\b/gi, ''));
export function matchName(list: string[], name: string): string {
  const k = exact(name);
  if (!k) return '';
  const l = loose(name);
  return list.find(x => exact(x) === k) || list.find(x => loose(x) === l) || list.find(x => loose(x).startsWith(l) || l.startsWith(loose(x))) || '';
}

// The district whose mandal list contains this mandal (for example Mangalagiri -> Guntur).
export function districtOf(mandals: Record<string, string[]>, mandal: string): string {
  for (const district of Object.keys(mandals)) if (matchName(mandals[district], mandal) && exact(matchName(mandals[district], mandal)) === exact(mandal)) return district;
  for (const district of Object.keys(mandals)) if (matchName(mandals[district], mandal)) return district;
  return '';
}

// Works offline: when the typed name is exactly one mandal in the list (for example Mangalagiri), returns its state and district.
export function offlineMatch(all: Record<string, Record<string, string[]>>, text: string): { state: string; district: string; mandal: string } | null {
  const k = exact(text);
  if (k.length < 3) return null;
  const hits: { state: string; district: string; mandal: string }[] = [];
  for (const state of Object.keys(all)) for (const district of Object.keys(all[state])) for (const mandal of all[state][district]) if (exact(mandal) === k) hits.push({ state, district, mandal });
  return hits.length === 1 ? hits[0] : null;
}

type NominatimHit = { name?: string; address?: Record<string, string> };

// Second service, used when Photon is down or busy. Unlike Photon it also names the district. Nominatim asks apps to identify themselves.
async function nominatim(q: string, signal?: AbortSignal): Promise<{ place: PlaceDetails; district: string } | null> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&countrycodes=in&format=jsonv2&addressdetails=1&limit=5&accept-language=en`;
  const response = await fetch(url, { signal, headers: { Accept: 'application/json', 'User-Agent': 'AgentMartBuyer/1.0 (property planner)' } });
  if (!response.ok) return null;
  const hits = (await response.json()) as NominatimHit[];
  const hit = hits.find(h => h.address?.county && h.address?.state_district) || hits.find(h => h.address?.state_district || h.address?.county);
  const a = hit?.address;
  if (!hit || !a) return null;
  return { place: { village: hit.name || '', mandal: clean(a.county), state: a.state || '' }, district: clean(a.state_district) };
}

async function photon(q: string, signal: AbortSignal | undefined, preferStates: string[]): Promise<PlaceDetails | null> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lang=en&bbox=68,6,98,37&osm_tag=place`;
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Place search is busy.');
  let features: Feature[];
  try { features = ((await response.json()) as { features?: Feature[] }).features || []; } catch { throw new Error('Place search is busy.'); }
  const named = features.map(f => f.properties).filter(p => p?.county && p.state && p.countrycode === 'IN');
  // Places in the states of the mandal list come first, then the best match for the typed name.
  const hit = named.find(p => preferStates.includes(p!.state!)) || named[0];
  if (!hit) return null;
  return { village: hit.name || '', mandal: clean(hit.county), state: hit.state || '' };
}

// Returns the mandal and state (and the district when the second service had to be used).
export async function lookupPlace(query: string, signal?: AbortSignal, preferStates: string[] = []): Promise<(PlaceDetails & { district?: string }) | null> {
  const q = query.trim();
  if (q.length < 3) return null;
  try { const found = await photon(q, signal, preferStates); if (found) return found; } catch (error) { if (signal?.aborted) throw error; }
  const second = await nominatim(q, signal);
  return second ? { ...second.place, district: second.district } : null;
}
