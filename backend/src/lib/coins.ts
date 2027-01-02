import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Database } from '../types';

// Coins: bought with Google Play Billing in the buyer app's Wallet. The server keeps every balance and checks every purchase with Google.
export const COIN_PACKS: Record<string, number> = { coins_100: 100, coins_500: 500, coins_1000: 1000 };
// What each paid feature costs. Airaa's first replies per buyer are free; after that each reply costs airaaReply coins.
export const COIN_COSTS = { chatUnlock: 10, research: 25, registerView: 10, landRecordView: 37, recordView: 3, reraView: 5, airaaReply: 3, airaaFreeReplies: 2, trendForecast: 5 } as const;

const coinSchema = [
  "CREATE TABLE IF NOT EXISTS buyer_coin_accounts (user_id TEXT PRIMARY KEY REFERENCES buyer_users(id) ON DELETE CASCADE, balance INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS buyer_coin_ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, delta INTEGER NOT NULL, reason TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS buyer_coin_purchases (purchase_token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, product_id TEXT NOT NULL, coins INTEGER NOT NULL, created TEXT NOT NULL)",
  // Every purchase token ever credited, kept even after the buyer deletes their account, so one payment can never be credited twice.
  // It holds no personal details. `claim` marks the request that recorded the token.
  "CREATE TABLE IF NOT EXISTS coin_used_tokens (purchase_token TEXT PRIMARY KEY, claim TEXT NOT NULL, created TEXT NOT NULL)",
  "INSERT OR IGNORE INTO coin_used_tokens(purchase_token,claim,created) SELECT purchase_token,'earlier',created FROM buyer_coin_purchases",
  // The government records each buyer has paid for, so opening one again is free.
  "CREATE TABLE IF NOT EXISTS buyer_record_views (user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, record_key TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (user_id, record_key))",
];

const coinsInitialized = new WeakMap<Database, Promise<void>>();
export function ensureCoins(db: Database) {
  let ready = coinsInitialized.get(db);
  if (!ready) {
    ready = db.batch(coinSchema.map(sql => db.prepare(sql))).then(() => undefined).catch(error => { coinsInitialized.delete(db); throw error; });
    coinsInitialized.set(db, ready);
  }
  return ready;
}

// One coin per 1,000 tokens, rounded up, and at least one coin per Airaa reply.
export function tokensToCoins(totalTokens: number) {
  return Math.max(1, Math.ceil((Number(totalTokens) || 0) / 1000));
}

// The buyer's latest coin movements, newest first: coins bought (positive) and coins spent (negative).
export type CoinEntry = { id: string; delta: number; reason: string; ref: string; created: string };
export async function coinHistory(db: Database, userId: string, limit = 50): Promise<CoinEntry[]> {
  await ensureCoins(db);
  const rows = await db
    .prepare("SELECT id,delta,reason,ref,created FROM buyer_coin_ledger WHERE user_id=? ORDER BY created DESC LIMIT ?")
    .bind(userId, limit)
    .all<CoinEntry>();
  return rows.results;
}

export async function coinBalance(db: Database, userId: string) {
  await ensureCoins(db);
  const row = await db.prepare("SELECT balance FROM buyer_coin_accounts WHERE user_id=?").bind(userId).first<{ balance: number }>();
  return row?.balance ?? 0;
}

// Adds coins and writes the history line together: either both are saved or neither is.
async function addCoins(db: Database, userId: string, amount: number, reason: string, ref: string) {
  await ensureCoins(db);
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO buyer_coin_accounts(user_id,balance) VALUES(?,0)").bind(userId),
    db.prepare("UPDATE buyer_coin_accounts SET balance=balance+? WHERE user_id=?").bind(amount, userId),
    db
      .prepare("INSERT INTO buyer_coin_ledger(id,user_id,delta,reason,ref,created) VALUES(?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), userId, amount, reason, ref, new Date().toISOString()),
  ]);
}

