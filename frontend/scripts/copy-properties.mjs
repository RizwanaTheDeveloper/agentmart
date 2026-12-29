// Copies your seller properties from one Seller Studio server to another (default: local -> Render).
//
//   Preview only (writes nothing):   node scripts/copy-properties.mjs
//   Copy for real:                   node scripts/copy-properties.mjs --apply
//
// It signs in with YOUR seller account, so nothing secret passes through anyone else. Set the login in the terminal first:
//   PowerShell:  $env:SELLER_EMAIL="you@example.com"; $env:SELLER_PASSWORD="your password"
//   Optional:    FROM_URL (default http://localhost:5173), TO_URL (default https://agentmart-seller-wem2.onrender.com),
//                AUTH_API_URL (default https://agentmart-api-vn05.onrender.com/api/v1)
//
// Copied properties arrive as PRIVATE DRAFTS (the server always saves them that way). Review them in the target
// Seller Studio and click "Publish listing" yourself. Properties already on the target (same title, place, price and
// area) are skipped, so running it twice does not create duplicates. Nothing is ever deleted.

const AUTH = (process.env.AUTH_API_URL || 'https://agentmart-api-vn05.onrender.com/api/v1').replace(/\/$/, '');
const FROM = (process.env.FROM_URL || 'http://localhost:5173').replace(/\/$/, '');
const TO = (process.env.TO_URL || 'https://agentmart-seller-wem2.onrender.com').replace(/\/$/, '');
const apply = process.argv.includes('--apply');
const email = process.env.SELLER_EMAIL, password = process.env.SELLER_PASSWORD;
// The free Render servers can take about a minute to wake up.
const timeout = () => AbortSignal.timeout(120000);

if (!email || !password) { console.error('Set SELLER_EMAIL and SELLER_PASSWORD first (see the top of this file).'); process.exit(1); }
if (FROM === TO) { console.error('FROM_URL and TO_URL are the same server.'); process.exit(1); }

async function readJson(response) {
  const text = await response.text();
  try { return JSON.parse(text); } catch { throw new Error(`Unexpected response (${response.status}): ${text.slice(0, 120)}`); }
}

async function signIn() {
  const response = await fetch(`${AUTH}/auth/login`, { method: 'POST', signal: timeout(), headers: { 'content-type': 'application/json', 'x-auth-client': 'native' }, body: JSON.stringify({ email, password, role: 'SELLER' }) });
  const data = await readJson(response);
  if (!response.ok || !data.accessToken) throw new Error(`Sign-in failed: ${Array.isArray(data.message) ? data.message.join('. ') : data.message || response.status}`);
  return data.accessToken;
}

async function openSession(base, token) {
  const response = await fetch(`${base}/api/app-session`, { method: 'POST', signal: timeout(), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
  const data = await readJson(response);
  if (!response.ok) throw new Error(`${base}: ${data.error || response.status}`);
  const cookie = (response.headers.getSetCookie?.() || []).find(c => c.startsWith('am_seller='));
  if (!cookie) throw new Error(`${base}: the server did not return a session.`);
  return cookie.split(';')[0];
}

async function properties(base, cookie) {
  const response = await fetch(`${base}/api/workspace`, { signal: timeout(), headers: { cookie }, cache: 'no-store' });
  const data = await readJson(response);
  if (!response.ok) throw new Error(`${base}: ${data.error || response.status}`);
  return (data.records || []).filter(record => record.kind === 'property');
}

const META = ['id', 'kind', 'version', 'created', 'updated', 'published', 'views', 'assignedTo', 'branchId'];
const key = p => [p.title, p.village || p.locality, p.city, p.price, p.area].map(v => String(v ?? '').trim().toLowerCase()).join('|');

try {
  console.log(`Signing in to ${AUTH} ...`);
  const token = await signIn();
  console.log(`Opening ${FROM} and ${TO} (the first request can take up to a minute) ...`);
  const [fromCookie, toCookie] = [await openSession(FROM, token), await openSession(TO, token)];
  const [source, target] = [await properties(FROM, fromCookie), await properties(TO, toCookie)];
  const existing = new Set(target.map(key));
  const todo = source.filter(p => !existing.has(key(p)));
  console.log(`\n${source.length} properties on ${FROM}; ${target.length} already on ${TO}; ${todo.length} to copy.\n`);
  for (const p of todo) console.log(`  - ${p.title} | ${p.village || ''}, ${p.city || ''} | ${p.price}`);
  if (!todo.length) process.exit(0);
  if (!apply) { console.log('\nPreview only. Nothing was written. Run again with --apply to copy these as private drafts.'); process.exit(0); }
  let copied = 0;
  for (const p of todo) {
    const data = Object.fromEntries(Object.entries(p).filter(([name]) => !META.includes(name)));
    const response = await fetch(`${TO}/api/workspace`, { method: 'POST', signal: timeout(), headers: { 'content-type': 'application/json', cookie: toCookie }, body: JSON.stringify({ action: 'save', kind: 'property', data }) });
    const result = await readJson(response);
    if (response.ok) { copied++; console.log(`  copied: ${p.title}`); } else console.log(`  FAILED: ${p.title} -> ${result.error || response.status}`);
  }
  console.log(`\nDone: ${copied} of ${todo.length} copied as private drafts. Open ${TO}, review them and click "Publish listing".`);
} catch (error) {
  console.error(`\n${error.message}`);
  process.exit(1);
}
