import { createPool, PostgresDatabase } from '../../frontend/seller/lib/render-postgres.mjs';
import { readFileSync } from 'node:fs';

// Adds two published rental houses, with advance and commission terms, to the seller workspace that already holds the properties.
// Safe to run again: a house that is already there is left alone (fixed ids), so later edits are never overwritten.
//   node scripts/seed-rental-houses.mjs
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
const url = new URL(process.env.DATABASE_URL || env.DATABASE_URL); url.search = '';
const pool = createPool(url.toString().replace('?', '') + '?sslmode=no-verify');
const now = new Date().toISOString();

const houses = [
  { id: 'rental-house-mangalagiri-1', payload: {
    title: '3 BHK independent house for rent, Mangalagiri', type: 'House', purpose: 'Rent', price: 22000, area: 1800, unit: 'sq ft', bhk: 3, bedrooms: 3, facing: 'East',
    city: 'Guntur', district: 'Guntur', mandal: 'Mangalagiri', village: 'Mangalagiri', state: 'Andhra Pradesh', lat: 16.4307, lon: 80.5525, geoConfirmed: true, geoSource: 'Manual',
    description: 'Well-kept independent house near the NH-16 service road, a short walk from the market and schools. Ready to move in.',
    highlights: ['Ready to move', 'Covered car parking', 'Borewell and municipal water'], amenities: 'Car parking, Borewell, Power backup, Garden',
    insights: { furnishing: 'Semi-furnished', baths: 3, parking: 1, floor: 0, totalFloors: 2, age: 6, builtUpArea: 1800, plotArea: 2400, water: 'Both', power: 'With backup',
      advanceMonths: '3', commissionType: '15 days rent', commissionPaidBy: 'Tenant', leaseMonths: 11, rentIncreasePct: 5, lockInMonths: 6, noticeDays: 30, maintenanceIncluded: 'No', preferredTenants: 'Family' } } },
  { id: 'rental-house-tadepalli-2', payload: {
    title: '2 BHK house for rent near Tadepalli', type: 'House', purpose: 'Rent', price: 15000, area: 1100, unit: 'sq ft', bhk: 2, bedrooms: 2, facing: 'North',
    city: 'Vijayawada', district: 'Guntur', mandal: 'Tadepalli', village: 'Tadepalli', state: 'Andhra Pradesh', lat: 16.4745, lon: 80.6017, geoConfirmed: true, geoSource: 'Manual',
    description: 'Compact, airy house in a quiet lane close to the Krishna river bank road and bus stop. Suitable for a small family or working professionals.',
    highlights: ['Quiet lane', 'Near bus stop', 'Maintenance included'], amenities: 'Two-wheeler parking, Borewell',
    insights: { furnishing: 'Unfurnished', baths: 2, parking: 1, floor: 0, totalFloors: 1, age: 10, builtUpArea: 1100, plotArea: 1500, water: 'Borewell', power: 'Available',
      advanceMonths: '2', commissionType: '1 month rent', commissionPaidBy: 'Split equally', leaseMonths: 11, rentIncreasePct: 5, lockInMonths: 3, noticeDays: 30, maintenanceIncluded: 'Yes', preferredTenants: 'Anyone' } } },
];

try {
  const db = new PostgresDatabase(pool);
  const spaces = (await db.prepare("SELECT workspace_id, COUNT(*) AS n FROM seller_records WHERE kind='property' GROUP BY workspace_id ORDER BY n DESC").all()).results;
  if (!spaces.length) throw Error('No seller workspace with properties was found.');
  const workspaceId = spaces[0].workspace_id;
  const phone = '9000000001';
  for (const h of houses) {
    const payload = { ...h.payload, status: 'Available', published: true, views: 0, seller: 'AgentMart sample rentals', phone, branchId: '', assignedTo: '', privateNotes: '', photo: '', photos: [] };
    const r = await db.prepare('INSERT OR IGNORE INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,?,?,?,?,?)')
      .bind(h.id, workspaceId, 'property', JSON.stringify(payload), 1, now, now).run();
    console.log(h.id, r.meta.changes ? 'added' : 'already there');
  }
} finally { await pool.end(); }