// Takes exactly `amount` coins, or nothing if the buyer has fewer. Returns whether the coins were taken.
// With `once`, a purchase with the same reason and ref is never charged a second time, even by two requests at the same moment.
export async function spendCoins(db: Database, userId: string, amount: number, reason: string, ref = "", once = false) {
  await ensureCoins(db);
  const id = crypto.randomUUID();
  const results = await db.batch([
    db.prepare("INSERT OR IGNORE INTO buyer_coin_accounts(user_id,balance) VALUES(?,0)").bind(userId),
    // Holds this wallet until the batch ends, so another request waits here and then sees the new balance.
    db.prepare("UPDATE buyer_coin_accounts SET balance=balance WHERE user_id=?").bind(userId),
    db
      .prepare(
        "INSERT INTO buyer_coin_ledger(id,user_id,delta,reason,ref,created) SELECT ?,?,CAST(? AS INTEGER),?,?,? WHERE EXISTS(SELECT 1 FROM buyer_coin_accounts WHERE user_id=? AND balance>=?)" +
          (once ? " AND NOT EXISTS(SELECT 1 FROM buyer_coin_ledger WHERE user_id=? AND reason=? AND ref=?)" : ""),
      )
      .bind(id, userId, -amount, reason, ref, new Date().toISOString(), userId, amount, ...(once ? [userId, reason, ref] : [])),
    db.prepare("UPDATE buyer_coin_accounts SET balance=balance-? WHERE user_id=? AND EXISTS(SELECT 1 FROM buyer_coin_ledger WHERE id=?)").bind(amount, userId, id),
  ]);
  return Number(results[3].meta.changes) > 0;
}

// Whether this buyer has already paid for something that is charged only once.
export async function hasPaid(db: Database, userId: string, reason: string, ref: string) {
  await ensureCoins(db);
  return !!(await db.prepare("SELECT id FROM buyer_coin_ledger WHERE user_id=? AND reason=? AND ref=? LIMIT 1").bind(userId, reason, ref).first());
}

// Sellers start with a few coins for Airaa. Their wallet is a row in the coin tables under the id seller:<id>.
export const SELLER_STARTING_COINS = 30;
export const grantCoins = (db: Database, userId: string, amount: number, reason: string, ref = "") => addCoins(db, userId, amount, reason, ref);
// Wallets already seen to be set up, so opening the Wallet does not ask the database about it every time.
const readyWallets = new WeakMap<Database, Set<string>>();
export async function sellerWalletId(db: Database, sellerId: string, email: string, name: string) {
  await ensureCoins(db);
  const id = `seller:${sellerId}`;
  const ready = readyWallets.get(db) ?? new Set<string>();
  readyWallets.set(db, ready);
  if (ready.has(id)) return id;
  // The coin tables point at the buyer user table, so the seller wallet gets a placeholder row there. It cannot be signed in to.
  // The placeholder, the starting coins and their history line are saved together. The coins are given only when the wallet has no history yet.
  const existing = await db.prepare("SELECT id FROM buyer_coin_ledger WHERE id=?").bind(`starter:${id}`).first();
  if (existing) {
    ready.add(id);
    return id;
  }
  const created = new Date().toISOString();
  await db.batch([
    db
      .prepare("INSERT OR IGNORE INTO buyer_users(id,email,name,password_hash,salt,created) VALUES(?,?,?,?,?,?)")
      .bind(id, `seller-wallet+${sellerId}@wallet.invalid`, name || email, "", "", created),
    db.prepare("INSERT OR IGNORE INTO buyer_coin_accounts(user_id,balance) VALUES(?,0)").bind(id),
    db.prepare("UPDATE buyer_coin_accounts SET balance=balance WHERE user_id=?").bind(id),
    db
      .prepare("UPDATE buyer_coin_accounts SET balance=balance+? WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM buyer_coin_ledger WHERE user_id=? AND reason='starter')")
      .bind(SELLER_STARTING_COINS, id, id),
    db
      .prepare(
        "INSERT OR IGNORE INTO buyer_coin_ledger(id,user_id,delta,reason,ref,created) SELECT ?,?,CAST(? AS INTEGER),'starter','seller',? WHERE NOT EXISTS(SELECT 1 FROM buyer_coin_ledger WHERE user_id=? AND reason='starter')",
      )
      .bind(`starter:${id}`, id, SELLER_STARTING_COINS, created, id),
  ]);
  return id;
}

// Gives back coins that were taken for a lookup that failed. The refund is recorded in the history.
export const refundCoins = (db: Database, userId: string, amount: number, ref = "") => addCoins(db, userId, amount, "refund", ref);

// Takes as many coins as the buyer has, up to `amount`. Used when a reply has already been written.
export async function spendUpTo(db: Database, userId: string, amount: number, reason: string, ref = "") {
  const balance = await coinBalance(db, userId);
  const take = Math.min(amount, balance);
  if (take > 0) await spendCoins(db, userId, take, reason, ref);
  return take;
}

