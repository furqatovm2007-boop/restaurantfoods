-- Platform promo codes — REFERENCE SCHEMA ONLY, NOT APPLIED, NOT NEEDED.
--
-- Orders live in Cloudflare D1, not in Supabase (Supabase is used for sign-in only), so a Supabase table could
-- not enforce anything about an order. The live implementation (app/promos.ts) keeps the same data in D1's
-- existing app_settings table, so no migration has to be run:
--   promos:*                      the codes (code, type, value, max_discount, min_order, restaurants, one_per_user,
--                                 first_order_only, max_uses, max_budget_uzs, expires, active, stopped)
--   promouse:*:<CODE>             uses           (atomic: UPDATE … WHERE uses < max_uses)
--   promospent:*:<CODE>           spent, so'm    (atomic: UPDATE … WHERE spent + discount <= max_budget_uzs)
--   promored:<CODE>:<telegram_id> one redemption per customer — the PRIMARY KEY makes a second claim fail
--   promored:<CODE>:o:<order_id>  redemptions of codes without the once-per-customer rule
-- The tables below are the equivalent relational design (SQLite / D1 syntax), if it ever moves out of app_settings.
-- Note: D1 already has a `promo_codes` table (birthday codes, app/growth.ts), hence the `platform_` prefix.

CREATE TABLE IF NOT EXISTS platform_promo_codes (
  code              TEXT PRIMARY KEY CHECK (length(code) BETWEEN 3 AND 20),
  discount_type     TEXT NOT NULL CHECK (discount_type IN ('percent', 'amount')),
  discount_value    INTEGER NOT NULL CHECK (discount_value > 0),
  max_discount_uzs  INTEGER NOT NULL DEFAULT 0,          -- required (> 0) for percent codes
  min_order_uzs     INTEGER NOT NULL DEFAULT 0,
  restaurant_ids    TEXT NOT NULL DEFAULT '[]',          -- JSON array; [] = all restaurants
  one_per_user      INTEGER NOT NULL DEFAULT 1,
  first_order_only  INTEGER NOT NULL DEFAULT 0,
  max_uses          INTEGER NOT NULL DEFAULT 0,          -- 0 = unlimited
  max_budget_uzs    INTEGER NOT NULL DEFAULT 0,          -- 0 = unlimited
  uses              INTEGER NOT NULL DEFAULT 0,
  spent_uzs         INTEGER NOT NULL DEFAULT 0,
  expires_on        TEXT,                                -- YYYY-MM-DD, Tashkent
  active            INTEGER NOT NULL DEFAULT 1,
  stopped_reason    TEXT CHECK (stopped_reason IN ('uses', 'budget')),
  created_at        TEXT NOT NULL,
  CHECK (discount_type = 'amount' OR max_discount_uzs > 0)
);

CREATE TABLE IF NOT EXISTS platform_promo_redemptions (
  id               TEXT PRIMARY KEY,
  promo_code       TEXT NOT NULL REFERENCES platform_promo_codes(code),
  user_id          TEXT NOT NULL,
  telegram_id      TEXT,
  order_id         TEXT NOT NULL UNIQUE,
  restaurant_id    TEXT NOT NULL,
  discount_amount  INTEGER NOT NULL CHECK (discount_amount > 0),
  created_at       TEXT NOT NULL
);
-- One use per customer, by the verified Telegram ID (only for codes with one_per_user = 1, enforced on insert).
CREATE UNIQUE INDEX IF NOT EXISTS platform_promo_once ON platform_promo_redemptions (promo_code, telegram_id) WHERE telegram_id IS NOT NULL;
