// Location helpers: looking up villages on OpenStreetMap, and writing a chosen village into state, district, mandal and city.
import { MANDALS } from '../../../../shared/mandals';
import { NOMINATIM_SEARCH_URL } from '../../../../shared/seller/constants';
import { indianStates } from '../../../../shared/states';

export type Place = { name: string; state: string; district: string; mandal: string; city: string };
export type PlaceFields = { state: string; district: string; mandal: string; city: string };

type NominatimRow = { display_name?: string; address?: Record<string, string | undefined> };

const toQuery = (params: Record<string, string>) =>
  Object.entries(params).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');

// Removes a trailing word such as "District" or "Mandal" from a name the map service returns.
const clean = (value: string | undefined, word: string) => (value || '').replace(new RegExp(`\\s*${word}$`, 'i'), '').trim();
const norm = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '');

// Finds a name in a list ignoring case and punctuation. "loose" also accepts one name containing the other (e.g. "Nellore").
function pick(list: string[], value: string, loose: boolean): string {
  const wanted = norm(value);
  if (!wanted) return '';
  const exact = list.find(item => norm(item) === wanted);
  if (exact) return exact;
  if (!loose) return '';
  return list.find(item => { const n = norm(item); return n.includes(wanted) || wanted.includes(n); }) || '';
}

function toPlace(row: NominatimRow): Place | null {
  const a = row.address || {};
  if (!a.state || !a.state_district) return null;
  const name = a.village || a.hamlet || a.suburb || a.town || a.city || a.neighbourhood || String(row.display_name || '').split(',')[0].trim();
  const district = clean(a.state_district, 'District');
  const place: Place = {
    name, state: a.state, district, mandal: clean(a.county, 'Mandal'),
    city: a.city || a.town || a.municipality || district,
  };
  return place.name ? place : null;
}

// Villages matching a name inside the chosen state (and district, when one is chosen). Empty when the service is busy.
export async function findPlaces(name: string, state: string, district: string): Promise<Place[]> {
  const q = [name, district, state, 'India'].filter(Boolean).join(', ');
  const url = `${NOMINATIM_SEARCH_URL}?${toQuery({ q, format: 'jsonv2', addressdetails: '1', limit: '8', countrycodes: 'in', 'accept-language': 'en' })}`;
  const response = await fetch(url);
  if (!response.ok) return [];
  const rows = (await response.json()) as NominatimRow[];
  const seen = new Set<string>();
  const places: Place[] = [];
  for (const row of rows) {
    const place = toPlace(row);
    if (!place) continue;
    const key = [place.name, place.district, place.mandal].join('|').toLowerCase();
    if (!seen.has(key)) { seen.add(key); places.push(place); }
  }
  return places;
}

// What choosing a place changes. A box the seller typed by hand is only replaced when they picked the place (force).
export function placePatch(place: Place, current: PlaceFields, force: boolean): Partial<PlaceFields> {
  const patch: Partial<PlaceFields> = {};
  const known = indianStates.includes(place.state);
  if (known) patch.state = place.state;
  const fill = (key: 'district' | 'mandal' | 'city', value: string) => {
    if (value && (force || !current[key].trim())) patch[key] = value;
  };
  const tree = MANDALS[known ? place.state : current.state];
  if (tree) {
    // These states use drop-downs: only a district and mandal that exist in the list are filled in.
    const district = pick(Object.keys(tree), place.district, true);
    if (district && (force || !current.district)) {
      patch.district = district;
      const mandal = pick(tree[district] || [], place.mandal, false);
      if (mandal && (force || !current.mandal || district !== current.district)) patch.mandal = mandal;
      else if (district !== current.district) patch.mandal = '';
    }
  } else {
    fill('district', place.district);
    fill('mandal', place.mandal);
  }
  fill('city', place.city);
  return patch;
}
