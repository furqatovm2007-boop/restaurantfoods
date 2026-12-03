-- "+ Offline zakaz" — walk-in orders and the cash desk (app/walkin.ts, /api/table-orders, public/walkin.js).
-- REFERENCE ONLY. Nothing here has to run: the feature works on the existing D1 schema
--   table_orders (drizzle/0036) + app_settings 'tbmeta:<orderId>' (JSON) + admin_audit.
-- Production D1 changes are applied by hand and only after an explicit confirmation.

-- 1. How the requested fields map today ------------------------------------------------------------
--   order_source         booking_id IS NOT NULL -> 'online_booking'; otherwise 'walk_in'
--                        (online delivery / pickup orders stay in the orders table -> 'delivery')
--   payment_method       table_orders.payment: 'cash' (Naqd) | 'card' (Karta) | 'transfer' (O‘tkazma) | 'payme' | 'click'
--   created_by_staff_id  json_extract(app_settings.value,'$.createdBy')  (falls back to table_orders.waiter_id)
--   closed_by_staff_id   json_extract(app_settings.value,'$.closedBy')
--   items                table_orders.items  [{menuId,name,price,qty,comment}] (prices from the menu)
--   manual_total         json_extract(app_settings.value,'$.manualTotal')  (Tezkor summa; one 'manual' line)
--   adjusted amount      json_extract(app_settings.value,'$.adjust')  {from,to}; table_orders.total = amount taken
--   kds                  json_extract(app_settings.value,'$.kds')  ; kitchen progress in 'kds:h:<orderId>'
--   void / refund        table_orders.status = 'void' + '$.voided' {by,at,reason} + admin_audit 'receipt-void'
--   Stolsiz / Olib ketish table_number = 0 (always written as a closed receipt)

-- 2. Optional real columns (if the meta should become columns later) --------------------------------
-- ALTER TABLE table_orders ADD COLUMN order_source text NOT NULL DEFAULT 'walk_in';   -- walk_in | online_booking
-- ALTER TABLE table_orders ADD COLUMN created_by_staff_id text;
-- ALTER TABLE table_orders ADD COLUMN closed_by_staff_id text;
-- ALTER TABLE table_orders ADD COLUMN manual_total integer;
-- ALTER TABLE table_orders ADD COLUMN note text NOT NULL DEFAULT '';
-- ALTER TABLE table_orders ADD COLUMN send_to_kds integer NOT NULL DEFAULT 1;
-- ALTER TABLE table_orders ADD COLUMN void_reason text;
-- CREATE INDEX table_orders_closed_idx ON table_orders (restaurant_id, status, closed_at);
-- Backfill from the meta:
-- UPDATE table_orders SET
--   order_source = CASE WHEN booking_id IS NOT NULL THEN 'online_booking' ELSE 'walk_in' END,
--   created_by_staff_id = COALESCE((SELECT json_extract(value,'$.createdBy') FROM app_settings WHERE key='tbmeta:'||table_orders.id), waiter_id),
--   closed_by_staff_id  = (SELECT json_extract(value,'$.closedBy') FROM app_settings WHERE key='tbmeta:'||table_orders.id),
--   manual_total        = (SELECT json_extract(value,'$.manualTotal') FROM app_settings WHERE key='tbmeta:'||table_orders.id);

-- 3. Read queries -------------------------------------------------------------------------------------
-- Open walk-in tables of a restaurant (what "Ochiq stollar" shows):
SELECT t.id, t.table_number, t.total, t.opened_at, json_extract(m.value,'$.createdByName') AS opened_by
FROM table_orders t LEFT JOIN app_settings m ON m.key = 'tbmeta:' || t.id
WHERE t.restaurant_id = ?1 AND t.status = 'open'
ORDER BY t.opened_at;

-- Today's (Tashkent) desk money by source and payment — OWNER ONLY (Statistika / 23:30 Kunlik hisobot):
SELECT CASE WHEN booking_id IS NOT NULL THEN 'online_booking' ELSE 'walk_in' END AS order_source,
       payment AS payment_method, COUNT(*) AS receipts, SUM(total) AS revenue
FROM table_orders
WHERE restaurant_id = ?1 AND status = 'closed'
  AND closed_at >= strftime('%Y-%m-%dT%H:%M:%fZ', date('now','+5 hours') || 'T00:00:00', '-5 hours')
GROUP BY 1, 2;

-- Voided receipts with the owner's reason:
SELECT t.receipt_no, t.total, json_extract(m.value,'$.voided.reason') AS reason, json_extract(m.value,'$.voided.at') AS voided_at
FROM table_orders t JOIN app_settings m ON m.key = 'tbmeta:' || t.id
WHERE t.restaurant_id = ?1 AND t.status = 'void'
ORDER BY voided_at DESC;
