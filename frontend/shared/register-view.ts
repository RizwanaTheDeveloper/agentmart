// Turns any India Property Register answer into blocks both apps can draw: lists of fields, tables and map outlines.
// The API publishes no response schemas, so this reads the shape it is given. Names were already removed on the server.

type Json = Record<string, unknown>;
export type ViewCell = { text: string; url?: string; plot?: string };
export type ViewBlock =
  | { kind: 'fields'; title: string; rows: { label: string; value: ViewCell }[] }
  | { kind: 'table'; title: string; columns: string[]; rows: ViewCell[][]; more: number }
  | { kind: 'map'; title: string; shapes: number[][][]; points: number[][]; count: number };

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
// "reg_no" → "Reg no", "areaSqm" → "Area sqm"
export const viewLabel = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
};
const skip = new Set(['type', 'geometry', 'bbox', 'coordinates']);

// One value as text. Objects show their name or title; plot ids can open the plot record.
function cell(key: string, v: unknown): ViewCell {
  if (v === null || v === undefined || v === '') return { text: '' };
  if (typeof v === 'boolean') return { text: v ? 'Yes' : 'No' };
  if (typeof v === 'number') return { text: Number.isInteger(v) && !/year|lgd|code|id|no$|pin/i.test(key) ? v.toLocaleString('en-IN') : String(v) };
  if (typeof v === 'string') {
    const s = v.length > 400 ? v.slice(0, 400) + '…' : v;
    if (/^https:\/\/\S+$/.test(v)) return { text: /thumbnail/i.test(key) ? 'Preview' : /file|pdf|document/i.test(key) ? 'Open document' : 'Open link', url: v };
    if (key === 'ipr_id' && /^P[0-9A-Fa-f]{16}$/.test(v)) return { text: v, plot: v };
    return { text: s };
  }
  if (Array.isArray(v)) {
    if (v.every(x => typeof x !== 'object' || x === null)) return { text: v.filter(x => x !== null && x !== '').join(', ').slice(0, 400) };
    return { text: `${v.length} ${v.length === 1 ? 'entry' : 'entries'}` };
  }
  if (isObject(v)) {
    const named = ['name', 'title', 'label', 'value', 'code', 'id'].map(k => v[k]).find(x => typeof x === 'string' || typeof x === 'number');
    if (named !== undefined) {
      const unit = typeof v.unit === 'string' ? ' ' + v.unit : '';
      return { text: String(named) + unit };
    }
    const parts = Object.entries(v).filter(([, x]) => typeof x === 'string' || typeof x === 'number').slice(0, 4).map(([k, x]) => `${viewLabel(k)}: ${x}`);
    return { text: parts.join(' · ') };
  }
  return { text: String(v) };
}

