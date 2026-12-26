import { env } from 'cloudflare:workers';

/*
 * SIMPLE_MVP_MODE: the 3-step flow — 1) choose a restaurant, 2) pick a table (and optionally dishes) on one
 * page, 3) confirm with name, phone, time and guests. While it is on:
 *  - the site hides flowers, the AI assistant, Call AI, Smart Vision and pricing tiers from the menus and the
 *    landing page (public/mvp-mode.js mirrors this flag for the browser; tests keep both in step);
 *  - POST /api/bookings/quick takes a booking without card binding, online deposit, SMS code or penalty
 *    texts, saves it and tells the restaurant on Telegram.
 * Nothing is removed: switch this to false and every full feature (deposits, OTP, card guarantee, flowers,
 * AI, pricing) is back as it was. The regular /api/bookings keeps all its checks either way.
 */
export const SIMPLE_MVP_MODE = true;
/*
 * Who may book in this mode: 'telegram' — the guest signs in with Telegram at checkout (the Mini App signs in
 * by itself; on the web the bot asks for the contact once), so name, phone and the Telegram chat come from
 * Telegram and both sides get messages there (now: no booking and no "sent to Telegram" without a verified
 * Telegram account). 'guest' — name and phone typed in, no sign-in; the success
 * screen gives a t.me/<bot>?start=book_<id> link so the guest gets the booking and the restaurant's answer in
 * Telegram with one tap.
 */
export const MVP_CHECKOUT: 'telegram' | 'guest' = 'telegram';

/*
 * Prepayment to one central card (app/p2p.ts): shown to the guest when the restaurant asks for a deposit,
 * dishes are pre-ordered, or the guest has 2 recent cancellations. The site owner checks each receipt in
 * Telegram (SUPER_ADMIN_TG_ID) and forwards the money to the restaurant. Set the real card and chat id here or
 * as Worker variables (CENTRAL_PAYMENT_CARD, CENTRAL_PAYMENT_HOLDER, SUPER_ADMIN_TG_ID); while the card still
 * has X's in it the step stays off and bookings go through without prepayment.
 */
export const CENTRAL_PAYMENT_CARD = '8600 XXXX XXXX XXXX';
export const CENTRAL_PAYMENT_HOLDER = 'MUHAMMADJON F.';
export const SUPER_ADMIN_TG_ID = '';

/*
 * "Amanda Restaurant": the featured demo card (first in the catalogue). It is a demo (is_demo=1, DEMO tag
 * on the card and page): bookings for it run the whole flow on screen but are not saved or sent anywhere.
 * Created once, idempotently (INSERT OR IGNORE), by the cron and the catalogue.
 */
export const AMANDA_ID = 'rf-demo-amanda';
const ADMIN_ID = 'sb:4fcd0d25-6ec1-4e10-a15f-8005d683edfe';
const TABLES: [number, number, string, number, number, string][] = [
  [1, 2, 'Deraza yonida, ikki kishilik', 18, 22, 'round'],
  [2, 2, 'Deraza yonida, romantik', 38, 22, 'round'],
  [3, 4, 'Zal markazi', 62, 22, 'round'],
  [4, 4, 'Zal markazi', 82, 22, 'round'],
  [5, 4, 'Oilaviy stol', 18, 52, 'rectangle'],
  [6, 6, 'Katta oilaviy stol', 40, 52, 'rectangle'],
  [7, 6, 'Katta oilaviy stol', 62, 52, 'rectangle'],
  [8, 2, 'Bar yonida', 84, 52, 'round'],
  [9, 8, 'VIP kabina — yumshoq divan', 26, 80, 'rectangle'],
  [10, 4, 'Terrasa tomonda', 62, 80, 'round'],
];
const MENU: [string, string, number, string, string, string][] = [
  ['steak', 'Amanda signature steyk', 145000, 'Asosiy taomlar', 'food-grill.jpg', 'Ko‘mirda pishirilgan mol go‘shti, sabzavotlar va sous.'],
  ['caesar', 'Sezar salati', 58000, 'Salatlar', 'food-salad.jpg', 'Tovuq, aysberg, parmezan va kreker.'],
  ['pasta', 'Pasta Alfredo', 72000, 'Asosiy taomlar', 'food-pasta.jpg', 'Qaymoqli sous, tovuq va qo‘ziqorin.'],
  ['pizza', 'Margarita pitsa', 85000, 'Pitsa', 'food-pizza.jpg', 'Tomat sousi, motsarella va rayhon.'],
  ['burger', 'Amanda burger', 65000, 'Asosiy taomlar', 'food-burger.jpg', 'Mol go‘shti kotleti, cheddar, kartoshka fri bilan.'],
  ['bread', 'Tandir non va qaymoq', 22000, 'Nonlar', 'food-bread.jpg', 'Issiq tandir noni, uy qaymog‘i va asal.'],
  ['cheesecake', 'Chizkeyk', 45000, 'Desertlar', 'food-dessert.jpg', 'Klassik Nyu-York chizkeyki, rezavor sous.'],
  ['cappuccino', 'Kapuchino', 28000, 'Ichimliklar', 'food-coffee.jpg', 'Arabika, sut ko‘pigi.'],
];

