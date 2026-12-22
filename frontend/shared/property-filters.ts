import { MANDALS } from './mandals';
import { OTHER_DISTRICTS } from './districts';
import { moveInCost } from './property-fields';

// Property search filters shared by the Buyer app and Seller Studio. Pure logic, no UI: both apps render their own controls
// and call matchesFilters(). Seller-entered facts (builder, possession, project, ...) live in `insights` (Buyer) / `insights` or the
// record itself (Seller), so every lookup goes through field().

export type PropertyFilters = {
  search: string; state?: string; district?: string; city: string; locality: string; project: string; landmark: string;
  types: string[]; bhk: string[]; minPrice: string; maxPrice: string;
  possession: string; timeline: string; builder: string; builderGrade: string; categories: string[];
  localityCategory: string; microMarket: string; rating: string; minArea: string; maxArea: string; booking: string; priceSegment: string;
  maxAdvance: string; maxMoveIn: string;
};
export const emptyFilters: PropertyFilters = {
  search: '', state: '', district: '', city: '', locality: '', project: '', landmark: '', types: [], bhk: [], minPrice: '', maxPrice: '',
  possession: '', timeline: '', builder: '', builderGrade: '', categories: [],
  localityCategory: '', microMarket: '', rating: '', minArea: '', maxArea: '', booking: '', priceSegment: '',
  maxAdvance: '', maxMoveIn: '',
};

export const typeOptions = ['Apartment / Flat', 'Independent House / Villa', 'Plot / Land', 'Builder Floor', 'Studio Apartment', 'Serviced Apartments', 'Commercial'];
export const bhkOptions = ['1 RK', '1 BHK', '1.5 BHK', '2 BHK', '2.5 BHK', '3 BHK', '3.5 BHK', '4 BHK', '4+ BHK'];
export const possessionOptions = ['Ready to Move', 'Under Construction'];
export const timelineOptions = ['Ready to Move', 'Within 1 year', 'Within 2 years', 'Within 3 years', 'Within 5 years'];
export const builderGradeOptions = ['Grade A Builders', 'Grade B Builders'];
export const categoryOptions = ['Luxury Homes', 'Trending', 'Ready to Move', 'New Launch', 'Fast Selling'];
export const localityCategoryOptions = ['Affordable Localities', 'Mid Segment Localities', 'Premium Localities'];
export const ratingOptions = ['4+ Star', '3+ Star', '2+ Star', '1+ Star'];
export const bookingOptions = ['New Booking', 'Resale'];
export const advanceFilterOptions = ['1', '2', '3', '6', '10'];
export const priceSegmentOptions = ['Budget segment', 'Mid segment', 'Premium segment'];

