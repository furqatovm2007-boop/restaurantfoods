# Pre-launch production reset — step by step

Where the data lives (checked on the live projects):

| What | Where | Reset with |
|---|---|---|
| Restaurants, tables, menu, bookings, orders, reviews, staff, couriers, **all Telegram users**, sessions, settings | **Cloudflare D1** `restaurantfoods-db` | `scripts/reset_to_production.sql` |
| Sign-in accounts (email / Google) — only **1** user today, the admin | Supabase `auth.users` | `scripts/reset_to_production.supabase.sql` |
| DEMO rooms (10 demo restaurants, 91 tables, 70 bookings) | Supabase `public.rf_demo_*` | `scripts/reset_to_production.supabase.sql` |
| Photos (restaurant, menu, decoration, 360°) and 3D dish models | **Cloudflare R2** bucket `restaurantfoods-media` (`photos/…`, `models/…`) | dashboard, step 7 |
| Supabase Storage | **no buckets, 0 files** — nothing to empty | — |

The site's own demo pictures (`/food-*.jpg`, `/audio/…`) ship with the code, not with storage.

**Deploy first:** the commit that adds these scripts also stops the app from re-creating the DEMO "Amanda" restaurant by itself (`app/mvp.ts DEMO_SEED_ENABLED = false`) and adds the bot's fresh `/start` and the site's `SESSION_RESET`. Check that it is live (Cloudflare → Workers & Pages → restaurantfoods → Deployments) before step 4.

## 1. Find your admin Telegram ID
Cloudflare dashboard → **Storage & Databases → D1 → restaurantfoods-db → Console**:
```sql
SELECT id, role, telegram_chat_id FROM accounts
WHERE role = 'admin' OR id = 'sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe';
```
`telegram_chat_id` of your row is the number to use (it equals your Telegram user ID). If it is empty, link Telegram
to the admin account first (Profil → Telegram), otherwise the script refuses to run.

## 2. Make an undo point (D1 Time Travel, 30 days)
```bash
npx wrangler d1 time-travel info restaurantfoods-db
```
Write down the **bookmark** it prints. Undo, if ever needed:
`npx wrangler d1 time-travel restore restaurantfoods-db --bookmark=<bookmark>`

## 3. Check the tables match
```sql
SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('d1_migrations','_cf_KV','_cf_METADATA');
```
Expected **41**. If it differs, stop and send me the list (`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;`).

## 4. Put your Telegram ID into the script
Open `scripts/reset_to_production.sql`, find `REPLACE_WITH_ADMIN_TELEGRAM_ID` — it appears **once**, in step 0 — and put your number in its place, keeping the quotes: `'123456789'`.

## 5. Run it on D1
```bash
npx wrangler d1 execute restaurantfoods-db --remote --file=scripts/reset_to_production.sql
```
(or paste the whole file into the D1 Console and press Execute).
- If the ID is wrong or missing, it stops with **"integer overflow"** at `admin_guard` and **nothing is deleted** (every DELETE also checks the admin, as a second lock). Fix the ID and run again.
- The last result table should read: `restaurants 0`, `bookings 0`, `orders 0`, `restaurant_staff 0`, `sessions_other 0`, **`users 1`**, **`admins (role=admin) 1`**.

## 6. Run the Supabase part
Supabase → project **restaurantfoods** → **SQL Editor** → New query → paste `scripts/reset_to_production.supabase.sql` → **Run**.
It is one transaction and aborts with "RESET ABORTED" (nothing changed) if the admin user is missing. The final row should show `auth_users 1`, your `admin_email`, `demo_restaurants 0`, `demo_enabled false`.

## 7. Empty the photo storage (Cloudflare R2)
Cloudflare → **R2 → restaurantfoods-media → Objects**: select the `photos/` and `models/` folders → **Delete**.
For many files: bucket **Settings → Object lifecycle rules → Add rule** — prefix `photos/` (then a second rule for
`models/`), "Delete objects after 1 day"; after the files are gone, remove the rules (otherwise new uploads would be
deleted too).

## 8. What users see afterwards
- **Telegram bot:** anyone without an account who presses an old button or writes anything gets the old button
  answered and its message deleted (when Telegram still allows it — not after 48 hours), then
  *"🔄 Tizim yangilandi. Davom etish uchun … kontaktingizni qaytadan yuboring"* with the **📱 Kontaktni yuborish**
  button. Sharing the contact signs them up again with a verified number and opens the Mini App. (A bot cannot clear
  a private chat's history, so old messages stay visible.)
- **Site / Mini App:** a browser with an old sign-in gets `401 SESSION_RESET`; the page forgets the old user's stored
  data (theme and language stay) and opens the Telegram sign-in. Inside the Mini App a new account starts by itself
  and asks for the phone.
- **You (admin):** stay signed in; your Telegram, language and the platform settings (AI key, bot setup) are kept.
