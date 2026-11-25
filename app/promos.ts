import { env } from 'cloudflare:workers';
import { ApiError } from './http';

/*
 * Platform promo codes — the marketplace model (Uzum / Yandex style): only the administrator creates, edits,
 * switches and deletes them (owners, managers and other staff get 403), and RestaurantFoods pays the discount:
 * the restaurant's revenue stays 100% (the order keeps a 'discount:platform' line, so its dashboard shows
 * "Restoran summasi" and "Chegirma RestaurantFoods hisobidan"). Codes are for online orders (delivery and table
 * QR orders, /api/orders/quick); a booking's bill is not known in advance, so bookings do not take them.
 *  - Stored in app_settings ('promos:*') — no database migration. A code: SAMARQAND20 (3–20 of A–Z 0–9 _ -),
 *    percent (1–90, with a required "Maksimal chegirma" cap in so'm) or a fixed amount, minimum order, all
 *    restaurants or chosen ones, last day, usage limit, platform budget, "Har bir mijozga 1 marta" (by the
 *    verified Telegram ID), "Faqat birinchi buyurtma uchun", on / off.
 *  - Use and spend: 'promouse:*:<CODE>' (count) and 'promospent:*:<CODE>' (so'm), claimed atomically with the
 *    order — a limit or a budget is never passed, even when two guests apply the code at the same moment; the
 *    code switches itself off ("auto-stop") once its uses or budget are exhausted.
 *  - Redemptions: 'promored:<CODE>:<telegramId>' (one per customer; the unique key makes a second claim fail)
 *    or 'promored:<CODE>:o:<orderId>', value { orderId, userId, telegramId, restaurantId, discount, at }.
 *  - Sokin soatlar ('happyh:<restaurantId>'): the restaurant's own quiet-hours discount (owner / manager):
 *    on / off, a time window (it may cross midnight), weekdays and a percent; for bookings and orders.
 * The birthday codes (promo_codes table, app/growth.ts) keep working as before. Codes restaurants made earlier
 * ('promos:<restaurantId>') are kept in the database but no longer apply.
 */
export interface Promo {
  code: string;
  type: 'percent' | 'amount';
  value: number;
  maxDiscount: number; // percent codes: the cap in so'm (required)
  minOrder: number;
  restaurants: string[]; // [] = every restaurant
  onePerUser: boolean;
  firstOrderOnly: boolean;
  expires: string; // '' or YYYY-MM-DD (last valid day, Tashkent)
  maxUses: number; // 0 = no limit
  maxBudget: number; // so'm, 0 = no limit
  active: boolean;
  stopped?: '' | 'uses' | 'budget'; // switched off by itself
  createdAt: string;
}
export interface QuietHours {
  enabled: boolean;
  start: string; // HH:MM
  end: string;
  percent: number;
  days: number[]; // 0 = Monday … 6 = Sunday
}
export const PLATFORM = '*';
export const MAX_PROMOS = 100;
export const PROMO_TG_REQUIRED = 'PROMO_TELEGRAM_REQUIRED';
const listKey = (scope: string) => 'promos:' + scope;
const useKey = (scope: string, code: string) => `promouse:${scope}:${code}`;
const spentKey = (code: string) => `promospent:${PLATFORM}:${code}`;
const redKey = (code: string, who: string) => `promored:${code}:${who}`;
const happyKey = (rid: string) => 'happyh:' + rid;
const TZ_MS = 5 * 3600000;
export const tashkentDate = (ms = Date.now()) => new Date(ms + TZ_MS).toISOString().slice(0, 10);
const now = () => new Date().toISOString();

async function setting(key: string) {
  return (await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>())?.value ?? null;
}
async function put(key: string, value: string, by: string) {
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(key, value, now(), by).run();
}
const normalize = (p: any): Promo => ({ maxDiscount: 0, onePerUser: false, firstOrderOnly: false, maxBudget: 0, stopped: '', ...p, restaurants: Array.isArray(p?.restaurants) ? p.restaurants : [] });

export async function promosOf(scope = PLATFORM): Promise<Promo[]> {
  try {
    const list = JSON.parse((await setting(listKey(scope))) || '[]');
    return Array.isArray(list) ? list.filter((p) => p && typeof p.code === 'string').map(normalize) : [];
  } catch {
    return [];
  }
}
/** The platform codes with their live use count and spend (the admin's cards). */
export async function promosWithUses() {
  const list = await promosOf(PLATFORM);
  const rows = list.length ? (await env.DB!.prepare("SELECT key,value FROM app_settings WHERE key LIKE 'promouse:*:%' OR key LIKE 'promospent:*:%'").all<{ key: string; value: string }>()).results : [];
  const n = new Map(rows.map((r) => [r.key, Number(r.value) || 0]));
  return list.map((p) => ({ ...p, uses: n.get(useKey(PLATFORM, p.code)) || 0, spent: n.get(spentKey(p.code)) || 0 }));
}
export const saveAll = (list: Promo[], by: string) => put(listKey(PLATFORM), JSON.stringify(list), by);

