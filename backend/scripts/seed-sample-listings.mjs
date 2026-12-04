import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Stores the buyer sample properties as published records in the database (seller_records), so the
// buyer app reads them from the API like any seller listing. Safe to run repeatedly: existing rows are
// left alone, so edits made later are never overwritten.
//   npm run seed:listings            -> local D1 database (same one `npm run setup` prepares)
//   npm run seed:listings -- --sql   -> only writes backend/.seed/sample-listings.sql, to run on a remote D1:
//                                       wrangler d1 execute <database> --remote --file .seed/sample-listings.sql
const root = new URL('../', import.meta.url);
const repo = new URL('../../', import.meta.url);
const { listings } = await import(new URL('frontend/buyer/src/data/listings.ts', repo).href);

const workspaceId = 'buyer-samples';
const now = new Date().toISOString();
const q = value => `'${String(value).replaceAll("'", "''")}'`;

const rows = listings.map(item => {
  const payload = {
    title: item.title, type: item.type, purpose: item.purpose, price: item.price, area: item.area, unit: item.unit,
    city: item.city, village: item.locality, facing: item.facing, description: item.description, highlights: item.highlights,
    ...(item.bedrooms !== undefined ? { bedrooms: item.bedrooms } : {}),
    seller: 'AgentMart sample', status: 'Draft', published: 0, views: 0,
  };
  return `INSERT OR IGNORE INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(${q(item.id)},${q(workspaceId)},'property',${q(JSON.stringify(payload))},1,${q(now)},${q(now)});`;
});

const sql = [
  `INSERT OR IGNORE INTO seller_workspaces(id,name,created) VALUES(${q(workspaceId)},'AgentMart sample listings',${q(now)});`,
  ...rows,
].join('\n') + '\n';

const outDir = new URL('.seed/', root);
mkdirSync(outDir, { recursive: true });
const file = fileURLToPath(new URL('sample-listings.sql', outDir));
writeFileSync(file, sql);
console.log(`Prepared ${rows.length} sample properties in ${file}`);
if (process.argv.includes('--sql')) process.exit(0);

const seller = fileURLToPath(new URL('frontend/seller/', repo));
const result = spawnSync(process.execPath, ['--import', new URL('frontend/seller/scripts/sites-env.mjs', repo).href, fileURLToPath(new URL('node_modules/wrangler/bin/wrangler.js', root)), 'd1', 'execute', 'DB', '--local', '--config', fileURLToPath(new URL('wrangler.jsonc', root)), '--persist-to', fileURLToPath(new URL('frontend/seller/.wrangler/state', repo)), '--file', file], { cwd: seller, stdio: 'inherit', windowsHide: true });
process.exit(result.status || 0);
