import AsyncStorage from '@react-native-async-storage/async-storage';
import { planningRequest } from './master-plan/api';
import { createReadCache } from './request-cache';
import { isLandmarkCategory, landmarkPlaces, landmarkRadii, overpassQuery, overpassServers } from '../../shared/landmarks';

// Landmarks around a property, taken from OpenStreetMap. The iSmart Realty server is asked first: it keeps a saved copy for each listing,
// so the answer is small and fast. Only if that server cannot be reached are the public Overpass servers asked directly,
// one at a time, with backups after a failure.
const servers = overpassServers;

export const radii = landmarkRadii;
export type Radius = (typeof radii)[number];

export type Place = { id: string; name: string; category: string; lat: number; lon: number; distanceM: number };
// Opens Google Maps on the place's exact coordinates: pin, place card and the Street View thumbnail (tap it for the panorama).
export const streetViewUrl = (place: Pick<Place, 'lat' | 'lon'>) => `https://www.google.com/maps/place/${place.lat},${place.lon}/@${place.lat},${place.lon},18z`;

export const categories: Record<string, { label: string; icon: string }> = {
  school: { label: 'Schools', icon: 'school-outline' },
  college: { label: 'Colleges', icon: 'book-outline' },
  hospital: { label: 'Hospitals', icon: 'medkit-outline' },
  pharmacy: { label: 'Medical shops', icon: 'medical-outline' },
  restaurant: { label: 'Restaurants', icon: 'restaurant-outline' },
  cinema: { label: 'Theaters', icon: 'film-outline' },
};
export const categoryInfo = (key: string) => categories[key] || { label: 'Landmark', icon: 'location-outline' };

export function distanceText(meters: number) { return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`; }

async function fromServer(server: string, body: string, signal: AbortSignal) {
  const response = await fetch(server, { method: 'POST', signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: `data=${encodeURIComponent(body)}` });
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  const data = await response.json();
  // Overpass reports a busy or timed-out server in "remark" while still answering with partial or empty data.
  if (data.remark && /timed out|out of memory|too busy/i.test(String(data.remark))) throw Error('The server was too busy');
  if (!Array.isArray(data.elements)) throw Error('Unexpected response');
  return data.elements as { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[];
}

type Element = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
let preferred = 0;
const readLandmarks = createReadCache<Place[]>(5 * 60 * 1000);
const readBoundary = createReadCache<[number, number][][] | null>(5 * 60 * 1000);

// The public servers are often slow, so a slow server must not hold everything up: the next server is asked if the current one has not
// answered within 2 seconds (or fails), and the first good answer wins. Slower requests are cancelled. At most 30 seconds in total.
async function firstAnswer(body: string, outer?: AbortSignal): Promise<Element[]> {
  const order = servers.map((_, index) => servers[(index + preferred) % servers.length]);
  const cancelled = () => Object.assign(Error('Cancelled'), { name: 'AbortError' });
  if (outer?.aborted) throw cancelled();
  return new Promise<Element[]>((resolve, reject) => {
    const running: AbortController[] = [];
    let started = 0, pending = 0, settled = false, failure = 'no answer', stagger: ReturnType<typeof setInterval>, limit: ReturnType<typeof setTimeout>;
    const stop = () => { settled = true; clearInterval(stagger); clearTimeout(limit); outer?.removeEventListener('abort', onAbort); running.forEach(controller => controller.abort()); };
    const onAbort = () => { if (!settled) { stop(); reject(cancelled()); } };
    const launch = () => {
      if (settled || started >= order.length) return;
      const server = order[started++], controller = new AbortController(), timer = setTimeout(() => controller.abort(), 8000);
      running.push(controller); pending++;
      fromServer(server, body, controller.signal).then(elements => {
        if (settled) return;
        preferred = servers.indexOf(server); stop(); resolve(elements);
      }).catch(error => {
        failure = controller.signal.aborted ? 'timed out' : (error as Error).message;
      }).finally(() => {
        clearTimeout(timer); pending--;
        if (settled) return;
        if (started < order.length) launch();
        else if (pending === 0) { stop(); reject(Error(failure)); }
      });
    };
    outer?.addEventListener('abort', onAbort, { once: true });
    limit = setTimeout(() => { if (!settled) { stop(); reject(Error(failure)); } }, 30000);
    stagger = setInterval(launch, 2000);
    launch();
  });
}

// Backup provider: Photon (OpenStreetMap search by Komoot). It matches on names, so it finds fewer unnamed places than Overpass.
const photonSearches: [string, string[]][] = [
  ['school', ['amenity:school']], ['college', ['amenity:college']], ['hospital', ['amenity:hospital']],
  ['pharmacy', ['amenity:pharmacy']], ['restaurant', ['amenity:restaurant']], ['cinema', ['amenity:cinema', 'amenity:theatre']],
];
async function photonAround(lat: number, lon: number, radius: number, outer?: AbortSignal): Promise<Element[]> {
  const dLat = radius / 111000, dLon = radius / (111000 * Math.cos((lat * Math.PI) / 180)), box = `${lon - dLon},${lat - dLat},${lon + dLon},${lat + dLat}`;
  const controller = new AbortController(), abort = () => controller.abort();
  outer?.addEventListener('abort', abort);
  const timer = setTimeout(abort, 12000);
  try {
    const found = await Promise.all(photonSearches.map(async ([word, tags]) => {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(word)}&bbox=${box}&limit=40&lat=${lat}&lon=${lon}${tags.map(tag => '&osm_tag=' + encodeURIComponent(tag)).join('')}`;
      try { const response = await fetch(url, { signal: controller.signal }); return response.ok ? (await response.json()).features || [] : []; } catch { return []; }
    }));
    if (controller.signal.aborted && outer?.aborted) throw Object.assign(Error('Cancelled'), { name: 'AbortError' });
    const elements: Element[] = [];
    for (const feature of found.flat() as { properties: Record<string, string>; geometry: { coordinates: [number, number] } }[]) {
      const p = feature.properties, [x, y] = feature.geometry.coordinates;
      const tags: Record<string, string> = p.name ? { name: p.name } : {};
      if (p.osm_key) tags[p.osm_key] = p.osm_value;
      elements.push({ type: ({ N: 'node', W: 'way', R: 'relation' } as Record<string, string>)[p.osm_type] || 'node', id: Number(p.osm_id), lat: y, lon: x, tags });
    }
    return elements;
  } finally { clearTimeout(timer); outer?.removeEventListener('abort', abort); }
}

