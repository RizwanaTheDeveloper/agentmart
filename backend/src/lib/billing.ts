import type { Database } from '../types';

// Buyer monetization: coin wallet, property access, subscription plans and Razorpay payments.
// The storage adapter has no interactive transactions, so every change is one batch() (a transaction) of conditional
// statements. A batch that changes a balance locks the buyer's wallet row first, which queues concurrent requests.

export const SIGNUP_COINS = 20;
export const FREE_VIEWS = 2;
export const DEFAULT_UNLOCK_COST = 10;

export const billingSchema = [
  'CREATE TABLE IF NOT EXISTS buyer_wallets (user_id TEXT PRIMARY KEY, coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0), sub_expires BIGINT NOT NULL DEFAULT 0, created BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS buyer_coin_transactions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, balance_after INTEGER NOT NULL, reference TEXT NOT NULL, note TEXT NOT NULL, created BIGINT NOT NULL, UNIQUE(user_id,reference))',
  'CREATE INDEX IF NOT EXISTS buyer_coin_transactions_user ON buyer_coin_transactions(user_id,created)',
  'CREATE TABLE IF NOT EXISTS buyer_property_access (user_id TEXT NOT NULL, property_id TEXT NOT NULL, method TEXT NOT NULL, free_slot INTEGER, coins INTEGER NOT NULL DEFAULT 0, first_at BIGINT NOT NULL, PRIMARY KEY(user_id,property_id), UNIQUE(user_id,free_slot))',
  'CREATE INDEX IF NOT EXISTS buyer_property_access_property ON buyer_property_access(property_id)',
  'CREATE TABLE IF NOT EXISTS subscription_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, price_paise INTEGER NOT NULL CHECK (price_paise >= 100), months INTEGER NOT NULL CHECK (months >= 1), benefits TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, recommended INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS buyer_payments (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan_id TEXT NOT NULL, plan_name TEXT NOT NULL, months INTEGER NOT NULL, amount_paise INTEGER NOT NULL, currency TEXT NOT NULL, order_id TEXT NOT NULL UNIQUE, payment_id TEXT UNIQUE, status TEXT NOT NULL, error TEXT NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS buyer_payments_user ON buyer_payments(user_id,created)',
  'CREATE TABLE IF NOT EXISTS buyer_subscriptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan_id TEXT NOT NULL, plan_name TEXT NOT NULL, payment_row TEXT NOT NULL UNIQUE REFERENCES buyer_payments(id), starts BIGINT NOT NULL, expires BIGINT NOT NULL, created BIGINT NOT NULL, UNIQUE(user_id,starts))',
  'CREATE INDEX IF NOT EXISTS buyer_subscriptions_user ON buyer_subscriptions(user_id,expires)',
  'CREATE TABLE IF NOT EXISTS billing_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS billing_audit (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL, created BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS billing_audit_created ON billing_audit(created)',
];

const planBenefits = JSON.stringify(['Unlimited property detail views', 'Seller contact and chat on every property', 'Request original documents and site visits']);
// Added once. Admins change prices and text afterwards; a restart never overwrites their changes.
export const planSeeds: [string, string, number, number, number, number][] = [
  // id, name, price in paise, months, recommended, position
  ['monthly', 'Monthly', 9900, 1, 1, 1],
  ['quarterly', 'Quarterly', 99900, 3, 0, 2],
  ['yearly', 'Yearly', 199900, 12, 0, 3],
];

const billingReady = new WeakMap<Database, Promise<void>>();
export function ensureBilling(db: Database) {
  let ready = billingReady.get(db);
  if (!ready) {
    ready = db.batch([
      ...billingSchema.map(sql => db.prepare(sql)),
      ...planSeeds.map(([id, name, price, months, recommended, position]) => db
        .prepare('INSERT INTO subscription_plans(id,name,price_paise,months,benefits,active,recommended,position) VALUES(?,?,?,?,?,1,?,?) ON CONFLICT DO NOTHING')
        .bind(id, name, price, months, planBenefits, recommended, position)),
    ]).then(() => undefined).catch(error => { billingReady.delete(db); throw error; });
    billingReady.set(db, ready);
  }
  return ready;
}

const lockWallet = (db: Database, userId: string) => db.prepare('UPDATE buyer_wallets SET coins=coins WHERE user_id=?').bind(userId);

