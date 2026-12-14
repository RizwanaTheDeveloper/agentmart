// AgentMart does not keep recorded sale prices over the years, so the price forecast needs a history to start from.
// This builds an ESTIMATED history for one property: it ends at that property's own asking price, and the yearly growth
// before it depends on the property type, its price per sq ft against nearby listings, the locality's price tier, its area and the property itself. The same property always gets the same history,
// and different properties get different ones. It is an estimate for the forecast, not a record of real past prices.
import { areaSqFt, buildContext, localityOf } from '../../shared/property-filters';

type Basis = { id: string; type?: string; purpose?: string; price: number; area?: number; unit?: string; city?: string; locality?: string };
type Rec = Parameters<typeof areaSqFt>[0];
const asRec = (p: Basis) => p as unknown as Rec;
const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Typical yearly price growth by property type: land has grown fastest, built property a little slower.
const typeGrowth: Record<string, number> = { Plot: 0.11, 'Farm land': 0.09, House: 0.08, Apartment: 0.07, Commercial: 0.08 };

// Small, repeatable pseudo-random numbers from text (FNV-1a hash, then mulberry32), so a property always gets the same history.
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How the property's price, area and location change its yearly growth (about -4% to +4%).
// - Price per sq ft against similar listings in the same locality (or city): dearer than neighbours grows slower, cheaper grows faster.
// - The locality's price tier across all listings: premium areas are mature, affordable ones are still catching up.
// - Area: bigger holdings have a little more room to appreciate.
function locationAdjustment(property: Basis, others: Basis[]): number {
  const sqft = areaSqFt(asRec(property));
  const ppsf = sqft > 0 ? property.price / sqft : NaN;
  const sale = others.filter(o => o.id !== property.id && lower(o.purpose) !== 'rent' && o.price > 0);
  const sameCity = (o: Basis) => lower(o.city) === lower(property.city);
  const sameLocality = (o: Basis) => sameCity(o) && lower(localityOf(asRec(o))) === lower(localityOf(asRec(property)));
  const perSqFt = (list: Basis[]) => list.map(o => o.price / areaSqFt(asRec(o))).filter(v => Number.isFinite(v) && v > 0);
  let peers = perSqFt(sale.filter(sameLocality));
  if (peers.length < 2) peers = perSqFt(sale.filter(sameCity));
  let adjust = 0;
  if (Number.isFinite(ppsf) && ppsf > 0 && peers.length >= 2) {
    adjust += Math.max(-0.02, Math.min(0.02, -Math.log(ppsf / median(peers)) * 0.03));
  }
  const tier = buildContext([property, ...sale].map(asRec)).tierOf(asRec(property));
  if (tier === 0) adjust += 0.01; else if (tier === 2) adjust -= 0.01;
  if (sqft > 0) adjust += Math.max(-0.005, Math.min(0.005, (Math.log10(sqft) - 3.2) * 0.005));
  return adjust;
}

export function estimatePriceHistory(property: Basis, others: Basis[] = [], points = 30): number[] {
  const end = Math.max(1, Math.round(property.price));
  const base = (typeGrowth[property.type || ''] ?? 0.08) + locationAdjustment(property, others);
  // Up to ±1% for the locality and ±1% for the individual property, so neighbours differ a little and different areas differ more.
  const locality = ((hash(`${(property.city || '').toLowerCase()}|${(property.locality || '').toLowerCase()}`) % 21) - 10) / 1000;
  const own = ((hash(property.id) % 21) - 10) / 1000;
  const next = random(hash(`${property.id}|${property.type || ''}`));
  const prices = new Array<number>(points);
  prices[points - 1] = end;
  for (let i = points - 1; i > 0; i--) {
    // Year-to-year ups and downs of up to ±3%, so the line is not a smooth curve.
    const yearly = Math.min(0.25, Math.max(-0.03, base + locality + own + (next() - 0.5) * 0.06));
    prices[i - 1] = prices[i] / (1 + yearly);
  }
  return prices.map(value => Math.max(1, Math.round(value)));
}