/*
 * Production launch: the "Amanda" DEMO restaurant is no longer re-created by itself. Before, /api/catalog and
 * /api/tables seeded it whenever it was missing — so the pre-launch reset (scripts/reset_to_production.sql) would
 * have been undone by the next visitor. Set to true only for a demo / staging deployment.
 */
export const DEMO_SEED_ENABLED = false;
/*
 * Demo / test restaurants ("rf-demo-*", is_demo = 1, "[DEMO] …") are in the public catalog only through the admin's
 * switch (LISTED_SQL below), whatever the demo switch in Supabase says; rankings and the bot never list them. They stay visible to the admin
 * in Restoranlarni boshqarish (filter DEMO) until purged with "Butunlay o‘chirish" (app/restaurant-purge.ts).
 * true only for a demo / staging deployment.
 */
export const PUBLIC_DEMO = false;
export const NOT_DEMO_SQL = (a: string) => `COALESCE(${a}.is_demo,0)=0 AND ${a}.id NOT LIKE 'rf-demo-%' AND ${a}.name NOT LIKE '[DEMO]%'`;
/*
 * Test venues an owner left behind (e.g. "Ehdhd"): kept in D1 untouched (no bookings or data deleted), only left out of
 * the public catalogue and the AI guide. Names are compared lower-cased and trimmed.
 */
export const HIDDEN_TEST_NAMES = ['ehdhd'];
export const NOT_HIDDEN_SQL = (a: string) => `lower(trim(${a}.name)) NOT IN (${HIDDEN_TEST_NAMES.map((n) => `'${n.replace(/'/g, "''")}'`).join(',')})`;

/*
 * "Lazurit Bistro" — the main sample restaurant (is_demo=1, DEMO tag on its card and page). It and the other DEMO
 * restaurants are listed while the admin's switch is on, so a visitor can try menu -> table -> booking on screen; as with every demo, bookings
 * for it are not saved or sent anywhere. Created once, idempotently (INSERT OR IGNORE), by the catalogue.
 * false hides it again (its rows stay; purge them from Restoranlarni boshqarish if needed).
 */
