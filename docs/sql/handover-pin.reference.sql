-- Delivery handover PIN — REFERENCE ONLY, NOT APPLIED, NOT NEEDED.
--
-- Orders live in Cloudflare D1 (Supabase is sign-in only), so a Supabase migration would not affect them, and
-- Supabase RLS cannot hide a column of a D1 table. The live implementation (app/handover.ts) keeps the data in
-- D1's existing app_settings table, which no client query ever reads — so the PIN can only leave the server
-- through the two code paths that check the role (the order's client once picked up, or an administrator):
--   hpin:<order_id>      the 4-digit PIN (1000–9999), made with every delivery order
--   hpinfail:<order_id>  wrong tries {n, until}: 5 wrong → 30 s pause
--   cdone:<order_id>     {at, courier}: the delivery time (delivered_at), used by the courier's earnings
-- The equivalent columns, if the data ever moves into the orders table (SQLite / D1 syntax):

ALTER TABLE orders ADD COLUMN handover_pin TEXT CHECK (handover_pin IS NULL OR handover_pin GLOB '[1-9][0-9][0-9][0-9]');
ALTER TABLE orders ADD COLUMN delivered_at TEXT; -- ISO-8601 UTC
-- Note: every query that returns orders.* to couriers or restaurants would then have to drop handover_pin.
