// Coins, property access, subscriptions and Razorpay payments, through the real Buyer API handler.
// Runs on SQLite by default. Set TEST_DATABASE_URL to an EMPTY, disposable PostgreSQL database to run it there too:
// that is what exercises the row locks behind the concurrency guarantees. Never point it at a real database.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { before, after, test } from 'node:test';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createHarness } from './sqlite-harness.mjs';

process.env.AGENTMART_DISABLE_PUSH_WORKER = '1';
const root = new URL('../', import.meta.url);
const files = ['src/lib/access.ts', 'src/lib/constants.ts', '../frontend/shared/property-fields.ts', '../frontend/shared/landmarks.ts', 'src/lib/landmarks-server.ts', 'src/lib/cloudinary.ts', 'src/lib/chatbot-search.ts', 'src/config/external-services.ts', 'src/lib/chatbot-ai.ts', '../frontend/shared/photo-problems.ts', 'src/lib/photo-check.ts', 'src/lib/property-register.ts', 'src/lib/legal-check.ts', 'src/lib/record-lookup.ts', '../frontend/shared/court-case.ts', 'src/lib/ecourts.ts', '../frontend/shared/register-tools.ts', 'src/lib/register-tools.ts', 'src/lib/listing-alerts.ts', 'src/lib/property-views.ts', 'src/lib/airaa-log.ts', 'src/lib/seller-activity.ts', 'src/lib/buyer-events.ts', 'src/lib/billing.ts', 'src/routes/billing.ts', 'src/routes/buyer.ts'];
const ADMIN = 'test-admin-key-0123456789-0123456789';
const source = files.map(file => readFileSync(new URL(file, root), 'utf8').replace(/^import [^;]*;.*\r?\n/gm, '')).join('\n')
  + `\nexport default {fetch(request,env){return createBuyerHandler(env.DB,{adminKey:${JSON.stringify(ADMIN)},razorpay:request.headers.get("x-test-pay-off")?{}:{keyId:"rzp_test_key",keySecret:"rzp_test_secret",webhookSecret:"rzp_hook_secret"}})(request)}, addMonths};`;
const script = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;

// Stand-in for Razorpay's REST API.
const razor = { orders: new Map(), payments: new Map(), down: false, count: 0 };
const outbound = async request => {
  const url = new URL(request.url);
  assert.equal(url.hostname, 'api.razorpay.com');
  assert.equal(request.headers.get('authorization'), `Basic ${btoa('rzp_test_key:rzp_test_secret')}`);
  if (razor.down) return new Response('down', { status: 503 });
  if (url.pathname === '/v1/orders') {
    const input = await request.json(), id = `order_${++razor.count}`;
    razor.orders.set(id, input);
    return Response.json({ id });
  }
  const [, , , paymentId, action] = url.pathname.split('/');
  const payment = razor.payments.get(paymentId);
  if (!payment) return new Response('missing', { status: 404 });
  if (action === 'capture') payment.status = 'captured';
  return Response.json(payment);
};

let db, handle, close;
async function open() {
  if (!process.env.TEST_DATABASE_URL) {
    const folder = fileURLToPath(new URL(`outputs/billing-tests-${crypto.randomUUID()}/`, root));
    mkdirSync(folder, { recursive: true });
    const harness = createHarness(folder + 'test.sqlite', script, outbound);
    db = harness.db; handle = (url, options) => harness.dispatchFetch(url, options); close = () => harness.dispose();
    return;
  }
  const { createPool, PostgresDatabase } = await import('../../frontend/seller/lib/render-postgres.mjs');
  const pool = createPool(process.env.TEST_DATABASE_URL);
  db = new PostgresDatabase(pool);
  const exports = {};
  new Function('exports', 'fetch', script)(exports, (request, options) => outbound(new Request(request, options)));
  handle = (url, options) => exports.default.fetch(new Request(url, options), { DB: db });
  close = () => pool.end();
}

async function call(path, { method = 'GET', token, body, headers = {}, raw } = {}) {
  const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await handle(`http://localhost:5173/api/buyer/${path}`, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(payload !== undefined ? { body: payload } : {}),
  });
  return { status: response.status, data: await response.json() };
}
const admin = (path, options = {}) => call(`admin/${path}`, { ...options, headers: { 'x-admin-key': ADMIN, ...options.headers } });
const run = (sql, ...values) => db.prepare(sql).bind(...values).run();
const rows = async (sql, ...values) => (await db.prepare(sql).bind(...values).all()).results;