// Creates the wallet and grants the sign-up coins exactly once (UNIQUE(user_id,reference)).
export async function ensureWallet(db: Database, userId: string, now = Date.now()) {
  await ensureBilling(db);
  if (await db.prepare("SELECT id FROM buyer_coin_transactions WHERE user_id=? AND reference='signup'").bind(userId).first()) return;
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare('INSERT INTO buyer_wallets(user_id,coins,sub_expires,created) VALUES(?,0,0,?) ON CONFLICT DO NOTHING').bind(userId, now),
    lockWallet(db, userId),
    db.prepare("INSERT INTO buyer_coin_transactions(id,user_id,kind,amount,balance_after,reference,note,created) SELECT CAST(? AS TEXT),user_id,'signup',CAST(? AS INTEGER),coins+CAST(? AS INTEGER),'signup','Welcome coins',CAST(? AS BIGINT) FROM buyer_wallets WHERE user_id=? ON CONFLICT DO NOTHING")
      .bind(id, SIGNUP_COINS, SIGNUP_COINS, now, userId),
    db.prepare('UPDATE buyer_wallets SET coins=coins+CAST(? AS INTEGER) WHERE user_id=? AND EXISTS(SELECT 1 FROM buyer_coin_transactions WHERE id=?)').bind(SIGNUP_COINS, userId, id),
  ]);
}

export async function unlockCost(db: Database) {
  const row = await db.prepare("SELECT value FROM billing_settings WHERE key='unlock_cost'").first<{ value: string }>();
  const value = Number(row?.value);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_UNLOCK_COST;
}

export async function billingSummary(db: Database, userId: string, now = Date.now()) {
  await ensureWallet(db, userId, now);
  const [wallet, free, latest, cost] = await Promise.all([
    db.prepare('SELECT coins,sub_expires FROM buyer_wallets WHERE user_id=?').bind(userId).first<{ coins: number; sub_expires: number }>(),
    db.prepare('SELECT COUNT(*) AS used FROM buyer_property_access WHERE user_id=? AND free_slot IS NOT NULL').bind(userId).first<{ used: number }>(),
    db.prepare('SELECT plan_id,plan_name FROM buyer_subscriptions WHERE user_id=? AND expires>starts ORDER BY expires DESC LIMIT 1').bind(userId).first<{ plan_id: string; plan_name: string }>(),
    unlockCost(db),
  ]);
  const used = Number(free?.used || 0), expires = Number(wallet?.sub_expires || 0);
  return {
    coins: Number(wallet?.coins || 0),
    unlockCost: cost,
    freeViews: FREE_VIEWS,
    freeViewsUsed: used,
    freeViewsLeft: Math.max(0, FREE_VIEWS - used),
    subscription: latest && expires ? { planId: latest.plan_id, planName: latest.plan_name, expires, active: expires > now } : null,
  };
}

export type AccessMethod = 'free' | 'coins' | 'subscription';
const accessRow = (db: Database, userId: string, propertyId: string) =>
  db.prepare('SELECT method FROM buyer_property_access WHERE user_id=? AND property_id=?').bind(userId, propertyId).first<{ method: AccessMethod }>();
async function subscribed(db: Database, userId: string, now: number) {
  const row = await db.prepare('SELECT sub_expires FROM buyer_wallets WHERE user_id=?').bind(userId).first<{ sub_expires: number }>();
  return Number(row?.sub_expires || 0) > now;
}

// Whether this buyer may already use the property. Never spends a free view or coins.
export async function propertyAccess(db: Database, userId: string, propertyId: string, now = Date.now()): Promise<AccessMethod | null> {
  await ensureWallet(db, userId, now);
  const row = await accessRow(db, userId, propertyId);
  if (row && row.method !== 'subscription') return row.method;
  return (await subscribed(db, userId, now)) ? 'subscription' : null;
}

// Called when a buyer opens a property: already unlocked, then subscription, then a free view. null means show the paywall.
export async function openProperty(db: Database, userId: string, propertyId: string, now = Date.now()): Promise<AccessMethod | null> {
  const current = await propertyAccess(db, userId, propertyId, now);
  if (current) {
    if (current === 'subscription')
      await db.prepare("INSERT INTO buyer_property_access(user_id,property_id,method,free_slot,coins,first_at) VALUES(?,?,'subscription',NULL,0,?) ON CONFLICT DO NOTHING").bind(userId, propertyId, now).run();
    return current;
  }
  for (let slot = 1; slot <= FREE_VIEWS; slot++) {
    try {
      // A property first seen on a subscription that has ended can still take a free view. A slot already in use is skipped.
      await db.prepare("INSERT INTO buyer_property_access(user_id,property_id,method,free_slot,coins,first_at) SELECT CAST(? AS TEXT),CAST(? AS TEXT),'free',CAST(? AS INTEGER),0,CAST(? AS BIGINT) WHERE NOT EXISTS(SELECT 1 FROM buyer_property_access WHERE user_id=? AND free_slot=?) ON CONFLICT(user_id,property_id) DO UPDATE SET method='free',free_slot=excluded.free_slot WHERE buyer_property_access.method='subscription'")
        .bind(userId, propertyId, slot, now, userId, slot).run();
    } catch (error) {
      // Another request took this slot at the same moment.
      if (!/unique|duplicate/i.test(String((error as Error).message))) throw error;
    }
    const row = await accessRow(db, userId, propertyId);
    if (row && row.method !== 'subscription') return row.method;
  }
  return null;
}

