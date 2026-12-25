-- RestaurantFoods: double-booking guard (reference, run by hand on D1).
-- Bookings live in Cloudflare D1 (SQLite), not in Supabase, so this is SQLite, not a Postgres RPC.
--
-- What already protects every booking today (no action needed):
--   1. Each booking insert is one atomic statement:
--        INSERT INTO bookings (...) SELECT ... WHERE NOT EXISTS (overlapping active booking)
--      (app/api/bookings/route.ts, app/api/bookings/quick/route.ts). D1 runs writes one at a time,
--      so two guests pressing "Bronni tasdiqlash" in the same second cannot both pass the check:
--      the second statement inserts 0 rows and the API answers 409.
--   2. Triggers bookings_no_overlap_insert / _update (drizzle/0005) abort any overlapping insert
--      or update with 'booking_overlap' (409 as well), whatever code path wrote it.
--   Active = status 'pending' (holding, incl. the 20-minute card-transfer window until the 5-minute
--   cron cancels it) or 'confirmed' (incl. checked in: checked_in_at set).
--
-- Optional hardening below: the triggers also look at joined tables (merged_table) and at
-- bookings that end after midnight. Run in Windows CMD:
--   npx wrangler d1 execute restaurantfoods-db --remote --file=docs/sql/booking-overlap.reference.sql

DROP TRIGGER IF EXISTS bookings_no_overlap_insert;
DROP TRIGGER IF EXISTS bookings_no_overlap_update;

CREATE TRIGGER bookings_no_overlap_insert BEFORE INSERT ON bookings WHEN NEW.status IN ('pending','confirmed') BEGIN
  SELECT RAISE(ABORT,'booking_overlap') WHERE EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.id<>NEW.id AND b.restaurant_id=NEW.restaurant_id AND b.date=NEW.date
      AND b.status IN ('pending','confirmed')
      AND (b.table_number IN (NEW.table_number, NEW.merged_table) OR b.merged_table IN (NEW.table_number, NEW.merged_table))
      AND (CAST(substr(b.slot,1,2) AS INTEGER)*60+CAST(substr(b.slot,4,2) AS INTEGER))
        < (CASE WHEN NEW.end_slot<>'' THEN CAST(substr(NEW.end_slot,1,2) AS INTEGER)*60+CAST(substr(NEW.end_slot,4,2) AS INTEGER)
             + CASE WHEN NEW.end_slot<=NEW.slot THEN 1440 ELSE 0 END
           ELSE CAST(substr(NEW.slot,1,2) AS INTEGER)*60+CAST(substr(NEW.slot,4,2) AS INTEGER)+120 END)
      AND (CASE WHEN b.end_slot<>'' THEN CAST(substr(b.end_slot,1,2) AS INTEGER)*60+CAST(substr(b.end_slot,4,2) AS INTEGER)
             + CASE WHEN b.end_slot<=b.slot THEN 1440 ELSE 0 END
           ELSE CAST(substr(b.slot,1,2) AS INTEGER)*60+CAST(substr(b.slot,4,2) AS INTEGER)+120 END)
        > (CAST(substr(NEW.slot,1,2) AS INTEGER)*60+CAST(substr(NEW.slot,4,2) AS INTEGER)));
END;

CREATE TRIGGER bookings_no_overlap_update BEFORE UPDATE OF status,date,slot,end_slot,table_number,merged_table ON bookings WHEN NEW.status IN ('pending','confirmed') BEGIN
  SELECT RAISE(ABORT,'booking_overlap') WHERE EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.id<>NEW.id AND b.restaurant_id=NEW.restaurant_id AND b.date=NEW.date
      AND b.status IN ('pending','confirmed')
      AND (b.table_number IN (NEW.table_number, NEW.merged_table) OR b.merged_table IN (NEW.table_number, NEW.merged_table))
      AND (CAST(substr(b.slot,1,2) AS INTEGER)*60+CAST(substr(b.slot,4,2) AS INTEGER))
        < (CASE WHEN NEW.end_slot<>'' THEN CAST(substr(NEW.end_slot,1,2) AS INTEGER)*60+CAST(substr(NEW.end_slot,4,2) AS INTEGER)
             + CASE WHEN NEW.end_slot<=NEW.slot THEN 1440 ELSE 0 END
           ELSE CAST(substr(NEW.slot,1,2) AS INTEGER)*60+CAST(substr(NEW.slot,4,2) AS INTEGER)+120 END)
      AND (CASE WHEN b.end_slot<>'' THEN CAST(substr(b.end_slot,1,2) AS INTEGER)*60+CAST(substr(b.end_slot,4,2) AS INTEGER)
             + CASE WHEN b.end_slot<=b.slot THEN 1440 ELSE 0 END
           ELSE CAST(substr(b.slot,1,2) AS INTEGER)*60+CAST(substr(b.slot,4,2) AS INTEGER)+120 END)
        > (CAST(substr(NEW.slot,1,2) AS INTEGER)*60+CAST(substr(NEW.slot,4,2) AS INTEGER)));
END;

-- Faster availability checks (safe to run any time).
CREATE INDEX IF NOT EXISTS bookings_active_slot ON bookings (restaurant_id, date, table_number, status);
CREATE INDEX IF NOT EXISTS bookings_active_merged ON bookings (restaurant_id, date, merged_table, status);
