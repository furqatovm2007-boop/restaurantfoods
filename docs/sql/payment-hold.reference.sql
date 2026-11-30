-- ⏳ Booking payment window, auto-cancel and auto-refund — REFERENCE ONLY (Cloudflare D1, not Supabase).
-- Nothing here has to be run: the feature works on the existing schema. Bookings and deposits live in D1;
-- Supabase holds only Auth and the demo rooms, so no Supabase migration is needed.
--
-- Requested column            → where it lives today
--   payment_status            → bookings.deposit_status
--                                 'pending' / 'p2p_wait'  = pending_payment (Click·Payme / card transfer)
--                                 'p2p_review'            = receipt under review (never expired by the timer)
--                                 'paid' / 'p2p_paid'     = paid
--                                 'expired'  + status 'cancelled' = cancelled_unpaid
--                                 'refunded' + status 'cancelled' = refunded
--                                 'refund_due' + status 'cancelled' = refund owed (admin is alerted)
--   payment_expires_at        → computed: MAX(MIN(created_at + 2h, booking_time − 2h), created_at + 15min)
--                                 (app/payment-window.ts paymentDeadline; card transfers also keep it as
--                                 `until` in app_settings 'p2p:<booking>'); GET /api/bookings returns it.
--   payment_provider          → deposits.provider ('click' | 'payme'); NULL deposit = card transfer (P2P)
--   provider_transaction_id   → deposits.click_trans_id / deposits.payme_transaction
--   refunded_at               → deposits.state 'refunded' + app_settings 'refund:<booking>'
--                                 = {"at","provider","reference","amount","manual"}
--
-- Optional, only if real columns are wanted later (manual migration; back up first):
-- ALTER TABLE bookings ADD COLUMN payment_expires_at TEXT;
-- ALTER TABLE bookings ADD COLUMN refunded_at TEXT;
-- UPDATE bookings SET refunded_at = json_extract((SELECT value FROM app_settings WHERE key = 'refund:' || bookings.id), '$.at')
--  WHERE deposit_status = 'refunded';
-- CREATE INDEX IF NOT EXISTS bookings_unpaid_idx ON bookings(status, deposit_status, created_at);

-- Read-only checks:
-- Unpaid bookings and how long they have left (Tashkent +05:00):
SELECT id, restaurant_id, date, slot, created_at, deposit_status
FROM bookings WHERE status = 'pending' AND deposit_status IN ('pending', 'p2p_wait') ORDER BY created_at;
-- Refunds owed by hand:
SELECT b.id, b.date, b.slot, s.value AS refund FROM bookings b LEFT JOIN app_settings s ON s.key = 'refund:' || b.id
WHERE b.deposit_status = 'refund_due';
