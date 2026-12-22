import { createPool, PostgresDatabase } from '../../frontend/seller/lib/render-postgres.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Saves photos on a listing in the database. Each picture is resized to 1200 px wide and stored as a JPEG under 600 KB.
//   node scripts/attach-photos.mjs <property-id> <photo> [more photos, up to 8]
//   node scripts/attach-photos.mjs rental-house-mangalagiri-1 C:/photos/house1.jpg C:/photos/house1-inside.jpg
// Add --dry-run to check the pictures without saving. The first photo becomes the cover.
const sharp = createRequire(import.meta.url)('../../frontend/seller/node_modules/sharp');
const args = process.argv.slice(2), dry = args.includes('--dry-run'), [id, ...files] = args.filter(a => a !== '--dry-run');
if (!id || !files.length) { console.log('Usage: node scripts/attach-photos.mjs <property-id> <photo> [more photos] [--dry-run]'); process.exit(1); }
if (files.length > 8) throw Error('A listing can have up to 8 photos.');

const photos = [];
for (const file of files) {
  let quality = 82, out;
  const base = sharp(readFileSync(file)).rotate().resize({ width: 1200, withoutEnlargement: true });
  do { out = await base.clone().jpeg({ quality, mozjpeg: true }).toBuffer(); quality -= 8; } while (out.length > 600000 && quality > 30);
  if (out.length > 600000) throw Error(`${file} is still too large after compressing.`);
  console.log(`${file}: ${Math.round(out.length / 1024)} KB`);
  photos.push('data:image/jpeg;base64,' + out.toString('base64'));
}
if (dry) { console.log('Dry run: nothing saved.'); process.exit(0); }

const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
const url = new URL(process.env.DATABASE_URL || env.DATABASE_URL); url.search = '';
const pool = createPool(url.toString() + '?sslmode=no-verify');
try {
  const db = new PostgresDatabase(pool);
  const row = await db.prepare("SELECT payload FROM seller_records WHERE id=? AND kind='property'").bind(id).first();
  if (!row) throw Error(`No property with id ${id}.`);
  const payload = { ...JSON.parse(row.payload), photo: photos[0], photos };
  await db.prepare('UPDATE seller_records SET payload=?, version=version+1, updated=? WHERE id=?').bind(JSON.stringify(payload), new Date().toISOString(), id).run();
  console.log(`Saved ${photos.length} photo(s) on ${id}.`);
} finally { await pool.end(); }