// Spends coins to unlock one property, only when nothing free applies. Safe to repeat: a property is charged at most once.
export async function unlockWithCoins(db: Database, userId: string, propertyId: string, now = Date.now()): Promise<AccessMethod | null> {
  const free = await openProperty(db, userId, propertyId, now);
  if (free) return free;
  const cost = await unlockCost(db), id = crypto.randomUUID(), reference = `unlock:${propertyId}`;
  await db.batch([
    lockWallet(db, userId),
    db.prepare("INSERT INTO buyer_coin_transactions(id,user_id,kind,amount,balance_after,reference,note,created) SELECT CAST(? AS TEXT),user_id,'unlock',-CAST(? AS INTEGER),coins-CAST(? AS INTEGER),CAST(? AS TEXT),'Property unlocked',CAST(? AS BIGINT) FROM buyer_wallets WHERE user_id=? AND coins>=CAST(? AS INTEGER) ON CONFLICT DO NOTHING")
      .bind(id, cost, cost, reference, now, userId, cost),
    db.prepare('UPDATE buyer_wallets SET coins=coins-CAST(? AS INTEGER) WHERE user_id=? AND EXISTS(SELECT 1 FROM buyer_coin_transactions WHERE id=?)').bind(cost, userId, id),
    db.prepare("INSERT INTO buyer_property_access(user_id,property_id,method,free_slot,coins,first_at) SELECT CAST(? AS TEXT),CAST(? AS TEXT),'coins',NULL,CAST(? AS INTEGER),CAST(? AS BIGINT) WHERE EXISTS(SELECT 1 FROM buyer_coin_transactions WHERE id=?) ON CONFLICT(user_id,property_id) DO UPDATE SET method='coins',coins=excluded.coins")
      .bind(userId, propertyId, cost, now, id),
  ]);
  return propertyAccess(db, userId, propertyId, now);
}

// Admin credit or debit, with its audit record. The same requestId is applied once.
export async function adjustCoins(db: Database, input: { userId: string; amount: number; reason: string; actor: string; requestId: string }, now = Date.now()) {
  await ensureWallet(db, input.userId, now);
  const { userId, amount, reason, actor } = input, reference = `admin:${input.requestId}`, id = crypto.randomUUID();
  const applied = () => db.prepare('SELECT id,amount FROM buyer_coin_transactions WHERE user_id=? AND reference=?').bind(userId, reference).first<{ id: string; amount: number }>();
  await db.batch([
    lockWallet(db, userId),
    db.prepare('INSERT INTO buyer_coin_transactions(id,user_id,kind,amount,balance_after,reference,note,created) SELECT CAST(? AS TEXT),user_id,CAST(? AS TEXT),CAST(? AS INTEGER),coins+CAST(? AS INTEGER),CAST(? AS TEXT),CAST(? AS TEXT),CAST(? AS BIGINT) FROM buyer_wallets WHERE user_id=? AND coins+CAST(? AS INTEGER)>=0 ON CONFLICT DO NOTHING')
      .bind(id, amount > 0 ? 'admin_credit' : 'admin_debit', amount, amount, reference, reason, now, userId, amount),
    db.prepare('UPDATE buyer_wallets SET coins=coins+CAST(? AS INTEGER) WHERE user_id=? AND EXISTS(SELECT 1 FROM buyer_coin_transactions WHERE id=?)').bind(amount, userId, id),
    db.prepare("INSERT INTO billing_audit(id,actor,action,target,detail,created) SELECT CAST(? AS TEXT),CAST(? AS TEXT),'coins',CAST(? AS TEXT),CAST(? AS TEXT),CAST(? AS BIGINT) WHERE EXISTS(SELECT 1 FROM buyer_coin_transactions WHERE id=?)")
      .bind(crypto.randomUUID(), actor, userId, `${amount > 0 ? '+' : ''}${amount} coins: ${reason}`, now, id),
  ]);
  const done = await applied();
  return !!done && Number(done.amount) === amount;
}

// ---- Razorpay ----

export type RazorpayConfig = { keyId?: string; keySecret?: string; webhookSecret?: string; fetcher?: (url: string, init?: RequestInit) => Promise<Response> };

