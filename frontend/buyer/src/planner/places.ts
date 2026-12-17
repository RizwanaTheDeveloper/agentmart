// Looks up a typed village, town or city (Photon, built on OpenStreetMap) and returns its mandal and state, so the Planner's
// plot form can fill them in. The district is worked out from the shared mandal list, because Photon does not return it.
// Free public service: callers must debounce. (Nominatim is not used: it rejects apps that do not identify themselves.)
export type PlaceDetails = { village: string; mandal: string; state: string };

type Feature = { properties?: { name?: string; county?: string; state?: string; countrycode?: string } };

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

export async function lookupPlace(query: string, signal?: AbortSignal, preferStates: string[] = []): Promise<PlaceDetails | null> {
  const q = query.trim();
  if (q.length < 3) return null;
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
