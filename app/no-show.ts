import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { telegram, telegramConfigured, html, site } from './telegram';
import { chatLang } from './bot-i18n';
import { chargePenalty, NO_SHOW_PENALTY } from './penalties';
import { notifyNext } from './waitlist';
import { bookingFreed } from './full-waitlist';

/*
 * "Kelmadi — Stolni bo‘shatish": No-show tracking and fast table release (public/no-show.js).
 *  - A confirmed booking for today is "late" once Tashkent time is NO_SHOW_MIN (20) minutes past its start and
 *    the guest has not checked in by QR (and no bill is open for it): staff panels (owner, manager, hostess,
 *    waiter) show it with "20+ daq kechikdi" and the release button (lateBookings).
 *  - markNoShow: the conditional status change is the guard (only one release can win), then
 *      1) the booking becomes 'no_show' and its table(s) show free on the hall map at once,
 *      2) accounts.no_show_count + 1; from RESTRICT_AFTER (3) no-shows, booking is blocked for RESTRICT_DAYS (7):
 *         'bookban:u:<userId>' and 'bookban:tg:<telegramChat>' in app_settings (a new account with the same
 *         Telegram is blocked too) — no database migration; the administrator can lift it (liftRestriction),
 *      3) the waitlists hear the table is free (table queue: app/waitlist.ts; "Navbat": app/full-waitlist.ts),
 *      4) the guest gets a polite Telegram notice in their bot language,
 *    plus the restaurant's no-show penalty rule (app/penalties.ts), as before.
 *  - bookingRestriction: the booking handlers (app/booking-auth.ts) refuse a restricted guest with
 *    BOOKING_RESTRICTED:<until ISO> — the client shows when they can book again.
 */
export const NO_SHOW_MIN = 20;
export const RESTRICT_AFTER = 3;
export const RESTRICT_DAYS = 7;
export const BOOKING_RESTRICTED = 'BOOKING_RESTRICTED';
const TZ = 5 * 3600000;
const startOf = (b: { date: string; slot: string }) => Date.parse(b.date + 'T' + String(b.slot).slice(0, 5) + ':00+05:00');
export const tashkentToday = (now = Date.now()) => new Date(now + TZ).toISOString().slice(0, 10);
const banKeys = (userId: string, chat?: string | null) => ['bookban:u:' + userId, ...(chat ? ['bookban:tg:' + chat] : [])];

/** Today's confirmed bookings 20+ minutes past their start, not checked in, no open bill. */
export async function lateBookings(restaurantId: string, now = Date.now()) {
  const rows = (await env.DB!.prepare("SELECT b.id,b.date,b.slot,b.table_number,b.merged_table,b.guests,b.phone,b.call_status,a.name AS customer_name,COALESCE(a.no_show_count,0) AS no_shows FROM bookings b LEFT JOIN accounts a ON a.id=b.user_id WHERE b.restaurant_id=? AND b.date=? AND b.status='confirmed' AND b.checked_in_at IS NULL AND NOT EXISTS (SELECT 1 FROM table_orders t WHERE t.booking_id=b.id AND t.status='open') ORDER BY b.slot LIMIT 50").bind(restaurantId, tashkentToday(now)).all<any>()).results;
  return rows
    .map((b) => ({ id: b.id, slot: String(b.slot).slice(0, 5), table: b.table_number, mergedTable: b.merged_table, guests: b.guests, name: String(b.customer_name || '').split(/\s+/)[0] || '', phone: b.phone || '', noShows: Number(b.no_shows) || 0, callConfirmed: b.call_status === 'confirmed', lateMin: Math.floor((now - startOf(b)) / 60000) }))
    .filter((b) => b.lateMin >= NO_SHOW_MIN);
}