// Whether a purchase token was ever credited, to any account.
export async function purchaseRecorded(db: Database, purchaseToken: string) {
  await ensureCoins(db);
  return !!(await db.prepare("SELECT purchase_token FROM coin_used_tokens WHERE purchase_token=?").bind(purchaseToken).first());
}

// Records a Google Play purchase once. A purchase token that was already recorded adds no coins again.
// The token, the coins and the history line are saved together, so a dropped connection never leaves a paid purchase without its coins.
export async function creditPurchase(db: Database, userId: string, productId: string, purchaseToken: string) {
  const coins = COIN_PACKS[productId];
  if (!coins) throw new Error("Unknown coin pack.");
  await ensureCoins(db);
  const claim = crypto.randomUUID(), created = new Date().toISOString();
  const mine = "EXISTS(SELECT 1 FROM coin_used_tokens WHERE purchase_token=? AND claim=?)";
  const results = await db.batch([
    db.prepare("INSERT OR IGNORE INTO coin_used_tokens(purchase_token,claim,created) VALUES(?,?,?)").bind(purchaseToken, claim, created),
    db
      .prepare(`INSERT INTO buyer_coin_purchases(purchase_token,user_id,product_id,coins,created) SELECT ?,?,?,CAST(? AS INTEGER),? WHERE ${mine}`)
      .bind(purchaseToken, userId, productId, coins, created, purchaseToken, claim),
    db.prepare("INSERT OR IGNORE INTO buyer_coin_accounts(user_id,balance) VALUES(?,0)").bind(userId),
    db.prepare(`UPDATE buyer_coin_accounts SET balance=balance+? WHERE user_id=? AND ${mine}`).bind(coins, userId, purchaseToken, claim),
    db
      .prepare(`INSERT INTO buyer_coin_ledger(id,user_id,delta,reason,ref,created) SELECT ?,?,CAST(? AS INTEGER),'purchase',?,? WHERE ${mine}`)
      .bind(claim, userId, coins, productId, created, purchaseToken, claim),
  ]);
  return { credited: Number(results[0].meta.changes) > 0, balance: await coinBalance(db, userId) };
}

// ---- Google Play Developer API ----
// The server needs GOOGLE_PLAY_PACKAGE_NAME (the app's package name) and GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (the path to the service account key file).
const playScope = "https://www.googleapis.com/auth/androidpublisher";

function playConfig() {
  const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME?.trim();
  const keyFile = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim();
  if (!packageName || !keyFile) throw new Error("Google Play purchases are not set up on the server yet.");
  return { packageName, keyFile };
}

async function playAccessToken(keyFile: string) {
  const key = JSON.parse(readFileSync(keyFile, "utf8")) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({ iss: key.client_email, scope: playScope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key).toString("base64url");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  if (!response.ok) throw new Error(`Google sign-in failed (${response.status}).`);
  return ((await response.json()) as { access_token: string }).access_token;
}

function playPurchaseUrl(packageName: string, productId: string, purchaseToken: string) {
  return `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
}

// Confirms with Google that the purchase is paid for (purchaseState 0) before any coins are added.
// `consumed` means it was already marked as used, which this server only does after adding the coins.
export async function checkPlayPurchase(productId: string, purchaseToken: string) {
  const { packageName, keyFile } = playConfig();
  const access = await playAccessToken(keyFile);
  const response = await fetch(playPurchaseUrl(packageName, productId, purchaseToken), { headers: { Authorization: `Bearer ${access}` } });
  if (!response.ok) throw new Error(`Google could not confirm the purchase (${response.status}).`);
  const purchase = (await response.json()) as { purchaseState?: number; consumptionState?: number };
  if (purchase.purchaseState !== 0) throw new Error("This purchase is not complete.");
  return { consumed: purchase.consumptionState === 1 };
}

// Marks the purchase as used, so Google does not refund it. Coins are already added by then.
export async function consumePlayPurchase(productId: string, purchaseToken: string) {
  const { packageName, keyFile } = playConfig();
  const access = await playAccessToken(keyFile);
  const response = await fetch(`${playPurchaseUrl(packageName, productId, purchaseToken)}:consume`, { method: "POST", headers: { Authorization: `Bearer ${access}` } });
  if (!response.ok) throw new Error(`Google could not finish the purchase (${response.status}).`);
}