let people = 0;
async function newBuyer() {
  const email = `billing${++people}-${Date.now()}@example.test`, password = 'a-long-test-password-123';
  const { status, data } = await call('auth/register', { method: 'POST', body: { name: `Buyer ${people}`, email, password }, headers: { 'cf-connecting-ip': `10.9.0.${people}` } });
  assert.equal(status, 201);
  return { token: data.token, id: data.user.id, email, password };
}
const open_ = (buyer, property) => call(`properties/${property}`, { token: buyer.token });
const unlock = (buyer, property) => call(`properties/${property}/unlock`, { method: 'POST', token: buyer.token });
const summary = async buyer => (await call('billing/summary', { token: buyer.token })).data;
const sign = (order, payment) => createHmac('sha256', 'rzp_test_secret').update(`${order}|${payment}`).digest('hex');
let paymentNumber = 0;
async function order(buyer, planId = 'monthly') {
  const made = await call('billing/orders', { method: 'POST', token: buyer.token, body: { planId } });
  assert.equal(made.status, 201, JSON.stringify(made.data));
  const paymentId = `pay_${Date.now()}_${++paymentNumber}`;
  razor.payments.set(paymentId, { id: paymentId, order_id: made.data.orderId, amount: made.data.amountPaise, currency: 'INR', status: 'captured' });
  return { orderId: made.data.orderId, paymentId, amount: made.data.amountPaise };
}
const verify = (buyer, o) => call('billing/verify', { method: 'POST', token: buyer.token, body: { orderId: o.orderId, paymentId: o.paymentId, signature: sign(o.orderId, o.paymentId) } });
function webhook(event, entity, secret = 'rzp_hook_secret') {
  const raw = JSON.stringify({ event, payload: { payment: { entity } } });
  return call('razorpay/webhook', { method: 'POST', raw, headers: { 'x-razorpay-signature': createHmac('sha256', secret).update(raw).digest('hex') } });
}