export const SHOWCASE_ENABLED = true;
export const SHOWCASE_ID = 'rf-demo-lazurit';
/** Ten dishes, one per photo in /public/demo-assets, no repeated names; prices in so'm. */
export const SHOWCASE_MENU: [string, string, number, string, string, string][] = [
  ['ribs', 'BBQ mol qovurg‘asi', 155000, 'Asosiy taomlar', 'food-grill.jpg', 'Ko‘mirda sekin pishirilgan qovurg‘a, pomidor va achchiq sous bilan.'],
  ['curry', 'Tovuqli karri va naan', 68000, 'Asosiy taomlar', 'food-curry.jpg', 'Ziravorli qaymoqli sousda tovuq, issiq naan non bilan.'],
  ['burger', 'Klassik chizburger', 62000, 'Asosiy taomlar', 'food-burger.jpg', 'Mol go‘shti kotleti, cheddar, pomidor va piyoz.'],
  ['pasta', 'Farfalle pomidor va rayhon bilan', 64000, 'Asosiy taomlar', 'food-pasta.jpg', 'Kapalak pasta, gilos pomidor, rayhon, zaytun moyi.'],
  ['pizza', 'Pishloqli pitsa', 79000, 'Pitsa', 'food-pizza.jpg', 'Tomat sousi, motsarella, oregano. 30 sm.'],
  ['sushi', 'Filadelfiya roll (8 dona)', 89000, 'Sushi', 'food-sushi.jpg', 'Losos, qaymoqli pishloq, bodring.'],
  ['bowl', 'Avokadoli bouly salat', 54000, 'Salatlar', 'food-salad.jpg', 'Avokado, no‘xat, gilos pomidor, karam va ko‘katlar.'],
  ['bread', 'Javdar non', 18000, 'Nonlar', 'food-bread.jpg', 'Kunlik pishiriladigan javdar noni.'],
  ['pannacotta', 'Qulupnayli panna kotta', 38000, 'Desertlar', 'food-dessert.jpg', 'Qaymoqli panna kotta, yangi qulupnay.'],
  ['cappuccino', 'Kapuchino', 26000, 'Ichimliklar', 'food-coffee.jpg', 'Arabika espresso va sut ko‘pigi, 250 ml.'],
];
let showcaseReady = false;
/** The admin's switch (Admin -> Sozlamalar): '0' hides the sample restaurant and stops it from being created again. */
export const DEMO_SWITCH_KEY = 'demo_showcase';
/** Set when the admin deletes the sample restaurant for good: not created again until the switch is turned on. */
export const SHOWCASE_GONE_KEY = 'demo_showcase_gone';
export async function demoShown(db: { prepare(sql: string): any }) {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(DEMO_SWITCH_KEY).first();
  return SHOWCASE_ENABLED && row?.value !== '0';
}
export async function setDemoShown(on: boolean, by: string) {
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(DEMO_SWITCH_KEY, on ? '1' : '0', new Date().toISOString(), by).run();
  if (!on) return;
  // Purged or suspended meanwhile: it comes back.
  await env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind(SHOWCASE_GONE_KEY).run();
  showcaseReady = false;
  await ensureShowcase();
  await env.DB!.prepare("UPDATE restaurants SET status='active' WHERE id=? AND status<>'active'").bind(SHOWCASE_ID).run();
}
export async function ensureShowcase() {
  if (!SHOWCASE_ENABLED || showcaseReady) return false;
  if (await env.DB!.prepare('SELECT 1 FROM restaurants WHERE id=?').bind(SHOWCASE_ID).first()) {
    showcaseReady = true;
    return false;
  }
  if (!(await demoShown(env.DB!)) || (await env.DB!.prepare('SELECT 1 FROM app_settings WHERE key=?').bind(SHOWCASE_GONE_KEY).first())) return false;
  await env.DB!.batch([
    env.DB!.prepare(
      "INSERT OR IGNORE INTO restaurants (id,name,owner_id,status,address,phone,description,cuisine,tables,capacity,slots,latitude,longitude,image_url,hours,delivery_enabled,delivery_fee,delivery_minutes,hall_width,hall_length,floors,booking_open,booking_close,is_demo,gallery) VALUES (?,?,?,'active',?,'',?,?,?,?,'[]',39.6547,66.9758,'/demo-assets/room-green.jpg','10:00–23:00',0,0,0,16,12,1,'10:00','23:00',1,?)",
    ).bind(SHOWCASE_ID, 'Lazurit Bistro', ADMIN_ID, 'DEMO — Samarqand, Universitet xiyoboni', 'DEMO: namuna restoran. Menyu, zal va bron jarayonini sinab ko‘rish uchun; bronlar haqiqiy restoranga yuborilmaydi.', 'Yevropa · Osiyo', TABLES.length, Math.max(...TABLES.map((t) => t[1])), JSON.stringify(['/demo-assets/room-green.jpg', '/demo-assets/room-bistro.jpg', '/demo-assets/room-evening.jpg'])),
    ...TABLES.map(([n, seats, atmosphere, x, y, shape]) =>
      env.DB!.prepare('INSERT OR IGNORE INTO restaurant_tables (id,restaurant_id,number,floor,seats,atmosphere,x,y,shape,active,is_demo) VALUES (?,?,?,1,?,?,?,?,?,1,1)').bind(SHOWCASE_ID + '-t' + n, SHOWCASE_ID, n, seats, atmosphere + ' — DEMO', x, y, shape),
    ),
    ...SHOWCASE_MENU.map(([code, name, price, category, image, description]) =>
      env.DB!.prepare("INSERT OR IGNORE INTO menu (id,restaurant_id,name,price,description,category,ingredients,allergens,available,image_url,is_demo) VALUES (?,?,?,?,?,?,'DEMO','DEMO — tarkibni restorandan aniqlashtiring.',1,?,1)").bind(SHOWCASE_ID + '-' + code, SHOWCASE_ID, name, price, description, category, '/demo-assets/' + image),
    ),
  ]);
  showcaseReady = true;
  return true;
}
/** Public listing: real restaurants, plus every DEMO one while the admin's switch is on; never the hidden test venues. */
export const LISTED_SQL = (a: string) => `(${SHOWCASE_ENABLED ? `COALESCE((SELECT value FROM app_settings WHERE key='${DEMO_SWITCH_KEY}'),'1')<>'0' OR ` : ''}(${NOT_DEMO_SQL(a)})) AND ${NOT_HIDDEN_SQL(a)}`;
export async function ensureDemoAmanda() {
  if (!SIMPLE_MVP_MODE || !DEMO_SEED_ENABLED) return false;
  if (await env.DB!.prepare('SELECT 1 FROM restaurants WHERE id=?').bind(AMANDA_ID).first()) return false;
  const stmts = [
    env.DB!.prepare(
      "INSERT OR IGNORE INTO restaurants (id,name,owner_id,status,address,phone,description,cuisine,tables,capacity,slots,latitude,longitude,image_url,hours,delivery_enabled,delivery_fee,delivery_minutes,hall_width,hall_length,floors,booking_open,booking_close,is_demo,gallery) VALUES (?,?,?,'active',?,'',?,?,?,?,'[]',39.6542,66.9597,'/demo-assets/room-modern.jpg','10:00–23:00',0,0,0,16,12,1,'10:00','23:00',1,?)",
    ).bind(AMANDA_ID, 'Amanda Restaurant', ADMIN_ID, 'DEMO — Samarqand, Registon ko‘chasi', 'DEMO: namuna restoran. Zal, stollar va menyu saytni sinash uchun; bronlar haqiqiy restoranga yuborilmaydi.', 'Yevropa · Milliy', TABLES.length, Math.max(...TABLES.map((t) => t[1])), JSON.stringify(['/demo-assets/room-modern.jpg', '/demo-assets/room-evening.jpg', '/demo-assets/room-warm.jpg'])),
    ...TABLES.map(([n, seats, atmosphere, x, y, shape]) =>
      env.DB!.prepare('INSERT OR IGNORE INTO restaurant_tables (id,restaurant_id,number,floor,seats,atmosphere,x,y,shape,active,is_demo) VALUES (?,?,?,1,?,?,?,?,?,1,1)').bind(AMANDA_ID + '-t' + n, AMANDA_ID, n, seats, atmosphere + ' — DEMO', x, y, shape),
    ),
    ...MENU.map(([code, name, price, category, image, description]) =>
      env.DB!.prepare("INSERT OR IGNORE INTO menu (id,restaurant_id,name,price,description,category,ingredients,allergens,available,image_url,is_demo) VALUES (?,?,?,?,?,?,'DEMO','DEMO — tarkibni restorandan aniqlashtiring.',1,?,1)").bind(AMANDA_ID + '-' + code, AMANDA_ID, name, price, 'DEMO · ' + description, category, '/demo-assets/' + image),
    ),
  ];
  await env.DB!.batch(stmts);
  return true;
}

