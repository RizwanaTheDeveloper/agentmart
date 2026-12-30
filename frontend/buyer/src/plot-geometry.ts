// Plot outlines of a village map, turned into metres around one plot so they can be drawn and compared.
export type Point = [number, number];
export type Shape = { id: string; plotNo: string; rings: Point[][] };
type Feature = { properties?: { ipr_id?: string; plot_no?: string }; geometry?: { type?: string; coordinates?: unknown } | null };

// Longitude and latitude to metres east and north of the origin (close enough over one village).
export function plotShapes(features: unknown, origin: { lat: number; lon: number }): Shape[] {
  const east = 111320 * Math.cos(origin.lat * Math.PI / 180), north = 110574;
  return (Array.isArray(features) ? features as Feature[] : []).map(f => {
    const g = f.geometry, polygons = g?.type === 'MultiPolygon' ? g.coordinates as number[][][][] : g?.type === 'Polygon' ? [g.coordinates as number[][][]] : [];
    return { id: f.properties?.ipr_id || '', plotNo: f.properties?.plot_no || '', rings: polygons.map(p => (p[0] || []).map(([lon, lat]): Point => [(lon! - origin.lon) * east, (lat! - origin.lat) * north])) };
  }).filter(s => s.id && s.rings.some(r => r.length > 2));
}

const toSegment = ([x, y]: Point, [ax, ay]: Point, [bx, by]: Point) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
const near = (points: Point[], ring: Point[], gap: number) => points.filter(p => ring.some((a, i) => i > 0 && toSegment(p, ring[i - 1]!, a) <= gap)).length;

// Plots that share a stretch of boundary: at least two corners of one lie on the other's edge.
export function neighbours(shapes: Shape[], id: string, gap = 3) {
  const own = shapes.find(s => s.id === id)?.rings.flat();
  if (!own) return [];
  return shapes.filter(s => s.id !== id && s.rings.some(ring => {
    const corners = ring.slice(1);
    return near(corners, own, gap) + near(own.slice(1), ring, gap) >= 3;
  }));
}

// The sides of an outline for labelling: edges running nearly the same way count as one side.
export function sides(ring: Point[]) {
  const out: { from: Point; to: Point; length: number; bearing: number }[] = [];
  for (let i = 1; i < ring.length; i++) {
    const from = ring[i - 1]!, to = ring[i]!, length = Math.hypot(to[0] - from[0], to[1] - from[1]), bearing = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const last = out[out.length - 1];
    if (last && Math.abs(Math.atan2(Math.sin(bearing - last.bearing), Math.cos(bearing - last.bearing))) < 0.27) { last.to = to; last.length += length; }
    else if (length > 0) out.push({ from, to, length, bearing });
  }
  return out;
}
