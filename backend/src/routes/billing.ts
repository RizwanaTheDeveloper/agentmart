import type { Database } from '../types';
import {
  adjustCoins, billingSummary, ensureBilling, fulfilPayment, hmacHex, paymentByOrder, razorpayCall, refundPayment,
  sameText, type RazorpayConfig,
} from '../lib/billing';

// Billing endpoints of the Buyer API. buyer.ts owns sign-in, rate limits and listings, and passes them in here.
type BillingContext = {
  database: Database;
  req: Request;
  url: URL;
  path: string;
  now: number;
  razorpay: RazorpayConfig;
  adminKey?: string;
  json: (data: unknown, status?: number) => Response;
  fail: (message: string, status?: number) => never;
  body: () => Promise<Record<string, unknown>>;
  limit: (key: string, maximum: number, windowMs?: number) => Promise<void>;
};

const planView = (p: any) => ({
  id: String(p.id), name: String(p.name), pricePaise: Number(p.price_paise), months: Number(p.months),
  benefits: JSON.parse(p.benefits || '[]') as string[], active: !!Number(p.active), recommended: !!Number(p.recommended),
});
const paymentView = (p: any) => ({
  id: String(p.id), planName: String(p.plan_name), amountPaise: Number(p.amount_paise), currency: String(p.currency), status: String(p.status),
  orderId: String(p.order_id), paymentId: p.payment_id ? String(p.payment_id) : '', error: String(p.error || ''), created: Number(p.created),
});
const transactionView = (x: any) => ({ id: String(x.id), kind: String(x.kind), amount: Number(x.amount), balanceAfter: Number(x.balance_after), note: String(x.note), created: Number(x.created) });
const paymentReady = (config: RazorpayConfig) => !!(config.keyId && config.keySecret);
const requestText = (value: unknown, max: number) => (typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : '');

// Razorpay calls this from its own servers, so it is authenticated by the signature over the exact request body.
export async function razorpayWebhook({ database, req, razorpay, json, fail, now }: BillingContext) {
  if (!razorpay.webhookSecret) fail('The payment webhook is not set up.', 503);
  const raw = await req.text();
  if (raw.length > 262144) fail('Request too large.', 413);
  const signature = req.headers.get('x-razorpay-signature') || '';
  if (!sameText(signature, await hmacHex(razorpay.webhookSecret!, raw))) fail('Invalid signature.', 401);
  let event: any;
  try { event = JSON.parse(raw); } catch { fail('Invalid event.'); }
  await ensureBilling(database);
  const payment = event?.payload?.payment?.entity;
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    const known = payment?.order_id ? await paymentByOrder(database, String(payment.order_id)) : null;
    if (known && Number(payment.amount) === Number(known.amount_paise) && payment.currency === known.currency)
      await fulfilPayment(database, known.order_id, String(payment.id), now);
  } else if (event.event === 'payment.failed' && payment?.order_id) {
    await database.prepare("UPDATE buyer_payments SET status='failed',error=?,updated=? WHERE order_id=? AND status='created'")
      .bind(String(payment.error_description || 'Payment failed').slice(0, 200), now, String(payment.order_id)).run();
  } else if (event.event === 'refund.processed' && payment?.id) {
    await refundPayment(database, String(payment.id), Number(payment.amount_refunded), now);
  }
  return json({ ok: true });
}