type Rec = Record<string, any>;
const text = (value: unknown) => (value === undefined || value === null ? '' : String(value)).trim();
const lower = (value: unknown) => text(value).toLowerCase();
const num = (value: unknown) => { const n = Number(String(value ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) && text(value) ? n : NaN; };
/** A seller-entered fact: looked up in `insights` first, then on the record itself. */
export const field = (p: Rec, key: string): any => p?.insights?.[key] ?? p?.details?.[key] ?? p?.[key];

// Listings are saved with a district but usually no state. The state is then worked out from the district, but only when that
// district name belongs to exactly one state (names like Aurangabad or Bilaspur exist in two, so those stay blank).
const stateByDistrict = (() => {
  const found = new Map<string, string | null>();
  const add = (state: string, district: string) => { const k = district.trim().toLowerCase(); found.set(k, found.has(k) && found.get(k) !== state ? null : state); };
  for (const state of Object.keys(MANDALS)) for (const district of Object.keys(MANDALS[state])) add(state, district);
  for (const state of Object.keys(OTHER_DISTRICTS)) for (const district of OTHER_DISTRICTS[state]) add(state, district);
  return found;
})();
export const stateOf = (p: Rec): string => text(field(p, 'state')) || stateByDistrict.get(lower(field(p, 'district'))) || '';
export const localityOf = (p: Rec) => text(p.locality ?? p.village);
const bhkOf = (p: Rec) => num(p.bedrooms ?? p.bhk);
/** Area in square feet, whatever unit the listing uses. */
export function areaSqFt(p: Rec): number {
  const area = Number(p.area), unit = lower(p.unit);
  if (!Number.isFinite(area)) return NaN;
  if (/yd|yard/.test(unit)) return area * 9;
  if (/acre/.test(unit)) return area * 43560;
  if (/cent/.test(unit)) return area * 435.6;
  if (/sq ?m|m2|meter/.test(unit)) return area * 10.7639;
  return area;
}

function typeMatches(p: Rec, option: string): boolean {
  const kind = lower(p.type), sub = `${lower(field(p, 'propertySubtype'))} ${lower(p.title)}`;
  switch (option) {
    case 'Apartment / Flat': return kind === 'apartment' && !/studio|serviced|builder floor/.test(sub);
    case 'Independent House / Villa': return kind === 'house' || /villa/.test(kind);
    case 'Plot / Land': return kind === 'plot' || kind === 'farm land' || /land/.test(kind);
    case 'Builder Floor': return /builder floor/.test(kind) || /builder floor/.test(sub);
    case 'Studio Apartment': return /studio/.test(kind) || /studio/.test(sub) || (kind === 'apartment' && bhkOf(p) === 0);
    case 'Serviced Apartments': return /serviced/.test(kind) || /serviced/.test(sub);
    case 'Commercial': return /commercial|shop|office|warehouse/.test(kind);
    default: return true;
  }
}
function bhkMatches(p: Rec, option: string): boolean {
  const n = bhkOf(p), config = lower(field(p, 'configuration'));
  if (option === '1 RK') return /1 ?rk/.test(config) || /1 ?rk/.test(lower(p.title));
  if (option === '4+ BHK') return n >= 4;
  return n === parseFloat(option);
}
function isReady(p: Rec): boolean {
  const stage = lower(field(p, 'constructionStatus'));
  return /ready|completed|possession|resale/.test(stage) && !/under|progress|upcoming/.test(stage);
}
function monthsToPossession(p: Rec): number {
  if (isReady(p)) return 0;
  const date = text(field(p, 'possessionDate'));
  const when = date ? new Date(date) : null;
  if (when && !Number.isNaN(when.getTime())) return Math.max(0, (when.getTime() - Date.now()) / (30.44 * 86400000));
  return NaN;
}

/** Locality tiers worked out from the listings themselves: price per sq ft of each locality, split into thirds. */
export type FilterContext = { tierOf: (p: Rec) => 0 | 1 | 2 | null };
export function buildContext(all: Rec[]): FilterContext {
  const perLocality = new Map<string, number[]>();
  for (const p of all) {
    const sqft = areaSqFt(p), key = `${lower(p.city)}|${lower(localityOf(p))}`;
    if (p.purpose && p.purpose !== 'Sale') continue;
    if (!(sqft > 0) || !(Number(p.price) > 0)) continue;
    perLocality.set(key, [...(perLocality.get(key) || []), Number(p.price) / sqft]);
  }
  const medians = [...perLocality.entries()].map(([key, values]) => { const sorted = [...values].sort((a, b) => a - b); return [key, sorted[Math.floor(sorted.length / 2)]] as const; });
  const ranked = medians.map(([, m]) => m).sort((a, b) => a - b);
  const low = ranked[Math.floor(ranked.length / 3)], high = ranked[Math.floor(ranked.length * 2 / 3)];
  const byKey = new Map(medians);
  return { tierOf: p => { const m = byKey.get(`${lower(p.city)}|${lower(localityOf(p))}`); if (m === undefined || ranked.length < 2) return null; return m < low ? 0 : m < high ? 1 : 2; } };
}

export function activeFilterCount(f: PropertyFilters): number {
  const { search: _search, ...rest } = f;
  return Object.values(rest).filter(value => (Array.isArray(value) ? value.length > 0 : !!value)).length;
}

export function matchesFilters(p: Rec, f: PropertyFilters, ctx: FilterContext): boolean {
  const needle = lower(f.search);
  if (needle && ![p.title, p.city, localityOf(p), field(p, 'projectName'), field(p, 'builder'), p.plotCode, p.survey].map(lower).join(' ').includes(needle)) return false;
  if (f.state && lower(stateOf(p)) !== lower(f.state)) return false;
  if (f.district && lower(field(p, 'district')) !== lower(f.district)) return false;
  if (f.city && lower(p.city) !== lower(f.city)) return false;
  if (f.locality && !lower(localityOf(p)).includes(lower(f.locality))) return false;
  if (f.project && !lower(field(p, 'projectName')).includes(lower(f.project))) return false;
  if (f.landmark) {
    const haystack = [field(p, 'landmark'), p.description, ...(p.highlights || []), ...(p.amenities || [])].map(lower).join(' ');
    if (!haystack.includes(lower(f.landmark))) return false;
  }
  if (f.types.length && !f.types.some(option => typeMatches(p, option))) return false;
  if (f.bhk.length && !f.bhk.some(option => bhkMatches(p, option))) return false;
  const price = Number(p.price), min = num(f.minPrice), max = num(f.maxPrice);
  if (Number.isFinite(min) && !(price >= min)) return false;
  if (Number.isFinite(max) && !(price <= max)) return false;
  if (f.possession === 'Ready to Move' && !isReady(p)) return false;
  if (f.possession === 'Under Construction' && (isReady(p) || !text(field(p, 'constructionStatus')))) return false;
  if (f.timeline) {
    const months = monthsToPossession(p), limit = f.timeline === 'Ready to Move' ? 0 : parseInt(f.timeline.replace(/\D/g, ''), 10) * 12;
    if (!Number.isFinite(months) || months > limit) return false;
  }
  if (f.builder && !lower(field(p, 'builder')).includes(lower(f.builder))) return false;
  if (f.builderGrade && !lower(field(p, 'builderGrade')).includes(f.builderGrade.split(' ')[1].toLowerCase())) return false;
  if (f.categories.length) {
    const tags = [].concat(field(p, 'categories') || [] as never).map(lower).join('|') + '|' + lower(field(p, 'category'));
    const ok = (name: string) => name === 'Ready to Move' ? isReady(p) || tags.includes('ready')
      : name === 'Luxury Homes' ? tags.includes('luxury') : name === 'Trending' ? tags.includes('trending')
      : name === 'New Launch' ? tags.includes('new launch') || lower(field(p, 'listingKind')).includes('new')
      : tags.includes('fast');
    if (!f.categories.some(ok)) return false;
  }
  if (f.localityCategory) {
    const stated = lower(field(p, 'localityCategory')), tier = ctx.tierOf(p), want = ['affordable', 'mid', 'premium'].findIndex(word => lower(f.localityCategory).startsWith(word));
    if (stated ? !stated.startsWith(['affordable', 'mid', 'premium'][want]) : tier !== want) return false;
  }
  if (f.priceSegment) {
    const tier = ctx.tierOf(p), want = ['budget', 'mid', 'premium'].findIndex(word => lower(f.priceSegment).startsWith(word));
    if (tier !== want) return false;
  }
  if (f.microMarket && lower(field(p, 'microMarket')) !== lower(f.microMarket)) return false;
  if (f.rating && !(num(field(p, 'localityRating')) >= parseInt(f.rating, 10))) return false;
  const sqft = areaSqFt(p), minArea = num(f.minArea), maxArea = num(f.maxArea);
  if (Number.isFinite(minArea) && !(sqft >= minArea)) return false;
  if (Number.isFinite(maxArea) && !(sqft <= maxArea)) return false;
  if (f.maxAdvance || f.maxMoveIn) {
    // Rental filters: advance in months of rent, and the total a tenant pays to move in. A listing that does not state its terms does not match.
    const cost = p.purpose === 'Rent' ? moveInCost(Number(p.price), p.insights) : undefined, maxAdv = num(f.maxAdvance), maxIn = num(f.maxMoveIn);
    if (!cost) return false;
    if (Number.isFinite(maxAdv) && cost.advanceMonths > maxAdv) return false;
    if (Number.isFinite(maxIn) && cost.total > maxIn) return false;
  }
  if (f.booking) {
    const kind = lower(field(p, 'listingKind')), resale = /resale/.test(kind);
    if (f.booking === 'Resale' ? !resale : (resale || !kind)) return false;
  }
  return true;
}

/** Distinct, sorted values of a seller-entered field across the listings, for suggestion lists. */
export function distinct(all: Rec[], read: (p: Rec) => unknown): string[] {
  const seen = new Map<string, string>();
  for (const p of all) { const v = text(read(p)); if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v); }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
