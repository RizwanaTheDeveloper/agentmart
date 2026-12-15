// Landmark search logic shared by the Buyer app and the server: what to ask OpenStreetMap, and how to turn its answer into places.
// No imports and no platform code, so both sides (and the tests) can load it.
export const landmarkRadii = [1000, 3000, 5000] as const;

export type LandmarkElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
export type LandmarkPlace = { id: string; name: string; category: string; lat: number; lon: number; distanceM: number };

// Public Overpass servers, tried one at a time.
export const overpassServers = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

// Only the six requested categories are shown in the buyer list and map.
export const landmarkCategoryKeys = ['school', 'college', 'hospital', 'pharmacy', 'restaurant', 'cinema'] as const;
const knownCategories = new Set<string>(landmarkCategoryKeys);
export const isLandmarkCategory = (category: string) => knownCategories.has(category);

export function landmarkDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = (x: number) => (x * Math.PI) / 180, a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function overpassQuery(lat: number, lon: number, radius: number) {
  const around = `(around:${radius},${lat},${lon})`;
  return `[out:json][timeout:25];(`
    + `nwr${around}[amenity~"^(school|college|hospital|pharmacy|restaurant|cinema|theatre)$"];`
    + `);out center tags 1000;`;
}

// Turns raw OpenStreetMap elements into the places shown to buyers: classified, within the radius, de-duplicated, nearest first.
// A place without a name has an empty name, and the caller decides how to label it.
export function landmarkPlaces(elements: LandmarkElement[], lat: number, lon: number, radius: number): LandmarkPlace[] {
  const seen = new Set<string>(), places: LandmarkPlace[] = [];
  for (const element of elements) {
    const point = element.center || (element.lat !== undefined && element.lon !== undefined ? { lat: element.lat, lon: element.lon } : null), tags = element.tags || {};
    if (!point) continue;
    const kind = tags.amenity === 'theatre' ? 'cinema' : tags.amenity || '';
    if (!isLandmarkCategory(kind)) continue;
    const name = tags.name || tags['name:en'] || tags['name:te'] || '';
    const distanceM = landmarkDistance(lat, lon, point.lat, point.lon);
    if (distanceM > radius) continue;
    const dedupe = `${kind}|${name}|${Math.round(point.lat * 2000)}|${Math.round(point.lon * 2000)}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    places.push({ id: `${element.type}/${element.id}`, name, category: kind, lat: point.lat, lon: point.lon, distanceM });
  }
  places.sort((a, b) => a.distanceM - b.distanceM);
  return places;
}

// --- OpenStreetMap map-data service (a backup when Overpass is unreachable) ---

// Bounding boxes ("minLon,minLat,maxLon,maxLat") covering the radius: one box, or a 2 x 2 grid for large areas (the service refuses boxes with too many nodes).
export function osmApiBoxes(lat: number, lon: number, radius: number, parts: 1 | 4): string[] {
  const dLat = radius / 111320, dLon = radius / (111320 * Math.cos((lat * Math.PI) / 180));
  const minLat = lat - dLat, maxLat = lat + dLat, minLon = lon - dLon, maxLon = lon + dLon, f = (n: number) => n.toFixed(6);
  if (parts === 1) return [`${f(minLon)},${f(minLat)},${f(maxLon)},${f(maxLat)}`];
  const midLat = (minLat + maxLat) / 2, midLon = (minLon + maxLon) / 2;
  return [[minLon, minLat, midLon, midLat], [midLon, minLat, maxLon, midLat], [minLon, midLat, midLon, maxLat], [midLon, midLat, maxLon, maxLat]].map(box => box.map(f).join(','));
}

const tokenPattern = /<(\/?)(node|way|relation|tag|nd)\b([^>]*?)(\/?)>/g;
const attribute = (attributes: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1];
const decode = (value: string) => value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity: string) => {
  if (entity[0] === '#') { const code = entity[1] === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10); return Number.isFinite(code) ? String.fromCodePoint(code) : ''; }
  return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[entity];
});
const isLandmark = (tags: Record<string, string>) => !!(tags.amenity || tags.shop || tags.leisure || tags.tourism || tags.historic || tags.office || tags.railway === 'station' || tags.highway === 'bus_stop');

// Reads the XML answer of OpenStreetMap's map-data service. Only nodes and ways that look like landmarks are kept; a way's position is the average of its nodes.
export function parseOsmXml(xml: string): LandmarkElement[] {
  const found: LandmarkElement[] = [], positions = new Map<string, [number, number]>();
  let current: { kind: string; id: string; lat?: number; lon?: number; refs: string[]; tags: Record<string, string> } | null = null;
  const finish = () => {
    const element = current; current = null;
    if (!element || !isLandmark(element.tags)) return;
    if (element.kind === 'node' && element.lat !== undefined && element.lon !== undefined) found.push({ type: 'node', id: Number(element.id), lat: element.lat, lon: element.lon, tags: element.tags });
    if (element.kind === 'way') {
      let sumLat = 0, sumLon = 0, count = 0;
      for (const ref of element.refs.slice(0, 300)) { const point = positions.get(ref); if (point) { sumLat += point[0]; sumLon += point[1]; count++; } }
      if (count) found.push({ type: 'way', id: Number(element.id), center: { lat: sumLat / count, lon: sumLon / count }, tags: element.tags });
    }
  };
  tokenPattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(xml))) {
    const [, closing, name, attributes, selfClosing] = match;
    if (closing) { if (name === 'node' || name === 'way' || name === 'relation') finish(); continue; }
    if (name === 'tag') { const key = attribute(attributes, 'k'); if (current && key) current.tags[key] = decode(attribute(attributes, 'v') || ''); continue; }
    if (name === 'nd') { const ref = attribute(attributes, 'ref'); if (current && ref) current.refs.push(ref); continue; }
    finish();
    const id = attribute(attributes, 'id') || '';
    current = { kind: name, id, refs: [], tags: {} };
    if (name === 'node') {
      const lat = Number(attribute(attributes, 'lat')), lon = Number(attribute(attributes, 'lon'));
      if (Number.isFinite(lat) && Number.isFinite(lon)) { current.lat = lat; current.lon = lon; positions.set(id, [lat, lon]); }
    }
    if (selfClosing) finish();
  }
  finish();
  return found;
}