const int = (v: unknown) => (v === undefined || v === '' || v === null ? 0 : Number(v));
/** A code from the admin's form. */
export function cleanPromo(input: any, old?: Promo): Promo {
  const code = String(input?.code ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new ApiError(400, 'Promokod 3–20 belgi: lotin harflari, raqam, “-” yoki “_”.');
  const type = input?.type === 'amount' ? 'amount' : 'percent';
  const value = Number(input?.value);
  if (type === 'percent' ? !(Number.isInteger(value) && value >= 1 && value <= 90) : !(Number.isSafeInteger(value) && value >= 1000 && value <= 10000000)) throw new ApiError(400, type === 'percent' ? 'Chegirma 1–90% bo‘lsin.' : 'Chegirma 1 000 – 10 000 000 so‘m bo‘lsin.');
  const maxDiscount = type === 'percent' ? int(input?.maxDiscount) : 0;
  if (type === 'percent' && !(Number.isSafeInteger(maxDiscount) && maxDiscount >= 1000 && maxDiscount <= 10000000)) throw new ApiError(400, 'Foizli promokod uchun maksimal chegirma (1 000 – 10 000 000 so‘m) majburiy.');
  const minOrder = int(input?.minOrder);
  if (!Number.isSafeInteger(minOrder) || minOrder < 0 || minOrder > 100000000) throw new ApiError(400, 'Minimal buyurtma summasi noto‘g‘ri.');
  const expires = typeof input?.expires === 'string' ? input.expires.trim() : '';
  if (expires && (!/^\d{4}-\d{2}-\d{2}$/.test(expires) || !Number.isFinite(Date.parse(expires + 'T00:00:00Z')))) throw new ApiError(400, 'Amal qilish muddati noto‘g‘ri.');
  if (expires && !old && expires < tashkentDate()) throw new ApiError(400, 'Amal qilish muddati o‘tib ketgan.');
  const maxUses = int(input?.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 0 || maxUses > 1000000) throw new ApiError(400, 'Foydalanish chegarasi 0–1 000 000 bo‘lsin (0 — cheksiz).');
  const maxBudget = int(input?.maxBudget);
  if (!Number.isSafeInteger(maxBudget) || maxBudget < 0 || maxBudget > 10000000000) throw new ApiError(400, 'Byudjet 0 – 10 000 000 000 so‘m bo‘lsin (0 — cheksiz).');
  const restaurants = [...new Set((Array.isArray(input?.restaurants) ? input.restaurants : []).map((x: unknown) => String(x ?? '').trim()).filter((x: string) => x && x.length <= 80))].slice(0, 200) as string[];
  if (input?.scopeAll === false && !restaurants.length) throw new ApiError(400, 'Kamida bitta restoranni tanlang.');
  return { code, type, value, maxDiscount, minOrder, restaurants, onePerUser: input?.onePerUser !== false, firstOrderOnly: input?.firstOrderOnly === true, expires, maxUses, maxBudget, active: input?.active === undefined ? (old?.active ?? true) : input.active !== false, stopped: '', createdAt: old?.createdAt || now() };
}

/** The discount in so'm a code gives on this subtotal: the percent capped by maxDiscount, never above the subtotal. */
export const promoDiscount = (p: Pick<Promo, 'type' | 'value'> & { maxDiscount?: number }, subtotal: number) => {
  const raw = p.type === 'percent' ? Math.round((subtotal * p.value) / 100) : p.value;
  return Math.max(0, Math.min(subtotal, p.type === 'percent' && p.maxDiscount ? Math.min(raw, p.maxDiscount) : raw));
};
const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** The guest the code is checked for: their account and verified Telegram ID (accounts.telegram_chat_id). */
export interface PromoWho {
  userId: string;
  telegramId: string;
}
export async function promoWho(u: { userId: string } | null): Promise<PromoWho | null> {
  if (!u?.userId || u.userId.startsWith('guest:')) return null;
  const a = await env.DB!.prepare('SELECT telegram_chat_id FROM accounts WHERE id=?').bind(u.userId).first<{ telegram_chat_id: string | null }>();
  const tg = String(a?.telegram_chat_id || '').trim();
  return tg ? { userId: u.userId, telegramId: tg } : null;
}

/**
 * A platform code for this restaurant's order. Checked: on, not past its last day, this restaurant is in its
 * scope, uses and budget left, the minimum order, and (when set) one use per Telegram ID / first order only.
 * Returns null when no such code exists (the caller may then try a birthday code); throws with the reason.
 */
export async function findPromo(restaurantId: string, raw: unknown, subtotal: number, who: PromoWho | null = null, at = Date.now()) {
  const code = String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return null;
  const p = (await promosOf(PLATFORM)).find((x) => x.code === code);
  if (!p) return null;
  if (!p.active) throw new ApiError(400, p.stopped ? 'Promokod tugadi (limit yoki byudjet).' : 'Bu promokod hozir faol emas.');
  if (p.expires && p.expires < tashkentDate(at)) throw new ApiError(400, 'Promokod muddati tugagan.');
  if (p.restaurants.length && !p.restaurants.includes(restaurantId)) throw new ApiError(400, 'Bu promokod ushbu restoranda amal qilmaydi.');
  if (p.maxUses && (Number(await setting(useKey(PLATFORM, code))) || 0) >= p.maxUses) throw new ApiError(400, 'Promokod foydalanish chegarasiga yetgan.');
  const left = p.maxBudget ? p.maxBudget - (Number(await setting(spentKey(code))) || 0) : Infinity;
  if (left <= 0) throw new ApiError(400, 'Promokod byudjeti tugagan.');
  if (p.minOrder && subtotal < p.minOrder) throw new ApiError(400, `Promokod ${fmt(p.minOrder)} so‘mdan boshlab buyurtmalar uchun.`);
  if (p.onePerUser || p.firstOrderOnly) {
    if (!who) throw new ApiError(401, PROMO_TG_REQUIRED);
    if (p.onePerUser && (await setting(redKey(code, who.telegramId))) !== null) throw new ApiError(409, 'Siz bu promokoddan allaqachon foydalangansiz.');
    if (p.firstOrderOnly) {
      const prev = await env.DB!.prepare("SELECT 1 AS x FROM orders o LEFT JOIN accounts a ON a.id=o.user_id WHERE (o.user_id=? OR a.telegram_chat_id=?) AND o.status<>'cancelled' LIMIT 1").bind(who.userId, who.telegramId).first();
      if (prev) throw new ApiError(409, 'Bu promokod faqat birinchi buyurtma uchun.');
    }
  }
  return { ...p, scope: PLATFORM, discount: Math.min(promoDiscount(p, subtotal), left) };
}

/**
 * Claims one use for this order: the customer's redemption row (unique per Telegram ID for onePerUser codes),
 * the use count and the spend — all or nothing. Throws with the reason when a limit was reached meanwhile.
 * Switches the code off by itself once its uses or budget are used up.
 */
export async function claimPromo(p: Awaited<ReturnType<typeof findPromo>> & {}, orderId: string, restaurantId: string, who: PromoWho | null) {
  const code = p.code,
    t = now();
  const rk = redKey(code, p.onePerUser && who ? who.telegramId : 'o:' + orderId);
  const rec = JSON.stringify({ orderId, userId: who?.userId || '', telegramId: who?.telegramId || '', restaurantId, discount: p.discount, at: t });
  const r1 = await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'promo') ON CONFLICT(key) DO NOTHING").bind(rk, rec, t).run();
  if (!r1.meta?.changes) throw new ApiError(409, 'Siz bu promokoddan allaqachon foydalangansiz.');
  const undo: (() => Promise<unknown>)[] = [() => env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind(rk).run()];
  const fail = async (msg: string) => {
    for (const f of undo.reverse()) await f().catch(() => null);
    throw new ApiError(409, msg);
  };
  for (const k of [useKey(PLATFORM, code), spentKey(code)]) await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,'0',?,'promo') ON CONFLICT(key) DO NOTHING").bind(k, t).run();
  const r2 = await env.DB!.prepare('UPDATE app_settings SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT),updated_at=? WHERE key=? AND (?=0 OR CAST(value AS INTEGER)<?)').bind(t, useKey(PLATFORM, code), p.maxUses, p.maxUses).run();
  if (!r2.meta?.changes) return fail('Promokod foydalanish chegarasiga yetgan.');
  undo.push(() => env.DB!.prepare('UPDATE app_settings SET value=CAST(MAX(0,CAST(value AS INTEGER)-1) AS TEXT) WHERE key=?').bind(useKey(PLATFORM, code)).run());
  const r3 = await env.DB!.prepare('UPDATE app_settings SET value=CAST(CAST(value AS INTEGER)+? AS TEXT),updated_at=? WHERE key=? AND (?=0 OR CAST(value AS INTEGER)+?<=?)').bind(p.discount, t, spentKey(code), p.maxBudget, p.discount, p.maxBudget).run();
  if (!r3.meta?.changes) return fail('Promokod byudjeti tugagan.');
  undo.push(() => env.DB!.prepare('UPDATE app_settings SET value=CAST(MAX(0,CAST(value AS INTEGER)-?) AS TEXT) WHERE key=?').bind(p.discount, spentKey(code)).run());
  // Auto-stop: the last use or the last so'm of the budget switches the code off.
  const uses = Number(await setting(useKey(PLATFORM, code))) || 0,
    spent = Number(await setting(spentKey(code))) || 0;
  const stopped = p.maxUses && uses >= p.maxUses ? 'uses' : p.maxBudget && spent >= p.maxBudget ? 'budget' : '';
  if (stopped) await setActive(code, false, 'auto', stopped).catch(() => null);
  return {
    /** Gives the use back (the order it was claimed for was not saved). */
    release: async () => {
      for (const f of undo.reverse()) await f().catch(() => null);
      if (stopped) await setActive(code, true, 'auto', '').catch(() => null);
    },
  };
}
async function setActive(code: string, active: boolean, by: string, stopped: Promo['stopped']) {
  const list = await promosOf(PLATFORM);
  if (!list.some((p) => p.code === code)) return;
  await saveAll(list.map((p) => (p.code === code ? { ...p, active, stopped } : p)), by);
}

