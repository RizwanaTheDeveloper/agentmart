-- Buyer wallets, property access, subscription plans and payments (PostgreSQL). Additive and safe to run again.
-- The server also creates these on first use (backend/src/lib/billing.ts); run this to migrate ahead of a release.
CREATE TABLE IF NOT EXISTS buyer_wallets (user_id TEXT PRIMARY KEY, coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0), sub_expires BIGINT NOT NULL DEFAULT 0, created BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS buyer_coin_transactions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, balance_after INTEGER NOT NULL, reference TEXT NOT NULL, note TEXT NOT NULL, created BIGINT NOT NULL, UNIQUE(user_id,reference));
CREATE INDEX IF NOT EXISTS buyer_coin_transactions_user ON buyer_coin_transactions(user_id,created);
CREATE TABLE IF NOT EXISTS buyer_property_access (user_id TEXT NOT NULL, property_id TEXT NOT NULL, method TEXT NOT NULL, free_slot INTEGER, coins INTEGER NOT NULL DEFAULT 0, first_at BIGINT NOT NULL, PRIMARY KEY(user_id,property_id), UNIQUE(user_id,free_slot));
CREATE INDEX IF NOT EXISTS buyer_property_access_property ON buyer_property_access(property_id);
CREATE TABLE IF NOT EXISTS subscription_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, price_paise INTEGER NOT NULL CHECK (price_paise >= 100), months INTEGER NOT NULL CHECK (months >= 1), benefits TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, recommended INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS buyer_payments (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan_id TEXT NOT NULL, plan_name TEXT NOT NULL, months INTEGER NOT NULL, amount_paise INTEGER NOT NULL, currency TEXT NOT NULL, order_id TEXT NOT NULL UNIQUE, payment_id TEXT UNIQUE, status TEXT NOT NULL, error TEXT NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS buyer_payments_user ON buyer_payments(user_id,created);
CREATE TABLE IF NOT EXISTS buyer_subscriptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan_id TEXT NOT NULL, plan_name TEXT NOT NULL, payment_row TEXT NOT NULL UNIQUE REFERENCES buyer_payments(id), starts BIGINT NOT NULL, expires BIGINT NOT NULL, created BIGINT NOT NULL, UNIQUE(user_id,starts));
CREATE INDEX IF NOT EXISTS buyer_subscriptions_user ON buyer_subscriptions(user_id,expires);
CREATE TABLE IF NOT EXISTS billing_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS billing_audit (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL, created BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS billing_audit_created ON billing_audit(created);
INSERT INTO subscription_plans(id,name,price_paise,months,benefits,active,recommended,position) VALUES('monthly','Monthly',9900,1,'["Unlimited property detail views","Seller contact and chat on every property","Request original documents and site visits"]',1,1,1) ON CONFLICT DO NOTHING;
INSERT INTO subscription_plans(id,name,price_paise,months,benefits,active,recommended,position) VALUES('quarterly','Quarterly',99900,3,'["Unlimited property detail views","Seller contact and chat on every property","Request original documents and site visits"]',1,0,2) ON CONFLICT DO NOTHING;
INSERT INTO subscription_plans(id,name,price_paise,months,benefits,active,recommended,position) VALUES('yearly','Yearly',199900,12,'["Unlimited property detail views","Seller contact and chat on every property","Request original documents and site visits"]',1,0,3) ON CONFLICT DO NOTHING;
