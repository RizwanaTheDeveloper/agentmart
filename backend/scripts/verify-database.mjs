import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import ts from 'typescript';
import { createPool, PostgresDatabase, PostgresDocuments } from '../../frontend/seller/lib/render-postgres.mjs';

// Read configuration without printing credentials or changing the caller's environment.
const root = new URL('../', import.meta.url);
const settings = file => parseEnv(readFileSync(new URL(file, root), 'utf8'));
const seller = settings('../frontend/seller/.env.local');
const backend = settings('.env');
const databaseUrl = process.env.DATABASE_URL || seller.DATABASE_URL;
assert.ok(databaseUrl, 'DATABASE_URL is required.');
const target = new URL(databaseUrl);
const accountTarget = new URL(backend.DATABASE_URL);
assert.equal(target.hostname, accountTarget.hostname, 'Account and workspace database hosts differ.');
assert.equal(target.port || '5432', accountTarget.port || '5432', 'Account and workspace database ports differ.');
assert.equal(target.pathname, accountTarget.pathname, 'Account and workspace database names differ.');
const pool = createPool(databaseUrl);
const report = { database: target.pathname.slice(1), checks: [] };
const passed = name => { report.checks.push(name); console.log(`PASS ${name}`); };

async function audit() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const tables = ['agentmart.User', 'public.User', 'public.Property', 'public.SavedProperty',
      ...['seller_workspaces', 'seller_members', 'seller_records', 'seller_invitations', 'seller_file_objects',
        'buyer_users', 'buyer_state', 'buyer_sessions', 'buyer_enquiries', 'buyer_rate_limits'].map(t => `public.${t}`)];
    report.counts = {};
    for (const table of tables) {
      const name = table.split('.').map(part => `"${part}"`).join('.');
      report.counts[table] = Number((await client.query(`SELECT count(*) AS n FROM ${name}`)).rows[0].n);
    }
    report.recordKinds = (await client.query('SELECT kind,count(*)::int AS count FROM public.seller_records GROUP BY kind ORDER BY kind')).rows;
    const integrity = {
      'workspace records have a workspace': 'SELECT count(*) AS n FROM public.seller_records r LEFT JOIN public.seller_workspaces w ON w.id=r.workspace_id WHERE w.id IS NULL AND r.workspace_id<>\'register-cache\'',
      'members have a workspace': 'SELECT count(*) AS n FROM public.seller_members m LEFT JOIN public.seller_workspaces w ON w.id=m.workspace_id WHERE w.id IS NULL',
      'buyers have account state': 'SELECT count(*) AS n FROM public.buyer_users u LEFT JOIN public.buyer_state s ON s.user_id=u.id WHERE s.user_id IS NULL',
      'buyer enquiries have seller delivery': "SELECT count(*) AS n FROM public.buyer_enquiries b LEFT JOIN public.seller_records r ON r.id=b.id AND r.kind='enquiry' WHERE r.id IS NULL",
      'documents have stored bytes': "SELECT count(*) AS n FROM public.seller_records r LEFT JOIN public.seller_file_objects f ON f.key=r.payload::jsonb->>'objectKey' WHERE r.kind='document' AND f.key IS NULL",
      'stored files have document metadata': "SELECT count(*) AS n FROM public.seller_file_objects f WHERE NOT EXISTS(SELECT 1 FROM public.seller_records r WHERE r.kind='document' AND r.payload::jsonb->>'objectKey'=f.key)",
    };
    for (const [name, sql] of Object.entries(integrity)) {
      assert.equal(Number((await client.query(sql)).rows[0].n), 0, name);
      passed(name);
    }
    await client.query('COMMIT');
    passed('configured account and workspace databases match and all storage tables are readable');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function writeTest() {
  // Generated identifier only; never drop or write to the application's schemas.
  const schema = `agentmart_verify_${crypto.randomUUID().replaceAll('-', '')}`;
  let isolated;
  try {
    await pool.query(`CREATE SCHEMA "${schema}"`);
    const url = new URL(databaseUrl);
    url.searchParams.set('options', `-c search_path=${schema}`);
    isolated = createPool(url.href);
    assert.equal((await isolated.query('SELECT current_schema() AS name')).rows[0].name, schema);
    await isolated.query(readFileSync(new URL('../../frontend/seller/lib/render-schema.sql', import.meta.url), 'utf8'));
    let db = new PostgresDatabase(isolated);
    const bindings = { DB: db, BUCKET: new PostgresDocuments(isolated),
      DOCUMENT_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64') };
    const files = ['src/lib/access.ts', 'src/lib/constants.ts', '../frontend/shared/property-fields.ts',
      '../frontend/shared/landmarks.ts', 'src/lib/landmarks-server.ts', 'src/lib/cloudinary.ts', 'src/lib/chatbot-search.ts', 'src/lib/chatbot-ai.ts', '../frontend/shared/photo-problems.ts', 'src/lib/photo-check.ts', 'src/lib/property-register.ts', 'src/lib/listing-alerts.ts', 'src/lib/property-views.ts', 'src/lib/airaa-log.ts', 'src/lib/legal-check.ts', 'src/lib/record-lookup.ts', '../frontend/shared/court-case.ts', 'src/lib/ecourts.ts', 'src/routes/buyer.ts', 'src/routes/workspace.ts'];
    const source = files.map(file => readFileSync(new URL(file, root), 'utf8').replace(/^import .*\r?\n/gm, '')).join('\n');
    const script = ts.transpileModule(source + '\nexports.handlers={createWorkspaceHandler,createBuyerHandler};',
      { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
    const exports = {};
    new Function('exports', 'fetch', script)(exports, () => { throw Error('External requests are disabled during persistence verification.'); });
    const identity = { userId: 'verification-seller', email: 'seller@example.test', displayName: 'Verification Seller' };
    const workspace = () => exports.handlers.createWorkspaceHandler(bindings, async () => identity);
    const buyer = () => exports.handlers.createBuyerHandler(bindings.DB);
    async function call(path, body, token, method) {
      const request = new Request(`http://localhost:5173/api/${path}`, {
        method: method || (body ? 'POST' : 'GET'),
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const response = path === 'workspace' ? await workspace()[request.method](request) : await buyer()(request);
      return { status: response.status, data: await response.json() };
    }
    const ok = response => { assert.ok(response.status >= 200 && response.status < 300, JSON.stringify(response)); return response.data; };
    const read = async () => ok(await call('workspace'));
    const save = async (kind, data) => ok(await call('workspace', { action: 'save', kind, data })).id;
    const state = await read();
    assert.equal(state.members[0].userId, identity.userId);
    passed('PostgreSQL workspace member IDs match the frontend contract');
    const branchId = await save('branch', { name: 'Verification branch', city: 'Guntur' });
    const propertyId = await save('property', { title: 'Verification property', type: 'Plot', purpose: 'Sale',
      price: 1000000, area: 200, unit: 'sq yd', city: 'Guntur', village: 'Verification village', phone: '9876543210',
      status: 'Available', assignedTo: identity.userId, branchId, privateNotes: 'Keep private',
      photo: 'data:image/png;base64,iVBORw0KGgo=' });
    ok(await call('workspace', { action: 'publish', id: propertyId, version: 1, published: true, authorized: true }));
    const listing = ok(await call('buyer/listings')).listings.find(p => p.id === propertyId);
    assert.ok(listing); assert.equal(listing.privateNotes, undefined);
    passed('branch, assigned property, photo and publication persist with private fields protected');
    const account = ok(await call('buyer/auth/register', { name: 'Verification Buyer', email: 'buyer@example.test', password: 'verification-password-123' }));
    const token = account.token;
    const savedState = { saved: [propertyId], compared: [propertyId], drafts: [{ id: 'draft-one', propertyId,
      message: 'Verification draft', created: new Date().toISOString() }], version: 0 };
    ok(await call('buyer/state', savedState, token, 'PUT'));
    assert.equal((await call('buyer/state', savedState, token, 'PUT')).status, 409);
    passed('buyer registration, saves, comparison and drafts persist and reject stale writes');
    const payload = { propertyId, requestId: 'verify-enquiry', message: 'Verification enquiry', phone: '9876543210' };
    const enquiryId = ok(await call('buyer/enquiries', payload, token)).id;
    assert.equal(ok(await call('buyer/enquiries', payload, token)).id, enquiryId);
    const enquiry = (await read()).records.find(r => r.id === enquiryId);
    assert.equal(enquiry.messages[0].body, payload.message); assert.equal(enquiry.phone, payload.phone);
    enquiry.messages.push({ body: 'Verification seller reply' });
    enquiry.status = 'Accepted'; enquiry.stage = 'Contacted';
    ok(await call('workspace', { action: 'save', kind: 'enquiry', id: enquiryId, version: enquiry.version, data: enquiry }));
    const inbox = ok(await call('buyer/enquiries', undefined, token)).enquiries;
    assert.equal(inbox[0].messages[1].body, 'Verification seller reply');
    assert.equal(inbox[0].status, 'Accepted');
    const visitId = await save('visit', { enquiryId, propertyId, scheduled: new Date().toISOString(), status: 'Confirmed', buyerConfirmed: true, assignedTo: identity.userId });
    const referenceId = await save('reference', { code: 'VERIFY-PLOT', village: 'Verification village', source: 'Verification' });
    const invitation = ok(await call('workspace', { action: 'invite', email: 'member@example.test', role: 'agent' }));
    assert.ok(invitation.code);
    passed('enquiries, retry deduplication, seller replies, visits, references and invitations persist');
    const bytes = Buffer.from('%PDF-1.4\nVerification private document\n%%EOF');
    ok(await call('workspace', { action: 'document', propertyId, filename: 'verification.pdf', label: 'Verification', mime: 'application/pdf', data: bytes.toString('base64') }));
    const document = (await read()).records.find(r => r.kind === 'document');
    const encrypted = (await isolated.query('SELECT data FROM seller_file_objects WHERE key=$1', [document.objectKey])).rows[0].data;
    assert.notDeepEqual(encrypted, bytes);
    const download = await workspace().POST(new Request('http://localhost:5173/api/workspace', { method: 'POST',
      body: JSON.stringify({ action: 'download', id: document.id, version: document.version }) }));
    assert.equal(download.status, 200); assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
    passed('private document metadata and encrypted bytes persist and download correctly');
    await assert.rejects(db.batch([
      db.prepare("INSERT INTO seller_workspaces(id,name,created) VALUES('rollback-test','Verification','now')"),
      db.prepare('INSERT INTO missing_verification_table(id) VALUES(?)').bind('fail'),
    ]));
    assert.equal(await db.prepare("SELECT id FROM seller_workspaces WHERE id='rollback-test'").first(), null);
    passed('failed multi-write transactions roll back completely');
    await isolated.end();
    isolated = createPool(url.href);
    db = new PostgresDatabase(isolated); bindings.DB = db; bindings.BUCKET = new PostgresDocuments(isolated);
    const persisted = (await read()).records;
    for (const id of [branchId, propertyId, enquiryId, visitId, referenceId, document.id]) assert.ok(persisted.some(r => r.id === id), id);
    const restored = ok(await call('buyer/state', undefined, token));
    assert.deepEqual(restored.saved, savedState.saved); assert.deepEqual(restored.compared, savedState.compared);
    assert.deepEqual(restored.drafts, savedState.drafts);
    assert.ok(persisted.some(r => r.kind === 'audit'));
    passed('all created records and buyer state survive a new PostgreSQL connection');
    const limits = await isolated.query('SELECT count(*)::int AS n FROM buyer_rate_limits WHERE attempts>0');
    assert.ok(limits.rows[0].n > 0, 'Rate-limit counters must reach PostgreSQL rather than memory fallback.');
    let rejected;
    for (let n = 0; n < 11; n++) rejected = await call('buyer/auth/login', { email: 'rate@example.test', password: 'verification-password-123' });
    assert.equal(rejected.status, 429);
    assert.ok((await isolated.query('SELECT count(*)::int AS n FROM buyer_rate_limits WHERE attempts>10')).rows[0].n > 0);
    passed('rate-limit counters persist in PostgreSQL and enforce repeated-attempt limits');
  } finally {
    if (isolated) await isolated.end();
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    passed('temporary verification schema removed');
  }
}

try {
  await audit();
  if (process.argv.includes('--write-test')) await writeTest();
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  // Assertions and PostgreSQL codes are useful; never print connection strings.
  console.error(`FAIL ${String(error.message).replaceAll(databaseUrl, '[database URL]')}`);
  process.exitCode = 1;
} finally { await pool.end(); }