/*
 * One hall map for every restaurant (SIMPLE_MVP_MODE): the other DEMO restaurants used to open the older demo
 * room (Floor 1 / Floor 2, − 100% +, "Guest overstaying"…), whose tables live outside D1. They now open the same
 * hall map as everyone; a demo restaurant with no tables in D1 gets a simple DEMO layout once (idempotent,
 * INSERT OR IGNORE, is_demo=1 rows only — like Amanda above). Bookings for demos are still never saved.
 */
const DEMO_SPOTS: [number, number, string][] = [
  [18, 22, 'round'], [40, 22, 'round'], [62, 22, 'round'], [84, 22, 'round'],
  [18, 52, 'rectangle'], [40, 52, 'rectangle'], [62, 52, 'rectangle'], [84, 52, 'round'],
  [22, 80, 'rectangle'], [44, 80, 'round'], [66, 80, 'round'], [86, 80, 'round'],
];
const DEMO_SEATS = [2, 2, 4, 4, 4, 6, 6, 2, 8, 4, 4, 2];
export async function ensureDemoTables(r: { id: string; is_demo?: number | null; tables?: number | null }) {
  if (!SIMPLE_MVP_MODE || !(r.is_demo || r.id.startsWith('rf-demo-'))) return false;
  if (await env.DB!.prepare('SELECT 1 FROM restaurant_tables WHERE restaurant_id=? LIMIT 1').bind(r.id).first()) return false;
  if (!(await demoShown(env.DB!))) return false;
  const n = Math.max(4, Math.min(DEMO_SPOTS.length, Number(r.tables) || 8));
  await env.DB!.batch(
    DEMO_SPOTS.slice(0, n).map(([x, y, shape], i) =>
      env.DB!.prepare('INSERT OR IGNORE INTO restaurant_tables (id,restaurant_id,number,floor,seats,atmosphere,x,y,shape,active,is_demo) VALUES (?,?,?,1,?,?,?,?,?,1,1)').bind(`${r.id}-t${i + 1}`, r.id, i + 1, DEMO_SEATS[i], 'DEMO stol', x, y, shape),
    ),
  );
  return true;
}