export async function buyerBilling(context: BillingContext, user: { id: string; name: string; email: string }): Promise<Response | null> {
  const { database, req, path, now, razorpay, json, fail, body, limit } = context;
  if (!path.startsWith('billing/')) return null;
  await ensureBilling(database);

  if (path === 'billing/summary' && req.method === 'GET') {
    const summary = await billingSummary(database, user.id, now);
    const plans = await database.prepare('SELECT * FROM subscription_plans WHERE active=1 ORDER BY position,id').all();
    return json({ ...summary, plans: plans.results.map(planView), paymentsAvailable: paymentReady(razorpay) });
  }
  if (path === 'billing/wallet' && req.method === 'GET') {
    const summary = await billingSummary(database, user.id, now);
    const [totals, list] = await Promise.all([
      database.prepare('SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) AS earned, COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0) AS spent, COALESCE(SUM(CASE WHEN kind=\'signup\' THEN amount ELSE 0 END),0) AS free FROM buyer_coin_transactions WHERE user_id=?').bind(user.id).first<{ earned: number; spent: number; free: number }>(),
      database.prepare('SELECT * FROM buyer_coin_transactions WHERE user_id=? ORDER BY created DESC,id LIMIT 200').bind(user.id).all(),
    ]);
    return json({ ...summary, earned: Number(totals?.earned || 0), spent: Number(totals?.spent || 0), freeCoins: Number(totals?.free || 0), transactions: list.results.map(transactionView) });
  }
  if (path === 'billing/payments' && req.method === 'GET') {
    const list = await database.prepare('SELECT * FROM buyer_payments WHERE user_id=? ORDER BY created DESC LIMIT 100').bind(user.id).all();
    return json({ payments: list.results.map(paymentView) });
  }
  if (path === 'billing/orders' && req.method === 'POST') {
    if (!paymentReady(razorpay)) fail('Payments are not set up on the server yet.', 503);
    await limit(`order:${user.id}`, 10);
    const input = await body();
    const plan = await database.prepare('SELECT * FROM subscription_plans WHERE id=? AND active=1').bind(requestText(input.planId, 40)).first<any>();
    if (!plan) fail('That plan is not available.', 404);
    const id = crypto.randomUUID();
    // The price always comes from the plan table; nothing the app sends can change it.
    let order: { id?: string } = {};
    try { order = await razorpayCall(razorpay, '/orders', { amount: Number(plan.price_paise), currency: 'INR', receipt: id, notes: { plan: plan.id, buyer: user.id } }); }
    catch (error) { console.error('Razorpay order failed:', (error as Error).message); }
    if (!order.id) fail('The payment service did not answer. Try again.', 502);
    await database.prepare("INSERT INTO buyer_payments(id,user_id,plan_id,plan_name,months,amount_paise,currency,order_id,payment_id,status,error,created,updated) VALUES(?,?,?,?,?,?,'INR',?,NULL,'created','',?,?)")
      .bind(id, user.id, plan.id, plan.name, Number(plan.months), Number(plan.price_paise), order.id, now, now).run();
    return json({ orderId: order.id, keyId: razorpay.keyId, amountPaise: Number(plan.price_paise), currency: 'INR', planName: String(plan.name), name: user.name, email: user.email }, 201);
  }
  if (path === 'billing/verify' && req.method === 'POST') {
    if (!paymentReady(razorpay)) fail('Payments are not set up on the server yet.', 503);
    await limit(`verify:${user.id}`, 30);
    const input = await body();
    const orderId = requestText(input.orderId, 80), paymentId = requestText(input.paymentId, 80), signature = requestText(input.signature, 200);
    if (!/^[A-Za-z0-9_]+$/.test(paymentId)) fail('Invalid payment.');
    const known = await paymentByOrder(database, orderId);
    if (!known || known.user_id !== user.id) fail('Payment not found.', 404);
    if (!sameText(signature, await hmacHex(razorpay.keySecret!, `${orderId}|${paymentId}`))) fail('Payment verification failed.', 400);
    if (known!.status !== 'paid') {
      // The signature shows Razorpay issued this pair. The payment itself is also read back before anything is granted.
      let payment: any;
      try {
        payment = await razorpayCall(razorpay, `/payments/${paymentId}`);
        if (payment.status === 'authorized' && payment.order_id === orderId && Number(payment.amount) === Number(known!.amount_paise))
          payment = await razorpayCall(razorpay, `/payments/${paymentId}/capture`, { amount: Number(known!.amount_paise), currency: known!.currency });
      } catch (error) {
        console.error('Razorpay check failed:', (error as Error).message);
        return json({ status: 'pending' }, 202);
      }
      if (payment.order_id !== orderId || Number(payment.amount) !== Number(known!.amount_paise) || payment.currency !== known!.currency) fail('Payment verification failed.', 400);
      if (payment.status !== 'captured') return json({ status: 'pending' }, 202);
      await fulfilPayment(database, orderId, paymentId, now);
    }
    return json({ status: 'paid', ...(await billingSummary(database, user.id, now)) });
  }
  if (path === 'billing/failed' && req.method === 'POST') {
    const input = await body();
    // Only a note for the buyer's history. It grants nothing, and a later confirmed payment still counts.
    await database.prepare("UPDATE buyer_payments SET status='failed',error=?,updated=? WHERE order_id=? AND user_id=? AND status='created'")
      .bind(requestText(input.reason, 200) || 'Payment not completed', now, requestText(input.orderId, 80), user.id).run();
    return json({ ok: true });
  }
  return null;
}