// The iSmart Realty server that keeps a saved copy of the landmarks for a published listing.
export type LandmarkServer = { base: string; propertyId: string };

// "Pharmacies" -> "pharmacy", "Libraries" -> "library", "Places of worship" -> "place of worship", "Bus stops" -> "bus stop".
const unnamed = (category: string) => `Unnamed ${categoryInfo(category).label.toLowerCase().replace(/^places of /, 'place of ').replace(/ies$/, 'y').replace(/s$/, '')}`;
const sensible = (value: unknown): value is Place => {
  const place = value as Place;
  return !!place && typeof place.id === 'string' && place.id.length <= 60 && typeof place.name === 'string' && typeof place.category === 'string' && isLandmarkCategory(place.category)
    && [place.lat, place.lon, place.distanceM].every(number => typeof number === 'number' && Number.isFinite(number));
};

// Asks the iSmart Realty server. A few kilobytes come back, already filtered. The server can take a while the first time it sees a listing.
async function fromEstanexa(source: LandmarkServer, radius: number, outer?: AbortSignal): Promise<Place[]> {
  const controller = new AbortController(), abort = () => controller.abort();
  outer?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 35000);
  try {
    const url = new URL(`${source.base.replace(/\/+$/, '')}/api/buyer/landmarks`);
    url.searchParams.set('id', source.propertyId); url.searchParams.set('radius', String(radius));
    const response = await fetch(url.toString(), { signal: controller.signal, credentials: 'omit' });
    const data = await response.json().catch(() => ({})) as { places?: unknown; error?: unknown };
    if (!response.ok) throw Object.assign(Error(typeof data.error === 'string' ? data.error : `HTTP ${response.status}`), { status: response.status });
    if (!Array.isArray(data.places)) throw Error('Unexpected response');
    return data.places.filter(sensible).map(place => ({ ...place, name: place.name.slice(0, 200) || unnamed(place.category) }));
  } finally { clearTimeout(timer); outer?.removeEventListener('abort', abort); }
}

