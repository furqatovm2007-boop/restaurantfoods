import { env } from 'cloudflare:workers';
import { ApiError } from './http';
import { telegram, telegramConfigured, restaurantChats, html, site } from './telegram';
import { chatLang } from './bot-i18n';

/*
 * 🔐 Delivery handover PIN — protects the client and the courier from false "delivered" marks and disputes.
 *  - A random 4-digit PIN (1000–9999) is made when a delivery order is created (and, for older orders, at
 *    pickup): 'hpin:<orderId>' in app_settings (no migration). The delivery time is 'cdone:<orderId>'
 *    (app/courier-earnings.ts markDelivered).
 *  - Only the order's client (tracker, "Mening buyurtmalarim", the Telegram pickup message) and the
 *    administrator ever receive it — never the courier or the restaurant (orders.* never carries it).
 *  - The courier's "Yetkazib berildi" needs the PIN: a wrong one counts; after 5 wrong tries the order is locked
 *    for 30 s ('hpinfail:<orderId>'). The administrator may override from the support screen (audited).
 */
export const PIN_TRIES = 5;
export const PIN_COOLDOWN_S = 30;
const key = (id: string) => 'hpin:' + id;
const failKey = (id: string) => 'hpinfail:' + id;
const put = (k: string, v: string, by: string) => env.DB!.prepare('INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(k, v, new Date().toISOString(), by).run();

export function newPin() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(1000 + (n[0] % 9000));
}
/** The order's PIN, made once (an existing PIN is never replaced). */
export async function issuePin(orderId: string) {
  await env.DB!.prepare("INSERT INTO app_settings (key,value,updated_at,updated_by) VALUES (?,?,?,'handover') ON CONFLICT(key) DO NOTHING").bind(key(orderId), newPin(), new Date().toISOString()).run();
  return (await pinOf(orderId))!;
}
export async function pinOf(orderId: string) {
  return (await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(key(orderId)).first<{ value: string }>())?.value ?? null;
}
/** Several orders' PINs at once (the client's order list). */
export async function pinsOf(ids: string[]) {
  if (!ids.length) return {} as Record<string, string>;
  const rows = (await env.DB!.prepare(`SELECT key,value FROM app_settings WHERE key IN (${ids.map(() => '?').join(',')})`).bind(...ids.map(key)).all<{ key: string; value: string }>()).results;
  return Object.fromEntries(rows.map((r) => [r.key.slice(5), r.value]));
}

/** Checks the courier's PIN. Wrong: 400 PIN_WRONG (tries left); 5 wrong → 429 PIN_COOLDOWN for 30 s. */
export async function checkPin(orderId: string, entered: unknown, now = Date.now()) {
  const pin = String(entered ?? '').replace(/\D/g, '');
  const fail = await env.DB!.prepare('SELECT value FROM app_settings WHERE key=?').bind(failKey(orderId)).first<{ value: string }>();
  let st = { n: 0, until: 0 };
  try {
    if (fail) st = JSON.parse(fail.value);
  } catch {}
  if (st.until > now) throw new ApiError(429, `PIN_COOLDOWN:${Math.ceil((st.until - now) / 1000)}`);
  const want = await issuePin(orderId);
  let diff = pin.length ^ want.length;
  for (let i = 0; i < want.length; i++) diff |= (pin.charCodeAt(i) || 0) ^ want.charCodeAt(i);
  if (diff === 0) {
    await env.DB!.prepare('DELETE FROM app_settings WHERE key=?').bind(failKey(orderId)).run();
    return true;
  }
  const n = (st.until && st.until <= now ? 0 : st.n) + 1;
  if (n >= PIN_TRIES) {
    await put(failKey(orderId), JSON.stringify({ n: 0, until: now + PIN_COOLDOWN_S * 1000 }), 'handover');
    throw new ApiError(429, `PIN_COOLDOWN:${PIN_COOLDOWN_S}`);
  }
  await put(failKey(orderId), JSON.stringify({ n, until: 0 }), 'handover');
  throw new ApiError(400, `PIN_WRONG:${PIN_TRIES - n}`);
}

// ---------- Telegram ----------
const T = {
  uz: { picked: (r: string) => `🛵 <b>${r}</b>: kuryer buyurtmangizni oldi va yo‘lga chiqdi.`, code: 'Topshirish kodi (Kuryerga ayting)', hint: 'Buyurtmani qo‘lingizga olganingizdan keyingina ushbu kodni kuryerga ayting.', track: '📍 Kuzatish', done: (r: string) => `✅ <b>${r}</b>: buyurtmangiz topshirildi. Yoqimli ishtaha!` },
  ru: { picked: (r: string) => `🛵 <b>${r}</b>: курьер забрал ваш заказ и уже в пути.`, code: 'Код передачи (скажите курьеру)', hint: 'Называйте код курьеру только после того, как получите заказ в руки.', track: '📍 Отследить', done: (r: string) => `✅ <b>${r}</b>: заказ передан. Приятного аппетита!` },
  en: { picked: (r: string) => `🛵 <b>${r}</b>: the courier picked up your order and is on the way.`, code: 'Handover code (tell the courier)', hint: 'Tell the courier this code only after the order is in your hands.', track: '📍 Track', done: (r: string) => `✅ <b>${r}</b>: your order was handed over. Enjoy your meal!` },
};
async function orderInfo(orderId: string) {
  return env.DB!.prepare('SELECT o.id,o.restaurant_id,o.total,r.name AS restaurant_name,a.telegram_chat_id AS chat FROM orders o JOIN restaurants r ON r.id=o.restaurant_id LEFT JOIN accounts a ON a.id=o.user_id WHERE o.id=?').bind(orderId).first<any>();
}
/** At pickup: the client hears the courier is on the way, with the handover PIN. */
export async function pickupNotice(orderId: string) {
  if (!telegramConfigured()) return false;
  const o = await orderInfo(orderId);
  if (!o?.chat) return false;
  const pin = await issuePin(orderId);
  const l = T[await chatLang(o.chat).catch(() => 'uz' as const)];
  return !!(await telegram('sendMessage', { chat_id: o.chat, parse_mode: 'HTML', text: `${l.picked(html(o.restaurant_name))}\n\n🔐 ${l.code}: <b>${pin.split('').join(' ')}</b>\n<i>${l.hint}</i>`, reply_markup: { inline_keyboard: [[{ text: l.track, url: `${site()}/#/tracking/${encodeURIComponent(orderId)}` }]] } }));
}
/** After the handover: the client and the restaurant are told. */
export async function deliveredNotice(orderId: string, by: 'pin' | 'admin') {
  if (!telegramConfigured()) return;
  const o = await orderInfo(orderId);
  if (!o) return;
  if (o.chat) {
    const l = T[await chatLang(o.chat).catch(() => 'uz' as const)];
    await telegram('sendMessage', { chat_id: o.chat, parse_mode: 'HTML', text: l.done(html(o.restaurant_name)) }).catch(() => null);
  }
  for (const chat_id of await restaurantChats(o.restaurant_id).catch(() => [] as string[])) await telegram('sendMessage', { chat_id, parse_mode: 'HTML', text: `✅ <b>Buyurtma #${html(String(o.id).slice(0, 8))} topshirildi</b> — ${by === 'pin' ? 'mijoz kodi bilan tasdiqlandi' : 'administrator tasdiqladi (kodsiz)'}.` }).catch(() => null);
}