export async function hmacHex(secret: string, message: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function sameText(a: string, b: string) {
  let different = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return different === 0;
}

export async function razorpayCall<T>(config: RazorpayConfig, path: string, body?: unknown): Promise<T> {
  const send = config.fetcher ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const response = await send(`https://api.razorpay.com/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Basic ${btoa(`${config.keyId}:${config.keySecret}`)}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Razorpay answered ${response.status}`);
  return await response.json() as T;
}

export type PaymentRow = { id: string; user_id: string; plan_id: string; plan_name: string; months: number; amount_paise: number; currency: string; order_id: string; payment_id: string | null; status: string; error: string; created: number; updated: number };
export const paymentByOrder = (db: Database, orderId: string) => db.prepare('SELECT * FROM buyer_payments WHERE order_id=?').bind(orderId).first<PaymentRow>();

export function addMonths(from: number, months: number) {
  const date = new Date(from), day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  // 31 January plus one month is the last day of February, not early March.
  date.setUTCDate(Math.min(day, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()));
  return date.getTime();
}

// Turns a confirmed payment into a subscription, once, however often the app and the webhook report it.
// A renewal or upgrade starts when the current subscription ends, so no paid time is lost.
export async function fulfilPayment(db: Database, orderId: string, paymentId: string, now = Date.now()) {
  await ensureBilling(db);
  for (let attempt = 0; attempt < 5; attempt++) {
    const payment = await paymentByOrder(db, orderId);
    if (!payment) return false;
    if (payment.status === 'paid' || payment.status === 'refunded') return true;
    await ensureWallet(db, payment.user_id, now);
    const wallet = await db.prepare('SELECT sub_expires FROM buyer_wallets WHERE user_id=?').bind(payment.user_id).first<{ sub_expires: number }>();
    const before = Number(wallet?.sub_expires || 0), starts = Math.max(now, before), expires = addMonths(starts, Number(payment.months));
    const open = "EXISTS(SELECT 1 FROM buyer_payments WHERE id=? AND status IN ('created','failed'))";
    await db.batch([
      db.prepare(`UPDATE buyer_wallets SET sub_expires=? WHERE user_id=? AND sub_expires=? AND ${open}`).bind(expires, payment.user_id, before, payment.id),
      db.prepare(`INSERT INTO buyer_subscriptions(id,user_id,plan_id,plan_name,payment_row,starts,expires,created) SELECT CAST(? AS TEXT),user_id,CAST(? AS TEXT),CAST(? AS TEXT),CAST(? AS TEXT),CAST(? AS BIGINT),CAST(? AS BIGINT),CAST(? AS BIGINT) FROM buyer_wallets WHERE user_id=? AND sub_expires=? AND ${open} ON CONFLICT DO NOTHING`)
        .bind(crypto.randomUUID(), payment.plan_id, payment.plan_name, payment.id, starts, expires, now, payment.user_id, expires, payment.id),
      db.prepare("UPDATE buyer_payments SET status='paid',payment_id=?,error='',updated=? WHERE id=? AND EXISTS(SELECT 1 FROM buyer_subscriptions WHERE payment_row=?)")
        .bind(paymentId, now, payment.id, payment.id),
    ]);
  }
  return (await paymentByOrder(db, orderId))?.status === 'paid';
}

// A full refund ends the subscription that payment bought.
export async function refundPayment(db: Database, paymentId: string, amountPaise: number, now = Date.now()) {
  await ensureBilling(db);
  const payment = await db.prepare("SELECT * FROM buyer_payments WHERE payment_id=? AND status='paid'").bind(paymentId).first<PaymentRow>();
  if (!payment || amountPaise < Number(payment.amount_paise)) return;
  await db.batch([
    lockWallet(db, payment.user_id),
    db.prepare('UPDATE buyer_subscriptions SET expires=starts WHERE payment_row=?').bind(payment.id),
    db.prepare('UPDATE buyer_wallets SET sub_expires=COALESCE((SELECT MAX(expires) FROM buyer_subscriptions WHERE user_id=? AND expires>starts),0) WHERE user_id=?').bind(payment.user_id, payment.user_id),
    db.prepare("UPDATE buyer_payments SET status='refunded',updated=? WHERE id=?").bind(now, payment.id),
  ]);
}

// ---- What the public listing may show ----

// Facts the search filters and cards read. Everything else a seller entered is part of the property details.
const publicFacts = ['state', 'district', 'projectName', 'builder', 'builderGrade', 'landmark', 'constructionStatus', 'possessionDate', 'categories', 'category', 'listingKind', 'localityCategory', 'microMarket', 'localityRating', 'configuration', 'propertySubtype', 'bankLoan', 'advanceMonths', 'advanceCustomMonths', 'commissionType', 'commissionCustom', 'commissionPaidBy'];
// Empty values are kept (not removed) so app versions already installed keep working.
export function publicListing<T extends { insights: Record<string, unknown>; amenities: string[]; highlights: string[]; description: string }>(full: T) {
  return {
    ...full,
    insights: Object.fromEntries(Object.entries(full.insights).filter(([key]) => publicFacts.includes(key))),
    amenities: [] as string[],
    highlights: [] as string[],
    description: '',
  };
}