// GeoJSON: polygons as rings of [lon, lat], points as [lon, lat].
function collectShapes(geo: unknown, shapes: number[][][], points: number[][]) {
  if (!isObject(geo)) return;
  if (geo.type === 'FeatureCollection' && Array.isArray(geo.features)) { for (const f of geo.features.slice(0, 5000)) collectShapes(f, shapes, points); return; }
  if (geo.type === 'Feature') { collectShapes(geo.geometry, shapes, points); return; }
  const c = geo.coordinates as unknown;
  const ring = (r: unknown) => Array.isArray(r) ? r.filter((p): p is number[] => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number') : [];
  if (geo.type === 'Point' && Array.isArray(c) && typeof c[0] === 'number') points.push(c as number[]);
  else if (geo.type === 'MultiPoint' && Array.isArray(c)) points.push(...ring(c));
  else if ((geo.type === 'Polygon' || geo.type === 'MultiLineString') && Array.isArray(c)) shapes.push(...c.map(ring).filter(r => r.length > 1));
  else if (geo.type === 'LineString') { const r = ring(c); if (r.length > 1) shapes.push(r); }
  else if (geo.type === 'MultiPolygon' && Array.isArray(c)) { for (const poly of c) if (Array.isArray(poly)) shapes.push(...poly.map(ring).filter(r => r.length > 1)); }
  else if (geo.type === 'GeometryCollection' && Array.isArray(geo.geometries)) for (const g of geo.geometries) collectShapes(g, shapes, points);
}
const isGeo = (v: unknown) => isObject(v) && typeof v.type === 'string' && ['FeatureCollection', 'Feature', 'Polygon', 'MultiPolygon', 'Point', 'LineString', 'MultiLineString', 'GeometryCollection'].includes(v.type) && ('features' in v || 'geometry' in v || 'coordinates' in v || 'geometries' in v);

export function viewBlocks(data: unknown, title: string): ViewBlock[] {
  const blocks: ViewBlock[] = [];
  const shapes: number[][][] = [], points: number[][] = [];
  let mapped = 0;
  function walk(value: unknown, heading: string, depth: number) {
    if (blocks.length > 60) return;
    if (isGeo(value)) { collectShapes(value, shapes, points); mapped += isObject(value) && Array.isArray(value.features) ? value.features.length : 1; return; }
    if (Array.isArray(value)) {
      const items = value.filter(isObject);
      if (!items.length) { if (value.length) blocks.push({ kind: 'fields', title: heading, rows: [{ label: heading, value: cell(heading, value) }] }); return; }
      if (items.every(isGeo)) { for (const g of items) collectShapes(g, shapes, points); mapped += items.length; return; }
      // Columns: the keys most rows have, first seen first, up to 8.
      const counts = new Map<string, number>();
      for (const item of items.slice(0, 100)) for (const [k, v] of Object.entries(item)) if (!skip.has(k) && v !== null && v !== '' && !isGeo(v)) counts.set(k, (counts.get(k) || 0) + 1);
      const columns = [...counts.entries()].filter(([, n]) => n >= Math.min(3, items.length) * 0.5).slice(0, 8).map(([k]) => k);
      for (const item of items) if (isGeo(item.geometry)) { collectShapes(item.geometry, shapes, points); mapped++; }
      blocks.push({ kind: 'table', title: heading, columns: columns.map(viewLabel), rows: items.slice(0, 200).map(item => columns.map(k => cell(k, item[k]))), more: Math.max(0, items.length - 200) });
      return;
    }
    if (!isObject(value)) return;
    const rows: { label: string; value: ViewCell }[] = [], nested: [string, unknown][] = [];
    for (const [k, v] of Object.entries(value)) {
      if (k === 'answer_part') continue; // shown as "Load the rest"
      if (k === 'geometry' || k === 'boundary') { if (isGeo(v)) { collectShapes(v, shapes, points); mapped++; } continue; }
      if (isGeo(v)) { collectShapes(v, shapes, points); mapped++; continue; }
      if (Array.isArray(v) && v.some(isObject)) nested.push([k, v]);
      else if (isObject(v) && depth < 3 && Object.keys(v).length > 4) nested.push([k, v]);
      else { const c = cell(k, v); if (c.text) rows.push({ label: viewLabel(k), value: c }); }
    }
    if (rows.length) blocks.push({ kind: 'fields', title: heading, rows });
    for (const [k, v] of nested) walk(v, viewLabel(k), depth + 1);
  }
  walk(data, title, 0);
  if (shapes.length || points.length) blocks.unshift({ kind: 'map', title: 'Map', shapes: shapes.slice(0, 3000), points: points.slice(0, 3000), count: mapped });
  return blocks;
}

// The outlines as SVG path data in a width × height box, keeping the map's proportions (longitude scaled by the latitude).
export function viewMapPaths(block: Extract<ViewBlock, { kind: 'map' }>, width: number, height: number) {
  const all = [...block.shapes.flat(), ...block.points];
  if (!all.length) return { paths: [] as string[], dots: [] as [number, number][] };
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of all) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  const k = Math.cos(((s + n) / 2) * Math.PI / 180) || 1, spanX = Math.max((e - w) * k, 1e-6), spanY = Math.max(n - s, 1e-6);
  const scale = Math.min((width - 16) / spanX, (height - 16) / spanY), ox = (width - spanX * scale) / 2, oy = (height - spanY * scale) / 2;
  const at = ([x, y]: number[]): [number, number] => [ox + (x - w) * k * scale, oy + (n - y) * scale];
  const paths = block.shapes.map(r => r.map((p, i) => { const [x, y] = at(p); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('') + 'Z');
  return { paths, dots: block.points.map(at) };
}

// "Load the next part" for long answers the API splits (answer_part), and the page number for lists.
export function viewNextPart(data: unknown): number | undefined {
  if (!isObject(data) || !isObject(data.answer_part)) return undefined;
  const p = data.answer_part, part = Number(p.part), parts = Number(p.parts ?? p.of ?? p.total);
  return Number.isFinite(part) && Number.isFinite(parts) && part < parts ? part + 1 : undefined;
}
