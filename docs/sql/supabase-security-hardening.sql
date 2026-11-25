-- RestaurantFoods — Supabase security hardening (pre-launch audit, 2026-11-25). Idempotent: safe to run again.
--
-- Audit result: the Supabase project (edfpytsribkqxtdfimww) holds ONLY the five DEMO tables below; every real
-- table (restaurants, restaurant_tables, menu, decorations, bookings, orders, service_requests, banquets,
-- promo codes, restaurant_staff, …) lives in Cloudflare D1 and is reachable only through the Worker's API, where
-- tenant isolation is enforced in code (app/staff.ts restaurantAccess). Supabase RLS cannot protect D1.
-- Found in Supabase: RLS already ON for all five tables; no anon/authenticated write grant anywhere; direct
-- access denied except DEMO events (read) and a user's own DEMO bookings (read). This script only re-asserts
-- that state so a future table or grant cannot silently loosen it. Running it changes nothing today.

-- 1) RLS on every table in public (current and the DEMO ones by name).
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', t.schemaname, t.tablename);
  END LOOP;
END $$;

-- 2) No direct writes from the browser roles on any public table (the API writes with the service role).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;

-- 3) The DEMO read policies, exactly as they are now (re-created only if missing).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rf_demo_bookings' AND policyname='own_demo_bookings') THEN
    CREATE POLICY own_demo_bookings ON public.rf_demo_bookings FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='rf_demo_events' AND policyname='demo_event_read') THEN
    CREATE POLICY demo_event_read ON public.rf_demo_events FOR SELECT TO anon, authenticated USING (true);
  END IF;
END $$;

-- 4) The automatic RLS helper stays callable by the owner roles only.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

-- Dashboard (not SQL): Authentication → Policies / Password security → turn on "Leaked password protection".