/** Marks a late booking as a no-show and runs every consequence once (see above). */
export async function markNoShow(restaurantId: string, bookingId: string, opts: { force?: boolean; now?: number } = {}) {
  const now = opts.now ?? Date.now();
  const b = await env.DB!.prepare('SELECT b.*,a.telegram_chat_id,c.value AS book_chat,r.name AS restaurant_name FROM bookings b JOIN restaurants r ON r.id=b.restaurant_id LEFT JOIN accounts a ON a.id=b.user_id LEFT JOIN app_settings c ON c.key=\'bookchat:\'||b.id WHERE b.id=? AND b.restaurant_id=?').bind(bookingId, restaurantId).first<any>();
  if (!b) throw new ApiError(404, 'Bu restoranda bunday bron yo‘q.');
  if (!['pending', 'confirmed'].includes(b.status)) throw new ApiError(409, 'Bron faol emas.');
  if (b.checked_in_at) throw new ApiError(409, 'Mijoz kelgan (QR orqali tasdiqlangan) — stolni bo‘shatib bo‘lmaydi.');
  if (await env.DB!.prepare("SELECT 1 FROM table_orders WHERE booking_id=? AND status='open'").bind(b.id).first()) throw new ApiError(409, 'Bu bron bo‘yicha hisob ochilgan — mijoz zalda.');
  if (now < startOf(b) + NO_SHOW_MIN * 60000) throw new ApiError(409, `Bron boshlanganidan ${NO_SHOW_MIN} daqiqa o‘tgach bo‘shatish mumkin.`);
  if (b.call_status === 'confirmed' && !opts.force) throw new ApiError(428, 'Mijoz Call AI orqali kelishini tasdiqlagan. Baribir bo‘shatish uchun qayta tasdiqlang.');
  // 1) The guard: only one release wins, even from two phones at once.
  const changed = await env.DB!.prepare("UPDATE bookings SET status='no_show' WHERE id=? AND status IN ('pending','confirmed') AND checked_in_at IS NULL").bind(b.id).run();
  if (!changed.meta.changes) throw new ApiError(409, 'Holat allaqachon o‘zgargan.');
  const iso = new Date(now).toISOString();
  const tables = [b.table_number, b.merged_table].filter((x) => x != null).map(Number);
  // The hall map: the table(s) free now (a staff mark, so a camera reading does not flip it back at once).
  if (tables.length) await env.DB!.batch(tables.map((t) => env.DB!.prepare("INSERT INTO table_live_status (restaurant_id,table_number,status,source,confidence,updated_at,since) VALUES (?,?,'free','manual',1,?,?) ON CONFLICT(restaurant_id,table_number) DO UPDATE SET status='free',source='manual',confidence=1,updated_at=excluded.updated_at,since=excluded.since").bind(restaurantId, t, iso, iso))).catch(() => null);
  // 2) The guest's count, and the 7-day restriction from the third no-show.
  let noShows = 0,
    restrictedUntil: string | null = null;
  if (b.user_id && !String(b.user_id).startsWith('guest:')) {
    const row = await env.DB!.prepare('UPDATE accounts SET no_show_count=no_show_count+1 WHERE id=? RETURNING no_show_count,telegram_chat_id').bind(b.user_id).first<{ no_show_count: number; telegram_chat_id: string | null }>();
    noShows = Number(row?.no_show_count) || 0;
    if (noShows >= RESTRICT_AFTER) {
      restrictedUntil = new Date(now + RESTRICT_DAYS * 86400000).toISOString();
      const value = JSON.stringify({ until: restrictedUntil, noShows, bookingId: b.id, at: iso });
      await env.DB!.batch(banKeys(b.user_id, row?.telegram_chat_id).map((k) => env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'no-show') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by").bind(k, value, iso)));
    }
  }
  await chargePenalty(b.id, 'no_show', NO_SHOW_PENALTY).catch(() => null);
  // 3) Waitlists: the table queue (per table) and "Navbat" (the restaurant was full at that time).
  for (const t of tables) await notifyNext(restaurantId, t).catch(() => null);
  await bookingFreed(b.id).catch(() => null);
  // 4) A polite notice to the guest, in their language.
  const chat = b.telegram_chat_id || b.book_chat;
  const notified = chat ? await releasedNotice(chat, b.restaurant_name, String(b.slot).slice(0, 5), restrictedUntil).catch(() => false) : false;
  return { ok: true, table: b.table_number, noShows, restrictedUntil, notified };
}

const NOTICE = {
  uz: (r: string, t: string) => `🕒 <b>${r}</b>: siz ${t} ga band qilgan stol 20 daqiqa kutildi va boshqa mehmonlarga berildi.\nRejalaringiz o‘zgargan bo‘lsa, tushunamiz. Keyingi safar kela olmasangiz, bronni oldindan bekor qiling — bu boshqa mehmonlarga yordam beradi. 🙏`,
  ru: (r: string, t: string) => `🕒 <b>${r}</b>: ваш стол на ${t} ждал вас 20 минут и был передан другим гостям.\nЕсли планы изменились — мы понимаем. В следующий раз, пожалуйста, отмените бронь заранее — это поможет другим гостям. 🙏`,
  en: (r: string, t: string) => `🕒 <b>${r}</b>: your table for ${t} was held for 20 minutes and has been given to other guests.\nWe understand plans change. Next time, please cancel in advance — it helps other guests. 🙏`,
};
const BAN = {
  uz: (d: string) => `\n\n⚠️ Bu 3-marta kelmaslik edi, shuning uchun ${d} gacha yangi bron qilib bo‘lmaydi.`,
  ru: (d: string) => `\n\n⚠️ Это уже третья неявка, поэтому новые брони недоступны до ${d}.`,
  en: (d: string) => `\n\n⚠️ This was the third no-show, so new bookings are paused until ${d}.`,
};
export const untilText = (iso: string) => new Date(Date.parse(iso) + TZ).toISOString().replace('T', ' ').slice(0, 16);
async function releasedNotice(chat: string, restaurant: string, slot: string, restrictedUntil: string | null) {
  if (!telegramConfigured()) return false;
  const l = await chatLang(chat).catch(() => 'uz' as const);
  const text = NOTICE[l](html(restaurant), slot) + (restrictedUntil ? BAN[l](untilText(restrictedUntil)) : '');
  return !!(await telegram('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: l === 'ru' ? '🍽 Рестораны' : l === 'en' ? '🍽 Restaurants' : '🍽 Restoranlar', url: site() + '/#/discover' }]] } }));
}

/** The guest's booking restriction end (ISO) when it is still in force, else null. */
export async function bookingRestriction(userId: string, chat?: string | null, now = Date.now()) {
  const keys = banKeys(userId, chat);
  const rows = (await env.DB!.prepare(`SELECT value FROM app_settings WHERE key IN (${keys.map(() => '?').join(',')})`).bind(...keys).all<{ value: string }>()).results;
  let until = 0;
  for (const r of rows)
    try {
      until = Math.max(until, Date.parse(JSON.parse(r.value).until) || 0);
    } catch {}
  return until > now ? new Date(until).toISOString() : null;
}
/** Administrator: lift the restriction (and, with resetCount, start the count from zero). */
export async function liftRestriction(userId: string, resetCount = true) {
  const acc = await env.DB!.prepare('SELECT telegram_chat_id FROM accounts WHERE id=?').bind(userId).first<{ telegram_chat_id: string | null }>();
  if (!acc) throw new ApiError(404, 'Akkaunt topilmadi.');
  const keys = banKeys(userId, acc.telegram_chat_id);
  await env.DB!.batch([env.DB!.prepare(`DELETE FROM app_settings WHERE key IN (${keys.map(() => '?').join(',')})`).bind(...keys), ...(resetCount ? [env.DB!.prepare('UPDATE accounts SET no_show_count=0 WHERE id=?').bind(userId)] : [])]);
}
/** The restriction ends of these accounts (admin's user list). */
export async function restrictionsOf(userIds: string[], now = Date.now()) {
  const out: Record<string, string> = {};
  if (!userIds.length) return out;
  const rows = (await env.DB!.prepare("SELECT key,value FROM app_settings WHERE key LIKE 'bookban:u:%'").all<{ key: string; value: string }>()).results;
  const want = new Set(userIds);
  for (const r of rows) {
    const id = r.key.slice(10);
    if (!want.has(id)) continue;
    try {
      const u = JSON.parse(r.value).until;
      if (Date.parse(u) > now) out[id] = u;
    } catch {}
  }
  return out;
}