/** The platform-funded discount inside an order's items ('discount:platform' line), in so'm. */
export function platformOff(items: unknown): number {
  let list: any[] = [];
  try {
    list = typeof items === 'string' ? JSON.parse(items) : Array.isArray(items) ? items : [];
  } catch {}
  return list.reduce((s, i) => (i && i.id === 'discount:platform' ? s - (Number(i.price) || 0) * (Number(i.quantity) || 1) : s), 0);
}

// ---- Sokin soatlar ----
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
export function cleanQuiet(input: any): QuietHours {
  const t = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
  const start = t(input?.start),
    end = t(input?.end);
  if (!start || !end || start === end) throw new ApiError(400, 'Sokin soatlar vaqtini to‘g‘ri tanlang.');
  const percent = Number(input?.percent);
  if (!Number.isInteger(percent) || percent < 1 || percent > 90) throw new ApiError(400, 'Sokin soatlar chegirmasi 1–90% bo‘lsin.');
  const days = [...new Set((Array.isArray(input?.days) ? input.days : []).map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() as number[];
  if (!days.length) throw new ApiError(400, 'Kamida bitta kunni tanlang.');
  return { enabled: input?.enabled === true, start, end, percent, days };
}
export async function quietOf(restaurantId: string): Promise<QuietHours | null> {
  try {
    const q = JSON.parse((await setting(happyKey(restaurantId))) || 'null');
    return q && typeof q.start === 'string' ? q : null;
  } catch {
    return null;
  }
}
export const saveQuiet = (restaurantId: string, q: QuietHours, by: string) => put(happyKey(restaurantId), JSON.stringify(q), by);
/** The quiet-hours percent at this moment (epoch ms; Tashkent time), 0 outside the window. */
export function quietAt(q: QuietHours | null, ms: number) {
  if (!q?.enabled) return 0;
  const local = new Date(ms + TZ_MS),
    day = (local.getUTCDay() + 6) % 7,
    min = local.getUTCHours() * 60 + local.getUTCMinutes();
  const s = hm(q.start),
    e = hm(q.end);
  // A window past midnight (22:00–02:00) belongs to the day it started on.
  const inside = s < e ? q.days.includes(day) && min >= s && min < e : (q.days.includes(day) && min >= s) || (q.days.includes((day + 6) % 7) && min < e);
  return inside ? q.percent : 0;
}
/** All restaurants' switched-on quiet hours (for the catalogue's "-15% Sokin soatlar" badge). */
export async function allQuiet() {
  const rows = (await env.DB!.prepare("SELECT key,value FROM app_settings WHERE key LIKE 'happyh:%' LIMIT 1000").all<{ key: string; value: string }>()).results;
  const out: Record<string, QuietHours> = {};
  for (const r of rows)
    try {
      const q = JSON.parse(r.value);
      if (q?.enabled) out[r.key.slice(7)] = q;
    } catch {}
  return out;
}

/**
 * Bookings do not take platform codes (the bill is not known in advance, so the platform's spend could not be
 * counted): a platform code gets this clear reason; any other text is "not found" (null) for the caller.
 */
export async function bookingPromo(raw: unknown): Promise<Awaited<ReturnType<typeof findPromo>>> {
  const code = String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if ((await promosOf(PLATFORM)).some((p) => p.code === code)) throw new ApiError(400, 'Promokodlar onlayn buyurtmalar uchun. Bronda tug‘ilgan kun promokodi va Sokin soatlar ishlaydi.');
  return null;
}
