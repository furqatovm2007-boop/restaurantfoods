import { env } from 'cloudflare:workers';
import { ApiError } from './http';

/*
 * "Aksiya va Promokodlar": promo codes and quiet-hours ("Sokin soatlar") discounts.
 *  - A restaurant's own codes (owner / manager) and platform-wide codes (admin) live in app_settings
 *    ('promos:<restaurantId>' / 'promos:*') — no database migration. A code: SAMARQAND15 (3–20 of A–Z 0–9 _ -),
 *    a percent (1–90) or a fixed amount (1 000–10 000 000 so'm), an optional minimum order, last day and
 *    usage limit, on / off.
 *  - Usage is counted in its own row ('promouse:<scope>:<CODE>') and claimed atomically when a booking or an
 *    order is placed, so a limit of N is never passed even when two guests apply it at the same moment.
 *  - Sokin soatlar ('happyh:<restaurantId>'): on / off, a time window (it may cross midnight), weekdays and a
 *    percent; it applies to bookings that start inside the window and to orders placed inside it.
 * The birthday codes (promo_codes table, app/growth.ts) keep working as before; a code is looked up there
 * first, then in the restaurant's codes, then in the platform's.
 */
export interface Promo {
  code: string;
  type: 'percent' | 'amount';
  value: number;
  minOrder: number;
  expires: string; // '' or YYYY-MM-DD (last valid day, Tashkent)
  maxUses: number; // 0 = no limit
  active: boolean;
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
export const MAX_PROMOS = 50;
const listKey = (scope: string) => 'promos:' + scope;
const useKey = (scope: string, code: string) => `promouse:${scope}:${code}`;
const happyKey = (rid: string) => 'happyh:' + rid;
const TZ_MS = 5 * 3600000;
export const tashkentDate = (ms = Date.now()) => new Date(ms + TZ_MS).toISOString().slice(0, 10);

async function setting(key: string) {
  return (await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>())?.value ?? null;
}
async function put(key: string, value: string, by: string) {
  await env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(key, value, new Date().toISOString(), by).run();
}

export async function promosOf(scope: string): Promise<Promo[]> {
  try {
    const list = JSON.parse((await setting(listKey(scope))) || '[]');
    return Array.isArray(list) ? list.filter((p) => p && typeof p.code === 'string') : [];
  } catch {
    return [];
  }
}
/** The codes with how many times each was used (for the owner's / admin's list). */
export async function promosWithUses(scope: string) {
  const list = await promosOf(scope);
  const rows = list.length ? (await env.DB!.prepare("SELECT key,value FROM app_settings WHERE key LIKE ?").bind(`promouse:${scope}:%`).all<{ key: string; value: string }>()).results : [];
  const uses = new Map(rows.map((r) => [r.key, Number(r.value) || 0]));
  return list.map((p) => ({ ...p, uses: uses.get(useKey(scope, p.code)) || 0 }));
}
export const saveAll = (scope: string, list: Promo[], by: string) => put(listKey(scope), JSON.stringify(list), by);

/** A code from the owner's / admin's form. */
export function cleanPromo(input: any, old?: Promo): Promo {
  const code = String(input?.code ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new ApiError(400, 'Promokod 3–20 belgi: lotin harflari, raqam, “-” yoki “_”.');
  const type = input?.type === 'amount' ? 'amount' : 'percent';
  const value = Number(input?.value);
  if (type === 'percent' ? !(Number.isInteger(value) && value >= 1 && value <= 90) : !(Number.isSafeInteger(value) && value >= 1000 && value <= 10000000)) throw new ApiError(400, type === 'percent' ? 'Chegirma 1–90% bo‘lsin.' : 'Chegirma 1 000 – 10 000 000 so‘m bo‘lsin.');
  const minOrder = input?.minOrder === undefined || input?.minOrder === '' || input?.minOrder === null ? 0 : Number(input.minOrder);
  if (!Number.isSafeInteger(minOrder) || minOrder < 0 || minOrder > 100000000) throw new ApiError(400, 'Minimal buyurtma summasi noto‘g‘ri.');
  const expires = typeof input?.expires === 'string' ? input.expires.trim() : '';
  if (expires && (!/^\d{4}-\d{2}-\d{2}$/.test(expires) || !Number.isFinite(Date.parse(expires + 'T00:00:00Z')))) throw new ApiError(400, 'Amal qilish muddati noto‘g‘ri.');
  if (expires && !old && expires < tashkentDate()) throw new ApiError(400, 'Amal qilish muddati o‘tib ketgan.');
  const maxUses = input?.maxUses === undefined || input?.maxUses === '' || input?.maxUses === null ? 0 : Number(input.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 0 || maxUses > 100000) throw new ApiError(400, 'Foydalanish chegarasi 0–100 000 bo‘lsin (0 — cheksiz).');
  return { code, type, value, minOrder, expires, maxUses, active: input?.active === undefined ? (old?.active ?? true) : input.active !== false, createdAt: old?.createdAt || new Date().toISOString() };
}

/** The discount in so'm a code gives on this subtotal. */
export const promoDiscount = (p: Pick<Promo, 'type' | 'value'>, subtotal: number) => Math.max(0, Math.min(subtotal, p.type === 'percent' ? Math.round((subtotal * p.value) / 100) : p.value));

/**
 * A code for this restaurant: its own, then the platform's. Checked: on, not past its last day, under its
 * limit, the order reaches its minimum. Returns null when no such code exists (the caller may then try a
 * birthday code); throws with the exact reason otherwise.
 */
export async function findPromo(restaurantId: string, raw: unknown, subtotal: number, now = Date.now()) {
  const code = String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return null;
  for (const scope of [restaurantId, PLATFORM]) {
    const p = (await promosOf(scope)).find((x) => x.code === code);
    if (!p) continue;
    if (!p.active) throw new ApiError(400, 'Bu promokod hozir faol emas.');
    if (p.expires && p.expires < tashkentDate(now)) throw new ApiError(400, 'Promokod muddati tugagan.');
    if (p.maxUses) {
      const used = Number(await setting(useKey(scope, code))) || 0;
      if (used >= p.maxUses) throw new ApiError(400, 'Promokod foydalanish chegarasiga yetgan.');
    }
    if (p.minOrder && subtotal < p.minOrder) throw new ApiError(400, `Promokod ${p.minOrder.toLocaleString('ru-RU').replace(/[\s,]/g, ' ')} so‘mdan boshlab buyurtmalar uchun.`);
    return { ...p, scope, discount: promoDiscount(p, subtotal) };
  }
  return null;
}

/** Counts one use; false when the limit was reached meanwhile (nothing is counted then). */
export async function claimPromo(scope: string, code: string, maxUses: number) {
  const key = useKey(scope, code);
  await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,'0',?,'promo') ON CONFLICT(key) DO NOTHING").bind(key, new Date().toISOString()).run();
  const r = await env.DB!.prepare('UPDATE app_settings SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT),updated_at=? WHERE key=? AND (?=0 OR CAST(value AS INTEGER)<?)').bind(new Date().toISOString(), key, maxUses, maxUses).run();
  return !!r.meta?.changes;
}
/** Gives a claimed use back (the booking / order it was claimed for was not saved). */
export async function releasePromo(scope: string, code: string) {
  await env.DB!.prepare('UPDATE app_settings SET value=CAST(MAX(0,CAST(value AS INTEGER)-1) AS TEXT) WHERE key=?').bind(useKey(scope, code)).run();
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
