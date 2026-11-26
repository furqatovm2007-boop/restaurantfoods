-- =====================================================================================================================
--  RestaurantFoods — PRE-LAUNCH PRODUCTION RESET  (Cloudflare D1: restaurantfoods-db)
-- =====================================================================================================================
--  WHERE THIS RUNS: the operational database is Cloudflare D1 (SQLite), NOT Supabase. Restaurants, tables, menu,
--  bookings, orders, reviews, staff, couriers, Telegram users and sessions all live here. Supabase holds only the
--  sign-in (Auth) and the demo-room tables — see scripts/reset_to_production.supabase.sql for that part.
--
--  NOT run automatically. Run it yourself, once, after a Time Travel bookmark (see docs/PRODUCTION_RESET.md):
--      npx wrangler d1 time-travel info restaurantfoods-db                      (note the bookmark = your undo point)
--      npx wrangler d1 execute restaurantfoods-db --remote --file=scripts/reset_to_production.sql
--
--  ✏️  BEFORE RUNNING: in step 0 below, put your own numeric Telegram ID in place of the placeholder (it appears
--      only once in this file) — the private-chat ID linked to the admin account (accounts.telegram_chat_id).
--
--  SAFETY
--   • Step 1 stops the script with an error ("integer overflow") unless EXACTLY ONE active admin account has that
--     Telegram ID. As a second lock, every DELETE below also carries the same condition, so even a run that went on
--     past the error deletes nothing. You cannot lock yourself out.
--   • User accounts are deleted LAST: if anything fails half-way, no account is touched. The script is idempotent —
--     run it again after fixing the cause.
--
--  DELETED: every restaurant (incl. DEMO "Amanda" and rf-demo-*), its tables, menu, photos/3D links, bookings,
--    deposits, payments, orders, reviews, waitlist, banquet requests, table service requests, kitchen states,
--    no-show marks, staff, couriers' data, florists' data, promo codes and their usage, sessions and sign-in codes,
--    and every account except the admin.
--  KEPT: the schema, indexes, triggers and d1_migrations; the admin account (and its own sessions, cards, language);
--    platform configuration in app_settings (openai_key = the encrypted admin OpenAI key, ai_engine, Telegram bot
--    setup, health monitoring); blog_posts (platform content); admin_audit (audit trail); revoked_sessions (token
--    denylist, expires by itself).
--  After this the app no longer re-creates the DEMO restaurant by itself (app/mvp.ts DEMO_SEED_ENABLED = false).
-- =====================================================================================================================

PRAGMA defer_foreign_keys = on;

-- 0) The one account to keep -------------------------------------------------------------------------------------------
DROP TABLE IF EXISTS _rf_reset_admin;
CREATE TABLE _rf_reset_admin (id TEXT PRIMARY KEY, chat TEXT NOT NULL);
INSERT INTO _rf_reset_admin (id, chat)
SELECT id, telegram_chat_id
FROM accounts
WHERE telegram_chat_id = 'REPLACE_WITH_ADMIN_TELEGRAM_ID'
  AND (role = 'admin' OR id = 'sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe')   -- the established admin (app/access.ts)
  AND COALESCE(status, 'active') <> 'suspended';

-- 1) SAFETY GUARD: exactly one admin, or the script stops here with an error -----------------------------------------
SELECT CASE WHEN (SELECT COUNT(*) FROM _rf_reset_admin) = 1 THEN 'admin found — continuing'
            ELSE abs(-9223372036854775808) END AS admin_guard;

-- 2) Restaurant data (children first: deposits → bookings → restaurants) ----------------------------------------------
DELETE FROM deposits          WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM payments          WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM table_holds       WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM bookings          WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM orders            WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM table_orders      WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM reviews           WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM waitlist          WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM service_requests  WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;   -- "Ofitsiant chaqirish" + "Tayyor"
DELETE FROM service_alerts    WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM table_live_status WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM camera_feeds      WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM camera_keys       WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM menu              WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM restaurant_tables WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM peak_rules        WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM pos_sales         WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM pos_products      WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM telegram_links    WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM restaurant_staff  WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;   -- hostess / waiter / chef / manager
DELETE FROM restaurants       WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;