// ---- Administration (Seller Studio server, /admin page). Authenticated by ADMIN_API_KEY, never by a buyer or seller sign-in. ----
export async function billingAdmin(context: BillingContext, clientIp: string): Promise<Response | null> {
  const { database, req, url, path, now, adminKey, json, fail, body, limit } = context;
  if (!path.startsWith('admin/')) return null;
  if (!adminKey || adminKey.length < 32) fail('Administration is not set up. Set ADMIN_API_KEY (32 characters or more) on the server.', 503);
  if (!sameText(req.headers.get('x-admin-key') || '', adminKey!)) {
    await limit(`admin-fail:${clientIp}`, 10);
    fail('Wrong admin key.', 401);
  }
  await ensureBilling(database);
  const audit = (actor: string, action: string, target: string, detail: string) =>
    database.prepare('INSERT INTO billing_audit(id,actor,action,target,detail,created) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(), actor, action, target, detail, now);

  if (path === 'admin/overview' && req.method === 'GET') {
    const [totals, revenue, methods, top, cost] = await Promise.all([
      database.prepare('SELECT COUNT(*) AS buyers, COALESCE(SUM(coins),0) AS coins, COALESCE(SUM(CASE WHEN sub_expires>? THEN 1 ELSE 0 END),0) AS subscribers FROM buyer_wallets').bind(now).first<any>(),
      database.prepare("SELECT COUNT(*) AS payments, COALESCE(SUM(amount_paise),0) AS paise FROM buyer_payments WHERE status='paid'").first<any>(),
      database.prepare('SELECT method, COUNT(*) AS total FROM buyer_property_access GROUP BY method').all<any>(),
      database.prepare('SELECT property_id, COUNT(*) AS buyers, COALESCE(SUM(coins),0) AS coins FROM buyer_property_access GROUP BY property_id ORDER BY COUNT(*) DESC, property_id LIMIT 20').all<any>(),
      database.prepare("SELECT value FROM billing_settings WHERE key='unlock_cost'").first<any>(),
    ]);
    const titles = new Map<string, string>();
    if (top.results.length) {
      const rows = await database.prepare(`SELECT id,payload FROM seller_records WHERE id IN (${top.results.map(() => '?').join(',')})`).bind(...top.results.map((r) => r.property_id)).all<any>();
      for (const row of rows.results) titles.set(row.id, String(JSON.parse(row.payload).title || ''));
    }
    return json({
      buyers: Number(totals?.buyers || 0), coins: Number(totals?.coins || 0), subscribers: Number(totals?.subscribers || 0),
      payments: Number(revenue?.payments || 0), revenuePaise: Number(revenue?.paise || 0),
      unlockCost: Number(cost?.value) > 0 ? Number(cost.value) : 10,
      access: Object.fromEntries(methods.results.map((r) => [r.method, Number(r.total)])),
      topProperties: top.results.map((r) => ({ id: r.property_id, title: titles.get(r.property_id) || r.property_id, buyers: Number(r.buyers), coins: Number(r.coins) })),
    });
  }
  if (path === 'admin/buyers' && req.method === 'GET') {
    const search = `%${(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 100).replace(/[%_\\]/g, '')}%`;
    const offset = Math.max(0, Math.min(100000, Number(url.searchParams.get('offset')) || 0));
    const rows = await database.prepare("SELECT u.id,u.name,u.email,w.coins,w.sub_expires,(SELECT COUNT(*) FROM buyer_property_access a WHERE a.user_id=u.id) AS viewed,(SELECT COUNT(*) FROM buyer_property_access a WHERE a.user_id=u.id AND a.free_slot IS NOT NULL) AS free FROM buyer_users u LEFT JOIN buyer_wallets w ON w.user_id=u.id WHERE LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? ORDER BY u.created DESC,u.id LIMIT 51 OFFSET ?")
      .bind(search, search, Math.floor(offset)).all<any>();
    return json({
      buyers: rows.results.slice(0, 50).map((r) => ({
        id: r.id, name: r.name, email: r.email,
        // null: this buyer has not opened the app since billing started; the welcome coins are added then.
        coins: r.coins === null || r.coins === undefined ? null : Number(r.coins),
        subscriptionExpires: Number(r.sub_expires || 0), active: Number(r.sub_expires || 0) > now, viewed: Number(r.viewed), freeUsed: Number(r.free),
      })),
      more: rows.results.length > 50,
    });
  }
  const buyer = path.match(/^admin\/buyers\/([A-Za-z0-9_-]{1,100})$/);
  if (buyer && req.method === 'GET') {
    const [transactions, subscriptions, payments, access] = await Promise.all([
      database.prepare('SELECT * FROM buyer_coin_transactions WHERE user_id=? ORDER BY created DESC,id LIMIT 100').bind(buyer[1]).all<any>(),
      database.prepare('SELECT * FROM buyer_subscriptions WHERE user_id=? ORDER BY starts DESC LIMIT 100').bind(buyer[1]).all<any>(),
      database.prepare('SELECT * FROM buyer_payments WHERE user_id=? ORDER BY created DESC LIMIT 100').bind(buyer[1]).all<any>(),
      database.prepare('SELECT property_id,method,coins,first_at FROM buyer_property_access WHERE user_id=? ORDER BY first_at DESC LIMIT 100').bind(buyer[1]).all<any>(),
    ]);
    return json({
      transactions: transactions.results.map(transactionView),
      subscriptions: subscriptions.results.map((s) => ({ id: s.id, planName: s.plan_name, starts: Number(s.starts), expires: Number(s.expires), status: Number(s.expires) <= Number(s.starts) ? 'refunded' : Number(s.expires) <= now ? 'expired' : Number(s.starts) > now ? 'upcoming' : 'active' })),
      payments: payments.results.map(paymentView),
      access: access.results.map((a) => ({ propertyId: a.property_id, method: a.method, coins: Number(a.coins), firstAt: Number(a.first_at) })),
    });
  }
  if (path === 'admin/coins' && req.method === 'POST') {
    const input = await body();
    const userId = requestText(input.userId, 100), reason = requestText(input.reason, 200), actor = requestText(input.actor, 80), requestId = requestText(input.requestId, 80);
    const amount = Number(input.amount);
    if (!userId || !reason || !actor || !requestId) fail('Enter your name, a reason, the buyer and a request ID.');
    if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100000) fail('Enter a whole number of coins, not zero.');
    if (!(await database.prepare('SELECT id FROM buyer_users WHERE id=?').bind(userId).first())) fail('Buyer not found.', 404);
    if (!(await adjustCoins(database, { userId, amount, reason, actor, requestId }, now))) fail('The buyer does not have that many coins.', 409);
    return json({ ok: true, coins: (await billingSummary(database, userId, now)).coins });
  }
  if (path === 'admin/payments' && req.method === 'GET') {
    const rows = await database.prepare('SELECT p.*,u.email FROM buyer_payments p LEFT JOIN buyer_users u ON u.id=p.user_id ORDER BY p.created DESC LIMIT 200').all<any>();
    return json({ payments: rows.results.map((p) => ({ ...paymentView(p), email: p.email || 'Deleted buyer' })) });
  }
  if (path === 'admin/plans' && req.method === 'GET') {
    const rows = await database.prepare('SELECT * FROM subscription_plans ORDER BY position,id').all();
    return json({ plans: rows.results.map(planView) });
  }
  const plan = path.match(/^admin\/plans\/([a-z0-9-]{1,40})$/);
  if (plan && req.method === 'PUT') {
    const input = await body();
    const actor = requestText(input.actor, 80), name = requestText(input.name, 40), price = Number(input.pricePaise), months = Number(input.months);
    const benefits = Array.isArray(input.benefits) ? input.benefits.map((b) => requestText(b, 120)).filter(Boolean).slice(0, 8) : [];
    if (!actor || !name || !benefits.length) fail('Enter your name, the plan name and at least one benefit.');
    if (!Number.isInteger(price) || price < 100 || price > 100000000) fail('Enter a price of at least ₹1.');
    if (!Number.isInteger(months) || months < 1 || months > 36) fail('Enter a duration of 1 to 36 months.');
    const active = input.active === false ? 0 : 1, recommended = input.recommended === true ? 1 : 0;
    const before = await database.prepare('SELECT * FROM subscription_plans WHERE id=?').bind(plan[1]).first<any>();
    if (!before) fail('Plan not found.', 404);
    await database.batch([
      ...(recommended ? [database.prepare('UPDATE subscription_plans SET recommended=0 WHERE id<>?').bind(plan[1])] : []),
      database.prepare('UPDATE subscription_plans SET name=?,price_paise=?,months=?,benefits=?,active=?,recommended=? WHERE id=?').bind(name, price, months, JSON.stringify(benefits), active, recommended, plan[1]),
      audit(actor, 'plan', plan[1], `₹${Number(before.price_paise) / 100}/${before.months}mo → ₹${price / 100}/${months}mo, ${active ? 'on sale' : 'hidden'}`),
    ]);
    return json({ ok: true });
  }
  if (path === 'admin/settings' && req.method === 'PUT') {
    const input = await body(), actor = requestText(input.actor, 80), cost = Number(input.unlockCost);
    if (!actor || !Number.isInteger(cost) || cost < 1 || cost > 10000) fail('Enter your name and a coin price of 1 to 10000.');
    await database.batch([
      database.prepare("INSERT INTO billing_settings(key,value) VALUES('unlock_cost',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String(cost)),
      audit(actor, 'setting', 'unlock_cost', `${cost} coins per property`),
    ]);
    return json({ ok: true });
  }
  if (path === 'admin/audit' && req.method === 'GET') {
    const rows = await database.prepare('SELECT * FROM billing_audit ORDER BY created DESC LIMIT 200').all<any>();
    return json({ entries: rows.results.map((a) => ({ id: a.id, actor: a.actor, action: a.action, target: a.target, detail: a.detail, created: Number(a.created) })) });
  }
  return fail('Not found.', 404);
}

