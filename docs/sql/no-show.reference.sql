-- No-show tracking — REFERENCE ONLY, NOT APPLIED, NOT NEEDED.
--
-- Accounts and bookings live in Cloudflare D1 (Supabase is used for sign-in only), so a Supabase migration would
-- not affect them. What the feature needs already exists or is kept without a migration:
--   accounts.no_show_count      INTEGER NOT NULL DEFAULT 0     — already in D1 (drizzle migrations)
--   bookings.status = 'no_show'                                  — already supported (no CHECK constraint)
--   booking restriction          app_settings 'bookban:u:<account id>' and 'bookban:tg:<telegram chat id>'
--                                value {"until": ISO, "noShows": 3, "bookingId": …, "at": ISO} (app/no-show.ts)
-- The equivalent column, if it ever moves out of app_settings (SQLite / D1 syntax):

ALTER TABLE accounts ADD COLUMN booking_restricted_until TEXT; -- ISO-8601 UTC, NULL = no restriction

-- Increment on a no-show and restrict from the third (what app/no-show.ts markNoShow does):
-- UPDATE accounts
--    SET no_show_count = no_show_count + 1,
--        booking_restricted_until = CASE WHEN no_show_count + 1 >= 3
--                                        THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+7 days')
--                                        ELSE booking_restricted_until END
--  WHERE id = ?;
