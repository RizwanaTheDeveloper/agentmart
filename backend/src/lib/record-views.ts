// The records of the buyer's Legal page: each record costs a buyer coins the first time it is viewed (COIN_COSTS.landRecordView
// for a land record, COIN_COSTS.reraView for the RERA tiles, COIN_COSTS.recordView for every other tile), and is free for that buyer ever after. A record is one tile with one set of details (survey number,
// deed, tax number and so on).
import type { Database } from '../types';
import { COIN_COSTS, ensureCoins, refundCoins, spendCoins } from './coins';

// The tiles (frontend/buyer/src/RecordServices.tsx) and the register tools each one opens.
const recordTiles: Record<string, string[]> = {
  'land-record': ['village-plots', 'plot'],
  'property-history': ['plot-lookup'],
  'plot-report': ['plot-lookup'],
  'court-cases': ['village-plots', 'plot'],
  'city-tax': ['tax'],
  'panchayat-tax': ['village-houses'],
  'disputed-land': ['village-cases'],
  'restricted-land': ['village-layers'],
  deeds: ['deed-lookup'],
  'land-rates': ['village-rates'],
  'building-plan': ['building-lookup'],
  'rera-project': ['rera-project'],
  'rera-agent': ['rera-agents'],
};

// 'plot-report' is the Land record tile; 'land-record' opens one plot's record from the survey page.
export const recordCost = (tile: string) => tile === 'plot-report' || tile === 'land-record' ? COIN_COSTS.landRecordView : tile.startsWith('rera-') ? COIN_COSTS.reraView : COIN_COSTS.recordView;

// The Court cases tile uses the plot record too, at the lower price, so only the case fields of it are sent.
export const casesOnly = (data: Record<string, unknown>) =>
  Object.fromEntries(['plot_no', 'court_cases', 'revenue_court_cases', 'court_cases_status'].filter(name => name in data).map(name => [name, data[name]]));

// The tile a tool request belongs to, or "" when the tool is not one of these records. Land record and Court cases use the
// same tools, so the app says which one in `view`.
export function recordTile(tool: string, view: string | null) {
  if (view && Object.hasOwn(recordTiles, view) && recordTiles[view].includes(tool)) return view;
  return Object.keys(recordTiles).find(id => recordTiles[id].includes(tool)) || '';
}

// One record's name in the buyer's account: the tile and what was asked for, however it was spaced or capitalised.
// A chosen place code replaces the typed name, and paging does not make a new record.
export function recordKey(tile: string, query: URLSearchParams) {
  const parts = [...query.entries()]
    .filter(([name, value]) => value.trim() && !['tool', 'view', 'unlock', 'page', 'part', 'geometry'].includes(name) && !query.get(`${name}_code`))
    .map(([name, value]) => `${name}=${value.toLowerCase().replace(/\s+/g, '')}`)
    .sort();
  return `${tile}|${parts.join('&')}`;
}

export const plotKey = (tile: string, plotId: string) => `${tile}|plot:${plotId.toUpperCase()}`;

// Whether an answer holds a record. Nothing found is not charged.
export function recordFound(data: unknown) {
  if (data === null || data === undefined) return false;
  if (Array.isArray(data)) return data.length > 0;
  if (typeof data !== 'object') return true;
  const lists = Object.values(data).filter(Array.isArray);
  return 'plot_no' in data || !lists.length || lists.some(list => list.length > 0);
}

export async function ownsRecord(db: Database, userId: string, key: string) {
  await ensureCoins(db);
  return !!(await db.prepare('SELECT record_key FROM buyer_record_views WHERE user_id=? AND record_key=?').bind(userId, key).first());
}

export async function keepRecord(db: Database, userId: string, key: string) {
  const result = await db.prepare('INSERT OR IGNORE INTO buyer_record_views(user_id,record_key,created) VALUES(?,?,?)').bind(userId, key, new Date().toISOString()).run();
  return result.meta.changes > 0;
}

// Charges for a record the buyer does not have yet. Returns false when there are not enough coins.
export async function buyRecord(db: Database, userId: string, key: string, tile: string) {
  if (await ownsRecord(db, userId, key)) return true;
  const cost = recordCost(tile);
  if (!(await spendCoins(db, userId, cost, 'register-view', tile))) return false;
  // Two requests for the same record at once: only one of them pays.
  if (!(await keepRecord(db, userId, key))) await refundCoins(db, userId, cost, tile);
  return true;
}

// Property history opens with the plot, its loans and its record changes. Deeds, court cases and restricted land have
// tiles of their own, so each of these sections is paid for separately.
const historySections: Record<string, string[]> = {
  deeds: ['deeds'],
  cases: ['court_cases', 'revenue_court_cases'],
  restricted: ['restricted_land'],
};
// Everything the history screen shows without an extra payment. Other fields of the plot record are not sent.
const historyBasics = ['resolved_village', 'other_villages', 'plot_no', 'area_sqm', 'land_class', 'charges', 'mutations'];
const entries = (v: unknown) => Array.isArray(v) ? v.length : v && typeof v === 'object' ? (Object.keys(v).length ? 1 : 0) : v ? 1 : 0;

// The history as this buyer may see it. `unlock` buys one section; `short` means there were not enough coins for it.
// An app too old to sell sections is told to update, so a withheld section never reads as "none listed".
export async function historyView(db: Database, userId: string, key: string, data: Record<string, unknown>, unlock: string, oldApp: boolean) {
  const shown: Record<string, unknown> = Object.fromEntries(historyBasics.filter(name => name in data).map(name => [name, data[name]]));
  const locked: { id: string; count: number }[] = [];
  let short = false;
  for (const [id, fields] of Object.entries(historySections)) {
    const count = fields.reduce((sum, name) => sum + entries(data[name]), 0);
    let open = !count || (await ownsRecord(db, userId, `${key}#${id}`));
    if (!open && unlock === id) {
      open = await buyRecord(db, userId, `${key}#${id}`, 'property-history');
      short = !open;
    }
    if (open) for (const name of fields) { if (name in data) shown[name] = data[name]; }
    else {
      locked.push({ id, count });
      if (oldApp) for (const name of fields) shown[name] = 'Update the app to open this section.';
    }
  }
  // The source's own page shows every section, so its link comes with the full history only.
  if (!locked.length && 'url' in data) shown.url = data.url;
  return { data: shown, locked, short };
}
