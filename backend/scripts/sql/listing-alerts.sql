-- Additive property recommendation and push-delivery storage.
CREATE TABLE IF NOT EXISTS buyer_interests (user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, city TEXT NOT NULL, property_type TEXT NOT NULL, purpose TEXT NOT NULL, started TEXT NOT NULL, PRIMARY KEY(user_id,city,property_type,purpose));
CREATE TABLE IF NOT EXISTS buyer_alert_preferences (user_id TEXT PRIMARY KEY REFERENCES buyer_users(id) ON DELETE CASCADE, enabled INTEGER NOT NULL DEFAULT 1, city TEXT NOT NULL DEFAULT '', property_type TEXT NOT NULL DEFAULT '', max_price DOUBLE PRECISION NOT NULL DEFAULT 0, started TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS buyer_listing_alerts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, property_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(user_id,property_id));
CREATE TABLE IF NOT EXISTS buyer_push_devices (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES buyer_users(id) ON DELETE CASCADE, session_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS buyer_push_jobs (id TEXT PRIMARY KEY, alert_id TEXT NOT NULL REFERENCES buyer_listing_alerts(id) ON DELETE CASCADE, token TEXT NOT NULL REFERENCES buyer_push_devices(token) ON DELETE CASCADE, ticket TEXT NOT NULL DEFAULT '', attempts INTEGER NOT NULL DEFAULT 0, next_at BIGINT NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, UNIQUE(alert_id,token));
CREATE INDEX IF NOT EXISTS buyer_interests_match ON buyer_interests(city,property_type,purpose);
CREATE INDEX IF NOT EXISTS buyer_listing_alerts_user ON buyer_listing_alerts(user_id,created);
CREATE INDEX IF NOT EXISTS buyer_push_jobs_pending ON buyer_push_jobs(done,next_at);
