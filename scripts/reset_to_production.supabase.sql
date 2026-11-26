-- =====================================================================================================================
--  RestaurantFoods — PRE-LAUNCH RESET, Supabase part  (project restaurantfoods · run in the Supabase SQL Editor)
-- =====================================================================================================================
--  Supabase here holds only: sign-in (auth.users — email / Google; Telegram users are NOT in Supabase, they live in
--  Cloudflare D1, see scripts/reset_to_production.sql) and the DEMO rooms (public.rf_demo_*). There are no Storage
--  buckets (photos and 3D models are in Cloudflare R2 "restaurantfoods-media").
--
--  Supabase has no Telegram IDs, so the admin is kept by its Supabase user ID — the established administrator of the
--  app (app/access.ts EXISTING_ADMIN_ID = 'sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe'). Check it first:
--      select id, email from auth.users where id = '4fcd0d25-6ec1-4e10-a15f-8005d683edfe';
--
--  One transaction: if the admin is missing, it raises an exception and NOTHING is changed.
--  Deleting from auth.users also removes those users' identities, sessions, refresh tokens and MFA factors
--  (Supabase's own ON DELETE CASCADE). Schema, functions (rf_demo_room, rls_auto_enable), RLS policies and the
--  rf_demo_settings row are kept; the demo rooms are switched off there.
-- =====================================================================================================================
begin;

do $$
begin
  if (select count(*) from auth.users where id = '4fcd0d25-6ec1-4e10-a15f-8005d683edfe') <> 1 then
    raise exception 'RESET ABORTED: the admin Supabase user 4fcd0d25-6ec1-4e10-a15f-8005d683edfe was not found — nothing changed.';
  end if;
end $$;

-- Every other sign-in account (with its identities / sessions / refresh tokens, by cascade).
delete from auth.users where id <> '4fcd0d25-6ec1-4e10-a15f-8005d683edfe';

-- DEMO rooms (children first).
delete from public.rf_demo_bookings;
delete from public.rf_demo_tables;
delete from public.rf_demo_events;
delete from public.rf_demo_restaurants;
-- Configuration row kept; demo rooms off (the catalogue asks rf_demo_room()).
update public.rf_demo_settings set enabled = false;

commit;

-- VERIFICATION — expected: auth_users 1 (the admin), demo restaurants 0, demo enabled false.
select
  (select count(*) from auth.users)                                                         as auth_users,
  (select email from auth.users where id = '4fcd0d25-6ec1-4e10-a15f-8005d683edfe')           as admin_email,
  (select count(*) from auth.sessions where user_id <> '4fcd0d25-6ec1-4e10-a15f-8005d683edfe') as other_sessions,
  (select count(*) from public.rf_demo_restaurants)                                          as demo_restaurants,
  (select count(*) from public.rf_demo_bookings)                                             as demo_bookings,
  (select enabled from public.rf_demo_settings limit 1)                                      as demo_enabled;