export async function landmarksAround(lat: number, lon: number, radius: number, outer?: AbortSignal, server?: LandmarkServer): Promise<Place[]> {
  if (![lat, lon, radius].every(Number.isFinite) || Math.abs(lat) > 85 || Math.abs(lon) > 180 || !radii.includes(radius as Radius)) throw Error('Choose valid coordinates and a supported search radius.');
  const key = `${lat},${lon},${radius}`;
  return readLandmarks(key, async signal => {
    // A list found in the last day is shown at once, so opening the same property again does not search again.
    const saved = await readSaved(key);
    if (saved) return saved;
    const places = await loadLandmarks(lat, lon, radius, signal, server);
    if (places.length) void writeSaved(key, places);
    return places;
  }, outer);
}

// Asks the Estanexa server and, if it has not answered within 6 seconds (or fails), the public servers directly at the same time.
// The first answer wins, so a slow or blocked server no longer holds the list up.
const savedKey = (key: string) => `landmarks-v2:${key}`, savedFor = 24 * 3600 * 1000;
async function readSaved(key: string): Promise<Place[] | null> {
  try {
    const raw = await AsyncStorage.getItem(savedKey(key));
    const saved = raw ? JSON.parse(raw) as { at: number; places: unknown } : null;
    if (!saved || Date.now() - saved.at > savedFor || !Array.isArray(saved.places)) return null;
    const places = saved.places.filter(sensible);
    return places.length ? places : null;
  } catch { return null; }
}
async function writeSaved(key: string, places: Place[]) {
  try { await AsyncStorage.setItem(savedKey(key), JSON.stringify({ at: Date.now(), places })); } catch { /* storage full or unavailable: the list is simply searched again next time */ }
}

async function loadLandmarks(lat: number, lon: number, radius: number, outer?: AbortSignal, server?: LandmarkServer): Promise<Place[]> {
  if (!server) return loadDirect(lat, lon, radius, outer);
  const viaServer = fromEstanexa(server, radius, outer);
  const backup = new Promise<Place[]>((resolve, reject) => {
    const start = () => { clearTimeout(timer); loadDirect(lat, lon, radius, outer).then(resolve, reject); };
    const timer = setTimeout(start, 6000);
    viaServer.then(() => clearTimeout(timer), start);
  });
  try { return await Promise.any([viaServer, backup]); }
  catch (error) {
    if (outer?.aborted) throw Object.assign(Error('Cancelled'), { name: 'AbortError' });
    const failures = (error as AggregateError).errors || [error];
    throw failures[failures.length - 1];
  }
}

async function loadDirect(lat: number, lon: number, radius: number, outer?: AbortSignal): Promise<Place[]> {
  let elements: Element[];
  try { elements = await firstAnswer(overpassQuery(lat, lon, radius), outer); }
  catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    // Overpass is down or busy: fall back to the Photon search service, which also serves OpenStreetMap data.
    try { elements = await photonAround(lat, lon, radius, outer); }
    catch (second) {
      if ((second as Error).name === 'AbortError') throw second;
      if (!elements!) elements = [];
    }
    if (!elements.length) throw Error(`The free map service that lists landmarks is busy or unavailable right now (${(error as Error).message}). Please try again in a minute.`);
  }
  return landmarkPlaces(elements, lat, lon, radius).map(place => ({ ...place, name: place.name || unnamed(place.category) }));
}

// The official APCRDA plot outline for a CRDA plot code, as longitude/latitude rings.
export async function plotBoundary(code: string): Promise<[number, number][][] | null> {
  const normalized = code.trim().replace(/[\s/\\_.,]+/g, '-').replace(/^-+|-+$/g, '').toUpperCase();
  return readBoundary(normalized, signal => loadBoundary(normalized, signal));
}

async function loadBoundary(code: string, signal: AbortSignal): Promise<[number, number][][] | null> {
  const result = await planningRequest({ action: 'plot', layer: 'plots', code }, signal);
  const geometry = result.features[0]?.geometry as { type?: string; coordinates?: unknown } | undefined;
  if (!geometry?.coordinates) return null;
  const rings: [number, number][][] = [];
  if (geometry.type === 'Polygon') for (const ring of geometry.coordinates as [number, number][][]) rings.push(ring);
  else if (geometry.type === 'MultiPolygon') for (const polygon of geometry.coordinates as [number, number][][][]) for (const ring of polygon) rings.push(ring);
  return rings.length ? rings : null;
}