const P = Array.from({ length: 8 }, (_, i) => `bill-${Date.now()}-${i}`);
before(async () => {
  await open();
  for (const file of ['../frontend/seller/lib/render-schema.sql', 'scripts/sql/billing.sql']) {
    const sql = readFileSync(new URL(file, root), 'utf8').replace(/^--.*$/gm, '').replace(/BYTEA/g, process.env.TEST_DATABASE_URL ? 'BYTEA' : 'BLOB');
    for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
  for (const id of P) await run('INSERT INTO seller_records(id,workspace_id,kind,payload,version,created,updated) VALUES(?,?,?,?,1,?,?)', id, 'w1', 'property', JSON.stringify({
    title: `Home ${id}`, type: 'House', purpose: 'Sale', status: 'Available', published: true, price: 5000000, area: 1200, unit: 'sq ft', city: 'Guntur', village: 'Brodipet',
    phone: '9876543210', description: 'PAID DESCRIPTION', amenities: 'PAID AMENITY', highlights: ['PAID HIGHLIGHT'], insights: { projectName: 'Public Project', furnishing: 'PAID FACT' },
  }), '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z');
});
after(async () => { await close?.(); });

test('a new buyer receives exactly 20 coins, once', async () => {
  const buyer = await newBuyer();
  for (let i = 0; i < 3; i++) await call('auth/login', { method: 'POST', body: { name: 'x', email: buyer.email, password: buyer.password } });
  const wallet = (await call('billing/wallet', { token: buyer.token })).data;
  assert.equal(wallet.coins, 20); assert.equal(wallet.freeCoins, 20); assert.equal(wallet.spent, 0);
  assert.equal(wallet.transactions.length, 1); assert.equal(wallet.freeViewsLeft, 2); assert.equal(wallet.subscription, null);
});

test('the public listing leaves out the paid details', async () => {
  const { data } = await call('listings?limit=100');
  const text = JSON.stringify(data);
  assert.ok(!/PAID|9876543210/.test(text), text);
  const item = data.listings.find(p => p.id === P[0]);
  assert.equal(item.insights.projectName, 'Public Project'); assert.deepEqual(item.highlights, []);
});

test('two properties are free, repeats do not count, and the third shows the paywall', async () => {
  const buyer = await newBuyer();
  const first = await open_(buyer, P[0]);
  assert.equal(first.status, 200); assert.equal(first.data.method, 'free'); assert.equal(first.data.listing.description, 'PAID DESCRIPTION');
  assert.equal((await open_(buyer, P[0])).data.access.freeViewsLeft, 1);
  assert.equal((await open_(buyer, P[1])).status, 200);
  const third = await open_(buyer, P[2]);
  assert.equal(third.status, 402); assert.equal(third.data.code, 'paywall'); assert.equal(third.data.listing, undefined);
  assert.equal(third.data.access.coins, 20, 'opening never spends coins');
  await call('auth/logout', { method: 'POST', token: buyer.token });
  const again = (await call('auth/login', { method: 'POST', body: { name: 'x', email: buyer.email, password: buyer.password } })).data;
  assert.equal((await open_({ token: again.token }, P[2])).status, 402);
  assert.equal((await open_({ token: again.token }, P[0])).status, 200);
});

test('locked properties cannot be reached through other endpoints', async () => {
  const buyer = await newBuyer(), locked = P[3];
  await open_(buyer, P[0]); await open_(buyer, P[1]);
  const token = buyer.token;
  for (const [path, options] of [
    [`contact?id=${locked}`], [`properties/${locked}/documents`], [`properties/${locked}/document-requests`, { method: 'POST' }],
    ['property-interest', { method: 'POST', body: { propertyId: locked } }],
    ['enquiries', { method: 'POST', body: { propertyId: locked, requestId: 'r1', message: 'Hello' } }],
    [`register/land?id=${locked}`], [`register/report?id=${locked}`], [`register/verify-seller?id=${locked}&name=Test`],
  ]) {
    const answer = await call(path, { ...options, token });
    // The government-record routes answer 503 when that paid service has no key; they must never answer with data.
    assert.ok(path.startsWith('register/') ? answer.status !== 200 : answer.status === 402, `${path}: ${answer.status}`);
  }
  assert.equal((await open_({ token: 'f'.repeat(64) }, locked)).status, 401);
  assert.equal((await call(`contact?id=${P[0]}`, { token })).data.phone, '9876543210');
});

test('coins unlock a property once, never for a free one, and not beyond the balance', async () => {
  const buyer = await newBuyer();
  assert.equal((await unlock(buyer, P[0])).data.method, 'free', 'a free view is used before coins');
  await open_(buyer, P[1]);
  assert.equal((await unlock(buyer, P[0])).data.access.coins, 20);
  const paid = await unlock(buyer, P[2]);
  assert.equal(paid.status, 200); assert.equal(paid.data.method, 'coins'); assert.equal(paid.data.access.coins, 10);
  assert.equal((await unlock(buyer, P[2])).data.access.coins, 10);
  assert.equal((await unlock(buyer, P[3])).data.access.coins, 0);
  const broke = await unlock(buyer, P[4]);
  assert.equal(broke.status, 402); assert.equal(broke.data.access.coins, 0);
  assert.equal((await open_(buyer, P[2])).status, 200);
  const wallet = (await call('billing/wallet', { token: buyer.token })).data;
  assert.equal(wallet.spent, 20); assert.equal(wallet.earned - wallet.spent, wallet.coins);
});

test('parallel requests cannot take extra free views or spend coins twice', async () => {
  const buyer = await newBuyer();
  const opened = await Promise.all(P.map(id => open_(buyer, id)));
  assert.equal(opened.filter(r => r.status === 200).length, 2, JSON.stringify(opened.map(r => r.status)));
  const locked = P.filter((_, i) => opened[i].status === 402);
  const same = await Promise.all(Array.from({ length: 5 }, () => unlock(buyer, locked[0])));
  assert.ok(same.every(r => r.status === 200), JSON.stringify(same.map(r => r.data.error)));
  assert.equal((await summary(buyer)).coins, 10);
  const different = await Promise.all(locked.slice(1, 5).map(id => unlock(buyer, id)));
  assert.equal(different.filter(r => r.status === 200).length, 1, JSON.stringify(different.map(r => r.status)));
  assert.equal((await summary(buyer)).coins, 0);
  const ledger = await rows('SELECT amount FROM buyer_coin_transactions WHERE user_id=?', buyer.id);
  assert.equal(ledger.reduce((sum, r) => sum + Number(r.amount), 0), 0);
});

test('orders take their price from the server and payments must verify', async () => {
  const buyer = await newBuyer(), other = await newBuyer();
  const made = await call('billing/orders', { method: 'POST', token: buyer.token, body: { planId: 'yearly', amount: 1, price: 1 } });
  assert.equal(made.data.amountPaise, 199900); assert.equal(razor.orders.get(made.data.orderId).amount, 199900);
  assert.deepEqual((await summary(buyer)).plans.map(p => [p.id, p.pricePaise, p.months]), [['monthly', 9900, 1], ['quarterly', 99900, 3], ['yearly', 199900, 12]]);
  const o = await order(buyer);
  const forged = await call('billing/verify', { method: 'POST', token: buyer.token, body: { orderId: o.orderId, paymentId: o.paymentId, signature: 'a'.repeat(64) } });
  assert.equal(forged.status, 400);
  assert.equal((await verify(other, o)).status, 404, "another buyer's order");
  razor.payments.get(o.paymentId).amount = 100;
  assert.equal((await verify(buyer, o)).status, 400);
  razor.payments.get(o.paymentId).amount = o.amount;
  razor.down = true;
  assert.equal((await verify(buyer, o)).status, 202, 'unconfirmed payments grant nothing yet');
  razor.down = false;
  assert.equal((await summary(buyer)).subscription, null);
  assert.equal((await call('billing/orders', { method: 'POST', token: buyer.token, body: { planId: 'monthly' }, headers: { 'x-test-pay-off': '1' } })).status, 503);
});

test('a payment reported many times gives one subscription; renewals add time', async () => {
  const buyer = await newBuyer(), o = await order(buyer, 'monthly');
  razor.payments.get(o.paymentId).status = 'authorized';
  const entity = { id: o.paymentId, order_id: o.orderId, amount: o.amount, currency: 'INR' };
  const answers = await Promise.all([verify(buyer, o), verify(buyer, o), webhook('payment.captured', entity), webhook('order.paid', entity)]);
  assert.ok(answers.every(a => a.status === 200), JSON.stringify(answers.map(a => [a.status, a.data.error])));
  assert.equal((await rows('SELECT id FROM buyer_subscriptions WHERE user_id=?', buyer.id)).length, 1);
  const first = (await summary(buyer)).subscription;
  assert.ok(first.active && first.expires - Date.now() > 27 * 86400000 && first.expires - Date.now() < 32 * 86400000);
  // Two different payments at the same moment both count.
  const q = await order(buyer, 'quarterly'), y = await order(buyer, 'yearly');
  await Promise.all([verify(buyer, q), verify(buyer, y)]);
  const total = (await summary(buyer)).subscription.expires;
  assert.ok(total - Date.now() > 480 * 86400000, String((total - Date.now()) / 86400000));
  assert.equal((await rows('SELECT id FROM buyer_subscriptions WHERE user_id=?', buyer.id)).length, 3);
});

test('subscribers can open everything; expiry and refunds end it; free views stay', async () => {
  const buyer = await newBuyer();
  await open_(buyer, P[0]);
  const o = await order(buyer);
  assert.equal((await verify(buyer, o)).data.status, 'paid');
  for (const id of P.slice(1, 6)) assert.equal((await open_(buyer, id)).data.method, 'subscription');
  assert.equal((await summary(buyer)).coins, 20);
  await run('UPDATE buyer_subscriptions SET starts=starts-9999999999, expires=? WHERE user_id=?', Date.now() - 1000, buyer.id);
  await run('UPDATE buyer_wallets SET sub_expires=? WHERE user_id=?', Date.now() - 1000, buyer.id);
  assert.equal((await summary(buyer)).subscription.active, false);
  assert.equal((await call(`contact?id=${P[3]}`, { token: buyer.token })).status, 402, 'expired subscriptions are rejected');
  assert.equal((await open_(buyer, P[0])).data.method, 'free');
  assert.equal((await open_(buyer, P[1])).data.method, 'free', 'the second free view is still there');
  assert.equal((await open_(buyer, P[2])).status, 402);
  const renewed = await order(buyer);
  await verify(buyer, renewed);
  assert.equal((await open_(buyer, P[2])).status, 200);
  assert.equal((await webhook('refund.processed', { id: renewed.paymentId, amount_refunded: renewed.amount })).status, 200);
  assert.equal((await open_(buyer, P[4])).status, 402);
  assert.equal((await call('billing/payments', { token: buyer.token })).data.payments.find(p => p.paymentId === renewed.paymentId).status, 'refunded');
});

test('the webhook checks its signature and records failures', async () => {
  const buyer = await newBuyer(), o = await order(buyer);
  const entity = { id: o.paymentId, order_id: o.orderId, amount: o.amount, currency: 'INR' };
  assert.equal((await webhook('payment.captured', entity, 'wrong')).status, 401);
  assert.equal((await webhook('payment.captured', { ...entity, amount: 100 })).status, 200);
  assert.equal((await summary(buyer)).subscription, null);
  await webhook('payment.failed', { ...entity, error_description: 'Card declined' });
  assert.equal((await call('billing/payments', { token: buyer.token })).data.payments[0].status, 'failed');
  await webhook('payment.captured', entity);
  assert.equal((await summary(buyer)).subscription.active, true, 'a later successful attempt on the same order counts');
});

test('admin: protected, audited coin changes, plans and statistics', async () => {
  const buyer = await newBuyer();
  assert.equal((await call('admin/overview')).status, 401);
  assert.equal((await call('admin/overview', { token: buyer.token, headers: { 'x-admin-key': 'nope' } })).status, 401);
  const credit = { userId: buyer.id, amount: 15, reason: 'Goodwill', actor: 'Ops', requestId: 'c1' };
  await Promise.all([admin('coins', { method: 'POST', body: credit }), admin('coins', { method: 'POST', body: credit })]);
  assert.equal((await summary(buyer)).coins, 35);
  assert.equal((await admin('coins', { method: 'POST', body: { ...credit, amount: -100, requestId: 'd1' } })).status, 409);
  assert.equal((await admin('coins', { method: 'POST', body: { ...credit, amount: -5, requestId: 'd2' } })).data.coins, 30);
  const audit = (await admin('audit')).data.entries.filter(e => e.target === buyer.id);
  assert.equal(audit.length, 2);
  assert.equal((await admin(`buyers/${buyer.id}`)).data.transactions.length, 3);
  assert.equal((await admin(`buyers?q=${encodeURIComponent(buyer.email)}`)).data.buyers[0].coins, 30);
  const monthly = (await admin('plans')).data.plans[0];
  assert.equal((await admin('plans/monthly', { method: 'PUT', body: { ...monthly, pricePaise: 14900, actor: 'Ops' } })).status, 200);
  assert.equal((await order(buyer)).amount, 14900);
  await admin('plans/monthly', { method: 'PUT', body: { ...monthly, actor: 'Ops' } });
  await admin('settings', { method: 'PUT', body: { unlockCost: 7, actor: 'Ops' } });
  assert.equal((await summary(buyer)).unlockCost, 7);
  await admin('settings', { method: 'PUT', body: { unlockCost: 10, actor: 'Ops' } });
  const overview = (await admin('overview')).data;
  assert.ok(overview.buyers > 1 && overview.revenuePaise > 0 && overview.topProperties.length);
  assert.ok((await admin('payments')).data.payments.length);
});

test('deleting a buyer removes the wallet and keeps payment records', async () => {
  const buyer = await newBuyer();
  await open_(buyer, P[0]); await verify(buyer, await order(buyer));
  assert.equal((await call('auth/delete', { method: 'POST', token: buyer.token })).status, 200);
  for (const table of ['buyer_wallets', 'buyer_coin_transactions', 'buyer_property_access'])
    assert.equal((await rows(`SELECT user_id FROM ${table} WHERE user_id=?`, buyer.id)).length, 0, table);
  assert.equal((await rows('SELECT id FROM buyer_payments WHERE user_id=?', buyer.id)).length, 1);
});