-- 3) Users' data: flowers, penalties, cards, promo codes, AI quota, requests, invites, codes ----------------------------
DELETE FROM flower_orders      WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM flowers            WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM penalties          WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM payment_cards      WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1 AND user_id NOT IN (SELECT id FROM _rf_reset_admin);
DELETE FROM promo_codes        WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM ai_quota           WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM access_requests    WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;   -- courier / owner applications
DELETE FROM account_invites    WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM booking_phone_otps WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM otp_challenges     WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM sms_cooldowns      WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM rate_limits        WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;

-- 4) Sessions and sign-in codes (the admin's own sessions stay, so you are not signed out) ------------------------------
DELETE FROM telegram_logins     WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM telegram_user_links WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1;
DELETE FROM telegram_sessions   WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1 AND user_id NOT IN (SELECT id FROM _rf_reset_admin);
-- persistent_sessions.user_id is the Supabase UUID (without the 'sb:' prefix)
DELETE FROM persistent_sessions WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1
  AND user_id NOT IN (SELECT id FROM _rf_reset_admin) AND user_id NOT IN (SELECT substr(id, 4) FROM _rf_reset_admin WHERE id LIKE 'sb:%');
DELETE FROM account_session_cutoffs WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1 AND user_id NOT IN (SELECT id FROM _rf_reset_admin)
  AND user_id NOT IN (SELECT substr(id, 4) FROM _rf_reset_admin WHERE id LIKE 'sb:%');

-- 5) app_settings: per-restaurant / per-user / per-order / per-chat records go (kitchen states 'kds:', handover PINs
--    'hpin:', courier shifts 'courier_online:', platform promo codes 'promos:' + usage, decorations 'decor:', 3D hall
--    'hall3d:' and the 3D/360° request list 'hall3d-leads', daily reports, bot chat state 'tgkbd-gone:', …);
--    platform configuration stays.
DELETE FROM app_settings
WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1
  AND (instr(key, ':') > 0 OR key = 'hall3d-leads')
  AND key NOT IN ('tg:setup')
  AND key NOT LIKE 'tg:sync-old-users:%'
  AND key NOT LIKE 'health:%'
  AND key NOT IN (SELECT 'tglang:' || chat FROM _rf_reset_admin)
  AND key NOT IN (SELECT 'theme:' || id FROM _rf_reset_admin);
--    (kept, no ':' in the key: openai_key, ai_engine and any other platform-wide setting)

-- 6) Accounts — LAST: everyone except the admin ------------------------------------------------------------------------
DELETE FROM accounts WHERE (SELECT COUNT(*) FROM _rf_reset_admin) = 1 AND id NOT IN (SELECT id FROM _rf_reset_admin);
UPDATE accounts SET no_show_count = 0 WHERE id IN (SELECT id FROM _rf_reset_admin);

-- 7) VERIFICATION — expected: restaurants 0, bookings 0, orders 0, menu 0, staff 0, sessions_other 0, users 1, admins 1
SELECT 'restaurants' AS item, COUNT(*) AS rows FROM restaurants
UNION ALL SELECT 'restaurant_tables', COUNT(*) FROM restaurant_tables
UNION ALL SELECT 'menu', COUNT(*) FROM menu
UNION ALL SELECT 'bookings', COUNT(*) FROM bookings
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'reviews', COUNT(*) FROM reviews
UNION ALL SELECT 'restaurant_staff', COUNT(*) FROM restaurant_staff
UNION ALL SELECT 'promo_codes', COUNT(*) FROM promo_codes
UNION ALL SELECT 'sessions_other', (SELECT COUNT(*) FROM telegram_sessions WHERE user_id NOT IN (SELECT id FROM _rf_reset_admin))
UNION ALL SELECT 'users', COUNT(*) FROM accounts
UNION ALL SELECT 'admins (role=admin)', (SELECT COUNT(*) FROM accounts WHERE id IN (SELECT id FROM _rf_reset_admin) AND (role = 'admin' OR id = 'sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe'))
UNION ALL SELECT 'app_settings kept', COUNT(*) FROM app_settings;

DROP TABLE IF EXISTS _rf_reset_admin;
